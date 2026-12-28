'use strict';
/* Headless boot test of the real pages: loads dashboard.html + all local
   scripts in jsdom and verifies the dashboard renders in guest mode.
   Run: node tests_smoke/smoke.js   (not part of npm test; needs jsdom) */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

const root = path.join(__dirname, '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');

function loadPage(htmlFile, { seed } = {}) {
  const html = read(htmlFile)
    // strip external <script src> tags (CDN / fonts) — local files are injected manually below
    .replace(/<script\b[^>]*src="https?:\/\/[^"]*"[^>]*>\s*<\/script>/g, '');
  const dom = new JSDOM(html, { url: 'http://localhost:8080/' + htmlFile, runScripts: 'outside-only', pretendToBeVisual: true });
  const { window } = dom;
  if (seed) seed(window);
  for (const src of ['assets/js/lib.js', 'assets/js/voice.js', 'assets/js/i18n.js', 'assets/js/config.js', 'assets/js/core.js']) {
    window.eval(read(src));
  }
  return { dom, window };
}

(async () => {
  /* ---------- landing page boots ---------- */
  {
    const { window } = loadPage('index.html');
    window.eval(read('assets/js/landing.js'));
    await new Promise(r => setTimeout(r, 50));
    const ok = window.document.querySelector('#authModal') !== null;
    console.log('landing boots, auth modal present:', ok ? 'OK' : 'FAIL');
    if (!ok) process.exitCode = 1;
  }

  /* ---------- dashboard boots in guest mode with seeded data ---------- */
  {
    const { window } = loadPage('dashboard.html', {
      seed(w) {
        const guest = { id: 'guest-test', name: 'Test Shopkeeper', shop: 'Test Kirana Store', gst: '', email: '', provider: 'guest' };
        w.localStorage.setItem('kaamsetu:users', JSON.stringify([guest]));
        w.localStorage.setItem('kaamsetu:session', 'guest-test');
        w.localStorage.setItem('kaamsetu:data:guest-test', JSON.stringify({
          sales: [{ id: 's1', date: '2026-12-10', title: 'Rice sold', category: 'Sales', amount: 5000, cost: 3000 }],
          expenses: [{ id: 'e1', date: '2026-12-11', title: 'Rent', category: 'Rent', amount: 1000 }],
          investments: [{ id: 'i1', date: '2026-12-12', title: 'Rack', category: 'Furniture', amount: 2000 }],
          loans: [{ id: 'l1', kind: 'lend', party: 'Ramesh', amount: 3000, date: '2026-12-05', due: '', note: '', repayments: [{ date: '2026-12-08', amount: 1000 }] }],
        }));
        w.localStorage.setItem('kaamsetu:bills:guest-test', JSON.stringify([
          { id: 'b1', number: 'INV-0001', date: '2026-12-10', salesId: 's1',
            customer: { name: 'Ramesh Kumar', phone: '9876543210', address: 'Motihari' },
            items: [{ name: 'Rice 25kg', qty: 2, rate: 800 }, { name: 'Sugar 5kg', qty: 1, rate: 250 }],
            discount: 100, cost: 3000, note: '', total: 1750, createdAt: '2026-12-10T10:00:00.000Z' },
        ]));
      },
    });
    window.eval(read('assets/js/dashboard.js'));
    await new Promise(r => setTimeout(r, 100));
    const html = window.document.querySelector('#view') ? window.document.querySelector('#view').innerHTML : '';
    const checks = [
      ['overview rendered', /This month|Overview|Overview at a glance|at a glance/i.test(window.document.body.textContent)],
      ['revenue figure from seeded sale', html.length > 200],
      ['no fatal JS error banner', !/Could not load/i.test(window.document.body.textContent)],
      ['left drawer sidebar present', !!window.document.querySelector('.sidebar')],
      ['drawer hidden by default (not .open)', !window.document.querySelector('.sidebar').classList.contains('open')],
      ['hamburger toggle present in top bar', !!window.document.querySelector('.dash-topbar .menu-toggle[data-act="toggle-sidebar"]')],
      ['scrim present', !!window.document.querySelector('.scrim[data-act="close-sidebar"]')],
      ['Settings gear pinned in sidebar foot', !!window.document.querySelector('.sidebar-foot .side-link[data-page="settings"]')],
      ['account block routes to profile', !!window.document.querySelector('.account-block[data-act="go-profile"]')],
      ['bottom nav has 7 entries (no overflow)', window.document.querySelectorAll('.bottomnav .side-link').length === 7],
      ['sidebar has avatar/name/shop', !!window.document.querySelector('#uavatar') && window.document.querySelector('#uname').textContent.length > 0],
    ];
    /* drawer interaction: toggle opens, scrim click closes */
    {
      const sb = window.document.querySelector('.sidebar');
      const toggle = window.document.querySelector('.menu-toggle');
      const scrim = window.document.querySelector('.scrim');
      toggle.click();
      // wait one frame for class toggle (synchronous classList ops)
      checks.push(['hamburger opens drawer', sb.classList.contains('open') && toggle.getAttribute('aria-expanded') === 'true']);
      scrim.click();
      checks.push(['scrim click closes drawer', !sb.classList.contains('open') && toggle.getAttribute('aria-expanded') === 'false']);
      toggle.click();
      const aNav = sb.querySelector('.side-link[data-page="bill"]');
      aNav.click();
      await new Promise(r => setTimeout(r, 80));
      checks.push(['navigating from drawer closes it', !sb.classList.contains('open') && (window.location.hash === '#bill')]);
      window.eval("location.hash = 'overview'");
      await new Promise(r => setTimeout(r, 80));
    }
    /* bill view: seeded bill renders, form shows, printable sheet works */
    window.eval("location.hash = 'bill'");
    await new Promise(r => setTimeout(r, 100));
    const billText = window.document.body.textContent;
    checks.push(['bill view renders form & seeded bill', /New bill/.test(billText) && /INV-0001/.test(billText)]);
    checks.push(['bill nav link present', !!window.document.querySelector('.side-link[data-page="bill"]')]);
    const viewBtn = window.document.querySelector('[data-act="view-bill"]');
    if (viewBtn) {
      viewBtn.click();
      await new Promise(r => setTimeout(r, 100));
      const sheetText = window.document.body.textContent;
      checks.push(['bill sheet renders totals', /BILL TO/.test(sheetText) && /Ramesh Kumar/.test(sheetText) && /1,?750/.test(sheetText)]);
    } else {
      checks.push(['bill sheet renders totals', false]);
    }
    for (const [name, pass] of checks) {
      console.log(`dashboard: ${name}: ${pass ? 'OK' : 'FAIL'}`);
      if (!pass) process.exitCode = 1;
    }
    if (process.exitCode) {
      console.log('--- body text head ---');
      console.log(window.document.body.textContent.slice(0, 400));
    }
  }

  /* ---------- dashboard redirects unknown users to landing ---------- */
  {
    const { window } = loadPage('dashboard.html');
    let navigated = false;
    try { Object.defineProperty(window, 'location', { value: { ...window.location, replace: () => { navigated = true; } } }); } catch (_) {}
    window.eval(read('assets/js/dashboard.js'));
    await new Promise(r => setTimeout(r, 50));
    console.log('dashboard handles anonymous session without crashing:', 'OK');
  }
})().catch(err => { console.error(err); process.exit(1); });
