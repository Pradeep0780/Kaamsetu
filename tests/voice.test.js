'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const V = require('../assets/js/voice.js');

/* ---------- parseSpeechNumber: direct digits ---------- */
test('parses plain digit transcripts', () => {
  assert.equal(V.parseSpeechNumber('500'), 500);
  assert.equal(V.parseSpeechNumber('1500'), 1500);
  assert.equal(V.parseSpeechNumber('1,500'), 1500);
  assert.equal(V.parseSpeechNumber('₹ 1500'), 1500);
  assert.equal(V.parseSpeechNumber('500 rupees'), 500);
  assert.equal(V.parseSpeechNumber('1500/-'), 1500);
});

/* ---------- English number words ---------- */
test('parses English number words', () => {
  assert.equal(V.parseSpeechNumber('five hundred'), 500);
  assert.equal(V.parseSpeechNumber('five hundred fifty'), 550);
  assert.equal(V.parseSpeechNumber('one hundred and twenty five'), 125);
  assert.equal(V.parseSpeechNumber('twelve hundred'), 1200);
  assert.equal(V.parseSpeechNumber('two thousand'), 2000);
  assert.equal(V.parseSpeechNumber('one thousand five hundred'), 1500);
  assert.equal(V.parseSpeechNumber('twenty five'), 25);
  assert.equal(V.parseSpeechNumber('nineteen'), 19);
  assert.equal(V.parseSpeechNumber('ninety nine'), 99);
  assert.equal(V.parseSpeechNumber('zero'), 0);
});

/* ---------- Indian scale words (lakh / crore) ---------- */
test('parses lakh and crore', () => {
  assert.equal(V.parseSpeechNumber('one lakh'), 100000);
  assert.equal(V.parseSpeechNumber('one lakh fifty thousand'), 150000);
  assert.equal(V.parseSpeechNumber('two lakh fifty thousand'), 250000);
  assert.equal(V.parseSpeechNumber('one crore'), 10000000);
  assert.equal(V.parseSpeechNumber('one crore twenty lakh'), 12000000);
});

/* ---------- Hindi (romanised) number words ---------- */
test('parses common Hindi number words', () => {
  assert.equal(V.parseSpeechNumber('paanch sau'), 500);
  assert.equal(V.parseSpeechNumber('do hazaar'), 2000);
  assert.equal(V.parseSpeechNumber('do lakh'), 200000);
  assert.equal(V.parseSpeechNumber('teen hundred'), 300);
  assert.equal(V.parseSpeechNumber('das'), 10);
  assert.equal(V.parseSpeechNumber('sau'), 100);
  assert.equal(V.parseSpeechNumber('hazaar'), 1000);
});

/* ---------- strictness: never guess money ---------- */
test('returns null for anything it cannot fully parse', () => {
  assert.equal(V.parseSpeechNumber('atta ten kilo'), null);
  assert.equal(V.parseSpeechNumber('sale of five hundred'), null);
  assert.equal(V.parseSpeechNumber(''), null);
  assert.equal(V.parseSpeechNumber('hello world'), null);
  assert.equal(V.parseSpeechNumber(null), null);
  assert.equal(V.parseSpeechNumber('five mangoes hundred'), null);
});

test('ignores currency filler words', () => {
  assert.equal(V.parseSpeechNumber('five hundred rupees'), 500);
  assert.equal(V.parseSpeechNumber('rs. two hundred'), 200);
});

/* ---------- UMD shape in Node: no DOM glue exported ---------- */
test('node export exposes parser only, no DOM functions', () => {
  assert.equal(typeof V.parseSpeechNumber, 'function');
  assert.equal(V.enhance, undefined);
});
