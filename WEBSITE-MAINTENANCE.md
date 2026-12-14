# Website maintenance

Canonical site: https://theboardgamecafe.co.uk/ · GitHub Pages publishes main.

## Homepage and booking layout

The homepage keeps the café's earlier photo hero, Playfair Display / Montserrat fonts, rounded buttons and venue sections. The calendar and two-step table planner stay embedded on the home page and on `booking.html`. `mobile-layout.css` and `mobile-layout.js` maintain compact navigation and phone spacing while `booking.css` and `booking.js` own the booking flow. Keep the planner markup in both entry points in sync.

The planner collects visit details, shows the per-table estimate and then reveals contact details after Review your plan. Edit visit details preserves the entered values. Live mode confirms through the app API; only the offline fallback booking request needs the café to confirm availability. Validate both entry points after booking changes.

## Motion

Added 17 November 2026 at the owner's request, using GSAP, Lenis and effects modelled on React Bits. Every page loads `motion.css` in the head and, at the end of the body, `assets/vendor/gsap.min.js`, `assets/vendor/SplitText.min.js`, `assets/vendor/lenis.min.js` and `motion.js`. Versions, licences and how the Lenis file was built are in `assets/vendor/README.md`. The libraries are self-hosted because the CSP allows same-origin scripts only.

What it does:

- **Hero intro** on every page with a `.hero`: the headline rises word by word, then the rest follows. The highlighted words (`.brand-emphasis`, `.neon`) get a slow gold shimmer afterwards.
- **Scroll reveals**: section headings slide up line by line; cards, photos and icons fade, unveil or draw in as they come into view.
- **Scrolling strip** under the home hero (`.mo-marquee` in `index.html`). It drifts by itself and speeds up with the scroll. The words are things the café already advertises; edit the list in `index.html` if the offer changes.
- **Google rating** counts up when it first appears.
- **Sparks** on buttons and main links when clicked.
- **Mouse only**: Lenis smooth scrolling, a gentle push-in on the home hero photo, a spotlight on cards, tilting photo cards and primary buttons that lean towards the cursor. Phones and tablets keep native scrolling and get none of these.

Rules to keep when changing it:

- Content must be visible without the script. `motion.css` holds the hero text back for at most 1.7 seconds and then shows it by itself; `motion-noscript.css` removes that hold when JavaScript is off. Below the hero, only `motion.js` hides anything, only if it is below the fold when the script starts, and a backstop shows anything left hidden on screen.
- `prefers-reduced-motion: reduce` switches the whole layer off. Keep it that way.
- Forms and the booking planner are never hidden or moved (`SKIP` in `motion.js`). The menu catalogue, legal text, game cards and leaderboards are also left alone.
- Headings are only split when that leaves their size unchanged (`splitSafely`), otherwise they fade. Do not remove that check: a tight heading wraps differently once split and the page jumps.
- Do not add GSAP's ScrollTrigger without retesting phones. It resets the scroll position when it refreshes, which cut short the native smooth jump to `/#book` on phones during testing. Reveals use IntersectionObserver instead, and nothing writes the scroll position on touch screens.
- Thirteen pages have `style-src 'self'` with no `'unsafe-inline'`. Set styles through `element.style` only, never with style attributes or `<style>` tags.
- `google-reviews.js` replaces the rating and review cards after load, so the reviews block is revealed as a whole and the spotlight is attached on hover.

To switch it all off, remove the `motion.css` link, the `<noscript>` link beside it and the four script tags from every page, and delete the `.mo-marquee` block from `index.html`. Removing only the scripts leaves the hero text waiting on its hold at every page load. Bump the `?v=` strings on `motion.css` and `motion.js` together when either changes. Before publishing a change, check phone and desktop widths for console and CSP errors, `/#book` opened from another page on a phone, the booking planner, the pull-down menu, and reduced motion.

## Website and app together

Keep `cafe-ui.css` and `cafe-calendar.js` byte-identical with their copies in `web/` in `theboardgamecafe/the-board-game-cafe-preview`. These files own the shared colours, mobile Home / Book / Join / Menu bar, review cards and calendar. Each booking flow supplies its date limits and availability predicate; selecting a date updates its original date input. `setupCafeCalendar` returns a `refresh()` method so an asynchronously received booking window can update the visible calendar. Both live booking flows check station availability on the server; the website retains a separate request fallback.

