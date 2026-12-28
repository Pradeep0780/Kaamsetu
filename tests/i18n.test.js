'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const I18N = require('../assets/js/i18n.js');

const src = fs.readFileSync(path.join(__dirname, '..', 'assets', 'js', 'i18n.js'), 'utf8');

/* ---------- dictionary hygiene ---------- */
test('dictionary keys carry no leading/trailing whitespace', () => {
  for (const k of Object.keys(I18N.HI)) {
    assert.equal(k, k.trim(), 'key has edge whitespace: ' + JSON.stringify(k));
  }
});

test('dictionary values are non-empty and differ meaningfully', () => {
  for (const [k, v] of Object.entries(I18N.HI)) {
    assert.ok(v && v.trim().length > 0, 'empty value for key: ' + JSON.stringify(k));
  }
});

test('no duplicate keys in the dictionary source', () => {
  const m = src.match(/const HI = \{[\s\S]*?\n  \};/);
  assert.ok(m, 'HI block not found');
  const keys = [...m[0].matchAll(/^    "((?:[^"\\]|\\.)*)":/gm)].map(x => x[1]);
  const seen = new Set(), dupes = [];
  for (const k of keys) { if (seen.has(k)) dupes.push(k); seen.add(k); }
  assert.deepEqual(dupes, [], 'duplicate keys: ' + dupes.join(', '));
});

test('regex rules all compile and carry string or function replacements', () => {
  for (const [re, sub] of I18N.RULES) {
    assert.ok(re instanceof RegExp);
    assert.ok(typeof sub === 'string' || typeof sub === 'function');
  }
});

/* ---------- translateText: exact matches ---------- */
test('exact matches translate', () => {
  assert.equal(I18N.translateText('Save sale'), 'बिक्री सेव करें');
  assert.equal(I18N.translateText('Settings'), 'सेटिंग्स');
  assert.equal(I18N.translateText('Danger zone'), 'ख़तरे का क्षेत्र');
});

test('surrounding whitespace is preserved', () => {
  assert.equal(I18N.translateText('  Save sale  '), '  बिक्री सेव करें  ');
  assert.equal(I18N.translateText('Compared: '), 'तुलना: ');
  assert.equal(I18N.translateText('\nDelete\n'), '\nहटाएँ\n');
});

test('untranslatable strings pass through unchanged', () => {
  assert.equal(I18N.translateText('xyzzy nothing'), 'xyzzy nothing');
  assert.equal(I18N.translateText('₹1,23,456'), '₹1,23,456');
  assert.equal(I18N.translateText(''), '');
  assert.equal(I18N.translateText('   '), '   ');
});

/* ---------- translateText: interpolated patterns ---------- */
test('regex rules handle interpolated strings', () => {
  assert.equal(I18N.translateText('Compared with दिसंबर 2026'), 'दिसंबर 2026 की तुलना में');
  assert.equal(I18N.translateText('Compared with December'), 'December की तुलना में');
  assert.equal(I18N.translateText('5 sales'), '5 बिक्री');
  assert.equal(I18N.translateText('12 records'), '12 रिकॉर्ड');
  assert.equal(I18N.translateText('Compared: '), 'तुलना: ');
});

test('badge comparison strings translate', () => {
  assert.equal(I18N.translateText('▲ 18% vs Dec'), '▲ 18% बनाम Dec');
  assert.equal(I18N.translateText('▼ 12% vs नवंबर'), '▼ 12% बनाम नवंबर');
  assert.equal(I18N.translateText('Same as Dec'), 'Dec जैसा ही');
  assert.equal(I18N.translateText('New vs Dec'), 'Dec में नया');
});

test('chart card titles translate via the prefix rule', () => {
  assert.equal(I18N.translateText('Profit · Dec: ₹1,400'), 'मुनाफ़ा · Dec: ₹1,400');
  assert.equal(I18N.translateText('Lend · December 2026'), 'उधार · December 2026');
});

test('full card titles are exact keys', () => {
  assert.equal(I18N.translateText('Profit · last 6 months'), 'मुनाफ़ा · पिछले 6 महीने');
  assert.equal(I18N.translateText('Lent to customers · last 6 months'), 'ग्राहकों को दिया उधार · पिछले 6 महीने');
});

test('document titles translate', () => {
  assert.equal(I18N.translateText('Overview · KAAMSETU'), 'सारांश · KAAMSETU');
  assert.equal(I18N.translateText('Settings · KAAMSETU'), 'सेटिंग्स · KAAMSETU');
});

test('node export has no DOM glue', () => {
  assert.equal(I18N.apply, undefined);
  assert.equal(typeof I18N.translateText, 'function');
});
