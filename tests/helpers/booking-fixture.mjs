import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { JSDOM, VirtualConsole } from 'jsdom';

export const websiteRoot = fileURLToPath(new URL('../../', import.meta.url));
export const apiOrigin = 'https://app.theboardgamecafe.co.uk';
export const checkoutUrl = 'https://payments.example.invalid/test-checkout';
export const winterSlot = {
  date: '2026-12-18', start: '2026-12-19T00:30:00.000Z', label: '00:30 · next day', maxDuration: 1,
};
export const eveningSlot = {
  date: '2026-12-18', start: '2026-12-18T19:00:00.000Z', label: '19:00', maxDuration: 3,
};

// All fetches are answered in memory. No request can reach a real café, payment or notification service.
export function createMockApi(options = {}) {
  const requests = [];
  const config = {
    minDate: '2026-12-14', maxDate: '2027-02-12', payAtVenue: true,
    features: { prepay: true }, prepayDiscountPercent: 10,
    activities: [
      { id: 'board-games', label: 'Board games', maxPartySize: 4 },
      { id: 'ps5', label: 'PS5', maxPartySize: 4 },
      { id: 'pool', label: 'Pool', maxPartySize: 2 },
      { id: 'carrom', label: 'Carrom', maxPartySize: 2 },
    ],
    ...options.config,
  };
  const slots = options.slots || [eveningSlot, winterSlot];
  let releaseConfig;
  const configGate = options.holdConfig ? new Promise(resolve => { releaseConfig = resolve; }) : Promise.resolve();
  async function respond(rawUrl, init = {}) {
    const url = new URL(rawUrl);
    const method = init.method || 'GET';
    const body = typeof init.body === 'string' ? JSON.parse(init.body) : init.body;
    requests.push({ url: url.href, method, body });
    if (url.origin === apiOrigin && url.pathname === '/api/hours') {
      return { status: 200, data: { open: false, opens: '19:00 today' } };
    }
    if (url.origin === apiOrigin && url.pathname === '/api/config') {
      await configGate;
      return options.offlineConfig ? { status: 503, data: { error: 'Offline fixture' } } : { status: 200, data: config };
    }
    if (url.origin === apiOrigin && url.pathname === '/api/availability') {
      const date = url.searchParams.get('date');
      const duration = Number(url.searchParams.get('duration'));
      if (date < config.minDate || date > config.maxDate) {
        return { status: 400, data: { error: 'Choose a date within the online booking window.' } };
      }
      return { status: 200, data: {
        baseAmount: 800 * duration, amount: 720 * duration,
        slots: slots.filter(slot => slot.date === date && duration <= slot.maxDuration)
          .map(({ start, label }) => ({ start, label, tablesFree: 6 })),
      } };
    }
    if (url.origin === apiOrigin && url.pathname === '/api/bookings' && method === 'POST') {
      const selected = slots.find(slot => slot.start === body.start);
      if (!selected) throw new Error('Fixture received an unexpected booking start');
      return { status: 200, data: { booking: {
        ...body, status: body.payment === 'venue' ? 'confirmed' : 'pending',
        label: selected.label, amount: body.duration * (body.payment === 'venue' ? 800 : 720),
        reference: 'QA-BOOKING', token: 'qa-booking-capability-for-local-tests',
        checkoutUrl: body.payment === 'venue' ? null : checkoutUrl,
      } } };
    }
    if (url.origin === 'https://api.web3forms.com' && url.pathname === '/submit') {
      return { status: 200, data: { success: true } };
    }
    throw new Error('Unexpected test request: ' + url.href);
  }
  return { config, requests, respond, releaseConfig: () => releaseConfig?.() };
}

export async function flush() {
  for (let i = 0; i < 8; i++) await new Promise(resolve => setImmediate(resolve));
}

export async function createDomHarness(options = {}) {
  const page = options.page || 'booking.html';
  const html = await readFile(new URL('../../' + page, import.meta.url), 'utf8');
  const errors = [];
  const virtualConsole = new VirtualConsole();
  virtualConsole.on('jsdomError', error => {
    // jsdom deliberately does not navigate. The browser suite checks actual checkout navigation.
    if (!error.message.startsWith('Not implemented: navigation')) errors.push(error);
  });
  const dom = new JSDOM(html, {
    url: 'https://cafe.example.invalid/' + page + '?game=Catan',
    runScripts: 'outside-only', pretendToBeVisual: true, virtualConsole,
  });
  const { window } = dom;
  let clock = Date.parse(options.now || '2026-12-14T12:00:00.000Z');
  const NativeDate = window.Date;
  window.Date = class extends NativeDate {
    constructor(...args) { super(...(args.length ? args : [clock])); }
    static now() { return clock; }
  };
  window.AbortSignal = globalThis.AbortSignal;
  Object.defineProperty(window.crypto, 'randomUUID', { value: randomUUID });
  const api = createMockApi(options);
  window.fetch = async (url, init) => {
    const response = await api.respond(url, init);
    return { ok: response.status >= 200 && response.status < 300, status: response.status, json: async () => response.data };
  };
  window.eval(await readFile(new URL('../../cafe-calendar.js', import.meta.url), 'utf8'));
  window.eval(await readFile(new URL('../../booking.js', import.meta.url), 'utf8'));
  clock += 1000; // Advance the local anti-bot timing check without a real wait.
  await flush();
  const element = id => window.document.getElementById(id);
  const change = async (id, value) => {
    element(id).value = value;
    element(id).dispatchEvent(new window.Event('change', { bubbles: true }));
    await flush();
  };
  return {
    window, api, errors, element, change,
    async choose(date, time, duration = '1 hour') {
      await change('booking-date', date);
      await change('booking-time', time);
      await change('booking-duration', duration);
      element('booking-review').click();
      await flush();
    },
    details(notes = '') {
      element('booking-name').value = 'Local QA Guest';
      element('booking-phone').value = '07700900000';
      element('booking-email').value = 'qa@example.invalid';
      element('booking-message').value = notes;
    },
    async click(id) { element(id).click(); await flush(); },
    close() { window.close(); },
  };
}