Mobile navigation uses the original brand header with an expandable vertical menu below 1100px and four bottom shortcuts below 900px. Keep the four bottom links and their active states consistent across the website and app. Verify the menu with a keyboard, phone widths, safe areas and the footer when editing shared navigation.

The home page includes the previously published 4.9/5 Google rating and two review excerpts. These are the fallback content. `google-reviews.js` replaces them with the live rating, review count and up to four reviews from Google Maps Platform (Maps JavaScript API, Place class) once `data-maps-key` on `#google-reviews` holds a browser key restricted to this domain and to the Maps JavaScript API and Places API (New). With no key, a blocked script or a failed lookup, the fallback stays. Google does not allow review content to be stored, so do not copy live reviews into the HTML. The home page CSP allows maps.googleapis.com and maps.gstatic.com for this; check the browser console for CSP errors after any change. Keep the reviewer name, "Google Maps" attribution and Report link on each card.

## Keep information consistent

- Hours appear in booking.html, contact.html, index.html, FAQ/structured data and booking.js (UK service-day schedule). Update all together only after owner confirmation.
- Seating prices appear on several pages and schema. The owner confirmed on 14 December 2026 that £8 per hour per table applies to all seated visits, including dessert/drink-only visits; food and drinks are separate and takeaway is available. The owner removed the £15 first-hour offer with four drinks on 12 November 2026; do not reintroduce it.
- Menu.html contains in-café highlights. Uber Eats prices and stock are a different source; never copy delivery prices into the café menu automatically.
- Parking/access: free on-site parking, step-free street-level entry, accessible parking, no accessible toilet. Private hire: £100/hour exclusive whole venue, three-hour minimum (£300), food/refreshments separate, £50 outside-food fee, no café VAT added. This existing owner-approved rate was recovered from the 30 October visibility/action-plan record. The owner's current maximum venue capacity is 75 guests, confirmed on 14 December 2026; this supersedes earlier capacity figures and does not itself certify a fire assessment. The agreed quote confirms catering and access.
- The owner confirmed on 14 December 2026 that the £50/hour in-café birthday/group offer uses the existing venue setup, games and seating as they are, with food and drinks separate. Do not imply exclusive use, bespoke decoration or catering is included. Off-site games hire is a separate offer.
- Movie requests require verified screening permissions and setup. Publish dated events only when confirmed.

## Open game sessions

The Games page also reads the café app. `#game-calendar` carries `data-games-api` (the app's address, which must also be in that page's `connect-src`). When the app's `/api/config` reports `features.groups` as true, the page lists the open games from `/api/groups` beside any rows in `game-sessions.json`, each with a “Join this game” link that opens that game in the app, and the Host a game button goes to the app. The list is read again each minute while the page is on screen. If the app has games switched off or cannot be reached, the page keeps its enquiry wording and shows only `game-sessions.json`. Never point `data-games-api` at a test or preview service.

The Games page reads `game-sessions.json`. Add a row once the café has confirmed the session and table. Each row needs `status` set to `confirmed`, a public `title`, `startsAt` in ISO 8601 format with a UTC offset or Z, `durationMinutes` as a positive whole number and `seatsOpen` as a non-negative whole number. Optional `level` and `host` strings appear on the public card. Use an agreed public host label.

Update `seatsOpen` as you confirm places. A row with zero seats shows Full. Remove cancelled sessions or set `status` to `cancelled`. Dates display in UK time, with Friday to Sunday under This weekend. Seat requests open a WhatsApp draft for the visitor to send. Host enquiries use the existing contact form.

## Ordering from the menu page

`menu.html` has a hidden “Order to your table” button (`#order-in-app`) that `menu-order.js` shows while the café app reports `features.ordering` as true. It links to the app's ordering page. The app sells from the same menu at the same café prices (`server/cafe-menu.json` in the app's repository), so when an item or price changes, change `menu.html` and that file together. Never point `data-order-api` at a test or preview service.

## Leaderboards

