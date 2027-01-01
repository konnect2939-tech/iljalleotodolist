// 설정 판: 홈 화면에 추가(앱처럼 설치), 개인정보처리방침. 오프라인은 sw.js
const Pwa = (() => {
  const $ = id => document.getElementById(id), HINT = 'todo.v1.safariHint';
  const version = new URL(document.currentScript.src).searchParams.get('v'); // 배포할 때 붙는 커밋 번호. 개발 중에는 없음
  const installed = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  // 사파리와 아이폰의 모든 브라우저: 7일 동안 안 쓰면 저장한 것을 지울 수 있음. 홈 화면에 추가한 앱은 빼 줌 (webkit.org/tracking-prevention)
  const webkit = navigator.vendor === 'Apple Computer, Inc.', ios = webkit && navigator.maxTouchPoints > 0;
  let prompt = null;

  function open() {
    $('install').hidden = !prompt;
    $('install-info').textContent = installed() ? '' : ios ? T.installIos : webkit ? T.installMac : '';
    $('settings').showModal();
  }
  function init({ say, used }) {
    if (version && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(e => console.info('[pwa]', e.name)); // 안 되어도 앱은 그대로
    if (navigator.vendor) navigator.storage?.persist?.().catch(() => {}); // 공간이 모자라도 먼저 지우지 않게. 파이어폭스는 창을 띄워 물어보므로 뺌
    for (const [id, text] of [['settings-title', T.settings], ['install', T.install], ['privacy', T.auth.agreeLink], ['version', version ? T.version(version) : '']]) $(id).textContent = text;
    $('install').onclick = async () => { $('settings').close(); const p = prompt; prompt = null; await p.prompt(); };
    if (!webkit || installed() || !used || Auth.user()) return;
    try { if (localStorage.getItem(HINT)) return; localStorage.setItem(HINT, '1'); } catch { return; }
    say(T.safariHint, open, T.seeMore); // 할 일을 적은 뒤 다시 열었을 때 한 번만
  }
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); prompt = e; });
  addEventListener('appinstalled', () => { prompt = null; });
  return { init, open };
})();
