# KAAMSETU — Your shop's right hand

Accounting dashboard for shopkeepers: sales, expenses, profit & loss, investments, and lending/borrowing.

## Pages
- `index.html` — landing page (about us, features, how it works) with **Log in / Sign up** modal (Google or email).
- `dashboard.html` — shopkeeper dashboard. Desktop shows a slim forest top bar (☰ menu symbol, brand, Sign out); tapping ☰ slides the left drawer in over the content — logo, vertical menu (Overview … **Bill**), with **Settings pinned at the bottom next to the shop account** (avatar, name, shop; tap to jump straight to your profile) and Sign out beneath it. Tap the ☰ again, tap outside the drawer, pick an item, or press Escape to hide it — it is never permanently in the way. On phones the ☰ hides and a slim top bar + bottom icon bar (7 entries) take over. The Bill page makes a customer invoice (customer name, optional phone/address, goods with qty × rate, discount, totals), prints it or saves it as PDF, keeps a running bill number (INV-0001…), and posts the sale into the ledger so Profit & Loss stays accurate. The linked sale is removed if the bill is deleted.

## Run locally
No build step. Serve the folder with any static server:
```
cd Kaamsetu
python3 -m http.server 8080
```
Open http://localhost:8080 .

## Project layout
```
index.html, dashboard.html   the two pages
privacy.html, terms.html     legal pages (linked from footer, signup, Settings)
manifest.webmanifest, sw.js  installable PWA shell (offline caching of the app shell)
assets/css/style.css         all styles
assets/js/lib.js             shared pure helpers (single source of truth, unit-tested)
assets/js/voice.js           voice input for entry fields — Web Speech API + spoken-number parsing
assets/js/i18n.js            whole-site English ⇄ हिन्दी switcher (Settings → Website language)
assets/js/config.js          app config — APP_NAME, Supabase keys (anon key is public-by-design)
assets/js/core.js            auth (Supabase or local demo), data store, Supabase read/write
assets/js/landing.js         landing page: auth modal, login / sign-up / Google
assets/js/dashboard.js       dashboard: rendering, charts, forms
assets/img/                  brand: kaamsetu-mark.png (nav/favicon), kaamsetu-logo.png (wordmark)
supabase/schema.sql          tables, row-level security, triggers, indexes for the cloud backend (+ optional `bills` table for cloud sync of invoices)
tests/                       node:test unit + integration tests (see below)
tests_smoke/smoke.js         headless boot check of both pages (needs jsdom)
```

## Enable real Google + email sign-in (Supabase)
1. Create a free project at supabase.com.
2. **Create the tables and row-level security.** Open the SQL editor and run `supabase/schema.sql` from this repo. It creates the `sales`, `expenses`, `investments` and `loans` tables, RLS policies that scope every row to its owner (`user_id = auth.uid()`, a shop only ever sees its own rows) and indexes. Without this step cloud sync cannot work; the anon key committed in `config.js` is public, so without RLS anyone could read every other shop's data. This matches the live `kaamsetu` project (ref `tjuqkztnlyvydbhfikxe`), which already has these tables and policies.
3. Authentication → Providers → **Google**: add a Google OAuth client ID/secret (from Google Cloud Console; add the Supabase callback URL as an authorised redirect URI).
4. Authentication → URL Configuration: add your site URL (and `dashboard.html`) to the redirect allow-list.
5. Paste the Project URL and anon key into `assets/js/config.js` — or, better, copy `assets/js/config.local.js.example` to `assets/js/config.local.js` and put them there so your real keys stay out of git.

Without these keys the app runs in **demo mode** (accounts stored in the browser, Google button signs into a demo account).

## Tests
Requires Node.js 22+ (no npm dependencies).
```
npm test          # unit + integration tests (lib.js helpers, auth, Store, Remote.push diff)
npm run check     # syntax-check all JavaScript
node tests_smoke/smoke.js   # optional: headless boot of both pages (npm install --no-save jsdom first)
```
CI (`.github/workflows/ci.yml`) runs both on every push and pull request, and verifies that every `assets/...` file referenced by the HTML actually exists.

## Install as an app (Android / Chrome / desktop)
The site is a full PWA: open https://kaamsetu-puce.vercel.app on a phone, tap the browser menu → **Add to Home screen** (or "Install app"). The app installs with the Kaamsetu icon and opens full-screen — no Play Store needed. Offline support covers the app shell; your data syncs when back online.

## Android APK
A signed APK cannot be built in this repo's environment (no Android SDK/Java), but the app is PWA-ready so Google's **PWABuilder** (https://www.pwabuilder.com) can produce a signed APK/AAB in minutes from the deployed URL: paste the site URL → Package for stores → Android → Generate. For a full-screen TWA without a browser bar, Google gives a signing fingerprint — share it and we can add the `/.well-known/assetlinks.json` that verifies it.

## Notes
- Bills: every saved bill is stored per shopkeeper in the browser and mirrored to Supabase only when the optional `bills` table exists (SQL included at the bottom of `supabase/schema.sql`). Without it, bills stay on the device while the linked sale row still syncs through `sales`.
- Financial data is kept in browser storage (localStorage) per shopkeeper, and mirrored to Supabase when cloud mode is configured. Cloud writes only touch rows that changed since the last successful sync; a local mirror of the data is always kept on the device, so a sync failure never loses work.
- Multi-device use: rows added on another device are never deleted by your saves, but a concurrent edit to the *same* row can be overwritten (last writer wins — the live database has no `updated_at`). To fix that, add the optional `updated_at` columns described at the bottom of `supabase/schema.sql` and reconcile against the server before overwriting.
- Profit = (sale amount − cost price) − expenses. Investments are assets and are not counted as expenses.
- Lending "collected" counts only repayments dated within the selected month.
