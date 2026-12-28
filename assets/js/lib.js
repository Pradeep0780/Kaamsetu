/* KAAMSETU — shared pure helpers (no DOM access).
   Single source of truth for logic used by the app and by the unit tests.
   UMD: available as window.KAAMSETU_LIB in the browser, module.exports in Node. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.KAAMSETU_LIB = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // Whole-rupee display. Internal arithmetic is NOT rounded — this is display only.
  const money = n => '₹' + Math.round(Number(n) || 0).toLocaleString('en-IN');

  const sum = (arr, k) => (arr || []).reduce((s, x) => s + (Number(x && x[k]) || 0), 0);
  const loanOut = l => (Number(l && l.amount) || 0) - sum((l && l.repayments) || [], 'amount');
  const inM = (x, k) => String((x && x.date) || '').slice(0, 7) === k;
  // Display locale for dates/months. Hindi UI (ks:lang=hi) renders months in Hindi;
  // guarded so Node tests and non-browser contexts fall back to en-IN.
  const locale = () => {
    try { if (typeof localStorage !== 'undefined' && localStorage.getItem('ks:lang') === 'hi') return 'hi-IN'; } catch (e) { /* private mode */ }
    return 'en-IN';
  };

  // All 'YYYY-MM' helpers build *local* dates to avoid UTC-parse timezone shifts.
  const shiftMonth = (key, n) => {
    const [y, m] = String(key).split('-').map(Number);
    if (!y || !m) return key;
    const d = new Date(y, m - 1 + n, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  };
  const monthName = k => { const [y, m] = String(k).split('-').map(Number); const d = new Date(y, m - 1, 1); return d.toLocaleDateString(locale(), { month: 'long', year: 'numeric' }); };
  const shortMonth = k => { const [y, m] = String(k).split('-').map(Number); const d = new Date(y, m - 1, 1); return d.toLocaleDateString(locale(), { month: 'short' }); };

  const groupBy = (arr, key) => {
    const m = {};
    (arr || []).forEach(x => { const k = x[key] || 'General'; m[k] = (m[k] || 0) + (Number(x.amount) || 0); });
    return Object.entries(m).map(([name, total]) => ({ name, total })).sort((a, b) => b.total - a.total);
  };

  // Per-month roll-up used by every dashboard view.
  function computeStats(D, k) {
    D = D || {};
    const sales = (D.sales || []).filter(x => inM(x, k));
    const exp = (D.expenses || []).filter(x => inM(x, k));
    const inv = (D.investments || []).filter(x => inM(x, k));
    const lendNew = (D.loans || []).filter(l => l.kind === 'lend' && inM(l, k));
    const collected = sum((D.loans || []).filter(l => l.kind === 'lend').flatMap(l => (l.repayments || []).filter(r => inM(r, k))), 'amount');
    const revenue = sum(sales, 'amount');
    const profit = revenue - sum(sales, 'cost');
    const loss = sum(exp, 'amount');
    return { sales, exp, inv, lendNew, revenue, profit, loss, net: profit - loss, invest: sum(inv, 'amount'), lend: sum(lendNew, 'amount'), collected };
  }

  // Badge text/class comparing the current period against the previous one.
  function change(cur, prev, prevKey, mode) {
    if (cur === prev) return { txt: `Same as ${shortMonth(prevKey)}`, cls: 'b-gray' };
    if (prev === 0) {
      // No previous baseline — color the badge by whether the new value is favorable.
      const favorable = mode === 'neutral' ? null : (mode === 'up' ? cur > 0 : cur < 0);
      return { txt: `New vs ${shortMonth(prevKey)}`, cls: mode === 'neutral' ? 'b-info' : (favorable ? 'b-good' : 'b-bad') };
    }
    const pct = Math.abs((cur - prev) / Math.abs(prev) * 100).toFixed(0);
    const up = cur > prev;
    const cls = mode === 'neutral' ? 'b-info' : ((up && mode === 'up') || (!up && mode === 'down') ? 'b-good' : 'b-bad');
    return { txt: `${up ? '▲' : '▼'} ${pct}% vs ${shortMonth(prevKey)}`, cls };
  }

  // Billing helpers (pure, unit-tested).
  // Line items: [{ name, qty, rate }] — amount is qty × rate; discount is a flat ₹ amount.
  function billTotals(items, discount) {
    const subtotal = (items || []).reduce((sum, it) => {
      const q = Number(it && it.qty) || 0, r = Number(it && it.rate) || 0;
      return sum + q * r;
    }, 0);
    const disc = Math.max(0, Number(discount) || 0);
    return { subtotal, discount: disc, total: Math.max(0, subtotal - disc) };
  }

  // Next invoice number from existing bills: INV-0001, INV-0002, … (max suffix + 1)
  function nextBillNumber(bills, prefix) {
    prefix = prefix || 'INV-';
    let max = 0;
    (bills || []).forEach(b => {
      const m = /(\d+)$/.exec(String((b && b.number) || ''));
      if (m) max = Math.max(max, parseInt(m[1], 10) || 0);
    });
    return prefix + String(max + 1).padStart(4, '0');
  }

  // Diff two id-keyed arrays via a serializer. Returns { changed, removed }:
  // changed = rows to upsert (new or edited), removed = ids gone from `after`.
  function diffById(serialize, beforeArr, afterArr) {
    beforeArr = beforeArr || [];
    afterArr = afterArr || [];
    const before = new Map(beforeArr.map(x => [x.id, serialize(x)]));
    const changed = afterArr.filter(x => before.get(x.id) !== serialize(x));
    const keep = new Set(afterArr.map(x => x.id));
    const removed = beforeArr.filter(x => !keep.has(x.id)).map(x => x.id);
    return { changed, removed };
  }

  // Pure-JS SHA-256 (RFC 6234). Used when crypto.subtle is unavailable
  // (plain-http origins) and by the unit tests (known-answer vectors).
  function sha256(message) {
    const H = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
    const K = new Uint32Array([
      0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
      0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
      0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
      0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
      0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
      0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
      0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
      0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
    ]);
    const utf8 = unescape(encodeURIComponent(message));
    const bytes = new Uint8Array(((utf8.length + 1 + 8 + 63) & ~63));
    for (let i = 0; i < utf8.length; i++) bytes[i] = utf8.charCodeAt(i);
    bytes[utf8.length] = 0x80;
    // 64-bit big-endian bit length. Split into high/low 32 bits — plain
    // `>>> (i * 8)` wraps the shift amount mod 32 and corrupts the high bytes.
    const bitLenLo = (utf8.length * 8) >>> 0;
    const bitLenHi = Math.floor(utf8.length / 0x20000000);
    for (let i = 0; i < 4; i++) {
      bytes[bytes.length - 1 - i] = (bitLenLo >>> (i * 8)) & 0xff;
      bytes[bytes.length - 5 - i] = (bitLenHi >>> (i * 8)) & 0xff;
    }
    const w = new Uint32Array(64);
    const rotr = (x, n) => (x >>> n) | (x << (32 - n));
    for (let off = 0; off < bytes.length; off += 64) {
      for (let i = 0; i < 16; i++) {
        w[i] = (bytes[off + i * 4] << 24) | (bytes[off + i * 4 + 1] << 16) | (bytes[off + i * 4 + 2] << 8) | bytes[off + i * 4 + 3];
      }
      for (let i = 16; i < 64; i++) {
        const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
        const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
      }
      let [a, b, c, d, e, f, g, h] = H;
      for (let i = 0; i < 64; i++) {
        const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
        const ch = (e & f) ^ (~e & g);
        const t1 = (h + S1 + ch + K[i] + w[i]) | 0;
        const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const t2 = (S0 + maj) | 0;
        h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
      }
      H[0] = (H[0] + a) | 0; H[1] = (H[1] + b) | 0; H[2] = (H[2] + c) | 0; H[3] = (H[3] + d) | 0;
      H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + g) | 0; H[7] = (H[7] + h) | 0;
    }
    return Array.from(H).map(x => (x >>> 0).toString(16).padStart(8, '0')).join('');
  }

  return { esc, money, sum, loanOut, inM, shiftMonth, monthName, shortMonth, groupBy, computeStats, change, diffById, sha256, locale, billTotals, nextBillNumber };
});
