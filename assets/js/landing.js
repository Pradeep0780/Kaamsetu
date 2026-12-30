/* Landing page: auth modal, login / sign-up / Google */
(async function () {
  const { Auth, $, $$, toast, hasSupabase } = KS;
  const modal = $('#authModal');
  const errBox = $('#authErr');
  const okBox = $('#authOk');

  const GSTIN = KS.GSTIN;
  function showMsg(el, msg) { el.textContent = msg || ''; el.classList.toggle('hidden', !msg); }
  function resetAuthForms() {
    const lf = $('#loginForm');
    const sf = $('#signupForm');
    if (lf) lf.reset();
    if (sf) sf.reset();
    $$('#loginForm input, #signupForm input').forEach(el => { el.value = ''; });
    showMsg(errBox, '');
    showMsg(okBox, '');
  }
  function setTab(tab) {
    resetAuthForms();
    $$('.tab').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
    $('#loginForm').classList.toggle('hidden', tab !== 'login');
    $('#signupForm').classList.toggle('hidden', tab !== 'signup');
    $('#authTitle').textContent = tab === 'login' ? 'Welcome back' : 'Create your shop account';
    $('#authSub').textContent = tab === 'login' ? 'Log in to manage your shop.' : 'Start tracking your shop in about 2 minutes.';
  }
  const openModal = tab => { modal.classList.add('open'); setTab(tab); };
  const closeModal = () => { modal.classList.remove('open'); resetAuthForms(); };

  resetAuthForms();
  setTimeout(resetAuthForms, 50);

  $$('[data-open-auth]').forEach(b => b.addEventListener('click', () => openModal(b.dataset.openAuth)));
  $$('[data-close]').forEach(b => b.addEventListener('click', closeModal));
  $$('.tab').forEach(b => b.addEventListener('click', () => setTab(b.dataset.tab)));
  modal.addEventListener('click', e => { if (e.target === modal) closeModal(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeModal(); });

  // Mode note only in demo mode; the Supabase-backed mode needs no extra note.
  const modeNote = $('#modeNote');
  if (hasSupabase()) {
    modeNote.classList.add('hidden');
  } else {
    modeNote.textContent = 'Demo mode: accounts are saved in this browser. Add Supabase keys in assets/js/config.js for real Google sign-in.';
  }

  // If already signed in, the nav button goes straight to the dashboard
  async function syncNavAuth() {
    const existing = await Auth.current();
    const nl = $('#navLogin');
    if (!nl) return;
    if (existing) {
      nl.textContent = 'Go to dashboard';
      nl.onclick = () => (location.href = 'dashboard.html');
    } else {
      nl.textContent = 'Log in';
      nl.onclick = () => openModal('login');
    }
  }
  await syncNavAuth();
  window.addEventListener('pageshow', e => {
    resetAuthForms();
    if (e.persisted) location.reload();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      syncNavAuth();
      if (!modal.classList.contains('open')) resetAuthForms();
    }
  });

  async function run(btn, fn) {
    const label = btn.textContent;
    btn.disabled = true; btn.textContent = 'Please wait…';
    showMsg(errBox, ''); showMsg(okBox, '');
    try { await fn(); }
    catch (err) { showMsg(errBox, err.message || 'Something went wrong. Please try again.'); }
    finally { btn.disabled = false; btn.textContent = label; }
  }

  $('#loginForm').addEventListener('submit', e => {
    e.preventDefault();
    const f = new FormData(e.target);
    const email = String(f.get('email') || '').trim();
    const password = String(f.get('password') || '');
    if (!email || !password) return showMsg(errBox, 'Please enter your email and password.');
    run(e.submitter || e.target.querySelector('button'), async () => {
      await Auth.signIn({ email, password });
      resetAuthForms();
      toast('Welcome back!');
      location.href = 'dashboard.html';
    });
  });

  $('#signupForm').addEventListener('submit', e => {
    e.preventDefault();
    const f = new FormData(e.target);
    const data = {
      shop: String(f.get('shop') || '').trim(),
      gst: String(f.get('gst') || '').trim().toUpperCase(),
      name: String(f.get('name') || '').trim(),
      email: String(f.get('email') || '').trim(),
      password: String(f.get('password') || '')
    };
    if (!data.shop || !data.name || !data.email) return showMsg(errBox, 'Please fill in all the fields.');
    if (!/^[^\s@]+@[^\s@]+\.[A-Za-z]{2,}$/.test(data.email)) return showMsg(errBox, 'Wrong email format. Please enter a valid email address.');
    if (data.gst && !GSTIN.test(data.gst)) return showMsg(errBox, 'GST number looks incorrect. It should be 15 characters, e.g. 22AAAAA0000A1Z5. Leave it blank if you do not have one.');
    if (data.password.length < 6) return showMsg(errBox, 'Password must be at least 6 characters.');
    if (data.password !== f.get('confirm')) return showMsg(errBox, 'The two passwords do not match.');
    run(e.submitter || e.target.querySelector('button'), async () => {
      const res = await Auth.signUp(data);
      if (res && res.needsConfirm) {
        setTab('login');
        showMsg(okBox, 'Account created! Log in with your email and password.');
        return;
      }
      resetAuthForms();
      toast('Account created. Welcome to KAAMSETU!');
      location.href = 'dashboard.html';
    });
  });

  async function enterAsGuest(btn) {
    run(btn, async () => {
      await Auth.guest();
      toast('Test account ready. Sample data loaded.');
      location.href = 'dashboard.html';
    });
  }
  $('#guestBtn').addEventListener('click', e => enterAsGuest(e.currentTarget));
  $('#heroGuest').addEventListener('click', e => enterAsGuest(e.currentTarget));

  $('#googleBtn').addEventListener('click', e => {
    run(e.currentTarget, async () => {
      await Auth.google();
      if (!hasSupabase()) { toast('Signed in with Google (demo account)'); location.href = 'dashboard.html'; }
    });
  });

  // About-section "Download Android app": use Chrome's install prompt (which
  // installs this PWA as a WebAPK on Android); fall back to manual instructions.
  let deferredInstall = null;
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferredInstall = e; });
  const installBtn = $('#installAppBtn');
  if (installBtn) {
    installBtn.addEventListener('click', async () => {
      if (deferredInstall) {
        deferredInstall.prompt();
        try {
          const choice = await deferredInstall.userChoice;
          if (choice && choice.outcome === 'accepted') toast('Installing KAAMSETU on your phone…');
        } catch (_) { /* user dismissed */ }
        deferredInstall = null;
        return;
      }
      const hint = $('#installAppHint');
      if (hint) hint.hidden = false;
      toast('Use the browser menu to install KAAMSETU.');
    });
    window.addEventListener('appinstalled', () => toast('KAAMSETU installed on your phone!'));
  }

  // Quick language switcher (English ⇄ हिन्दी) on the landing navbar
  const langBtn = $('#landLangBtn');
  if (langBtn) {
    let cur = 'en';
    try { cur = localStorage.getItem('ks:lang') || 'en'; } catch (e) { /* private mode */ }
    langBtn.textContent = cur === 'hi' ? 'EN' : 'हिन्दी';
    langBtn.addEventListener('click', () => {
      const next = cur === 'hi' ? 'en' : 'hi';
      try { localStorage.setItem('ks:lang', next); } catch (e) { /* private mode */ }
      location.reload();
    });
  }

  // Voice entry for the sign-up form fields (mic buttons appear only in supported browsers)
  if (window.KAAMSETU_VOICE && window.KAAMSETU_VOICE.enhance) {
    window.KAAMSETU_VOICE.enhance(document.getElementById('signupForm'));
  }
})();
