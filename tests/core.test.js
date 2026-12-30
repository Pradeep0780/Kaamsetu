'use strict';
/* Loads the real assets/js/core.js (browser IIFE) in a minimal fake environment
   and exercises the auth + store + cloud-diff paths end to end. */
const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');

/* ---------- minimal browser environment ---------- */
const store = new Map();
const localStorage = {
  getItem: k => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => { store.set(k, String(v)); },
  removeItem: k => { store.delete(k); },
  clear: () => store.clear(),
};
const noop = () => {};
const fakeElement = () => ({
  id: '', className: '', textContent: '', style: {},
  classList: { add: noop, remove: noop, toggle: noop },
  appendChild: noop, setAttribute: noop, remove: noop,
});
global.window = globalThis;
global.document = {
  querySelector: () => null,
  querySelectorAll: () => [],
  createElement: () => fakeElement(),
  body: { appendChild: noop },
};
global.localStorage = localStorage;
global.location = { origin: 'http://localhost:8080', pathname: '/dashboard.html' };
window.KAAMSETU_CONFIG = { SUPABASE_URL: '', SUPABASE_ANON_KEY: '' };   // demo mode by default
window.KAAMSETU_LIB = require('../assets/js/lib.js');

require('../assets/js/core.js');
const KS = window.KS;

beforeEach(() => localStorage.clear());

/* ---------- demo (local) auth ---------- */
test('signUp validates input before touching storage', async () => {
  await assert.rejects(() => KS.Auth.signUp({ name: '', shop: 'Shop', gst: '', email: 'bad', password: '123456' }), /valid email/i);
  await assert.rejects(() => KS.Auth.signUp({ name: 'A', shop: 'S', gst: '', email: 'a@b.co', password: '12345' }), /6 characters/);
  await assert.rejects(() => KS.Auth.signUp({ name: '', shop: 'S', email: 'a@b.co', password: '123456' }), /shopkeeper name/i);
  await assert.rejects(() => KS.Auth.signUp({ name: 'A', shop: '', email: 'a@b.co', password: '123456' }), /shop name/i);
  await assert.rejects(() => KS.Auth.signUp({ name: 'A', shop: 'S', gst: 'not-a-gstin', email: 'a@b.co', password: '123456' }), /GST/i);
  assert.equal(store.size, 0, 'nothing persisted on validation failure');
});

test('signUp stores a salted hash, never the plaintext password', async () => {
  await KS.Auth.signUp({ name: 'Ravi', shop: 'Ravi Kirana', gst: '22AAAAA0000A1Z5', email: 'ravi@example.com', password: 's3cret!' });
  const users = JSON.parse(store.get('kaamsetu:users'));
  assert.equal(users.length, 1);
  assert.equal(users[0].pass.length, 64);          // SHA-256 hex
  assert.notEqual(users[0].pass, 's3cret!');
  assert.notEqual(users[0].salt, users[0].pass.slice(0, users[0].salt.length));
  assert.equal(users[0].gst, '22AAAAA0000A1Z5');
});

test('signUp → current → signOut → signIn round-trip', async () => {
  await KS.Auth.signUp({ name: 'Meena', shop: 'Meena Store', gst: '', email: 'meena@example.com', password: 'hunter2' });
  let cur = await KS.Auth.current();
  assert.equal(cur.email, 'meena@example.com');
  assert.equal(cur.shop, 'Meena Store');
  assert.equal(cur.provider, 'email');

  await KS.Auth.signOut();
  assert.equal(await KS.Auth.current(), null);

  await assert.rejects(() => KS.Auth.signIn({ email: 'meena@example.com', password: 'wrongpass' }), /wrong|incorrect/i);
  await KS.Auth.signIn({ email: 'meena@example.com', password: 'hunter2' });
  cur = await KS.Auth.current();
  assert.equal(cur.email, 'meena@example.com');
});

test('duplicate email is rejected', async () => {
  const cred = { name: 'A', shop: 'S', gst: '', email: 'dupe@example.com', password: '123456' };
  await KS.Auth.signUp(cred);
  await assert.rejects(() => KS.Auth.signUp(cred), /already exists/i);
});

test('signIn rejects malformed input (not only the form)', async () => {
  await assert.rejects(() => KS.Auth.signIn({ email: 'nope', password: 'x' }), /valid email/i);
});

/* ---------- store ---------- */
test('Store round-trips data and tolerates corruption', () => {
  const uid = 'user-1';
  assert.deepEqual(KS.Store.load(uid), { sales: [], expenses: [], investments: [], loans: [] });
  const data = { sales: [{ id: 's1', date: '2026-01-01', title: 'Rice sold', amount: 100, cost: 70 }], expenses: [], investments: [], loans: [] };
  KS.Store.save(uid, data);
  assert.deepEqual(KS.Store.load(uid), data);
  store.set(KS.Store.key(uid), '{not json');
  assert.deepEqual(KS.Store.load(uid).sales, []);
});

/* ---------- Remote.push diff (regression: spurious full-table re-upload) ---------- */
test('Remote.push upserts only changed rows, deletes only missing ones', async () => {
  const calls = { upsert: [], del: [] };
  window.supabase = {
    createClient: () => ({
      from: table => ({
        upsert: async rows => { calls.upsert.push([table, rows]); return { error: null }; },
        delete: () => ({ in: async (_col, ids) => { calls.del.push([table, ids]); return { error: null }; } }),
      }),
    }),
  };
  const empty = () => ({ sales: [], expenses: [], investments: [], loans: [] });
  const loanRaw = { id: 'l1', kind: 'lend', party: 'Ramesh', amount: 5000, date: '2026-01-01', due: '', note: '', repayments: [] };

  // 1) No changes → no network calls at all (even with different key insertion order)
  let prev = empty(); prev.loans = [loanRaw];
  const keyReordered = { note: '', repayments: [], due: '', date: '2026-01-01', amount: 5000, party: 'Ramesh', kind: 'lend', id: 'l1' };
  let next = empty(); next.loans = [keyReordered];
  await KS.Remote.push(prev, next);
  assert.equal(calls.upsert.length, 0);
  assert.equal(calls.del.length, 0);

  // 2) One edited row → exactly that row upserted
  next.loans = [{ ...loanRaw, amount: 6000 }];
  await KS.Remote.push(prev, next);
  assert.equal(calls.upsert.length, 1);
  assert.equal(calls.upsert[0][0], 'loans');
  assert.deepEqual(calls.upsert[0][1].map(r => [r.id, r.amount, r.due]), [['l1', 6000, null]]);   // due '' → null via to()
  assert.equal(calls.del.length, 0);

  // 3) Removed row → delete by id, no upsert
  calls.upsert.length = 0;
  await KS.Remote.push(next, empty());
  assert.equal(calls.upsert.length, 0);
  assert.deepEqual(calls.del, [['loans', ['l1']]]);
});
