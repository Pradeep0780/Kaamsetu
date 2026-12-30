/* KAAMSETU Shop App Builder — turns any shop's photos, items/services & chosen UI theme into a standalone HTML mini-app */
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
      address: '',
      hours: '9:00 AM – 9:00 PM',
      theme: 'emerald',
      uiStyle: 'modern',
      features: '', // comma-separated highlights for service shops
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
    const shop = escHtml(c.shopName || (isService ? 'My Service Shop' : 'My Online Shop'));
    const tagline = escHtml(c.tagline || (isService ? 'Book your appointment directly on WhatsApp' : 'Browse items & order directly on WhatsApp'));
    const phoneDigits = String(c.phone || '').replace(/\D+/g, '');
    const waPhone = phoneDigits ? (phoneDigits.length === 10 ? '91' + phoneDigits : phoneDigits) : '';
    const features = String(c.features || '')
      .split(',')
      .map(s => s.trim())
      .filter(Boolean);
    const photos = Array.isArray(c.photos) ? c.photos.filter(Boolean) : [];
    const items = Array.isArray(c.items) ? c.items.filter(it => it && String(it.name || '').trim()) : [];
    const radius = style === 'bold' ? '20px' : style === 'classic' ? '6px' : '14px';
    const cardBorder = style === 'classic' ? '1.5px solid #cbd5e1' : '1px solid #e2e8f0';
    const cardShadow = style === 'classic' ? 'none' : '0 8px 24px rgba(15,23,42,.06)';
    const heroBg = style === 'bold'
      ? `linear-gradient(135deg, ${theme.primary} 0%, ${theme.primaryDark} 100%)`
      : style === 'classic'
        ? '#ffffff'
        : `linear-gradient(180deg, ${theme.soft} 0%, #ffffff 100%)`;
    const heroInk = style === 'bold' ? '#ffffff' : '#0f172a';
    const heroSub = style === 'bold' ? 'rgba(255,255,255,.88)' : '#475569';
    const safeItemsJson = JSON.stringify(items.map(it => ({
      name: String(it.name || '').trim(),
      price: Math.max(0, Number(it.price) || 0),
      meta: String(it.meta || '').trim(),
      icon: String(it.icon || (isService ? '✂️' : '🛍️'))
    }))).replace(/</g, '\\u003c');

    const favEmoji = isService ? '✂️' : '🛍️';
    return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${shop}</title>
