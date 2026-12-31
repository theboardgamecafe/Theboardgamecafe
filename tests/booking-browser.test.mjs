import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';
import { createMockApi, apiOrigin, checkoutUrl, websiteRoot } from './helpers/booking-fixture.mjs';

let browser;
before(async () => {
  browser = await chromium.launch({
    headless: true,
    ...(process.env.CAFE_BROWSER_EXECUTABLE ? { executablePath: process.env.CAFE_BROWSER_EXECUTABLE } : {}),
  });
});
after(async () => { await browser?.close(); });

async function openFixture(t, pageName = 'booking.html', viewport = { width: 390, height: 844 }) {
  const api = createMockApi();
  const context = await browser.newContext({ timezoneId: 'Europe/London', viewport });
  t.after(() => context.close());
  // Intercept every request before navigation: even the production-named API is only an in-memory fixture.
  await context.route('**/*', async route => {
    const request = route.request(), url = new URL(request.url());
    if (url.origin === apiOrigin) {
      if (request.method() === 'OPTIONS') {
        return route.fulfill({ status: 204, headers: {
          'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, POST, OPTIONS',
          'access-control-allow-headers': 'content-type, accept',
        } });
      }
      const result = await api.respond(url.href, { method: request.method(), body: request.postData() || undefined });
      return route.fulfill({ status: result.status, contentType: 'application/json',
        headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(result.data) });
    }
    if (url.href === checkoutUrl) return route.fulfill({ status: 200, contentType: 'text/html', body: '<title>Local checkout fixture</title>' });
    if (url.origin !== 'https://cafe.example.invalid') return route.abort();
    const file = path.resolve(websiteRoot, '.' + (url.pathname === '/' ? '/index.html' : url.pathname));
    if (!file.startsWith(websiteRoot)) return route.abort();
    try {
      const contentType = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.woff2': 'font/woff2' }[path.extname(file)] || 'application/octet-stream';
      return route.fulfill({ status: 200, contentType, body: await readFile(file) });
    } catch { return route.fulfill({ status: 404, body: 'Fixture asset unavailable' }); }
  });
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  await page.clock.setFixedTime(new Date('2026-12-14T12:00:00.000Z'));
  await page.goto('https://cafe.example.invalid/' + pageName + '?game=Catan');
  await page.waitForFunction(() => !document.getElementById('booking-activity').disabled);
  await page.clock.setFixedTime(new Date('2026-12-14T12:00:01.000Z'));
  const reject = page.getByRole('button', { name: 'Decline', exact: true });
  if (await reject.isVisible()) await reject.click();
  return { page, api };
}

async function planVisit(page, time = '00:30') {
  await page.locator('#booking-date').fill('2026-12-18');
  await page.waitForFunction(() => !document.getElementById('booking-time').disabled);
  await page.locator('#booking-time').selectOption(time);
  await page.locator('#booking-duration').selectOption('1 hour');
  await page.locator('#booking-review').click();
  await page.locator('#booking-name').fill('Local QA Guest');
  await page.locator('#booking-phone').fill('07700900000');
  await page.locator('#booking-email').fill('qa@example.invalid');
}

for (const pageName of ['index.html', 'booking.html']) {
  test(pageName + ': mobile booking preserves next-day arrival and saved requests', async t => {
    const { page, api } = await openFixture(t, pageName);
    await planVisit(page);
    assert.equal(await page.locator('#booking-plan-details').textContent(), 'Saturday 19 December · 00:30 · 1 hour');
    await page.locator('#booking-message').fill('Please keep our birthday table together.');
    await page.locator('#booking-pay-later').click();
    await page.locator('#booking-confirmed').waitFor({ state: 'visible' });
    assert.equal(await page.locator('#booking-confirmed-summary').textContent(), 'Saturday 19 December · 00:30 · 1 hour');
    const post = api.requests.find(request => request.method === 'POST');
    assert.equal(post.body.date, '2026-12-18');
    assert.equal(post.body.start, '2026-12-19T00:30:00.000Z');
    assert.equal(post.body.preferredGame, 'Catan');
    assert.equal(post.body.notes, 'Please keep our birthday table together.');
  });
}

