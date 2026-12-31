import test from 'node:test';
import assert from 'node:assert/strict';
import { createDomHarness, flush } from './helpers/booking-fixture.mjs';

const posts = fixture => fixture.api.requests.filter(request => request.method === 'POST' && new URL(request.url).pathname === '/api/bookings');
const availability = fixture => fixture.api.requests.filter(request => new URL(request.url).pathname === '/api/availability');
const emails = fixture => fixture.api.requests.filter(request => new URL(request.url).hostname === 'api.web3forms.com');

for (const page of ['index.html', 'booking.html']) {
  test(page + ': after-midnight review and confirmation use the actual date, while the API retains the service night', async t => {
    const fixture = await createDomHarness({ page });
    t.after(() => fixture.close());
    await fixture.choose('2026-12-18', '00:30');
    assert.equal(fixture.element('booking-plan-details').textContent, 'Saturday 19 December · 00:30 · 1 hour');
    assert.equal(fixture.element('booking-arrival-date').value, '2026-12-19');
    assert.match(fixture.element('booking-time').selectedOptions[0].textContent, /next day/);
    const notes = 'Birthday table.\nPlease keep the cake until we arrive.';
    fixture.details(notes);
    await fixture.click('booking-pay-later');
    assert.equal(posts(fixture).length, 1);
    const body = posts(fixture)[0].body;
    assert.deepEqual({ date: body.date, start: body.start, preferredGame: body.preferredGame, notes: body.notes, payment: body.payment }, {
      date: '2026-12-18', start: '2026-12-19T00:30:00.000Z', preferredGame: 'Catan', notes, payment: 'venue',
    });
    assert.equal(fixture.element('booking-confirmed-summary').textContent, 'Saturday 19 December · 00:30 · 1 hour');
    assert.equal(fixture.element('booking-confirmed').hidden, false);
    assert.match(fixture.element('booking-confirmed-calendar').href, /\/api\/bookings\/qa-booking-capability-for-local-tests\/calendar$/);
    assert.equal(emails(fixture).length, 0, 'live bookings must not depend on a second browser-sent email');
    assert.deepEqual(fixture.errors, []);
  });
}

test('prepaid booking sends a preferred game even when the optional note is blank', async t => {
  const fixture = await createDomHarness();
  t.after(() => fixture.close());
  await fixture.choose('2026-12-18', '19:00', '2 hours');
  fixture.details();
  assert.match(fixture.element('booking-pay-now').textContent, /£14\.40/);
  await fixture.click('booking-pay-now');
  assert.equal(posts(fixture).length, 1);
  assert.equal(posts(fixture)[0].body.preferredGame, 'Catan');
  assert.equal(posts(fixture)[0].body.notes, '');
  assert.equal(posts(fixture)[0].body.payment, undefined);
  assert.equal(fixture.element('booking-confirmed').hidden, true, 'a payment redirect is not a paid confirmation');
  assert.equal(emails(fixture).length, 0);
  assert.deepEqual(fixture.errors, []);
});

test('prepaid booking carries multiline notes in the same persisted booking request', async t => {
  const fixture = await createDomHarness();
  t.after(() => fixture.close());
  await fixture.choose('2026-12-18', '19:00');
  fixture.details('Please seat us together.\nIt is a birthday visit.');
  await fixture.click('booking-pay-now');
  assert.equal(posts(fixture)[0].body.notes, 'Please seat us together.\nIt is a birthday visit.');
  assert.equal(posts(fixture)[0].body.preferredGame, 'Catan');
  assert.equal(emails(fixture).length, 0);
});

test('BST arrival date comes from London time, not the UTC date or chosen service night', async t => {
  const fixture = await createDomHarness({
    now: '2026-06-29T12:00:00.000Z',
    config: { minDate: '2026-06-29', maxDate: '2026-08-28' },
    slots: [{ date: '2026-07-03', start: '2026-07-03T23:30:00.000Z', label: '00:30 · next day', maxDuration: 1 }],
  });
  t.after(() => fixture.close());
  await fixture.choose('2026-07-03', '00:30');
  assert.equal(fixture.element('booking-plan-details').textContent, 'Saturday 4 July · 00:30 · 1 hour');
  fixture.details();
  await fixture.click('booking-pay-later');
  assert.equal(fixture.element('booking-confirmed-summary').textContent, 'Saturday 4 July · 00:30 · 1 hour');
  assert.equal(posts(fixture)[0].body.start, '2026-07-03T23:30:00.000Z');
});

