/* KAAMSETU core: auth (Supabase or local demo), data store and helpers */
(function () {
  // Single source of truth for the GSTIN format used across the app.
  const GSTIN = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

  // Base config from config.js, optionally overridden by a non-committed
  // config.local.js that sets window.KAAMSETU_CONFIG_OVERRIDE (see .gitignore).
  const cfg = Object.assign({}, window.KAAMSETU_CONFIG || {}, window.KAAMSETU_CONFIG_OVERRIDE || {});
  const L = (typeof window !== 'undefined' && window.KAAMSETU_LIB)
    || (typeof require !== 'undefined' ? require('./lib.js') : null)
    || {};
  const LS_USERS = 'kaamsetu:users';
  const LS_SESSION = 'kaamsetu:session';

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = L.esc;
  const money = L.money;
  const uid = () => {
    if (globalThis.crypto && globalThis.crypto.getRandomValues) {
      const b = new Uint8Array(12);
      globalThis.crypto.getRandomValues(b);
      return Array.from(b, x => x.toString(36).padStart(2, '0')).join('').slice(0, 16) + Date.now().toString(36);
    }
    return Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
  };
  const today = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };

  function toast(msg) {
    let t = $('#toast');
    if (!t) { t = document.createElement('div'); t.id = 'toast'; t.className = 'toast'; document.body.appendChild(t); }
    t.textContent = msg; t.classList.add('show');
    clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), 2600);
  }

  /* ---------- Auth ---------- */
  const hasSupabase = () => !!(cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY && window.supabase);
  let sbc = null;
  const sb = () => (sbc = sbc || window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY));
  const siteUrl = file => location.origin + location.pathname.replace(/[^/]*$/, '') + file;

  // SHA-256. Uses WebCrypto when available (secure context: https or localhost),
  // and falls back to a pure-JS implementation otherwise. crypto.subtle is
  // undefined on plain-http origins (e.g. a phone hitting the LAN IP), so the
  // demo email sign-up / sign-in must still work there.
  async function sha(text) {
    if (globalThis.crypto && globalThis.crypto.subtle) {
      try {
        const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
        return Array.from(new Uint8Array(buf)).map(x => x.toString(16).padStart(2, '0')).join('');
      } catch (_) { /* fall through to JS implementation */ }
    }
    return shaJs(text);
  }

  // Pure-JS SHA-256 lives in lib.js so it is unit-testable with known-answer vectors.
  const shaJs = L.sha256;
  const getUsers = () => JSON.parse(localStorage.getItem(LS_USERS) || '[]');
  const setUsers = u => localStorage.setItem(LS_USERS, JSON.stringify(u));

  // Validation shared by every Auth entry point. Kept in core.js (not just the
  // landing page) so callers that bypass the UI can't create broken accounts.
  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[A-Za-z]{2,}$/;
  function assertCredentials({ name, shop, gst = '', email, password }, { requireName = false } = {}) {
    const e = String(email || '').trim().toLowerCase();
    if (!EMAIL_RE.test(e)) throw new Error('Wrong email format. Please enter a valid email address.');
    if (String(password || '').length < 6) throw new Error('Password must be at least 6 characters.');
    if (requireName) {
      if (!String(name || '').trim()) throw new Error('Please enter the shopkeeper name.');
      if (!String(shop || '').trim()) throw new Error('Please enter the shop name.');
      if (gst && !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/i.test(String(gst).trim()))
        throw new Error('GST number looks invalid (e.g. 22AAAAA0000A1Z5).');
    }
  }

  const Auth = {
    mode() { return hasSupabase() ? 'supabase' : 'local'; },

    async current() {
      // Guest test session always works, even when Supabase is configured
      const sid = localStorage.getItem(LS_SESSION);
      if (sid === 'guest-test') {
        const g = getUsers().find(x => x.id === sid);
        if (g) return { id: g.id, name: g.name, shop: g.shop, gst: g.gst || '', email: '', provider: 'guest' };
      }
      if (this.mode() === 'supabase') {
        const { data } = await sb().auth.getSession();
        const u = data.session && data.session.user;
        if (!u) return null;
        const m = u.user_metadata || {};
        return { id: u.id, name: m.name || u.email, shop: m.shop || 'My Shop', gst: m.gst || '', email: u.email, provider: (u.app_metadata && u.app_metadata.provider) || 'email' };
      }
      const id = localStorage.getItem(LS_SESSION);
      if (!id) return null;
      const u = getUsers().find(x => x.id === id);
      return u ? { id: u.id, name: u.name, shop: u.shop, gst: u.gst || '', email: u.email, provider: u.provider } : null;
    },

    async signUp({ name, shop, gst = '', email, password }) {
      email = String(email || '').trim().toLowerCase();
      assertCredentials({ name, shop, gst, email, password }, { requireName: true });
      if (this.mode() === 'supabase') {
        const { data, error } = await sb().auth.signUp({ email, password, options: { data: { name, shop, gst }, emailRedirectTo: siteUrl('dashboard.html') } });
        if (error) {
          if (/invalid.*email|unable to validate email/i.test(error.message || '')) throw new Error('Wrong email address. Please enter a valid email.');
          throw error;
        }
        return { needsConfirm: !(data && data.session) };
      }
      const users = getUsers();
      if (users.some(u => u.email === email)) throw new Error('An account with this email already exists. Please log in.');
      const salt = uid();
      const user = { id: uid(), name, shop, gst, email, provider: 'email', salt, pass: await sha(salt + password) };
      users.push(user); setUsers(users);
      localStorage.setItem(LS_SESSION, user.id);
      return { needsConfirm: false };
    },

    async signIn({ email, password }) {
      email = String(email || '').trim().toLowerCase();
      assertCredentials({ email, password });
      if (this.mode() === 'supabase') {
        const { error } = await sb().auth.signInWithPassword({ email, password });
        if (error) {
          const msg = String(error.message || '');
          if (/invalid login credentials/i.test(msg)) throw new Error('Wrong email or password.');
          if (/email not confirmed/i.test(msg)) throw new Error('Wrong email or not activated yet. Please verify your email or check Supabase Confirm email setting.');
          throw error;
        }
        return;
      }
      const u = getUsers().find(x => x.email === email && x.provider === 'email');
      if (!u || (await sha(u.salt + password)) !== u.pass) throw new Error('Wrong email or password.');
      localStorage.setItem(LS_SESSION, u.id);
    },

    async google() {
      if (this.mode() === 'supabase') {
        const { error } = await sb().auth.signInWithOAuth({ provider: 'google', options: { redirectTo: siteUrl('dashboard.html') } });
        if (error) throw error;
        return;
      }
      // DEMO mode: no real Google OAuth configured, so sign into a demo Google account.
      const email = 'demo.shopkeeper@gmail.com';
      const users = getUsers();
      let u = users.find(x => x.email === email && x.provider === 'google');
      if (!u) { u = { id: uid(), name: 'Demo Shopkeeper', shop: 'Demo Kirana Store', email, provider: 'google' }; users.push(u); setUsers(users); }
      localStorage.setItem(LS_SESSION, u.id);
    },

    async updateProfile({ name, shop, gst = '' }) {
      if (this.mode() === 'supabase') {
        const { error } = await sb().auth.updateUser({ data: { name, shop, gst } });
        if (error) throw error;
        return;
      }
      const id = localStorage.getItem(LS_SESSION);
      const users = getUsers();
      const u = users.find(x => x.id === id);
      if (u) { u.name = name; u.shop = shop; u.gst = gst; setUsers(users); }
    },

    async guest() {
      // Test account: fixed id, sample books loaded once, stored only in this browser
      const GUEST = { id: 'guest-test', name: 'Test Shopkeeper', shop: 'Test Kirana Store', gst: '', email: '', provider: 'guest' };
      const users = getUsers();
      if (!users.some(u => u.id === GUEST.id)) { users.push(GUEST); setUsers(users); }
      if (!localStorage.getItem(Store.key(GUEST.id))) Store.save(GUEST.id, Store.sample());
      localStorage.setItem(LS_SESSION, GUEST.id);
    },

    async signOut() {
      if (this.mode() === 'supabase') await sb().auth.signOut();
      localStorage.removeItem(LS_SESSION);
    }
  };

  /* ---------- Supabase data layer (one row per record, owner-only via RLS) ---------- */
  const num = v => Number(v) || 0;
  const TABLES = {
    sales: {
      from: r => ({ id: r.id, date: r.date, title: r.title, category: r.category, amount: num(r.amount), cost: num(r.cost) }),
      to: x => ({ id: x.id, date: x.date, title: x.title, category: x.category || 'Sales', amount: num(x.amount), cost: num(x.cost) })
    },
    expenses: {
      from: r => ({ id: r.id, date: r.date, title: r.title, category: r.category, amount: num(r.amount) }),
      to: x => ({ id: x.id, date: x.date, title: x.title, category: x.category || 'Other', amount: num(x.amount) })
    },
    investments: {
      from: r => ({ id: r.id, date: r.date, title: r.title, category: r.category, amount: num(r.amount) }),
      to: x => ({ id: x.id, date: x.date, title: x.title, category: x.category || 'Equipment', amount: num(x.amount) })
    },
    loans: {
      from: r => ({ id: r.id, kind: r.kind, party: r.party, phone: r.phone || '', amount: num(r.amount), date: r.date, due: r.due || '', note: r.note || '',
        repayments: (r.repayments || []).map(p => ({ date: p.date, amount: num(p.amount) })) }),
      to: x => ({ id: x.id, kind: x.kind, party: x.party, phone: x.phone || '', amount: num(x.amount), date: x.date, due: x.due || null, note: x.note || '', repayments: x.repayments || [] })
    }
  };

  /* ---------- Bills (feature-detected: needs the `bills` table — see supabase/schema.sql) ----------
     Until that table is created the app runs bills from the browser store; nothing breaks. */
  const BILL_FROM = r => ({
    id: r.id, number: r.number, date: r.date, salesId: r.sales_id || r.salesId || '',
    customer: { name: r.customer_name || '', phone: r.customer_phone || '', address: r.customer_address || '' },
    items: (Array.isArray(r.items) ? r.items : []).map(it => ({ name: it.name || '', qty: num(it.qty), rate: num(it.rate) })),
    discount: num(r.discount), cost: num(r.cost), note: r.note || '',
    total: num(r.total), createdAt: r.created_at || ''
  });
  const BILL_TO = b => ({
    id: b.id, number: b.number, date: b.date, sales_id: b.salesId || '',
    customer_name: (b.customer && b.customer.name) || '',
    customer_phone: (b.customer && b.customer.phone) || '',
    customer_address: (b.customer && b.customer.address) || '',
    items: (b.items || []).map(it => ({ name: it.name || '', qty: num(it.qty), rate: num(it.rate) })),
    discount: num(b.discount), cost: num(b.cost), note: b.note || '',
    total: num(b.total)
  });

  const Remote = {
    async load() {
      const out = {};
      for (const t of Object.keys(TABLES)) {
        const { data, error } = await sb().from(t).select('*').order('date', { ascending: true });
        if (error) throw error;
        out[t] = data.map(TABLES[t].from);
      }
      return out;
    },
    // Writes only what changed between two snapshots: upserts new/edited rows, deletes removed rows.
    // Both sides are run through TABLES[t].to() before comparison so the diff is stable: the
    // previously-loaded rows (TABLES[t].from) and the in-memory rows would otherwise have
    // different key order / coerced values (e.g. loan due '' vs null), which made JSON.stringify
    // mismatch and re-upload the entire table on every save.
    // Concurrency note: we only delete ids that were present in OUR last-known snapshot, so rows
    // added on another device are never removed. However, a concurrent edit to the same row by
    // another device can be clobbered on the next save. For multi-device safety, add an
    // `updated_at` column and reconcile against the server's current rows (see supabase/schema.sql).
    async loadBills() {
      const { data, error } = await sb().from('bills').select('*').order('date', { ascending: true });
      if (error) throw error;
      return (data || []).map(BILL_FROM);
    },
    async pushBills(prev, next) {
      const c = sb();
      const ser = x => JSON.stringify(BILL_TO(x));
      const { changed, removed } = L.diffById(ser, prev || [], next || []);
      const rows = changed.map(BILL_TO);
      if (rows.length) { const { error } = await c.from('bills').upsert(rows); if (error) throw error; }
      if (removed.length) { const { error } = await c.from('bills').delete().in('id', removed); if (error) throw error; }
    },
    // True when the error smells like "table does not exist yet" — stays browser-local.
    isMissingTable(err) {
      const msg = String((err && (err.message || err.code || err)) || '');
      return /42P01|does not exist|relation .* (bills|stock|custom_requests|notifications)/i.test(msg);
    },
    async loadStock() {
      const { data, error } = await sb().from('stock').select('*').order('name', { ascending: true });
      if (error) throw error;
      return (data || []).map(r => ({
        id: r.id, name: r.name || '', category: r.category || 'General',
        qty: num(r.qty), unit: r.unit || 'pcs',
        buyPrice: num(r.buy_price), sellPrice: num(r.sell_price), minQty: num(r.min_qty)
      }));
    },
    async upsertStock(rows) {
      if (!rows || !rows.length) return;
      const payload = rows.map(s => ({
        id: s.id, name: s.name, category: s.category || 'General',
        qty: num(s.qty), unit: s.unit || 'pcs',
        buy_price: num(s.buyPrice), sell_price: num(s.sellPrice), min_qty: num(s.minQty)
      }));
      const { error } = await sb().from('stock').upsert(payload);
      if (error) throw error;
    },
    async loadCustomRequests() {
      const { data, error } = await sb().from('custom_requests').select('*').order('created_at', { ascending: false });
      if (error) throw error;
      return (data || []).map(r => ({
        id: r.id, userId: r.user_id || '', userEmail: r.user_email || '',
        need: r.need || 'both', shopName: r.shop_name || '', ownerName: r.owner_name || '',
        phone: r.phone || '', mode: r.mode || 'sell', theme: r.theme || 'emerald',
        uiStyle: r.ui_style || 'modern', posterFormat: r.poster_format || 'square',
        tagline: r.tagline || '', offer: r.offer || '', address: r.address || '',
        hours: r.hours || '', upiId: r.upi_id || '', itemsText: r.items_text || '',
        notes: r.notes || '', status: r.status || 'pending',
        adminNote: r.admin_note || '', deliveryUrl: r.delivery_url || '',
        posterUrl: r.poster_url || '',
        createdAt: r.created_at || '', updatedAt: r.updated_at || ''
      }));
    },
    async submitCustomRequest(row) {
      const payload = {
        id: row.id,
        user_email: row.userEmail || '',
        need: row.need || 'both',
        shop_name: row.shopName || '',
        owner_name: row.ownerName || '',
        phone: row.phone || '',
        mode: row.mode || 'sell',
        theme: row.theme || 'emerald',
        ui_style: row.uiStyle || 'modern',
        poster_format: row.posterFormat || 'square',
        tagline: row.tagline || '',
        offer: row.offer || '',
        address: row.address || '',
        hours: row.hours || '',
        upi_id: row.upiId || '',
        items_text: row.itemsText || '',
        notes: row.notes || '',
        status: 'pending'
      };
      const { error } = await sb().from('custom_requests').insert(payload);
      if (error) throw error;
    },
    async updateCustomRequest(id, patch) {
      const payload = { updated_at: new Date().toISOString() };
      if (patch.status != null) payload.status = patch.status;
      if (patch.adminNote != null) payload.admin_note = patch.adminNote;
      if (patch.deliveryUrl != null) payload.delivery_url = patch.deliveryUrl;
      if (patch.posterUrl != null) payload.poster_url = patch.posterUrl;
      const { error } = await sb().from('custom_requests').update(payload).eq('id', id);
      if (error) throw error;
    },
    async deleteCustomRequest(id) {
      const { error } = await sb().from('custom_requests').delete().eq('id', id);
      if (error) throw error;
    },
    async loadAdminShops() {
      const { data, error } = await sb().rpc('admin_get_shops_overview');
      if (error) throw error;
      return (data || []).map(r => ({
        userId: r.user_id || '',
        email: r.email || '',
        ownerName: r.owner_name || '',
        shopName: r.shop_name || 'My Shop',
        gst: r.gst || '',
        provider: r.provider || 'email',
        joinedAt: r.joined_at || '',
        lastSignInAt: r.last_sign_in_at || '',
        phone: r.phone || '',
        address: r.address || '',
        businessMode: r.business_mode || '',
        salesCount: num(r.sales_count),
        salesRevenue: num(r.sales_revenue),
        salesCost: num(r.sales_cost),
        expensesCount: num(r.expenses_count),
        expensesTotal: num(r.expenses_total),
        investmentsCount: num(r.investments_count),
        investmentsTotal: num(r.investments_total),
        loansCount: num(r.loans_count),
        billsCount: num(r.bills_count),
        billsTotal: num(r.bills_total),
        stockCount: num(r.stock_count),
        requestsTotal: num(r.requests_total),
        requestsPending: num(r.requests_pending),
        requestsDone: num(r.requests_done)
      }));
    },
    async uploadPoster(file, prefix = 'poster') {
      if (!file) throw new Error('Please choose a poster image file.');
      const extMap = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' };
      const ext = extMap[file.type] || String((file.name || '').split('.').pop() || 'png').toLowerCase().replace(/[^a-z0-9]/g, '') || 'png';
      const safePrefix = String(prefix || 'poster').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32) || 'poster';
      const path = `${safePrefix}-${Date.now()}-${uid().slice(0, 8)}.${ext}`;
      const bucket = sb().storage.from('posters');
      const { error } = await bucket.upload(path, file, { contentType: file.type || 'image/png', upsert: true });
      if (error) throw error;
      const { data } = bucket.getPublicUrl(path);
      return (data && data.publicUrl) || '';
    },
    async loadNotifications() {
      const { data, error } = await sb().from('notifications').select('*').order('created_at', { ascending: false });
      if (error) throw error;
      return (data || []).map(r => ({
        id: r.id,
        recipientId: r.recipient_id || null,
        recipientEmail: r.recipient_email || '',
        title: r.title || '',
        body: r.body || '',
        tone: r.tone || 'info',
        posterUrl: r.poster_url || '',
        senderEmail: r.sender_email || '',
        createdAt: r.created_at || ''
      }));
    },
    async sendNotification(row) {
      const payload = {
        id: row.id,
        recipient_id: row.recipientId || null,
        recipient_email: row.recipientEmail || '',
        title: row.title || '',
        body: row.body || '',
        tone: row.tone || 'info',
        poster_url: row.posterUrl || '',
        sender_email: row.senderEmail || 'pradeepkumarkumar0780@gmail.com'
      };
      const { error } = await sb().from('notifications').insert(payload);
      if (error) throw error;
    },
    async deleteNotification(id) {
      const { error } = await sb().from('notifications').delete().eq('id', id);
      if (error) throw error;
    },
    async loadShopLocations() {
      const { data, error } = await sb().from('shop_locations').select('*').order('updated_at', { ascending: false });
      if (error) throw error;
      return (data || []).map(r => ({
        userId: r.user_id || '',
        email: r.email || '',
        shopName: r.shop_name || '',
        ownerName: r.owner_name || '',
        phone: r.phone || '',
        address: r.address || '',
        area: r.area || '',
        city: r.city || '',
        pincode: r.pincode || '',
        lat: r.lat == null ? null : Number(r.lat),
        lng: r.lng == null ? null : Number(r.lng),
        updatedAt: r.updated_at || ''
      }));
    },
    async upsertShopLocation(row) {
      const payload = {
        email: row.email || '',
        shop_name: row.shopName || '',
        owner_name: row.ownerName || '',
        phone: row.phone || '',
        address: row.address || '',
        area: row.area || '',
        city: row.city || '',
        pincode: row.pincode || '',
        lat: (row.lat === null || row.lat === '' || Number.isNaN(Number(row.lat))) ? null : Number(row.lat),
        lng: (row.lng === null || row.lng === '' || Number.isNaN(Number(row.lng))) ? null : Number(row.lng),
        updated_at: new Date().toISOString()
      };
      if (row.userId) payload.user_id = row.userId;
      const { error } = await sb().from('shop_locations').upsert(payload, { onConflict: 'user_id' });
      if (error) throw error;
    },
    async geocodeAddress(query) {
      const q = String(query || '').trim();
      if (!q) return null;
      const url = 'https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=in&q=' + encodeURIComponent(q);
      const res = await fetch(url, { headers: { Accept: 'application/json' } });
      if (!res.ok) return null;
      const arr = await res.json();
      if (!Array.isArray(arr) || !arr.length) return null;
      const lat = Number(arr[0].lat);
      const lng = Number(arr[0].lon);
      if (Number.isNaN(lat) || Number.isNaN(lng)) return null;
      return { lat, lng };
    },
    async push(prev, next) {
      const c = sb();
      for (const t of Object.keys(TABLES)) {
        const ser = x => JSON.stringify(TABLES[t].to(x));
        const { changed, removed } = L.diffById(ser, prev[t] || [], next[t] || []);
        const rows = changed.map(TABLES[t].to);
        if (rows.length) { const { error } = await c.from(t).upsert(rows); if (error) throw error; }
        if (removed.length) { const { error } = await c.from(t).delete().in('id', removed); if (error) throw error; }
      }
    }
  };

  /* ---------- Data store (per shopkeeper, browser only) ---------- */
  const EMPTY = () => ({ sales: [], expenses: [], investments: [], loans: [] });
  const Store = {
    key: uid => 'kaamsetu:data:' + uid,
    load(uid) {
      try { const d = JSON.parse(localStorage.getItem(this.key(uid))); if (d) return Object.assign(EMPTY(), d); } catch (e) {}
      return EMPTY();
    },
    save(uid, d) { localStorage.setItem(this.key(uid), JSON.stringify(d)); },
    sample() {
      const d = EMPTY();
      const now = new Date();
      const ymd = (m, day) => { const x = new Date(now.getFullYear(), now.getMonth() - m, 1); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`; };
      const r = (a, b) => Math.round(a + Math.random() * (b - a));
      const items = ['Rice 25kg', 'Sugar 5kg', 'Cooking oil 1L', 'Biscuit pack', 'Milk 1L', 'Soap box', 'Tea powder 500g', 'Atta 10kg', 'Dal 1kg', 'Cold drink'];
      for (let m = 5; m >= 0; m--) {
        for (let i = 0; i < 9; i++) {
          const amount = r(300, 1600);
          d.sales.push({ id: uid(), date: ymd(m, r(1, 28)), title: items[r(0, items.length - 1)] + ' sold', category: 'Sales', amount, cost: Math.round(amount * r(62, 82) / 100) });
        }
        d.expenses.push({ id: uid(), date: ymd(m, 2), title: 'Shop rent', category: 'Rent', amount: 8000 });
        d.expenses.push({ id: uid(), date: ymd(m, 5), title: 'Electricity bill', category: 'Utilities', amount: r(900, 1600) });
        d.expenses.push({ id: uid(), date: ymd(m, 7), title: 'Helper salary', category: 'Salary', amount: 6000 });
        d.expenses.push({ id: uid(), date: ymd(m, 15), title: 'Transport / delivery', category: 'Transport', amount: r(300, 700) });
      }
      d.investments.push({ id: uid(), date: ymd(5, 10), title: 'Display rack', category: 'Furniture', amount: 12000 });
      d.investments.push({ id: uid(), date: ymd(2, 12), title: 'Visi cooler (fridge)', category: 'Equipment', amount: 28000 });
      d.loans.push({ id: uid(), kind: 'lend', party: 'Ramesh Traders (customer)', amount: 5000, date: ymd(3, 9), due: ymd(0, 10), note: 'Credit sale, paying monthly', repayments: [{ date: ymd(2, 20), amount: 2000 }] });
      d.loans.push({ id: uid(), kind: 'borrow', party: 'Sharma Wholesale (supplier)', amount: 15000, date: ymd(2, 18), due: ymd(0, 5), note: 'Stock bought on credit', repayments: [] });
      return d;
    },
    empty: EMPTY
  };

  window.KS = { cfg, $, $$, esc, money, uid, today, toast, GSTIN, Auth, Store, Remote, hasSupabase, lib: L };
})();
