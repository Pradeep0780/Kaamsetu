# KAAMSETU — Your shop's right hand

Accounting dashboard for shopkeepers: sales, expenses, profit & loss, investments, and lending/borrowing.

## Pages
- `index.html` — landing page (about us, features, how it works) with **Log in / Sign up** modal (Google or email).
- `dashboard.html` — shopkeeper dashboard with menus: Overview, Transactions, Profit & Loss, Investments, Lending, Settings.

## Run locally
No build step. Serve the folder with any static server:
```
cd KAAMSETU
python3 -m http.server 8080
```
Open http://localhost:8080 .

## Enable real Google + email sign-in (Supabase)
1. Create a free project at supabase.com.
2. Authentication → Providers → **Google**: add a Google OAuth client ID/secret (from Google Cloud Console; add the Supabase callback URL as an authorised redirect URI).
3. Authentication → URL Configuration: add your site URL (and `dashboard.html`) to the redirect allow-list.
4. Paste the Project URL and anon key into `assets/js/config.js`.

Without these keys the app runs in **demo mode** (accounts stored in the browser, Google button signs into a demo account).

## Notes
- Financial data is kept in browser storage (localStorage) per shopkeeper. For multi-device sync, move the `Store` functions in `assets/js/core.js` to a database table.
- Profit = (sale amount − cost price) − expenses. Investments are assets and are not counted as expenses. Cash-in-hand = sales − costs − expenses − investments − lent + repaid + borrowed − repaid.