`leaderboards.html` also reads the café app. `.leaderboard-grid` carries `data-boards-api` (the app's address, which must also be in that page's `connect-src`). When the app's `/api/config` reports `features.groups` as true, the page shows the app's boards from `/api/players/leaderboard` instead of `leaderboards.json`: FC 27 and Chess by skill level, and the boxing machine with a **This month** board (shown first) and an **All time** board. Text marked `data-live` is swapped for its live wording at the same time. If the app has games switched off or cannot be reached, the page reads `leaderboards.json` as described below. Never point `data-boards-api` at a test or preview service.

`leaderboards.html` reads the public `leaderboards.json` feed, with separate `fc27`, `chess` and `boxing` arrays. Start empty until the café has verified entries. Use a stable `playerId`, an agreed public `displayName` of up to 60 characters, `verified` set to `true` and `verifiedAt` as an ISO 8601 timestamp including a timezone. Keep contact details out of this public file.

FC 27 and Chess entries use a numeric `rating` from 1 to 4, in steps of 0.1, reviewed by café staff. The labels are Beginner below 2, Developing below 3, Skilled below 4 and Elite at 4. The latest verified rating for each player counts. Boxing entries use an integer `score` from 0 to 999, with the highest verified attempt per player counting. Equal ratings or scores share a competition rank, such as 1, 1, 3. The boards are ongoing standings. Competition dates, reset periods and prizes need owner-confirmed rules before publication.

## Forms and privacy

`enquiry.js` and the offline request fallback in `booking.js` send to the existing Web3Forms account. A successful HTTP response must contain `success:true`. Live bookings send preferred games and notes in the app API request; server-side persistence and notifications replace the auxiliary Web3Forms message. Test failures as well as success; verify actual inbox delivery separately without making an unapproved booking, payment or outbound message during QA.

site.js emits local dataLayer/custom events. The optional statistics.js collector counts only consented allowlisted page/action events, without form text or contact details. Thank-you events require a recent one-use session receipt, and success counts require a validated successful form response. Google Analytics is not connected; do not claim Google attribution, unique visitors or field Core Web Vitals from the aggregate counters.

The CSP allows same-origin scripts only. Keep code in external scripts and update cache version strings with asset changes. No cookies for ads/analytics currently load; disclose new providers before deployment.

## Before publishing

Check links/fragments, heading structure, JSON-LD and matching visible information. Exercise closed Tuesdays, UK midnight slots, invalid form, failure/retry/confirmed response, mobile menu and keyboard focus. Check390/768/1440px and zoom with real installed browsers; source checks are not a substitute for devices. Verify live pages and inbox routing after successful Pages deployment.

## Account-level items

Enable Enforce HTTPS in GitHub Pages if HTTP still serves the site. Registrar forwarding should preserve paths from the old domain. Search Console, analytics account/property, current complete menu, reconciled hours/offer and game inventory remain owner inputs.


## Completion pass, 4 November 2026

Optional aggregate statistics: statistics.js/statistics.css; disabled until explicit opt-in, no visitor IDs or form values; DNT/GPC respected. Endpoint is the existing H&V website-service /api/statistics with fixed origin/page/event allowlists. Coordinate new page paths with the service allowlist. Keep policy wording and consent controls in sync. 

Protected operational console: https://hollin-and-vale-enquiries.r9shbntmg2.chatgpt.site/admin — owner ChatGPT sign-in required; no public records. It shows H&V enquiries and statistics for both websites, excludes QA by default and does not send email notifications. SITE_ADMIN_EMAIL stays secret in hosting runtime. Existing enquiry API and CORS are unchanged.

Fonts now use exact self-hosted approved WOFF2 files in assets/fonts with OFL licences and critical preloads; preserve their declared weights. The Google rating on the homepage is maintained manually. Keep the review link alongside it.


## Owner-confirmed updates, 11 November 2026

Confirmed by the owner on 11 November 2026 and published across the site:

- Tuesdays are still closed. The owner plans to open for Champions League match nights shortly; the site says "coming soon" until a start date and opening time are confirmed. Update hours, booking.js and the live sport page together when it starts.
- All food served is halal (home, menu, desserts, FAQ, party pages, private hire, llms.txt, homepage schema).
- Birthday/group bookings are advertised from £50 an hour for the existing in-café setup, games and seating, with food/drinks separate (clarified by the owner on 14 December 2026). Off-site games hire remains a distinct offer.
- Private hire: maximum venue capacity 75 guests (owner update, 14 December 2026), 50% deposit to confirm, cancellations at least 24 hours before the event. Keep the existing £100/hour, three-hour minimum exclusive-hire terms.
- Walk-ins are welcome; booking is recommended on busy evenings.
- About page now says the café is owned and run by two friends who bought it from the previous owners. Names are not published.
- Leaderboards and My account were removed from the primary navigation (boards are empty and accounts are not open yet). Leaderboards is linked from the footer; restore both to the navigation when they launch.

