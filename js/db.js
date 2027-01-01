// 기기 저장 (IndexedDB). 표마다 한 줄씩, 바뀐 줄만 쓰고 올릴 목록(queue)에도 한 번에 적음 (docs/data-model.md)
const DB = (() => {
  const TABLES = ['boxes', 'cards', 'items', 'past'], ALL = [...TABLES, 'forms', 'meta', 'queue'];
  const OLD = '2000-01-01T00:00:00.000Z'; // 처음 넣은 예시의 고친 시각, 완전히 지운 기록의 지운 시각
  let db;
  const open = () => new Promise((ok, no) => {
    const r = indexedDB.open('todo.v1', 3);
    r.onupgradeneeded = () => { // 2: forms, 3: queue
      for (const t of ALL) if (!r.result.objectStoreNames.contains(t)) r.result.createObjectStore(t, { keyPath: 'id' });
      markAll(r.transaction);
    };
    r.onsuccess = () => { db = r.result; db.onversionchange = () => db.close(); ok(); };
    r.onerror = () => no(r.error);
  });
  // fn이 부른 쓰기가 모두 되거나 모두 안 됨. 끝난 뒤에 돌려줌
  const run = (mode, fn) => new Promise((ok, no) => {
    const tx = db.transaction(ALL, mode), out = fn(tx);
    tx.oncomplete = () => ok(out);
    tx.onabort = () => no(tx.error);
  });

  // ── 올릴 목록: 로그인 전에도 적어 둠 → 첫 로그인 때 그대로 올림 ──
  const mark = (tx, t, id) => tx.objectStore('queue').put({ id: `${t}/${id}`, t, key: id });
  const write = (tx, t, row) => { tx.objectStore(t).put(row); mark(tx, t, row.id); };
  const drop = (tx, t, id) => { tx.objectStore(t).delete(id); tx.objectStore('queue').delete(`${t}/${id}`); };
  function markAll(tx) { // 손대지 않은 예시 양식은 어느 기기에나 있으므로 빼고 모두
    for (const t of [...TABLES, 'forms']) tx.objectStore(t).getAll().onsuccess = e => { for (const x of e.target.result) if (t !== 'forms' || x.updated_at !== OLD) mark(tx, t, x.id); };
  }

  // 박스 하나 ↔ 표의 줄들
  function rows({ cards, past, ...box }) {
    return {
      boxes: [box],
      cards: cards.map(({ items, ...c }, k) => ({ ...c, box_id: box.id, position: c.position ?? k })),
      items: cards.flatMap(c => c.items.map((t, k) => ({ ...t, card_id: c.id, position: t.position ?? k }))),
      past: past.map(p => ({ ...p, box_id: box.id })),
    };
  }
  function put(tx, before, after, now) { // after가 없으면 박스를 지움
    const a = before ? rows(before) : {}, b = after ? rows(after) : {};
    for (const t of TABLES) {
      const old = new Map((a[t] || []).map(r => [r.id, r]));
      for (const r of b[t] || []) {
        if (JSON.stringify(old.get(r.id)) !== JSON.stringify(r)) write(tx, t, { ...r, deleted_at: null });
        old.delete(r.id);
      }
      for (const r of old.values()) write(tx, t, { ...r, deleted_at: now, updated_at: now }); // 추가를 되돌린 줄
    }
  }
  const save = (before, after, now) => run('readwrite', tx => { put(tx, before, after, now); });

  const all = async () => (await run('readonly', tx => TABLES.map(t => tx.objectStore(t).getAll()))).map(r => r.result);
  async function read(trash) { // 휴지통의 박스는 그때 함께 지운 줄만 (먼저 따로 지운 할 일은 빼고)
    const got = await all(), at = x => x.deleted_at || null, stamp = list => new Map(list.map(x => [x.id, at(x)]));
    const of = (list, key, parent) => list.filter(x => parent.has(x[key]) && parent.get(x[key]) === at(x));
    const boxes = got[0].filter(x => !!at(x) === trash && at(x) !== OLD), cards = of(got[1], 'box_id', stamp(boxes)), items = of(got[2], 'card_id', stamp(cards)), past = of(got[3], 'box_id', stamp(boxes));
    const group = (list, key, sort) => {
      const m = new Map();
      for (const { [key]: k, deleted_at, ...x } of list.sort(sort)) m.has(k) ? m.get(k).push(x) : m.set(k, [x]);
      return m;
    };
    const byPos = (a, b) => a.position - b.position || (a.id < b.id ? -1 : 1);
    const ofCard = group(items, 'card_id', byPos), ofBox = group(cards, 'box_id', byPos), pastOf = group(past, 'box_id', (a, b) => a.round - b.round);
    return boxes.sort((a, b) => a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : 0)
      .map(({ deleted_at, ...b }) => ({ ...b, ...(trash && { deleted_at }), cards: (ofBox.get(b.id) || []).map(c => ({ ...c, items: ofCard.get(c.id) || [] })), past: pastOf.get(b.id) || [] }));
  }
  const load = () => read(false), trash = () => read(true);
  const revive = (box, now) => run('readwrite', tx => {
    for (const [t, list] of Object.entries(rows(box))) for (const r of list) write(tx, t, { ...r, deleted_at: null, updated_at: now });
  });
  // 되돌릴 수 없게 지움: 고른 박스와 그 안의 모든 줄, 그리고 before보다 먼저 지운 줄
  // 로그인한 적이 있으면 고른 박스는 내용을 비운 "지운 기록"을 올려 다른 기기에서도 지움. 기록은 올라간 뒤 다음에 켤 때 지워짐
  const BLANK = { boxes: { name: '', form_name: '', done_at: null }, cards: { name: '' }, items: { text: '', note: '', done_at: null }, past: { body: [] } };
  async function erase(ids, before = '', now = '') {
    const linked = await sync(), waiting = new Set((await run('readonly', tx => tx.objectStore('queue').getAllKeys())).result), gone = new Set(ids), old = new Set(), out = [];
    (await all()).forEach((list, n) => { // 박스 → 카드 → 할 일 순서라 안의 것도 따라 지워짐
      const t = TABLES[n], within = (set, x) => set.has(x.id) || set.has(x.box_id) || set.has(x.card_id);
      for (const x of list) {
        if (within(gone, x)) { gone.add(x.id); out.push([t, x, !!linked]); }
        else if (within(old, x) || (x.deleted_at && x.deleted_at < before)) {
          if (linked && waiting.has(`${t}/${x.id}`)) continue; // 지웠다고 알린 뒤에
          old.add(x.id);
          out.push([t, x, false]);
        }
      }
    });
    if (out.length) await run('readwrite', tx => { for (const [t, x, tell] of out) tell ? write(tx, t, { ...x, ...BLANK[t], deleted_at: OLD, updated_at: now }) : drop(tx, t, x.id); });
  }
  // 양식은 한 줄씩. 지우기와 되살리기도 deleted_at만 바꿔 저장
  const saveForms = list => run('readwrite', tx => { for (const f of list) write(tx, 'forms', f); });
  const forms = async () => (await run('readonly', tx => tx.objectStore('forms').getAll())).result.filter(f => !f.deleted_at).sort((a, b) => a.position - b.position || (a.id < b.id ? -1 : 1));

  const seeded = async id => !!(await run('readonly', tx => tx.objectStore('meta').get(id))).result;
  // 처음 한 번만. 두 탭이 동시에 열려도 add가 한쪽만 성공함
  const seed = (id, now, { boxes = [], forms = [] }) => run('readwrite', tx => {
    tx.objectStore('meta').add({ id, at: now });
    for (const b of boxes) put(tx, null, b, now);
    for (const f of forms) tx.objectStore('forms').put(f);
  }).catch(e => { if (e?.name !== 'ConstraintError') throw e; }); // 다른 탭이 먼저 넣음

  // ── 동기화 (sync.js) ──
  const TIMES = ['created_at', 'updated_at', 'deleted_at', 'done_at'], BASE = ['id', 'created_at', 'updated_at', 'deleted_at'];
  const COLS = { forms: ['name', 'body', 'color', 'icon', 'position'], boxes: ['name', 'form_name', 'color', 'icon', 'round', 'done_at'], cards: ['box_id', 'name', 'position'], items: ['card_id', 'text', 'note', 'position', 'done_at'], past: ['box_id', 'round', 'body'] };
  const sync = async () => (await run('readonly', tx => tx.objectStore('meta').get('sync'))).result; // { user, pulled: { 표: 어디까지 받았는지 } }
  const link = user => run('readwrite', tx => { tx.objectStore('meta').put({ id: 'sync', user, pulled: {} }); });
  // 그 사이 로그아웃했거나 계정이 바뀌었으면 아무것도 쓰지 않음
  const mine = (tx, user, fn) => { tx.objectStore('meta').get('sync').onsuccess = e => { if (e.target.result?.user === user) fn(e.target.result); }; };
  const pulled = (user, marks) => run('readwrite', tx => mine(tx, user, s => tx.objectStore('meta').put({ ...s, pulled: marks })));
  const later = (a, b) => new Date(Math.max(Date.parse(a), Date.parse(b)) + 1).toISOString();
  // 서버에서 받은 줄. 줄마다 늦게 고친 쪽을 남김. 돌려주는 값: { changed, again: 안의 줄을 처음부터 다시 받아야 함 }
  async function receive(user, t, rows) {
    const out = { changed: 0, again: false };
    const kids = (tx, id, fn) => { // 박스 안의 모든 줄
      for (const k of ['cards', 'past']) tx.objectStore(k).getAll().onsuccess = e => {
        const list = e.target.result.filter(x => x.box_id === id), cards = new Set(list.map(x => x.id));
        for (const x of list) fn(k, x);
        if (k === 'cards') tx.objectStore('items').getAll().onsuccess = e => { for (const x of e.target.result) if (cards.has(x.card_id)) fn('items', x); };
      };
    };
    await run('readwrite', tx => mine(tx, user, () => {
      for (const raw of rows) {
        const r = Object.fromEntries([...BASE, ...COLS[t]].map(c => [c, TIMES.includes(c) && raw[c] ? new Date(raw[c]).toISOString() : raw[c]]));
        tx.objectStore(t).get(r.id).onsuccess = e => {
          const old = e.target.result;
          if (old && old.updated_at >= r.updated_at) {
            // 다른 기기가 지운 박스를 여기서 더 늦게 고침 → 안의 줄도 지워지지 않게
            if (t === 'boxes' && r.deleted_at && !old.deleted_at) kids(tx, r.id, (k, x) => { if (!x.deleted_at && x.updated_at <= r.updated_at) write(tx, k, { ...x, updated_at: later(x.updated_at, r.updated_at) }); });
            return;
          }
          if (!old && r.deleted_at === OLD && t !== 'forms') return;
          drop(tx, t, r.id);
          if (r.deleted_at !== OLD || t === 'forms') tx.objectStore(t).put(r);
          out.changed++;
          // 여기서 지운 박스를 다른 기기가 더 늦게 고침 → 같이 지운 줄도 되살림. 완전히 지운 것은 서버의 것을 다시 받음
          if (t === 'boxes' && old?.deleted_at && !r.deleted_at) {
            if (old.deleted_at === OLD) out.again = true;
            kids(tx, r.id, (k, x) => { if (x.deleted_at === old.deleted_at) x.deleted_at === OLD ? drop(tx, k, x.id) : write(tx, k, { ...x, deleted_at: null, updated_at: later(x.updated_at, old.updated_at) }); });
          }
        };
      }
    }));
    return out;
  }
  // 올릴 줄 [[표, 줄들], …] (넣는 순서대로). 서버가 못 받는 글자 때문에 나머지까지 막히지 않게 뺌
  async function outbox() {
    const [queue, ...lists] = (await run('readonly', tx => ['queue', 'forms', ...TABLES].map(t => tx.objectStore(t).getAll()))).map(r => r.result);
    const want = new Set(queue.map(q => q.id)), none = c => TIMES.includes(c) ? null : c === 'position' ? 0 : c === 'round' ? 1 : c === 'body' ? [] : '';
    return ['forms', ...TABLES].map((t, n) => [t, lists[n].filter(x => want.has(`${t}/${x.id}`))]).filter(([, rows]) => rows.length).map(([t, rows]) => [t, rows, rows.map(x =>
      JSON.parse(JSON.stringify(Object.fromEntries([...BASE, ...COLS[t]].map(c => [c, x[c] ?? none(c)]))), (k, v) => typeof v === 'string' ? v.replace(/\0|[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g, '') : v))]);
  }
  const sent = (t, rows) => run('readwrite', tx => { // 올리는 동안 다시 바뀐 줄은 목록에 남김
    for (const x of rows) tx.objectStore(t).get(x.id).onsuccess = e => { if (JSON.stringify(e.target.result) === JSON.stringify(x)) tx.objectStore('queue').delete(`${t}/${x.id}`); };
  });
  const requeue = () => run('readwrite', markAll);
  // 이 기기의 내용을 모두 지움. force가 아니면 못 올린 것이 있을 때 지우지 않고 false
  async function wipe(force) {
    const out = { done: false };
    await run('readwrite', tx => {
      tx.objectStore('queue').count().onsuccess = e => { if (!e.target.result || force) { for (const t of ALL) tx.objectStore(t).clear(); out.done = true; } };
    });
    return out.done;
  }
  return { open, load, save, trash, revive, erase, forms, saveForms, seeded, seed, sync, link, pulled, receive, outbox, sent, requeue, wipe };
})();