<meta name="description" content="${tagline}">
<meta name="theme-color" content="${theme.primary}">
<meta property="og:title" content="${shop}">
<meta property="og:description" content="${tagline}">
<meta property="og:type" content="website">
<link rel="icon" href="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><text y='.9em' font-size='90'>${favEmoji}</text></svg>">
<style>
  *{box-sizing:border-box}
  body{margin:0;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;background:#f8fafc;color:#0f172a;line-height:1.45;padding-bottom:88px}
  .wrap{max-width:860px;margin:0 auto;padding:16px}
  .hero{background:${heroBg};color:${heroInk};border:${cardBorder};border-radius:${radius};padding:24px 20px;box-shadow:${cardShadow};margin-bottom:18px}
  .hero-top{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
  .badge{display:inline-flex;align-items:center;gap:6px;padding:4px 10px;border-radius:999px;font-size:12px;font-weight:700;background:${style === 'bold' ? 'rgba(255,255,255,.2)' : theme.soft};color:${style === 'bold' ? '#fff' : theme.primary}}
  h1{margin:10px 0 6px;font-size:clamp(24px,5vw,34px);letter-spacing:-.02em}
  .sub{margin:0;color:${heroSub};font-size:15px;max-width:560px}
  .meta{margin-top:14px;display:flex;flex-wrap:wrap;gap:10px 18px;font-size:13px;color:${heroSub}}
  .gallery{display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:10px;margin-bottom:18px}
  .gallery img{width:100%;height:130px;object-fit:cover;border-radius:${radius};border:${cardBorder};background:#fff}
  .feats{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:18px}
  .feat{background:#fff;border:${cardBorder};border-radius:999px;padding:6px 12px;font-size:13px;font-weight:600;color:#334155}
  .sec-title{font-size:18px;margin:0 0 12px;display:flex;align-items:center;justify-content:space-between}
  .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:12px}
  .card{background:#fff;border:${cardBorder};border-radius:${radius};padding:14px;box-shadow:${cardShadow};display:flex;flex-direction:column;gap:10px}
  .card-top{display:flex;align-items:flex-start;gap:10px}
  .ico{width:42px;height:42px;flex:0 0 42px;border-radius:12px;background:${theme.soft};display:grid;place-items:center;font-size:22px}
  .name{font-weight:700;font-size:15px}
  .item-meta{font-size:12px;color:#64748b;margin-top:2px}
  .card-foot{display:flex;align-items:center;justify-content:space-between;margin-top:auto}
  .price{font-size:17px;font-weight:800;color:${theme.primary}}
  .btn{border:none;cursor:pointer;font:inherit;font-weight:700;font-size:13px;padding:8px 14px;border-radius:${style === 'bold' ? '999px' : '10px'};background:${theme.primary};color:#fff;transition:transform .12s ease,opacity .12s ease}
  .btn:hover{opacity:.92}
  .btn:active{transform:scale(.97)}
  .btn-soft{background:${theme.soft};color:${theme.primary}}
  .qty-box{display:inline-flex;align-items:center;gap:6px;background:${theme.soft};border-radius:${style === 'bold' ? '999px' : '10px'};padding:3px 6px}
  .qty-box button{border:none;background:${theme.primary};color:#fff;width:24px;height:24px;border-radius:999px;font-weight:800;cursor:pointer}
  .qty-box span{min-width:18px;text-align:center;font-weight:700;color:${theme.primary}}
  .bar{position:fixed;left:0;right:0;bottom:0;background:#fff;border-top:1px solid #e2e8f0;padding:12px 16px;box-shadow:0 -8px 24px rgba(15,23,42,.08)}
  .bar-in{max-width:860px;margin:0 auto;display:flex;align-items:center;justify-content:space-between;gap:12px}
  .bar-sum b{font-size:17px;color:${theme.primary}}
  .empty{padding:24px;text-align:center;background:#fff;border:${cardBorder};border-radius:${radius};color:#64748b}
  footer{text-align:center;font-size:12px;color:#94a3b8;margin-top:24px}
</style>
</head>
<body>
<div class="wrap">
  <header class="hero">
    <div class="hero-top">
      <span class="badge">${isService ? '✨ Services & Booking' : '🛍️ Online Store'}</span>
      ${c.hours ? `<span class="badge">🕒 ${escHtml(c.hours)}</span>` : ''}
    </div>
    <h1>${shop}</h1>
    <p class="sub">${tagline}</p>
    <div class="meta">
      ${c.address ? `<span>📍 ${escHtml(c.address)}</span>` : ''}
      ${c.phone ? `<span>📞 ${escHtml(c.phone)}</span>` : ''}
    </div>
  </header>

  ${photos.length ? `<div class="gallery">${photos.map(src => `<img src="${src}" alt="${shop}">`).join('')}</div>` : ''}

  ${features.length ? `<div class="feats">${features.map(f => `<span class="feat">✓ ${escHtml(f)}</span>`).join('')}</div>` : ''}

  <h2 class="sec-title"><span>${isService ? 'Our Services' : 'Products'}</span><span style="font-size:13px;color:#64748b;font-weight:600">${items.length} available</span></h2>
  <div id="catalog" class="grid"></div>
  ${items.length ? '' : `<div class="empty">No ${isService ? 'services' : 'products'} added yet.</div>`}
  <footer>Powered by KAAMSETU</footer>
</div>

<div class="bar">
  <div class="bar-in">
    <div class="bar-sum" id="barSummary"><span style="font-size:13px;color:#64748b">${isService ? 'Select services to book' : 'Add items to order'}</span></div>
    <button class="btn" id="waBtn" type="button">${isService ? 'Book on WhatsApp' : 'Order on WhatsApp'}</button>
  </div>
</div>

<script>
  const SHOP_NAME = ${JSON.stringify(c.shopName || 'My Shop').replace(/</g, '\\u003c')};
  const WA_PHONE = ${JSON.stringify(waPhone)};
  const IS_SERVICE = ${isService ? 'true' : 'false'};
  const ITEMS = ${safeItemsJson};
  const CART = {};
  const catalog = document.getElementById('catalog');
  const barSummary = document.getElementById('barSummary');
  const waBtn = document.getElementById('waBtn');
  const fmt = n => '₹' + Number(n || 0).toLocaleString('en-IN');

  function render() {
    catalog.innerHTML = ITEMS.map((it, i) => {
      const q = CART[i] || 0;
      const action = IS_SERVICE
        ? '<button class="btn ' + (q ? '' : 'btn-soft') + '" onclick="toggle(' + i + ')">' + (q ? 'Selected ✓' : 'Book') + '</button>'
        : (q
            ? '<div class="qty-box"><button onclick="chg(' + i + ',-1)">−</button><span>' + q + '</span><button onclick="chg(' + i + ',1)">+</button></div>'
            : '<button class="btn btn-soft" onclick="chg(' + i + ',1)">+ Add</button>');
      return '<div class="card">' +
        '<div class="card-top"><div class="ico">' + it.icon + '</div><div><div class="name">' + it.name.replace(/</g,'&lt;') + '</div>' + (it.meta ? '<div class="item-meta">' + it.meta.replace(/</g,'&lt;') + '</div>' : '') + '</div></div>' +
        '<div class="card-foot"><div class="price">' + fmt(it.price) + '</div>' + action + '</div>' +
      '</div>';
    }).join('');
    let count = 0, total = 0;
    Object.keys(CART).forEach(k => { const q = CART[k]; if (q > 0) { count += q; total += q * ITEMS[k].price; } });
    barSummary.innerHTML = count
      ? '<div style="font-size:12px;color:#64748b">' + count + (IS_SERVICE ? ' service(s)' : ' item(s)') + '</div><b>' + fmt(total) + '</b>'
      : '<span style="font-size:13px;color:#64748b">' + (IS_SERVICE ? 'Select services to book' : 'Add items to order') + '</span>';
  }
  window.chg = function (i, d) { CART[i] = Math.max(0, (CART[i] || 0) + d); render(); };
  window.toggle = function (i) { CART[i] = CART[i] ? 0 : 1; render(); };
  waBtn.addEventListener('click', function () {
    const lines = [];
    let total = 0;
    Object.keys(CART).forEach(k => {
      const q = CART[k];
      if (!q) return;
      const it = ITEMS[k];
      total += q * it.price;
      lines.push('• ' + it.name + (IS_SERVICE ? '' : ' × ' + q) + ' = ' + fmt(q * it.price));
    });
    const head = IS_SERVICE
      ? 'Namaste ' + SHOP_NAME + ', I would like to book:'
      : 'Namaste ' + SHOP_NAME + ', I would like to order:';
    const msg = lines.length
      ? head + '\\n' + lines.join('\\n') + '\\nTotal: ' + fmt(total)
      : 'Namaste ' + SHOP_NAME + ', I visited your app and want to know more.';
    const url = 'https://wa.me/' + WA_PHONE + '?text=' + encodeURIComponent(msg);
    window.open(url, '_blank', 'noopener');
  });
  render();
</script>
</body>
</html>`;
  }

  const api = { THEMES, UI_STYLES, SELL_ICONS, SERV_ICONS, defaultConfig, sampleConfig, generateAppHtml };
  root.KS_BUILDER = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
