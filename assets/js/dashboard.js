/* KAAMSETU shopkeeper dashboard: Profit · Loss · Investment · Lend */
(async function () {
  const { Auth, Store, Remote, $, $$, esc, money, uid, today, toast, hasSupabase } = KS;

  const user = await Auth.current();
  if (!user) { location.replace('index.html'); return; }

  // Cloud (Supabase) for real accounts; browser storage for guest / demo
  let cloud = hasSupabase() && user.provider !== 'guest';
  let D = Store.empty();
  if (cloud) {
    try {
      D = await Remote.load();
    } catch (err) {
      // Cloud unavailable (offline, misconfigured, permissions) — fall back to the
      // browser store so the app stays usable and the user can still work locally.
      cloud = false;
      D = Store.load(user.id);
      toast('Could not reach the cloud — working from this browser for now. ' + (err.message || 'check connection'));
    }
  } else {
    D = Store.load(user.id);
  }
  const clone = x => JSON.parse(JSON.stringify(x));
  let snapshot = clone(D);
  let queue = Promise.resolve();
  let period = today().slice(0, 7);                       // 'YYYY-MM' (selected month)

  // Called after every change. Cloud writes run in order, in the background.
  // The snapshot is advanced only after a push succeeds — if a push fails, the
  // next save diffs from the last snapshot the server actually accepted, so a
  // transient error never silently drops edits. A local mirror is always kept
  // so the browser still has a copy if the cloud is unreachable.
  const save = () => {
    Store.save(user.id, D);
    if (!cloud) return;
    const prev = snapshot, next = clone(D);
    queue = queue
      .then(() => Remote.push(prev, next))
      .then(() => { snapshot = next; })
      .catch(err => toast('Cloud sync failed: ' + (err.message || 'check connection') + ' — saved on this device, will retry on next edit'));
  };
  /* ---------- bills (customer invoices) ---------- */
  const billsKey = () => 'kaamsetu:bills:' + user.id;
  let BILLS = [];
  let billsCloud = cloud;            // flips to false when the `bills` table does not exist yet
  let billsSnapshot = [];
  const loadBillsLocal = () => { try { return JSON.parse(localStorage.getItem(billsKey())) || []; } catch (e) { return []; } };
  const persistBills = () => {
    try { localStorage.setItem(billsKey(), JSON.stringify(BILLS)); } catch (e) { /* storage unavailable */ }
    if (!cloud || !billsCloud) return;
    const prev = billsSnapshot, next = clone(BILLS);
    queue = queue
      .then(() => Remote.pushBills(prev, next))
      .then(() => { billsSnapshot = next; })
      .catch(err => {
        if (Remote.isMissingTable(err)) billsCloud = false;
        toast('Bill sync failed — bill saved on this device. ' + (err.message || ''));
      });
  };
  if (cloud) {
    try {
      BILLS = await Remote.loadBills();
      billsSnapshot = clone(BILLS);
    } catch (err) {
      if (Remote.isMissingTable(err)) {
        billsCloud = false;
        toast('Tip: create the `bills` table (see supabase/schema.sql) to sync bills across devices — bills stay on this device for now.');
      } else {
        toast('Could not load bills from cloud — using this device copy.');
      }
      BILLS = loadBillsLocal();
      billsSnapshot = clone(BILLS);
    }
  } else {
    BILLS = loadBillsLocal();
    billsSnapshot = clone(BILLS);
  }

  const view = $('#view');
  const T = today();

  const TITLES = { overview: 'Overview', profit: 'Profit', loss: 'Loss', investment: 'Investment', lend: 'Lend', bill: 'Bill', scanner: 'Scan Bill', builder: 'Shop Builder', reports: 'Reports', ai: 'AI Advisor', notifications: 'Notifications', admin: 'Admin Panel', 'admin-pending': 'Pending Orders', 'admin-completed': 'Completed Orders', 'admin-shops': 'Shopkeepers', 'admin-map': 'Shops Map', 'admin-messages': 'Messages', settings: 'Settings' };
  const COLORS = { profit: '#059669', loss: '#dc2626', investment: '#2563eb', lend: '#d97706' };
  const LABELS = { profit: 'Profit', loss: 'Loss', investment: 'Investment', lend: 'Lend' };

  /* ---------- helpers (shared, unit-tested — assets/js/lib.js) ---------- */
  const {
    sum, loanOut, inM, shiftMonth, monthName, shortMonth, groupBy, change,
    computeStats, billTotals, billTotalsWithGst, nextBillNumber, loanSummary,
    topItems, buildInsights, dailyTrend, filterRows, csvExport, validateBackup,
    mergeBackup, whatsappReminderText, whatsappBillText, buildParties,
    todaySummary, profitGoalProgress, creditAging, upiPayUrl, deductStockForBill
  } = KS.lib;

  /* ---------- shop preferences (UPI ID & monthly profit goal — browser-local) ---------- */
  const prefsKey = () => 'kaamsetu:prefs:' + user.id;
  const loadPrefs = () => {
    try { return Object.assign({ upiId: '', profitGoal: 0 }, JSON.parse(localStorage.getItem(prefsKey())) || {}); }
    catch (e) { return { upiId: '', profitGoal: 0 }; }
  };
  let PREFS = loadPrefs();
  if (user.provider === 'guest' && !PREFS.profitGoal) PREFS.profitGoal = 25000;
  const persistPrefs = () => { try { localStorage.setItem(prefsKey(), JSON.stringify(PREFS)); } catch (e) {} };

  /* ---------- stock / inventory (browser-local, safe without schema changes) ---------- */
  const stockKey = () => 'kaamsetu:stock:' + user.id;
  const stockDatalist = () => `<datalist id="stock-datalist">${STOCK.map(s => `<option value="${esc(s.name)}">${esc(s.category || 'Item')} · ${money(s.sellPrice)}</option>`).join('')}</datalist>`;
  const findStockByName = name => {
    const key = String(name || '').trim().toLowerCase();
    return key ? STOCK.find(s => s && String(s.name || '').trim().toLowerCase() === key) : null;
  };
  const loadStock = () => {
    try {
      const saved = JSON.parse(localStorage.getItem(stockKey()));
      if (Array.isArray(saved)) return saved;
    } catch (e) { /* private mode */ }
    if (user.provider === 'guest') {
      const seed = [
        { id: uid(), name: 'Atta 10kg', category: 'Grains', qty: 18, unit: 'pack', buyPrice: 360, sellPrice: 420, minQty: 5 },
        { id: uid(), name: 'Sugar 5kg', category: 'Groceries', qty: 4, unit: 'pack', buyPrice: 205, sellPrice: 240, minQty: 6 },
        { id: uid(), name: 'Cooking Oil 1L', category: 'Groceries', qty: 24, unit: 'btl', buyPrice: 128, sellPrice: 155, minQty: 8 },
        { id: uid(), name: 'Milk 1L', category: 'Dairy', qty: 0, unit: 'pack', buyPrice: 52, sellPrice: 60, minQty: 10 },
        { id: uid(), name: 'Tea Powder 500g', category: 'Beverages', qty: 9, unit: 'pack', buyPrice: 185, sellPrice: 230, minQty: 4 }
      ];
      try { localStorage.setItem(stockKey(), JSON.stringify(seed)); } catch (e) {}
      return seed;
    }
    return [];
  };
  let STOCK = loadStock();
  let stockCloud = cloud;
  if (cloud && typeof Remote.loadStock === 'function') {
    try {
      const remoteStock = await Remote.loadStock();
      if (Array.isArray(remoteStock) && remoteStock.length) {
        STOCK = remoteStock;
        try { localStorage.setItem(stockKey(), JSON.stringify(STOCK)); } catch (e) {}
      }
    } catch (err) {
      if (Remote.isMissingTable(err)) stockCloud = false;
    }
  }
  const persistStock = () => { try { localStorage.setItem(stockKey(), JSON.stringify(STOCK)); } catch (e) {} };
  const lastSix = () => [5, 4, 3, 2, 1, 0].map(i => shiftMonth(period, -i));
  const stats = k => computeStats(D, k);
  const currentLang = () => { try { return localStorage.getItem('ks:lang') || 'en'; } catch (e) { return 'en'; } };
  const downloadFile = (content, filename, mime) => {
    const blob = new Blob([content], { type: mime });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = filename; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  /* ---------- per-page UI state ---------- */
  const searchQuery = { profit: '', loss: '', investment: '', lend: '', bill: '', stock: '', parties: '', admin: '', adminShops: '' };
  const catFilter = { loss: '', investment: '' };
  const expandedLoans = new Set();
  let stockLowOnly = false;
  let partyFilter = 'all';   // 'all' | 'customer' | 'supplier'
  let reportMode = 'month';  // 'month' | 'all'
  let editing = null;       // { kind: 'sale'|'expense'|'inv'|'loan'|'stock', id }
  let viewingBill = null;   // id of the saved bill shown as a printable sheet (null = form)
  let scanPreview = '';     // data URL preview of uploaded bill/stock photo
  let scanBase64 = '';      // compressed base64 payload without data URI prefix
  let scanMime = 'image/jpeg';
  let scanItems = [];       // [{ item_name, quantity, price }]
  let scanLoading = false;
  let scanError = '';
  let scanMissingKey = false;
  let scanSuccess = '';
  let scanSaving = false;
  let scanTarget = 'stock'; // 'stock' | 'profit' | 'loss' | 'investment' | 'lend' | 'bill'

  /* ---------- custom website & poster request state (browser-local) ---------- */
  const reqKey = () => 'kaamsetu:req:' + user.id;
  const KSB = window.KS_BUILDER;
  const loadReq = () => {
    try {
      const raw = JSON.parse(localStorage.getItem(reqKey()));
      if (raw && typeof raw === 'object') return Object.assign(KSB.defaultRequest(user), raw);
    } catch (e) {}
    return KSB.defaultRequest(user);
  };
  let REQ = KSB ? loadReq() : { need: 'both', shopName: user.shop || '', ownerName: user.name || '', phone: '', mode: 'sell', theme: 'emerald', uiStyle: 'modern', posterFormat: 'square' };
  const persistReq = () => { try { localStorage.setItem(reqKey(), JSON.stringify(REQ)); } catch (e) {} };

  /* ---------- hidden Admin Panel access (ONLY pradeepkumarkumar0780@gmail.com) ---------- */
  const ADMIN_EMAIL = 'pradeepkumarkumar0780@gmail.com';
  const isAdmin = String((user && user.email) || '').trim().toLowerCase() === ADMIN_EMAIL;
  const myReqKey = () => 'kaamsetu:myreq:' + user.id;
  const loadMyRequestsLocal = () => { try { return JSON.parse(localStorage.getItem(myReqKey())) || []; } catch (e) { return []; } };
  const persistMyRequests = () => { try { localStorage.setItem(myReqKey(), JSON.stringify(MY_REQUESTS)); } catch (e) {} };
  let MY_REQUESTS = loadMyRequestsLocal();
  let ADMIN_SHOPS = [];
  let reqSaving = false;
  let reqSubmittedMsg = '';
  let adminFilter = 'all';
  let adminViewMode = 'table'; // 'table' | 'cards'
  async function refreshCustomRequests() {
    if (!cloud || typeof Remote.loadCustomRequests !== 'function') return;
    try {
      const rows = await Remote.loadCustomRequests();
      if (Array.isArray(rows)) {
        MY_REQUESTS = rows;
        persistMyRequests();
      }
    } catch (err) { /* fall back to local cache */ }
  }
  async function refreshAdminShops() {
    if (!isAdmin || !cloud || typeof Remote.loadAdminShops !== 'function') return;
    try {
      const rows = await Remote.loadAdminShops();
      if (Array.isArray(rows)) ADMIN_SHOPS = rows;
    } catch (err) { /* ignore if RPC unavailable */ }
  }
  const notifReadKey = () => 'kaamsetu:notif-read:' + user.id;
  const loadReadNotifIds = () => { try { return new Set(JSON.parse(localStorage.getItem(notifReadKey())) || []); } catch (e) { return new Set(); } };
  const saveReadNotifIds = () => { try { localStorage.setItem(notifReadKey(), JSON.stringify(Array.from(readNotifIds))); } catch (e) {} };
  let NOTIFICATIONS = [];
  let readNotifIds = loadReadNotifIds();
  let msgTargetId = ''; // '' = broadcast to all shopkeepers
  let notifSending = false;
  const unreadNotifCount = () => isAdmin ? 0 : NOTIFICATIONS.filter(n => !readNotifIds.has(n.id)).length;
  function updateNotifBadge() {
    const bell = $('#notif-bell');
    const badge = $('#notif-badge');
    if (!bell || !badge) return;
    if (isAdmin) { bell.classList.add('hidden'); return; }
    bell.classList.remove('hidden');
    const count = unreadNotifCount();
    badge.textContent = count > 99 ? '99+' : String(count);
    badge.classList.toggle('hidden', count === 0);
  }
  async function refreshNotifications() {
    if (!cloud || typeof Remote.loadNotifications !== 'function') return;
    try {
      const rows = await Remote.loadNotifications();
      if (Array.isArray(rows)) NOTIFICATIONS = rows;
      updateNotifBadge();
    } catch (err) { /* ignore if table unavailable */ }
  }
  const locLocalKey = () => 'kaamsetu:loc:' + user.id;
  const loadLocLocal = () => { try { return JSON.parse(localStorage.getItem(locLocalKey())) || null; } catch (e) { return null; } };
  const saveLocLocal = obj => { try { localStorage.setItem(locLocalKey(), JSON.stringify(obj)); } catch (e) {} };
  let SHOP_LOCATIONS = [];
  let MY_LOC = loadLocLocal();
  let mapAreaFilter = '';
  let mapSearch = '';
  let adminMapInstance = null;
  let adminMapMarkers = {};
  let mapGeocoding = false;
  const myShopLocation = () => MY_LOC || SHOP_LOCATIONS.find(l => l.userId === user.id) || null;
  async function refreshShopLocations() {
    if (!cloud || typeof Remote.loadShopLocations !== 'function') return;
    try {
      const rows = await Remote.loadShopLocations();
      if (Array.isArray(rows)) {
        SHOP_LOCATIONS = rows;
        const mine = rows.find(l => l.userId === user.id);
        if (mine) { MY_LOC = mine; saveLocLocal(mine); }
      }
    } catch (err) { /* ignore if table unavailable */ }
  }
  if (cloud) {
    await refreshCustomRequests();
    if (isAdmin) await refreshAdminShops();
    await refreshNotifications();
    await refreshShopLocations();
  }

  const SCAN_TARGETS = [
    { key: 'profit', label: 'Profit', hash: '#profit' },
    { key: 'loss', label: 'Loss', hash: '#loss' },
    { key: 'investment', label: 'Investment', hash: '#investment' },
    { key: 'lend', label: 'Lend', hash: '#lend' },
    { key: 'bill', label: 'Bill', hash: '#bill' }
  ];
  const scanBtn = target => `<button class="btn sm scan-head-btn" data-act="open-scanner" data-target="${target}" type="button"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg><span>Scan Bill</span></button>`;
  const monthPicker = (target = '') => `<div class="head-actions">${target ? scanBtn(target) : ''}<input type="month" id="period" value="${period}" aria-label="Choose month"></div>`;
  const pageHead = (title, sub, extra = '') => `
    <div class="page-head"><div><h2>${title}</h2><p class="muted" style="margin:4px 0 0">${sub}</p></div>${extra || monthPicker()}</div>`;

  const kpi = (label, value, sub, tone = '', cls = 'k-blue') => `
    <div class="card kpi ${cls}"><div class="small muted">${label}</div><div class="kpi-val ${tone}">${value}</div><div class="small muted">${sub}</div></div>`;

  const tableToolbar = (page, placeholder, cats = [], activeCat = '', csvAct = '') => `
    <div class="table-toolbar">
      <input class="search-input" type="search" data-search="${page}" value="${esc(searchQuery[page] || '')}" placeholder="${placeholder}" aria-label="Search">
      ${cats.length ? `<select class="cat-filter" data-cat-filter="${page}" aria-label="Filter category">
        <option value="">All categories</option>
        ${cats.map(cat => `<option value="${esc(cat)}"${activeCat === cat ? ' selected' : ''}>${esc(cat)}</option>`).join('')}
      </select>` : ''}
      ${csvAct ? `<button class="btn ghost sm" data-act="${csvAct}" type="button">↓ CSV</button>` : ''}
    </div>`;

  const quickActions = () => `
    <div class="quick-strip" role="group" aria-label="Quick actions">
      <a class="quick-pill qp-green" href="#profit"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="22 7 13.5 15.5 8.5 10.5 2 17"/><polyline points="16 7 22 7 22 13"/></svg><span>+ Add sale</span></a>
      <a class="quick-pill qp-red" href="#loss"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="22 17 13.5 8.5 8.5 13.5 2 7"/><polyline points="16 17 22 17 22 11"/></svg><span>+ Add expense</span></a>
      <a class="quick-pill qp-amber" href="#lend"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="5" width="20" height="14" rx="2"/><circle cx="12" cy="12" r="3"/></svg><span>+ Add credit</span></a>
      <a class="quick-pill qp-saffron" href="#bill"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 2h14v20l-2.8-1.8L13.5 22 12 20.8 10.5 22 7.8 20.2 5 22z"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="9" y1="13" x2="15" y2="13"/></svg><span>+ Make bill</span></a>
      <button class="quick-pill qp-blue" data-act="open-scanner" data-target="profit" type="button"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg><span>Scan Bill</span></button>
    </div>`;

  /* ---------- charts (SVG, no libraries) ---------- */
  function miniBars(vals, labels, color, hi) {
    const W = 300, H = 112, max = Math.max(1, ...vals.map(v => Math.abs(v)));
    const slot = W / vals.length, bw = slot * 0.52;
    const gid = 'mb_' + color.replace('#', '');
    let s = `<svg class="spark" viewBox="0 0 ${W} ${H}" role="img" aria-label="Last ${vals.length} months">`;
    s += `<defs><linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${color}"/><stop offset="100%" stop-color="${color}" stop-opacity="0.72"/></linearGradient></defs>`;
    s += `<line x1="0" x2="${W}" y1="${H - 22}" y2="${H - 22}" stroke="#e5dccb"/>`;
    vals.forEach((v, i) => {
      const x = slot * i + slot / 2, h = Math.max(v ? 5 : 2, (H - 38) * Math.abs(v) / max);
      s += `<rect x="${x - bw / 2}" y="${H - 22 - h}" width="${bw}" height="${h}" rx="6" fill="url(#${gid})" opacity="${i === hi ? 1 : 0.28}"/>`;
      s += `<text x="${x}" y="${H - 5}" text-anchor="middle" font-size="11" font-weight="${i === hi ? 800 : 600}" fill="${i === hi ? '#18211d' : '#6f7873'}">${labels[i]}</text>`;
    });
    return s + '</svg>';
  }

  function groupedBars(keys, S) {
    const series = [['profit', S.map(s => s.profit)], ['loss', S.map(s => s.loss)], ['investment', S.map(s => s.invest)], ['lend', S.map(s => s.lend)]];
    const W = 680, H = 300, P = 40, top = 16, base = H - 36;
    const max = Math.max(1, ...series.flatMap(s => s[1]));
    const slot = (W - P * 2) / keys.length, bw = slot * 0.165, gap = 3;
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Month comparison">`;
    s += `<defs>${Object.keys(COLORS).map(n => `<linearGradient id="gb_${n}" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${COLORS[n]}"/><stop offset="100%" stop-color="${COLORS[n]}" stop-opacity="0.72"/></linearGradient>`).join('')}</defs>`;
    for (let i = 0; i <= 4; i++) {
      const y = top + (base - top) * i / 4;
      s += `<line x1="${P - 6}" x2="${W - 8}" y1="${y}" y2="${y}" stroke="#efe9dc" stroke-dasharray="${i === 4 ? '' : '3 4'}"/>`;
    }
    keys.forEach((k, gi) => {
      const cx = P + slot * gi + slot / 2;
      const start = cx - (series.length * (bw + gap)) / 2;
      series.forEach(([name, vals], si) => {
        const v = vals[gi], h = Math.max(v ? 4 : 0, (base - top) * Math.abs(v) / max);
        s += `<rect x="${start + si * (bw + gap)}" y="${base - h}" width="${bw}" height="${h}" rx="4.5" fill="url(#gb_${name})"><title>${LABELS[name]} · ${shortMonth(k)}: ${money(v)}</title></rect>`;
      });
      s += `<text x="${cx}" y="${H - 12}" text-anchor="middle" font-size="12" font-weight="${gi === keys.length - 1 ? 800 : 600}" fill="${gi === keys.length - 1 ? '#18211d' : '#6f7873'}">${shortMonth(k)}</text>`;
    });
    return s + '</svg>';
  }

  function dailyPulseChart(trend) {
    const W = 640, H = 196, P = 28, top = 14, base = H - 28;
    const max = Math.max(1, ...trend.flatMap(d => [d.revenue, d.expense]));
    const slot = (W - P * 2) / trend.length;
    const bw = Math.max(4, slot * 0.35);
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Last 14 days sales vs expenses">`;
    s += `<defs>
      <linearGradient id="dp_sale" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${COLORS.profit}"/><stop offset="100%" stop-color="${COLORS.profit}" stop-opacity="0.65"/></linearGradient>
      <linearGradient id="dp_exp" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${COLORS.loss}"/><stop offset="100%" stop-color="${COLORS.loss}" stop-opacity="0.65"/></linearGradient>
    </defs>`;
    for (let i = 0; i <= 3; i++) {
      const y = top + (base - top) * i / 3;
      s += `<line x1="${P - 4}" x2="${W - 8}" y1="${y}" y2="${y}" stroke="#efe9dc" stroke-dasharray="${i === 3 ? '' : '3 4'}"/>`;
    }
    trend.forEach((d, i) => {
      const cx = P + slot * i + slot / 2;
      const hr = Math.max(d.revenue ? 4 : 0, (base - top) * d.revenue / max);
      const he = Math.max(d.expense ? 4 : 0, (base - top) * d.expense / max);
      s += `<rect x="${cx - bw - 1}" y="${base - hr}" width="${bw}" height="${hr}" rx="3.5" fill="url(#dp_sale)"><title>${d.date} · Sales: ${money(d.revenue)}</title></rect>`;
      s += `<rect x="${cx + 1}" y="${base - he}" width="${bw}" height="${he}" rx="3.5" fill="url(#dp_exp)"><title>${d.date} · Expense: ${money(d.expense)}</title></rect>`;
      if (i % 2 === 1 || i === trend.length - 1) {
        s += `<text x="${cx}" y="${H - 8}" text-anchor="middle" font-size="10.5" font-weight="${i === trend.length - 1 ? 800 : 600}" fill="${i === trend.length - 1 ? '#18211d' : '#6f7873'}">${d.label}</text>`;
      }
    });
    return s + '</svg>';
  }

  const legend = () => `<div class="legend">${Object.keys(COLORS).map(k => `<span><i style="background:${COLORS[k]}"></i>${LABELS[k]}</span>`).join('')}</div>`;

  /* ---------- OVERVIEW ---------- */
  function renderOverview() {
    const keys = lastSix(), S = keys.map(stats), c = S[5], p = S[4], pk = keys[4];
    const labels = keys.map(shortMonth);
    const insights = buildInsights(D, period, T);
    const trendEnd = period === T.slice(0, 7) ? T : `${period}-28`;
    const trend = dailyTrend(D.sales, D.expenses, 14, trendEnd);
    const ls = loanSummary(D.loans, T);
    const card = (key, label, value, sub, cur, prev, mode, series, href) => {
      const ch = change(cur, prev, pk, mode);
      return `<a class="card metric" href="#${href}" style="--c:${COLORS[key]}">
        <div class="m-top"><span class="m-label">${label}</span><span class="badge ${ch.cls}">${ch.txt}</span></div>
        <div class="m-val">${value}</div>
        <div class="small muted">${sub}</div>
        ${miniBars(series, labels, COLORS[key], 5)}
      </a>`;
    };
    const cmpRows = S.map((s, i) => `<tr${i === 5 ? ' class="cur" style="background:#fdf6e6"' : ''}>
        <td><b>${monthName(keys[i])}</b></td>
        <td class="num good">${money(s.profit)}</td>
        <td class="num bad">${money(s.loss)}</td>
        <td class="num" style="color:#2f5d9e">${money(s.invest)}</td>
        <td class="num" style="color:#a85d0a">${money(s.lend)}</td>
        <td class="num ${s.net >= 0 ? 'good' : 'bad'}">${s.net < 0 ? '−' : ''}${money(Math.abs(s.net))}</td></tr>`).join('');

    const galla = todaySummary(D, T);
    const goal = profitGoalProgress(c.profit, PREFS.profitGoal, period, T);
    const loc = myShopLocation();
    const addrBanner = (!isAdmin && !(loc && (loc.address || loc.city || loc.area)))
      ? `<div class="addr-banner" role="status">
          <div><b>Add your shop address</b> <span class="small muted">— let Kaamsetu locate your shop in your area.</span></div>
          <button class="btn sm" data-act="go-profile" type="button">Add address</button>
        </div>`
      : '';
    return `
      ${pageHead('This month at a glance', `Compared with ${monthName(pk)}`)}
      ${addrBanner}
      ${quickActions()}
      <div class="metrics">
        ${card('profit', 'Profit', money(c.profit), `Sales ${money(c.revenue)} minus cost price`, c.profit, p.profit, 'up', S.map(s => s.profit), 'profit')}
        ${card('loss', 'Loss', money(c.loss), `Expenses this month · net ${c.net < 0 ? '−' : ''}${money(Math.abs(c.net))}`, c.loss, p.loss, 'down', S.map(s => s.loss), 'loss')}
        ${card('investment', 'Investment', money(c.invest), `${c.inv.length} asset${c.inv.length === 1 ? '' : 's'} bought`, c.invest, p.invest, 'neutral', S.map(s => s.invest), 'investment')}
        ${card('lend', 'Lend', money(c.lend), `Credit given · ${money(c.collected)} collected`, c.lend, p.lend, 'neutral', S.map(s => s.lend), 'lend')}
      </div>

      <div class="two" style="margin-top:18px">
        <div class="card galla-card">
          <div class="card-head"><h3>Today’s Galla · Day Book</h3><span class="badge b-gray">${esc(T)}</span></div>
          <div class="galla-grid">
            <div class="galla-stat"><span>Sales (${galla.salesCount})</span><b class="good">+ ${money(galla.sales)}</b></div>
            <div class="galla-stat"><span>Collected</span><b class="good">+ ${money(galla.repaid)}</b></div>
            <div class="galla-stat"><span>Expenses (${galla.expensesCount})</span><b class="bad">− ${money(galla.expenses)}</b></div>
            <div class="galla-stat"><span>Credit given</span><b style="color:var(--warn)">− ${money(galla.lent)}</b></div>
          </div>
          <div class="galla-net">
            <span>Net cash flow today</span>
            <b class="${galla.netCash >= 0 ? 'good' : 'bad'}">${galla.netCash < 0 ? '−' : ''}${money(Math.abs(galla.netCash))}</b>
          </div>
        </div>
        <div class="card goal-card">
          <div class="card-head"><h3>Monthly profit goal</h3><a class="link-btn" href="#settings">${goal.hasGoal ? 'Edit goal' : 'Set goal'}</a></div>
          ${goal.hasGoal ? `
            <div class="goal-nums"><b>${money(c.profit)}</b><span class="muted">of ${money(goal.goal)} (${goal.pct}%)</span></div>
            <div class="goal-bar"><span style="width:${goal.pct}%"></span></div>
            <div class="small muted" style="margin-top:10px">${goal.remaining === 0
              ? 'Goal achieved this month! Great work.'
              : `${money(goal.remaining)} to go${goal.daysLeft > 0 ? ` · ${money(goal.perDay)}/day for ${goal.daysLeft} day${goal.daysLeft === 1 ? '' : 's'}` : ''}.`}</div>
          ` : `<div class="empty" style="padding:18px">Set a monthly profit target in Settings to track your pace every day.</div>`}
        </div>
      </div>

      <div class="two" style="margin-top:18px">
        <div class="card">
          <div class="card-head"><h3>Daily pulse · last 14 days</h3><div class="legend" style="margin:0"><span><i style="background:${COLORS.profit}"></i>Sales</span><span><i style="background:${COLORS.loss}"></i>Expenses</span></div></div>
          ${dailyPulseChart(trend)}
        </div>
        <div class="card">
          <div class="card-head"><h3>Plain-language advice</h3>${ls.overdueCount ? `<a class="badge b-bad" href="#lend">${ls.overdueCount} overdue</a>` : ''}</div>
          <div class="insights-list">
            ${insights.map(ins => `<div class="insight ${ins.tone}"><span>${ins.icon}</span><div><b>${esc(ins.title)}</b><div class="small" style="margin-top:2px;opacity:.9">${esc(ins.text)}</div></div></div>`).join('')}
          </div>
        </div>
      </div>

      <div class="card" style="margin-top:18px">
        <div class="card-head"><h3>Compare · last 6 months</h3>${legend()}</div>
        ${groupedBars(keys, S)}
      </div>

      <div class="card" style="margin-top:18px">
        <div class="card-head"><h3>Month-by-month comparison</h3><span class="small muted">Current month highlighted</span></div>
        <div class="table-wrap"><table>
          <thead><tr><th>Month</th><th class="num">Profit</th><th class="num">Loss</th><th class="num">Investment</th><th class="num">Lend</th><th class="num">Net</th></tr></thead>
          <tbody>${cmpRows}</tbody>
        </table></div>
      </div>`;
  }

  /* ---------- PROFIT ---------- */
  function renderProfit() {
    const keys = lastSix(), S = keys.map(stats), c = S[5], p = S[4];
    const ch = change(c.profit, p.profit, keys[4], 'up');
    const margin = c.revenue ? (c.profit / c.revenue * 100).toFixed(1) + '%' : '—';
    const sorted = c.sales.slice().sort((a, b) => (b.date > a.date ? 1 : -1));
    const list = filterRows(sorted, searchQuery.profit, ['title', 'category', 'date']);
    const best = topItems(c.sales, 5);
    const maxRev = Math.max(1, ...best.map(x => x.revenue));
    return `
      ${pageHead('Profit', 'Sales minus cost price, month by month', monthPicker('profit'))}
      <div class="kpis kpis-3">
        ${kpi('Profit this month', money(c.profit), `${c.sales.length} sales`, c.profit < 0 ? 'bad' : 'good', 'k-green')}
        ${kpi('Revenue', money(c.revenue), 'Total sales value', '', 'k-blue')}
        ${kpi('Profit margin', margin, `Compared: <span class="badge ${ch.cls}">${ch.txt}</span>`, '', 'k-amber')}
      </div>
      <div class="grid-side">
        <div class="card">
          <h3>Add sale</h3>
          <form data-form="sale">
            <div class="field"><label for="s-title">Item / description</label><input id="s-title" name="title" list="stock-datalist" required placeholder="e.g. Atta 10kg" data-mic="text"></div>
            ${stockDatalist()}
            <div class="grid2">
              <div class="field"><label for="s-amt">Sale amount (₹)</label><input id="s-amt" name="amount" type="number" min="1" step="1" required data-mic="number"></div>
              <div class="field"><label for="s-cost">Cost price (₹)</label><input id="s-cost" name="cost" type="number" min="0" step="1" placeholder="0 if unknown" data-mic="number"></div>
            </div>
            <div class="margin-preview hidden" id="sale-preview" aria-live="polite"></div>
            <div class="grid2">
              <div class="field"><label for="s-date">Date</label><input id="s-date" name="date" type="date" value="${T}"></div>
              <div class="field"><label for="s-cat">Category</label><input id="s-cat" name="category" placeholder="Groceries, Dairy…" data-mic="text"></div>
            </div>
            <button class="btn full" type="submit">Save sale</button>
          </form>
        </div>
        <div class="stack">
          <div class="two" style="margin-bottom:0">
            <div class="card">
              <div class="card-head"><h3>Profit · last 6 months</h3></div>
              ${miniBars(S.map(s => s.profit), keys.map(shortMonth), COLORS.profit, 5)}
            </div>
            <div class="card">
              <div class="card-head"><h3>Top items · ${shortMonth(period)}</h3></div>
              ${best.length ? best.map(it => `<div class="bar-row" style="padding:6px 0 4px"><span><b>${esc(it.title)}</b> <span class="small muted">(${it.count}×)</span></span><span class="num"><b>${money(it.revenue)}</b> <span class="small ${it.profit >= 0 ? 'good' : 'bad'}">${it.profit >= 0 ? '+' : '−'}${money(Math.abs(it.profit))}</span></span></div>
                <div class="bar"><span style="width:${Math.round(it.revenue / maxRev * 100)}%"></span></div>`).join('')
              : '<div class="empty" style="padding:18px">Log sales to see bestsellers.</div>'}
            </div>
          </div>
          <div class="card">
            <div class="card-head"><h3>Sales in ${monthName(period)}</h3><span class="small muted">${list.length} of ${sorted.length} records</span></div>
            ${tableToolbar('profit', 'Search sales, category or date…', [], '', 'csv-sales')}
            ${list.length ? `<div class="table-wrap"><table>
              <thead><tr><th>Date</th><th>Item</th><th class="num">Sale</th><th class="num">Cost</th><th class="num">Profit</th><th></th></tr></thead>
              <tbody>${list.map(x => `<tr><td>${x.date}</td><td><b>${esc(x.title)}</b><div class="small muted">${esc(x.category)}</div></td>
                <td class="num">${money(x.amount)}</td><td class="num">${money(x.cost)}</td>
                <td class="num ${x.amount - x.cost >= 0 ? 'good' : 'bad'}">${money(x.amount - x.cost)}</td>
                <td class="num actions-cell"><button class="btn ghost sm" data-act="edit-tx" data-kind="sale" data-id="${x.id}">Edit</button><button class="btn ghost sm" data-act="del-tx" data-id="${x.id}">Delete</button></td></tr>`).join('')}
              </tbody></table></div>` : `<div class="empty">${sorted.length ? 'No matching sales found.' : 'No sales this month. Add one on the left.'}</div>`}
          </div>
        </div>
      </div>`;
  }

  /* ---------- LOSS (expenses) ---------- */
  function renderLoss() {
    const keys = lastSix(), S = keys.map(stats), c = S[5], p = S[4];
    const ch = change(c.loss, p.loss, keys[4], 'down');
    const cats = groupBy(c.exp, 'category');
    const allCats = ['Rent', 'Salary', 'Utilities', 'Transport', 'Packaging', 'Repairs', 'Other'];
    const sorted = c.exp.slice().sort((a, b) => (b.date > a.date ? 1 : -1));
    const filteredByCat = catFilter.loss ? sorted.filter(x => (x.category || 'Other') === catFilter.loss) : sorted;
    const list = filterRows(filteredByCat, searchQuery.loss, ['title', 'category', 'date']);
    return `
      ${pageHead('Loss', 'Expenses and costs that reduce your profit', monthPicker('loss'))}
      <div class="kpis kpis-3">
        ${kpi('Loss this month', money(c.loss), `Compared: <span class="badge ${ch.cls}">${ch.txt}</span>`, 'bad', 'k-red')}
        ${kpi('Net after expenses', (c.net < 0 ? '−' : '') + money(Math.abs(c.net)), c.net < 0 ? 'Net loss this month' : 'Net profit this month', c.net < 0 ? 'bad' : 'good', 'k-green')}
        ${kpi('Biggest cost', cats[0] ? esc(cats[0].name) : '—', cats[0] ? money(cats[0].total) : 'No expenses yet', '', 'k-amber')}
      </div>
      <div class="grid-side">
        <div class="card">
          <h3>Add expense</h3>
          <form data-form="expense">
            <div class="field"><label for="e-title">Expense</label><input id="e-title" name="title" required placeholder="e.g. Electricity bill" data-mic="text"></div>
            <div class="field"><label for="e-amt">Amount (₹)</label><input id="e-amt" name="amount" type="number" min="1" step="1" required data-mic="number"></div>
            <div class="grid2">
              <div class="field"><label for="e-date">Date</label><input id="e-date" name="date" type="date" value="${T}"></div>
              <div class="field"><label for="e-cat">Category</label>
                <select id="e-cat" name="category">
                  ${allCats.map(cat => `<option>${cat}</option>`).join('')}
                </select></div>
            </div>
            <button class="btn full" type="submit">Save expense</button>
          </form>
        </div>
        <div class="stack">
          <div class="card">
            <div class="card-head"><h3>Loss · last 6 months</h3></div>
            ${miniBars(S.map(s => s.loss), keys.map(shortMonth), COLORS.loss, 5)}
          </div>
          <div class="card">
            <div class="card-head"><h3>Where the money went · ${monthName(period)}</h3></div>
            ${cats.length ? cats.map(g => `<div class="bar-row"><span>${esc(g.name)}</span><b>${money(g.total)}</b></div>
              <div class="bar"><span style="width:${Math.round(g.total / Math.max(1, c.loss) * 100)}%"></span></div>`).join('') : '<div class="empty">No expenses this month.</div>'}
          </div>
          <div class="card">
            <div class="card-head"><h3>Expense entries</h3><span class="small muted">${list.length} of ${sorted.length} records</span></div>
            ${tableToolbar('loss', 'Search expenses…', allCats, catFilter.loss, 'csv-expenses')}
            ${list.length ? `<div class="table-wrap"><table>
              <thead><tr><th>Date</th><th>Expense</th><th class="num">Amount</th><th></th></tr></thead>
              <tbody>${list.map(x => `<tr><td>${x.date}</td><td><b>${esc(x.title)}</b><div class="small muted">${esc(x.category)}</div></td>
                <td class="num bad">${money(x.amount)}</td>
                <td class="num actions-cell"><button class="btn ghost sm" data-act="edit-tx" data-kind="expense" data-id="${x.id}">Edit</button><button class="btn ghost sm" data-act="del-tx" data-id="${x.id}">Delete</button></td></tr>`).join('')}
              </tbody></table></div>` : `<div class="empty">${sorted.length ? 'No matching expenses found.' : 'No expenses this month.'}</div>`}
          </div>
        </div>
      </div>`;
  }

  /* ---------- INVESTMENT ---------- */
  function renderInvestment() {
    const keys = lastSix(), S = keys.map(stats), c = S[5], p = S[4];
    const ch = change(c.invest, p.invest, keys[4], 'neutral');
    const total = sum(D.investments, 'amount');
    const allCats = ['Equipment', 'Furniture', 'Vehicle', 'Stock / inventory', 'Renovation', 'Other'];
    const sorted = c.inv.slice().sort((a, b) => (b.date > a.date ? 1 : -1));
    const filteredByCat = catFilter.investment ? sorted.filter(x => (x.category || 'Other') === catFilter.investment) : sorted;
    const list = filterRows(filteredByCat, searchQuery.investment, ['title', 'category', 'date']);
    return `
      ${pageHead('Investment', 'Money your shop puts into equipment and assets', monthPicker('investment'))}
      <div class="kpis kpis-3">
        ${kpi('Invested this month', money(c.invest), `Compared: <span class="badge ${ch.cls}">${ch.txt}</span>`, '', 'k-teal')}
        ${kpi('Total invested', money(total), `${D.investments.length} assets in total`, '', 'k-blue')}
        ${kpi('Largest asset type', (() => { const g = groupBy(D.investments, 'category')[0]; return g ? esc(g.name) : '—'; })(), 'All time', '', 'k-amber')}
      </div>
      <div class="grid-side">
        <div class="card">
          <h3>Add investment</h3>
          <form data-form="inv">
            <div class="field"><label for="inv-title">Asset / description</label><input id="inv-title" name="title" required placeholder="e.g. Visi cooler" data-mic="text"></div>
            <div class="grid2">
              <div class="field"><label for="inv-amt">Amount (₹)</label><input id="inv-amt" name="amount" type="number" min="1" step="1" required data-mic="number"></div>
              <div class="field"><label for="inv-date">Date</label><input id="inv-date" name="date" type="date" value="${T}"></div>
            </div>
            <div class="field"><label for="inv-cat">Type</label>
              <select id="inv-cat" name="category">
                ${allCats.map(cat => `<option>${cat}</option>`).join('')}
              </select></div>
            <button class="btn full" type="submit">Save investment</button>
          </form>
        </div>
        <div class="stack">
          <div class="card">
            <div class="card-head"><h3>Investment · last 6 months</h3></div>
            ${miniBars(S.map(s => s.invest), keys.map(shortMonth), COLORS.investment, 5)}
          </div>
          <div class="card">
            <div class="card-head"><h3>Assets bought in ${monthName(period)}</h3><span class="small muted">${list.length} of ${sorted.length} records</span></div>
            ${tableToolbar('investment', 'Search assets…', allCats, catFilter.investment, 'csv-investments')}
            ${list.length ? `<div class="table-wrap"><table>
              <thead><tr><th>Date</th><th>Asset</th><th>Type</th><th class="num">Amount</th><th></th></tr></thead>
              <tbody>${list.map(x => `<tr><td>${x.date}</td><td><b>${esc(x.title)}</b></td><td><span class="badge b-info">${esc(x.category)}</span></td>
                <td class="num">${money(x.amount)}</td><td class="num actions-cell"><button class="btn ghost sm" data-act="edit-tx" data-kind="inv" data-id="${x.id}">Edit</button><button class="btn ghost sm" data-act="del-tx" data-id="${x.id}">Delete</button></td></tr>`).join('')}
              </tbody></table></div>` : `<div class="empty">${sorted.length ? 'No matching investments found.' : 'No investments this month.'}</div>`}
          </div>
        </div>
      </div>`;
  }

  /* ---------- LEND ---------- */
  function renderLend() {
    const keys = lastSix(), S = keys.map(stats), c = S[5], p = S[4];
    const ch = change(c.lend, p.lend, keys[4], 'neutral');
    const ls = loanSummary(D.loans, T);
    const allLend = filterRows(D.loans.filter(l => l.kind === 'lend'), searchQuery.lend, ['party', 'phone', 'note', 'date', 'due']);
    const allBorrow = filterRows(D.loans.filter(l => l.kind === 'borrow'), searchQuery.lend, ['party', 'phone', 'note', 'date', 'due']);
    const status = l => {
      const o = loanOut(l);
      if (o <= 0) return '<span class="badge b-good">Settled</span>';
      if (l.due && l.due < T) return '<span class="badge b-bad">Overdue</span>';
      if (l.due && l.due === T) return '<span class="badge b-bad">Due Today</span>';
      return '<span class="badge b-warn">Pending</span>';
    };
    const waUrl = l => waPhoneUrl(l.phone, buildOverdueWaText(Object.assign({}, l, { out: Math.max(0, loanOut(l)) })));
    const dueAlerts = getOverdueLenders();
    const upcomingDeadlines = (D.loans || [])
      .filter(l => l && l.kind === 'lend' && loanOut(l) > 0 && l.due && l.due > T)
      .map(l => ({
        l,
        out: Math.max(0, loanOut(l)),
        left: Math.max(1, Math.round((new Date(l.due) - new Date(T)) / 86400000))
      }))
      .sort((a, b) => a.left - b.left || b.out - a.out)
      .slice(0, 5);
    const table = (list, role) => list.length ? `<div class="table-wrap"><table>
      <thead><tr><th>${role === 'lend' ? 'Customer' : 'Supplier'}</th><th>Date</th><th>Due</th><th class="num">Amount</th><th class="num">Outstanding</th><th>Status</th><th>Record repayment</th><th></th></tr></thead>
      <tbody>${list.map(l => {
        const out = Math.max(0, loanOut(l));
        const reps = l.repayments || [];
        const isOpen = expandedLoans.has(l.id);
        return `<tr>
          <td>
            <b>${esc(l.party)}</b>${l.phone ? `<div class="small muted">📱 ${esc(l.phone)}</div>` : ''}${l.note ? `<div class="small muted">${esc(l.note)}</div>` : ''}
            ${reps.length ? `<button class="link-btn" data-act="toggle-repay" data-id="${l.id}" type="button">${isOpen ? 'Hide' : 'View'} ${reps.length} payment${reps.length === 1 ? '' : 's'}</button>` : ''}
            ${isOpen && reps.length ? `<ul class="repay-hist">${reps.map(r => `<li><span>${esc(r.date)}</span><b>${money(r.amount)}</b></li>`).join('')}</ul>` : ''}
          </td>
          <td>${l.date}</td><td>${l.due || '—'}</td>
          <td class="num">${money(l.amount)}</td>
          <td class="num"><b>${money(out)}</b></td>
          <td>${status(l)}</td>
          <td>${out > 0 ? `<form class="inline-form" data-form="repay" data-id="${l.id}">
              <input name="amount" type="number" min="1" step="1" placeholder="₹ amount" required aria-label="Repayment amount" data-mic="number">
              <button class="btn sm" type="submit">Record</button></form>` : '<span class="small muted">—</span>'}</td>
          <td class="num actions-cell">
            ${role === 'lend' && out > 0 ? `<a class="btn wa sm" href="${waUrl(l)}" target="_blank" rel="noopener" title="${l.phone ? 'Send WhatsApp reminder to ' + esc(l.phone) : 'Send WhatsApp reminder (add phone in Edit)'}">WhatsApp</a>` : ''}
            <button class="btn ghost sm" data-act="edit-tx" data-kind="loan" data-id="${l.id}">Edit</button>
            <button class="btn ghost sm" data-act="del-loan" data-id="${l.id}">Delete</button>
          </td></tr>`;
      }).join('')}
      </tbody></table></div>` : '<div class="empty">No records yet.</div>';

    return `
      ${pageHead('Lend', 'Credit you give customers, payment deadlines, and instant WhatsApp alerts', monthPicker('lend'))}
      <div class="kpis kpis-4">
        ${kpi('Lent this month', money(c.lend), `Compared: <span class="badge ${ch.cls}">${ch.txt}</span>`, '', 'k-amber')}
        ${kpi('Customers owe', money(ls.outCustomers), `${money(c.collected)} collected this month`, '', 'k-blue')}
        ${kpi('Supplier credit', money(ls.outSuppliers), 'Yet to be paid', ls.outSuppliers ? 'bad' : '', 'k-red')}
        ${kpi('Due / Overdue', dueAlerts.length, dueAlerts.length ? `${money(dueAlerts.reduce((a, x) => a + x.out, 0))} ready to message` : 'All deadlines clear', dueAlerts.length ? 'bad' : 'good', 'k-green')}
      </div>
      <div class="grid-side">
        <div class="card">
          <h3>Add credit record</h3>
          <form data-form="loan">
            <div class="field"><label for="ln-kind">Type</label>
              <select id="ln-kind" name="kind">
                <option value="lend">Customer owes me</option>
                <option value="borrow">I owe supplier</option>
              </select></div>
            <div class="field"><label for="ln-party">Customer or supplier name</label><input id="ln-party" name="party" required placeholder="Name or firm" data-mic="text"></div>
            <div class="field"><label for="ln-phone">Phone number (WhatsApp)</label><input id="ln-phone" name="phone" type="tel" maxlength="20" placeholder="e.g. 9876543210"></div>
            <div class="grid2">
              <div class="field"><label for="ln-amt">Amount (₹)</label><input id="ln-amt" name="amount" type="number" min="1" step="1" required data-mic="number"></div>
              <div class="field"><label for="ln-date">Date</label><input id="ln-date" name="date" type="date" value="${T}"></div>
            </div>
            <div style="border:1px solid var(--line);border-radius:12px;padding:12px;margin:6px 0 12px;background:var(--bg)">
              <div class="small" style="font-weight:700;margin-bottom:8px">Payment deadline (Pay within / अंतिम तिथि)</div>
              <div class="ai-chips" style="margin-bottom:10px">
                <button class="ai-chip" data-act="set-due-days" data-days="3" type="button">+3 days</button>
                <button class="ai-chip" data-act="set-due-days" data-days="7" type="button">+7 days</button>
                <button class="ai-chip" data-act="set-due-days" data-days="15" type="button">+15 days</button>
                <button class="ai-chip" data-act="set-due-days" data-days="30" type="button">+30 days</button>
              </div>
              <div class="grid2">
                <div class="field" style="margin-bottom:0"><label for="ln-days">Pay within (days)</label><input id="ln-days" data-role="due-days" type="number" min="0" max="3650" placeholder="e.g. 7"></div>
                <div class="field" style="margin-bottom:0"><label for="ln-due">Due date</label><input id="ln-due" name="due" type="date"></div>
              </div>
            </div>
            <div class="field"><label for="ln-note">Note</label><input id="ln-note" name="note" placeholder="Optional" data-mic="text"></div>
            <button class="btn full" type="submit">Save credit record</button>
          </form>
        </div>
        <div class="stack">
          <div class="card">
            <div class="card-head">
              <div>
                <h3>Payment Deadlines &amp; Instant WhatsApp Alerts</h3>
                <p class="small muted" style="margin:2px 0 0">As soon as the deadline arrives or passes, send WhatsApp directly — highest amounts shown first</p>
              </div>
              <span class="badge ${dueAlerts.length ? 'b-bad' : 'b-good'}">${dueAlerts.length} due now</span>
            </div>
            ${dueAlerts.length ? `<div class="ai-overdue-list">
              ${dueAlerts.map(l => {
                const msg = buildOverdueWaText(l);
                const waHref = waPhoneUrl(l.phone, msg);
                const highAmt = l.out >= 5000;
                return `<div class="ai-overdue-item">
                  <div>
                    <b>${esc(l.party)}</b>
                    <span class="badge b-bad">${l.days === 0 ? 'Due Today' : `${l.days}d overdue`}</span>
                    ${highAmt ? `<span class="badge b-warn">High Amount</span>` : ''}
                    <div class="small muted">Deadline: <b>${esc(l.due)}</b> · Due: <b class="bad">${money(l.out)}</b></div>
                    <div class="small muted">${l.phone ? `Lender Phone: <b>${esc(l.phone)}</b>` : 'No phone saved — click Edit to add'}</div>
                  </div>
                  <div class="poster-actions">
                    <button class="btn ghost sm" data-act="edit-tx" data-kind="loan" data-id="${esc(l.id)}" type="button">${l.phone ? 'Edit' : 'Add Phone'}</button>
                    <a class="btn wa sm" href="${waHref}" target="_blank" rel="noopener">${l.phone ? 'Send on WhatsApp' : 'Open WhatsApp'}</a>
                  </div>
                </div>`;
              }).join('')}
            </div>` : `<div class="empty">No payments are due or overdue right now. Set a payment deadline (e.g. +7 days or a due date) on the left to track alerts here.</div>`}
            ${upcomingDeadlines.length ? `<div style="margin-top:14px;padding-top:12px;border-top:1px solid var(--line)">
              <div class="small" style="font-weight:700;margin-bottom:8px">Upcoming Deadlines</div>
              <div class="ai-overdue-list">
                ${upcomingDeadlines.map(u => `<div class="ai-overdue-item" style="padding:10px 12px">
                  <div>
                    <b>${esc(u.l.party)}</b> <span class="badge b-info">${u.left}d left</span>
                    <div class="small muted">Pay by <b>${esc(u.l.due)}</b> · ${money(u.out)}${u.l.phone ? ` · 📱 ${esc(u.l.phone)}` : ''}</div>
                  </div>
                  <button class="btn ghost sm" data-act="edit-tx" data-kind="loan" data-id="${esc(u.l.id)}" type="button">Edit Date</button>
                </div>`).join('')}
              </div>
            </div>` : ''}
          </div>
          <div class="card">
            <div class="card-head"><h3>Lent to customers · last 6 months</h3></div>
            ${miniBars(S.map(s => s.lend), keys.map(shortMonth), COLORS.lend, 5)}
          </div>
          <div class="card lend-table-card">
            <div class="card-head"><h3>Customer credit</h3></div>
            ${tableToolbar('lend', 'Search customer, supplier or note…', [], '', 'csv-loans')}
            <div class="table-wrap">${table(allLend, 'lend')}</div>
          </div>
          <div class="card lend-table-card"><div class="card-head"><h3>Supplier credit &amp; loans</h3></div><div class="table-wrap">${table(allBorrow, 'borrow')}</div></div>
        </div>
      </div>`;
  }

  /* ---------- BILL / INVOICE ---------- */
  const billItemRow = (it) => {
    it = it || { name: '', qty: 1, rate: '' };
    const q = it.qty == null ? 1 : it.qty, r = it.rate == null ? '' : it.rate;
    return `<tr class="bill-item-row">
      <td><input name="item-name" list="stock-datalist" placeholder="e.g. Rice 25kg" required data-mic="text" value="${esc(it.name || '')}" aria-label="Goods"></td>
      <td style="width:72px"><input name="item-qty" type="number" min="0" step="any" value="${q}" required inputmode="decimal" aria-label="Qty"></td>
      <td style="width:104px"><input name="item-rate" type="number" min="0" step="1" value="${r}" placeholder="₹" required inputmode="numeric" data-mic="number" aria-label="Rate"></td>
      <td class="num item-amt" style="width:96px">${money((Number(q) || 0) * (Number(r) || 0))}</td>
      <td style="width:42px"><button class="btn ghost sm" data-act="bill-del-item" type="button" aria-label="Remove item">✕</button></td>
    </tr>`;
  };

  function recomputeBill() {
    const form = $('form[data-form="bill"]');
    if (!form) return;
    const rows = $$('#bill-items .bill-item-row');
    const items = rows.map(tr => {
      const q = Number(tr.querySelector('[name="item-qty"]').value) || 0;
      const r = Number(tr.querySelector('[name="item-rate"]').value) || 0;
      const amt = tr.querySelector('.item-amt');
      if (amt) amt.textContent = money(q * r);
      return { name: '', qty: q, rate: r };
    });
    const disc = Math.max(0, Number(form.elements.discount.value) || 0);
    const gstPct = Number(form.elements.gstPct && form.elements.gstPct.value) || 0;
    const t = billTotalsWithGst(items, disc, gstPct);
    const set = (sel, v) => { const n = $(sel); if (n) n.textContent = v; };
    set('#bill-sub', money(t.subtotal));
    set('#bill-disc-view', '− ' + money(t.discount));
    const gstRow = $('#bill-gst-row');
    if (gstRow) {
      gstRow.classList.toggle('hidden', !(t.gstPct > 0));
      set('#bill-gst-label', `GST (${t.gstPct}%)`);
      set('#bill-gst-view', money(t.gst));
    }
    set('#bill-total', money(t.total));
  }

  function renderBill() {
    const next = nextBillNumber(BILLS);
    const sorted = BILLS.slice().sort((a, b) => String(b.createdAt || b.date).localeCompare(String(a.createdAt || a.date)));
    const flat = sorted.map(b => Object.assign({}, b, { cname: (b.customer && b.customer.name) || 'Walk-in' }));
    const recent = filterRows(flat, searchQuery.bill, ['number', 'date', 'cname']).slice(0, 30);
    return `
      ${pageHead('Bill', 'Make a customer bill — goods, prices, total — and keep a copy', `<div class="head-actions">${scanBtn('bill')}</div>`)}
      ${cloud && !billsCloud ? '<div class="guest-banner" role="status"><span><b>Bills are on this device only.</b> Run the SQL in supabase/schema.sql to sync them.</span></div>' : ''}
      ${stockDatalist()}
      <div class="grid-bill">
        <div class="card">
          <h3>New bill <span class="muted" style="font-size:13px;font-weight:600">· ${esc(next)}</span></h3>
          <form data-form="bill">
            <div class="grid2">
              <div class="field"><label for="bl-date">Date</label><input id="bl-date" name="date" type="date" value="${T}"></div>
              <div class="field"><label for="bl-note">Note <span class="muted" style="font-weight:600">(optional)</span></label><input id="bl-note" name="note" placeholder="Anything to remember" data-mic="text"></div>
            </div>
            <div class="field"><label for="bl-name">Customer name <span class="muted" style="font-weight:600">(optional)</span></label><input id="bl-name" name="cname" placeholder="Walk-in customer" data-mic="text" autocomplete="off"></div>
            <div class="grid2">
              <div class="field"><label for="bl-phone">Phone <span class="muted" style="font-weight:600">(optional)</span></label><input id="bl-phone" name="cphone" type="tel" inputmode="tel" placeholder="98765 43210" autocomplete="off"></div>
              <div class="field"><label for="bl-addr">Address <span class="muted" style="font-weight:600">(optional)</span></label><input id="bl-addr" name="caddr" placeholder="Only if you need it" data-mic="text" autocomplete="off"></div>
            </div>
            <div class="table-wrap"><table class="bill-items-form">
              <thead><tr><th>Goods</th><th>Qty</th><th>Rate (₹)</th><th class="num">Amount</th><th></th></tr></thead>
              <tbody id="bill-items">${billItemRow()}${billItemRow()}</tbody>
            </table></div>
            <button class="btn ghost sm" data-act="bill-add-item" type="button" style="margin:6px 0 12px">+ Add item</button>
            <div class="grid3">
              <div class="field"><label for="bl-disc">Discount ₹</label><input id="bl-disc" name="discount" type="number" min="0" step="1" placeholder="0" inputmode="numeric" data-mic="number"></div>
              <div class="field"><label for="bl-gst">GST %</label>
                <select id="bl-gst" name="gstPct">
                  <option value="0">0% (No GST)</option>
                  <option value="5">5%</option>
                  <option value="12">12%</option>
                  <option value="18">18%</option>
                  <option value="28">28%</option>
                </select>
              </div>
              <div class="field"><label for="bl-cost">Total cost ₹</label><input id="bl-cost" name="cost" type="number" min="0" step="1" placeholder="0 if unknown" inputmode="numeric" data-mic="number"></div>
            </div>
            <div class="bill-tot" style="margin:2px 0 14px auto">
              <div><span class="muted">Subtotal</span><b id="bill-sub">₹0</b></div>
              <div><span class="muted">Discount</span><b id="bill-disc-view">− ₹0</b></div>
              <div id="bill-gst-row" class="hidden"><span class="muted" id="bill-gst-label">GST (0%)</span><b id="bill-gst-view">₹0</b></div>
              <div class="grand"><span>Total</span><span id="bill-total">₹0</span></div>
            </div>
            <button class="btn full saffron" type="submit">Save bill &amp; print</button>
          </form>
        </div>
        <div class="stack">
          <div class="card"><div class="card-head"><h3>Recent bills</h3><span class="small muted">${BILLS.length} total</span></div>
            ${tableToolbar('bill', 'Search bill #, customer or date…')}
            ${recent.length ? `<div class="table-wrap"><table>
              <thead><tr><th>Bill</th><th>Date</th><th>Customer</th><th class="num">Total</th><th></th></tr></thead>
              <tbody>${recent.map(b => `<tr><td><b>${esc(b.number)}</b></td><td>${esc(b.date)}</td><td>${esc(b.cname)}</td><td class="num">${money(b.total)}</td><td class="num"><button class="btn ghost sm" data-act="view-bill" data-id="${b.id}">View</button></td></tr>`).join('')}</tbody></table></div>`
            : '<div class="empty">No bills yet. The bill you save will appear here.</div>'}
          </div>
        </div>
      </div>`;
  }

  function renderBillSheet(b) {
    const c = b.customer || {};
    const gstPct = Number(b.gstPct) || 0;
    const totals = billTotalsWithGst(b.items, b.discount, gstPct);
    const when = (() => { try { return new Date(b.createdAt || b.date).toLocaleString(KS.lib.locale(), { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }); } catch (e) { return b.date; } })();
    const phoneDigits = String(c.phone || '').replace(/\D+/g, '');
    const waTarget = phoneDigits ? `https://wa.me/${phoneDigits.length === 10 ? '91' + phoneDigits : phoneDigits}` : 'https://wa.me/';
    const upiHref = upiPayUrl(PREFS.upiId, user.shop, b.total, `Bill ${b.number}`);
    const waExtra = upiHref ? `\nUPI ID: ${PREFS.upiId}` : '';
    const waBillHref = `${waTarget}?text=${encodeURIComponent(whatsappBillText(user.shop, Object.assign({}, b, { gst: totals.gst, gstPct }), currentLang()) + waExtra)}`;
    return `
      <div class="bill-actions no-print">
        <button class="btn ghost sm" data-act="bill-back">← Back to bills</button>
        <button class="btn saffron sm" data-act="bill-print">Print / Save as PDF</button>
        <a class="btn wa sm" href="${waBillHref}" target="_blank" rel="noopener">Share on WhatsApp</a>
        ${upiHref ? `<a class="btn sm" href="${esc(upiHref)}">Pay via UPI</a>` : ''}
        <button class="btn danger sm" data-act="bill-delete" data-id="${b.id}">Delete bill</button>
      </div>
      <article class="bill-sheet" aria-label="Bill ${esc(b.number)}">
        <div class="bill-head">
          <div>
            <div class="bill-shop">${esc(user.shop || 'My Shop')}</div>
            <div class="bill-gst">${esc(user.name || '')}</div>
            ${user.gst ? `<div class="bill-gst">GSTIN ${esc(user.gst)}</div>` : ''}
            ${upiHref ? `<div class="bill-gst">UPI: ${esc(PREFS.upiId)}</div>` : ''}
          </div>
          <div class="bill-no"><b>${gstPct > 0 ? 'TAX INVOICE' : 'BILL'}</b><span>${esc(b.number)}</span><br><span class="small muted">${when}</span></div>
        </div>
        <div class="bill-meta">
          <div class="bill-customer"><div class="small">BILL TO</div><b>${esc(c.name || 'Walk-in customer')}</b>${c.phone ? `<div class="small">${esc(c.phone)}</div>` : ''}${c.address ? `<div class="small">${esc(c.address)}</div>` : ''}</div>
          <div class="bill-customer" style="text-align:right"><div class="small">DATE</div><b>${esc(b.date)}</b></div>
        </div>
        <table class="bill-items">
          <thead><tr><th>#</th><th>Goods</th><th class="num">Qty</th><th class="num">Rate</th><th class="num">Amount</th></tr></thead>
          <tbody>${(b.items || []).map((it, i) => `<tr><td>${i + 1}</td><td>${esc(it.name)}</td><td class="num">${Number(it.qty)}</td><td class="num">${money(it.rate)}</td><td class="num">${money((Number(it.qty) || 0) * (Number(it.rate) || 0))}</td></tr>`).join('')}</tbody>
        </table>
        <div class="bill-tot">
          <div><span class="muted">Subtotal</span><span>${money(totals.subtotal)}</span></div>
          ${totals.discount ? `<div><span class="muted">Discount</span><span>− ${money(totals.discount)}</span></div>` : ''}
          ${gstPct > 0 ? `
            <div><span class="muted">CGST (${gstPct / 2}%)</span><span>${money(totals.cgst)}</span></div>
            <div><span class="muted">SGST (${gstPct / 2}%)</span><span>${money(totals.sgst)}</span></div>` : ''}
          <div class="grand"><span>Total</span><span>${money(b.total)}</span></div>
        </div>
        ${b.note ? `<div class="bill-customer" style="margin-top:12px"><div class="small">NOTE</div>${esc(b.note)}</div>` : ''}
        <div class="bill-foot">Thank you for your business! · ${esc(user.shop || 'My Shop')}<br>Made with KAAMSETU</div>
      </article>`;
  }

  function renderBillPage() {
    if (viewingBill) {
      const b = BILLS.find(x => x.id === viewingBill);
      if (b) return renderBillSheet(b);
      viewingBill = null;
    }
    return renderBill();
  }

  /* ---------- SETTINGS ---------- */
  function renderSettings() {
    const isDemo = !KS.hasSupabase();
    const voiceSupported = !!(window.KAAMSETU_VOICE && window.KAAMSETU_VOICE.supported);
    let vlang = 'en-IN';
    try { vlang = localStorage.getItem('ks:voicelang') || 'en-IN'; } catch (e) { /* private mode */ }
    const voiceCard = voiceSupported
      ? `<div class="card">
            <h3>Voice input</h3>
            <p class="small muted" style="margin-bottom:12px">Tap the mic icon on any field to dictate. Say amounts in digits or words — “paanch sau” and “five hundred” both work.</p>
            <div class="field" style="margin-bottom:0"><label for="voice-lang">Dictation language</label>
              <select id="voice-lang">
                <option value="en-IN"${vlang === 'en-IN' ? ' selected' : ''}>English (India)</option>
                <option value="hi-IN"${vlang === 'hi-IN' ? ' selected' : ''}>हिन्दी (Hindi)</option>
              </select></div>
          </div>`
      : `<div class="card">
            <h3>Voice input</h3>
            <p class="small muted" style="margin-bottom:0">Voice entry isn’t supported by this browser — just type as usual. (It works in Chrome and Edge, including on Android.)</p>
          </div>`;
    const siteLang = currentLang();
    const langCard = `<div class="card">
            <h3>Website language</h3>
            <p class="small muted" style="margin-bottom:12px">Switch the language of the whole website — landing page, dashboard, everything. Your choice is remembered on this device.</p>
            <div class="field" style="margin-bottom:0"><label for="site-lang">Language</label>
              <select id="site-lang">
                <option value="en"${siteLang === 'en' ? ' selected' : ''}>English</option>
                <option value="hi"${siteLang === 'hi' ? ' selected' : ''}>हिन्दी (Hindi)</option>
              </select></div>
          </div>`;
    if (isAdmin) {
      return `
        ${pageHead('Settings', 'Manage your admin account and language', '')}
        <div class="grid-2">
          <div class="card" id="profile-card">
            <h3>Admin account</h3>
            <div class="field"><label>Name</label><input value="${esc(user.name || 'Admin')}" disabled></div>
            <div class="field"><label>Role</label><input value="Administrator" disabled></div>
            <div class="field"><label>Sign-in email</label><input value="${esc(user.email || '')}" disabled></div>
            <div class="field" style="margin-bottom:0"><label>Sign-in method</label><input value="${user.provider === 'google' ? 'Google' : 'Email & password'}" disabled></div>
          </div>
          <div class="stack">
            ${langCard}
          </div>
        </div>
        <p class="small muted" style="margin-top:18px">Legal: <a href="privacy.html" target="_blank" rel="noopener" style="text-decoration:underline">Privacy Policy</a> · <a href="terms.html" target="_blank" rel="noopener" style="text-decoration:underline">Terms of Service</a></p>`;
    }
    const unreadNotifs = unreadNotifCount();
    const toneBadge = t => t === 'good' ? 'b-good' : t === 'warn' ? 'b-warn' : 'b-info';
    const toneLabel = t => t === 'good' ? 'Update' : t === 'warn' ? 'Important' : 'Notice';
    const notifCard = `<div class="card" id="notifications-card" style="margin-top:18px">
      <div class="card-head">
        <div>
          <h3>Notifications</h3>
          <p class="small muted" style="margin:2px 0 0">Messages and announcements from Kaamsetu${unreadNotifs ? ` · ${unreadNotifs} unread` : ''}</p>
        </div>
        <div class="head-actions">
          ${unreadNotifs ? `<button class="btn sm" data-act="notif-mark-all" type="button">Mark all read (${unreadNotifs})</button>` : ''}
          <button class="btn ghost sm" data-act="notif-refresh" type="button">↻ Refresh</button>
        </div>
      </div>
      ${NOTIFICATIONS.length ? `<div class="notif-list">
        ${NOTIFICATIONS.map(n => {
          const isUnread = !readNotifIds.has(n.id);
          const cls = `notif-card tone-${n.tone === 'good' ? 'good' : n.tone === 'warn' ? 'warn' : 'info'}${isUnread ? ' unread' : ''}`;
          return `<article class="${cls}">
            <div class="notif-head">
              <h4 class="notif-title">${isUnread ? '<span class="notif-dot" aria-label="Unread"></span>' : ''}${esc(n.title)} <span class="badge ${toneBadge(n.tone)}">${esc(toneLabel(n.tone))}</span></h4>
              <span class="small muted">${esc(admDateTime(n.createdAt))}</span>
            </div>
            <p class="notif-body">${esc(n.body)}</p>
            ${n.posterUrl ? `<div class="notif-poster">
              <img class="poster-preview-img" src="${esc(n.posterUrl)}" alt="Shop poster" loading="lazy">
              <div class="poster-actions">
                <a class="btn ghost sm" href="${esc(n.posterUrl)}" target="_blank" rel="noopener">View Poster</a>
                <a class="btn sm" href="${esc(n.posterUrl)}" download target="_blank" rel="noopener">Download Poster</a>
              </div>
            </div>` : ''}
          </article>`;
        }).join('')}
      </div>` : '<div class="empty">No notifications right now. Messages from Kaamsetu will appear here.</div>'}
    </div>`;
    return `
      ${pageHead('Settings', 'Manage your shop profile, notifications, and data', '')}
      ${notifCard}
      <div class="grid-2" style="margin-top:18px">
        <div class="card" id="profile-card">
          <h3>Shop profile</h3>
          ${(() => {
            const loc = myShopLocation() || {};
            return `<form data-form="profile">
              <div class="field"><label for="pf-shop">Shop name</label><input id="pf-shop" name="shop" required value="${esc(user.shop)}" data-mic="text"></div>
              <div class="field"><label for="pf-name">Owner name</label><input id="pf-name" name="name" required value="${esc(user.name)}" data-mic="text"></div>
              <div class="grid2">
                <div class="field"><label for="pf-phone">Phone number <span class="muted" style="font-weight:600">(WhatsApp / Pay)</span></label><input id="pf-phone" name="phone" type="tel" value="${esc(loc.phone || '')}" placeholder="9876543210"></div>
                <div class="field"><label for="pf-upi">UPI ID <span class="muted" style="font-weight:600">(for QR code)</span></label><input id="pf-upi" name="upiId" value="${esc(PREFS.upiId || '')}" placeholder="myshop@upi"></div>
              </div>
              <div class="field"><label for="pf-addr">Shop address <span class="muted" style="font-weight:600">(for map location)</span></label><input id="pf-addr" name="address" value="${esc(loc.address || '')}" placeholder="Shop no., street, landmark" data-mic="text"></div>
              <div class="grid2">
                <div class="field"><label for="pf-area">Area / Locality</label><input id="pf-area" name="area" value="${esc(loc.area || '')}" placeholder="e.g. Boring Road"></div>
                <div class="field"><label for="pf-city">City</label><input id="pf-city" name="city" value="${esc(loc.city || '')}" placeholder="e.g. Patna"></div>
              </div>
              <div class="grid2">
                <div class="field"><label for="pf-pin">Pincode</label><input id="pf-pin" name="pincode" maxlength="6" inputmode="numeric" value="${esc(loc.pincode || '')}" placeholder="800001"></div>
                <div class="field"><label for="pf-gst">GST number <span class="muted" style="font-weight:600">(optional)</span></label><input id="pf-gst" name="gst" maxlength="15" value="${esc(user.gst || '')}" placeholder="Optional" style="text-transform:uppercase" data-mic="gst"></div>
              </div>
              <div class="field"><label>Sign-in email</label><input value="${esc(user.email || '')}" disabled></div>
              <div class="field"><label>Sign-in method</label><input value="${user.provider === 'google' ? 'Google' : user.provider === 'guest' ? 'Guest (test account)' : 'Email & password'}" disabled></div>
              <button class="btn" type="submit">Save profile &amp; address</button>
              ${loc.lat != null && loc.lng != null ? `<p class="small" style="margin:10px 0 0;color:#047857">Location pinned on map ✓</p>` : `<p class="small muted" style="margin:10px 0 0">Enter your shop address &amp; city so your shop appears on the Kaamsetu map.</p>`}
            </form>`;
          })()}
          ${isDemo ? '<p class="small muted" style="margin-top:14px">Demo mode: data is stored in this browser only.</p>' : ''}
        </div>
        <div class="stack">
          <div class="card">
            <h3>Data &amp; Reports</h3>
            <div class="toggle-row"><div><b>Load sample data</b><div class="small muted">Adds 6 months of demo sales, expenses, investments and credit.</div></div><button class="btn ghost sm" data-act="sample">Load</button></div>
            <div class="toggle-row"><div><b>Export backup (JSON)</b><div class="small muted">Download all your records as a JSON file.</div></div><button class="btn ghost sm" data-act="export">Export</button></div>
            <div class="toggle-row"><div><b>Restore backup (JSON)</b><div class="small muted">Import a previously exported backup and safely merge new entries.</div></div><label class="btn ghost sm file-btn">Restore<input type="file" id="import-backup" accept="application/json,.json" hidden></label></div>
            <div class="toggle-row"><div><b>Export CSV reports</b><div class="small muted">Open directly in Excel or share with your accountant.</div></div>
              <div class="csv-group">
                <button class="btn ghost sm" data-act="csv-sales" type="button">Sales</button>
                <button class="btn ghost sm" data-act="csv-expenses" type="button">Expenses</button>
                <button class="btn ghost sm" data-act="csv-loans" type="button">Credit</button>
              </div>
            </div>
          </div>
          ${langCard}
          ${voiceCard}
          <div class="card danger-zone">
            <h3>Danger zone</h3>
            <div class="toggle-row" style="border:none"><div><b>Erase all records</b><div class="small muted">Deletes every sale, expense, investment and credit record.</div></div><button class="btn danger sm" data-act="reset">Erase data</button></div>
          </div>
        </div>
      </div>
      <p class="small muted" style="margin-top:18px">Legal: <a href="privacy.html" target="_blank" rel="noopener" style="text-decoration:underline">Privacy Policy</a> · <a href="terms.html" target="_blank" rel="noopener" style="text-decoration:underline">Terms of Service</a></p>`;
  }

  /* ---------- STOCK / INVENTORY ---------- */
  function renderStock() {
    const totalItems = STOCK.length;
    const stockValue = STOCK.reduce((s, x) => s + (Number(x.qty) || 0) * (Number(x.buyPrice) || 0), 0);
    const potentialSales = STOCK.reduce((s, x) => s + (Number(x.qty) || 0) * (Number(x.sellPrice) || 0), 0);
    const lowCount = STOCK.filter(x => (Number(x.qty) || 0) <= (Number(x.minQty) || 0)).length;
    const sorted = STOCK.slice().sort((a, b) => ((Number(a.qty) || 0) - (Number(a.minQty) || 0)) - ((Number(b.qty) || 0) - (Number(b.minQty) || 0)));
    const filtered = filterRows(sorted, searchQuery.stock, ['name', 'category', 'unit'])
      .filter(x => !stockLowOnly || (Number(x.qty) || 0) <= (Number(x.minQty) || 0));
    const badge = x => {
      const q = Number(x.qty) || 0, min = Number(x.minQty) || 0;
      if (q <= 0) return '<span class="badge b-bad">Out of stock</span>';
      if (q <= min) return '<span class="badge b-warn">Low stock</span>';
      return '<span class="badge b-good">In stock</span>';
    };
    return `
      ${pageHead('Stock', 'Track shop inventory, buy/sell prices, and low-stock alerts', `<div class="head-actions">${scanBtn('stock')}</div>`)}
      <div class="kpis kpis-4">
        ${kpi('Total items', totalItems, `${STOCK.reduce((s, x) => s + (Number(x.qty) || 0), 0)} units on shelf`, '', 'k-blue')}
        ${kpi('Stock value', money(stockValue), 'At purchase cost', '', 'k-teal')}
        ${kpi('Est. profit', money(Math.max(0, potentialSales - stockValue)), `Retail value ${money(potentialSales)}`, 'good', 'k-green')}
        ${kpi('Low stock', lowCount, 'Items at or below alert level', lowCount ? 'bad' : 'good', 'k-red')}
      </div>
      <div class="grid-side">
        <div class="card">
          <h3>Add stock item</h3>
          <form data-form="stock">
            <div class="field"><label for="st-name">Item name</label><input id="st-name" name="name" required placeholder="e.g. Basmati Rice 5kg" data-mic="text"></div>
            <div class="grid2">
              <div class="field"><label for="st-cat">Category</label><input id="st-cat" name="category" placeholder="Groceries, Dairy…" data-mic="text"></div>
              <div class="field"><label for="st-unit">Unit</label>
                <select id="st-unit" name="unit"><option value="pcs">pcs</option><option value="pack">pack</option><option value="kg">kg</option><option value="L">L</option><option value="btl">btl</option><option value="box">box</option></select>
              </div>
            </div>
            <div class="grid2">
              <div class="field"><label for="st-qty">Opening qty</label><input id="st-qty" name="qty" type="number" min="0" step="1" required value="1" data-mic="number"></div>
              <div class="field"><label for="st-min">Low-stock alert</label><input id="st-min" name="minQty" type="number" min="0" step="1" value="5" data-mic="number"></div>
            </div>
            <div class="grid2">
              <div class="field"><label for="st-buy">Buy price (₹)</label><input id="st-buy" name="buyPrice" type="number" min="0" step="1" required placeholder="0" data-mic="number"></div>
              <div class="field"><label for="st-sell">Sell price (₹)</label><input id="st-sell" name="sellPrice" type="number" min="0" step="1" required placeholder="0" data-mic="number"></div>
            </div>
            <button class="btn full" type="submit">Save stock item</button>
          </form>
        </div>
        <div class="stack">
          <div class="card">
            <div class="card-head">
              <h3>Inventory list</h3>
              <span class="small muted">${filtered.length} of ${STOCK.length} items</span>
            </div>
            <div class="table-toolbar">
              <input class="search-input" type="search" data-search="stock" value="${esc(searchQuery.stock || '')}" placeholder="Search items or category…" aria-label="Search stock">
              <button class="btn sm ${stockLowOnly ? 'saffron' : 'ghost'}" data-act="stock-low-toggle" type="button">${stockLowOnly ? 'Showing low stock' : 'Low stock only'}</button>
              <button class="btn ghost sm" data-act="csv-stock" type="button">↓ CSV</button>
            </div>
            ${filtered.length ? `<div class="table-wrap"><table>
              <thead><tr><th>Item</th><th class="num">Qty</th><th class="num">Buy</th><th class="num">Sell</th><th>Status</th><th></th></tr></thead>
              <tbody>${filtered.map(x => `<tr>
                <td><b>${esc(x.name)}</b><div class="small muted">${esc(x.category || 'General')} · ${esc(x.unit || 'pcs')}</div></td>
                <td class="num"><div class="qty-stepper">
                  <button class="btn ghost sm" data-act="stock-dec" data-id="${x.id}" type="button" aria-label="Decrease">−</button>
                  <b>${Number(x.qty) || 0}</b>
                  <button class="btn ghost sm" data-act="stock-inc" data-id="${x.id}" type="button" aria-label="Increase">+</button>
                </div></td>
                <td class="num">${money(x.buyPrice)}</td>
                <td class="num">${money(x.sellPrice)}</td>
                <td>${badge(x)}</td>
                <td class="num actions-cell">
                  <button class="btn ghost sm" data-act="edit-tx" data-kind="stock" data-id="${x.id}">Edit</button>
                  <button class="btn ghost sm" data-act="del-stock" data-id="${x.id}">Delete</button>
                </td>
              </tr>`).join('')}</tbody></table></div>`
            : `<div class="empty">${STOCK.length ? 'No matching items found.' : 'No stock items yet. Add your first product on the left.'}</div>`}
          </div>
        </div>
      </div>`;
  }

  /* ---------- SMART BILL / STOCK SCANNER (Gemini Vision + Editable Table + Supabase) ---------- */
  function compressImageFile(file) {
    return new Promise((resolve, reject) => {
      if (!file || !/^image\//i.test(file.type || '')) {
        return reject(new Error('Please choose a valid image file (JPG, PNG, or WEBP).'));
      }
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Could not read the selected image.'));
      reader.onload = () => {
        const rawUrl = String(reader.result || '');
        const img = new Image();
        img.onerror = () => reject(new Error('Could not decode the selected image.'));
        img.onload = () => {
          const maxW = 1600;
          const scale = img.width > maxW ? maxW / img.width : 1;
          const w = Math.max(1, Math.round(img.width * scale));
          const h = Math.max(1, Math.round(img.height * scale));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, w, h);
          const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
          const base64 = dataUrl.replace(/^data:image\/jpeg;base64,/, '');
          resolve({ dataUrl, base64, mimeType: 'image/jpeg' });
        };
        img.src = rawUrl;
      };
      reader.readAsDataURL(file);
    });
  }

  function scanTotalValue() {
    return scanItems.reduce((s, r) => s + (Number(r.quantity) || 0) * (Number(r.price) || 0), 0);
  }

  function updateScanTotalDom() {
    const el = $('#scan-total-val');
    if (el) el.textContent = money(scanTotalValue());
    const cnt = $('#scan-count-val');
    if (cnt) cnt.textContent = `${scanItems.length} item${scanItems.length === 1 ? '' : 's'}`;
  }

  function renderScanner() {
    const total = scanTotalValue();
    const targetMeta = SCAN_TARGETS.find(t => t.key === scanTarget) || SCAN_TARGETS[0];
    const saveNote = scanTarget === 'stock'
      ? (cloud && stockCloud ? 'Saves to Supabase Stock table & updates existing quantities.' : 'Saves to browser Stock & syncs to Supabase once the stock table is created.')
      : scanTarget === 'bill'
        ? 'Creates a new customer bill with all items below & records the sale.'
        : `Saves each item below directly into ${targetMeta.label}.`;
    return `
      ${pageHead('Smart Bill Scanner', 'Snap a bill or slip photo — AI extracts items so you can review & save to any section', `<div class="head-actions"><a class="btn ghost sm" href="${targetMeta.hash}">Open ${targetMeta.label}</a></div>`)}
      <div class="card scan-card">
        <div class="scan-target-row" role="group" aria-label="Save scanned items to">
          <span class="small muted">Save to:</span>
          <div class="scan-target-pills">
            ${SCAN_TARGETS.map(t => `<button class="btn sm ${scanTarget === t.key ? '' : 'ghost'}" data-act="scan-target" data-val="${t.key}" type="button">${t.label}</button>`).join('')}
          </div>
        </div>
        <div class="scan-drop ${scanPreview ? 'has-preview' : ''}">
          ${scanPreview ? `
            <div class="scan-preview-wrap">
              <img class="scan-preview" src="${scanPreview}" alt="Uploaded bill preview">
              <div class="scan-actions">
                <button class="btn" data-act="scan-run" type="button" ${scanLoading ? 'disabled' : ''}>${scanLoading ? 'Scanning…' : 'Scan with AI'}</button>
                <label class="btn ghost file-btn">Change Photo<input id="scan-file-gal" type="file" accept="image/*" hidden></label>
                <button class="btn ghost" data-act="scan-clear" type="button" ${scanLoading ? 'disabled' : ''}>Clear</button>
              </div>
            </div>
          ` : `
            <div class="scan-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>
            </div>
            <h3>Upload bill, receipt or handwritten slip</h3>
            <p class="small muted">Take a clear photo using your phone camera or pick an image from your gallery. AI reads item name, quantity, and price automatically.</p>
            <div class="scan-actions">
              <label class="btn file-btn">Take Photo<input id="scan-file-cam" type="file" accept="image/*" capture="environment" hidden></label>
              <label class="btn ghost file-btn">Choose from Gallery<input id="scan-file-gal" type="file" accept="image/*" hidden></label>
              <button class="btn ghost" data-act="scan-sample" type="button">Try sample scan</button>
            </div>
          `}
        </div>

        ${scanLoading ? `
          <div class="scan-loading" role="status" aria-live="polite">
            <span class="scan-spinner" aria-hidden="true"></span>
            <div>
              <b>Analyzing image with Gemini Vision…</b>
              <div class="small muted">Extracting item names, quantities, and prices into an editable table.</div>
            </div>
          </div>
        ` : ''}

        ${scanError ? `
          <div class="scan-banner err" role="alert">
            <div>
              <b>${scanMissingKey ? 'Gemini API key required' : 'Scan failed'}</b>
              <div class="small">${esc(scanError)}</div>
              ${scanMissingKey ? `<div class="small muted" style="margin-top:4px">Add <code>GEMINI_API_KEY</code> in Vercel Project Settings → Environment Variables and redeploy. Meanwhile, try the sample scan or add rows manually below.</div>` : ''}
            </div>
            <div class="scan-banner-btns">
              <button class="btn sm ghost" data-act="scan-sample" type="button">Try sample scan</button>
              <button class="btn sm ghost" data-act="scan-add-row" type="button">+ Add row</button>
            </div>
          </div>
        ` : ''}

        ${scanSuccess ? `
          <div class="scan-banner ok" role="status">
            <div><b>Saved successfully ✓</b> <span class="small">${esc(scanSuccess)}</span></div>
            <a class="btn sm" href="${targetMeta.hash}">Open ${targetMeta.label}</a>
          </div>
        ` : ''}
      </div>

      ${scanItems.length ? `
        <div class="card scan-review">
          <div class="card-head">
            <div>
              <h3>Review extracted items</h3>
              <p class="small muted" style="margin:2px 0 0">Nothing is saved yet. Edit any name, quantity, or price, delete wrong lines, or add missing rows.</p>
            </div>
            <span class="badge b-info" id="scan-count-val">${scanItems.length} item${scanItems.length === 1 ? '' : 's'}</span>
          </div>
          <div class="table-wrap">
            <table class="scan-table">
              <thead>
                <tr>
                  <th>Item name</th>
                  <th class="num" style="width:110px">Quantity</th>
                  <th class="num" style="width:130px">Price (₹)</th>
                  <th style="width:52px"></th>
                </tr>
              </thead>
              <tbody>
                ${scanItems.map((it, idx) => `
                  <tr>
                    <td><input type="text" data-scan-idx="${idx}" data-scan-field="item_name" value="${esc(it.item_name || '')}" placeholder="Item name" aria-label="Item name"></td>
                    <td class="num"><input type="number" min="0" step="any" data-scan-idx="${idx}" data-scan-field="quantity" value="${it.quantity === '' ? '' : Number(it.quantity) || 0}" aria-label="Quantity"></td>
                    <td class="num"><input type="number" min="0" step="any" data-scan-idx="${idx}" data-scan-field="price" value="${it.price === '' ? '' : Number(it.price) || 0}" aria-label="Price"></td>
                    <td class="num"><button class="btn ghost sm" data-act="scan-del-row" data-idx="${idx}" type="button" aria-label="Delete row">×</button></td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
          <div class="scan-summary">
            <button class="btn ghost sm" data-act="scan-add-row" type="button">+ Add item</button>
            <div class="scan-total">Estimated bill total: <b id="scan-total-val">${money(total)}</b></div>
          </div>
          <div class="scan-save-bar">
            <button class="btn" data-act="scan-save-db" type="button" ${scanSaving ? 'disabled' : ''}>${scanSaving ? 'Saving…' : `Save to ${targetMeta.label}`}</button>
            <span class="small muted">${saveNote}</span>
          </div>
        </div>
      ` : `
        <div class="card scan-review-empty">
          <div class="small muted">Extracted rows will appear here for review before saving.</div>
          <button class="btn ghost sm" data-act="scan-add-row" type="button">+ Add row manually</button>
        </div>
      `}
    `;
  }

  /* ---------- CUSTOM WEBSITE & POSTER REQUEST (Saves directly to Admin Panel in Supabase) ---------- */
  function renderBuilder() {
    if (!KSB) return `<div class="card"><div class="empty">Request form unavailable.</div></div>`;
    const isService = REQ.mode === 'service';
    const showPoster = REQ.need !== 'website';
    return `
      ${pageHead('Website & Poster', 'Fill how you want your website & poster — submit and our team will build it for you', `
        <div class="head-actions">
          <button class="btn ghost sm" data-act="req-reset" type="button">Clear form</button>
        </div>`)}
      ${reqSubmittedMsg ? `
        <div class="scan-banner ok" role="status" style="margin-top:0;margin-bottom:16px">
          <div><b>Submitted ✓</b> <span class="small">${esc(reqSubmittedMsg)}</span></div>
        </div>
      ` : ''}
      <div class="bld-layout">
        <form class="stack" data-form="req-submit">
          <div class="card">
            <div class="card-head"><h3>1. What do you want us to build?</h3></div>
            <div class="req-need-grid" role="group" aria-label="Order type">
              <button class="bld-mode-card ${REQ.need === 'both' ? 'active' : ''}" data-act="req-need" data-val="both" type="button">
                <b>Website + Poster</b>
                <span class="small muted">Both built for your shop</span>
              </button>
              <button class="bld-mode-card ${REQ.need === 'website' ? 'active' : ''}" data-act="req-need" data-val="website" type="button">
                <b>Website Only</b>
                <span class="small muted">Online shop or booking page</span>
              </button>
              <button class="bld-mode-card ${REQ.need === 'poster' ? 'active' : ''}" data-act="req-need" data-val="poster" type="button">
                <b>Poster Only</b>
                <span class="small muted">Social media or print poster</span>
              </button>
            </div>
          </div>

          <div class="card">
            <div class="card-head"><h3>2. Shop details</h3></div>
            <div class="grid2">
              <div class="field"><label for="req-shop">Shop name *</label><input id="req-shop" data-req-field="shopName" required value="${esc(REQ.shopName || '')}" placeholder="e.g. Royal Look Salon"></div>
              <div class="field"><label for="req-owner">Owner name</label><input id="req-owner" data-req-field="ownerName" value="${esc(REQ.ownerName || '')}" placeholder="Your name"></div>
            </div>
            <div class="grid2">
              <div class="field"><label for="req-phone">Phone number *</label><input id="req-phone" data-req-field="phone" type="tel" required value="${esc(REQ.phone || '')}" placeholder="9876543210"></div>
              <div class="field"><label for="req-hours">Opening hours</label><input id="req-hours" data-req-field="hours" value="${esc(REQ.hours || '')}" placeholder="9 AM – 9 PM"></div>
            </div>
            <div class="field"><label for="req-addr">Shop address</label><input id="req-addr" data-req-field="address" value="${esc(REQ.address || '')}" placeholder="Market road, city"></div>
            <div class="grid2">
              <div class="field"><label for="req-tagline">Tagline / short intro</label><input id="req-tagline" data-req-field="tagline" value="${esc(REQ.tagline || '')}" placeholder="What makes your shop special?"></div>
              <div class="field"><label for="req-offer">Offer / headline <span class="muted" style="font-weight:500">(optional)</span></label><input id="req-offer" data-req-field="offer" value="${esc(REQ.offer || '')}" placeholder="e.g. 10% off this week"></div>
            </div>
            <div class="field" style="margin-bottom:0"><label for="req-upi">UPI ID <span class="muted" style="font-weight:500">(optional)</span></label><input id="req-upi" data-req-field="upiId" value="${esc(REQ.upiId || '')}" placeholder="myshop@upi"></div>
          </div>

          <div class="card">
            <div class="card-head"><h3>3. Business type &amp; style</h3></div>
            <div class="bld-mode-grid">
              <button class="bld-mode-card ${!isService ? 'active' : ''}" data-act="req-mode" data-val="sell" type="button">
                <span class="bld-mode-ico">🛍️</span>
                <b>Selling Store</b>
                <span class="small muted">Kirana, clothes, electronics, bakery…</span>
              </button>
              <button class="bld-mode-card ${isService ? 'active' : ''}" data-act="req-mode" data-val="service" type="button">
                <span class="bld-mode-ico">✂️</span>
                <b>Service Shop</b>
                <span class="small muted">Salon, parlour, repair, clinic…</span>
              </button>
            </div>
            <div class="field" style="margin-top:14px">
              <label>Preferred color theme</label>
              <div class="bld-swatches">
                ${KSB.THEMES.map(t => `<button type="button" class="bld-swatch ${REQ.theme === t.key ? 'active' : ''}" data-act="req-theme" data-val="${t.key}">
                  <i style="background:${t.primary}"></i><span>${t.name}</span>
                </button>`).join('')}
              </div>
            </div>
            <div class="field">
              <label>UI style</label>
              <div class="bld-style-grid">
                ${KSB.UI_STYLES.map(s => `<button type="button" class="bld-style-card ${REQ.uiStyle === s.key ? 'active' : ''}" data-act="req-style" data-val="${s.key}">
                  <b>${s.name}</b><span class="small muted">${s.desc}</span>
                </button>`).join('')}
              </div>
            </div>
            ${showPoster ? `
              <div class="field" style="margin-bottom:0">
                <label>Choose poster site / size</label>
                <div class="bld-fmt-grid" role="group" aria-label="Choose poster platform and size">
                  ${KSB.POSTER_FORMATS.map(f => `<button class="bld-fmt-card ${REQ.posterFormat === f.key ? 'active' : ''}" data-act="req-fmt" data-val="${f.key}" type="button">
                    <span class="bld-fmt-ico" aria-hidden="true">${f.icon}</span>
                    <span class="bld-fmt-text"><b>${f.name}</b><small>${f.dim}</small></span>
                  </button>`).join('')}
                </div>
              </div>
            ` : ''}
          </div>

          <div class="card">
            <div class="card-head"><h3>4. Tell us how you want it</h3></div>
            <div class="field">
              <label for="req-items">${isService ? 'Services & prices / shop features' : 'Main products & prices'}</label>
              <textarea id="req-items" data-req-field="itemsText" rows="4" placeholder="${isService ? 'e.g. Haircut - ₹150\nBeard Trim - ₹100\nAC Cabin, Trained Staff' : 'e.g. Basmati Rice 5kg - ₹420\nMustard Oil 1L - ₹165\nSame-day delivery'}">${esc(REQ.itemsText || '')}</textarea>
            </div>
            <div class="field" style="margin-bottom:0">
              <label for="req-notes">Extra instructions / design wishes</label>
              <textarea id="req-notes" data-req-field="notes" rows="3" placeholder="Tell us anything else — special colors, Hindi/English text, logo ideas, or features you want…">${esc(REQ.notes || '')}</textarea>
            </div>
          </div>

          <div class="req-submit-bar">
            <button class="btn full" type="submit" ${reqSaving ? 'disabled' : ''}>${reqSaving ? 'Submitting…' : 'Submit Request'}</button>
            <p class="small muted" style="margin:8px 0 0;text-align:center">Your request goes directly to our admin team. Check its live status &amp; delivery link on the right.</p>
          </div>
        </form>

        <div class="bld-preview-col">
          <div class="card">
            <div class="card-head">
              <h3>My Requests</h3>
              <span class="small muted">${MY_REQUESTS.length} total</span>
            </div>
            ${MY_REQUESTS.length ? `<div class="req-my-list">
              ${MY_REQUESTS.map(r => {
                const st = KSB.statusMeta(r.status);
                return `<div class="req-my-card">
                  <div class="req-my-top">
                    <b>${esc(r.shopName || 'Shop Request')}</b>
                    <span class="badge ${st.cls}">${esc(st.label)}</span>
                  </div>
                  <div class="small muted">${esc(KSB.needLabel(r.need))} · ${r.createdAt ? new Date(r.createdAt).toLocaleDateString(KS.lib.locale()) : ''}</div>
                  ${r.adminNote ? `<div class="req-admin-note"><b>Update:</b> ${esc(r.adminNote)}</div>` : ''}
                  ${r.deliveryUrl ? `<a class="btn sm" style="margin-top:8px" href="${esc(r.deliveryUrl)}" target="_blank" rel="noopener">Open Delivered Link</a>` : ''}
                  ${r.posterUrl ? `<div class="notif-poster">
                    <img class="poster-preview-img" src="${esc(r.posterUrl)}" alt="Delivered poster" loading="lazy">
                    <div class="poster-actions">
                      <a class="btn ghost sm" href="${esc(r.posterUrl)}" target="_blank" rel="noopener">View Poster</a>
                      <a class="btn sm" href="${esc(r.posterUrl)}" download target="_blank" rel="noopener">Download Poster</a>
                    </div>
                  </div>` : ''}
                </div>`;
              }).join('')}
            </div>` : `<div class="empty" style="padding:20px">No requests submitted yet. Fill the form on the left and click <b>Submit Request</b>.</div>`}
          </div>
        </div>
      </div>`;
  }

  /* ---------- ADMIN PANEL (Visible & accessible ONLY to pradeepkumarkumar0780@gmail.com) ---------- */
  const admThemeName = k => ((KSB && KSB.THEMES.find(t => t.key === k)) || { name: k }).name;
  const admStyleName = k => ((KSB && KSB.UI_STYLES.find(s => s.key === k)) || { name: k }).name;
  const admFmtName = k => {
    const f = KSB && KSB.POSTER_FORMATS.find(x => x.key === k);
    return f ? `${f.name} (${f.dim})` : k;
  };
  const admDate = iso => iso ? new Date(iso).toLocaleDateString(KS.lib.locale()) : '—';
  const admDateTime = iso => iso ? new Date(iso).toLocaleString(KS.lib.locale()) : '—';

  function getMergedAdminShops() {
    if (ADMIN_SHOPS.length) return ADMIN_SHOPS.slice();
    const map = new Map();
    MY_REQUESTS.forEach(r => {
      const key = (r.userEmail || r.phone || r.shopName || 'unknown').toLowerCase();
      if (!map.has(key)) {
        map.set(key, {
          userId: r.userId || '',
          email: r.userEmail || '',
          ownerName: r.ownerName || '',
          shopName: r.shopName || 'My Shop',
          gst: '',
          provider: '',
          joinedAt: r.createdAt || '',
          lastSignInAt: '',
          phone: r.phone || '',
          address: r.address || '',
          businessMode: r.mode || '',
          salesCount: 0, salesRevenue: 0, salesCost: 0,
          expensesCount: 0, expensesTotal: 0,
          investmentsCount: 0, investmentsTotal: 0,
          loansCount: 0, billsCount: 0, billsTotal: 0, stockCount: 0,
          requestsTotal: 0, requestsPending: 0, requestsDone: 0
        });
      }
      const s = map.get(key);
      s.requestsTotal++;
      if (r.status === 'completed' || r.status === 'delivered') s.requestsDone++;
      else s.requestsPending++;
    });
    return Array.from(map.values());
  }

  function renderAdminRequestsTable(list, emptyMsg) {
    if (!list.length) return `<div class="empty">${emptyMsg}</div>`;
    return `<div class="table-wrap"><table>
      <thead><tr>
        <th>Shop &amp; Business</th>
        <th>Owner &amp; Contact</th>
        <th>Order &amp; Style</th>
        <th>Details &amp; Instructions</th>
        <th>Status</th>
        <th>Submitted</th>
        <th class="num">Actions</th>
      </tr></thead>
      <tbody>${list.map(r => {
        const st = KSB.statusMeta(r.status);
        return `<tr>
          <td>
            <b>${esc(r.shopName)}</b>
            <div class="small muted">${r.mode === 'service' ? 'Service Shop' : 'Selling Store'}${r.address ? ' · ' + esc(r.address) : ''}</div>
            ${r.hours ? `<div class="small muted">Hours: ${esc(r.hours)}</div>` : ''}
          </td>
          <td>
            <div>${esc(r.ownerName || '—')}</div>
            <div class="small">${esc(r.phone || '—')}</div>
            <div class="small muted">${esc(r.userEmail || '—')}</div>
            ${r.upiId ? `<div class="small muted">UPI: ${esc(r.upiId)}</div>` : ''}
          </td>
          <td>
            <div><b>${esc(KSB.needLabel(r.need))}</b></div>
            <div class="small muted">${esc(admThemeName(r.theme))} · ${esc(admStyleName(r.uiStyle))}</div>
            ${r.need !== 'website' ? `<div class="small muted">${esc(admFmtName(r.posterFormat))}</div>` : ''}
          </td>
          <td style="max-width:260px">
            ${r.tagline ? `<div class="small"><b>Tagline:</b> ${esc(r.tagline)}</div>` : ''}
            ${r.offer ? `<div class="small"><b>Offer:</b> ${esc(r.offer)}</div>` : ''}
            ${r.itemsText ? `<div class="small muted" style="white-space:pre-line">${esc(r.itemsText.slice(0, 120))}${r.itemsText.length > 120 ? '…' : ''}</div>` : ''}
            ${r.notes ? `<div class="small muted" style="white-space:pre-line"><i>${esc(r.notes.slice(0, 100))}${r.notes.length > 100 ? '…' : ''}</i></div>` : ''}
            ${r.deliveryUrl ? `<div class="small" style="margin-top:4px"><a href="${esc(r.deliveryUrl)}" target="_blank" rel="noopener">Open Delivery Link</a></div>` : ''}
            ${r.posterUrl ? `<div style="margin-top:6px"><a href="${esc(r.posterUrl)}" target="_blank" rel="noopener" title="Open uploaded poster"><img class="adm-poster-thumb" src="${esc(r.posterUrl)}" alt="Poster" loading="lazy"></a></div>` : ''}
            ${r.adminNote ? `<div class="small muted"><b>Note:</b> ${esc(r.adminNote)}</div>` : ''}
          </td>
          <td><span class="badge ${st.cls}">${esc(st.label)}</span></td>
          <td class="small muted">${esc(admDate(r.createdAt))}</td>
          <td class="num actions-cell">
            <button class="btn ghost sm" data-act="admin-add-poster" data-id="${esc(r.id)}" type="button">${r.posterUrl ? 'Edit Poster' : 'Add Poster'}</button>
            <button class="btn ghost sm" data-act="admin-add-url" data-id="${esc(r.id)}" type="button">${r.deliveryUrl ? 'Edit URL' : 'Add URL'}</button>
            ${(r.status !== 'completed' && r.status !== 'delivered') ? `<button class="btn sm" data-act="admin-mark-done" data-id="${esc(r.id)}" type="button">Done</button>` : ''}
            <button class="btn ghost sm" data-act="admin-manage-req" data-id="${esc(r.id)}" type="button">Manage</button>
            <button class="btn ghost sm" data-act="admin-del-req" data-id="${esc(r.id)}" type="button">Delete</button>
          </td>
        </tr>`;
      }).join('')}</tbody>
    </table></div>`;
  }

  function renderAdminCards(list, emptyMsg) {
    if (!list.length) return `<div class="empty">${emptyMsg}</div>`;
    return `<div class="adm-list">
      ${list.map(r => {
        const st = KSB.statusMeta(r.status);
        return `<article class="adm-card">
          <div class="adm-head">
            <div>
              <h4>${esc(r.shopName)} <span class="badge ${st.cls}">${esc(st.label)}</span></h4>
              <div class="small muted">${esc(KSB.needLabel(r.need))} · ${esc(r.ownerName || 'Owner')} · ${esc(r.phone || 'No phone')} · ${esc(r.userEmail || '—')}</div>
              <div class="small muted">${esc(admDateTime(r.createdAt))}</div>
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap">
              <button class="btn ghost sm" data-act="admin-add-poster" data-id="${esc(r.id)}" type="button">${r.posterUrl ? 'Edit Poster' : 'Add Poster'}</button>
              <button class="btn ghost sm" data-act="admin-add-url" data-id="${esc(r.id)}" type="button">${r.deliveryUrl ? 'Edit URL' : 'Add URL'}</button>
              ${(r.status !== 'completed' && r.status !== 'delivered') ? `<button class="btn sm" data-act="admin-mark-done" data-id="${esc(r.id)}" type="button">Done</button>` : ''}
              <button class="btn ghost sm" data-act="admin-del-req" data-id="${esc(r.id)}" type="button">Delete</button>
            </div>
          </div>
          <div class="adm-meta-grid">
            <div><b>Business:</b> ${r.mode === 'service' ? 'Service Shop' : 'Selling Store'}</div>
            <div><b>Theme:</b> ${esc(admThemeName(r.theme))}</div>
            <div><b>UI Style:</b> ${esc(admStyleName(r.uiStyle))}</div>
            ${r.need !== 'website' ? `<div><b>Poster Size:</b> ${esc(admFmtName(r.posterFormat))}</div>` : ''}
            ${r.address ? `<div><b>Address:</b> ${esc(r.address)}</div>` : ''}
            ${r.hours ? `<div><b>Hours:</b> ${esc(r.hours)}</div>` : ''}
            ${r.upiId ? `<div><b>UPI ID:</b> ${esc(r.upiId)}</div>` : ''}
            ${r.offer ? `<div><b>Offer:</b> ${esc(r.offer)}</div>` : ''}
            ${r.tagline ? `<div><b>Tagline:</b> ${esc(r.tagline)}</div>` : ''}
          </div>
          ${r.itemsText ? `<div class="adm-block"><b>${r.mode === 'service' ? 'Services / Features:' : 'Products / Items:'}</b><pre>${esc(r.itemsText)}</pre></div>` : ''}
          ${r.notes ? `<div class="adm-block"><b>Custom Instructions:</b><pre>${esc(r.notes)}</pre></div>` : ''}
          <form class="adm-update-form" data-form="admin-save-req" data-id="${esc(r.id)}">
            <div class="grid3">
              <div class="field" style="margin:0"><label>Status</label>
                <select name="status">
                  ${KSB.STATUS_LIST.map(s => `<option value="${s.key}"${r.status === s.key ? ' selected' : ''}>${s.label}</option>`).join('')}
                </select>
              </div>
              <div class="field" style="margin:0"><label>Delivery link (Website / Poster URL)</label><input name="deliveryUrl" value="${esc(r.deliveryUrl || '')}" placeholder="https://..."></div>
              <div class="field" style="margin:0"><label>Note to shopkeeper</label><input name="adminNote" value="${esc(r.adminNote || '')}" placeholder="Ready! Check the link above."></div>
            </div>
            <div style="margin-top:10px;display:flex;justify-content:flex-end">
              <button class="btn sm" type="submit">Save update</button>
            </div>
          </form>
        </article>`;
      }).join('')}
    </div>`;
  }

  function renderAdminReqBody(list, emptyMsg) {
    const filtered = filterRows(list, searchQuery.admin, ['shopName', 'ownerName', 'phone', 'userEmail', 'address', 'status', 'need', 'notes', 'itemsText']);
    return `
      <div class="table-toolbar">
        <input class="search-input" type="search" data-search="admin" value="${esc(searchQuery.admin || '')}" placeholder="Search shop, owner, phone, email or notes…" aria-label="Search requests">
        <button class="btn sm ${adminViewMode === 'table' ? 'saffron' : 'ghost'}" data-act="admin-view-mode" data-val="table" type="button">Table</button>
        <button class="btn sm ${adminViewMode === 'cards' ? 'saffron' : 'ghost'}" data-act="admin-view-mode" data-val="cards" type="button">Cards</button>
        <button class="btn ghost sm" data-act="csv-admin-requests" type="button">↓ CSV</button>
      </div>
      ${adminViewMode === 'table'
        ? renderAdminRequestsTable(filtered, list.length ? 'No matching requests found.' : emptyMsg)
        : renderAdminCards(filtered, list.length ? 'No matching requests found.' : emptyMsg)}`;
  }

  async function notifySiteReady(r, deliveryUrl, adminNote, posterUrl = '') {
    if (!r) return;
    const itemLabel = r.need === 'poster' ? 'poster' : r.need === 'website' ? 'website' : 'website & poster';
    const title = r.need === 'poster' ? 'Your poster is ready!' : r.need === 'website' ? 'Your website is ready!' : 'Your website & poster are ready!';
    const finalPoster = posterUrl || r.posterUrl || '';
    const parts = [`Your custom ${itemLabel} for "${r.shopName || 'your shop'}" is ready.`];
    if (deliveryUrl) parts.push(`Open link: ${deliveryUrl}`);
    if (finalPoster) parts.push('Your poster is attached below — tap View or Download.');
    if (adminNote) parts.push(`Note: ${adminNote}`);
    const entry = {
      id: uid(),
      recipientId: r.userId || null,
      recipientEmail: r.userEmail || r.shopName || '',
      title,
      body: parts.join('\n'),
      tone: 'good',
      posterUrl: finalPoster,
      senderEmail: user.email || ADMIN_EMAIL,
      createdAt: new Date().toISOString()
    };
    if (cloud && typeof Remote.sendNotification === 'function') {
      await Remote.sendNotification(entry);
    }
    NOTIFICATIONS.unshift(entry);
  }

  function openAdminPosterModal(id) {
    const r = MY_REQUESTS.find(x => x.id === id);
    if (!r) return;
    let bg = $('#editModal');
    if (!bg) {
      bg = document.createElement('div');
      bg.id = 'editModal';
      bg.className = 'modal-bg';
      bg.setAttribute('role', 'dialog');
      bg.setAttribute('aria-modal', 'true');
      document.body.appendChild(bg);
      bg.addEventListener('click', e => { if (e.target === bg) closeEditModal(); });
    }
    bg.innerHTML = `<div class="modal">
      <button class="close" data-act="close-edit" type="button" aria-label="Close">×</button>
      <h2 style="font-size:22px;margin-top:0">${r.posterUrl ? 'Edit poster' : 'Add poster'}</h2>
      <p class="small muted" style="margin:4px 0 14px">${esc(r.shopName)} · ${esc(KSB.needLabel(r.need))}</p>
      <form data-form="admin-save-poster" data-id="${esc(r.id)}">
        ${r.posterUrl ? `<div style="margin-bottom:12px"><img class="poster-preview-img" src="${esc(r.posterUrl)}" alt="Current poster" id="adm-poster-preview"></div>` : `<div style="margin-bottom:12px"><img class="poster-preview-img hidden" src="" alt="Poster preview" id="adm-poster-preview"></div>`}
        <div class="field">
          <label for="adm-poster-file">Upload poster image (PNG / JPG / WebP, max 10 MB)</label>
          <input id="adm-poster-file" name="posterFile" type="file" accept="image/png,image/jpeg,image/webp,image/gif">
        </div>
        <div class="field">
          <label for="adm-poster-url">Or paste poster image URL <span class="muted" style="font-weight:500">(optional)</span></label>
          <input id="adm-poster-url" name="posterUrl" type="url" value="${esc(r.posterUrl || '')}" placeholder="https://...">
        </div>
        <div class="field">
          <label for="adm-poster-note">Message / note to shopkeeper <span class="muted" style="font-weight:500">(optional)</span></label>
          <input id="adm-poster-note" name="adminNote" value="${esc(r.adminNote || '')}" placeholder="Your poster is ready! Download it below.">
        </div>
        <div class="grid2" style="margin-top:16px">
          <button class="btn ghost full" type="submit" name="mode" value="save">Save Poster</button>
          <button class="btn full" type="submit" name="mode" value="send">Send Poster &amp; Done</button>
        </div>
      </form>
    </div>`;
    bg.classList.add('open');
    const fileInp = $('#adm-poster-file');
    const prevImg = $('#adm-poster-preview');
    if (fileInp && prevImg) {
      fileInp.addEventListener('change', () => {
        const f = fileInp.files && fileInp.files[0];
        if (!f) return;
        const url = URL.createObjectURL(f);
        prevImg.src = url;
        prevImg.classList.remove('hidden');
      });
    }
  }

  function openAdminUrlModal(id) {
    const r = MY_REQUESTS.find(x => x.id === id);
    if (!r) return;
    let bg = $('#editModal');
    if (!bg) {
      bg = document.createElement('div');
      bg.id = 'editModal';
      bg.className = 'modal-bg';
      bg.setAttribute('role', 'dialog');
      bg.setAttribute('aria-modal', 'true');
      document.body.appendChild(bg);
      bg.addEventListener('click', e => { if (e.target === bg) closeEditModal(); });
    }
    bg.innerHTML = `<div class="modal">
      <button class="close" data-act="close-edit" type="button" aria-label="Close">×</button>
      <h2 style="font-size:22px;margin-top:0">${r.deliveryUrl ? 'Edit site URL' : 'Add site URL'}</h2>
      <p class="small muted" style="margin:4px 0 14px">${esc(r.shopName)} · ${esc(KSB.needLabel(r.need))}</p>
      <form data-form="admin-save-url" data-id="${esc(r.id)}">
        <div class="field">
          <label for="adm-url-input">Website / Poster URL *</label>
          <input id="adm-url-input" name="deliveryUrl" type="url" required value="${esc(r.deliveryUrl || '')}" placeholder="https://your-shop-site.vercel.app">
        </div>
        <div class="field">
          <label for="adm-url-note">Message / note to shopkeeper <span class="muted" style="font-weight:500">(optional)</span></label>
          <input id="adm-url-note" name="adminNote" value="${esc(r.adminNote || '')}" placeholder="Your site is live! Open the link above.">
        </div>
        <div class="grid2" style="margin-top:16px">
          <button class="btn ghost full" type="submit" name="mode" value="save">Save URL</button>
          <button class="btn full" type="submit" name="mode" value="done">Save URL &amp; Done</button>
        </div>
      </form>
    </div>`;
    bg.classList.add('open');
    const inp = $('#adm-url-input');
    if (inp) inp.focus();
  }

  function openAdminManageModal(id) {
    const r = MY_REQUESTS.find(x => x.id === id);
    if (!r) return;
    let bg = $('#editModal');
    if (!bg) {
      bg = document.createElement('div');
      bg.id = 'editModal';
      bg.className = 'modal-bg';
      bg.setAttribute('role', 'dialog');
      bg.setAttribute('aria-modal', 'true');
      document.body.appendChild(bg);
      bg.addEventListener('click', e => { if (e.target === bg) closeEditModal(); });
    }
    bg.innerHTML = `<div class="modal">
      <button class="close" data-act="close-edit" type="button" aria-label="Close">×</button>
      <h2 style="font-size:24px;margin-top:0">${esc(r.shopName)}</h2>
      <p class="small muted" style="margin:4px 0 12px">${esc(KSB.needLabel(r.need))} · ${esc(r.ownerName || 'Owner')} · ${esc(r.phone || '—')} · ${esc(r.userEmail || '—')}</p>
      <div class="adm-meta-grid" style="margin-bottom:12px">
        <div><b>Business:</b> ${r.mode === 'service' ? 'Service Shop' : 'Selling Store'}</div>
        <div><b>Theme:</b> ${esc(admThemeName(r.theme))}</div>
        <div><b>UI Style:</b> ${esc(admStyleName(r.uiStyle))}</div>
        ${r.need !== 'website' ? `<div><b>Poster Size:</b> ${esc(admFmtName(r.posterFormat))}</div>` : ''}
        ${r.address ? `<div><b>Address:</b> ${esc(r.address)}</div>` : ''}
        ${r.hours ? `<div><b>Hours:</b> ${esc(r.hours)}</div>` : ''}
        ${r.upiId ? `<div><b>UPI ID:</b> ${esc(r.upiId)}</div>` : ''}
        ${r.offer ? `<div><b>Offer:</b> ${esc(r.offer)}</div>` : ''}
        ${r.tagline ? `<div><b>Tagline:</b> ${esc(r.tagline)}</div>` : ''}
      </div>
      ${r.itemsText ? `<div class="adm-block" style="margin-bottom:10px"><b>${r.mode === 'service' ? 'Services / Features:' : 'Products / Items:'}</b><pre>${esc(r.itemsText)}</pre></div>` : ''}
      ${r.notes ? `<div class="adm-block" style="margin-bottom:12px"><b>Custom Instructions:</b><pre>${esc(r.notes)}</pre></div>` : ''}
      <form data-form="admin-save-req" data-id="${esc(r.id)}">
        <div class="field"><label>Status</label>
          <select name="status">
            ${KSB.STATUS_LIST.map(s => `<option value="${s.key}"${r.status === s.key ? ' selected' : ''}>${s.label}</option>`).join('')}
          </select>
        </div>
        <div class="field"><label>Delivery link (Website / Poster URL)</label><input name="deliveryUrl" value="${esc(r.deliveryUrl || '')}" placeholder="https://..."></div>
        <div class="field"><label>Note to shopkeeper</label><input name="adminNote" value="${esc(r.adminNote || '')}" placeholder="Ready! Check the link above."></div>
        <div class="grid2" style="margin-top:16px">
          <button class="btn ghost full" data-act="close-edit" type="button">Cancel</button>
          <button class="btn full" type="submit">Save update</button>
        </div>
      </form>
    </div>`;
    bg.classList.add('open');
  }

  function renderAdmin() {
    if (!isAdmin) return renderOverview();
    const list = adminFilter === 'all' ? MY_REQUESTS : MY_REQUESTS.filter(r => r.status === adminFilter);
    const countOf = s => MY_REQUESTS.filter(r => r.status === s).length;
    return `
      ${pageHead('Admin Panel', 'All shopkeeper requests for custom websites & posters', `
        <div class="head-actions">
          <button class="btn ghost sm" data-act="admin-refresh" type="button">↻ Refresh</button>
        </div>`)}
      <div class="kpis kpis-4">
        ${kpi('Total requests', MY_REQUESTS.length, 'All submitted orders', '', 'k-blue')}
        ${kpi('Pending', countOf('pending'), 'Waiting to start', countOf('pending') ? 'bad' : 'good', 'k-amber')}
        ${kpi('In Progress', countOf('in_progress'), 'Currently building', '', 'k-teal')}
        ${kpi('Done / Delivered', countOf('completed') + countOf('delivered'), 'Finished orders', 'good', 'k-green')}
      </div>
      <div class="card">
        <div class="card-head">
          <h3>Shopkeeper Requests</h3>
          <div class="party-tabs" role="tablist">
            <button class="btn sm ${adminFilter === 'all' ? 'saffron' : 'ghost'}" data-act="admin-filter" data-val="all" type="button">All</button>
            <button class="btn sm ${adminFilter === 'pending' ? 'saffron' : 'ghost'}" data-act="admin-filter" data-val="pending" type="button">Pending</button>
            <button class="btn sm ${adminFilter === 'in_progress' ? 'saffron' : 'ghost'}" data-act="admin-filter" data-val="in_progress" type="button">In Progress</button>
            <button class="btn sm ${adminFilter === 'completed' ? 'saffron' : 'ghost'}" data-act="admin-filter" data-val="completed" type="button">Completed</button>
            <button class="btn sm ${adminFilter === 'delivered' ? 'saffron' : 'ghost'}" data-act="admin-filter" data-val="delivered" type="button">Delivered</button>
          </div>
        </div>
        ${renderAdminReqBody(list, `No ${adminFilter === 'all' ? '' : adminFilter.replace('_', ' ') + ' '}requests yet.`)}
      </div>`;
  }

  function renderAdminPending() {
    if (!isAdmin) return renderOverview();
    const list = MY_REQUESTS.filter(r => r.status === 'pending' || r.status === 'in_progress');
    return `
      ${pageHead('Pending Orders', 'Active queue of requests waiting to be built or in progress', `
        <div class="head-actions">
          <button class="btn ghost sm" data-act="admin-refresh" type="button">↻ Refresh</button>
        </div>`)}
      <div class="card">
        <div class="card-head"><h3>Active Queue</h3><span class="badge b-warn">${list.length} active</span></div>
        ${renderAdminReqBody(list, 'All caught up! No pending or in-progress orders right now.')}
      </div>`;
  }

  function renderAdminCompleted() {
    if (!isAdmin) return renderOverview();
    const list = MY_REQUESTS.filter(r => r.status === 'completed' || r.status === 'delivered');
    return `
      ${pageHead('Completed Orders', 'Finished and delivered website & poster orders', `
        <div class="head-actions">
          <button class="btn ghost sm" data-act="admin-refresh" type="button">↻ Refresh</button>
        </div>`)}
      <div class="card">
        <div class="card-head"><h3>Completed Archive</h3><span class="badge b-good">${list.length} done</span></div>
        ${renderAdminReqBody(list, 'No completed or delivered orders yet.')}
      </div>`;
  }

  function renderAdminShops() {
    if (!isAdmin) return renderOverview();
    const allShops = getMergedAdminShops();
    const shops = filterRows(allShops, searchQuery.adminShops, ['shopName', 'ownerName', 'email', 'phone', 'gst', 'address', 'businessMode', 'provider']);
    const totalSales = allShops.reduce((s, x) => s + x.salesRevenue, 0);
    const totalBills = allShops.reduce((s, x) => s + x.billsCount, 0);
    const totalReqs = allShops.reduce((s, x) => s + x.requestsTotal, 0);
    return `
      ${pageHead('Shopkeepers', 'Complete table of every registered shop & shopkeeper across Kaamsetu', `
        <div class="head-actions">
          <button class="btn ghost sm" data-act="admin-refresh" type="button">↻ Refresh</button>
        </div>`)}
      <div class="kpis kpis-4">
        ${kpi('Total shopkeepers', allShops.length, 'Registered shops', '', 'k-blue')}
        ${kpi('Total sales volume', money(totalSales), 'Across all shops', 'good', 'k-green')}
        ${kpi('Total bills', totalBills, 'Invoices created', '', 'k-teal')}
        ${kpi('Total requests', totalReqs, `${allShops.reduce((s, x) => s + x.requestsPending, 0)} pending`, '', 'k-amber')}
      </div>
      <div class="card">
        <div class="card-head">
          <h3>All Shops &amp; Shopkeepers Data</h3>
          <span class="small muted">${shops.length} of ${allShops.length} shown</span>
        </div>
        <div class="table-toolbar">
          <input class="search-input" type="search" data-search="adminShops" value="${esc(searchQuery.adminShops || '')}" placeholder="Search shop name, owner, email, phone, GST or address…" aria-label="Search shopkeepers">
          <button class="btn ghost sm" data-act="csv-admin-shops" type="button">↓ CSV</button>
        </div>
        ${shops.length ? `<div class="table-wrap"><table>
          <thead><tr>
            <th>Shop</th>
            <th>Owner</th>
            <th>Contact</th>
            <th>GST / Login</th>
            <th>Joined / Last Active</th>
            <th class="num">Sales</th>
            <th class="num">Expenses</th>
            <th class="num">Net Profit</th>
            <th class="num">Invest</th>
            <th class="num">Bills</th>
            <th class="num">Stock</th>
            <th class="num">Credit</th>
            <th class="num">Requests</th>
            <th class="num">Action</th>
          </tr></thead>
          <tbody>${shops.map(s => {
            const netProfit = (s.salesRevenue - s.salesCost) - s.expensesTotal;
            return `<tr>
              <td>
                <b>${esc(s.shopName || 'My Shop')}</b>
                ${s.businessMode ? `<div class="small muted">${s.businessMode === 'service' ? 'Service Shop' : 'Selling Store'}</div>` : ''}
                ${s.address ? `<div class="small muted">${esc(s.address)}</div>` : ''}
              </td>
              <td>${esc(s.ownerName || '—')}</td>
              <td>
                <div>${esc(s.email || '—')}</div>
                ${s.phone ? `<div class="small muted">${esc(s.phone)}</div>` : ''}
              </td>
              <td>
                <div>${s.gst ? esc(s.gst) : '<span class="small muted">No GST</span>'}</div>
                ${s.provider ? `<div class="small muted">${esc(s.provider)}</div>` : ''}
              </td>
              <td class="small">
                <div>${esc(admDate(s.joinedAt))}</div>
                <div class="muted">${s.lastSignInAt ? 'Seen ' + esc(admDate(s.lastSignInAt)) : 'Not signed in'}</div>
              </td>
              <td class="num"><div>${money(s.salesRevenue)}</div><div class="small muted">${s.salesCount} entries</div></td>
              <td class="num"><div>${money(s.expensesTotal)}</div><div class="small muted">${s.expensesCount} entries</div></td>
              <td class="num ${netProfit >= 0 ? 'good' : 'bad'}"><b>${netProfit < 0 ? '−' : ''}${money(Math.abs(netProfit))}</b></td>
              <td class="num"><div>${money(s.investmentsTotal)}</div><div class="small muted">${s.investmentsCount}</div></td>
              <td class="num"><div>${money(s.billsTotal)}</div><div class="small muted">${s.billsCount}</div></td>
              <td class="num">${s.stockCount}</td>
              <td class="num">${s.loansCount}</td>
              <td class="num">
                <div><b>${s.requestsTotal}</b></div>
                ${s.requestsTotal ? `<div class="small muted">${s.requestsPending} pend · ${s.requestsDone} done</div>` : ''}
              </td>
              <td class="num actions-cell">
                ${s.userId ? `<button class="btn ghost sm" data-act="admin-msg-shop" data-id="${esc(s.userId)}" type="button">Message</button>` : '—'}
              </td>
            </tr>`;
          }).join('')}</tbody>
        </table></div>` : `<div class="empty">${allShops.length ? 'No matching shopkeepers found.' : 'No registered shopkeepers yet.'}</div>`}
      </div>`;
  }

  /* ---------- ADMIN SHOPS MAP (Locates every registered shop with an address) ---------- */
  function getAllMapShops() {
    const byId = new Map();
    const locById = new Map();
    SHOP_LOCATIONS.forEach(l => { if (l.userId) locById.set(l.userId, l); });
    getMergedAdminShops().forEach(s => {
      const l = locById.get(s.userId) || {};
      const row = {
        userId: s.userId || '',
        shopName: l.shopName || s.shopName || 'My Shop',
        ownerName: l.ownerName || s.ownerName || '—',
        email: l.email || s.email || '—',
        phone: l.phone || s.phone || '',
        address: l.address || s.address || '',
        area: l.area || '',
        city: l.city || '',
        pincode: l.pincode || '',
        lat: l.lat != null ? Number(l.lat) : null,
        lng: l.lng != null ? Number(l.lng) : null
      };
      byId.set(s.userId || row.email, row);
    });
    SHOP_LOCATIONS.forEach(l => {
      if (l.userId && !byId.has(l.userId)) byId.set(l.userId, Object.assign({}, l));
    });
    return Array.from(byId.values());
  }

  function renderAdminMap() {
    if (!isAdmin) return renderOverview();
    const all = getAllMapShops();
    const located = all.filter(s => s.lat != null && s.lng != null && !Number.isNaN(s.lat) && !Number.isNaN(s.lng));
    const missingPin = all.filter(s => (s.address || s.city || s.area || s.pincode) && (s.lat == null || s.lng == null));
    const missingAddr = all.filter(s => !(s.address || s.city || s.area || s.pincode));
    const areasMap = new Map();
    all.forEach(s => {
      const lbl = (s.area || s.city || '').trim();
      if (!lbl) return;
      areasMap.set(lbl, (areasMap.get(lbl) || 0) + 1);
    });
    const areas = Array.from(areasMap.entries()).sort((a, b) => b[1] - a[1]);
    const byArea = mapAreaFilter
      ? all.filter(s => ((s.area || s.city || '').trim().toLowerCase() === mapAreaFilter.toLowerCase()))
      : all;
    const filtered = filterRows(byArea, mapSearch, ['shopName', 'ownerName', 'email', 'phone', 'address', 'area', 'city', 'pincode']);

    return `
      ${pageHead('Shops Map', 'Locate every shopkeeper registered to Kaamsetu by area & address', `
        <div class="head-actions">
          ${missingPin.length ? `<button class="btn sm" data-act="admin-locate-missing" type="button" ${mapGeocoding ? 'disabled' : ''}>${mapGeocoding ? 'Locating…' : `Locate ${missingPin.length} on map`}</button>` : ''}
          <button class="btn ghost sm" data-act="admin-refresh" type="button">↻ Refresh</button>
        </div>`)}
      <div class="kpis kpis-4">
        ${kpi('Registered shops', all.length, 'Total in project', '', 'k-blue')}
        ${kpi('Located on map', located.length, 'With pinned location', 'good', 'k-green')}
        ${kpi('Areas covered', areas.length, 'Distinct areas / cities', '', 'k-teal')}
        ${kpi('Missing address', missingAddr.length, missingPin.length ? `${missingPin.length} waiting for pin` : 'All addresses pinned', missingAddr.length ? 'bad' : 'good', 'k-amber')}
      </div>
      <div class="card">
        <div class="card-head">
          <h3>Live Shop Locations</h3>
          <span class="small muted">${located.length} pinned on OpenStreetMap</span>
        </div>
        ${areas.length ? `<div class="map-area-pills" role="group" aria-label="Filter by area">
          <button class="btn sm ${!mapAreaFilter ? 'saffron' : 'ghost'}" data-act="admin-map-area" data-val="" type="button">All Areas (${all.length})</button>
          ${areas.map(([name, cnt]) => `<button class="btn sm ${mapAreaFilter === name ? 'saffron' : 'ghost'}" data-act="admin-map-area" data-val="${esc(name)}" type="button">${esc(name)} (${cnt})</button>`).join('')}
        </div>` : ''}
        <div id="admin-shops-map" class="map-canvas" aria-label="Map of registered shops"></div>
      </div>
      <div class="card" style="margin-top:18px">
        <div class="card-head">
          <h3>Shop Directory &amp; Areas</h3>
          <span class="small muted">${filtered.length} of ${all.length} shops</span>
        </div>
        <div class="table-toolbar">
          <input class="search-input" type="search" data-search="adminMap" value="${esc(mapSearch)}" placeholder="Search shop, owner, area, city or pincode…" aria-label="Search shop locations">
        </div>
        ${filtered.length ? `<div class="table-wrap"><table>
          <thead><tr>
            <th>Shop &amp; Owner</th>
            <th>Area / City</th>
            <th>Full Address</th>
            <th>Contact</th>
            <th>Status</th>
            <th class="num">Action</th>
          </tr></thead>
          <tbody>${filtered.map(s => {
            const hasPin = s.lat != null && s.lng != null && !Number.isNaN(s.lat) && !Number.isNaN(s.lng);
            const hasAddr = !!(s.address || s.city || s.area || s.pincode);
            const stBadge = hasPin
              ? '<span class="badge b-good">On Map</span>'
              : hasAddr
                ? '<span class="badge b-warn">Needs Pin</span>'
                : '<span class="badge b-gray">No Address</span>';
            return `<tr>
              <td><b>${esc(s.shopName)}</b><div class="small muted">${esc(s.ownerName || '—')}</div></td>
              <td><div>${esc(s.area || s.city || '—')}</div>${s.area && s.city ? `<div class="small muted">${esc(s.city)}</div>` : ''}</td>
              <td class="small">${esc(s.address || '—')}${s.pincode ? ` · ${esc(s.pincode)}` : ''}</td>
              <td class="small"><div>${esc(s.phone || '—')}</div><div class="muted">${esc(s.email || '—')}</div></td>
              <td>${stBadge}</td>
              <td class="num actions-cell">
                ${hasPin ? `<button class="btn ghost sm" data-act="admin-map-focus" data-id="${esc(s.userId)}" type="button">Focus</button>` : ''}
                ${s.userId ? `<button class="btn ghost sm" data-act="admin-msg-shop" data-id="${esc(s.userId)}" type="button">Ask Addr</button>` : ''}
              </td>
            </tr>`;
          }).join('')}</tbody>
        </table></div>` : '<div class="empty">No matching shops found.</div>'}
      </div>`;
  }

  function initAdminMap() {
    const el = document.getElementById('admin-shops-map');
    if (!el) return;
    if (typeof window.L === 'undefined') {
      el.innerHTML = '<div class="empty" style="padding:40px">Map library is still loading — please wait a second and tap Refresh.</div>';
      return;
    }
    if (adminMapInstance) {
      try { adminMapInstance.remove(); } catch (e) {}
      adminMapInstance = null;
    }
    adminMapMarkers = {};
    const all = getAllMapShops();
    const filtered = mapAreaFilter
      ? all.filter(s => ((s.area || s.city || '').trim().toLowerCase() === mapAreaFilter.toLowerCase()))
      : all;
    const pinned = filtered.filter(s => s.lat != null && s.lng != null && !Number.isNaN(s.lat) && !Number.isNaN(s.lng));

    const map = window.L.map(el, { scrollWheelZoom: true }).setView([22.5937, 78.9629], 5);
    window.L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors'
    }).addTo(map);

    const bounds = [];
    pinned.forEach(s => {
      const m = window.L.marker([s.lat, s.lng]).addTo(map);
      const areaTxt = [s.area, s.city, s.pincode].filter(Boolean).join(', ');
      m.bindPopup(
        `<b>${esc(s.shopName)}</b><br>` +
        `${esc(s.ownerName || '')}<br>` +
        (s.address ? `${esc(s.address)}<br>` : '') +
        (areaTxt ? `<small>${esc(areaTxt)}</small><br>` : '') +
        (s.phone ? `<small>📞 ${esc(s.phone)}</small><br>` : '') +
        `<small>${esc(s.email || '')}</small>`
      );
      if (s.userId) adminMapMarkers[s.userId] = m;
      bounds.push([s.lat, s.lng]);
    });
    if (bounds.length === 1) map.setView(bounds[0], 14);
    else if (bounds.length > 1) map.fitBounds(bounds, { padding: [36, 36], maxZoom: 14 });
    adminMapInstance = map;
    setTimeout(() => { try { map.invalidateSize(); } catch (e) {} }, 120);
  }

  /* ---------- ADMIN MESSAGES (One-way notifications to shopkeepers) ---------- */
  function renderAdminMessages() {
    if (!isAdmin) return renderOverview();
    const shops = getMergedAdminShops().filter(s => s.userId);
    const toneLabel = t => t === 'good' ? 'Good / Offer' : t === 'warn' ? 'Important' : 'Info';
    const toneBadge = t => t === 'good' ? 'b-good' : t === 'warn' ? 'b-warn' : 'b-info';
    return `
      ${pageHead('Messages', 'Send one-way notifications to shopkeepers — they can only read them in Notifications', `
        <div class="head-actions">
          <button class="btn ghost sm" data-act="admin-refresh" type="button">↻ Refresh</button>
        </div>`)}
      <div class="grid-side">
        <div class="card">
          <h3>Send notification</h3>
          <form data-form="admin-send-notif">
            <div class="field">
              <label for="notif-recipient">Send to</label>
              <select id="notif-recipient" name="recipientId">
                <option value=""${!msgTargetId ? ' selected' : ''}>All shopkeepers (Broadcast)</option>
                ${shops.map(s => `<option value="${esc(s.userId)}"${msgTargetId === s.userId ? ' selected' : ''}>${esc(s.shopName)} · ${esc(s.ownerName || s.email)} (${esc(s.email)})</option>`).join('')}
              </select>
            </div>
            <div class="field">
              <label for="notif-tone">Type</label>
              <select id="notif-tone" name="tone">
                <option value="info">Info / Announcement</option>
                <option value="good">Good News / Offer / Ready</option>
                <option value="warn">Important / Alert</option>
              </select>
            </div>
            <div class="field">
              <label for="notif-title">Title *</label>
              <input id="notif-title" name="title" required maxlength="120" placeholder="e.g. Your website is live!">
            </div>
            <div class="field">
              <label for="notif-body">Message *</label>
              <textarea id="notif-body" name="body" required rows="5" maxlength="1500" placeholder="Write the message shopkeepers will see in their Notifications…"></textarea>
            </div>
            <div class="field">
              <label for="notif-poster">Attach poster image <span class="muted" style="font-weight:500">(optional, PNG/JPG/WebP)</span></label>
              <input id="notif-poster" name="posterFile" type="file" accept="image/png,image/jpeg,image/webp,image/gif">
            </div>
            <button class="btn full" type="submit" ${notifSending ? 'disabled' : ''}>${notifSending ? 'Sending…' : 'Send notification'}</button>
            <p class="small muted" style="margin:8px 0 0;text-align:center">One-way only: shopkeepers cannot reply or send messages back.</p>
          </form>
        </div>
        <div class="card">
          <div class="card-head">
            <h3>Sent notifications</h3>
            <span class="small muted">${NOTIFICATIONS.length} total</span>
          </div>
          ${NOTIFICATIONS.length ? `<div class="table-wrap"><table>
            <thead><tr>
              <th>Recipient</th>
              <th>Title &amp; Message</th>
              <th>Type</th>
              <th>Sent</th>
              <th class="num">Action</th>
            </tr></thead>
            <tbody>${NOTIFICATIONS.map(n => `<tr>
              <td><b>${n.recipientId ? esc(n.recipientEmail || 'Shopkeeper') : 'All shopkeepers'}</b></td>
              <td style="max-width:340px">
                <div><b>${esc(n.title)}</b></div>
                <div class="small muted" style="white-space:pre-line">${esc(n.body)}</div>
                ${n.posterUrl ? `<div style="margin-top:6px"><a href="${esc(n.posterUrl)}" target="_blank" rel="noopener" title="Open attached poster"><img class="adm-poster-thumb" src="${esc(n.posterUrl)}" alt="Poster" loading="lazy"></a></div>` : ''}
              </td>
              <td><span class="badge ${toneBadge(n.tone)}">${esc(toneLabel(n.tone))}</span></td>
              <td class="small muted">${esc(admDateTime(n.createdAt))}</td>
              <td class="num actions-cell">
                <button class="btn ghost sm" data-act="admin-del-notif" data-id="${esc(n.id)}" type="button">Delete</button>
              </td>
            </tr>`).join('')}</tbody>
          </table></div>` : '<div class="empty">No notifications sent yet. Use the form on the left to message a shopkeeper or broadcast to everyone.</div>'}
        </div>
      </div>`;
  }

  /* ---------- SHOPKEEPER NOTIFICATIONS (Read-only — cannot reply) ---------- */
  function renderNotifications() {
    if (isAdmin) return renderAdminMessages();
    const unread = unreadNotifCount();
    const toneBadge = t => t === 'good' ? 'b-good' : t === 'warn' ? 'b-warn' : 'b-info';
    const toneLabel = t => t === 'good' ? 'Update' : t === 'warn' ? 'Important' : 'Notice';
    return `
      ${pageHead('Notifications', 'Messages and announcements from Kaamsetu', `
        <div class="head-actions">
          ${unread ? `<button class="btn sm" data-act="notif-mark-all" type="button">Mark all read (${unread})</button>` : ''}
          <button class="btn ghost sm" data-act="notif-refresh" type="button">↻ Refresh</button>
        </div>`)}
      <div class="card">
        <div class="card-head">
          <h3>Inbox</h3>
          <span class="small muted">${NOTIFICATIONS.length} message${NOTIFICATIONS.length === 1 ? '' : 's'}${unread ? ` · ${unread} unread` : ''}</span>
        </div>
        ${NOTIFICATIONS.length ? `<div class="notif-list">
          ${NOTIFICATIONS.map(n => {
            const isUnread = !readNotifIds.has(n.id);
            const cls = `notif-card tone-${n.tone === 'good' ? 'good' : n.tone === 'warn' ? 'warn' : 'info'}${isUnread ? ' unread' : ''}`;
            return `<article class="${cls}">
              <div class="notif-head">
                <h4 class="notif-title">${isUnread ? '<span class="notif-dot" aria-label="Unread"></span>' : ''}${esc(n.title)} <span class="badge ${toneBadge(n.tone)}">${esc(toneLabel(n.tone))}</span></h4>
                <span class="small muted">${esc(admDateTime(n.createdAt))}</span>
              </div>
              <p class="notif-body">${esc(n.body)}</p>
            </article>`;
          }).join('')}
        </div>` : '<div class="empty">No notifications right now. Messages from Kaamsetu will appear here.</div>'}
      </div>`;
  }

  /* ---------- PARTIES (Customers & Suppliers Directory) ---------- */
  function renderParties() {
    const all = buildParties(D.loans, BILLS, T);
    const totalRec = all.reduce((s, p) => s + p.receivable, 0);
    const totalPay = all.reduce((s, p) => s + p.payable, 0);
    const overdueCount = all.filter(p => p.overdue).length;
    const byRole = partyFilter === 'all' ? all : all.filter(p => p.role === partyFilter || p.role === 'both');
    const list = filterRows(byRole, searchQuery.parties, ['name', 'phone', 'role']);
    const waHref = p => {
      const digits = String(p.phone || '').replace(/\D+/g, '');
      const base = digits ? `https://wa.me/${digits.length === 10 ? '91' + digits : digits}` : 'https://wa.me/';
      return `${base}?text=${encodeURIComponent(whatsappReminderText(user.shop, { party: p.name }, p.receivable, currentLang()))}`;
    };
    return `
      ${pageHead('Parties', 'Every customer and supplier auto-organized from your bills & credit', '')}
      <div class="kpis kpis-4">
        ${kpi('Total parties', all.length, `${all.filter(p => p.role !== 'supplier').length} customers · ${all.filter(p => p.role !== 'customer').length} suppliers`, '', 'k-blue')}
        ${kpi('To receive', money(totalRec), 'From customers', 'good', 'k-green')}
        ${kpi('To pay', money(totalPay), 'To suppliers', totalPay ? 'bad' : '', 'k-red')}
        ${kpi('Overdue parties', overdueCount, 'Past due date', overdueCount ? 'bad' : 'good', 'k-amber')}
      </div>
      <div class="card">
        <div class="card-head">
          <h3>Party directory</h3>
          <div class="party-tabs" role="tablist">
            <button class="btn sm ${partyFilter === 'all' ? 'saffron' : 'ghost'}" data-act="party-filter" data-val="all" type="button">All</button>
            <button class="btn sm ${partyFilter === 'customer' ? 'saffron' : 'ghost'}" data-act="party-filter" data-val="customer" type="button">Customers</button>
            <button class="btn sm ${partyFilter === 'supplier' ? 'saffron' : 'ghost'}" data-act="party-filter" data-val="supplier" type="button">Suppliers</button>
          </div>
        </div>
        <div class="table-toolbar">
          <input class="search-input" type="search" data-search="parties" value="${esc(searchQuery.parties || '')}" placeholder="Search party name or phone…" aria-label="Search parties">
          <button class="btn ghost sm" data-act="csv-parties" type="button">↓ CSV</button>
        </div>
        ${list.length ? `<div class="table-wrap"><table>
          <thead><tr><th>Party</th><th>Role</th><th class="num">Billed</th><th class="num">Receivable</th><th class="num">Payable</th><th>Status</th><th></th></tr></thead>
          <tbody>${list.map(p => `<tr>
            <td><b>${esc(p.name)}</b>${p.phone ? `<div class="small muted">${esc(p.phone)}</div>` : ''}</td>
            <td><span class="badge ${p.role === 'supplier' ? 'b-warn' : p.role === 'both' ? 'b-info' : 'b-gray'}">${p.role === 'supplier' ? 'Supplier' : p.role === 'both' ? 'Both' : 'Customer'}</span></td>
            <td class="num">${p.billed ? `${money(p.billed)} <span class="small muted">(${p.billCount})</span>` : '—'}</td>
            <td class="num ${p.receivable ? 'good' : ''}">${p.receivable ? money(p.receivable) : '—'}</td>
            <td class="num ${p.payable ? 'bad' : ''}">${p.payable ? money(p.payable) : '—'}</td>
            <td>${p.overdue ? '<span class="badge b-bad">Overdue</span>' : (p.receivable || p.payable ? '<span class="badge b-warn">Pending</span>' : '<span class="badge b-good">Settled</span>')}</td>
            <td class="num actions-cell">
              ${p.receivable > 0 ? `<a class="btn wa sm" href="${waHref(p)}" target="_blank" rel="noopener">WhatsApp</a>` : ''}
            </td>
          </tr>`).join('')}</tbody></table></div>`
        : `<div class="empty">${all.length ? 'No matching parties found.' : 'Add a customer bill or credit record and your directory builds itself automatically.'}</div>`}
      </div>`;
  }

  /* ---------- REPORTS (P&L Statement + GST Summary) ---------- */
  function renderReports() {
    const isAll = reportMode === 'all';
    const sales = isAll ? D.sales : D.sales.filter(x => inM(x, period));
    const exps = isAll ? D.expenses : D.expenses.filter(x => inM(x, period));
    const invs = isAll ? D.investments : D.investments.filter(x => inM(x, period));
    const bills = isAll ? BILLS : BILLS.filter(x => inM(x, period));

    const rev = sum(sales, 'amount');
    const cogs = sum(sales, 'cost');
    const gross = rev - cogs;
    const totalExp = sum(exps, 'amount');
    const net = gross - totalExp;
    const totalInv = sum(invs, 'amount');
    const margin = rev > 0 ? (net / rev * 100).toFixed(1) + '%' : '—';
    const expCats = groupBy(exps, 'category');

    let taxable = 0, gstTotal = 0, cgstTotal = 0, sgstTotal = 0, gstBills = 0;
    bills.forEach(b => {
      const rate = Number(b.gstPct) || 0;
      const t = billTotalsWithGst(b.items, b.discount, rate);
      taxable += t.taxable;
      if (rate > 0) { gstBills++; gstTotal += t.gst; cgstTotal += t.cgst; sgstTotal += t.sgst; }
    });
    const ls = loanSummary(D.loans, T);
    const aging = creditAging(D.loans, T);
    const label = isAll ? 'All time' : monthName(period);
    return `
      ${pageHead('Reports', `Business statement & GST summary · ${label}`, `
        <div class="head-actions">
          <button class="btn sm ${reportMode === 'month' ? 'saffron' : 'ghost'}" data-act="report-mode" data-val="month" type="button">${shortMonth(period)}</button>
          <button class="btn sm ${reportMode === 'all' ? 'saffron' : 'ghost'}" data-act="report-mode" data-val="all" type="button">All time</button>
          <button class="btn ghost sm" data-act="print-report" type="button">Print / PDF</button>
        </div>`)}
      <div class="two report-sheet">
        <div class="card">
          <div class="card-head"><h3>Profit &amp; Loss Statement</h3><span class="badge ${net >= 0 ? 'b-good' : 'b-bad'}">${net >= 0 ? 'Profitable' : 'Loss'}</span></div>
          <table class="stmt">
            <tbody>
              <tr><td>Total Sales Revenue</td><td class="num"><b>${money(rev)}</b></td></tr>
              <tr><td>Less: Cost of Goods Sold</td><td class="num bad">− ${money(cogs)}</td></tr>
              <tr><td><b>Gross Profit</b></td><td class="num ${gross >= 0 ? 'good' : 'bad'}"><b>${money(gross)}</b></td></tr>
              <tr><td>Less: Operating Expenses</td><td class="num bad">− ${money(totalExp)}</td></tr>
              <tr class="total"><td>Net ${net >= 0 ? 'Profit' : 'Loss'} (${margin})</td><td class="num ${net >= 0 ? 'good' : 'bad'}">${net < 0 ? '−' : ''}${money(Math.abs(net))}</td></tr>
              <tr><td class="muted">Capital Investments (assets, excluded from P&amp;L)</td><td class="num" style="color:var(--info)">${money(totalInv)}</td></tr>
            </tbody>
          </table>
        </div>
        <div class="stack">
          <div class="card">
            <div class="card-head"><h3>GST / Tax Summary</h3><span class="small muted">${gstBills} GST bill${gstBills === 1 ? '' : 's'}</span></div>
            <table class="stmt">
              <tbody>
                <tr><td>Total Bills (${bills.length})</td><td class="num">${money(taxable)}</td></tr>
                <tr><td>CGST Collected</td><td class="num">${money(cgstTotal)}</td></tr>
                <tr><td>SGST Collected</td><td class="num">${money(sgstTotal)}</td></tr>
                <tr class="total"><td>Total GST</td><td class="num">${money(gstTotal)}</td></tr>
              </tbody>
            </table>
          </div>
          <div class="card">
            <div class="card-head"><h3>Credit Aging</h3><a class="link-btn" href="#lend">Open Lend</a></div>
            <div class="aging-grid">
              <div class="aging-box a-fresh"><span>0–30 days</span><b>${money(aging.d0_30)}</b></div>
              <div class="aging-box a-mid"><span>31–60 days</span><b>${money(aging.d31_60)}</b></div>
              <div class="aging-box a-old"><span>60+ days</span><b>${money(aging.d60p)}</b></div>
            </div>
            <div class="toggle-row" style="padding:10px 0 0;border:none"><span>Supplier payables</span><b class="bad">${money(ls.outSuppliers)}</b></div>
          </div>
        </div>
      </div>
      <div class="two" style="margin-top:18px">
        <div class="card">
          <div class="card-head"><h3>Expense breakdown · ${label}</h3></div>
          ${expCats.length ? expCats.map(g => `<div class="bar-row"><span>${esc(g.name)}</span><b>${money(g.total)}</b></div>
            <div class="bar"><span style="width:${Math.round(g.total / Math.max(1, totalExp) * 100)}%"></span></div>`).join('') : '<div class="empty">No expenses in this period.</div>'}
        </div>
        <div class="card">
          <div class="card-head"><h3>Download accountant exports</h3></div>
          <p class="small muted" style="margin-bottom:14px">Every CSV includes a UTF-8 BOM so Hindi names and rupee amounts open cleanly in Microsoft Excel and Google Sheets.</p>
          <div class="csv-group">
            <button class="btn ghost sm" data-act="csv-sales" type="button">↓ Sales CSV</button>
            <button class="btn ghost sm" data-act="csv-expenses" type="button">↓ Expenses CSV</button>
            <button class="btn ghost sm" data-act="csv-investments" type="button">↓ Investments CSV</button>
            <button class="btn ghost sm" data-act="csv-loans" type="button">↓ Credit CSV</button>
          </div>
        </div>
      </div>`;
  }

  /* ---------- Edit modal ---------- */
  function openEditModal(kind, id) {
    let rec = null, title = 'Edit entry', body = '';
    if (kind === 'sale') {
      rec = D.sales.find(x => x.id === id); if (!rec) return;
      title = 'Edit sale';
      body = `
        <div class="field"><label>Item / description</label><input name="title" required value="${esc(rec.title)}"></div>
        <div class="grid2">
          <div class="field"><label>Sale amount (₹)</label><input name="amount" type="number" min="1" step="1" required value="${rec.amount}"></div>
          <div class="field"><label>Cost price (₹)</label><input name="cost" type="number" min="0" step="1" value="${rec.cost || 0}"></div>
        </div>
        <div class="grid2">
          <div class="field"><label>Date</label><input name="date" type="date" value="${esc(rec.date)}"></div>
          <div class="field"><label>Category</label><input name="category" value="${esc(rec.category || 'Sales')}"></div>
        </div>`;
    } else if (kind === 'expense') {
      rec = D.expenses.find(x => x.id === id); if (!rec) return;
      title = 'Edit expense';
      const cats = ['Rent', 'Salary', 'Utilities', 'Transport', 'Packaging', 'Repairs', 'Other'];
      body = `
        <div class="field"><label>Expense</label><input name="title" required value="${esc(rec.title)}"></div>
        <div class="grid2">
          <div class="field"><label>Amount (₹)</label><input name="amount" type="number" min="1" step="1" required value="${rec.amount}"></div>
          <div class="field"><label>Date</label><input name="date" type="date" value="${esc(rec.date)}"></div>
        </div>
        <div class="field"><label>Category</label><select name="category">${cats.map(c => `<option${c === rec.category ? ' selected' : ''}>${c}</option>`).join('')}</select></div>`;
    } else if (kind === 'inv') {
      rec = D.investments.find(x => x.id === id); if (!rec) return;
      title = 'Edit investment';
      const cats = ['Equipment', 'Furniture', 'Vehicle', 'Stock / inventory', 'Renovation', 'Other'];
      body = `
        <div class="field"><label>Asset / description</label><input name="title" required value="${esc(rec.title)}"></div>
        <div class="grid2">
          <div class="field"><label>Amount (₹)</label><input name="amount" type="number" min="1" step="1" required value="${rec.amount}"></div>
          <div class="field"><label>Date</label><input name="date" type="date" value="${esc(rec.date)}"></div>
        </div>
        <div class="field"><label>Type</label><select name="category">${cats.map(c => `<option${c === rec.category ? ' selected' : ''}>${c}</option>`).join('')}</select></div>`;
    } else if (kind === 'loan') {
      rec = D.loans.find(x => x.id === id); if (!rec) return;
      title = 'Edit credit record';
      body = `
        <div class="field"><label>Customer or supplier name</label><input name="party" required value="${esc(rec.party)}"></div>
        <div class="field"><label>Phone number (WhatsApp)</label><input name="phone" type="tel" maxlength="20" placeholder="e.g. 9876543210" value="${esc(rec.phone || '')}"></div>
        <div class="grid2">
          <div class="field"><label>Amount (₹)</label><input name="amount" type="number" min="1" step="1" required value="${rec.amount}"></div>
          <div class="field"><label>Date</label><input name="date" type="date" value="${esc(rec.date)}"></div>
        </div>
        <div style="border:1px solid var(--line);border-radius:12px;padding:12px;margin:6px 0 12px;background:var(--bg)">
          <div class="small" style="font-weight:700;margin-bottom:8px">Payment deadline (Pay within / अंतिम तिथि)</div>
          <div class="ai-chips" style="margin-bottom:10px">
            <button class="ai-chip" data-act="set-due-days" data-days="3" type="button">+3 days</button>
            <button class="ai-chip" data-act="set-due-days" data-days="7" type="button">+7 days</button>
            <button class="ai-chip" data-act="set-due-days" data-days="15" type="button">+15 days</button>
            <button class="ai-chip" data-act="set-due-days" data-days="30" type="button">+30 days</button>
          </div>
          <div class="grid2">
            <div class="field" style="margin-bottom:0"><label>Pay within (days)</label><input data-role="due-days" type="number" min="0" max="3650" placeholder="e.g. 7"></div>
            <div class="field" style="margin-bottom:0"><label>Due date</label><input name="due" type="date" value="${esc(rec.due || '')}"></div>
          </div>
        </div>
        <div class="field"><label>Note</label><input name="note" value="${esc(rec.note || '')}"></div>`;
    } else if (kind === 'stock') {
      rec = STOCK.find(x => x.id === id); if (!rec) return;
      title = 'Edit stock item';
      const units = ['pcs', 'pack', 'kg', 'L', 'btl', 'box'];
      body = `
        <div class="field"><label>Item name</label><input name="name" required value="${esc(rec.name)}"></div>
        <div class="grid2">
          <div class="field"><label>Category</label><input name="category" value="${esc(rec.category || '')}"></div>
          <div class="field"><label>Unit</label><select name="unit">${units.map(u => `<option value="${u}"${u === rec.unit ? ' selected' : ''}>${u}</option>`).join('')}</select></div>
        </div>
        <div class="grid2">
          <div class="field"><label>Qty</label><input name="qty" type="number" min="0" step="1" required value="${Number(rec.qty) || 0}"></div>
          <div class="field"><label>Low-stock alert</label><input name="minQty" type="number" min="0" step="1" value="${Number(rec.minQty) || 0}"></div>
        </div>
        <div class="grid2">
          <div class="field"><label>Buy price (₹)</label><input name="buyPrice" type="number" min="0" step="1" required value="${Number(rec.buyPrice) || 0}"></div>
          <div class="field"><label>Sell price (₹)</label><input name="sellPrice" type="number" min="0" step="1" required value="${Number(rec.sellPrice) || 0}"></div>
        </div>`;
    } else return;

    editing = { kind, id };
    let bg = $('#editModal');
    if (!bg) {
      bg = document.createElement('div');
      bg.id = 'editModal';
      bg.className = 'modal-bg';
      bg.setAttribute('role', 'dialog');
      bg.setAttribute('aria-modal', 'true');
      document.body.appendChild(bg);
      bg.addEventListener('click', e => { if (e.target === bg) closeEditModal(); });
    }
    bg.innerHTML = `<div class="modal">
      <button class="close" data-act="close-edit" type="button" aria-label="Close">×</button>
      <h2 style="font-size:26px;margin-top:0">${title}</h2>
      <form data-form="edit-save" style="margin-top:16px">
        ${body}
        <div class="grid2" style="margin-top:18px">
          <button class="btn ghost full" data-act="close-edit" type="button">Cancel</button>
          <button class="btn full" type="submit">Save changes</button>
        </div>
      </form>
    </div>`;
    bg.classList.add('open');
    const first = bg.querySelector('input');
    if (first) first.focus();
  }
  const closeEditModal = () => {
    editing = null;
    const bg = $('#editModal');
    if (bg) bg.classList.remove('open');
  };

  /* ---------- live sale profit preview ---------- */
  function updateSalePreview() {
    const prev = $('#sale-preview');
    const form = $('form[data-form="sale"]');
    if (!prev || !form) return;
    const amt = Number(form.elements.amount.value) || 0;
    const cost = Number(form.elements.cost.value) || 0;
    if (!(amt > 0)) { prev.classList.add('hidden'); return; }
    const profit = amt - cost;
    const pct = Math.round((profit / amt) * 100);
    prev.className = 'margin-preview ' + (profit >= 0 ? 'good' : 'bad');
    prev.textContent = profit >= 0
      ? `Estimated profit: ${money(profit)} (${pct}% margin)`
      : `Loss on this sale: −${money(Math.abs(profit))} (${pct}% margin)`;
  }

  /* ---------- AI SHOP ADVISOR (6-month growth study + Q&A + overdue WhatsApp QR reminders) ---------- */
  let aiChat = [];       // [{ role: 'user'|'ai', text, source }]
  let aiLoading = false;

  const qrImgUrl = data => data
    ? 'https://api.qrserver.com/v1/create-qr-code/?size=360x360&data=' + encodeURIComponent(data)
    : '';

  function getOverdueLenders() {
    return (D.loans || [])
      .filter(l => l && l.kind === 'lend' && loanOut(l) > 0 && l.due && l.due <= T)
      .map(l => {
        const out = Math.max(0, loanOut(l));
        const days = Math.max(0, Math.round((new Date(T) - new Date(l.due)) / 86400000));
        return Object.assign({}, l, { out, days });
      })
      .sort((a, b) => b.out - a.out || b.days - a.days);
  }

  function waPhoneUrl(phone, text) {
    const digits = String(phone || '').replace(/\D/g, '');
    const target = digits ? (digits.length === 10 ? '91' + digits : digits) : '';
    return `https://wa.me/${target}?text=${encodeURIComponent(text || '')}`;
  }

  function buildOverdueWaText(l) {
    const loc = myShopLocation() || {};
    const phone = String(loc.phone || '').trim();
    const upi = String(PREFS.upiId || '').trim();
    const out = Math.max(0, Number(l.out != null ? l.out : loanOut(l)));
    const upiHref = upiPayUrl(upi, user.shop, out, `Credit due ${l.party}`);
    const qrLink = upiHref ? qrImgUrl(upiHref) : '';
    const lang = currentLang();
    const isOverdue = !!(l.days && l.days > 0 && l.due);
    const isDueToday = !!(l.due && l.due === T);
    if (lang === 'hi') {
      const lines = [
        `नमस्ते ${l.party} जी,`,
        isOverdue
          ? `${user.shop} से विनम्र याद दिलाना चाहते हैं कि आपका ₹${Math.round(out)} का उधार बकाया है (देय तिथि: ${l.due}, ${l.days} दिन लेट)।`
          : isDueToday
            ? `${user.shop} से विनम्र याद दिलाना चाहते हैं कि आपका ₹${Math.round(out)} का भुगतान आज (${l.due}) अंतिम तिथि है।`
            : `${user.shop} से विनम्र याद दिलाना चाहते हैं कि आपका ₹${Math.round(out)} का उधार बकाया है${l.due ? ` (देय तिथि: ${l.due})` : ''}।`,
        `कृपया नीचे दिए गए UPI ID या फ़ोन नंबर पर ₹${Math.round(out)} का भुगतान कर दें:`
      ];
      if (phone) lines.push(`दुकानदार फ़ोन नंबर: ${phone}`);
      if (upi) lines.push(`UPI ID (इस पर भुगतान करें): ${upi}`);
      if (qrLink) lines.push(`QR Code से भुगतान करें: ${qrLink}`);
      lines.push('धन्यवाद!');
      return lines.join('\n');
    }
    const lines = [
      `Hello ${l.party},`,
      isOverdue
        ? `Gentle reminder from ${user.shop}: your due amount of ₹${Math.round(out)} is overdue (due date: ${l.due}, ${l.days} day${l.days === 1 ? '' : 's'} past due).`
        : isDueToday
          ? `Gentle reminder from ${user.shop}: your due amount of ₹${Math.round(out)} is due today (${l.due}).`
          : `Gentle reminder from ${user.shop}: your pending due amount is ₹${Math.round(out)}${l.due ? ` (due date: ${l.due})` : ''}.`,
      `Please pay ₹${Math.round(out)} using the shopkeeper's payment details below:`
    ];
    if (phone) lines.push(`Shopkeeper Phone: ${phone}`);
    if (upi) lines.push(`Shopkeeper UPI ID (please pay here): ${upi}`);
    if (qrLink) lines.push(`Scan QR Code to pay: ${qrLink}`);
    lines.push('Thank you!');
    return lines.join('\n');
  }

  function buildAiSummary() {
    const keys = lastSix();
    const S = keys.map(stats);
    const months = keys.map((k, i) => ({
      month: k, label: shortMonth(k),
      revenue: Math.round(S[i].revenue),
      profit: Math.round(S[i].profit),
      expenses: Math.round(S[i].loss),
      net: Math.round(S[i].net),
      invest: Math.round(S[i].invest),
      lent: Math.round(S[i].lend),
      collected: Math.round(S[i].collected)
    }));
    const first3 = S.slice(0, 3).reduce((a, x) => a + x.net, 0);
    const last3 = S.slice(3, 6).reduce((a, x) => a + x.net, 0);
    const totalProfit6 = S.reduce((a, x) => a + x.profit, 0);
    const totalLoss6 = S.reduce((a, x) => a + x.loss, 0);
    const totalNet6 = S.reduce((a, x) => a + x.net, 0);
    const totalRev6 = S.reduce((a, x) => a + x.revenue, 0);
    const growthPct = first3 ? Math.round(((last3 - first3) / Math.abs(first3)) * 100) : (last3 > 0 ? 100 : 0);
    const cur = S[5], prev = S[4];
    const momNetPct = prev.net ? Math.round(((cur.net - prev.net) / Math.abs(prev.net)) * 100) : (cur.net > 0 ? 100 : 0);
    const best = months.reduce((a, b) => b.net > a.net ? b : a, months[0]);
    const worst = months.reduce((a, b) => b.net < a.net ? b : a, months[0]);
    const expAll = D.expenses.filter(x => keys.some(k => inM(x, k)));
    const topExp = groupBy(expAll, 'category').slice(0, 3);
    const topProds = topItems(D.sales.filter(x => keys.some(k => inM(x, k))), 3);
    const overdue = getOverdueLenders();
    const overdueTotal = overdue.reduce((a, x) => a + x.out, 0);
    return {
      shopName: user.shop,
      months,
      totalRev6: Math.round(totalRev6),
      totalProfit6: Math.round(totalProfit6),
      totalLoss6: Math.round(totalLoss6),
      totalNet6: Math.round(totalNet6),
      growthPct,
      momNetPct,
      best,
      worst,
      topExp,
      topProds,
      overdueCount: overdue.length,
      overdueTotal: Math.round(overdueTotal),
      overdueList: overdue.slice(0, 8).map(o => ({ party: o.party, amount: Math.round(o.out), days: o.days, due: o.due })),
      marginPct: totalRev6 ? Math.round((totalProfit6 / totalRev6) * 100) : 0
    };
  }

  function buildAiSuggestions(sumData) {
    const out = [];
    if (sumData.growthPct > 0) {
      out.push({ tone: 'good', icon: '📈', title: `6-month growth: +${sumData.growthPct}%`, text: `Your recent 3 months outperformed the earlier 3 months. Keep pushing top items${sumData.topProds[0] ? ` like ${sumData.topProds[0].title}` : ''} and maintain expense discipline.` });
    } else if (sumData.growthPct < 0) {
      out.push({ tone: 'bad', icon: '📉', title: `6-month trend down: ${sumData.growthPct}%`, text: `Net profit slowed compared with 3 months ago. Compare ${sumData.worst.label} (${money(sumData.worst.net)}) with your best month ${sumData.best.label} (${money(sumData.best.net)}) to spot what changed.` });
    } else {
      out.push({ tone: 'warn', icon: '📊', title: 'Track more monthly entries', text: 'Log daily sales, cost price, and expenses consistently so Kaamsetu AI can detect accurate profit/loss shifts across 6 months.' });
    }
    if (sumData.topExp.length && sumData.totalLoss6 > 0) {
      const top = sumData.topExp[0];
      const pct = Math.round((top.total / sumData.totalLoss6) * 100);
      out.push({ tone: pct >= 45 ? 'warn' : 'info', icon: '💸', title: `Biggest expense: ${top.name} (${pct}%)`, text: `${money(top.total)} spent over 6 months. Trimming just 10% here saves ${money(Math.round(top.total * 0.1))}.` });
    }
    if (sumData.overdueCount > 0) {
      out.push({ tone: 'bad', icon: '⏳', title: `${sumData.overdueCount} overdue lender${sumData.overdueCount === 1 ? '' : 's'} (${money(sumData.overdueTotal)})`, text: 'Send polite WhatsApp reminders with your phone number & UPI QR code below to recover stuck cash faster.' });
    } else {
      out.push({ tone: 'good', icon: '✅', title: 'No overdue credit right now', text: 'Great cash flow control! Keep setting clear due dates whenever you give credit.' });
    }
    if (sumData.totalRev6 > 0 && sumData.marginPct < 15) {
      out.push({ tone: 'warn', icon: '🧮', title: `Low margin: ${sumData.marginPct}%`, text: 'Review supplier purchase rates and add high-margin items/bundles to raise gross profit.' });
    }
    return out;
  }

  function localAiReply(question, s, lang) {
    const q = String(question || '').toLowerCase();
    const isHi = lang === 'hi' || /[\u0900-\u097F]/.test(question);
    const hasData = s.totalRev6 > 0 || s.totalLoss6 > 0;
    if (!hasData) {
      return isHi
        ? 'अभी पिछले 6 महीनों का डेटा कम है। कृपया Profit, Loss और Lend में अपनी रोज़ की एंट्री डालें ताकि मैं सही सलाह दे सकूँ।'
        : 'You have very little 6-month data yet. Log your daily Sales (Profit), Expenses (Loss), and Credit (Lend) entries so I can analyze your shop accurately.';
    }
    if (/overdue|lend|udhar|credit|whatsapp|pay|उधार|बकाया|पैसा/.test(q)) {
      if (!s.overdueCount) {
        return isHi ? 'बढ़िया! अभी आपका कोई भी उधार overdue नहीं है।' : 'Good news — you currently have no overdue credit accounts.';
      }
      const names = s.overdueList.slice(0, 4).map(o => `• ${o.party}: ${money(o.amount)} (${o.days}d overdue)`).join('\n');
      return isHi
        ? `आपके ${s.overdueCount} लोगों पर कुल ${money(s.overdueTotal)} overdue है:\n${names}\n\nसलाह:\n1. नीचे दिए "Send on WhatsApp" बटन से फ़ोन नंबर व QR कोड के साथ विनम्र रिमाइंडर भेजें।\n2. 30+ दिन वाले बकायेदारों से किस्तों (part-payment) में पैसा माँगें।\n3. पुराना बकाया क्लियर होने तक नया बड़ा उधार न दें।`
        : `You have ${s.overdueCount} overdue account(s) totaling ${money(s.overdueTotal)}:\n${names}\n\nAction steps:\n1. Use the "Send on WhatsApp" buttons below — they include your phone number & UPI QR link.\n2. Offer part-payment options to customers overdue by 30+ days.\n3. Pause new large credit until old balances are cleared.`;
    }
    if (/expense|loss|cost|spend|cut|खर्च|नुकसान|कमी/.test(q)) {
      const list = s.topExp.map(g => `• ${g.name}: ${money(g.total)}`).join('\n') || '• No categorized expenses yet';
      return isHi
        ? `पिछले 6 महीनों में कुल खर्च ${money(s.totalLoss6)} रहा:\n${list}\n\nसलाह:\n1. सबसे बड़े खर्च (${s.topExp[0] ? s.topExp[0].name : 'Other'}) पर 10% बचत का लक्ष्य रखें — इससे ${money(Math.round((s.topExp[0] ? s.topExp[0].total : s.totalLoss6) * 0.1))} बचेगा।\n2. गैर-जरूरी खर्च हर हफ्ते चेक करें।\n3. सप्लायर से बल्क डिस्काउंट पर बात करें।`
        : `Over the last 6 months, your total expenses (Loss) were ${money(s.totalLoss6)}:\n${list}\n\nAction steps:\n1. Target a 10% cut in ${s.topExp[0] ? s.topExp[0].name : 'your largest expense'} to save ~${money(Math.round((s.topExp[0] ? s.topExp[0].total : s.totalLoss6) * 0.1))}.\n2. Audit small recurring bills (utilities, transport, packaging) every Sunday.\n3. Negotiate bulk pricing with suppliers for top-moving items.`;
    }
    const topP = s.topProds[0] ? `${s.topProds[0].title} (${money(s.topProds[0].revenue)})` : '—';
    return isHi
      ? `पिछले 6 महीनों की रिपोर्ट (${s.shopName}):\n• कुल बिक्री: ${money(s.totalRev6)} | सकल लाभ: ${money(s.totalProfit6)} (${s.marginPct}% मार्जिन)\n• कुल खर्च: ${money(s.totalLoss6)} | शुद्ध लाभ: ${money(s.totalNet6)}\n• ग्रोथ ट्रेंड: ${s.growthPct >= 0 ? '+' : ''}${s.growthPct}% (पिछले महीने से ${s.momNetPct >= 0 ? '+' : ''}${s.momNetPct}%)\n• सबसे अच्छा महीना: ${s.best.label} (${money(s.best.net)}) | सबसे कमजोर: ${s.worst.label} (${money(s.worst.net)})\n• टॉप आइटम: ${topP}\n\nक्या करें:\n1. ${s.growthPct < 0 ? `${s.worst.label} में कम हुई बिक्री/बढ़े खर्च की जाँच करें।` : 'ग्रोथ जारी रखने के लिए टॉप आइटम का स्टॉक हमेशा पूरा रखें।'}\n2. ओवरड्यू उधार (${money(s.overdueTotal)}) वसूलने के लिए नीचे से WhatsApp रिमाइंडर भेजें।\n3. Settings में अपना UPI ID और फ़ोन नंबर सेव रखें ताकि QR पेमेंट आसान हो।`
      : `6-Month Shop Report (${s.shopName}):\n• Revenue: ${money(s.totalRev6)} | Gross Profit: ${money(s.totalProfit6)} (${s.marginPct}% margin)\n• Expenses: ${money(s.totalLoss6)} | Net: ${money(s.totalNet6)}\n• Growth trend: ${s.growthPct >= 0 ? '+' : ''}${s.growthPct}% (MoM: ${s.momNetPct >= 0 ? '+' : ''}${s.momNetPct}%)\n• Best month: ${s.best.label} (${money(s.best.net)}) | Lowest: ${s.worst.label} (${money(s.worst.net)})\n• Top item: ${topP}\n\nWhat to do next:\n1. ${s.growthPct < 0 ? `Review why ${s.worst.label} dipped compared to ${s.best.label} and trim your biggest expense.` : 'Keep top-selling items well stocked and offer small combo deals to grow average bill value.'}\n2. Recover ${money(s.overdueTotal)} in overdue credit using the WhatsApp QR reminder buttons below.\n3. Keep your Phone & UPI ID updated in Settings so customers pay faster.`;
  }

  function openQrModal() {
    const upi = String(PREFS.upiId || '').trim();
    const loc = myShopLocation() || {};
    const upiHref = upiPayUrl(upi, user.shop, '', 'Payment to ' + user.shop);
    if (!upiHref) return toast('Add a valid UPI ID in Settings → Shop profile first.');
    const qrSrc = qrImgUrl(upiHref);
    let bg = $('#editModal');
    if (!bg) {
      bg = document.createElement('div');
      bg.id = 'editModal';
      bg.className = 'modal-bg';
      bg.setAttribute('role', 'dialog');
      bg.setAttribute('aria-modal', 'true');
      document.body.appendChild(bg);
      bg.addEventListener('click', e => { if (e.target === bg) closeEditModal(); });
    }
    bg.innerHTML = `<div class="modal" style="text-align:center">
      <button class="close" data-act="close-edit" type="button" aria-label="Close">×</button>
      <h2 style="font-size:22px;margin-top:0">${esc(user.shop)} · Payment QR</h2>
      <p class="small muted" style="margin:4px 0 14px">Share or download this QR so overdue customers can pay directly.</p>
      <img src="${esc(qrSrc)}" alt="UPI Payment QR" style="width:240px;height:240px;border-radius:14px;border:1px solid var(--line);padding:8px;background:#fff">
      <div style="margin-top:12px"><b>${esc(upi)}</b>${loc.phone ? `<div class="small muted">Phone: ${esc(loc.phone)}</div>` : ''}</div>
      <div class="grid2" style="margin-top:16px">
        <a class="btn ghost full" href="${esc(qrSrc)}" target="_blank" rel="noopener">Open QR</a>
        <a class="btn full" href="${esc(qrSrc)}" download="kaamsetu-upi-qr.png" target="_blank" rel="noopener">Download QR</a>
      </div>
    </div>`;
    bg.classList.add('open');
  }

  function renderAiAdvisor() {
    if (isAdmin) return renderAdmin();
    const s = buildAiSummary();
    const suggestions = buildAiSuggestions(s);
    const overdue = getOverdueLenders();
    const loc = myShopLocation() || {};
    const upi = String(PREFS.upiId || '').trim();
    const upiHref = upiPayUrl(upi, user.shop, '', 'Payment');
    const qrSrc = upiHref ? qrImgUrl(upiHref) : '';
    const chips = [
      'Analyze my 6-month growth',
      'Why did my profit change?',
      'How to reduce my expenses?',
      'What to say to overdue lenders?'
    ];

    return `
      ${pageHead('AI Advisor', '6-month profit & loss study, smart shop advice, and overdue WhatsApp QR reminders', `
        <div class="head-actions">
          ${aiChat.length ? `<button class="btn ghost sm" data-act="ai-clear" type="button">Clear chat</button>` : ''}
        </div>`)}
      <div class="kpis kpis-4">
        ${kpi('6-Month Profit', money(s.totalProfit6), `${s.marginPct}% avg margin`, s.totalProfit6 < 0 ? 'bad' : 'good', 'k-green')}
        ${kpi('6-Month Loss', money(s.totalLoss6), 'Total expenses', 'bad', 'k-red')}
        ${kpi('6-Month Growth', `${s.growthPct >= 0 ? '+' : ''}${s.growthPct}%`, `Net ${money(s.totalNet6)} · Best ${s.best.label}`, s.growthPct >= 0 ? 'good' : 'bad', 'k-blue')}
        ${kpi('Overdue Credit', money(s.overdueTotal), `${s.overdueCount} lender${s.overdueCount === 1 ? '' : 's'} past due`, s.overdueCount ? 'bad' : 'good', 'k-amber')}
      </div>

      <div class="two">
        <div class="card">
          <div class="card-head"><h3>6-Month Profit vs Loss</h3><span class="small muted">MoM: ${s.momNetPct >= 0 ? '+' : ''}${s.momNetPct}%</span></div>
          ${miniBars(s.months.map(m => m.net), s.months.map(m => m.label), '#059669', 5)}
          <div class="ai-sugg-list" style="margin-top:14px">
            ${suggestions.map(it => `<div class="insight ${it.tone}"><span>${it.icon}</span><div><b>${esc(it.title)}</b><div class="small" style="margin-top:2px;opacity:.9">${esc(it.text)}</div></div></div>`).join('')}
          </div>
        </div>

        <div class="card">
          <div class="card-head"><h3>Ask Kaamsetu AI</h3><span class="badge b-info">6-mo data</span></div>
          <div class="ai-chips">
            ${chips.map(c => `<button class="ai-chip" data-act="ai-chip" data-q="${esc(c)}" type="button">${esc(c)}</button>`).join('')}
          </div>
          <div class="ai-chat-box" id="ai-chat-box">
            ${aiChat.length ? aiChat.map(m => `<div class="ai-msg ${m.role}">${esc(m.text)}${m.source ? `<div class="ai-msg-meta">${esc(m.source)}</div>` : ''}</div>`).join('')
              : `<div class="empty" style="padding:18px">Ask anything about your shop — profit drop, cutting expenses, growing sales, or handling overdue credit.</div>`}
            ${aiLoading ? `<div class="ai-msg ai">Thinking with your 6-month data…</div>` : ''}
          </div>
          <form class="ai-input-row" data-form="ai-ask">
            <input name="question" required maxlength="1000" placeholder="Ask what to do in your condition… (Hindi or English)" ${aiLoading ? 'disabled' : ''}>
            <button class="btn" type="submit" ${aiLoading ? 'disabled' : ''}>${aiLoading ? 'Asking…' : 'Ask AI'}</button>
          </form>
        </div>
      </div>

      <div class="card" style="margin-top:18px">
        <div class="card-head">
          <div>
            <h3>Overdue Lenders · WhatsApp Reminders</h3>
            <p class="small muted" style="margin:2px 0 0">Send polite payment reminders on WhatsApp along with your phone number &amp; UPI QR code</p>
          </div>
          <button class="btn ghost sm" data-act="go-profile" type="button">Edit Phone / UPI</button>
        </div>
        <div class="ai-qr-box">
          ${qrSrc ? `<img class="ai-qr-img" src="${esc(qrSrc)}" alt="Your UPI QR code" loading="lazy">` : ''}
          <div style="flex:1;min-width:200px">
            <div><b>Payment Phone:</b> ${loc.phone ? esc(loc.phone) : '<span class="muted">Not set yet</span>'}</div>
            <div><b>UPI ID:</b> ${upi ? esc(upi) : '<span class="muted">Not set yet (add in Settings for QR code)</span>'}</div>
            <div class="small muted" style="margin-top:4px">${qrSrc ? 'Your scannable QR link & phone number are automatically added to every WhatsApp reminder.' : 'Add your Phone & UPI ID in Settings → Shop profile so customers can scan and pay.'}</div>
          </div>
          ${qrSrc ? `<button class="btn ghost sm" data-act="ai-show-qr" type="button">View / Download QR</button>` : `<button class="btn sm" data-act="go-profile" type="button">Add Phone / UPI</button>`}
        </div>
        ${overdue.length ? `<div class="ai-overdue-list">
          ${overdue.map(l => {
            const msg = buildOverdueWaText(l);
            const waHref = waPhoneUrl(l.phone, msg);
            return `<div class="ai-overdue-item">
              <div>
                <b>${esc(l.party)}</b>
                <span class="badge b-bad">${l.days === 0 ? 'Due Today' : `${l.days}d overdue`}</span>
                ${l.out >= 5000 ? `<span class="badge b-warn">High Amount</span>` : ''}
                <div class="small muted">Due ${esc(l.due)} · Pending: <b class="bad">${money(l.out)}</b></div>
                <div class="small muted">${l.phone ? `Lender Phone: <b>${esc(l.phone)}</b>` : 'No lender phone saved yet — click Add Phone to send directly'}</div>
              </div>
              <div class="poster-actions">
                <button class="btn ghost sm" data-act="edit-tx" data-kind="loan" data-id="${esc(l.id)}" type="button">${l.phone ? 'Edit Phone' : 'Add Phone'}</button>
                <button class="btn ghost sm" data-act="ai-copy-wa" data-id="${esc(l.id)}" type="button">Copy Message</button>
                <a class="btn wa sm" href="${waHref}" target="_blank" rel="noopener">${l.phone ? 'Send on WhatsApp' : 'Open WhatsApp'}</a>
              </div>
            </div>`;
          }).join('')}
        </div>` : `<div class="empty">No overdue lenders right now! Add due dates in <a href="#lend" style="text-decoration:underline">Lend</a> to track and remind overdue customers here.</div>`}
      </div>`;
  }

  async function askAiQuestion(question) {
    const q = String(question || '').trim();
    if (!q || aiLoading) return;
    const summary = buildAiSummary();
    const lang = currentLang();
    aiChat.push({ role: 'user', text: q });
    aiLoading = true;
    route({ keepScroll: true });
    const scrollChat = () => {
      const box = $('#ai-chat-box');
      if (box) box.scrollTop = box.scrollHeight;
    };
    scrollChat();
    try {
      const res = await fetch('/api/ai-advisor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: q,
          summary,
          history: aiChat.slice(-6),
          lang
        })
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data && data.reply) {
        aiChat.push({ role: 'ai', text: String(data.reply).trim(), source: 'Gemini AI' });
      } else {
        aiChat.push({
          role: 'ai',
          text: localAiReply(q, summary, lang),
          source: 'Built-in 6-month advisor'
        });
      }
    } catch (err) {
      aiChat.push({
        role: 'ai',
        text: localAiReply(q, summary, lang),
        source: 'Built-in 6-month advisor'
      });
    } finally {
      aiLoading = false;
      route({ keepScroll: true });
      scrollChat();
    }
  }

  const ADMIN_PAGES = new Set(['admin', 'admin-pending', 'admin-completed', 'admin-shops', 'admin-map', 'admin-messages', 'settings']);
  const PAGES = {
    overview: renderOverview, profit: renderProfit, loss: renderLoss, investment: renderInvestment,
    lend: renderLend, bill: renderBillPage, scanner: renderScanner,
    builder: renderBuilder, ai: renderAiAdvisor, admin: renderAdmin, 'admin-pending': renderAdminPending,
    'admin-completed': renderAdminCompleted, 'admin-shops': renderAdminShops,
    'admin-map': renderAdminMap, 'admin-messages': renderAdminMessages, notifications: renderNotifications,
    reports: renderReports, settings: renderSettings
  };

  /* ---------- shell ---------- */
  function paintShell() {
    if (isAdmin) {
      const snav = $('.sidebar-nav');
      if (snav) {
        snav.innerHTML = `
          <a class="side-link" data-page="admin" href="#admin"><span class="ico"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg></span>All Requests</a>
          <a class="side-link" data-page="admin-pending" href="#admin-pending"><span class="ico"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15 15"/></svg></span>Pending Orders</a>
          <a class="side-link" data-page="admin-completed" href="#admin-completed"><span class="ico"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg></span>Completed</a>
          <a class="side-link" data-page="admin-shops" href="#admin-shops"><span class="ico"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg></span>Shopkeepers</a>
          <a class="side-link" data-page="admin-map" href="#admin-map"><span class="ico"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg></span>Shops Map</a>
          <a class="side-link" data-page="admin-messages" href="#admin-messages"><span class="ico"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg></span>Messages</a>
        `;
      }
      const bnav = $('.bottomnav');
      if (bnav) {
        bnav.innerHTML = `
          <a class="side-link" data-page="admin" href="#admin"><svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg><span>Requests</span></a>
          <a class="side-link" data-page="admin-pending" href="#admin-pending"><svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15 15"/></svg><span>Pending</span></a>
          <a class="side-link" data-page="admin-shops" href="#admin-shops"><svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/></svg><span>Shops</span></a>
          <a class="side-link" data-page="admin-map" href="#admin-map"><svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg><span>Map</span></a>
          <a class="side-link" data-page="settings" href="#settings"><svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg><span>Settings</span></a>
        `;
      }
    }
    const sync = $('#syncState');
    if (sync) {
      sync.textContent = cloud ? 'Cloud sync on' : 'Stored in this browser';
      sync.className = 'sync-pill ' + (cloud ? 'on' : 'off');
    }
    const langBtn = $('.lang-toggle');
    if (langBtn) langBtn.textContent = currentLang() === 'hi' ? 'EN' : 'हिन्दी';
    if (user.provider === 'guest' && !$('#guestBanner')) {
      const b = document.createElement('div');
      b.id = 'guestBanner';
      b.className = 'guest-banner';
      b.innerHTML = '<span><b>Test mode.</b> You are using a guest account with sample shop data. Use Settings → Erase all records to start clean.</span><a href="index.html" class="btn ghost sm">Create real account</a>';
      $('.main').insertBefore(b, $('.main').firstChild);
    }
    $('#uname').textContent = user.name;
    $('#ushop').textContent = isAdmin ? 'Administrator' : user.shop;
    $('#uavatar').textContent = (user.name || 'S').trim()[0].toUpperCase();
    $('#today-label').textContent = new Date().toLocaleDateString(KS.lib.locale(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  }

  /* ---------- hideable left sidebar (desktop drawer) ---------- */
  const drawer = () => document.getElementById('sidebar');
  const scrimEl = () => document.querySelector('.scrim');
  const setDrawer = open => {
    const sb = drawer(); if (!sb) return;
    sb.classList.toggle('open', open);
    sb.setAttribute('aria-hidden', open ? 'false' : 'true');
    const sc = scrimEl(); if (sc) sc.classList.toggle('show', open);
    document.body.classList.toggle('drawer-open', open);
    const toggle = document.querySelector('.menu-toggle');
    if (toggle) toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (open) { const first = sb.querySelector('.side-link'); if (first) first.focus({ preventScroll: true }); }
  };

  function route(opts) {
    const keepScroll = opts && opts.keepScroll;
    const p = (location.hash || (isAdmin ? '#admin' : '#overview')).slice(1);
    const page = isAdmin
      ? (ADMIN_PAGES.has(p) ? p : 'admin')
      : ((PAGES[p] && !p.startsWith('admin')) ? p : 'overview');
    if (!keepScroll) setDrawer(false);
    $$('.side-link[data-page]').forEach(a => a.classList.toggle('active', a.dataset.page === page));
    $('#page-title').textContent = TITLES[page];
    document.title = TITLES[page] + ' · KAAMSETU';
    view.innerHTML = PAGES[page]();
    if (window.KAAMSETU_VOICE && window.KAAMSETU_VOICE.enhance) window.KAAMSETU_VOICE.enhance(view);
    if (page === 'bill' && !viewingBill) recomputeBill();
    if (page === 'admin-map') initAdminMap();
    if (!keepScroll) window.scrollTo({ top: 0 });
  }

  /* ---------- events ---------- */
  document.addEventListener('input', e => {
    if (e.target.dataset && e.target.dataset.reqField) {
      REQ[e.target.dataset.reqField] = e.target.value;
      persistReq();
      return;
    }
    if (e.target.dataset && e.target.dataset.scanField != null) {
      const idx = Number(e.target.dataset.scanIdx);
      const field = e.target.dataset.scanField;
      if (scanItems[idx]) {
        scanItems[idx][field] = field === 'item_name' ? e.target.value : (e.target.value === '' ? 0 : Math.max(0, Number(e.target.value) || 0));
        updateScanTotalDom();
      }
      return;
    }
    if (e.target.name === 'item-name') {
      const m = findStockByName(e.target.value);
      const tr = e.target.closest('tr');
      if (m && tr) {
        const rateEl = tr.querySelector('[name="item-rate"]');
        if (rateEl && !rateEl.value) rateEl.value = Number(m.sellPrice) || '';
      }
    }
    if (e.target.id === 's-title') {
      const m = findStockByName(e.target.value);
      const form = e.target.closest('form[data-form="sale"]');
      if (m && form) {
        if (!form.elements.amount.value && m.sellPrice) form.elements.amount.value = Number(m.sellPrice);
        if (!form.elements.cost.value && m.buyPrice) form.elements.cost.value = Number(m.buyPrice);
        if (!form.elements.category.value && m.category) form.elements.category.value = m.category;
      }
    }
    if (e.target.closest && e.target.closest('form[data-form="bill"]')) recomputeBill();
    if (e.target.closest && e.target.closest('form[data-form="sale"]')) updateSalePreview();
    const sk = e.target.dataset && e.target.dataset.search;
    if (sk) {
      const val = e.target.value;
      const pos = e.target.selectionStart;
      if (sk === 'adminMap') mapSearch = val;
      else searchQuery[sk] = val;
      route({ keepScroll: true });
      const nextInput = $(`[data-search="${sk}"]`);
      if (nextInput) {
        nextInput.focus({ preventScroll: true });
        try { nextInput.setSelectionRange(pos, pos); } catch (err) { /* ignore */ }
      }
    }
  });

  document.addEventListener('change', async e => {
    if ((e.target.id === 'scan-file-cam' || e.target.id === 'scan-file-gal') && e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      e.target.value = '';
      scanError = ''; scanMissingKey = false; scanSuccess = '';
      try {
        const res = await compressImageFile(file);
        scanPreview = res.dataUrl;
        scanBase64 = res.base64;
        scanMime = res.mimeType;
        route({ keepScroll: true });
      } catch (err) {
        scanError = err.message || 'Could not load image.';
        route({ keepScroll: true });
      }
      return;
    }
    if (e.target.id === 'period' && /^\d{4}-\d{2}$/.test(e.target.value)) { period = e.target.value; route(); }
    if (e.target.closest && e.target.closest('form[data-form="bill"]')) recomputeBill();
    const cf = e.target.dataset && e.target.dataset.catFilter;
    if (cf) { catFilter[cf] = e.target.value; route({ keepScroll: true }); }
    if (e.target.id === 'voice-lang') {
      try { localStorage.setItem('ks:voicelang', e.target.value); } catch (err) { /* private mode */ }
      toast(e.target.value === 'hi-IN' ? 'Voice input set to हिन्दी' : 'Voice input set to English (India)');
    }
    if (e.target.id === 'site-lang') {
      try { localStorage.setItem('ks:lang', e.target.value); } catch (err) { /* private mode */ }
      location.reload();
    }
    if (e.target.id === 'import-backup' && e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result || ''));
          const check = validateBackup(parsed);
          if (!check.ok) return toast(check.error);
          const merged = mergeBackup({ sales: D.sales, expenses: D.expenses, investments: D.investments, loans: D.loans, bills: BILLS }, parsed);
          if (!confirm(`Restore backup? ${merged.added} new record(s) will be added and merged safely without deleting existing entries.`)) return;
          D = merged.data;
          BILLS = merged.bills;
          save(); persistBills();
          toast(`Backup restored · ${merged.added} new record(s) added`);
          route();
        } catch (err) { toast('Could not read backup file. Make sure it is a valid KAAMSETU JSON export.'); }
      };
      reader.readAsText(file);
      e.target.value = '';
    }
  });

  document.addEventListener('click', async e => {
    const el = e.target.closest('[data-act]');
    if (!el) return;
    const act = el.dataset.act;
    if (act === 'prev-month') { period = shiftMonth(period, -1); route(); }
    else if (act === 'next-month') { period = shiftMonth(period, 1); route(); }
    else if (act === 'toggle-lang') {
      const next = currentLang() === 'hi' ? 'en' : 'hi';
      try { localStorage.setItem('ks:lang', next); } catch (err) { /* private mode */ }
      location.reload();
    }
    else if (act === 'edit-tx') { openEditModal(el.dataset.kind, el.dataset.id); }
    else if (act === 'close-edit') { closeEditModal(); }
    else if (act === 'toggle-repay') {
      const id = el.dataset.id;
      if (expandedLoans.has(id)) expandedLoans.delete(id); else expandedLoans.add(id);
      route({ keepScroll: true });
    }
    else if (act === 'del-tx') {
      if (!confirm('Delete this entry?')) return;
      const id = el.dataset.id;
      D.sales = D.sales.filter(x => x.id !== id);
      D.expenses = D.expenses.filter(x => x.id !== id);
      D.investments = D.investments.filter(x => x.id !== id);
      save(); toast('Entry deleted'); route();
    }
    else if (act === 'del-loan') {
      if (!confirm('Delete this credit record?')) return;
      D.loans = D.loans.filter(x => x.id !== el.dataset.id);
      save(); toast('Credit record deleted'); route();
    }
    else if (act === 'stock-inc') {
      const it = STOCK.find(x => x.id === el.dataset.id);
      if (!it) return;
      it.qty = (Number(it.qty) || 0) + 1;
      persistStock(); route({ keepScroll: true });
    }
    else if (act === 'stock-dec') {
      const it = STOCK.find(x => x.id === el.dataset.id);
      if (!it) return;
      it.qty = Math.max(0, (Number(it.qty) || 0) - 1);
      persistStock(); route({ keepScroll: true });
    }
    else if (act === 'del-stock') {
      if (!confirm('Delete this stock item?')) return;
      STOCK = STOCK.filter(x => x.id !== el.dataset.id);
      persistStock(); toast('Stock item deleted'); route({ keepScroll: true });
    }
    else if (act === 'stock-low-toggle') {
      stockLowOnly = !stockLowOnly;
      route({ keepScroll: true });
    }
    else if (act === 'req-need') {
      REQ.need = el.dataset.val || 'both';
      persistReq(); route({ keepScroll: true });
    }
    else if (act === 'req-mode') {
      REQ.mode = el.dataset.val === 'service' ? 'service' : 'sell';
      persistReq(); route({ keepScroll: true });
    }
    else if (act === 'req-theme') {
      REQ.theme = el.dataset.val || 'emerald';
      persistReq(); route({ keepScroll: true });
    }
    else if (act === 'req-style') {
      REQ.uiStyle = el.dataset.val || 'modern';
      persistReq(); route({ keepScroll: true });
    }
    else if (act === 'req-fmt') {
      REQ.posterFormat = el.dataset.val || 'square';
      persistReq(); route({ keepScroll: true });
    }
    else if (act === 'req-reset') {
      if (!KSB || !confirm('Clear this request form?')) return;
      REQ = KSB.defaultRequest(user);
      reqSubmittedMsg = '';
      persistReq(); route({ keepScroll: true });
    }
    else if (act === 'admin-filter') {
      if (!isAdmin) return;
      adminFilter = el.dataset.val || 'all';
      route({ keepScroll: true });
    }
    else if (act === 'admin-view-mode') {
      if (!isAdmin) return;
      adminViewMode = el.dataset.val === 'cards' ? 'cards' : 'table';
      route({ keepScroll: true });
    }
    else if (act === 'admin-add-poster') {
      if (!isAdmin) return;
      openAdminPosterModal(el.dataset.id);
    }
    else if (act === 'admin-add-url') {
      if (!isAdmin) return;
      openAdminUrlModal(el.dataset.id);
    }
    else if (act === 'admin-mark-done') {
      if (!isAdmin) return;
      const id = el.dataset.id;
      const rec = MY_REQUESTS.find(r => r.id === id);
      if (!rec) return;
      try {
        if (cloud && typeof Remote.updateCustomRequest === 'function') {
          await Remote.updateCustomRequest(id, { status: 'completed', adminNote: rec.adminNote || '', deliveryUrl: rec.deliveryUrl || '', posterUrl: rec.posterUrl || '' });
        }
        rec.status = 'completed';
        persistMyRequests();
        await notifySiteReady(rec, rec.deliveryUrl || '', rec.adminNote || '', rec.posterUrl || '');
        toast('Marked Done & notification sent to shopkeeper ✓');
        route({ keepScroll: true });
      } catch (err) {
        toast('Could not mark done: ' + (err.message || 'check connection'));
      }
    }
    else if (act === 'admin-manage-req') {
      if (!isAdmin) return;
      openAdminManageModal(el.dataset.id);
    }
    else if (act === 'admin-refresh') {
      if (!isAdmin) return;
      await Promise.all([refreshCustomRequests(), refreshAdminShops(), refreshNotifications(), refreshShopLocations()]);
      toast('Data refreshed ✓');
      route({ keepScroll: true });
    }
    else if (act === 'admin-map-area') {
      if (!isAdmin) return;
      mapAreaFilter = el.dataset.val || '';
      route({ keepScroll: true });
    }
    else if (act === 'admin-map-focus') {
      if (!isAdmin) return;
      const m = adminMapMarkers[el.dataset.id];
      const mapEl = $('#admin-shops-map');
      if (mapEl && typeof mapEl.scrollIntoView === 'function') mapEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      if (m && adminMapInstance) {
        adminMapInstance.setView(m.getLatLng(), 15, { animate: true });
        m.openPopup();
      }
    }
    else if (act === 'admin-locate-missing') {
      if (!isAdmin || mapGeocoding) return;
      const missing = getAllMapShops().filter(s => s.userId && (s.address || s.city || s.area || s.pincode) && (s.lat == null || s.lng == null));
      if (!missing.length) return toast('All shops with addresses are already pinned.');
      mapGeocoding = true;
      route({ keepScroll: true });
      let found = 0;
      for (const s of missing) {
        const q = [s.address, s.area, s.city, s.pincode, 'India'].filter(Boolean).join(', ');
        try {
          const geo = await Remote.geocodeAddress(q);
          if (!geo && (s.area || s.city || s.pincode)) {
            const fallbackQ = [s.area, s.city, s.pincode, 'India'].filter(Boolean).join(', ');
            const g2 = await Remote.geocodeAddress(fallbackQ);
            if (g2) {
              await Remote.upsertShopLocation(Object.assign({}, s, g2));
              found++;
            }
          } else if (geo) {
            await Remote.upsertShopLocation(Object.assign({}, s, geo));
            found++;
          }
        } catch (err) { /* skip failed row */ }
      }
      await refreshShopLocations();
      mapGeocoding = false;
      toast(found ? `Pinned ${found} shop${found === 1 ? '' : 's'} on the map ✓` : 'Could not find coordinates for those addresses.');
      route({ keepScroll: true });
    }
    else if (act === 'admin-msg-shop') {
      if (!isAdmin) return;
      msgTargetId = el.dataset.id || '';
      if ((location.hash || '').slice(1) === 'admin-messages') route();
      else location.hash = 'admin-messages';
    }
    else if (act === 'admin-del-notif') {
      if (!isAdmin) return;
      const id = el.dataset.id;
      if (!confirm('Delete this notification?')) return;
      try {
        if (cloud && typeof Remote.deleteNotification === 'function') {
          await Remote.deleteNotification(id);
        }
        NOTIFICATIONS = NOTIFICATIONS.filter(n => n.id !== id);
        toast('Notification deleted');
        route({ keepScroll: true });
      } catch (err) {
        toast('Could not delete: ' + (err.message || 'check connection'));
      }
    }
    else if (act === 'open-notifications') {
      if (isAdmin) return;
      if ((location.hash || '').slice(1) === 'notifications') {
        await refreshNotifications();
        route();
      } else {
        location.hash = 'notifications';
      }
    }
    else if (act === 'notif-mark-all') {
      if (isAdmin) return;
      NOTIFICATIONS.forEach(n => readNotifIds.add(n.id));
      saveReadNotifIds();
      updateNotifBadge();
      toast('All marked as read ✓');
      route({ keepScroll: true });
    }
    else if (act === 'notif-refresh') {
      await refreshNotifications();
      toast('Notifications updated ✓');
      route({ keepScroll: true });
    }
    else if (act === 'csv-admin-requests') {
      if (!isAdmin) return;
      const csv = csvExport(MY_REQUESTS, [
        { label: 'Shop', key: 'shopName' }, { label: 'Owner', key: 'ownerName' },
        { label: 'Phone', key: 'phone' }, { label: 'Email', key: 'userEmail' },
        { label: 'Need', get: r => KSB ? KSB.needLabel(r.need) : r.need },
        { label: 'Business', get: r => r.mode === 'service' ? 'Service Shop' : 'Selling Store' },
        { label: 'Theme', get: r => admThemeName(r.theme) },
        { label: 'UI Style', get: r => admStyleName(r.uiStyle) },
        { label: 'Poster Format', get: r => r.need !== 'website' ? admFmtName(r.posterFormat) : '' },
        { label: 'Address', key: 'address' }, { label: 'Hours', key: 'hours' },
        { label: 'UPI ID', key: 'upiId' }, { label: 'Tagline', key: 'tagline' },
        { label: 'Offer', key: 'offer' }, { label: 'Items / Services', key: 'itemsText' },
        { label: 'Notes', key: 'notes' }, { label: 'Status', key: 'status' },
        { label: 'Delivery URL', key: 'deliveryUrl' }, { label: 'Admin Note', key: 'adminNote' },
        { label: 'Submitted', key: 'createdAt' }
      ]);
      downloadFile(csv, 'kaamsetu-requests-' + today() + '.csv', 'text/csv;charset=utf-8');
      toast('Requests CSV exported ✓');
    }
    else if (act === 'csv-admin-shops') {
      if (!isAdmin) return;
      const rows = getMergedAdminShops();
      const csv = csvExport(rows, [
        { label: 'Shop Name', key: 'shopName' }, { label: 'Owner Name', key: 'ownerName' },
        { label: 'Email', key: 'email' }, { label: 'Phone', key: 'phone' },
        { label: 'GST', key: 'gst' }, { label: 'Login Provider', key: 'provider' },
        { label: 'Business Type', get: r => r.businessMode === 'service' ? 'Service Shop' : (r.businessMode === 'sell' ? 'Selling Store' : '') },
        { label: 'Address', key: 'address' }, { label: 'Joined', key: 'joinedAt' },
        { label: 'Last Sign In', key: 'lastSignInAt' },
        { label: 'Sales Count', key: 'salesCount' }, { label: 'Sales Revenue', key: 'salesRevenue' },
        { label: 'Sales Cost', key: 'salesCost' },
        { label: 'Expenses Count', key: 'expensesCount' }, { label: 'Expenses Total', key: 'expensesTotal' },
        { label: 'Net Profit', get: r => (r.salesRevenue - r.salesCost) - r.expensesTotal },
        { label: 'Investments Count', key: 'investmentsCount' }, { label: 'Investments Total', key: 'investmentsTotal' },
        { label: 'Bills Count', key: 'billsCount' }, { label: 'Bills Total', key: 'billsTotal' },
        { label: 'Stock Items', key: 'stockCount' }, { label: 'Credit Records', key: 'loansCount' },
        { label: 'Requests Total', key: 'requestsTotal' }, { label: 'Requests Pending', key: 'requestsPending' },
        { label: 'Requests Done', key: 'requestsDone' }
      ]);
      downloadFile(csv, 'kaamsetu-shopkeepers-' + today() + '.csv', 'text/csv;charset=utf-8');
      toast('Shopkeepers CSV exported ✓');
    }
    else if (act === 'admin-del-req') {
      if (!isAdmin) return;
      const id = el.dataset.id;
      if (!confirm('Delete this request permanently?')) return;
      try {
        if (cloud && typeof Remote.deleteCustomRequest === 'function') {
          await Remote.deleteCustomRequest(id);
        }
        MY_REQUESTS = MY_REQUESTS.filter(r => r.id !== id);
        persistMyRequests();
        toast('Request deleted');
        route({ keepScroll: true });
      } catch (err) {
        toast('Could not delete: ' + (err.message || 'check connection'));
      }
    }
    else if (act === 'open-scanner') {
      const nextTarget = el.dataset.target || 'profit';
      if (SCAN_TARGETS.some(t => t.key === nextTarget)) scanTarget = nextTarget;
      scanSuccess = '';
      if ((location.hash || '').slice(1) === 'scanner') route();
      else location.hash = 'scanner';
    }
    else if (act === 'scan-target') {
      const nextTarget = el.dataset.val || 'profit';
      if (SCAN_TARGETS.some(t => t.key === nextTarget)) {
        scanTarget = nextTarget;
        scanSuccess = '';
        route({ keepScroll: true });
      }
    }
    else if (act === 'scan-clear') {
      scanPreview = ''; scanBase64 = ''; scanError = ''; scanMissingKey = false; scanSuccess = ''; scanLoading = false;
      route({ keepScroll: true });
    }
    else if (act === 'scan-sample') {
      scanError = ''; scanMissingKey = false; scanSuccess = '';
      scanItems = [
        { item_name: 'Basmati Rice 5kg', quantity: 4, price: 380 },
        { item_name: 'Cooking Oil 1L', quantity: 10, price: 132 },
        { item_name: 'Sugar 1kg', quantity: 12, price: 44 },
        { item_name: 'Tea Powder 500g', quantity: 6, price: 190 }
      ];
      toast('Sample items loaded — edit or save');
      route({ keepScroll: true });
    }
    else if (act === 'scan-add-row') {
      scanSuccess = '';
      scanItems.push({ item_name: '', quantity: 1, price: 0 });
      route({ keepScroll: true });
      const rows = $$('input[data-scan-field="item_name"]');
      if (rows.length) rows[rows.length - 1].focus();
    }
    else if (act === 'scan-del-row') {
      const idx = Number(el.dataset.idx);
      if (!Number.isNaN(idx) && idx >= 0 && idx < scanItems.length) {
        scanItems.splice(idx, 1);
        route({ keepScroll: true });
      }
    }
    else if (act === 'scan-run') {
      if (!scanBase64 || scanLoading) return;
      scanLoading = true; scanError = ''; scanMissingKey = false; scanSuccess = '';
      route({ keepScroll: true });
      try {
        const res = await fetch('/api/scan-bill', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ imageBase64: scanBase64, mimeType: scanMime })
        });
        let data = {};
        try { data = await res.json(); } catch (err) { data = {}; }
        if (!res.ok) {
          scanMissingKey = data.code === 'MISSING_GEMINI_KEY';
          throw new Error(data.error || `Server error (${res.status})`);
        }
        const items = Array.isArray(data.items) ? data.items : [];
        if (!items.length) {
          scanError = 'No items were detected in this image. Try a clearer photo or add rows manually.';
        } else {
          scanItems = items.map(it => ({
            item_name: String(it.item_name || '').trim(),
            quantity: Math.max(0, Number(it.quantity) || 0),
            price: Math.max(0, Number(it.price) || 0)
          }));
          toast(`Extracted ${scanItems.length} item${scanItems.length === 1 ? '' : 's'} — please review before saving`);
        }
      } catch (err) {
        scanError = err.message || 'Could not reach /api/scan-bill.';
      } finally {
        scanLoading = false;
        route({ keepScroll: true });
      }
    }
    else if (act === 'scan-save-db') {
      if (scanSaving) return;
      const valid = scanItems
        .map(it => ({
          item_name: String(it.item_name || '').trim(),
          quantity: Math.max(0, Number(it.quantity) || 0),
          price: Math.max(0, Number(it.price) || 0)
        }))
        .filter(it => it.item_name);
      if (!valid.length) return toast('Enter at least one item name before saving.');
      scanSaving = true; scanError = ''; scanSuccess = '';
      route({ keepScroll: true });
      const dateStr = today();
      if (scanTarget === 'profit') {
        let count = 0;
        valid.forEach(row => {
          const amt = Math.round((row.quantity || 1) * row.price) || Math.round(row.price);
          if (!(amt > 0)) return;
          D.sales.push({ id: uid(), date: dateStr, title: row.item_name, category: 'Scanned', amount: amt, cost: 0 });
          count++;
        });
        save();
        scanSaving = false;
        if (!count) { scanError = 'Enter a price greater than 0 to save to Profit.'; route({ keepScroll: true }); return; }
        scanItems = [];
        scanSuccess = `${count} sale entr${count === 1 ? 'y' : 'ies'} saved to Profit.`;
        toast('Saved to Profit ✓');
        route({ keepScroll: true });
        return;
      }
      if (scanTarget === 'loss') {
        let count = 0;
        valid.forEach(row => {
          const amt = Math.round((row.quantity || 1) * row.price) || Math.round(row.price);
          if (!(amt > 0)) return;
          D.expenses.push({ id: uid(), date: dateStr, title: row.item_name, category: 'Other', amount: amt });
          count++;
        });
        save();
        scanSaving = false;
        if (!count) { scanError = 'Enter a price greater than 0 to save to Loss.'; route({ keepScroll: true }); return; }
        scanItems = [];
        scanSuccess = `${count} expense entr${count === 1 ? 'y' : 'ies'} saved to Loss.`;
        toast('Saved to Loss ✓');
        route({ keepScroll: true });
        return;
      }
      if (scanTarget === 'investment') {
        let count = 0;
        valid.forEach(row => {
          const amt = Math.round((row.quantity || 1) * row.price) || Math.round(row.price);
          if (!(amt > 0)) return;
          D.investments.push({ id: uid(), date: dateStr, title: row.item_name, category: 'Stock / inventory', amount: amt });
          count++;
        });
        save();
        scanSaving = false;
        if (!count) { scanError = 'Enter a price greater than 0 to save to Investment.'; route({ keepScroll: true }); return; }
        scanItems = [];
        scanSuccess = `${count} asset entr${count === 1 ? 'y' : 'ies'} saved to Investment.`;
        toast('Saved to Investment ✓');
        route({ keepScroll: true });
        return;
      }
      if (scanTarget === 'lend') {
        let count = 0;
        valid.forEach(row => {
          const amt = Math.round((row.quantity || 1) * row.price) || Math.round(row.price);
          if (!(amt > 0)) return;
          D.loans.push({ id: uid(), kind: 'lend', party: row.item_name, amount: amt, date: dateStr, due: '', note: 'From scanned bill', repayments: [] });
          count++;
        });
        save();
        scanSaving = false;
        if (!count) { scanError = 'Enter a price greater than 0 to save to Lend.'; route({ keepScroll: true }); return; }
        scanItems = [];
        scanSuccess = `${count} credit record${count === 1 ? '' : 's'} saved to Lend.`;
        toast('Saved to Lend ✓');
        route({ keepScroll: true });
        return;
      }
      if (scanTarget === 'bill') {
        const items = valid.map(r => ({ name: r.item_name, qty: r.quantity || 1, rate: r.price || 0 }));
        const totals = billTotalsWithGst(items, 0, 0);
        if (!(totals.total > 0)) {
          scanSaving = false;
          scanError = 'Bill total must be greater than ₹0.';
          route({ keepScroll: true });
          return;
        }
        const bill = {
          id: uid(), number: nextBillNumber(BILLS), date: dateStr,
          customer: { name: 'Walk-in', phone: '', address: '' },
          items, discount: 0, gstPct: 0, cost: 0, note: 'Created from Smart Bill Scanner',
          total: totals.total, createdAt: new Date().toISOString()
        };
        const saleId = uid();
        D.sales.push({ id: saleId, date: dateStr, title: `Bill ${bill.number} · Scanned`, category: 'Sales', amount: bill.total, cost: 0 });
        bill.salesId = saleId;
        BILLS.push(bill);
        save(); persistBills();
        viewingBill = bill.id;
        scanSaving = false;
        scanItems = [];
        scanSuccess = `Bill ${bill.number} (${money(bill.total)}) created & saved.`;
        toast('Bill created ✓');
        route({ keepScroll: true });
        return;
      }
      const changed = [];
      let addedCount = 0, updatedCount = 0;
      valid.forEach(row => {
        const existing = findStockByName(row.item_name);
        if (existing) {
          existing.qty = (Number(existing.qty) || 0) + row.quantity;
          if (row.price > 0) {
            existing.buyPrice = row.price;
            if (!(Number(existing.sellPrice) > 0)) existing.sellPrice = row.price;
          }
          changed.push(existing);
          updatedCount++;
        } else {
          const item = {
            id: uid(), name: row.item_name, category: 'Scanned',
            unit: 'pcs', qty: row.quantity, minQty: 5,
            buyPrice: row.price, sellPrice: row.price
          };
          STOCK.push(item);
          changed.push(item);
          addedCount++;
        }
      });
      persistStock();
      let cloudMsg = '';
      if (cloud && stockCloud && typeof Remote.upsertStock === 'function') {
        try {
          await Remote.upsertStock(changed);
          cloudMsg = ' Saved to Supabase & this device.';
        } catch (err) {
          if (Remote.isMissingTable(err)) {
            stockCloud = false;
            cloudMsg = ' Saved to Stock locally (run supabase/schema.sql to enable Supabase sync).';
          } else {
            cloudMsg = ' Saved locally — cloud sync failed: ' + (err.message || 'check connection');
          }
        }
      } else {
        cloudMsg = ' Saved to your Stock list.';
      }
      scanSaving = false;
      scanItems = [];
      scanSuccess = `${addedCount} new added, ${updatedCount} updated.${cloudMsg}`;
      toast('Stock updated ✓');
      route({ keepScroll: true });
    }
    else if (act === 'party-filter') {
      partyFilter = el.dataset.val || 'all';
      route({ keepScroll: true });
    }
    else if (act === 'report-mode') {
      reportMode = el.dataset.val === 'all' ? 'all' : 'month';
      route({ keepScroll: true });
    }
    else if (act === 'print-report') {
      window.print();
    }
    else if (act === 'sample') {
      if (!confirm('Add sample data to your books?')) return;
      const s = Store.sample();
      D = { sales: [...D.sales, ...s.sales], expenses: [...D.expenses, ...s.expenses], investments: [...D.investments, ...s.investments], loans: [...D.loans, ...s.loans] };
      save(); toast('Sample data loaded'); route();
    }
    else if (act === 'export') {
      downloadFile(JSON.stringify({ ...D, bills: BILLS, stock: STOCK }, null, 2), 'kaamsetu-backup-' + today() + '.json', 'application/json');
      toast('Backup downloaded ✓');
    }
    else if (act === 'csv-sales') {
      const csv = csvExport(D.sales, [
        { label: 'Date', key: 'date' }, { label: 'Item', key: 'title' }, { label: 'Category', key: 'category' },
        { label: 'Sale Amount', key: 'amount' }, { label: 'Cost Price', key: 'cost' },
        { label: 'Profit', get: r => (Number(r.amount) || 0) - (Number(r.cost) || 0) }
      ]);
      downloadFile(csv, 'kaamsetu-sales-' + today() + '.csv', 'text/csv;charset=utf-8');
      toast('Sales CSV exported ✓');
    }
    else if (act === 'csv-expenses') {
      const csv = csvExport(D.expenses, [
        { label: 'Date', key: 'date' }, { label: 'Expense', key: 'title' },
        { label: 'Category', key: 'category' }, { label: 'Amount', key: 'amount' }
      ]);
      downloadFile(csv, 'kaamsetu-expenses-' + today() + '.csv', 'text/csv;charset=utf-8');
      toast('Expenses CSV exported ✓');
    }
    else if (act === 'csv-investments') {
      const csv = csvExport(D.investments, [
        { label: 'Date', key: 'date' }, { label: 'Asset', key: 'title' },
        { label: 'Type', key: 'category' }, { label: 'Amount', key: 'amount' }
      ]);
      downloadFile(csv, 'kaamsetu-investments-' + today() + '.csv', 'text/csv;charset=utf-8');
      toast('Investments CSV exported ✓');
    }
    else if (act === 'csv-loans') {
      const csv = csvExport(D.loans, [
        { label: 'Type', get: r => r.kind === 'lend' ? 'Customer owes me' : 'I owe supplier' },
        { label: 'Party', key: 'party' }, { label: 'Date', key: 'date' }, { label: 'Due', key: 'due' },
        { label: 'Amount', key: 'amount' }, { label: 'Outstanding', get: r => Math.max(0, loanOut(r)) },
        { label: 'Note', key: 'note' }
      ]);
      downloadFile(csv, 'kaamsetu-credit-' + today() + '.csv', 'text/csv;charset=utf-8');
      toast('Credit CSV exported ✓');
    }
    else if (act === 'csv-stock') {
      const csv = csvExport(STOCK, [
        { label: 'Item', key: 'name' }, { label: 'Category', key: 'category' },
        { label: 'Qty', key: 'qty' }, { label: 'Unit', key: 'unit' },
        { label: 'Buy Price', key: 'buyPrice' }, { label: 'Sell Price', key: 'sellPrice' },
        { label: 'Low Stock Alert', key: 'minQty' }
      ]);
      downloadFile(csv, 'kaamsetu-stock-' + today() + '.csv', 'text/csv;charset=utf-8');
      toast('Stock CSV exported ✓');
    }
    else if (act === 'csv-parties') {
      const parties = buildParties(D.loans, BILLS, T);
      const csv = csvExport(parties, [
        { label: 'Party', key: 'name' }, { label: 'Role', key: 'role' },
        { label: 'Phone', key: 'phone' }, { label: 'Total Billed', key: 'billed' },
        { label: 'Receivable', key: 'receivable' }, { label: 'Payable', key: 'payable' }
      ]);
      downloadFile(csv, 'kaamsetu-parties-' + today() + '.csv', 'text/csv;charset=utf-8');
      toast('Parties CSV exported ✓');
    }
    else if (act === 'reset') {
      if (!confirm('Erase ALL records? This cannot be undone.')) return;
      D = Store.empty(); BILLS = []; STOCK = []; persistBills(); persistStock(); save(); toast('All records erased'); route();
    }
    else if (act === 'go-profile') {
      const reveal = () => setTimeout(() => {
        const el = document.getElementById('profile-card');
        if (!el) return;
        if (typeof el.scrollIntoView === 'function') el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        el.classList.add('flash');
        setTimeout(() => el.classList.remove('flash'), 1700);
        const first = el.querySelector('input[name="shop"]');
        if (first && typeof first.focus === 'function') { try { first.focus({ preventScroll: true }); } catch (e) { first.focus(); } }
      }, 90);
      if ((location.hash || '').replace('#', '') === 'settings') {
        route();
        reveal();
      } else {
        window.addEventListener('hashchange', reveal, { once: true });
        location.hash = 'settings';
      }
    }
    else if (act === 'bill-add-item') {
      const tb = $('#bill-items');
      if (!tb) return;
      tb.insertAdjacentHTML('beforeend', billItemRow());
      const row = tb.lastElementChild;
      if (window.KAAMSETU_VOICE && window.KAAMSETU_VOICE.enhance) window.KAAMSETU_VOICE.enhance(row);
      const name = row.querySelector('[name="item-name"]');
      if (name) name.focus();
      recomputeBill();
    }
    else if (act === 'bill-del-item') {
      const tr = el.closest('tr');
      const tb = $('#bill-items');
      if (tr && tb && tb.children.length > 1) { tr.remove(); recomputeBill(); }
    }
    else if (act === 'view-bill') { viewingBill = el.dataset.id; route(); }
    else if (act === 'bill-back') { viewingBill = null; window.scrollTo({ top: 0 }); route(); }
    else if (act === 'bill-print') { window.print(); }
    else if (act === 'bill-delete') {
      const b = BILLS.find(x => x.id === el.dataset.id);
      if (!b) return;
      if (!confirm('Delete bill ' + b.number + ' and its sale entry?')) return;
      BILLS = BILLS.filter(x => x.id !== b.id);
      if (b.salesId) { D.sales = D.sales.filter(x => x.id !== b.salesId); save(); }
      persistBills(); viewingBill = null; toast('Bill deleted'); route();
    }
    else if (act === 'toggle-sidebar') {
      const sb = drawer();
      if (sb) setDrawer(!sb.classList.contains('open'));
    }
    else if (act === 'close-sidebar') { setDrawer(false); }
    else if (act === 'set-due-days') {
      const form = el.closest('form');
      const days = Math.max(0, Number(el.dataset.days) || 0);
      if (form) {
        const baseInput = form.querySelector('input[name="date"]');
        const baseStr = (baseInput && baseInput.value) ? baseInput.value : today();
        const dt = new Date(baseStr + 'T00:00:00');
        dt.setDate(dt.getDate() + days);
        const y = dt.getFullYear();
        const m = String(dt.getMonth() + 1).padStart(2, '0');
        const d = String(dt.getDate()).padStart(2, '0');
        const dueInput = form.querySelector('input[name="due"]');
        const daysInput = form.querySelector('input[data-role="due-days"]');
        if (dueInput) dueInput.value = `${y}-${m}-${d}`;
        if (daysInput) daysInput.value = String(days);
      }
    }
    else if (act === 'ai-chip') {
      const q = el.dataset.q || '';
      if (q) askAiQuestion(q);
    }
    else if (act === 'ai-clear') {
      aiChat = [];
      route({ keepScroll: true });
    }
    else if (act === 'ai-show-qr') {
      openQrModal();
    }
    else if (act === 'ai-copy-wa') {
      const l = getOverdueLenders().find(x => x.id === el.dataset.id);
      if (!l) return toast('Overdue entry not found.');
      const msg = buildOverdueWaText(l);
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(msg)
          .then(() => toast('WhatsApp reminder copied ✓'))
          .catch(() => toast('Could not copy message.'));
      } else {
        toast('Could not copy message.');
      }
    }
    else if (act === 'logout') {
      await Auth.signOut();
      location.replace('index.html');
    }
  });

  document.addEventListener('input', e => {
    const inp = e.target;
    if (!inp || inp.dataset.role !== 'due-days') return;
    const form = inp.closest('form');
    if (!form) return;
    const val = String(inp.value || '').trim();
    if (val === '') return;
    const days = Math.max(0, Number(val) || 0);
    const baseInput = form.querySelector('input[name="date"]');
    const baseStr = (baseInput && baseInput.value) ? baseInput.value : today();
    const dt = new Date(baseStr + 'T00:00:00');
    dt.setDate(dt.getDate() + days);
    const y = dt.getFullYear();
    const m = String(dt.getMonth() + 1).padStart(2, '0');
    const d = String(dt.getDate()).padStart(2, '0');
    const dueInput = form.querySelector('input[name="due"]');
    if (dueInput) dueInput.value = `${y}-${m}-${d}`;
  });

  document.addEventListener('submit', async e => {
    const form = e.target.closest('form[data-form]');
    if (!form) return;
    e.preventDefault();
    const f = Object.fromEntries(new FormData(form));
    const kind = form.dataset.form;

    if (kind === 'edit-save' && editing) {
      if (editing.kind === 'sale') {
        const rec = D.sales.find(x => x.id === editing.id);
        const amount = Number(f.amount), cost = Number(f.cost || 0);
        if (!rec || !f.title.trim() || !(amount > 0)) return toast('Enter an item and a valid sale amount.');
        rec.title = f.title.trim(); rec.amount = amount; rec.cost = cost; rec.date = f.date || rec.date; rec.category = (f.category || '').trim() || 'Sales';
      } else if (editing.kind === 'expense') {
        const rec = D.expenses.find(x => x.id === editing.id);
        const amount = Number(f.amount);
        if (!rec || !f.title.trim() || !(amount > 0)) return toast('Enter an expense and a valid amount.');
        rec.title = f.title.trim(); rec.amount = amount; rec.date = f.date || rec.date; rec.category = f.category || 'Other';
      } else if (editing.kind === 'inv') {
        const rec = D.investments.find(x => x.id === editing.id);
        const amount = Number(f.amount);
        if (!rec || !f.title.trim() || !(amount > 0)) return toast('Enter a description and a valid amount.');
        rec.title = f.title.trim(); rec.amount = amount; rec.date = f.date || rec.date; rec.category = f.category || 'Equipment';
      } else if (editing.kind === 'loan') {
        const rec = D.loans.find(x => x.id === editing.id);
        const amount = Number(f.amount);
        if (!rec || !f.party.trim() || !(amount > 0)) return toast('Enter a customer or supplier name and a valid amount.');
        rec.party = f.party.trim(); rec.phone = (f.phone || '').trim(); rec.amount = amount; rec.date = f.date || rec.date; rec.due = f.due || ''; rec.note = (f.note || '').trim();
      } else if (editing.kind === 'stock') {
        const rec = STOCK.find(x => x.id === editing.id);
        if (!rec || !f.name.trim()) return toast('Enter a valid item name.');
        rec.name = f.name.trim(); rec.category = (f.category || '').trim() || 'General'; rec.unit = f.unit || 'pcs';
        rec.qty = Math.max(0, Number(f.qty) || 0); rec.minQty = Math.max(0, Number(f.minQty) || 0);
        rec.buyPrice = Math.max(0, Number(f.buyPrice) || 0); rec.sellPrice = Math.max(0, Number(f.sellPrice) || 0);
        persistStock(); closeEditModal(); toast('Changes saved ✓'); route({ keepScroll: true }); return;
      }
      save(); closeEditModal(); toast('Changes saved ✓'); route({ keepScroll: true });
    }
    else if (kind === 'stock') {
      const name = String(f.name || '').trim();
      if (!name) return toast('Enter an item name.');
      STOCK.push({
        id: uid(), name, category: String(f.category || '').trim() || 'General',
        unit: f.unit || 'pcs', qty: Math.max(0, Number(f.qty) || 0),
        minQty: Math.max(0, Number(f.minQty) || 0),
        buyPrice: Math.max(0, Number(f.buyPrice) || 0),
        sellPrice: Math.max(0, Number(f.sellPrice) || 0)
      });
      persistStock(); toast('Stock item saved ✓'); route();
    }
    else if (kind === 'sale') {
      const amount = Number(f.amount), cost = Number(f.cost || 0);
      if (!f.title.trim() || !(amount > 0)) return toast('Enter an item and a valid sale amount.');
      if (cost > amount && !confirm('Cost price is higher than the sale amount, so this sale is at a loss. Save anyway?')) return;
      D.sales.push({ id: uid(), date: f.date || today(), title: f.title.trim(), category: (f.category || '').trim() || 'Sales', amount, cost });
      save(); toast('Sale saved ✓'); route();
    }
    else if (kind === 'expense') {
      const amount = Number(f.amount);
      if (!f.title.trim() || !(amount > 0)) return toast('Enter an expense and a valid amount.');
      D.expenses.push({ id: uid(), date: f.date || today(), title: f.title.trim(), category: f.category || 'Other', amount });
      save(); toast('Expense saved ✓'); route();
    }
    else if (kind === 'inv') {
      const amount = Number(f.amount);
      if (!f.title.trim() || !(amount > 0)) return toast('Enter a description and a valid amount.');
      D.investments.push({ id: uid(), date: f.date || today(), title: f.title.trim(), category: f.category, amount });
      save(); toast('Investment saved ✓'); route();
    }
    else if (kind === 'loan') {
      const amount = Number(f.amount);
      if (!f.party.trim() || !(amount > 0)) return toast('Enter a customer or supplier name and a valid amount.');
      D.loans.push({ id: uid(), kind: f.kind, party: f.party.trim(), phone: (f.phone || '').trim(), amount, date: f.date || today(), due: f.due || '', note: (f.note || '').trim(), repayments: [] });
      save(); toast('Credit record saved ✓'); route();
    }
    else if (kind === 'repay') {
      const L = D.loans.find(l => l.id === form.dataset.id);
      const amt = Number(f.amount);
      if (!L || !(amt > 0)) return toast('Enter a valid amount.');
      if (amt > loanOut(L)) return toast(`Amount is more than the outstanding ${money(loanOut(L))}.`);
      L.repayments.push({ date: today(), amount: amt });
      save(); toast(loanOut(L) === 0 ? 'Fully settled 🎉' : 'Repayment recorded ✓'); route({ keepScroll: true });
    }
    else if (kind === 'bill') {
      const rows = $$('#bill-items .bill-item-row');
      const items = rows.map(tr => ({
        name: tr.querySelector('[name="item-name"]').value.trim(),
        qty: Number(tr.querySelector('[name="item-qty"]').value) || 0,
        rate: Number(tr.querySelector('[name="item-rate"]').value) || 0
      })).filter(it => it.name && it.qty > 0);
      if (!items.length) return toast('Add at least one goods item with a quantity.');
      const gstPct = Number(f.gstPct) || 0;
      const totals = billTotalsWithGst(items, f.discount, gstPct);
      if (!(totals.total > 0)) return toast('Bill total must be more than ₹0.');
      const cname = (f.cname || '').trim();
      const bill = {
        id: uid(), number: nextBillNumber(BILLS), date: f.date || today(),
        customer: { name: cname, phone: (f.cphone || '').trim(), address: (f.caddr || '').trim() },
        items, discount: totals.discount, gstPct, cost: Number(f.cost) || 0, note: (f.note || '').trim(),
        total: totals.total, createdAt: new Date().toISOString()
      };
      // Register the bill as a sale so Profit / Overview stay truthful
      const saleId = uid();
      D.sales.push({ id: saleId, date: bill.date, title: `Bill ${bill.number}${cname ? ' · ' + cname : ' · Walk-in'}`, category: 'Sales', amount: bill.total, cost: bill.cost });
      bill.salesId = saleId;
      BILLS.push(bill);
      save(); persistBills(); viewingBill = bill.id;
      toast('Bill saved ✓'); route();
    }
    else if (kind === 'req-submit') {
      if (!KSB) return;
      const shopName = String(REQ.shopName || '').trim();
      const phone = String(REQ.phone || '').trim();
      if (!shopName) return toast('Please enter your shop name.');
      if (!phone) return toast('Please enter your phone number.');
      const entry = Object.assign({}, REQ, {
        id: uid(),
        userEmail: user.email || '',
        status: 'pending',
        adminNote: '',
        deliveryUrl: '',
        createdAt: new Date().toISOString()
      });
      reqSaving = true;
      route({ keepScroll: true });
      let savedCloud = false;
      if (cloud && typeof Remote.submitCustomRequest === 'function') {
        try {
          await Remote.submitCustomRequest(entry);
          savedCloud = true;
        } catch (err) {
          toast('Could not reach cloud — saved locally on this device.');
        }
      }
      MY_REQUESTS.unshift(entry);
      persistMyRequests();
      reqSubmittedMsg = savedCloud
        ? 'Your request has been sent to the Admin Panel! You can track its status below.'
        : 'Your request is saved on this device.';
      REQ = KSB.defaultRequest(user);
      persistReq();
      reqSaving = false;
      toast('Request submitted ✓');
      route({ keepScroll: true });
    }
    else if (kind === 'admin-save-poster') {
      if (!isAdmin) return;
      const id = form.dataset.id;
      const rec = MY_REQUESTS.find(r => r.id === id);
      if (!rec) return;
      const fileInp = form.querySelector('input[name="posterFile"]');
      const file = fileInp && fileInp.files && fileInp.files[0];
      let posterUrl = String(f.posterUrl || '').trim();
      const adminNote = String(f.adminNote || '').trim();
      const sendAndDone = !!(e.submitter && e.submitter.value === 'send');
      const nextStatus = sendAndDone ? 'completed' : (rec.status || 'pending');
      if (!file && !posterUrl) return toast('Please choose a poster image or paste a poster URL.');
      const btns = $$('button[type="submit"]', form);
      btns.forEach(b => { b.disabled = true; });
      try {
        if (file) {
          if (file.size > 10 * 1024 * 1024) throw new Error('Poster image must be under 10 MB.');
          if (!cloud || typeof Remote.uploadPoster !== 'function') throw new Error('Cloud storage is not available right now.');
          toast('Uploading poster…');
          posterUrl = await Remote.uploadPoster(file, rec.id);
        }
        if (cloud && typeof Remote.updateCustomRequest === 'function') {
          await Remote.updateCustomRequest(id, { status: nextStatus, adminNote, deliveryUrl: rec.deliveryUrl || '', posterUrl });
        }
        rec.status = nextStatus;
        rec.posterUrl = posterUrl;
        rec.adminNote = adminNote;
        persistMyRequests();
        if (sendAndDone) {
          await notifySiteReady(rec, rec.deliveryUrl || '', adminNote, posterUrl);
          toast('Poster sent & marked Done ✓');
        } else {
          toast('Poster saved ✓');
        }
        closeEditModal();
        route({ keepScroll: true });
      } catch (err) {
        btns.forEach(b => { b.disabled = false; });
        toast('Could not save poster: ' + (err.message || 'check connection'));
      }
    }
    else if (kind === 'admin-save-url') {
      if (!isAdmin) return;
      const id = form.dataset.id;
      const rec = MY_REQUESTS.find(r => r.id === id);
      if (!rec) return;
      const deliveryUrl = String(f.deliveryUrl || '').trim();
      const adminNote = String(f.adminNote || '').trim();
      const markDone = !!(e.submitter && e.submitter.value === 'done');
      const nextStatus = markDone ? 'completed' : (rec.status || 'pending');
      if (!deliveryUrl) return toast('Enter the website or poster URL.');
      try {
        if (cloud && typeof Remote.updateCustomRequest === 'function') {
          await Remote.updateCustomRequest(id, { status: nextStatus, adminNote, deliveryUrl });
        }
        rec.status = nextStatus;
        rec.deliveryUrl = deliveryUrl;
        rec.adminNote = adminNote;
        persistMyRequests();
        if (markDone) {
          await notifySiteReady(rec, deliveryUrl, adminNote);
          toast('URL saved, marked Done & shopkeeper notified ✓');
        } else {
          toast('URL saved ✓');
        }
        closeEditModal();
        route({ keepScroll: true });
      } catch (err) {
        toast('Could not save URL: ' + (err.message || 'check connection'));
      }
    }
    else if (kind === 'admin-save-req') {
      if (!isAdmin) return;
      const id = form.dataset.id;
      const status = f.status || 'pending';
      const adminNote = String(f.adminNote || '').trim();
      const deliveryUrl = String(f.deliveryUrl || '').trim();
      try {
        if (cloud && typeof Remote.updateCustomRequest === 'function') {
          await Remote.updateCustomRequest(id, { status, adminNote, deliveryUrl });
        }
        const rec = MY_REQUESTS.find(r => r.id === id);
        const wasDone = rec && (rec.status === 'completed' || rec.status === 'delivered');
        if (rec) { rec.status = status; rec.adminNote = adminNote; rec.deliveryUrl = deliveryUrl; persistMyRequests(); }
        if (rec && !wasDone && (status === 'completed' || status === 'delivered')) {
          await notifySiteReady(rec, deliveryUrl, adminNote);
          toast('Updated & shopkeeper notified ✓');
        } else {
          toast('Request updated ✓');
        }
        closeEditModal();
        route({ keepScroll: true });
      } catch (err) {
        toast('Update failed: ' + (err.message || 'check connection'));
      }
    }
    else if (kind === 'admin-send-notif') {
      if (!isAdmin || notifSending) return;
      const recipientId = String(f.recipientId || '').trim() || null;
      const title = String(f.title || '').trim();
      const body = String(f.body || '').trim();
      const tone = (f.tone === 'good' || f.tone === 'warn') ? f.tone : 'info';
      const fileInp = form.querySelector('input[name="posterFile"]');
      const posterFile = fileInp && fileInp.files && fileInp.files[0];
      if (!title || !body) return toast('Enter both a title and a message.');
      if (posterFile && posterFile.size > 10 * 1024 * 1024) return toast('Poster image must be under 10 MB.');
      const targetShop = recipientId ? getMergedAdminShops().find(s => s.userId === recipientId) : null;
      const entry = {
        id: uid(),
        recipientId,
        recipientEmail: targetShop ? (targetShop.email || targetShop.shopName || '') : 'All shopkeepers',
        title,
        body,
        tone,
        posterUrl: '',
        senderEmail: user.email || ADMIN_EMAIL,
        createdAt: new Date().toISOString()
      };
      notifSending = true;
      route({ keepScroll: true });
      try {
        if (posterFile) {
          if (!cloud || typeof Remote.uploadPoster !== 'function') throw new Error('Cloud storage is not available right now.');
          toast('Uploading poster…');
          entry.posterUrl = await Remote.uploadPoster(posterFile, 'msg');
        }
        if (cloud && typeof Remote.sendNotification === 'function') {
          await Remote.sendNotification(entry);
        }
        NOTIFICATIONS.unshift(entry);
        msgTargetId = '';
        toast(recipientId ? 'Notification sent ✓' : 'Broadcast sent to all shopkeepers ✓');
      } catch (err) {
        toast('Failed to send: ' + (err.message || 'check connection'));
      } finally {
        notifSending = false;
        route({ keepScroll: true });
      }
    }
    else if (kind === 'ai-ask') {
      const q = String(f.question || '').trim();
      if (!q) return toast('Type a question for Kaamsetu AI.');
      askAiQuestion(q);
    }
    else if (kind === 'profile') {
      const name = f.name.trim(), shop = f.shop.trim(), gst = (f.gst || '').trim().toUpperCase();
      const phone = (f.phone || '').trim();
      const upiId = (f.upiId || '').trim();
      const address = (f.address || '').trim();
      const area = (f.area || '').trim();
      const city = (f.city || '').trim();
      const pincode = (f.pincode || '').trim();
      if (!name || !shop) return toast('Name and shop name are required.');
      if (gst && !KS.GSTIN.test(gst)) return toast('GST number looks incorrect (15 characters). Leave it blank if not registered.');
      PREFS.upiId = upiId;
      persistPrefs();
      try {
        await Auth.updateProfile({ name, shop, gst });
        user.name = name; user.shop = shop; user.gst = gst;
        if (phone || address || area || city || pincode) {
          let lat = null, lng = null;
          const q = [address, area, city, pincode, 'India'].filter(Boolean).join(', ');
          if (q && typeof Remote.geocodeAddress === 'function') {
            try {
              const geo = await Remote.geocodeAddress(q)
                || ((area || city || pincode) ? await Remote.geocodeAddress([area, city, pincode, 'India'].filter(Boolean).join(', ')) : null);
              if (geo) { lat = geo.lat; lng = geo.lng; }
            } catch (err) { /* ignore geocode errors */ }
          }
          const locObj = { userId: user.id, email: user.email || '', shopName: shop, ownerName: name, phone, address, area, city, pincode, lat, lng };
          MY_LOC = locObj;
          saveLocLocal(locObj);
          if (cloud && typeof Remote.upsertShopLocation === 'function') {
            try { await Remote.upsertShopLocation(locObj); } catch (err) { /* keep local copy */ }
          }
          paintShell();
          toast(lat != null ? 'Profile saved & shop pinned on map ✓' : 'Profile & address saved ✓');
        } else {
          paintShell();
          toast('Profile updated ✓');
        }
        route();
      } catch (err) { toast(err.message || 'Could not update profile.'); }
    }
  });

  let lastReloadAt = Date.now();
  let reloadingAll = false;
  async function reloadAllData() {
    if (reloadingAll) return;
    if (Date.now() - lastReloadAt < 5000) return;
    reloadingAll = true;
    try {
      const freshUser = await Auth.current();
      if (!freshUser) { location.replace('index.html'); return; }
      if (freshUser.id !== user.id) { location.reload(); return; }
      Object.assign(user, freshUser);
      if (cloud) {
        const tasks = [
          Remote.load().then(data => {
            D = data;
            snapshot = clone(D);
            Store.save(user.id, D);
          }).catch(() => {}),
          refreshCustomRequests(),
          refreshNotifications(),
          refreshShopLocations()
        ];
        if (billsCloud) {
          tasks.push(Remote.loadBills().then(rows => {
            BILLS = rows;
            billsSnapshot = clone(BILLS);
            try { localStorage.setItem(billsKey(), JSON.stringify(BILLS)); } catch (e) {}
          }).catch(() => {}));
        }
        if (isAdmin) tasks.push(refreshAdminShops());
        await Promise.all(tasks);
      } else {
        D = Store.load(user.id);
        BILLS = loadBillsLocal();
        MY_REQUESTS = loadMyRequestsLocal();
      }
      lastReloadAt = Date.now();
      paintShell();
      const active = document.activeElement;
      const typing = active && /INPUT|TEXTAREA|SELECT/.test(active.tagName || '');
      if (!typing) route({ keepScroll: true });
    } finally {
      reloadingAll = false;
    }
  }

  paintShell();
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') { setDrawer(false); closeEditModal(); }
    if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test((document.activeElement && document.activeElement.tagName) || '')) {
      const s = $('.search-input');
      if (s) { e.preventDefault(); s.focus(); }
    }
  });
  window.addEventListener('pageshow', e => {
    if (e.persisted) location.reload();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') reloadAllData();
  });
  window.addEventListener('hashchange', () => route());
  route();
})();