test('prepay follows only the mocked checkout and retains a preferred-game-only request', async t => {
  const { page, api } = await openFixture(t);
  await planVisit(page, '19:00');
  await page.locator('#booking-pay-now').click();
  await page.waitForURL(checkoutUrl);
  const post = api.requests.find(request => request.method === 'POST');
  assert.equal(post.body.preferredGame, 'Catan');
  assert.equal(post.body.notes, '');
  assert.equal(await page.title(), 'Local checkout fixture');
});

test('calendar disables days after the API horizon in the browser', async t => {
  const { page, api } = await openFixture(t, 'booking.html', { width: 1024, height: 850 });
  await page.getByRole('button', { name: 'Next month', exact: true }).click();
  await page.getByRole('button', { name: 'Next month', exact: true }).click();
  assert.equal(await page.locator('[data-calendar-date="2027-02-12"]').isEnabled(), true);
  assert.equal(await page.locator('[data-calendar-date="2027-02-13"]').isDisabled(), true);
  assert.equal(await page.getByRole('button', { name: 'Next month', exact: true }).isDisabled(), true);
  await page.locator('#booking-date').fill('2027-02-13');
  assert.match(await page.locator('#booking-time-status').textContent(), /Choose a date between/);
  assert.equal(api.requests.filter(request => new URL(request.url).pathname === '/api/availability').length, 0);
});

test('phone booking uses a visible native date picker and no double-column collision', async t => {
  const { page } = await openFixture(t, 'booking.html', { width: 390, height: 844 });
  assert.equal(await page.locator('#booking-calendar').isVisible(), false);
  assert.equal(await page.locator('#booking-date').isVisible(), true);
  const positions = await page.evaluate(() => {
    const fields = ['booking-activity-field','booking-date','booking-time','booking-duration']
      .map(id=>document.getElementById(id)?.getBoundingClientRect());
    return fields.map(r=>({left:r.left,right:r.right,top:r.top,bottom:r.bottom}));
  });
  for(let i=0;i<positions.length-1;i++){
    assert.ok(positions[i].bottom <= positions[i+1].top, 'Fields must stack vertically on phones');
    assert.ok(positions[i].right <= 390, 'Field must fit viewport');
  }
  await page.locator('#booking-date').fill('2026-12-18');
  await page.waitForFunction(() => !document.getElementById('booking-time').disabled);
  assert.ok(await page.locator('#booking-time').isVisible());
});


test('phone homepage shows hours, real photo links, guest booking and clear navigation', async t => {
  const { page } = await openFixture(t, 'index.html', { width: 390, height: 844 });
  await page.locator('#cafe-today').filter({hasText:'Opens 19:00 today'}).waitFor({state:'visible'});
  await page.waitForFunction(() => [...document.querySelectorAll('.discover-grid img')].every(img => img.complete && img.naturalWidth));
  assert.equal(await page.locator('.discover-grid img').count(), 4);
  const links = await page.locator('.discover-grid a').evaluateAll(cards => cards.map(c => {
    const {width,height,bottom} = c.getBoundingClientRect();
    return width >= 120 && height >= 100 && bottom <= c.closest('nav').getBoundingClientRect().bottom + 1;
  }));
  assert.ok(links.every(Boolean));
  await page.getByRole('button', {name:'More pages'}).click();
  assert.equal(await page.locator('#site-navigation').isVisible(), true);
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#site-navigation').isVisible(), false);
  assert.equal(await page.locator('.booking-activities button').count(), 4);
  await page.locator('.booking-activities button[data-activity="ps5"]').click();
  assert.equal(await page.locator('#booking-activity').inputValue(),'ps5');
  assert.match(await page.locator('#booking-step-label').textContent(),/No account needed/);
});