test('calendar and native date input obey API bounds, and invalid dates do not request availability', async t => {
  const fixture = await createDomHarness({ config: { minDate: '2026-12-16' } });
  t.after(() => fixture.close());
  assert.equal(fixture.element('booking-date').min, '2026-12-16');
  assert.equal(fixture.element('booking-date').max, '2027-02-12');
  const doc = fixture.window.document;
  assert.equal(doc.querySelector('[data-calendar-date="2026-12-14"]').disabled, true);
  doc.querySelector('[data-calendar-month="1"]').click();
  doc.querySelector('[data-calendar-month="1"]').click();
  assert.equal(doc.querySelector('[data-calendar-date="2027-02-12"]').disabled, false);
  assert.equal(doc.querySelector('[data-calendar-date="2027-02-13"]').disabled, true);
  assert.equal(doc.querySelector('[data-calendar-month="1"]').disabled, true);
  await fixture.change('booking-date', '2027-02-13');
  await fixture.change('booking-date', '2026-12-15');
  assert.equal(availability(fixture).length, 0);
  assert.equal(fixture.element('booking-time').disabled, true);
  assert.match(fixture.element('booking-time-status').textContent, /between Wednesday 16 December and Friday 12 February/);
  await fixture.change('booking-date', '2027-02-12');
  assert.equal(availability(fixture).length, 3, 'the inclusive final booking day remains usable');
  assert.deepEqual(fixture.errors, []);
});

test('late API configuration clamps an already-browsed calendar and clears an out-of-window selection', async t => {
  const fixture = await createDomHarness({ holdConfig: true });
  t.after(() => fixture.close());
  await fixture.change('booking-date', '2027-03-01');
  assert.equal(fixture.element('booking-calendar-month').textContent, 'March 2027');
  fixture.api.releaseConfig();
  await flush();
  assert.equal(fixture.element('booking-date').value, '');
  assert.equal(fixture.element('booking-date').max, '2027-02-12');
  assert.equal(fixture.element('booking-calendar-month').textContent, 'February 2027');
  assert.equal(fixture.window.document.querySelector('[data-calendar-month="1"]').disabled, true);
  assert.equal(availability(fixture).length, 0);
});

test('offline fallback request labels actual arrival date and preserves the service night separately', async t => {
  const fixture = await createDomHarness({ offlineConfig: true });
  t.after(() => fixture.close());
  await fixture.choose('2026-12-18', '12:30am');
  fixture.details('Fallback request fixture.');
  fixture.element('booking-form').dispatchEvent(new fixture.window.Event('submit', { bubbles: true, cancelable: true }));
  await flush();
  assert.equal(emails(fixture).length, 1);
  const payload = emails(fixture)[0].body;
  assert.equal(payload.get('Date'), '2026-12-19');
  assert.equal(payload.get('Booking night'), '2026-12-18');
  assert.equal(payload.has('Actual arrival date'), false);
  assert.equal(payload.get('Preferred game'), 'Catan');
  assert.equal(posts(fixture).length, 0);
});

test('overlength notes are stopped before a booking request', async t => {
  const fixture = await createDomHarness();
  t.after(() => fixture.close());
  await fixture.choose('2026-12-18', '19:00');
  fixture.details('x'.repeat(1001));
  await fixture.click('booking-pay-later');
  assert.equal(posts(fixture).length, 0);
  assert.match(fixture.element('booking-status').textContent, /1,000 characters/);
});

test('a failed one-hour search does not hide longer visits or show the wrong free count', async t => {
  const fixture = await createDomHarness();
  t.after(() => fixture.close());
  const respond = fixture.api.respond;
  fixture.api.respond = async (url, init) => {
    const hours = Number(new URL(url).searchParams.get('duration'));
    if (hours === 1) return {status: 503, data: {error: 'Try again'}};
    const result = await respond(url, init);
    for (const slot of result.data.slots ?? []) slot.tablesFree = 4 - hours;
    return result;
  };
  await fixture.change('booking-date', '2026-12-18');
  await fixture.change('booking-time', '19:00');
  assert.equal(fixture.element('booking-time').disabled, false);
  assert.equal(fixture.element('booking-duration').querySelector('option[value="1 hour"]'), null);
  await fixture.change('booking-duration', '2 hours');
  assert.match(fixture.element('booking-time-status').textContent, /2 tables free/);
  await fixture.change('booking-duration', '3 hours');
  assert.match(fixture.element('booking-time-status').textContent, /1 table free/);
  assert.equal(posts(fixture).length, 0);
  assert.deepEqual(fixture.errors, []);
});

