/* KAAMSETU Shop App Builder — turns any shop's photos, items/services & chosen UI theme
   into a fully deployable, zero-dependency, PWA-ready standalone HTML mini-app. */
(function (root) {
  'use strict';

  const THEMES = [
    { key: 'emerald', name: 'Emerald', primary: '#059669', primaryDark: '#047857', soft: '#ecfdf5', accent: '#10b981' },
    { key: 'blue',    name: 'Royal Blue', primary: '#2563eb', primaryDark: '#1d4ed8', soft: '#eff6ff', accent: '#3b82f6' },
    { key: 'saffron', name: 'Saffron', primary: '#ea580c', primaryDark: '#c2410c', soft: '#fff7ed', accent: '#f97316' },
    { key: 'rose',    name: 'Rose', primary: '#e11d48', primaryDark: '#be123c', soft: '#fff1f2', accent: '#f43f5e' },
    { key: 'violet',  name: 'Violet', primary: '#7c3aed', primaryDark: '#6d28d9', soft: '#f5f3ff', accent: '#8b5cf6' },
    { key: 'slate',   name: 'Slate Dark', primary: '#0f172a', primaryDark: '#020617', soft: '#f1f5f9', accent: '#334155' }
  ];

  const UI_STYLES = [
    { key: 'modern',  name: 'Modern Clean', desc: 'Soft cards & rounded buttons' },
    { key: 'bold',    name: 'Bold Vibrant', desc: 'Color hero & strong highlights' },
    { key: 'classic', name: 'Classic Minimal', desc: 'Crisp borders & simple layout' }
  ];

  const SELL_ICONS = ['🛍️', '🛒', '🍚', '🥛', '🧴', '🍞', '🍪', '👕', '👟', '📱', '🎧', '🧁', '🎁', '🍎', '🌶️', '☕'];
  const SERV_ICONS = ['✂️', '💈', '💇', '💆', '💅', '🧔', '✨', '🔧', '🩺', '🧹', '🚗', '📸', '💻', '🏠', '🎯', '⭐'];

  function escHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function defaultConfig(shopName) {
    return {
      shopName: shopName || '',
      tagline: '',
      mode: 'sell', // 'sell' | 'service'
      phone: '',
      upiId: '',
      offer: '',
      address: '',
      hours: '9:00 AM – 9:00 PM',
      theme: 'emerald',
      uiStyle: 'modern',
      features: '', // comma-separated highlights
      photos: [],   // array of compressed data URLs (max 4)
      items: []     // [{ name, price, meta, icon }]
    };
  }

  function sampleConfig(mode) {
    if (mode === 'service') {
      return {
        shopName: 'Royal Look Hair Salon',
        tagline: 'Modern cuts, beard styling & grooming for men',
        mode: 'service',
        phone: '9876543210',
        upiId: 'royallook@upi',
        offer: 'Flat ₹50 off on Haircut + Beard Combo this week!',
        address: 'Main Market Road, Near Metro Gate 2',
        hours: '10:00 AM – 9:30 PM',
        theme: 'slate',
        uiStyle: 'bold',
        features: 'AC Cabin, Trained Stylists, Clean Tools, Walk-in & Appointment',
        photos: [],
        items: [
          { name: 'Classic Haircut', price: 150, meta: '30 min', icon: '✂️' },
          { name: 'Beard Trim & Styling', price: 100, meta: '20 min', icon: '🧔' },
          { name: 'Head Massage', price: 120, meta: '15 min', icon: '💆' },
          { name: 'Hair Spa & Wash', price: 450, meta: '45 min', icon: '💇' },
          { name: 'Facial Glow Pack', price: 599, meta: '40 min', icon: '✨' }
        ]
      };
    }
    return {
      shopName: 'Sharma Fresh Mart',
      tagline: 'Fresh groceries delivered fast to your doorstep',
      mode: 'sell',
      phone: '9876543210',
      upiId: 'sharmamart@upi',
      offer: 'Free home delivery on orders above ₹499!',
      address: 'Shop 12, Gandhi Nagar Main Bazaar',
      hours: '7:30 AM – 10:00 PM',
      theme: 'emerald',
      uiStyle: 'modern',
      features: 'Same-day Delivery, Best Wholesale Price, Quality Guarantee',
      photos: [],
      items: [
        { name: 'Basmati Rice 5kg', price: 420, meta: 'pack', icon: '🍚' },
        { name: 'Fresh Cow Milk 1L', price: 62, meta: 'btl', icon: '🥛' },
        { name: 'Mustard Oil 1L', price: 165, meta: 'btl', icon: '🧴' },
        { name: 'Whole Wheat Bread', price: 45, meta: 'pack', icon: '🍞' },
        { name: 'Masala Chai 250g', price: 130, meta: 'pack', icon: '☕' }
      ]
    };
  }

  function generateAppHtml(cfg) {
    const c = Object.assign(defaultConfig(), cfg || {});
    const theme = THEMES.find(t => t.key === c.theme) || THEMES[0];
    const style = UI_STYLES.some(s => s.key === c.uiStyle) ? c.uiStyle : 'modern';
    const isService = c.mode === 'service';
    const rawName = String(c.shopName || (isService ? 'My Service Shop' : 'My Online Shop')).trim();
    const rawTag = String(c.tagline || (isService ? 'Book your appointment directly on WhatsApp' : 'Browse items & order directly on WhatsApp')).trim();
    const shop = escHtml(rawName);
    const tagline = escHtml(rawTag);
    const rawPhone = String(c.phone || '').trim();
    const phoneDigits = rawPhone.replace(/\D+/g, '');
    const waPhone = phoneDigits ? (phoneDigits.length === 10 ? '91' + phoneDigits : phoneDigits) : '';
    const upiId = String(c.upiId || '').trim();
    const validUpi = /^[a-zA-Z0-9._-]{2,}@[a-zA-Z0-9.-]{2,}$/.test(upiId) ? upiId : '';
    const offer = String(c.offer || '').trim();
    const address = String(c.address || '').trim();
    const mapsUrl = address ? 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(address) : '';
    const features = String(c.features || '')
      .split(',')
      .map(s => s.trim())
      .filter(Boolean);
    const photos = Array.isArray(c.photos) ? c.photos.filter(Boolean) : [];
    const items = Array.isArray(c.items) ? c.items.filter(it => it && String(it.name || '').trim()) : [];
    const radius = style === 'bold' ? '20px' : style === 'classic' ? '6px' : '14px';
    const cardBorder = style === 'classic' ? '1.5px solid var(--line-strong)' : '1px solid var(--line)';
    const cardShadow = style === 'classic' ? 'none' : '0 8px 24px rgba(15,23,42,.06)';
    const heroBg = style === 'bold'
      ? `linear-gradient(135deg, ${theme.primary} 0%, ${theme.primaryDark} 100%)`
      : style === 'classic'
        ? 'var(--card)'
        : `linear-gradient(180deg, var(--soft) 0%, var(--card) 100%)`;
    const heroInk = style === 'bold' ? '#ffffff' : 'var(--ink)';
    const heroSub = style === 'bold' ? 'rgba(255,255,255,.88)' : 'var(--muted)';
    const favEmoji = isService ? '✂️' : '🛍️';
    const safeItemsJson = JSON.stringify(items.map(it => ({
      name: String(it.name || '').trim(),
      price: Math.max(0, Number(it.price) || 0),
      meta: String(it.meta || '').trim(),
      icon: String(it.icon || (isService ? '✂️' : '🛍️'))
    }))).replace(/</g, '\\u003c');
    const storageKey = 'ksapp:' + rawName.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 32);
    const manifestObj = {
      name: rawName,
      short_name: rawName.slice(0, 14),
      description: rawTag,
      start_url: '.',
      display: 'standalone',
      background_color: '#f8fafc',
      theme_color: theme.primary
    };
    const manifestHref = 'data:application/manifest+json;charset=utf-8,' + encodeURIComponent(JSON.stringify(manifestObj));

    return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${shop}</title>
<meta name="description" content="${tagline}">
<meta name="theme-color" content="${theme.primary}">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="${shop}">
<meta property="og:title" content="${shop}">
<meta property="og:description" content="${tagline}">
<meta property="og:type" content="website">
<link rel="manifest" href="${manifestHref}">
<link rel="icon" href="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><text y='.9em' font-size='90'>${favEmoji}</text></svg>">
<style>
  :root{
    --bg:#f8fafc;--card:#ffffff;--ink:#0f172a;--muted:#64748b;
    --line:#e2e8f0;--line-strong:#cbd5e1;--soft:${theme.soft};
    --pri:${theme.primary};--pri-d:${theme.primaryDark};
  }
  [data-theme="dark"]{
    --bg:#0b1120;--card:#131c31;--ink:#f1f5f9;--muted:#94a3b8;
    --line:#243049;--line-strong:#334155;--soft:rgba(255,255,255,.08);
  }
  *{box-sizing:border-box}
  body{margin:0;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;background:var(--bg);color:var(--ink);line-height:1.45;padding-bottom:96px;transition:background .2s,color .2s}
  .wrap{max-width:880px;margin:0 auto;padding:16px}
  .offer-bar{background:var(--pri);color:#fff;text-align:center;font-size:13px;font-weight:700;padding:8px 12px;border-radius:12px;margin-bottom:12px}
  .hero{background:${heroBg};color:${heroInk};border:${cardBorder};border-radius:${radius};padding:22px 20px;box-shadow:${cardShadow};margin-bottom:14px}
  .hero-top{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
  .hero-right{display:flex;align-items:center;gap:8px}
  .badge{display:inline-flex;align-items:center;gap:5px;padding:4px 10px;border-radius:999px;font-size:12px;font-weight:700;background:${style === 'bold' ? 'rgba(255,255,255,.2)' : 'var(--soft)'};color:${style === 'bold' ? '#fff' : 'var(--pri)'}}
  .icon-btn{border:none;cursor:pointer;width:34px;height:34px;border-radius:999px;display:grid;place-items:center;font-size:15px;background:${style === 'bold' ? 'rgba(255,255,255,.2)' : 'var(--card)'};color:${style === 'bold' ? '#fff' : 'var(--ink)'};border:1px solid ${style === 'bold' ? 'rgba(255,255,255,.25)' : 'var(--line)'}}
  h1{margin:10px 0 6px;font-size:clamp(24px,5vw,34px);letter-spacing:-.02em}
  .sub{margin:0;color:${heroSub};font-size:15px;max-width:560px}
  .meta{margin-top:12px;display:flex;flex-wrap:wrap;gap:8px 16px;font-size:13px;color:${heroSub}}
  .quick-row{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:16px}
  .qbtn{display:inline-flex;align-items:center;gap:6px;padding:8px 13px;border-radius:999px;font-size:13px;font-weight:700;text-decoration:none;cursor:pointer;background:var(--card);color:var(--ink);border:${cardBorder};font-family:inherit}
  .qbtn:hover{border-color:var(--pri);color:var(--pri)}
  .gallery{display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:10px;margin-bottom:16px}
  .gallery img{width:100%;height:132px;object-fit:cover;border-radius:${radius};border:${cardBorder};background:var(--card)}
  .feats{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:16px}
  .feat{background:var(--card);border:${cardBorder};border-radius:999px;padding:6px 12px;font-size:13px;font-weight:600;color:var(--ink)}
  .search-wrap{margin-bottom:14px}
  .search{width:100%;padding:11px 14px;border-radius:12px;border:${cardBorder};background:var(--card);color:var(--ink);font:inherit;font-size:14px}
  .search:focus{outline:none;border-color:var(--pri);box-shadow:0 0 0 3px var(--soft)}
  .sec-title{font-size:18px;margin:0 0 12px;display:flex;align-items:center;justify-content:space-between}
  .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:12px}
  .card{background:var(--card);border:${cardBorder};border-radius:${radius};padding:14px;box-shadow:${cardShadow};display:flex;flex-direction:column;gap:10px}
  .card-top{display:flex;align-items:flex-start;gap:10px}
  .ico{width:42px;height:42px;flex:0 0 42px;border-radius:12px;background:var(--soft);display:grid;place-items:center;font-size:22px}
  .name{font-weight:700;font-size:15px}
  .item-meta{font-size:12px;color:var(--muted);margin-top:2px}
  .card-foot{display:flex;align-items:center;justify-content:space-between;margin-top:auto}
  .price{font-size:17px;font-weight:800;color:var(--pri)}
  .btn{border:none;cursor:pointer;font:inherit;font-weight:700;font-size:13px;padding:9px 14px;border-radius:${style === 'bold' ? '999px' : '10px'};background:var(--pri);color:#fff;text-decoration:none;display:inline-flex;align-items:center;justify-content:center;gap:6px;transition:transform .12s,opacity .12s}
  .btn:hover{opacity:.92}
  .btn:active{transform:scale(.97)}
  .btn-soft{background:var(--soft);color:var(--pri)}
  .btn-out{background:transparent;color:var(--ink);border:${cardBorder}}
  .qty-box{display:inline-flex;align-items:center;gap:6px;background:var(--soft);border-radius:${style === 'bold' ? '999px' : '10px'};padding:3px 6px}
  .qty-box button{border:none;background:var(--pri);color:#fff;width:24px;height:24px;border-radius:999px;font-weight:800;cursor:pointer}
  .qty-box span{min-width:18px;text-align:center;font-weight:700;color:var(--pri)}
  .bar{position:fixed;left:0;right:0;bottom:0;background:var(--card);border-top:1px solid var(--line);padding:12px 16px;box-shadow:0 -8px 24px rgba(15,23,42,.1);z-index:20}
  .bar-in{max-width:880px;margin:0 auto;display:flex;align-items:center;justify-content:space-between;gap:12px}
  .bar-sum b{font-size:17px;color:var(--pri)}
  .modal-bg{position:fixed;inset:0;background:rgba(15,23,42,.55);display:none;align-items:center;justify-content:center;padding:16px;z-index:40}
  .modal-bg.open{display:flex}
  .modal{background:var(--card);color:var(--ink);border:1px solid var(--line);border-radius:18px;width:100%;max-width:440px;max-height:90vh;overflow:auto;padding:20px;box-shadow:0 24px 60px rgba(15,23,42,.3)}
  .modal-head{display:flex;align-items:center;justify-content:space-between;margin-bottom:12px}
  .modal-head h3{margin:0;font-size:18px}
  .field{margin-bottom:10px}
  .field label{display:block;font-size:12px;font-weight:700;color:var(--muted);margin-bottom:4px}
  .field input,.field textarea{width:100%;padding:9px 11px;border-radius:10px;border:1px solid var(--line);background:var(--bg);color:var(--ink);font:inherit;font-size:14px}
  .order-lines{background:var(--bg);border:1px solid var(--line);border-radius:12px;padding:10px 12px;margin-bottom:12px;font-size:13px}
  .order-line{display:flex;justify-content:space-between;padding:4px 0}
  .order-total{display:flex;justify-content:space-between;border-top:1px solid var(--line);margin-top:6px;padding-top:6px;font-weight:800;font-size:15px}
  .modal-actions{display:flex;flex-direction:column;gap:8px;margin-top:12px}
  .hist-item{border:1px solid var(--line);border-radius:12px;padding:10px 12px;margin-bottom:8px;background:var(--bg);font-size:13px}
  .empty{padding:24px;text-align:center;background:var(--card);border:${cardBorder};border-radius:${radius};color:var(--muted)}
  .toast{position:fixed;left:50%;bottom:84px;transform:translateX(-50%);background:#0f172a;color:#fff;padding:8px 14px;border-radius:999px;font-size:13px;font-weight:600;display:none;z-index:60}
  .toast.show{display:block}
  footer{text-align:center;font-size:12px;color:var(--muted);margin-top:26px}
</style>
</head>
<body>
<div class="wrap">
  ${offer ? `<div class="offer-bar">🎉 ${escHtml(offer)}</div>` : ''}
  <header class="hero">
    <div class="hero-top">
      <span class="badge">${isService ? '✨ Services & Booking' : '🛍️ Online Store'}</span>
      <div class="hero-right">
        ${c.hours ? `<span class="badge">🕒 ${escHtml(c.hours)}</span>` : ''}
        <button class="icon-btn" id="themeBtn" type="button" title="Toggle theme" aria-label="Toggle dark mode">🌙</button>
      </div>
    </div>
    <h1>${shop}</h1>
    <p class="sub">${tagline}</p>
    <div class="meta">
      ${address ? `<span>📍 ${escHtml(address)}</span>` : ''}
      ${rawPhone ? `<span>📞 ${escHtml(rawPhone)}</span>` : ''}
    </div>
  </header>

  <div class="quick-row">
    ${rawPhone ? `<a class="qbtn" href="tel:${escHtml(phoneDigits)}">📞 Call</a>` : ''}
    ${waPhone ? `<a class="qbtn" href="https://wa.me/${waPhone}" target="_blank" rel="noopener">💬 WhatsApp</a>` : ''}
    ${mapsUrl ? `<a class="qbtn" href="${mapsUrl}" target="_blank" rel="noopener">📍 Directions</a>` : ''}
    <button class="qbtn" id="histBtn" type="button">🧾 ${isService ? 'Bookings' : 'Orders'}</button>
    <button class="qbtn" id="shareBtn" type="button">🔗 Share</button>
  </div>

  ${photos.length ? `<div class="gallery">${photos.map(src => `<img src="${src}" alt="${shop}">`).join('')}</div>` : ''}
  ${features.length ? `<div class="feats">${features.map(f => `<span class="feat">✓ ${escHtml(f)}</span>`).join('')}</div>` : ''}

  <div class="search-wrap">
    <input class="search" id="searchBox" type="search" placeholder="${isService ? 'Search services…' : 'Search products…'}" aria-label="Search">
  </div>

  <h2 class="sec-title"><span>${isService ? 'Our Services' : 'Products'}</span><span id="itemCount" style="font-size:13px;color:var(--muted);font-weight:600">${items.length} available</span></h2>
  <div id="catalog" class="grid"></div>
  <div id="emptyBox" class="empty" style="display:none">No matching ${isService ? 'services' : 'products'} found.</div>
  <footer>Powered by KAAMSETU</footer>
</div>

<div class="bar">
  <div class="bar-in">
    <div class="bar-sum" id="barSummary"><span style="font-size:13px;color:var(--muted)">${isService ? 'Select services to book' : 'Add items to order'}</span></div>
    <button class="btn" id="openCheckout" type="button">${isService ? 'Book Now' : 'Checkout'}</button>
  </div>
</div>

<div class="modal-bg" id="checkoutModal" role="dialog" aria-modal="true">
  <div class="modal">
    <div class="modal-head"><h3>${isService ? 'Confirm Booking' : 'Confirm Order'}</h3><button class="icon-btn" id="closeCheckout" type="button">×</button></div>
    <div class="order-lines" id="orderLines"></div>
    <div class="field"><label for="custName">Your Name</label><input id="custName" placeholder="Enter your name"></div>
    <div class="field"><label for="custPhone">Mobile Number</label><input id="custPhone" type="tel" placeholder="10-digit mobile"></div>
    <div class="field"><label for="custNote">${isService ? 'Preferred Date / Time' : 'Delivery Address / Note'}</label><textarea id="custNote" rows="2" placeholder="${isService ? 'e.g. Today 5:30 PM' : 'Flat / street / landmark'}"></textarea></div>
    <div class="modal-actions">
      <button class="btn" id="sendWaBtn" type="button">${isService ? 'Send Booking on WhatsApp' : 'Send Order on WhatsApp'}</button>
      ${validUpi ? `<a class="btn btn-soft" id="upiPayBtn" href="#">💳 Pay via UPI</a>` : ''}
      <button class="btn btn-out" id="cancelCheckout" type="button">Cancel</button>
    </div>
  </div>
</div>

<div class="modal-bg" id="histModal" role="dialog" aria-modal="true">
  <div class="modal">
    <div class="modal-head"><h3>${isService ? 'Recent Bookings' : 'Recent Orders'}</h3><button class="icon-btn" id="closeHist" type="button">×</button></div>
    <div id="histList"></div>
  </div>
</div>

<div class="toast" id="toast"></div>

<script>
  const SHOP_NAME = ${JSON.stringify(rawName).replace(/</g, '\\u003c')};
  const WA_PHONE = ${JSON.stringify(waPhone)};
  const UPI_ID = ${JSON.stringify(validUpi)};
  const IS_SERVICE = ${isService ? 'true' : 'false'};
  const STORE_KEY = ${JSON.stringify(storageKey)};
  const ITEMS = ${safeItemsJson};
  const CART = {};
  const catalog = document.getElementById('catalog');
  const emptyBox = document.getElementById('emptyBox');
  const itemCount = document.getElementById('itemCount');
  const barSummary = document.getElementById('barSummary');
  const searchBox = document.getElementById('searchBox');
  const toastEl = document.getElementById('toast');
  const fmt = n => '₹' + Number(n || 0).toLocaleString('en-IN');
  const esc = s => String(s == null ? '' : s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  const showToast = m => { toastEl.textContent = m; toastEl.classList.add('show'); setTimeout(() => toastEl.classList.remove('show'), 2200); };

  const loadJson = (k, fb) => { try { return JSON.parse(localStorage.getItem(k)) || fb; } catch (e) { return fb; } };
  const saveJson = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };

  // Dark / Light mode
  const themeBtn = document.getElementById('themeBtn');
  const applyTheme = t => {
    document.documentElement.setAttribute('data-theme', t);
    themeBtn.textContent = t === 'dark' ? '☀️' : '🌙';
    saveJson(STORE_KEY + ':theme', t);
  };
  applyTheme(loadJson(STORE_KEY + ':theme', 'light'));
  themeBtn.addEventListener('click', () => applyTheme(document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark'));

  function getSelected() {
    const out = [];
    let total = 0, count = 0;
    Object.keys(CART).forEach(k => {
      const q = CART[k];
      if (!q) return;
      const it = ITEMS[k];
      out.push({ name: it.name, qty: q, price: it.price, line: q * it.price });
      count += q; total += q * it.price;
    });
    return { out, total, count };
  }

  function render() {
    const qStr = (searchBox.value || '').trim().toLowerCase();
    const visible = ITEMS.map((it, i) => ({ it, i })).filter(({ it }) => !qStr || it.name.toLowerCase().includes(qStr) || (it.meta || '').toLowerCase().includes(qStr));
    itemCount.textContent = visible.length + ' available';
    emptyBox.style.display = visible.length ? 'none' : 'block';
    catalog.innerHTML = visible.map(({ it, i }) => {
      const q = CART[i] || 0;
      const action = IS_SERVICE
        ? '<button class="btn ' + (q ? '' : 'btn-soft') + '" onclick="toggle(' + i + ')">' + (q ? 'Selected ✓' : 'Book') + '</button>'
        : (q
            ? '<div class="qty-box"><button onclick="chg(' + i + ',-1)">−</button><span>' + q + '</span><button onclick="chg(' + i + ',1)">+</button></div>'
            : '<button class="btn btn-soft" onclick="chg(' + i + ',1)">+ Add</button>');
      return '<div class="card">' +
        '<div class="card-top"><div class="ico">' + it.icon + '</div><div><div class="name">' + esc(it.name) + '</div>' + (it.meta ? '<div class="item-meta">' + esc(it.meta) + '</div>' : '') + '</div></div>' +
        '<div class="card-foot"><div class="price">' + fmt(it.price) + '</div>' + action + '</div>' +
      '</div>';
    }).join('');
    const sel = getSelected();
    barSummary.innerHTML = sel.count
      ? '<div style="font-size:12px;color:var(--muted)">' + sel.count + (IS_SERVICE ? ' service(s)' : ' item(s)') + '</div><b>' + fmt(sel.total) + '</b>'
      : '<span style="font-size:13px;color:var(--muted)">' + (IS_SERVICE ? 'Select services to book' : 'Add items to order') + '</span>';
  }
  window.chg = (i, d) => { CART[i] = Math.max(0, (CART[i] || 0) + d); render(); };
  window.toggle = i => { CART[i] = CART[i] ? 0 : 1; render(); };
  searchBox.addEventListener('input', render);

  // Share button
  document.getElementById('shareBtn').addEventListener('click', async () => {
    const shareData = { title: SHOP_NAME, text: 'Check out ' + SHOP_NAME, url: location.href };
    try {
      if (navigator.share) await navigator.share(shareData);
      else if (navigator.clipboard) { await navigator.clipboard.writeText(location.href); showToast('Link copied!'); }
      else showToast('Share from your browser menu');
    } catch (e) {}
  });

  // Checkout modal
  const checkoutModal = document.getElementById('checkoutModal');
  const custName = document.getElementById('custName');
  const custPhone = document.getElementById('custPhone');
  const custNote = document.getElementById('custNote');
  const savedCust = loadJson(STORE_KEY + ':cust', {});
  custName.value = savedCust.name || ''; custPhone.value = savedCust.phone || ''; custNote.value = savedCust.note || '';

  document.getElementById('openCheckout').addEventListener('click', () => {
    const sel = getSelected();
    if (!sel.count) return showToast(IS_SERVICE ? 'Select at least 1 service' : 'Add at least 1 item');
    document.getElementById('orderLines').innerHTML =
      sel.out.map(x => '<div class="order-line"><span>' + esc(x.name) + (IS_SERVICE ? '' : ' × ' + x.qty) + '</span><b>' + fmt(x.line) + '</b></div>').join('') +
      '<div class="order-total"><span>Total</span><span>' + fmt(sel.total) + '</span></div>';
    const upiBtn = document.getElementById('upiPayBtn');
    if (upiBtn && UPI_ID) {
      upiBtn.href = 'upi://pay?pa=' + encodeURIComponent(UPI_ID) + '&pn=' + encodeURIComponent(SHOP_NAME) + '&am=' + encodeURIComponent(String(sel.total)) + '&cu=INR&tn=' + encodeURIComponent(SHOP_NAME + (IS_SERVICE ? ' Booking' : ' Order'));
    }
    checkoutModal.classList.add('open');
  });
  const closeCheckout = () => checkoutModal.classList.remove('open');
  document.getElementById('closeCheckout').addEventListener('click', closeCheckout);
  document.getElementById('cancelCheckout').addEventListener('click', closeCheckout);

  document.getElementById('sendWaBtn').addEventListener('click', () => {
    const sel = getSelected();
    const cust = { name: custName.value.trim(), phone: custPhone.value.trim(), note: custNote.value.trim() };
    saveJson(STORE_KEY + ':cust', cust);
    const hist = loadJson(STORE_KEY + ':hist', []);
    hist.unshift({ date: new Date().toLocaleString(), total: sel.total, items: sel.out });
    saveJson(STORE_KEY + ':hist', hist.slice(0, 20));
    const lines = sel.out.map(x => '• ' + x.name + (IS_SERVICE ? '' : ' × ' + x.qty) + ' = ' + fmt(x.line));
    const parts = [IS_SERVICE ? 'Namaste ' + SHOP_NAME + ', I would like to book:' : 'Namaste ' + SHOP_NAME + ', I would like to order:', ...lines, 'Total: ' + fmt(sel.total)];
    if (cust.name) parts.push('Name: ' + cust.name);
    if (cust.phone) parts.push('Phone: ' + cust.phone);
    if (cust.note) parts.push((IS_SERVICE ? 'Time: ' : 'Address: ') + cust.note);
    window.open('https://wa.me/' + WA_PHONE + '?text=' + encodeURIComponent(parts.join('\\n')), '_blank', 'noopener');
    closeCheckout();
    showToast(IS_SERVICE ? 'Booking opened in WhatsApp!' : 'Order opened in WhatsApp!');
  });

  // Order / Booking history modal
  const histModal = document.getElementById('histModal');
  document.getElementById('histBtn').addEventListener('click', () => {
    const hist = loadJson(STORE_KEY + ':hist', []);
    document.getElementById('histList').innerHTML = hist.length
      ? hist.map(h => '<div class="hist-item"><div style="display:flex;justify-content:space-between"><b>' + fmt(h.total) + '</b><span style="color:var(--muted);font-size:12px">' + esc(h.date) + '</span></div><div style="color:var(--muted);margin-top:4px">' + h.items.map(x => esc(x.name) + (IS_SERVICE ? '' : ' ×' + x.qty)).join(', ') + '</div></div>').join('')
      : '<div class="empty">No ' + (IS_SERVICE ? 'bookings' : 'orders') + ' yet.</div>';
    histModal.classList.add('open');
  });
  document.getElementById('closeHist').addEventListener('click', () => histModal.classList.remove('open'));
  render();
</script>
</body>
</html>`;
  }

  const POSTER_FORMATS = [
    { key: 'square',     name: 'Instagram Post',    dim: '1080×1080', icon: '📸', w: 1080, h: 1080, layout: 'square' },
    { key: 'reel',       name: 'Instagram Reel',    dim: '1080×1920', icon: '🎬', w: 1080, h: 1920, layout: 'story' },
    { key: 'story',      name: 'WhatsApp Status',   dim: '1080×1920', icon: '💬', w: 1080, h: 1920, layout: 'story' },
    { key: 'yt_thumb',   name: 'YouTube Thumbnail', dim: '1280×720',  icon: '▶️', w: 1280, h: 720,  layout: 'banner' },
    { key: 'yt_banner',  name: 'YouTube Banner',    dim: '2560×1440', icon: '📺', w: 2560, h: 1440, layout: 'banner' },
    { key: 'fb_post',    name: 'Facebook Post',     dim: '1200×630',  icon: '📘', w: 1200, h: 630,  layout: 'banner' },
    { key: 'banner',     name: 'Web Banner',        dim: '1200×675',  icon: '🌐', w: 1200, h: 675,  layout: 'banner' },
    { key: 'a4_flyer',   name: 'A4 Flyer (Print)',  dim: '1240×1754', icon: '🖨️', w: 1240, h: 1754, layout: 'story' }
  ];

  const POSTER_STYLES = [
    { key: 'bold',  name: 'Bold Gradient' },
    { key: 'clean', name: 'Clean Printable' }
  ];

  function roundRectPath(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function wrapLines(ctx, text, maxW, maxLines) {
    const words = String(text || '').trim().split(/\s+/).filter(Boolean);
    if (!words.length) return [];
    const lines = [];
    let cur = words[0];
    for (let i = 1; i < words.length; i++) {
      const next = cur + ' ' + words[i];
      if (ctx.measureText(next).width <= maxW) cur = next;
      else {
        lines.push(cur);
        cur = words[i];
        if (lines.length === maxLines - 1) break;
      }
    }
    lines.push(cur);
    return lines.slice(0, maxLines);
  }

  function loadImageSafe(src) {
    return new Promise(resolve => {
      if (!src || typeof Image === 'undefined') return resolve(null);
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    });
  }

  async function renderPoster(canvas, cfg, opts) {
    if (!canvas || !canvas.getContext) return;
    const c = Object.assign(defaultConfig(), cfg || {});
    const o = Object.assign({ format: 'square', style: 'bold' }, opts || {});
    const fmt = POSTER_FORMATS.find(f => f.key === o.format) || POSTER_FORMATS[0];
    const layout = fmt.layout || (fmt.h > fmt.w * 1.2 ? 'story' : (fmt.w > fmt.h * 1.3 ? 'banner' : 'square'));
    const theme = THEMES.find(t => t.key === c.theme) || THEMES[0];
    const isBold = o.style !== 'clean';
    const isService = c.mode === 'service';
    canvas.width = fmt.w;
    canvas.height = fmt.h;
    const ctx = canvas.getContext('2d');
    // Scale logical canvas so high-res presets (e.g. 2560x1440 YouTube Banner) render razor-sharp
    const scaleFactor = fmt.w > 1600 ? fmt.w / 1280 : 1;
    const W = fmt.w / scaleFactor;
    const H = fmt.h / scaleFactor;
    if (scaleFactor !== 1) ctx.scale(scaleFactor, scaleFactor);
    const pad = Math.round(Math.min(W, H) * 0.065);
    const font = '"Plus Jakarta Sans","Inter",system-ui,-apple-system,"Noto Sans Devanagari",sans-serif';

    // Background
    if (isBold) {
      const g = ctx.createLinearGradient(0, 0, W, H);
      g.addColorStop(0, theme.primary);
      g.addColorStop(1, theme.primaryDark);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      // Soft decorative circles
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.beginPath(); ctx.arc(W * 0.92, H * 0.08, Math.min(W, H) * 0.28, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(W * 0.06, H * 0.94, Math.min(W, H) * 0.24, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, W, H);
      // Top accent bar & clean outer frame
      ctx.fillStyle = theme.primary;
      ctx.fillRect(0, 0, W, 18);
      ctx.strokeStyle = theme.primary;
      ctx.lineWidth = 6;
      roundRectPath(ctx, 22, 34, W - 44, H - 56, 26);
      ctx.stroke();
    }

    const ink = isBold ? '#ffffff' : '#0f172a';
    const muted = isBold ? 'rgba(255,255,255,0.86)' : '#475569';
    const cardBg = isBold ? 'rgba(255,255,255,0.14)' : theme.soft;
    const cardStroke = isBold ? 'rgba(255,255,255,0.22)' : 'rgba(15,23,42,0.08)';
    let y = pad + (isBold ? 0 : 12);

    // Top badge
    const badgeText = isService ? '✨ SERVICES & BOOKING' : '🛍️ SPECIAL STORE OFFER';
    ctx.font = `700 ${layout === 'banner' ? 20 : 24}px ${font}`;
    const bw = ctx.measureText(badgeText).width + 44;
    ctx.fillStyle = isBold ? 'rgba(255,255,255,0.2)' : theme.soft;
    roundRectPath(ctx, pad, y, bw, 46, 999);
    ctx.fill();
    ctx.fillStyle = isBold ? '#ffffff' : theme.primary;
    ctx.textBaseline = 'middle';
    ctx.fillText(badgeText, pad + 22, y + 23);
    y += 74;

    // Shop Name
    const shopName = String(c.shopName || (isService ? 'My Service Shop' : 'My Online Shop')).trim();
    const titleSize = layout === 'banner' ? 54 : layout === 'story' ? 76 : 66;
    ctx.font = `800 ${titleSize}px ${font}`;
    ctx.fillStyle = ink;
    ctx.textBaseline = 'top';
    const titleLines = wrapLines(ctx, shopName, W - pad * 2, 2);
    titleLines.forEach(line => { ctx.fillText(line, pad, y); y += titleSize * 1.12; });

    // Tagline
    const tagline = String(c.tagline || (isService ? 'Book your appointment directly on WhatsApp' : 'Fresh stock & best prices every day')).trim();
    const tagSize = layout === 'banner' ? 26 : 31;
    ctx.font = `500 ${tagSize}px ${font}`;
    ctx.fillStyle = muted;
    wrapLines(ctx, tagline, W - pad * 2, 2).forEach(line => { ctx.fillText(line, pad, y + 4); y += tagSize * 1.3; });
    y += 18;

    // Offer banner pill
    if (c.offer && String(c.offer).trim()) {
      const offerText = '🎉 ' + String(c.offer).trim();
      const offerSize = layout === 'banner' ? 24 : 28;
      ctx.font = `700 ${offerSize}px ${font}`;
      const oLines = wrapLines(ctx, offerText, W - pad * 2 - 48, 2);
      const oh = Math.max(58, oLines.length * (offerSize * 1.35) + 26);
      ctx.fillStyle = isBold ? '#ffffff' : theme.primary;
      roundRectPath(ctx, pad, y, W - pad * 2, oh, 18);
      ctx.fill();
      ctx.fillStyle = isBold ? theme.primaryDark : '#ffffff';
      ctx.textBaseline = 'middle';
      oLines.forEach((ln, idx) => {
        const ly = y + (oh / 2) + (idx - (oLines.length - 1) / 2) * (offerSize * 1.25);
        ctx.fillText(ln, pad + 24, ly);
      });
      y += oh + 24;
    }

    // Reserve footer height
    const footerH = layout === 'banner' ? 112 : 168;
    const availH = H - pad - footerH - y;
    const photoSrc = Array.isArray(c.photos) && c.photos[0] ? c.photos[0] : '';
    const photoImg = await loadImageSafe(photoSrc);
    const items = (Array.isArray(c.items) ? c.items : []).filter(it => it && String(it.name || '').trim()).slice(0, layout === 'banner' ? 4 : layout === 'story' ? 6 : 4);

    // Optional photo + items layout
    const isBanner = layout === 'banner';
    const contentW = W - pad * 2;
    let itemsX = pad, itemsW = contentW, itemsY = y;

    if (photoImg && availH > 180) {
      if (isBanner) {
        const pw = Math.round(contentW * 0.36);
        ctx.save();
        roundRectPath(ctx, pad, y, pw, availH - 12, 22);
        ctx.clip();
        const scale = Math.max(pw / photoImg.width, (availH - 12) / photoImg.height);
        ctx.drawImage(photoImg, pad + (pw - photoImg.width * scale) / 2, y + (availH - 12 - photoImg.height * scale) / 2, photoImg.width * scale, photoImg.height * scale);
        ctx.restore();
        itemsX = pad + pw + 24;
        itemsW = contentW - pw - 24;
      } else {
        const ph = Math.min(layout === 'story' ? 420 : 250, Math.round(availH * 0.44));
        ctx.save();
        roundRectPath(ctx, pad, y, contentW, ph, 24);
        ctx.clip();
        const scale = Math.max(contentW / photoImg.width, ph / photoImg.height);
        ctx.drawImage(photoImg, pad + (contentW - photoImg.width * scale) / 2, y + (ph - photoImg.height * scale) / 2, photoImg.width * scale, photoImg.height * scale);
        ctx.restore();
        itemsY = y + ph + 24;
      }
    }

    // Items / Services list
    if (items.length && itemsY < H - footerH - pad - 40) {
      const remH = Math.max(90, H - footerH - pad - itemsY);
      const cols = isBanner || (items.length <= 2) ? 1 : 2;
      const rows = Math.ceil(items.length / cols);
      const gap = 16;
      const cellW = (itemsW - gap * (cols - 1)) / cols;
      const cellH = Math.min(isBanner ? 74 : 112, Math.max(58, (remH - gap * (rows - 1)) / rows));

      items.forEach((it, idx) => {
        const col = idx % cols;
        const row = Math.floor(idx / cols);
        const cx = itemsX + col * (cellW + gap);
        const cy = itemsY + row * (cellH + gap);
        if (cy + cellH > H - footerH - pad + 4) return;
        ctx.fillStyle = cardBg;
        ctx.strokeStyle = cardStroke;
        ctx.lineWidth = 2;
        roundRectPath(ctx, cx, cy, cellW, cellH, 16);
        ctx.fill();
        ctx.stroke();

        const ico = String(it.icon || (isService ? '✂️' : '🛍️'));
        ctx.font = `${isBanner ? 28 : 34}px ${font}`;
        ctx.textBaseline = 'middle';
        ctx.fillText(ico, cx + 18, cy + cellH / 2);

        const priceStr = '₹' + Number(it.price || 0).toLocaleString('en-IN');
        ctx.font = `800 ${isBanner ? 22 : 26}px ${font}`;
        const pwText = ctx.measureText(priceStr).width;
        ctx.fillStyle = isBold ? '#ffffff' : theme.primary;
        ctx.fillText(priceStr, cx + cellW - pwText - 18, cy + cellH / 2);

        ctx.font = `700 ${isBanner ? 21 : 25}px ${font}`;
        ctx.fillStyle = ink;
        const maxNameW = Math.max(40, cellW - 76 - pwText - 26);
        let nm = String(it.name || '').trim();
        while (nm.length > 3 && ctx.measureText(nm).width > maxNameW) nm = nm.slice(0, -1);
        if (nm !== String(it.name || '').trim()) nm = nm.trim() + '…';
        ctx.fillText(nm, cx + 66, cy + cellH / 2);
      });
    }

    // Footer Contact Card
    const fy = H - pad - footerH + (isBold ? 0 : -6);
    ctx.fillStyle = isBold ? 'rgba(0,0,0,0.22)' : theme.soft;
    roundRectPath(ctx, pad, fy, contentW, footerH, 22);
    ctx.fill();

    const phone = String(c.phone || '').trim();
    const addr = String(c.address || '').trim();
    const hours = String(c.hours || '').trim();
    const upi = String(c.upiId || '').trim();

    ctx.textBaseline = 'top';
    let fyCur = fy + (isBanner ? 18 : 24);
    ctx.font = `800 ${isBanner ? 26 : 32}px ${font}`;
    ctx.fillStyle = isBold ? '#ffffff' : theme.primary;
    const line1 = phone ? `📞 Call / WhatsApp: ${phone}` : (isService ? '✨ Book on WhatsApp today!' : '🛍️ Order on WhatsApp today!');
    ctx.fillText(line1, pad + 24, fyCur);
    fyCur += isBanner ? 36 : 44;

    ctx.font = `500 ${isBanner ? 20 : 24}px ${font}`;
    ctx.fillStyle = muted;
    const line2Parts = [];
    if (addr) line2Parts.push('📍 ' + addr);
    if (hours) line2Parts.push('🕒 ' + hours);
    const line2 = line2Parts.join('  ·  ') || 'Visit us today!';
    ctx.fillText(wrapLines(ctx, line2, contentW - 48, 1)[0] || '', pad + 24, fyCur);
    if (!isBanner && upi) {
      fyCur += 36;
      ctx.font = `600 22px ${font}`;
      ctx.fillStyle = isBold ? '#ffffff' : '#0f172a';
      ctx.fillText(`💳 UPI Accepted: ${upi}`, pad + 24, fyCur);
    }

    // Shiny Kaamsetu logo corner badge (top-right)
    const logoImg = await loadImageSafe('assets/img/kaamsetu-mark.png');
    if (logoImg) {
      const sz = isBanner ? 64 : (fmt.key === 'story' ? 84 : 76);
      const lx = W - pad - sz;
      const ly = pad + (isBold ? -8 : 6);
      const cx = lx + sz / 2;
      const cy = ly + sz / 2;

      // Soft radial shine halo in the corner
      ctx.save();
      const glow = ctx.createRadialGradient(cx, cy, sz * 0.25, cx, cy, sz * 1.15);
      glow.addColorStop(0, isBold ? 'rgba(255,255,255,0.55)' : 'rgba(16,185,129,0.28)');
      glow.addColorStop(0.55, isBold ? 'rgba(255,255,255,0.16)' : 'rgba(16,185,129,0.08)');
      glow.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cx, cy, sz * 1.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Glossy rounded badge with metallic ring
      ctx.save();
      ctx.shadowColor = isBold ? 'rgba(15,23,42,0.28)' : 'rgba(15,23,42,0.14)';
      ctx.shadowBlur = 18;
      ctx.shadowOffsetY = 6;
      ctx.fillStyle = '#ffffff';
      roundRectPath(ctx, lx, ly, sz, sz, Math.round(sz * 0.28));
      ctx.fill();
      ctx.restore();

      // Draw logo centered inside badge
      const innerPad = Math.round(sz * 0.14);
      const maxDim = sz - innerPad * 2;
      const ratio = Math.min(maxDim / logoImg.width, maxDim / logoImg.height);
      const dw = logoImg.width * ratio;
      const dh = logoImg.height * ratio;
      ctx.save();
      roundRectPath(ctx, lx, ly, sz, sz, Math.round(sz * 0.28));
      ctx.clip();
      ctx.drawImage(logoImg, cx - dw / 2, cy - dh / 2, dw, dh);

      // Diagonal glossy sheen across the corner badge
      const sheen = ctx.createLinearGradient(lx, ly, lx + sz, ly + sz);
      sheen.addColorStop(0, 'rgba(255,255,255,0.45)');
      sheen.addColorStop(0.45, 'rgba(255,255,255,0.06)');
      sheen.addColorStop(0.55, 'rgba(255,255,255,0)');
      sheen.addColorStop(1, 'rgba(255,255,255,0.18)');
      ctx.fillStyle = sheen;
      ctx.fillRect(lx, ly, sz, sz);
      ctx.restore();

      // Crisp metallic sheen border
      const ring = ctx.createLinearGradient(lx, ly, lx + sz, ly + sz);
      ring.addColorStop(0, '#ffffff');
      ring.addColorStop(0.5, isBold ? 'rgba(255,255,255,0.45)' : theme.accent);
      ring.addColorStop(1, '#ffffff');
      ctx.strokeStyle = ring;
      ctx.lineWidth = 3;
      roundRectPath(ctx, lx, ly, sz, sz, Math.round(sz * 0.28));
      ctx.stroke();

      // Tiny corner sparkle star
      const sx = lx + sz - 4;
      const sy = ly + 4;
      ctx.save();
      ctx.fillStyle = '#ffffff';
      ctx.shadowColor = 'rgba(255,255,255,0.9)';
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.moveTo(sx, sy - 10); ctx.lineTo(sx + 2.8, sy - 2.8);
      ctx.lineTo(sx + 10, sy); ctx.lineTo(sx + 2.8, sy + 2.8);
      ctx.lineTo(sx, sy + 10); ctx.lineTo(sx - 2.8, sy + 2.8);
      ctx.lineTo(sx - 10, sy); ctx.lineTo(sx - 2.8, sy - 2.8);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  const api = { THEMES, UI_STYLES, SELL_ICONS, SERV_ICONS, POSTER_FORMATS, POSTER_STYLES, defaultConfig, sampleConfig, generateAppHtml, renderPoster };
  root.KS_BUILDER = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
