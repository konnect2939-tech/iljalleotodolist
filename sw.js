// 서비스 워커: 앱 파일만 저장해서 인터넷이 없어도 열리게 함. 할 일은 IndexedDB에 있고 여기서 다루지 않음
// 배포한 것에서만 켜짐 (js/pwa.js). scripts/deploy-pages.ps1이 VERSION을 커밋 번호로 바꿈 → 새 배포 = 새 캐시
const VERSION = 'eea721d', CACHE = `todo-${VERSION}`; // 같은 주소를 쓰는 메모의 캐시(memo-)는 건드리지 않음
const V = `?v=${VERSION}`;
// js/vendor/supabase.js는 로그인할 때만 받으므로 뺌 (받으면 그때 저장됨)
const FILES = ['./', `css/style.css${V}`, `locales/ko.js${V}`, ...['logic', 'look', 'db', 'samples', 'zip', 'config', 'sync', 'auth', 'pwa', 'app'].map(f => `js/${f}.js${V}`),
  'data/forms.json', 'manifest.webmanifest', 'icons/icon.svg', 'icons/google.svg', 'icons/kakao.svg', 'icons/icon-192.png'];

self.addEventListener('install', e => e.waitUntil(caches.open(CACHE)
  .then(c => c.addAll(FILES.map(f => f.includes('?') ? f : new Request(f, { cache: 'reload' })))) // 번호 없는 파일은 브라우저에 남은 옛것 말고 새로
  .then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys()
  .then(keys => Promise.all(keys.filter(k => k.startsWith('todo-') && k !== CACHE).map(k => caches.delete(k))))
  .then(() => self.clients.claim())));

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return; // 로그인과 동기화는 그대로 인터넷으로
  e.respondWith(req.mode === 'navigate' ? page(req) : file(req));
});
// 화면은 인터넷 먼저(3초) → 새 배포가 바로 보임. 안 되면 저장한 것. 주소의 로그인 정보가 남지 않게 여기서는 저장하지 않음
async function page(req) {
  try { return await Promise.race([fetch(req), new Promise((_, no) => setTimeout(no, 3000))]); } catch { return (await (await caches.open(CACHE)).match('./')) || Response.error(); }
}
async function file(req) {
  const c = await caches.open(CACHE), hit = await c.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) c.put(req, res.clone()).catch(() => {});
  return res;
}
