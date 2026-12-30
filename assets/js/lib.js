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

  // Bill math with optional GST (CGST + SGST split equally).
  // Kept separate from billTotals so existing callers & tests remain unchanged.
  function billTotalsWithGst(items, discount, gstPct) {
    const base = billTotals(items, discount);
    const rate = Math.max(0, Math.min(100, Number(gstPct) || 0));
    const gst = rate > 0 ? Math.round(base.total * rate) / 100 : 0;
    const cgst = Math.round(gst * 50) / 100;
    const sgst = Math.round((gst - cgst) * 100) / 100;
    return { subtotal: base.subtotal, discount: base.discount, taxable: base.total, gstPct: rate, gst, cgst, sgst, total: base.total + gst };
  }

  // Credit / loan portfolio summary relative to `todayStr` ('YYYY-MM-DD').
  function loanSummary(loans, todayStr) {
    const list = loans || [];
    const t = String(todayStr || '');
    let outCustomers = 0, outSuppliers = 0, overdueCount = 0, overdueAmount = 0, dueSoonCount = 0, dueSoonAmount = 0;
    const plus7 = t ? (() => {
      const [y, m, d] = t.split('-').map(Number);
      if (!y || !m || !d) return '';
      const dt = new Date(y, m - 1, d + 7);
      return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
    })() : '';
    list.forEach(l => {
      if (!l) return;
      const out = Math.max(0, loanOut(l));
      if (out <= 0) return;
      if (l.kind === 'lend') {
        outCustomers += out;
        if (l.due && t && l.due < t) { overdueCount++; overdueAmount += out; }
        else if (l.due && t && plus7 && l.due <= plus7) { dueSoonCount++; dueSoonAmount += out; }
      } else if (l.kind === 'borrow') {
        outSuppliers += out;
        if (l.due && t && l.due <= (plus7 || t)) { dueSoonCount++; dueSoonAmount += out; }
      }
    });
    return { outCustomers, outSuppliers, overdueCount, overdueAmount, dueSoonCount, dueSoonAmount };
  }

  // Top-selling items aggregated by trimmed lower-case title.
  function topItems(sales, limit) {
    const n = Math.max(1, Number(limit) || 5);
    const map = {};
    (sales || []).forEach(s => {
      if (!s) return;
      const raw = String(s.title || 'Item').trim() || 'Item';
      const key = raw.toLowerCase();
      if (!map[key]) map[key] = { title: raw, revenue: 0, cost: 0, profit: 0, count: 0 };
      const amt = Number(s.amount) || 0;
      const cost = Number(s.cost) || 0;
      map[key].revenue += amt;
      map[key].cost += cost;
      map[key].profit += (amt - cost);
      map[key].count += 1;
    });
    return Object.values(map)
      .sort((a, b) => b.revenue - a.revenue || b.profit - a.profit)
      .slice(0, n);
  }

  // Plain-language, actionable shopkeeper insights for month `k`.
  function buildInsights(D, k, todayStr) {
    D = D || {};
    const cur = computeStats(D, k);
    const prevKey = shiftMonth(k, -1);
    const prev = computeStats(D, prevKey);
    const out = [];

    if (cur.sales.length === 0 && cur.exp.length === 0) {
      out.push({ tone: 'info', icon: '✦', title: 'Fresh month ready', text: 'Log your first sale or expense today to unlock profit margins and expense advice.' });
    } else {
      if (cur.net > 0) {
        const margin = cur.revenue > 0 ? Math.round((cur.net / cur.revenue) * 100) : 0;
        out.push({
          tone: 'good', icon: '▲',
          title: `Net profit of ${money(cur.net)} (${margin}% of sales)`,
          text: prev.net > 0 && cur.net > prev.net
            ? `Up ${money(cur.net - prev.net)} compared with ${shortMonth(prevKey)}. Keep this pace up!`
            : `After all expenses of ${money(cur.loss)}, your shop stayed profitable this month.`
        });
      } else if (cur.net < 0) {
        out.push({
          tone: 'bad', icon: '▼',
          title: `Net loss of ${money(Math.abs(cur.net))} this month`,
          text: `Expenses (${money(cur.loss)}) are higher than gross profit (${money(cur.profit)}). Review your top expense categories.`
        });
      }

      if (cur.loss > 0 && prev.loss > 0) {
        const diffPct = Math.round(((cur.loss - prev.loss) / prev.loss) * 100);
        if (diffPct >= 15) {
          out.push({
            tone: 'warn', icon: '!',
            title: `Expenses jumped ${diffPct}% vs ${shortMonth(prevKey)}`,
            text: `You spent ${money(cur.loss)} vs ${money(prev.loss)} last month. Check where the extra money went.`
          });
        } else if (diffPct <= -10) {
          out.push({
            tone: 'good', icon: '✓',
            title: `Expenses down ${Math.abs(diffPct)}% vs ${shortMonth(prevKey)}`,
            text: `Great control — you saved ${money(prev.loss - cur.loss)} compared with last month.`
          });
        }
      }

      const cats = groupBy(cur.exp, 'category');
      if (cats.length && cur.loss > 0) {
        const top = cats[0];
        const share = Math.round((top.total / cur.loss) * 100);
        if (share >= 40) {
          out.push({
            tone: 'info', icon: '◎',
            title: `${top.name} is ${share}% of all expenses`,
            text: `Your biggest cost this month is ${top.name} at ${money(top.total)}.`
          });
        }
      }

      if (cur.revenue > 0 && cur.profit / cur.revenue < 0.12) {
        out.push({
          tone: 'warn', icon: '%',
          title: 'Thin gross margin',
          text: `Gross margin is ${Math.round((cur.profit / cur.revenue) * 100)}% of sales. Double-check cost prices or focus on higher-margin items.`
        });
      }
    }

    const ls = loanSummary(D.loans, todayStr);
    if (ls.overdueCount > 0) {
      out.push({
        tone: 'bad', icon: '⏰',
        title: `${ls.overdueCount} overdue customer payment${ls.overdueCount === 1 ? '' : 's'} (${money(ls.overdueAmount)})`,
        text: 'Open Lend to send a polite WhatsApp reminder and recover pending credit faster.'
      });
    } else if (ls.outCustomers > 0) {
      out.push({
        tone: 'info', icon: '₹',
        title: `${money(ls.outCustomers)} pending with customers`,
        text: `No overdue accounts right now. ${money(cur.collected)} collected in ${shortMonth(k)}.`
      });
    }
    return out.slice(0, 4);
  }

  // Last N days daily revenue vs expense series ending on `endDate` ('YYYY-MM-DD').
  function dailyTrend(sales, expenses, days, endDate) {
    const count = Math.max(1, Number(days) || 14);
    const [y, m, d] = String(endDate || '').split('-').map(Number);
    const end = (y && m && d) ? new Date(y, m - 1, d) : new Date();
    const saleMap = {}, expMap = {};
    (sales || []).forEach(s => { if (s && s.date) saleMap[s.date] = (saleMap[s.date] || 0) + (Number(s.amount) || 0); });
    (expenses || []).forEach(e => { if (e && e.date) expMap[e.date] = (expMap[e.date] || 0) + (Number(e.amount) || 0); });
    const out = [];
    for (let i = count - 1; i >= 0; i--) {
      const dt = new Date(end.getFullYear(), end.getMonth(), end.getDate() - i);
      const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
      out.push({ date: key, label: String(dt.getDate()), revenue: saleMap[key] || 0, expense: expMap[key] || 0 });
    }
    return out;
  }

  // Case-insensitive search across selected object fields.
  function filterRows(rows, query, fields) {
    const q = String(query || '').trim().toLowerCase();
    if (!q) return rows || [];
    const cols = fields || [];
    return (rows || []).filter(r => r && cols.some(f => String(r[f] ?? '').toLowerCase().includes(q)));
  }

  // RFC-4180 CSV serialization with UTF-8 BOM support for Excel Hindi/₹ display.
  function csvCell(v) {
    const s = String(v ?? '');
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  }
  function csvExport(rows, headers) {
    const cols = headers || [];
    const lines = [cols.map(h => csvCell(h.label)).join(',')];
    (rows || []).forEach(r => {
      lines.push(cols.map(h => csvCell(typeof h.get === 'function' ? h.get(r) : (r && r[h.key]))).join(','));
    });
    return '\uFEFF' + lines.join('\r\n');
  }

  // Backup validation and deduplicating merge by `id`.
  function validateBackup(data) {
    if (!data || typeof data !== 'object' || Array.isArray(data)) return { ok: false, error: 'Backup file must be a JSON object.' };
    const keys = ['sales', 'expenses', 'investments', 'loans'];
    for (const k of keys) {
      if (data[k] !== undefined && !Array.isArray(data[k])) return { ok: false, error: `Invalid "${k}" list in backup.` };
    }
    if (data.bills !== undefined && !Array.isArray(data.bills)) return { ok: false, error: 'Invalid "bills" list in backup.' };
    const counts = {
      sales: (data.sales || []).length,
      expenses: (data.expenses || []).length,
      investments: (data.investments || []).length,
      loans: (data.loans || []).length,
      bills: (data.bills || []).length
    };
    return { ok: true, counts };
  }

  function mergeById(existing, incoming) {
    const seen = new Map();
    (existing || []).forEach(item => { if (item && item.id) seen.set(item.id, item); });
    let added = 0;
    (incoming || []).forEach(item => {
      if (!item || !item.id) return;
      if (!seen.has(item.id)) { seen.set(item.id, item); added++; }
    });
    return { rows: Array.from(seen.values()), added };
  }

  function mergeBackup(current, incoming) {
    current = current || {};
    incoming = incoming || {};
    const sales = mergeById(current.sales, incoming.sales);
    const expenses = mergeById(current.expenses, incoming.expenses);
    const investments = mergeById(current.investments, incoming.investments);
    const loans = mergeById(current.loans, incoming.loans);
    const bills = mergeById(current.bills, incoming.bills);
    return {
      data: { sales: sales.rows, expenses: expenses.rows, investments: investments.rows, loans: loans.rows },
      bills: bills.rows,
      added: sales.added + expenses.added + investments.added + loans.added + bills.added
    };
  }

  // Ready-to-send WhatsApp message texts (plain, polite, bilingual).
  function whatsappReminderText(shop, loan, outAmount, lang) {
    const s = String(shop || 'Our Shop').trim() || 'Our Shop';
    const p = String((loan && loan.party) || '').trim();
    const amt = money(Math.max(0, Number(outAmount) || 0));
    const due = loan && loan.due ? loan.due : '';
    if (lang === 'hi') {
      return `नमस्ते${p ? ' ' + p : ''}, ${s} की ओर से यह एक विनम्र रिमाइंडर है कि आपका ${amt} का बकाया भुगतान बाकी है${due ? ` (देय तारीख: ${due})` : ''}। कृपया सुविधा के अनुसार भुगतान कर दें। धन्यवाद!`;
    }
    return `Hello${p ? ' ' + p : ''}, this is a polite reminder from ${s} regarding your pending balance of ${amt}${due ? ` (due: ${due})` : ''}. Please clear it at your convenience. Thank you!`;
  }

  function whatsappBillText(shop, bill, lang) {
    const s = String(shop || 'Our Shop').trim() || 'Our Shop';
    const b = bill || {};
    const lines = (b.items || []).map(it => `• ${it.name} (${Number(it.qty)} × ${money(it.rate)}) = ${money((Number(it.qty) || 0) * (Number(it.rate) || 0))}`).join('\n');
    if (lang === 'hi') {
      return `*${s}*\nबिल नं.: ${b.number || ''}\nतारीख: ${b.date || ''}\n${lines}\n${b.discount ? `छूट: −${money(b.discount)}\n` : ''}${b.gst ? `GST (${b.gstPct}%): ${money(b.gst)}\n` : ''}*कुल रकम: ${money(b.total)}*\nधन्यवाद!`;
    }
    return `*${s}*\nBill No: ${b.number || ''}\nDate: ${b.date || ''}\n${lines}\n${b.discount ? `Discount: −${money(b.discount)}\n` : ''}${b.gst ? `GST (${b.gstPct}%): ${money(b.gst)}\n` : ''}*Total: ${money(b.total)}*\nThank you for your business!`;
  }

  // Aggregate unique customers & suppliers from loans and bills for the Parties view.
  function buildParties(loans, bills, todayStr) {
    const map = {};
    const ensure = (rawName, role) => {
      const name = String(rawName || '').trim();
      if (!name) return null;
      const key = name.toLowerCase();
      if (!map[key]) {
        map[key] = {
          name, role, phone: '', billed: 0, billCount: 0,
          lent: 0, borrowed: 0, repaidIn: 0, repaidOut: 0,
          receivable: 0, payable: 0, overdue: false
        };
      }
      if (role && map[key].role !== role) map[key].role = 'both';
      return map[key];
    };
    const t = String(todayStr || '');
    (loans || []).forEach(l => {
      if (!l) return;
      const role = l.kind === 'borrow' ? 'supplier' : 'customer';
      const p = ensure(l.party, role);
      if (!p) return;
      const amt = Number(l.amount) || 0;
      const rep = sum(l.repayments || [], 'amount');
      const out = Math.max(0, amt - rep);
      if (role === 'customer') {
        p.lent += amt; p.repaidIn += rep; p.receivable += out;
        if (out > 0 && l.due && t && l.due < t) p.overdue = true;
      } else {
        p.borrowed += amt; p.repaidOut += rep; p.payable += out;
      }
    });
    (bills || []).forEach(b => {
      if (!b || !b.customer) return;
      const cname = String(b.customer.name || '').trim();
      if (!cname || cname.toLowerCase() === 'walk-in' || cname.toLowerCase() === 'walk-in customer') return;
      const p = ensure(cname, 'customer');
      if (!p) return;
      if (!p.phone && b.customer.phone) p.phone = String(b.customer.phone).trim();
      p.billed += Number(b.total) || 0;
      p.billCount += 1;
    });
    return Object.values(map).sort((a, b) => (b.receivable + b.payable + b.billed) - (a.receivable + a.payable + a.billed));
  }

  // Daily closing register ("Today's Galla / Day Book") for a YYYY-MM-DD date.
  function todaySummary(D, dateStr) {
    D = D || {};
    const d = String(dateStr || '');
    const salesToday = (D.sales || []).filter(x => x && x.date === d);
    const expToday = (D.expenses || []).filter(x => x && x.date === d);
    const creditGiven = (D.loans || []).filter(l => l && l.kind === 'lend' && l.date === d);
    const collected = (D.loans || []).filter(l => l && l.kind === 'lend')
      .flatMap(l => (l.repayments || []).filter(r => r && r.date === d));
    const sales = sum(salesToday, 'amount');
    const expenses = sum(expToday, 'amount');
    const lent = sum(creditGiven, 'amount');
    const repaid = sum(collected, 'amount');
    return {
      sales,
      salesCount: salesToday.length,
      expenses,
      expensesCount: expToday.length,
      lent,
      repaid,
      netCash: sales + repaid - expenses - lent
    };
  }

  // Monthly profit goal progress relative to `todayStr` ('YYYY-MM-DD').
  function profitGoalProgress(netProfit, target, periodKey, todayStr) {
    const goal = Math.max(0, Number(target) || 0);
    const net = Number(netProfit) || 0;
    if (!(goal > 0)) return { hasGoal: false, goal: 0, net, pct: 0, remaining: 0, daysLeft: 0, perDay: 0 };
    const pct = Math.max(0, Math.min(100, Math.round((net / goal) * 100)));
    const remaining = Math.max(0, goal - net);
    const [py, pm] = String(periodKey || '').split('-').map(Number);
    const [ty, tm, td] = String(todayStr || '').split('-').map(Number);
    let daysLeft = 0;
    if (py && pm) {
      const daysInMonth = new Date(py, pm, 0).getDate();
      if (ty === py && tm === pm && td) daysLeft = Math.max(0, daysInMonth - td + 1);
      else if (ty && tm && (py > ty || (py === ty && pm > tm))) daysLeft = daysInMonth;
    }
    const perDay = daysLeft > 0 && remaining > 0 ? Math.ceil(remaining / daysLeft) : 0;
    return { hasGoal: true, goal, net, pct, remaining, daysLeft, perDay };
  }

  // Customer credit aging buckets: 0-30, 31-60, and 60+ days since loan date.
  function creditAging(loans, todayStr) {
    const buckets = { d0_30: 0, d31_60: 0, d60p: 0, total: 0 };
    const parse = s => {
      const [y, m, d] = String(s || '').split('-').map(Number);
      return (y && m && d) ? new Date(y, m - 1, d).getTime() : NaN;
    };
    const nowMs = parse(todayStr);
    if (!Number.isFinite(nowMs)) return buckets;
    (loans || []).forEach(l => {
      if (!l || l.kind !== 'lend') return;
      const out = Math.max(0, loanOut(l));
      if (out <= 0) return;
      const loanMs = parse(l.date);
      const ageDays = Number.isFinite(loanMs) ? Math.max(0, Math.floor((nowMs - loanMs) / 86400000)) : 0;
      buckets.total += out;
      if (ageDays <= 30) buckets.d0_30 += out;
      else if (ageDays <= 60) buckets.d31_60 += out;
      else buckets.d60p += out;
    });
    return buckets;
  }

  // Build standard NPCI UPI deep link (works with PhonePe, GPay, Paytm, BHIM).
  function upiPayUrl(upiId, shopName, amount, note) {
    const pa = String(upiId || '').trim();
    if (!pa || !/^[\w.\-]{2,}@[a-zA-Z0-9.\-]{2,}$/.test(pa)) return '';
    const pn = String(shopName || 'Shop').trim() || 'Shop';
    const am = Math.max(0, Number(amount) || 0);
    const params = [`pa=${encodeURIComponent(pa)}`, `pn=${encodeURIComponent(pn)}`, 'cu=INR'];
    if (am > 0) params.push(`am=${am.toFixed(2)}`);
    if (note) params.push(`tn=${encodeURIComponent(String(note).trim())}`);
    return `upi://pay?${params.join('&')}`;
  }

  // Deduct billed line-item quantities from matching stock items (case-insensitive).
  function deductStockForBill(stock, items) {
    const next = (stock || []).map(x => Object.assign({}, x));
    let updatedCount = 0;
    const byName = new Map();
    next.forEach(s => { if (s && s.name) byName.set(String(s.name).trim().toLowerCase(), s); });
    (items || []).forEach(it => {
      if (!it || !it.name) return;
      const match = byName.get(String(it.name).trim().toLowerCase());
      if (!match) return;
      const q = Number(it.qty) || 0;
      if (q > 0) {
        match.qty = Math.max(0, (Number(match.qty) || 0) - q);
        updatedCount++;
      }
    });
    return { stock: next, updatedCount };
  }

  return {
    esc, money, sum, loanOut, inM, shiftMonth, monthName, shortMonth, groupBy,
    computeStats, change, diffById, sha256, locale, billTotals, nextBillNumber,
    billTotalsWithGst, loanSummary, topItems, buildInsights, dailyTrend,
    filterRows, csvCell, csvExport, validateBackup, mergeBackup,
    whatsappReminderText, whatsappBillText, buildParties,
    todaySummary, profitGoalProgress, creditAging, upiPayUrl, deductStockForBill
  };
});
