// 동기화: 로그인한 사용자만. 기기에 먼저 저장 → 올릴 목록(DB의 queue) → 서버 (docs/data-model.md 5번)
// 실시간 연결은 쓰지 않음: 앱을 열 때, 화면으로 돌아올 때, 저장한 뒤에 맞춤
const Sync = (() => {
  const ORDER = ['forms', 'boxes', 'cards', 'items', 'past'], PAGE = 1000, CHUNK = 500, RETRY = 30e3;
  const OVERLAP = 30e3; // 서버에서 동시에 저장되던 줄을 놓치지 않게 조금 앞부터 다시 받음
  let sb = null, user = null, running = null, again = false, pulledAt = 0, timer, changed = () => {};
  const ok = ({ data, error }) => { if (error) throw error; return data; };

  async function pull(from, who) {
    const marks = { ...(await DB.sync())?.pulled };
    let n = 0;
    for (const t of ORDER) {
      let after = `synced_at.gte."${new Date(Math.max(0, Date.parse(marks[t] || 0) - OVERLAP)).toISOString()}"`, rows;
      do {
        rows = ok(await from.from(`todo_${t}`).select('*').or(after).order('synced_at').order('id').limit(PAGE));
        if (sb !== from) return n;
        if (!rows.length) break;
        const got = await DB.receive(who, t, rows), last = rows.at(-1);
        n += got.changed;
        if (got.again) for (const k of ['cards', 'items', 'past']) delete marks[k];
        marks[t] = last.synced_at;
        after = `synced_at.gt."${last.synced_at}",and(synced_at.eq."${last.synced_at}",id.gt.${last.id})`;
      } while (rows.length === PAGE);
      await DB.pulled(who, marks); // 표 하나를 끝까지 받은 뒤에만
    }
    return n;
  }
  async function push(from) {
    for (const [t, rows, clean] of await DB.outbox()) for (let i = 0; i < rows.length; i += CHUNK) {
      if (sb !== from) return;
      ok(await from.from(`todo_${t}`).upsert(clean.slice(i, i + CHUNK)));
      await DB.sent(t, rows.slice(i, i + CHUNK));
    }
  }
  // 한 번에 하나만. 실패하면 목록에 남아 있다가 30초 뒤, 인터넷이 이어질 때, 화면으로 돌아올 때 다시
  function run() {
    if (!sb) return Promise.resolve();
    again = true;
    return running ||= (async () => {
      const from = sb, who = user;
      clearTimeout(timer);
      let n = 0, whole = false;
      try {
        while (again && sb === from) {
          again = false;
          // 받고 나서 올림 → 다른 기기에서 지운 박스인지 알고 올림
          if (Date.now() - pulledAt > 60e3) { n += await pull(from, who); pulledAt = Date.now(); }
          try { await push(from); } catch (e) {
            if (e.code !== '23503' || whole) throw e; // 23503: 오래 꺼져 있던 사이 서버에서 박스가 사라짐 → 이 기기의 것을 모두 다시 올림
            whole = again = true;
            await DB.requeue();
          }
        }
      } catch (e) {
        console.warn('[sync]', e.code || '', e.message);
        pulledAt = 0;
        if (sb === from) timer = setTimeout(run, RETRY);
      } finally { running = null; }
      if (n) changed();
    })();
  }
  const soon = () => { if (sb && !running) { clearTimeout(timer); timer = setTimeout(run, 800); } else again = true; };
  const look = () => { if (Date.now() - pulledAt > 5e3) pulledAt = 0; return run(); }; // 화면으로 돌아왔을 때

  // 이 기기에 다른 계정의 내용이 있으면 false (섞지 않고 먼저 물음)
  async function start(client, id) {
    const s = await DB.sync();
    if (s && s.user !== id) return false;
    if (!s) await DB.link(id);
    [sb, user, pulledAt] = [client, id, 0];
    run();
    return true;
  }
  async function stop() {
    sb = user = null;
    clearTimeout(timer);
    await running;
  }
  // 로그아웃: 다 올린 뒤에만 이 기기의 내용을 지움. 못 올렸으면 false
  async function leave() {
    const [client, id] = [sb, user];
    await running;
    await run();
    await stop();
    if (await DB.wipe()) return true;
    if (client) start(client, id);
    return false;
  }
  function init(onChange) {
    changed = onChange;
    document.addEventListener('visibilitychange', () => document.hidden ? run() : look());
    addEventListener('focus', look);
    addEventListener('online', look);
  }
  return { init, start, stop, leave, soon };
})();
