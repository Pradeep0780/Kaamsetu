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

  const TITLES = { overview: 'Overview', profit: 'Profit', loss: 'Loss', investment: 'Investment', lend: 'Lend', bill: 'Bill', settings: 'Settings' };
  const COLORS = { profit: '#17803d', loss: '#b93a24', investment: '#2f5d9e', lend: '#e8891a' };
  const LABELS = { profit: 'Profit', loss: 'Loss', investment: 'Investment', lend: 'Lend' };

  /* ---------- helpers (shared, unit-tested — assets/js/lib.js) ---------- */
  const { sum, loanOut, inM, shiftMonth, monthName, shortMonth, groupBy, change, computeStats, billTotals, nextBillNumber } = KS.lib;
  const lastSix = () => [5, 4, 3, 2, 1, 0].map(i => shiftMonth(period, -i));
  const stats = k => computeStats(D, k);

  const monthPicker = () => `<div class="head-actions"><input type="month" id="period" value="${period}" aria-label="Choose month"></div>`;
  const pageHead = (title, sub, extra = '') => `
    <div class="page-head"><div><h2>${title}</h2><p class="muted" style="margin:4px 0 0">${sub}</p></div>${extra || monthPicker()}</div>`;

  const kpi = (label, value, sub, tone = '', cls = 'k-blue') => `
    <div class="card kpi ${cls}"><div class="small muted">${label}</div><div class="kpi-val ${tone}">${value}</div><div class="small muted">${sub}</div></div>`;

  /* ---------- charts (SVG, no libraries) ---------- */
  function miniBars(vals, labels, color, hi) {
    const W = 300, H = 110, max = Math.max(1, ...vals.map(v => Math.abs(v)));
    const slot = W / vals.length, bw = slot * 0.5;
    let s = `<svg class="spark" viewBox="0 0 ${W} ${H}" role="img" aria-label="Last ${vals.length} months">`;
    s += `<line x1="0" x2="${W}" y1="${H - 20}" y2="${H - 20}" stroke="#e8e1d3"/>`;
    vals.forEach((v, i) => {
      const x = slot * i + slot / 2, h = Math.max(v ? 4 : 2, (H - 36) * Math.abs(v) / max);
      s += `<rect x="${x - bw / 2}" y="${H - 20 - h}" width="${bw}" height="${h}" rx="5" fill="${color}" opacity="${i === hi ? 1 : 0.3}"/>`;
      s += `<text x="${x}" y="${H - 5}" text-anchor="middle" font-size="11" font-weight="${i === hi ? 800 : 600}" fill="${i === hi ? '#1d2421' : '#7b847f'}">${labels[i]}</text>`;
    });
    return s + '</svg>';
  }

  function groupedBars(keys, S) {
    const series = [['profit', S.map(s => s.profit)], ['loss', S.map(s => s.loss)], ['investment', S.map(s => s.invest)], ['lend', S.map(s => s.lend)]];
    const W = 680, H = 300, P = 40, top = 14, base = H - 36;
    const max = Math.max(1, ...series.flatMap(s => s[1]));
    const slot = (W - P * 2) / keys.length, bw = slot * 0.16, gap = 3;
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Month comparison">`;
    for (let i = 0; i <= 4; i++) {
      const y = top + (base - top) * i / 4;
      s += `<line x1="${P - 6}" x2="${W - 8}" y1="${y}" y2="${y}" stroke="#efe9dc"/>`;
    }
    keys.forEach((k, gi) => {
      const cx = P + slot * gi + slot / 2;
      const start = cx - (series.length * (bw + gap)) / 2;
      series.forEach(([name, vals], si) => {
        const v = vals[gi], h = Math.max(v ? 3 : 0, (base - top) * Math.abs(v) / max);
        s += `<rect x="${start + si * (bw + gap)}" y="${base - h}" width="${bw}" height="${h}" rx="4" fill="${COLORS[name]}"><title>${LABELS[name]} · ${shortMonth(k)}: ${money(v)}</title></rect>`;
      });
      s += `<text x="${cx}" y="${H - 12}" text-anchor="middle" font-size="12" font-weight="${gi === keys.length - 1 ? 800 : 600}" fill="${gi === keys.length - 1 ? '#1d2421' : '#7b847f'}">${shortMonth(k)}</text>`;
    });
    return s + '</svg>';
  }

  const legend = () => `<div class="legend">${Object.keys(COLORS).map(k => `<span><i style="background:${COLORS[k]}"></i>${LABELS[k]}</span>`).join('')}</div>`;

  /* ---------- OVERVIEW ---------- */
  function renderOverview() {
    const keys = lastSix(), S = keys.map(stats), c = S[5], p = S[4], pk = keys[4];
    const labels = keys.map(shortMonth);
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

    return `
      ${pageHead('This month at a glance', `Compared with ${monthName(pk)}`)}
      <div class="metrics">
        ${card('profit', 'Profit', money(c.profit), `Sales ${money(c.revenue)} minus cost price`, c.profit, p.profit, 'up', S.map(s => s.profit), 'profit')}
        ${card('loss', 'Loss', money(c.loss), `Expenses this month · net ${c.net < 0 ? '−' : ''}${money(Math.abs(c.net))}`, c.loss, p.loss, 'down', S.map(s => s.loss), 'loss')}
        ${card('investment', 'Investment', money(c.invest), `${c.inv.length} asset${c.inv.length === 1 ? '' : 's'} bought`, c.invest, p.invest, 'neutral', S.map(s => s.invest), 'investment')}
        ${card('lend', 'Lend', money(c.lend), `Credit given · ${money(c.collected)} collected`, c.lend, p.lend, 'neutral', S.map(s => s.lend), 'lend')}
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
    const list = c.sales.slice().sort((a, b) => (b.date > a.date ? 1 : -1));
    return `
      ${pageHead('Profit', 'Sales minus cost price, month by month')}
      <div class="kpis kpis-3">
        ${kpi('Profit this month', money(c.profit), `${c.sales.length} sales`, c.profit < 0 ? 'bad' : 'good', 'k-green')}
        ${kpi('Revenue', money(c.revenue), 'Total sales value', '', 'k-blue')}
        ${kpi('Profit margin', margin, `Compared: <span class="badge ${ch.cls}">${ch.txt}</span>`, '', 'k-amber')}
      </div>
      <div class="grid-side">
        <div class="card">
          <h3>Add sale</h3>
          <form data-form="sale">
            <div class="field"><label for="s-title">Item / description</label><input id="s-title" name="title" required placeholder="e.g. Atta 10kg" data-mic="text"></div>
            <div class="grid2">
              <div class="field"><label for="s-amt">Sale amount (₹)</label><input id="s-amt" name="amount" type="number" min="1" step="1" required data-mic="number"></div>
              <div class="field"><label for="s-cost">Cost price (₹)</label><input id="s-cost" name="cost" type="number" min="0" step="1" placeholder="0 if unknown" data-mic="number"></div>
            </div>
            <div class="grid2">
              <div class="field"><label for="s-date">Date</label><input id="s-date" name="date" type="date" value="${T}"></div>
              <div class="field"><label for="s-cat">Category</label><input id="s-cat" name="category" placeholder="Groceries, Dairy…" data-mic="text"></div>
            </div>
            <button class="btn full" type="submit">Save sale</button>
          </form>
        </div>
        <div class="stack">
          <div class="card">
            <div class="card-head"><h3>Profit · last 6 months</h3></div>
            ${miniBars(S.map(s => s.profit), keys.map(shortMonth), COLORS.profit, 5)}
          </div>
          <div class="card">
            <div class="card-head"><h3>Sales in ${monthName(period)}</h3><span class="small muted">${list.length} records</span></div>
            ${list.length ? `<div class="table-wrap"><table>
              <thead><tr><th>Date</th><th>Item</th><th class="num">Sale</th><th class="num">Cost</th><th class="num">Profit</th><th></th></tr></thead>
              <tbody>${list.map(x => `<tr><td>${x.date}</td><td><b>${esc(x.title)}</b><div class="small muted">${esc(x.category)}</div></td>
                <td class="num">${money(x.amount)}</td><td class="num">${money(x.cost)}</td>
                <td class="num ${x.amount - x.cost >= 0 ? 'good' : 'bad'}">${money(x.amount - x.cost)}</td>
                <td class="num"><button class="btn ghost sm" data-act="del-tx" data-id="${x.id}">Delete</button></td></tr>`).join('')}
              </tbody></table></div>` : '<div class="empty">No sales this month. Add one on the left.</div>'}
          </div>
        </div>
      </div>`;
  }

  /* ---------- LOSS (expenses) ---------- */
  function renderLoss() {
    const keys = lastSix(), S = keys.map(stats), c = S[5], p = S[4];
    const ch = change(c.loss, p.loss, keys[4], 'down');
    const cats = groupBy(c.exp, 'category');
    const list = c.exp.slice().sort((a, b) => (b.date > a.date ? 1 : -1));
    return `
      ${pageHead('Loss', 'Expenses and costs that reduce your profit')}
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
                  <option>Rent</option><option>Salary</option><option>Utilities</option><option>Transport</option><option>Packaging</option><option>Repairs</option><option>Other</option>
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
            <div class="card-head"><h3>Expense entries</h3><span class="small muted">${list.length} records</span></div>
            ${list.length ? `<div class="table-wrap"><table>
              <thead><tr><th>Date</th><th>Expense</th><th class="num">Amount</th><th></th></tr></thead>
              <tbody>${list.map(x => `<tr><td>${x.date}</td><td><b>${esc(x.title)}</b><div class="small muted">${esc(x.category)}</div></td>
                <td class="num bad">${money(x.amount)}</td>
                <td class="num"><button class="btn ghost sm" data-act="del-tx" data-id="${x.id}">Delete</button></td></tr>`).join('')}
              </tbody></table></div>` : '<div class="empty">No expenses this month.</div>'}
          </div>
        </div>
      </div>`;
  }

  /* ---------- INVESTMENT ---------- */
  function renderInvestment() {
    const keys = lastSix(), S = keys.map(stats), c = S[5], p = S[4];
    const ch = change(c.invest, p.invest, keys[4], 'neutral');
    const total = sum(D.investments, 'amount');
    const list = c.inv.slice().sort((a, b) => (b.date > a.date ? 1 : -1));
    return `
      ${pageHead('Investment', 'Money your shop puts into equipment and assets')}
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
                <option>Equipment</option><option>Furniture</option><option>Vehicle</option><option>Stock / inventory</option><option>Renovation</option><option>Other</option>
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
            <div class="card-head"><h3>Assets bought in ${monthName(period)}</h3><span class="small muted">${list.length} records</span></div>
            ${list.length ? `<div class="table-wrap"><table>
              <thead><tr><th>Date</th><th>Asset</th><th>Type</th><th class="num">Amount</th><th></th></tr></thead>
              <tbody>${list.map(x => `<tr><td>${x.date}</td><td><b>${esc(x.title)}</b></td><td><span class="badge b-info">${esc(x.category)}</span></td>
                <td class="num">${money(x.amount)}</td><td class="num"><button class="btn ghost sm" data-act="del-tx" data-id="${x.id}">Delete</button></td></tr>`).join('')}
              </tbody></table></div>` : '<div class="empty">No investments this month.</div>'}
          </div>
        </div>
      </div>`;
  }

  /* ---------- LEND ---------- */
  function renderLend() {
    const keys = lastSix(), S = keys.map(stats), c = S[5], p = S[4];
    const ch = change(c.lend, p.lend, keys[4], 'neutral');
    const lend = D.loans.filter(l => l.kind === 'lend'), borrow = D.loans.filter(l => l.kind === 'borrow');
    const outCustomers = lend.reduce((s, l) => s + Math.max(0, loanOut(l)), 0);
    const outSuppliers = borrow.reduce((s, l) => s + Math.max(0, loanOut(l)), 0);
    const overdue = lend.filter(l => loanOut(l) > 0 && l.due && l.due < T).length;
    const status = l => {
      const o = loanOut(l);
      if (o <= 0) return '<span class="badge b-good">Settled</span>';
      if (l.due && l.due < T) return '<span class="badge b-bad">Overdue</span>';
      return '<span class="badge b-warn">Pending</span>';
    };
    const table = (list, role) => list.length ? `<div class="table-wrap"><table>
      <thead><tr><th>${role === 'lend' ? 'Customer' : 'Supplier'}</th><th>Date</th><th>Due</th><th class="num">Amount</th><th class="num">Outstanding</th><th>Status</th><th>Record repayment</th><th></th></tr></thead>
      <tbody>${list.map(l => `<tr>
        <td><b>${esc(l.party)}</b>${l.note ? `<div class="small muted">${esc(l.note)}</div>` : ''}</td>
        <td>${l.date}</td><td>${l.due || '—'}</td>
        <td class="num">${money(l.amount)}</td>
        <td class="num"><b>${money(Math.max(0, loanOut(l)))}</b></td>
        <td>${status(l)}</td>
        <td>${loanOut(l) > 0 ? `<form class="inline-form" data-form="repay" data-id="${l.id}">
            <input name="amount" type="number" min="1" step="1" placeholder="₹ amount" required aria-label="Repayment amount" data-mic="number">
            <button class="btn sm" type="submit">Record</button></form>` : '<span class="small muted">—</span>'}</td>
        <td><button class="btn ghost sm" data-act="del-loan" data-id="${l.id}">Delete</button></td></tr>`).join('')}
      </tbody></table></div>` : '<div class="empty">No records yet.</div>';

    return `
      ${pageHead('Lend', 'Credit you give customers, and credit your suppliers give you')}
      <div class="kpis kpis-4">
        ${kpi('Lent this month', money(c.lend), `Compared: <span class="badge ${ch.cls}">${ch.txt}</span>`, '', 'k-amber')}
        ${kpi('Customers owe', money(outCustomers), `${money(c.collected)} collected this month`, '', 'k-blue')}
        ${kpi('Supplier credit', money(outSuppliers), 'Yet to be paid', outSuppliers ? 'bad' : '', 'k-red')}
        ${kpi('Overdue', overdue, 'Customer payments past due', overdue ? 'bad' : 'good', 'k-green')}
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
            <div class="grid2">
              <div class="field"><label for="ln-amt">Amount (₹)</label><input id="ln-amt" name="amount" type="number" min="1" step="1" required data-mic="number"></div>
              <div class="field"><label for="ln-date">Date</label><input id="ln-date" name="date" type="date" value="${T}"></div>
            </div>
            <div class="field"><label for="ln-due">Due date</label><input id="ln-due" name="due" type="date"></div>
            <div class="field"><label for="ln-note">Note</label><input id="ln-note" name="note" placeholder="Optional" data-mic="text"></div>
            <button class="btn full" type="submit">Save credit record</button>
          </form>
        </div>
        <div class="stack">
          <div class="card">
            <div class="card-head"><h3>Lent to customers · last 6 months</h3></div>
            ${miniBars(S.map(s => s.lend), keys.map(shortMonth), COLORS.lend, 5)}
          </div>
          <div class="card"><div class="card-head"><h3>Customer credit</h3></div><div class="table-wrap">${table(lend, 'lend')}</div></div>
          <div class="card"><div class="card-head"><h3>Supplier credit &amp; loans</h3></div><div class="table-wrap">${table(borrow, 'borrow')}</div></div>
        </div>
      </div>`;
  }

  /* ---------- BILL / INVOICE ---------- */
  let viewingBill = null;   // id of the saved bill shown as a printable sheet (null = form)

  const billItemRow = (it) => {
    it = it || { name: '', qty: 1, rate: '' };
    const q = it.qty == null ? 1 : it.qty, r = it.rate == null ? '' : it.rate;
    return `<tr class="bill-item-row">
      <td><input name="item-name" placeholder="e.g. Rice 25kg" required data-mic="text" value="${esc(it.name || '')}" aria-label="Goods"></td>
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
    let sub = 0;
    rows.forEach(tr => {
      const q = Number(tr.querySelector('[name="item-qty"]').value) || 0;
      const r = Number(tr.querySelector('[name="item-rate"]').value) || 0;
      sub += q * r;
      const amt = tr.querySelector('.item-amt');
      if (amt) amt.textContent = money(q * r);
    });
    const disc = Math.max(0, Number(form.elements.discount.value) || 0);
    const set = (sel, v) => { const n = $(sel); if (n) n.textContent = v; };
    set('#bill-sub', money(sub));
    set('#bill-disc-view', '− ' + money(disc));
    set('#bill-total', money(Math.max(0, sub - disc)));
  }

  function renderBill() {
    const next = nextBillNumber(BILLS);
    const recent = BILLS.slice().sort((a, b) => String(b.createdAt || b.date).localeCompare(String(a.createdAt || a.date))).slice(0, 20);
    return `
      ${pageHead('Bill', 'Make a customer bill — goods, prices, total — and keep a copy', '')}
      ${cloud && !billsCloud ? '<div class="guest-banner" role="status"><span><b>Bills are on this device only.</b> Run the SQL in supabase/schema.sql to sync them.</span></div>' : ''}
      <div class="grid-side">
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
            <div class="grid2">
              <div class="field"><label for="bl-disc">Discount ₹ <span class="muted" style="font-weight:600">(optional)</span></label><input id="bl-disc" name="discount" type="number" min="0" step="1" placeholder="0" inputmode="numeric" data-mic="number"></div>
              <div class="field"><label for="bl-cost">Total cost ₹ <span class="muted" style="font-weight:600">(optional)</span></label><input id="bl-cost" name="cost" type="number" min="0" step="1" placeholder="0 if unknown" inputmode="numeric" data-mic="number"></div>
            </div>
            <div class="bill-tot" style="margin:2px 0 14px auto">
              <div><span class="muted">Subtotal</span><b id="bill-sub">₹0</b></div>
              <div><span class="muted">Discount</span><b id="bill-disc-view">− ₹0</b></div>
              <div class="grand"><span>Total</span><span id="bill-total">₹0</span></div>
            </div>
            <button class="btn full saffron" type="submit">Save bill &amp; print</button>
          </form>
        </div>
        <div class="stack">
          <div class="card"><div class="card-head"><h3>Recent bills</h3><span class="small muted">${BILLS.length} total</span></div>
            ${recent.length ? `<div class="table-wrap"><table>
              <thead><tr><th>Bill</th><th>Date</th><th>Customer</th><th class="num">Total</th><th></th></tr></thead>
              <tbody>${recent.map(b => `<tr><td><b>${esc(b.number)}</b></td><td>${esc(b.date)}</td><td>${esc((b.customer && b.customer.name) || 'Walk-in')}</td><td class="num">${money(b.total)}</td><td class="num"><button class="btn ghost sm" data-act="view-bill" data-id="${b.id}">View</button></td></tr>`).join('')}</tbody></table></div>`
            : '<div class="empty">No bills yet. The bill you save will appear here.</div>'}
          </div>
        </div>
      </div>`;
  }

  function renderBillSheet(b) {
    const c = b.customer || {};
    const totals = billTotals(b.items, b.discount);
    const when = (() => { try { return new Date(b.createdAt || b.date).toLocaleString(KS.lib.locale(), { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }); } catch (e) { return b.date; } })();
    return `
      <div class="bill-actions no-print">
        <button class="btn ghost sm" data-act="bill-back">← Back to bills</button>
        <button class="btn saffron sm" data-act="bill-print">Print / Save as PDF</button>
        <button class="btn danger sm" data-act="bill-delete" data-id="${b.id}">Delete bill</button>
      </div>
      <article class="bill-sheet" aria-label="Bill ${esc(b.number)}">
        <div class="bill-head">
          <div>
            <div class="bill-shop">${esc(user.shop || 'My Shop')}</div>
            <div class="bill-gst">${esc(user.name || '')}</div>
            ${user.gst ? `<div class="bill-gst">GSTIN ${esc(user.gst)}</div>` : ''}
          </div>
          <div class="bill-no"><b>BILL</b><span>${esc(b.number)}</span><br><span class="small muted">${when}</span></div>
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
          ${b.cost ? `<div><span class="muted">Cost</span><span>${money(b.cost)}</span></div>` : ''}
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
    let siteLang = 'en';
    try { siteLang = localStorage.getItem('ks:lang') || 'en'; } catch (e) { /* private mode */ }
    const langCard = `<div class="card">
            <h3>Website language</h3>
            <p class="small muted" style="margin-bottom:12px">Switch the language of the whole website — landing page, dashboard, everything. Your choice is remembered on this device.</p>
            <div class="field" style="margin-bottom:0"><label for="site-lang">Language</label>
              <select id="site-lang">
                <option value="en"${siteLang === 'en' ? ' selected' : ''}>English</option>
                <option value="hi"${siteLang === 'hi' ? ' selected' : ''}>हिन्दी (Hindi)</option>
              </select></div>
          </div>`;
    return `
      ${pageHead('Settings', 'Manage your shop profile and data', '')}
      <div class="grid-2">
        <div class="card" id="profile-card">
          <h3>Shop profile</h3>
          <form data-form="profile">
            <div class="field"><label for="pf-shop">Shop name</label><input id="pf-shop" name="shop" required value="${esc(user.shop)}" data-mic="text"></div>
            <div class="field"><label for="pf-name">Owner name</label><input id="pf-name" name="name" required value="${esc(user.name)}" data-mic="text"></div>
            <div class="field"><label for="pf-gst">GST number <span class="muted" style="font-weight:600">(optional)</span></label><input id="pf-gst" name="gst" maxlength="15" value="${esc(user.gst || '')}" placeholder="Leave blank if not registered" style="text-transform:uppercase" data-mic="gst"></div>
            <div class="field"><label>Sign-in email</label><input value="${esc(user.email || '')}" disabled></div>
            <div class="field"><label>Sign-in method</label><input value="${user.provider === 'google' ? 'Google' : user.provider === 'guest' ? 'Guest (test account)' : 'Email & password'}" disabled></div>
            <button class="btn" type="submit">Save profile</button>
          </form>
          ${isDemo ? '<p class="small muted" style="margin-top:14px">Demo mode: data is stored in this browser only.</p>' : ''}
        </div>
        <div class="stack">
          <div class="card">
            <h3>Data</h3>
            <div class="toggle-row"><div><b>Load sample data</b><div class="small muted">Adds 6 months of demo sales, expenses, investments and credit.</div></div><button class="btn ghost sm" data-act="sample">Load</button></div>
            <div class="toggle-row"><div><b>Export backup</b><div class="small muted">Download all your records as a JSON file.</div></div><button class="btn ghost sm" data-act="export">Export</button></div>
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

  const PAGES = { overview: renderOverview, profit: renderProfit, loss: renderLoss, investment: renderInvestment, lend: renderLend, bill: renderBillPage, settings: renderSettings };

  /* ---------- shell ---------- */
  function paintShell() {
    const sync = $('#syncState');
    if (sync) {
      sync.textContent = cloud ? 'Cloud sync on' : 'Stored in this browser';
      sync.className = 'sync-pill ' + (cloud ? 'on' : 'off');
    }
    if (user.provider === 'guest' && !$('#guestBanner')) {
      const b = document.createElement('div');
      b.id = 'guestBanner';
      b.className = 'guest-banner';
      b.innerHTML = '<span><b>Test mode.</b> You are using a guest account with sample shop data. Use Settings → Erase all records to start clean.</span><a href="index.html" class="btn ghost sm">Create real account</a>';
      $('.main').insertBefore(b, $('.main').firstChild);
    }
    $('#uname').textContent = user.name;
    $('#ushop').textContent = user.shop;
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

  function route() {
    const p = (location.hash || '#overview').slice(1);
    const page = PAGES[p] ? p : 'overview';
    setDrawer(false);   // navigating always closes the drawer
    $$('.side-link[data-page]').forEach(a => a.classList.toggle('active', a.dataset.page === page));
    $('#page-title').textContent = TITLES[page];
    document.title = TITLES[page] + ' · KAAMSETU';
    view.innerHTML = PAGES[page]();
    if (window.KAAMSETU_VOICE && window.KAAMSETU_VOICE.enhance) window.KAAMSETU_VOICE.enhance(view);
    if (page === 'bill' && !viewingBill) recomputeBill();
    window.scrollTo({ top: 0 });
  }

  /* ---------- events ---------- */
  document.addEventListener('input', e => {
    if (e.target.closest && e.target.closest('form[data-form="bill"]')) recomputeBill();
  });

  document.addEventListener('change', e => {
    if (e.target.id === 'period' && /^\d{4}-\d{2}$/.test(e.target.value)) { period = e.target.value; route(); }
    if (e.target.id === 'voice-lang') {
      try { localStorage.setItem('ks:voicelang', e.target.value); } catch (err) { /* private mode */ }
      toast(e.target.value === 'hi-IN' ? 'Voice input set to हिन्दी' : 'Voice input set to English (India)');
    }
    if (e.target.id === 'site-lang') {
      try { localStorage.setItem('ks:lang', e.target.value); } catch (err) { /* private mode */ }
      location.reload();
    }
  });

  document.addEventListener('click', async e => {
    const el = e.target.closest('[data-act]');
    if (!el) return;
    const act = el.dataset.act;
    if (act === 'del-tx') {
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
    else if (act === 'sample') {
      if (!confirm('Add sample data to your books?')) return;
      const s = Store.sample();
      D = { sales: [...D.sales, ...s.sales], expenses: [...D.expenses, ...s.expenses], investments: [...D.investments, ...s.investments], loans: [...D.loans, ...s.loans] };
      save(); toast('Sample data loaded'); route();
    }
    else if (act === 'export') {
      const blob = new Blob([JSON.stringify({ ...D, bills: BILLS }, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = 'kaamsetu-backup-' + today() + '.json'; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    }
    else if (act === 'reset') {
      if (!confirm('Erase ALL records? This cannot be undone.')) return;
      D = Store.empty(); BILLS = []; persistBills(); save(); toast('All records erased'); route();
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
        route();            // re-render, then reveal
        reveal();
      } else {
        window.addEventListener('hashchange', reveal, { once: true });
        location.hash = 'settings';   // hashchange fires route() + reveal()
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
    else if (act === 'logout') {
      await Auth.signOut();
      location.replace('index.html');
    }
  });

  document.addEventListener('submit', async e => {
    const form = e.target.closest('form[data-form]');
    if (!form) return;
    e.preventDefault();
    const f = Object.fromEntries(new FormData(form));
    const kind = form.dataset.form;

    if (kind === 'sale') {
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
      D.loans.push({ id: uid(), kind: f.kind, party: f.party.trim(), amount, date: f.date || today(), due: f.due || '', note: (f.note || '').trim(), repayments: [] });
      save(); toast('Credit record saved ✓'); route();
    }
    else if (kind === 'repay') {
      const L = D.loans.find(l => l.id === form.dataset.id);
      const amt = Number(f.amount);
      if (!L || !(amt > 0)) return toast('Enter a valid amount.');
      if (amt > loanOut(L)) return toast(`Amount is more than the outstanding ${money(loanOut(L))}.`);
      L.repayments.push({ date: today(), amount: amt });
      save(); toast(loanOut(L) === 0 ? 'Fully settled 🎉' : 'Repayment recorded ✓'); route();
    }
    else if (kind === 'bill') {
      const rows = $$('#bill-items .bill-item-row');
      const items = rows.map(tr => ({
        name: tr.querySelector('[name="item-name"]').value.trim(),
        qty: Number(tr.querySelector('[name="item-qty"]').value) || 0,
        rate: Number(tr.querySelector('[name="item-rate"]').value) || 0
      })).filter(it => it.name && it.qty > 0);
      if (!items.length) return toast('Add at least one goods item with a quantity.');
      const totals = billTotals(items, f.discount);
      if (!(totals.total > 0)) return toast('Bill total must be more than ₹0.');
      const cname = (f.cname || '').trim();
      const bill = {
        id: uid(), number: nextBillNumber(BILLS), date: f.date || today(),
        customer: { name: cname, phone: (f.cphone || '').trim(), address: (f.caddr || '').trim() },
        items, discount: totals.discount, cost: Number(f.cost) || 0, note: (f.note || '').trim(),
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
    else if (kind === 'profile') {
      const name = f.name.trim(), shop = f.shop.trim(), gst = (f.gst || '').trim().toUpperCase();
      if (!name || !shop) return toast('Name and shop name are required.');
      if (gst && !KS.GSTIN.test(gst)) return toast('GST number looks incorrect (15 characters). Leave it blank if not registered.');
      try {
        await Auth.updateProfile({ name, shop, gst });
        user.name = name; user.shop = shop; user.gst = gst; paintShell(); toast('Profile updated ✓'); route();
      } catch (err) { toast(err.message || 'Could not update profile.'); }
    }
  });

  paintShell();
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') setDrawer(false);
  });
  window.addEventListener('hashchange', route);
  route();
})();
