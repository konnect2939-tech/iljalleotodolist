// 계산 규칙 (화면·저장과 상관없는 순수 함수). 앱(Dart)도 같은 tests/logic_cases.json을 통과해야 함
// box = { name, form_name, color, icon, round, done_at, created_at, updated_at, cards: [{ name, items }], past: [{ round, body }] }
// item = { text, done_at, note }. 바꾸는 함수는 받은 박스를 그대로 두고 새 박스를 돌려줌 (되돌리기용)
const Logic = (() => {
  const LOOSE = '할 일'; // 이름 없는 카드·박스의 이름

  // ── 양식 글 (SPEC 3번) ──
  function parseForm(body) {
    const cards = [];
    for (const line of body.split(/\r?\n/)) {
      const head = line.match(/^#{2,3}\s+(?:\d+\.\s*)?(.+)/);
      if (head) { cards.push({ name: head[1].trim(), todos: [] }); continue; }
      const todo = line.match(/^\s*(?:[-*]|\d+\.)\s+(.+)/);
      const text = todo ? todo[1].replace(/^\[[ xX]\]\s*/, '').trim() : '';
      if (!text) continue;
      if (!cards.length) cards.push({ name: LOOSE, todos: [] });
      cards.at(-1).todos.push(text);
    }
    return cards;
  }
  const formText = cards => cards.map(c => [`## ${c.name}`, ...c.todos.map(t => `- [ ] ${t}`)].join('\n')).join('\n\n');

  const sizeOf = cards => ({ cards: cards.length, todos: cards.reduce((n, c) => n + c.todos.length, 0) });
  // [카드] [할 일] [만약] 버튼: pos가 있는 줄 다음에 한 줄 넣고, 바꿔 적을 곳(from~to)을 알려 줌
  function addLine(body, pos, prefix, word) {
    const end = body.indexOf('\n', pos), before = body.slice(0, end < 0 ? body.length : end), card = prefix[0] === '#';
    const gap = !before ? '' : card ? (before.endsWith('\n') ? '\n' : '\n\n') : before.endsWith('\n') ? '' : '\n';
    const from = before.length + gap.length + prefix.length;
    return { body: before + gap + prefix + word + body.slice(before.length), from, to: from + word.length };
  }

  // ── 할 일 한 줄 ──
  const BACK = /([‘'“"])([^’'”"]+)([’'”"](?:으)?로 되돌아)/;
  const isIf = text => text.includes('→'); // 점선 할 일: 그런 일이 생겼을 때만
  // 되돌아갈 카드 번호. 되돌아가는 할 일이 아니거나, 없는 카드나 뒤쪽 카드를 가리키면 -1
  function backTo(box, c, i) {
    const text = box.cards[c].items[i].text, k = text.indexOf('→');
    const m = k < 0 ? null : text.slice(k).match(BACK);
    const to = m ? box.cards.findIndex(x => x.name === m[2]) : -1;
    return to <= c ? to : -1;
  }

  // ── 지금 카드와 개수 ──
  const nextItem = card => card.items.findIndex(t => !isIf(t.text) && !t.done_at); // 없으면 -1
  const isFull = box => box.cards.length > 0 && box.cards.every(c => nextItem(c) < 0);
  function currentCard(box) {
    const k = box.cards.findIndex(c => nextItem(c) >= 0);
    return k < 0 ? Math.max(0, box.cards.length - 1) : k;
  }
  const count = card => ({ did: card.items.filter(t => t.done_at).length, all: card.items.filter(t => t.done_at || !isIf(t.text)).length });
  const countBox = box => box.cards.map(count).reduce((a, b) => ({ did: a.did + b.did, all: a.all + b.all }), { did: 0, all: 0 });

  // ── 바꾸기 ──
  // position은 한 번 정하면 그대로 둠: 앞의 것을 지워도 뒤의 줄이 바뀌지 않아 동기화에서 순서가 어긋나지 않음
  const newItem = (text, now, newId, position) => ({ id: newId(), text, done_at: null, note: '', created_at: now, updated_at: now, position });
  const newBox = (form, now, newId) => ({
    id: newId(), name: '', form_name: form.name, color: form.color, icon: form.icon, round: 1, done_at: null, created_at: now, updated_at: now,
    cards: parseForm(form.body).map((c, k) => ({ id: newId(), name: c.name, created_at: now, updated_at: now, position: k, items: c.todos.map((t, i) => newItem(t, now, newId, i)) })), past: [],
  });
  function edit(box, now, fn) {
    const b = structuredClone(box);
    fn(b);
    b.updated_at = now;
    return b;
  }
  const toggle = (box, c, i, now) => edit(box, now, b => {
    const t = b.cards[c].items[i];
    t.done_at = t.done_at ? null : now;
    t.updated_at = now;
    if (!isFull(b)) b.done_at = null;
  });
  const editItem = (box, c, i, to, now) => edit(box, now, b => { // to = { text, note } 중 바꿀 것
    Object.assign(b.cards[c].items[i], to, { updated_at: now });
    if (!isFull(b)) b.done_at = null; // "~하면 →"을 지워 꼭 할 일이 되었을 때
  });
  const setNote = (box, c, i, note, now) => editItem(box, c, i, { note }, now);
  const dropItem = (box, c, i, now) => edit(box, now, b => { b.cards[c].items.splice(i, 1); });
  const rename = (box, name, now) => edit(box, now, b => { b.name = name; });
  const paint = (box, look, now) => edit(box, now, b => Object.assign(b, look)); // look = { color, icon }
  // 빈 박스: 한 줄에 하나씩 적은 글 → 카드 한 장. 이름이 없으면 첫 줄이 이름
  const bare = line => line.replace(/^\s*(?:[-*]|\d+\.)\s+/, '').replace(/^\s*\[[ xX]\]\s*/, '').trim();
  function fillBlank(box, text, now, newId) {
    const todos = text.split(/\r?\n/).map(bare).filter(Boolean);
    return !todos.length ? box : edit(box, now, b => {
      b.cards = [{ id: newId(), name: LOOSE, created_at: now, updated_at: now, position: 0, items: todos.map((t, i) => newItem(t, now, newId, i)) }];
      b.name ||= todos[0];
    });
  }
  // 만들고 아무것도 안 한 박스 (n = 처음 할 일 수). 이런 박스는 나가면 남기지 않음
  const after = list => (list.at(-1)?.position ?? list.length - 1) + 1; // 맨 뒤의 자리
  // 이름도 안 적고 카드도 안 나눈 종이. 나가면 안의 할 일은 "할 일" 박스로 (gather)
  const isPlain = box => !box.name && !box.form_name && !box.done_at && box.cards.length === 1 && !box.past.length;
  const gather = (loose, box, now) => edit(loose, now, b => { const { items } = b.cards[0]; for (const t of box.cards[0].items) items.push({ ...t, position: after(items), updated_at: now }); });
  // 카드 더하기. named(몇 번째) = 처음 이름. 카드가 한 장일 때의 "할 일"은 이름이 아니므로 함께 바꿈
  function pushCard(b, name, now, newId, named) {
    if (b.cards.length === 1 && b.cards[0].name === LOOSE) Object.assign(b.cards[0], { name: named(1), updated_at: now });
    b.cards.push({ id: newId(), name, created_at: now, updated_at: now, position: after(b.cards), items: [] });
  }
  const addCard = (box, named, now, newId) => edit(box, now, b => pushCard(b, named(b.cards.length + 1), now, newId, named));
  const dropCard = (box, k, now) => edit(box, now, b => { b.cards.splice(k, 1); });
  const renameCard = (box, k, name, now) => edit(box, now, b => { // ‘이 카드’로 되돌아가는 할 일도 같이
    const backs = b.cards.flatMap((c, j) => c.items.filter((t, i) => backTo(b, j, i) === k));
    Object.assign(b.cards[k], { name, updated_at: now });
    for (const t of backs) { const p = t.text.indexOf('→'); Object.assign(t, { text: t.text.slice(0, p) + t.text.slice(p).replace(BACK, (m, a, old, z) => a + name + z), updated_at: now }); }
  });
  // 여러 줄 붙여 넣기: "## 이름"은 새 카드, 나머지는 한 줄이 할 일 하나. split이 아니면 제목도 할 일로
  const addText = (box, k, text, now, newId, named, split) => edit(box, now, b => {
    let c = b.cards[k];
    for (const line of text.split(/\r?\n/)) {
      const head = line.match(/^(#{1,6})\s+(?:\d+\.\s*)?(.+)/), todo = bare(head ? head[2] : line);
      if (!todo || /^-{3,}$/.test(todo)) continue;
      if (!head || !split) c.items.push(newItem(todo, now, newId, after(c.items)));
      else if (head[1] === '#' && !b.name && !b.form_name) b.name = todo;
      else if (b.cards.length === 1 && !c.items.length) Object.assign(c, { name: todo, updated_at: now });
      else { pushCard(b, todo, now, newId, named); c = b.cards.at(-1); }
    }
    b.done_at = null;
  });
  const untouched = (box, n) => !box.cards.length || (!box.name && !box.done_at && !box.past.length && countBox(box).did === 0
    && box.cards.flatMap(c => c.items).length === n && box.cards.every(c => c.items.every(t => !t.note)));
  const addItem = (box, c, text, now, newId) => edit(box, now, b => { const { items } = b.cards[c]; items.push(newItem(text, now, newId, after(items))); b.done_at = null; });
  // 되돌리기: old의 내용으로. 달라지는 카드와 할 일은 고친 시각을 새로 적음 (동기화에서 지금 것보다 늦어야 하므로)
  const restore = (box, old, now) => edit(old, now, b => {
    const cur = new Map(box.cards.flatMap(c => [c, ...c.items]).map(t => [t.id, t]));
    for (const c of b.cards) c.updated_at = cur.get(c.id)?.name === c.name ? cur.get(c.id).updated_at : now;
    for (const t of b.cards.flatMap(c => c.items)) {
      const x = cur.get(t.id);
      if (!x || x.text !== t.text || x.done_at !== t.done_at || x.note !== t.note) t.updated_at = now;
      else t.updated_at = x.updated_at;
    }
  });
  const finish = (box, now) => isFull(box) ? edit(box, now, b => { b.done_at = now; }) : box;
  // 되돌아가기: 그 카드부터 끝까지의 한 일과 메모를 past에 남기고 비움
  function goBack(box, c, i, now, newId) {
    const to = backTo(box, c, i);
    if (to < 0) return box;
    return edit(box, now, b => {
      b.cards[c].items[i].done_at = now;
      const body = b.cards.map((card, k) => ({ no: k + 1, name: card.name, items: card.items.filter(t => t.done_at || t.note).map(({ text, done_at, note }) => ({ text, done_at, note })) }))
        .filter((card, k) => k >= to && card.items.length);
      b.past.push({ id: newId(), round: b.round, body, created_at: now, updated_at: now });
      for (const card of b.cards.slice(to)) for (const t of card.items) if (t.done_at || t.note) Object.assign(t, { done_at: null, note: '', updated_at: now });
      b.round++;
      b.done_at = null;
    });
  }

  // ── 찾기와 휴지통 ──
  const TRASH_DAYS = 30;
  const daysLeft = (iso, now) => Math.max(1, Math.ceil((Date.parse(iso) - Date.parse(now)) / 864e5 + TRASH_DAYS));
  const trashCut = now => new Date(Date.parse(now) - TRASH_DAYS * 864e5).toISOString(); // 이보다 먼저 지운 것은 실제로 지움
  // 박스마다 처음 찾은 것 하나: 할 일과 메모 → 되돌아가기 전에 한 일 → 카드 이름 → 박스와 양식 이름
  function search(boxes, q) {
    const key = s => (s || '').normalize('NFC').toLowerCase(), k = key(q).trim(), has = s => key(s).includes(k);
    const hit = t => has(t.text) || has(t.note), said = t => has(t.text) ? t.text : t.note;
    return !k ? [] : boxes.flatMap(box => {
      for (const [card, c] of box.cards.entries()) { const t = c.items.find(hit); if (t) return [{ box, card, id: t.id, text: said(t) }]; }
      const old = box.past.flatMap(p => p.body).flatMap(c => c.items).find(hit), card = box.cards.findIndex(c => has(c.name));
      return old ? [{ box, text: said(old) }] : card >= 0 ? [{ box, card, text: box.cards[card].name }] : has(titleOf(box)) || has(box.form_name) ? [{ box }] : [];
    });
  }

  // ── 내보내는 글 (SPEC 4번, 정답은 design/sample.md) ──
  const titleOf = box => box.name || box.form_name || (box.cards?.length > 1 ? '새 박스' : LOOSE); // 첫 할 일로 하면 목록에서 같은 말이 두 번 나옴
  function localTime(iso) { // 기기 시간대로: 2026-12-29T09:10:00+09:00
    const d = new Date(iso), off = -d.getTimezoneOffset(), p = n => String(Math.trunc(n)).padStart(2, '0'), a = Math.abs(off);
    return new Date(d.getTime() + off * 60000).toISOString().slice(0, 19) + (off < 0 ? '-' : '+') + p(a / 60) + ':' + p(a % 60);
  }
  function itemLines(t, old) {
    const mark = t.done_at ? '[x] ' : old ? '(안 했음) ' : isIf(t.text) ? '(그럴 때만) ' : '[ ] ';
    const note = (t.note || '').trim();
    return [`- ${mark}${t.text}`, ...(note ? [`  - 메모: ${note.replace(/\s*\n\s*/g, ' / ')}`] : [])];
  }
  function toMarkdown(box) {
    const done = !!box.done_at, now = currentCard(box), cards = box.cards, out = ['---', 'type: todo'];
    // "할 일" 박스의 만든 날은 2000-01-01로 정해 둔 것이라 실제로 적은 날만 씀
    const real = key => [box, ...cards.flatMap(c => c.items)].map(x => x[key] || '').filter(t => t > '2000-01-02').sort();
    const made = real('created_at')[0], changed = real('updated_at').at(-1);
    if (box.form_name) out.push(`form: ${JSON.stringify(box.form_name)}`);
    out.push(`status: ${done ? 'done' : 'doing'}`);
    if (!done && cards.length) out.push(`step: ${JSON.stringify(`${cards[now].name} (${now + 1}/${cards.length})`)}`);
    out.push(`round: ${box.round}`);
    if (made) out.push(`created_at: ${localTime(made)}`);
    if (changed) out.push(`updated_at: ${localTime(changed)}`);
    out.push('---', `# ${titleOf(box)}`);
    const next = cards.length ? nextItem(cards[now]) : -1;
    if (!done && next >= 0) out.push('', `다음 할 일: ${cards[now].items[next].text}`);
    cards.forEach((c, k) => out.push('', `## ${k + 1}. ${c.name}${done || k < now ? ' (끝)' : k === now ? ' (지금)' : ''}`, ...c.items.flatMap(t => itemLines(t))));
    for (const p of box.past) {
      out.push('', `## ${p.round}번째에 한 일`);
      for (const c of p.body) out.push('', `### ${c.no}. ${c.name}`, ...c.items.flatMap(t => itemLines(t, true)));
    }
    return out.join('\n');
  }
  // .md를 뺀 파일 이름 (메모 export.dart의 fileName과 같은 규칙, 이모지는 반으로 자르지 않음)
  const fileName = box => [...titleOf(box).replace(/[\\/:*?"<>|\r\n]+/g, ' ').trim()].slice(0, 80).join('') || LOOSE;

  return { parseForm, formText, sizeOf, addLine, isIf, backTo, nextItem, isFull, currentCard, count, countBox, newItem, newBox, toggle, editItem, setNote, dropItem, TRASH_DAYS, daysLeft, trashCut, search, isPlain, gather, addCard, dropCard, renameCard, addText, rename, paint, fillBlank, untouched, addItem, restore, finish, goBack, titleOf, toMarkdown, fileName };
})();
if (typeof module !== 'undefined') module.exports = Logic; // 테스트용
