# Booking regression checks

Install the locked development dependencies with `npm ci`.

`npm test` runs the actual website booking/calendar scripts against both HTML entry points in jsdom. It covers winter and BST after-midnight dates, the unchanged service-night API contract, confirmation/calendar links, API date limits including delayed configuration, preferred games and notes for both payment choices, note validation and the offline request fallback. All fetches are answered in memory; no booking, notification, order or payment can reach a real service.

`npm run test:browser` exercises the same local files in Chromium at a 390px mobile viewport. It intercepts every request, including the API and checkout. An installed Playwright Chromium is required; alternatively set `CAFE_BROWSER_EXECUTABLE` to a usable Chromium binary. A path that exists but cannot launch is not a passing browser check.

The DOM suite verifies behaviour, not visual layout or real payment/email delivery. Browser tests must be reported separately if the runtime lacks a usable browser. Real deployment checks are also separate from these offline fixtures.