for (const page of ['index.html', 'booking.html']) {
  test(page + ': game cards and date shortcuts use the same capacity, quote and selected date as the form', async t => {
    const fixture = await createDomHarness({ page, config: {maxDate: '2026-12-18'} });
    t.after(() => fixture.close());
    const doc = fixture.window.document;
    const pool = doc.querySelector('[data-activity="pool"]');
    assert.match(pool.textContent, /Up to 2 guests/);
    pool.click();
    assert.equal(fixture.element('booking-activity').value, 'pool');
    assert.equal(fixture.element('booking-size').value, '2');
    assert.equal(pool.getAttribute('aria-pressed'), 'true');
    assert.deepEqual([...doc.querySelectorAll('[data-visit-day]')].map(b => b.dataset.visitDay),
      ['2026-12-14', '2026-12-16', '2026-12-17', '2026-12-18']);
    const friday = doc.querySelector('[data-visit-day="2026-12-18"]');
    friday.click();
    await flush();
    assert.equal(fixture.element('booking-date').value, '2026-12-18');
    assert.equal(friday.getAttribute('aria-pressed'), 'true');
    assert.equal(availability(fixture).length, 3);
    for (const request of availability(fixture)) {
      const params = new URL(request.url).searchParams;
      assert.deepEqual([params.get('activity'), params.get('partySize'), params.get('date')], ['pool', '2', '2026-12-18']);
    }
    await fixture.change('booking-time','19:00');
    await fixture.change('booking-duration','2 hours');
    assert.equal(fixture.element('booking-estimate-amount').textContent, '£16.00');
    assert.match(fixture.element('booking-price-note').textContent, /£14\.40/);
    await fixture.change('booking-date','2026-12-17');
    assert.equal(friday.getAttribute('aria-pressed'), 'false');
    assert.equal(fixture.element('booking-duration').value, '');
    assert.doesNotMatch(fixture.element('booking-price-note').textContent, /£/);
    assert.equal(posts(fixture).length, 0);
    assert.deepEqual(fixture.errors, []);
  });
}

for (const page of ['index.html', 'booking.html']) {
  test(page + ': matching bookings require a separate, deliberate choice without changing the request ID', async t => {
    const f = await createDomHarness({ page });
    t.after(() => f.close());
    await f.choose('2026-12-18', '19:00', '2 hours');
    f.details();
    const send = f.window.fetch;
    const requests = [];
    f.window.fetch = (url, options) => {
      if (options.method === 'POST' && new URL(url).pathname === '/api/bookings') {
        const body = JSON.parse(options.body);
        requests.push(body);
        if (body.additionalTableToken !== 'test-acknowledgement') {
          return Promise.resolve({ ok: false, status: 409, json: async () => ({
            error: 'Check for a duplicate', code: 'matching_booking', additionalTableToken: 'test-acknowledgement'
          }) });
        }
      }
      return send(url, options);
    };
    await f.click('booking-pay-now');
    assert.equal(f.element('booking-duplicate').hidden, false);
    assert.equal(f.element('booking-live-actions').hidden, true);
    await f.click('duplicate-back');
    assert.equal(requests.length, 1);
    assert.equal(f.element('booking-live-actions').hidden, false);
    await f.click('booking-pay-now');
    await f.click('duplicate-continue');
    assert.equal(requests.length, 2, 'a second tap alone cannot confirm an extra table');
    await f.click('duplicate-intent');
    await f.click('duplicate-continue');
    assert.equal(requests.length, 3);
    assert.deepEqual(requests[2], { ...requests[0], additionalTableToken: 'test-acknowledgement' });
    assert.equal(f.element('booking-duplicate').hidden, true);
    assert.deepEqual(f.errors, []);
  });
}
