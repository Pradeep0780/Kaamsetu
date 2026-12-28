/* KAAMSETU — voice input for entry fields (Web Speech API).
   UMD: pure number parsing is exported for Node unit tests; the DOM glue
   (mic buttons) only runs in browsers that support speech recognition. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.KAAMSETU_VOICE = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* ---------- spoken number parsing (English + common Hindi words) ----------
     Handles digits ("500", "1,500", "₹ 1500"), English number words
     ("five hundred fifty"), Hindi words ("paanch sau", "do hazaar", "dedh lakh"
     is NOT supported — only whole multiples), and lakh/crore scales.
     Strict: any unrecognised token returns null so we never silently save a
     wrong amount. */
  const UNIT = {
    zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
    ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16,
    seventeen: 17, eighteen: 18, nineteen: 19,
    // Romanised Hindi units/teens
    ek: 1, do: 2, teen: 3, tin: 3, char: 4, chaar: 4, paanch: 5, panch: 5, chhah: 6, chhe: 6, che: 6,
    saat: 7, sat: 7, aath: 8, ath: 8, nau: 9, das: 10, dus: 10, gyarah: 11, gyaarah: 11,
    barah: 12, baraah: 12, terah: 13, chaudah: 14, chauhadah: 14, pandrah: 15, pantrah: 15, solah: 16,
    satrah: 17, atharah: 18, unnis: 19, unees: 19
  };
  const TENS = {
    twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
    bees: 20, tees: 30, chalis: 40, chaalis: 40, pachaas: 50, pachas: 50, saath: 60, sath: 60,
    sattar: 70, assi: 80, nabbe: 90, nabbey: 90
  };
  const HUNDRED = new Set(['hundred', 'sau']);
  const THOUSAND = new Set(['thousand', 'hazaar', 'hazar', 'hajar']);
  const LAKH = new Set(['lakh', 'lac', 'laksha']);
  const CRORE = new Set(['crore', 'karore']);

  function parseSpeechNumber(text) {
    if (text == null) return null;
    const raw = String(text).toLowerCase();

    // Direct digits anywhere: "500", "1,500", "₹ 1500 rupees", "1500/-"
    const digits = raw.match(/\d[\d,]*/g);
    if (digits) {
      const n = Number(digits.join('').replace(/,/g, ''));
      return Number.isFinite(n) ? n : null;
    }

    const tokens = raw
      .replace(/₹|rs\.?|rupees?|rupee/g, ' ')
      .replace(/[^a-z\s]/g, ' ')
      .split(/\s+/)
      .filter(Boolean);
    if (!tokens.length) return null;

    let total = 0, current = 0, matched = false;
    for (const t of tokens) {
      if (t === 'and') continue;                                   // "one hundred and fifty"
      if (UNIT[t] != null) { current += UNIT[t]; matched = true; continue; }
      if (TENS[t] != null) { current += TENS[t]; matched = true; continue; }
      if (HUNDRED.has(t)) { current = (current || 1) * 100; matched = true; continue; }
      if (THOUSAND.has(t)) { total += (current || 1) * 1e3; current = 0; matched = true; continue; }
      if (LAKH.has(t)) { total += (current || 1) * 1e5; current = 0; matched = true; continue; }
      if (CRORE.has(t)) { total += (current || 1) * 1e7; current = 0; matched = true; continue; }
      return null;                                                 // unrecognised word — refuse to guess money
    }
    if (!matched) return null;
    return total + current;
  }

  /* ---------- DOM glue (browsers only) ---------- */
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return { parseSpeechNumber };
  }

  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const supported = !!SR;
  const MIC_ICON = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10a7 7 0 0 0 14 0"/><line x1="12" y1="19" x2="12" y2="22"/></svg>';

  const langOf = () => {
    try { return localStorage.getItem('ks:voicelang') || 'en-IN'; } catch (e) { return 'en-IN'; }
  };
  const notify = msg => {
    if (window.KS && typeof window.KS.toast === 'function') window.KS.toast(msg);
  };

  let active = null; // { rec, btn, input }

  function stopActive() {
    if (!active) return;
    try { active.rec.stop(); } catch (e) { /* already stopped */ }
  }

  function labelText(el) {
    if (el.id && typeof CSS !== 'undefined' && CSS.escape) {
      const l = document.querySelector('label[for="' + CSS.escape(el.id) + '"]');
      if (l && l.textContent.trim()) return l.textContent.trim();
    }
    return el.getAttribute('placeholder') || el.getAttribute('name') || 'this field';
  }

  function applyTranscript(input, mode, transcript) {
    let value = String(transcript).replace(/\s+/g, ' ').trim();
    if (!value) return;
    if (mode === 'number') {
      const n = parseSpeechNumber(value);
      if (n == null || !isFinite(n)) {
        notify('Heard “' + value + '” — could not turn that into a number. Say digits, e.g. “five hundred”.');
        return;
      }
      value = String(Math.round(n));
    } else if (mode === 'gst') {
      value = value.toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, 15);
    }
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
    input.focus();
  }

  function startFor(input, btn) {
    if (active && active.input === input) { stopActive(); return; }   // tap again to stop
    stopActive();
    const mode = input.getAttribute('data-mic') || 'text';
    const rec = new SR();
    rec.lang = langOf();
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.continuous = false;

    active = { rec, btn, input };
    btn.classList.add('listening');
    btn.setAttribute('aria-pressed', 'true');

    rec.onresult = event => {
      const transcript = Array.from(event.results).map(r => r[0].transcript).join(' ');
      applyTranscript(input, mode, transcript);
    };
    rec.onerror = event => {
      const err = (event && event.error) || '';
      if (err === 'not-allowed' || err === 'service-not-allowed') {
        notify('Microphone is blocked — allow mic access in your browser settings to use voice entry.');
      } else if (err === 'no-speech') {
        notify('Did not catch anything — try again.');
      } else if (err !== 'aborted') {
        notify('Voice input failed — try again or type it in.');
      }
    };
    rec.onend = () => {
      if (active && active.rec === rec) active = null;
      btn.classList.remove('listening');
      btn.setAttribute('aria-pressed', 'false');
    };
    try { rec.start(); } catch (e) {
      active = null;
      btn.classList.remove('listening');
      btn.setAttribute('aria-pressed', 'false');
    }
  }

  /* Wrap every [data-mic] field in .mic-wrap and append a mic button.
     Idempotent — safe to call after every re-render. No-op when the browser
     has no speech recognition (buttons simply never appear). */
  function enhance(root) {
    if (!supported) return 0;
    root = root || document;
    const fields = root.querySelectorAll('input[data-mic], textarea[data-mic]');
    let added = 0;
    fields.forEach(el => {
      if (el.closest('.mic-wrap')) return;
      const wrap = document.createElement('span');
      wrap.className = 'mic-wrap';
      el.parentNode.insertBefore(wrap, el);
      wrap.appendChild(el);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'mic-btn';
      btn.innerHTML = MIC_ICON;
      btn.setAttribute('aria-label', 'Speak into ' + labelText(el));
      btn.setAttribute('aria-pressed', 'false');
      btn.addEventListener('click', () => startFor(el, btn));
      wrap.appendChild(btn);
      added++;
    });
    return added;
  }

  // Stop any running recognition when a form is submitted or the page unloads
  document.addEventListener('submit', stopActive, true);
  window.addEventListener('pagehide', stopActive);

  return { parseSpeechNumber, supported, enhance, stopActive, langOf };
});
