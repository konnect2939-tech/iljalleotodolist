// 로그인: 구글 · 카카오 · 이메일 (메모의 auth.js를 고쳐 씀. 계정은 메모와 같음)
// 로그인한 적 없으면 서버에 한 번도 접속하지 않고 supabase.js도 받지 않음. 받는 때는
// ① 로그인 창에서 버튼을 누를 때 ② 저장된 로그인이 있을 때 ③ 주소에 로그인 정보가 있을 때(구글·카카오, 메일 링크)
const Auth = (() => {
  const $ = id => document.getElementById(id), A = T.auth;
  const KEY = 'todo.v1.auth', STARTED = 'todo.v1.authStarted'; // 메모와 저장소를 함께 쓸 수 있어 이름을 따로
  // user = 동의까지 한 사용자. pending = 로그인했지만 동의 전 → 아무것도 올리지 않음. 동의는 계정에 기록(agreed_at)하므로 메모에서 했으면 다시 묻지 않음
  let sb = null, user = null, pending = null, mode = 'signin', view = 'main', trusted = false, clash = false, wiped = () => {};

  const stored = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } };
  const params = () => new URLSearchParams(location.hash.slice(1) + '&' + location.search.slice(1));
  const clean = (hash = '') => history.replaceState(history.state, '', location.pathname + hash);
  const redirectTo = () => location.origin + location.pathname;
  const agreed = () => ({ agreed_at: new Date().toISOString() });
  const ok = ({ data, error }) => { if (error) throw error; return data; };
  // 방금 가입된 계정: 첫 로그인이고 만든 지 1시간 안. 동의를 거절하면 이런 계정만 지움
  const isNew = u => Math.abs(Date.parse(u.last_sign_in_at) - Date.parse(u.created_at)) < 60e3 && Math.abs(Date.now() - Date.parse(u.created_at)) < 3600e3;

  async function client() {
    if (sb) return sb;
    if (!window.supabase) await new Promise((done, fail) => {
      const s = document.createElement('script');
      s.src = 'js/vendor/supabase.js';
      s.onload = done;
      s.onerror = () => { s.remove(); fail(Object.assign(new Error('load'), { name: 'AuthRetryableFetchError' })); };
      document.head.append(s);
    });
    if (sb) return sb; // 기다리는 동안 다른 쪽이 먼저 만듦
    sb = window.supabase.createClient(Config.SUPABASE_URL, Config.SUPABASE_KEY, { auth: { detectSessionInUrl: trusted, storageKey: KEY } });
    sb.auth.onAuthStateChange((event, session) => { // 이 안에서 supabase 함수를 기다리면 멈출 수 있음 (공식 문서) → setTimeout
      const was = user?.id, asked = pending?.id, u = session?.user ?? null;
      pending = u && !u.user_metadata?.agreed_at ? u : null;
      user = pending ? null : u;
      if (pending && pending.id !== asked) { $('auth-agree').checked = false; setTimeout(() => { if (view !== 'newpw') open(); }); }
      if (event === 'PASSWORD_RECOVERY') setTimeout(() => open('newpw'));
      if (was !== user?.id) setTimeout(async () => { // 로그인이 저절로 풀려도 기기의 내용은 그대로
        clash = false;
        if (!user) return Sync.stop();
        if (!await Sync.start(sb, user.id)) { clash = true; open(); }
      });
      if ($('auth').open && view !== 'newpw') render();
    });
    return sb;
  }

  // ── 화면 ──
  const msg = s => { $('auth-msg').textContent = s || ''; };
  const errorText = e => A.errors[e?.code] || (e?.name === 'AuthRetryableFetchError' || !navigator.onLine ? A.errors.network : A.errors.other);
  function render() {
    if (!pending && view === 'consent') view = 'main';
    if (!user && ['account', 'delete', 'other'].includes(view)) view = 'main';
    if (view === 'main') view = clash ? 'other' : user ? 'account' : pending ? 'consent' : 'main';
    const fresh = view === 'consent' && isNew(pending), signup = view === 'main' && mode === 'signup';
    $('auth-title').textContent = { main: A[mode], consent: fresh ? A.welcome : A.confirm, link: A.linkTitle, account: A.account, other: A.otherTitle, newpw: A.newpw, delete: A.delete }[view];
    for (const el of document.querySelectorAll('#auth [data-view]')) el.hidden = el.dataset.view !== view;
    $('auth-agree-row').hidden = view !== 'consent' && !signup;
    $('auth-user').textContent = user ? A.signedInAs(user.email || '') : '';
    $('auth-no').textContent = fresh ? A.refuse : A.signOut;
    $('auth-password').hidden = mode === 'reset';
    $('auth-password').required = mode !== 'reset';
    $('auth-password').autocomplete = signup ? 'new-password' : 'current-password';
    $('auth-submit').textContent = { signin: A.signin, signup: A.join, reset: A.sendReset }[mode];
    $('auth-submit').disabled = signup && !$('auth-agree').checked;
    $('auth-yes').disabled = !$('auth-agree').checked;
    for (const b of document.querySelectorAll('#auth [data-mode]')) b.hidden = mode === 'signin' ? b.dataset.mode === 'signin' : b.dataset.mode !== 'signin';
  }
  function open(v = 'main') {
    view = v;
    msg();
    render();
    if (!$('auth').open) $('auth').showModal();
  }
  async function run(btn, fn) { // 요청 중에는 버튼을 막음
    btn.disabled = true;
    msg();
    try { await fn(); } catch (e) { console.info('[auth]', e?.code || e?.name); msg(errorText(e)); } finally { btn.disabled = false; render(); }
  }

  async function submit() {
    const email = $('auth-email').value.trim(), password = $('auth-password').value, { auth } = await client();
    if (mode === 'signin') ok(await auth.signInWithPassword({ email, password }));
    else if (mode === 'signup') { if (!ok(await auth.signUp({ email, password, options: { emailRedirectTo: redirectTo(), data: agreed() } })).session) msg(A.checkEmail); }
    else { ok(await auth.resetPasswordForEmail(email, { redirectTo: redirectTo() })); msg(A.resetSent); }
    $('auth-password').value = '';
  }
  async function social(provider) {
    const { auth } = await client();
    sessionStorage.setItem(STARTED, Date.now());
    ok(await auth.signInWithOAuth({ provider, options: { redirectTo: redirectTo(), queryParams: { prompt: 'select_account' } } }));
  }
  const local = () => sb.auth.signOut({ scope: 'local' }); // 이 기기만. 메모와 다른 기기의 로그인은 그대로
  async function refuse() {
    if (isNew(pending)) ok(await sb.rpc('delete_my_account'));
    ok(await local());
  }
  async function signOut() {
    if (!await Sync.leave()) throw { code: 'pending' };
    await local();
    wiped();
  }
  async function remove() { // 계정 삭제: 메모의 함수를 함께 씀 → 두 앱의 내용이 모두 지워짐
    ok(await sb.rpc('delete_my_account'));
    await Sync.stop();
    await DB.wipe(true);
    await local();
    wiped();
  }
  async function replace() { // 다른 계정의 내용을 지우고 이 계정으로
    await DB.wipe(true);
    wiped();
  }

  // 로그인 정보가 든 주소는 누구나 만들 수 있음 (남의 계정으로 로그인되면 내 할 일이 그 계정에 올라감)
  // → 이 탭에서 방금 시작했거나 이미 로그인한 계정이 아니면 먼저 묻고, 그 전에는 쓰지 않음
  function tokenUser(token) { // 표시용. 진짜인지는 서버가 확인
    try {
      const c = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')), x => x.charCodeAt(0))));
      return c.sub ? { id: c.sub, email: c.email || c.sub } : null;
    } catch { return null; }
  }
  function askLink(email) {
    open('link');
    $('auth-link-info').textContent = A.linkInfo(email);
    return new Promise(done => {
      $('auth-link-go').onclick = () => { done(true); $('auth').close(); };
      $('auth-link-no').onclick = () => $('auth').close();
      $('auth').addEventListener('close', () => done(false), { once: true });
    });
  }

  async function init({ onWiped, onExport }) {
    wiped = onWiped;
    for (const el of document.querySelectorAll('#auth [data-t]')) el.textContent = A[el.dataset.t];
    for (const [id, text] of [['auth-email', A.email], ['auth-password', A.password], ['auth-newpw', A.newpwHint]]) { $(id).placeholder = text; $(id).setAttribute('aria-label', text); }
    const click = (id, fn) => { $(id).onclick = () => run($(id), fn); };
    for (const b of document.querySelectorAll('#auth [data-provider]')) b.onclick = () => run(b, () => social(b.dataset.provider));
    for (const b of document.querySelectorAll('#auth [data-mode]')) b.onclick = () => { mode = b.dataset.mode; msg(); render(); $('auth-email').focus(); };
    $('auth-form').onsubmit = e => { e.preventDefault(); run($('auth-submit'), submit); };
    $('auth-newpw-form').onsubmit = e => { e.preventDefault(); run($('auth-newpw-go'), async () => { ok(await sb.auth.updateUser({ password: $('auth-newpw').value })); $('auth-newpw').value = ''; view = 'main'; render(); msg(A.passwordChanged); }); };
    $('auth-agree').onchange = render;
    click('auth-yes', async () => { ok(await sb.auth.updateUser({ data: agreed() })); });
    click('auth-no', refuse);
    click('auth-signout', signOut);
    click('auth-delete-go', remove);
    click('auth-other-go', replace);
    click('auth-other-no', async () => { ok(await local()); });
    $('auth-delete').onclick = () => { view = 'delete'; msg(); render(); };
    $('auth-delete-no').onclick = () => { view = 'account'; msg(); render(); };
    $('auth-export').onclick = onExport;
    $('auth-close').onclick = () => $('auth').close();

    const p = params(), token = p.get('access_token'), failed = p.has('error') || p.has('error_description'), at = Number(sessionStorage.getItem(STARTED));
    sessionStorage.removeItem(STARTED);
    if (token || failed || p.has('code')) clean(); // 로그인 정보가 주소에 남지 않게
    if (token) {
      const who = tokenUser(token);
      trusted = !!who && (Date.now() - at < 600e3 || who.id === stored()?.user?.id || await askLink(who.email));
      // 물어본 그 로그인 정보만 되돌려 라이브러리가 읽게 함 (같은 이름이 두 번 든 주소로 속이지 못하게)
      if (trusted) clean('#' + new URLSearchParams([...new Set(p.keys())].filter(Boolean).map(k => [k, p.get(k)])));
    }
    if (stored() || trusted) {
      try { await (await client()).auth.initialize(); } catch (e) { console.info('[auth]', e?.name); } // 인터넷이 없으면 다음에 열 때
      if (trusted) clean();
    }
    if (failed || (token && !tokenUser(token))) { open(); msg(A.errors.link); }
  }
  return { init, open, user: () => user };
})();
