'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const L = require('../assets/js/lib.js');

/* ---------- SHA-256 known-answer vectors (RFC 6234 / FIPS 180-4) ---------- */
test('sha256 matches known answers', () => {
  assert.equal(L.sha256(''), 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
  assert.equal(L.sha256('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  assert.equal(L.sha256('The quick brown fox jumps over the lazy dog'),
    'd7a8fbb307d7809469ca9abcb0082e4f8d5651e46d3cdb762d02d0bf37c9e592');
});

/* ---------- esc: HTML escaping for interpolated values ---------- */
test('esc escapes HTML-significant characters', () => {
  assert.equal(L.esc('<b>&"x"</b>'), '&lt;b&gt;&amp;&quot;x&quot;&lt;/b&gt;');
  assert.equal(L.esc("it's"), 'it&#39;s');
  assert.equal(L.esc(''), '');
  assert.equal(L.esc(null), '');
  assert.equal(L.esc(42), '42');
});

/* ---------- money: whole-rupee display ---------- */
test('money formats and rounds for display', () => {
  assert.equal(L.money(0), '₹0');
  assert.equal(L.money('not-a-number'), '₹0');
  assert.equal(L.money(null), '₹0');
  assert.equal(L.money(12345), '₹12,345');
  assert.equal(L.money(1234.56), '₹1,235');       // display rounds, internal math must not rely on this
  assert.equal(L.money(1234.4), '₹1,234');
});

/* ---------- sum / loanOut ---------- */
test('sum adds a numeric field, tolerating bad input', () => {
  const rows = [{ amount: 10 }, { amount: '20.5' }, { amount: 'junk' }, {}, null, { amount: 4 }];
  assert.equal(L.sum(rows, 'amount'), 34.5);
  assert.equal(L.sum(null, 'amount'), 0);
  assert.equal(L.sum([], 'amount'), 0);
});

test('loanOut subtracts recorded repayments from the principal', () => {
  assert.equal(L.loanOut({ amount: 5000, repayments: [{ amount: 2000 }, { amount: 500 }] }), 2500);
  assert.equal(L.loanOut({ amount: 5000 }), 5000);
  assert.equal(L.loanOut({ amount: 5000, repayments: [] }), 5000);
  assert.equal(L.loanOut({ amount: 1000, repayments: [{ amount: 1500 }] }), -500);   // over-paid
  assert.equal(L.loanOut(null), 0);
});

/* ---------- inM: 'YYYY-MM' filtering ---------- */
test('inM matches the month of a YYYY-MM-DD date', () => {
  assert.equal(L.inM({ date: '2026-03-05' }, '2026-03'), true);
  assert.equal(L.inM({ date: '2026-03-05' }, '2026-04'), false);
  assert.equal(L.inM({}, '2026-03'), false);
  assert.equal(L.inM(null, '2026-03'), false);
});

/* ---------- shiftMonth across year boundaries ---------- */
test('shiftMonth rolls across months and years', () => {
  assert.equal(L.shiftMonth('2026-12', 1), '2027-01');
  assert.equal(L.shiftMonth('2026-01', -1), '2025-12');
  assert.equal(L.shiftMonth('2026-03', -3), '2025-12');
  assert.equal(L.shiftMonth('2026-06', 0), '2026-06');
  assert.equal(L.shiftMonth('2026-06', 12), '2027-06');
});

test('monthName / shortMonth render local dates', () => {
  assert.match(L.monthName('2026-03'), /march/i);
  assert.match(L.monthName('2026-03'), /2026/);
  assert.match(L.shortMonth('2026-03'), /^mar/i);
});

/* ---------- groupBy: category roll-ups ---------- */
test('groupBy totals by key, sorted descending, General fallback', () => {
  const rows = [{ category: 'Rent', amount: 8000 }, { category: 'Salary', amount: 6000 },
                { category: 'Rent', amount: 2000 }, { amount: '50' }, { category: 'Transport', amount: 'abc' }];
  const out = L.groupBy(rows, 'category');
  assert.deepEqual(out, [
    { name: 'Rent', total: 10000 },
    { name: 'Salary', total: 6000 },
    { name: 'General', total: 50 },
    { name: 'Transport', total: 0 },
  ]);
});

/* ---------- computeStats: per-month roll-up ---------- */
test('computeStats rolls up sales, costs, expenses and loans for a month', () => {
  const D = {
    sales: [
      { date: '2026-01-05', amount: 1000, cost: 600 },
      { date: '2026-01-15', amount: 500, cost: 400 },
      { date: '2026-02-01', amount: 9000, cost: 100 },   // different month — excluded
    ],
    expenses: [{ date: '2026-01-10', amount: 200 }],
    investments: [{ date: '2026-01-20', amount: 12000 }],
    loans: [
      { kind: 'lend', date: '2026-01-25', amount: 5000, repayments: [{ date: '2026-01-28', amount: 1500 }, { date: '2026-03-01', amount: 999 }] },
      { kind: 'borrow', date: '2026-01-26', amount: 7000, repayments: [] },
    ],
  };
  const s = L.computeStats(D, '2026-01');
  assert.equal(s.revenue, 1500);
  assert.equal(s.profit, 500);                 // 1500 - (600+400)
  assert.equal(s.loss, 200);
  assert.equal(s.net, 300);
  assert.equal(s.invest, 12000);
  assert.equal(s.lend, 5000);                  // only 'lend', excludes borrow
  assert.equal(s.collected, 1500);              // only repayments dated this month
  assert.equal(s.sales.length, 2);
  assert.equal(L.computeStats(null, '2026-01').net, 0);
});

/* ---------- change: KPI comparison badge ---------- */
test('change compares against previous period', () => {
  assert.deepEqual(L.change(10, 10, '2026-02', 'up'), { txt: 'Same as Feb', cls: 'b-gray' });
  assert.deepEqual(L.change(5, 0, '2026-02', 'neutral'), { txt: 'New vs Feb', cls: 'b-info' });
  assert.deepEqual(L.change(5, 0, '2026-02', 'up'), { txt: 'New vs Feb', cls: 'b-good' });
  assert.deepEqual(L.change(-5, 0, '2026-02', 'up'), { txt: 'New vs Feb', cls: 'b-bad' });
  const up = L.change(150, 100, '2026-02', 'up');
  assert.equal(up.cls, 'b-good');
  assert.match(up.txt, /▲ 50%/);
  const down = L.change(50, 100, '2026-02', 'up');
  assert.equal(down.cls, 'b-bad');
  assert.match(down.txt, /▼ 50%/);
  assert.equal(L.change(50, 100, '2026-02', 'down').cls, 'b-good');   // lower is better for expenses
  assert.equal(L.change(50, 100, '2026-02', 'neutral').cls, 'b-info');
});

/* ---------- diffById: stable cloud diff ---------- */
test('diffById reports only genuinely changed rows and removals', () => {
  // Canonical serializer (key order fixed) — the before/after rows may have
  // different key insertion order, as happened with TABLES[t].from vs in-memory rows.
  const ser = o => JSON.stringify({ id: o.id, amount: o.amount ?? null, due: o.due ?? null });
  const before = [
    { id: 'a', amount: 1 },
    { id: 'b', amount: 2 },
    { id: 'gone', amount: 3 },
  ];
  const after = [
    { amount: 1, id: 'a' },          // same data, different key order → unchanged
    { id: 'b', amount: 200 },        // edited
    { id: 'c', amount: 4 },          // new
  ];
  const { changed, removed } = L.diffById(ser, before, after);
  assert.deepEqual(changed.map(x => x.id).sort(), ['b', 'c']);
  assert.deepEqual(removed, ['gone']);
});

test('diffById: fully empty snapshots produce no work', () => {
  const ser = o => JSON.stringify(o);
  assert.deepEqual(L.diffById(ser, [], []), { changed: [], removed: [] });
  assert.deepEqual(L.diffById(ser, [{ id: 'a', v: 1 }], []), { changed: [], removed: ['a'] });
  assert.deepEqual(L.diffById(ser, [], [{ id: 'a', v: 1 }]).changed.length, 1);
});

/* ---------- billTotals: invoice math ---------- */
test('billTotals computes subtotal, flat discount and clamped total', () => {
  const items = [
    { name: 'Rice 25kg', qty: 2, rate: 800 },
    { name: 'Sugar 5kg', qty: 1, rate: 250 },
    { name: 'Bad line', qty: 0, rate: 999 }          // qty 0 counts as 0
  ];
  assert.deepEqual(L.billTotals(items, 100), { subtotal: 1850, discount: 100, total: 1750 });
  assert.deepEqual(L.billTotals(items, 0), { subtotal: 1850, discount: 0, total: 1850 });
  assert.deepEqual(L.billTotals(items, '5000'), { subtotal: 1850, discount: 5000, total: 0 });  // discount clamped
  assert.deepEqual(L.billTotals([], 10), { subtotal: 0, discount: 10, total: 0 });
  assert.deepEqual(L.billTotals(null, null), { subtotal: 0, discount: 0, total: 0 });
  assert.deepEqual(L.billTotals([{ name: 'x', qty: '2', rate: '150.50' }], 0).subtotal, 301);    // string qty/rate coerced
});

/* ---------- nextBillNumber: sequential INV-#### ---------- */
test('nextBillNumber pads and increments the max suffix', () => {
  assert.equal(L.nextBillNumber([]), 'INV-0001');
  assert.equal(L.nextBillNumber(null), 'INV-0001');
  assert.equal(L.nextBillNumber([{ number: 'INV-0007' }]), 'INV-0008');
  assert.equal(L.nextBillNumber([{ number: 'INV-0007' }, { number: 'INV-0003' }, { number: 'garbage' }]), 'INV-0008');
  assert.equal(L.nextBillNumber([{ number: 'INV-1042' }], 'SK-'), 'SK-1043');
});

/* ---------- billTotalsWithGst ---------- */
test('billTotalsWithGst splits GST into CGST + SGST accurately', () => {
  const items = [{ name: 'Oil', qty: 2, rate: 500 }];
  const r = L.billTotalsWithGst(items, 0, 18);
  assert.equal(r.subtotal, 1000);
  assert.equal(r.taxable, 1000);
  assert.equal(r.gstPct, 18);
  assert.equal(r.gst, 180);
  assert.equal(r.cgst, 90);
  assert.equal(r.sgst, 90);
  assert.equal(r.total, 1180);

  const zero = L.billTotalsWithGst(items, 100, 0);
  assert.equal(zero.gst, 0);
  assert.equal(zero.total, 900);
});

/* ---------- loanSummary ---------- */
test('loanSummary computes customer/supplier totals and overdue counts', () => {
  const loans = [
    { kind: 'lend', amount: 5000, due: '2026-01-01', repayments: [{ amount: 1000 }] }, // overdue 4000
    { kind: 'lend', amount: 2000, due: '2026-01-12', repayments: [] },                  // due soon 2000
    { kind: 'lend', amount: 3000, due: '2026-01-01', repayments: [{ amount: 3000 }] }, // settled
    { kind: 'borrow', amount: 8000, due: '2026-02-01', repayments: [{ amount: 2000 }] } // supplier 6000
  ];
  const s = L.loanSummary(loans, '2026-01-10');
  assert.equal(s.outCustomers, 6000);
  assert.equal(s.outSuppliers, 6000);
  assert.equal(s.overdueCount, 1);
  assert.equal(s.overdueAmount, 4000);
  assert.equal(s.dueSoonCount, 1);
  assert.equal(s.dueSoonAmount, 2000);
});

/* ---------- topItems ---------- */
test('topItems aggregates case-insensitively and sorts by revenue', () => {
  const sales = [
    { title: 'Atta 10kg', amount: 400, cost: 300 },
    { title: 'atta 10kg ', amount: 800, cost: 600 },
    { title: 'Sugar 5kg', amount: 500, cost: 420 }
  ];
  const top = L.topItems(sales, 2);
  assert.equal(top.length, 2);
  assert.equal(top[0].title, 'Atta 10kg');
  assert.equal(top[0].revenue, 1200);
  assert.equal(top[0].profit, 300);
  assert.equal(top[0].count, 2);
  assert.equal(top[1].title, 'Sugar 5kg');
});

/* ---------- buildInsights ---------- */
test('buildInsights flags profit, expense spikes, and overdue loans', () => {
  const D = {
    sales: [{ date: '2026-03-05', amount: 10000, cost: 7000 }],
    expenses: [
      { date: '2026-02-05', amount: 1000, category: 'Rent' },
      { date: '2026-03-05', amount: 2000, category: 'Rent' }
    ],
    investments: [],
    loans: [{ kind: 'lend', party: 'Raju', amount: 1500, due: '2026-02-01', repayments: [] }]
  };
  const ins = L.buildInsights(D, '2026-03', '2026-03-10');
  assert.ok(ins.length >= 2);
  assert.ok(ins.some(x => x.tone === 'good' && /Net profit/.test(x.title)));
  assert.ok(ins.some(x => x.tone === 'warn' && /Expenses jumped/.test(x.title)));
  assert.ok(ins.some(x => x.tone === 'bad' && /overdue/.test(x.title)));
  assert.ok(L.buildInsights({}, '2026-03', '2026-03-10').some(x => /Fresh month/.test(x.title)));
});

/* ---------- dailyTrend ---------- */
test('dailyTrend builds contiguous daily series ending on endDate', () => {
  const trend = L.dailyTrend(
    [{ date: '2026-03-10', amount: 500 }, { date: '2026-03-10', amount: 250 }],
    [{ date: '2026-03-09', amount: 100 }],
    3,
    '2026-03-10'
  );
  assert.equal(trend.length, 3);
  assert.deepEqual(trend.map(x => x.date), ['2026-03-08', '2026-03-09', '2026-03-10']);
  assert.equal(trend[1].expense, 100);
  assert.equal(trend[2].revenue, 750);
});

/* ---------- filterRows ---------- */
test('filterRows filters case-insensitively across specified fields', () => {
  const rows = [
    { title: 'Rice 25kg', category: 'Grains' },
    { title: 'Milk 1L', category: 'Dairy' }
  ];
  assert.equal(L.filterRows(rows, '', ['title']).length, 2);
  assert.equal(L.filterRows(rows, 'dairy', ['title', 'category']).length, 1);
  assert.equal(L.filterRows(rows, 'rice', ['title']).length, 1);
  assert.equal(L.filterRows(rows, 'nope', ['title', 'category']).length, 0);
});

/* ---------- csvExport ---------- */
test('csvExport emits UTF-8 BOM and RFC-4180 escaped cells', () => {
  const csv = L.csvExport(
    [{ name: 'Atta, "Premium"', amount: 500 }],
    [{ label: 'Item', key: 'name' }, { label: 'Amt', key: 'amount' }]
  );
  assert.ok(csv.startsWith('\uFEFFItem,Amt\r\n'));
  assert.ok(csv.includes('"Atta, ""Premium""",500'));
});

/* ---------- validateBackup / mergeBackup ---------- */
test('validateBackup and mergeBackup deduplicate safely by id', () => {
  assert.equal(L.validateBackup(null).ok, false);
  assert.equal(L.validateBackup({ sales: 'bad' }).ok, false);
  assert.equal(L.validateBackup({ sales: [{ id: '1' }], bills: [] }).ok, true);

  const cur = { sales: [{ id: 'a', amount: 100 }], expenses: [], investments: [], loans: [], bills: [] };
  const inc = { sales: [{ id: 'a', amount: 999 }, { id: 'b', amount: 200 }], bills: [{ id: 'b1' }] };
  const merged = L.mergeBackup(cur, inc);
  assert.equal(merged.added, 2);
  assert.equal(merged.data.sales.length, 2);
  assert.equal(merged.data.sales[0].amount, 100); // existing row preserved
  assert.equal(merged.bills.length, 1);
});

/* ---------- WhatsApp helpers ---------- */
test('WhatsApp message helpers format English and Hindi cleanly', () => {
  const msgEn = L.whatsappReminderText('Sharma Kirana', { party: 'Ramesh', due: '2026-04-01' }, 1500, 'en');
  assert.match(msgEn, /Sharma Kirana/);
  assert.match(msgEn, /₹1,500/);
  const msgHi = L.whatsappReminderText('Sharma Kirana', { party: 'Ramesh' }, 1500, 'hi');
  assert.match(msgHi, /नमस्ते/);
  const billMsg = L.whatsappBillText('Sharma Kirana', { number: 'INV-0001', date: '2026-03-10', items: [{ name: 'Tea', qty: 2, rate: 100 }], total: 200 }, 'en');
  assert.match(billMsg, /INV-0001/);
  assert.match(billMsg, /₹200/);
});

/* ---------- buildParties ---------- */
test('buildParties aggregates customers and suppliers from loans and bills', () => {
  const loans = [
    { kind: 'lend', party: 'Mohan Kirana', amount: 5000, due: '2026-01-01', repayments: [{ amount: 2000 }] },
    { kind: 'borrow', party: 'Parle Agro', amount: 10000, due: '2026-04-01', repayments: [] }
  ];
  const bills = [
    { customer: { name: 'mohan kirana', phone: '9876543210' }, total: 1200 },
    { customer: { name: 'Walk-in' }, total: 300 }
  ];
  const parties = L.buildParties(loans, bills, '2026-03-01');
  assert.equal(parties.length, 2);
  const mohan = parties.find(p => p.name.toLowerCase() === 'mohan kirana');
  assert.ok(mohan);
  assert.equal(mohan.role, 'customer');
  assert.equal(mohan.receivable, 3000);
  assert.equal(mohan.billed, 1200);
  assert.equal(mohan.phone, '9876543210');
  assert.equal(mohan.overdue, true);
  const parle = parties.find(p => p.name === 'Parle Agro');
  assert.equal(parle.role, 'supplier');
  assert.equal(parle.payable, 10000);
});

/* ---------- todaySummary (Daily Galla) ---------- */
test('todaySummary computes daily sales, expenses, credit, and net cash flow', () => {
  const D = {
    sales: [{ date: '2026-03-10', amount: 2500 }, { date: '2026-03-09', amount: 999 }],
    expenses: [{ date: '2026-03-10', amount: 400 }],
    loans: [
      { kind: 'lend', date: '2026-03-10', amount: 500, repayments: [] },
      { kind: 'lend', date: '2026-03-01', amount: 1000, repayments: [{ date: '2026-03-10', amount: 300 }] }
    ]
  };
  const g = L.todaySummary(D, '2026-03-10');
  assert.equal(g.sales, 2500);
  assert.equal(g.salesCount, 1);
  assert.equal(g.expenses, 400);
  assert.equal(g.lent, 500);
  assert.equal(g.repaid, 300);
  assert.equal(g.netCash, 1900); // 2500 + 300 - 400 - 500
});

/* ---------- profitGoalProgress ---------- */
test('profitGoalProgress calculates percentage, remaining, and daily pace', () => {
  const r = L.profitGoalProgress(30000, 50000, '2026-03', '2026-03-22');
  assert.equal(r.hasGoal, true);
  assert.equal(r.pct, 60);
  assert.equal(r.remaining, 20000);
  assert.equal(r.daysLeft, 10); // March 22..31 inclusive
  assert.equal(r.perDay, 2000);
  assert.equal(L.profitGoalProgress(5000, 0, '2026-03', '2026-03-22').hasGoal, false);
});

/* ---------- creditAging ---------- */
test('creditAging buckets outstanding customer credit into 0-30, 31-60, and 60+ days', () => {
  const loans = [
    { kind: 'lend', date: '2026-03-05', amount: 1000, repayments: [] }, // 5 days
    { kind: 'lend', date: '2026-01-25', amount: 2000, repayments: [{ amount: 500 }] }, // 44 days -> 1500
    { kind: 'lend', date: '2025-12-01', amount: 3000, repayments: [] }, // 99 days
    { kind: 'borrow', date: '2025-12-01', amount: 9000, repayments: [] } // ignored
  ];
  const a = L.creditAging(loans, '2026-03-10');
  assert.equal(a.d0_30, 1000);
  assert.equal(a.d31_60, 1500);
  assert.equal(a.d60p, 3000);
  assert.equal(a.total, 5500);
});

/* ---------- upiPayUrl ---------- */
test('upiPayUrl formats valid NPCI UPI payment links and rejects invalid IDs', () => {
  assert.equal(L.upiPayUrl('bad-id', 'Shop', 100, 'INV-1'), '');
  const u = L.upiPayUrl('sharma@ybl', 'Sharma Kirana', 1250, 'Bill INV-0001');
  assert.match(u, /^upi:\/\/pay\?/);
  assert.match(u, /pa=sharma%40ybl/);
  assert.match(u, /am=1250\.00/);
  assert.match(u, /cu=INR/);
});

/* ---------- deductStockForBill ---------- */
test('deductStockForBill reduces matching stock items without going below zero', () => {
  const stock = [
    { id: '1', name: 'Atta 10kg', qty: 10 },
    { id: '2', name: 'Sugar 5kg', qty: 1 }
  ];
  const res = L.deductStockForBill(stock, [
    { name: 'atta 10kg', qty: 3 },
    { name: 'Sugar 5kg', qty: 5 },
    { name: 'Unknown item', qty: 2 }
  ]);
  assert.equal(res.updatedCount, 2);
  assert.equal(res.stock[0].qty, 7);
  assert.equal(res.stock[1].qty, 0);
});