## Instant table bookings (on)

The booking form on `index.html` and `booking.html` confirms tables straight away. `data-booking-api` on `#booking-form` holds the address of the live booking server (`theboardgamecafe/the-board-game-cafe-preview`, running in its `venue` mode on Render with a persistent disk): `https://app.theboardgamecafe.co.uk`. That address is a GoDaddy `CNAME` record (`app`) pointing at the Render service, which also still answers at `https://the-board-game-cafe-preview.onrender.com`.

- The planner asks the server for free tables (`/api/availability`), shows the total, and books with `POST /api/bookings` and `payment: "venue"` (pay at the café). Guests get an on-page confirmation with their reference, a calendar file and a private link to view or cancel the booking.
- The API request includes optional `preferredGame` (up to 120 characters; the existing website input allows 80) and `notes` (up to 1,000 characters) for both pay-at-café and prepaid bookings. These fields are saved with the booking and shown to staff. The backend sends booking notifications from that saved record; the website does not send a second Web3Forms message. Staff manage bookings in `/staff`, the one diary for online bookings, walk-in holds and cancellations. Release the matching backend support before the website change.
- A "Pay now" button appears only when the server reports that card payments are on (`features.prepay` in `/api/config`). It holds the table with its preferred game and notes, sends the guest to Stripe's payment page, and Stripe returns them to their booking in the app (`app.theboardgamecafe.co.uk`). The server emails the guest and the café once the payment is in, and handles cancellations and refunds. A checkout redirect is not a confirmed payment.
- Availability and booking API `date` remain the service-night date; `start` is the canonical instant. A Friday-night 00:30 booking arrives on Saturday. The website derives the actual London arrival date from `start` for review/confirmation, labels late options "next day", and uses the server's calendar link. The fallback request puts the actual arrival date in `Date` and records the earlier `Booking night` separately.
- `/api/config` supplies `minDate` and `maxDate`. Apply both to the native date input and refresh the shared calendar. Out-of-window dates are blocked before an availability request; late configuration clears an invalid selection and clamps the displayed month.
- If the server cannot be reached when the page loads, the form falls back to the old booking request (Web3Forms email, then `booking-thanks.html`), so the static wording in the HTML still describes a request. `booking.js` swaps in the instant-booking wording once the server answers.
- Bigger groups (five or more), parties and private hire stay as enquiries.

If the server moves to another address: change `data-booking-api` in both pages, change the same address in `connect-src` in both pages' Content-Security-Policy, make sure the server's `CAFE_WEB_ORIGINS` includes `https://theboardgamecafe.co.uk,https://www.theboardgamecafe.co.uk`, and bump the `booking.js` cache version. To switch instant bookings off, empty `data-booking-api` in both pages. Never point the live site at a server without persistent storage: its bookings would be lost on a restart.

## Regression checks and content alignment, 14 December 2026

`npm ci` installs the locked development-only test dependencies. `npm test` executes the real booking/calendar scripts and both HTML entry points in a DOM harness with an in-memory API: winter/BST after-midnight dates, service-night payloads, confirmation/calendar links, minimum/maximum dates, delayed configuration, preferred games/notes, note validation and the offline fallback. It cannot send a real booking, payment or notification. `npm run test:browser` preserves separate Chromium checks at a mobile viewport; see `tests/README.md` for the browser prerequisite. Report a missing/unusable browser as blocked, rather than treating a DOM test as visual verification.

The December content pass uses the current 75-guest maximum, seated-visit pricing including dessert/drink-only visits and takeaway, and the clarified £50/hour existing-setup group offer. Private-hire prices and all 64 café menu prices remain unchanged. Stale dated GTA release claims were removed; booking a PS5 booth does not confirm a particular game's availability. Tuesday remains closed and screenings require fixture confirmation. The app uses the shared café wordmark/style without changing the byte-identical `cafe-ui.css` contract.
