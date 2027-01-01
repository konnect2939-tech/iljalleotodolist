// 홈과 박스 화면. 목록은 어디서나 하나. 휴대폰은 한 화면씩, PC는 양식 · 목록 · 박스 3칸 (좁으면 양식이 목록 아래로)
(() => {
  const { h, line, icon, color } = Look, $ = id => document.getElementById(id);
  const HOLD = 520, WIDTHS = [['grip-forms', 'forms', '--forms-set', 'todo.v1.forms', T.gripForms], ['grip', 'list', '--nav-set', 'todo.v1.nav', T.grip]];
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const wide = matchMedia('(min-width: 56.25em) and (min-height: 501px), (min-width: 56.25em) and (pointer: fine)'); // PC 화면. style.css의 @media와 같이 바꾸기
  const S = { boxes: [], forms: [], screen: '', fresh: null, blank: '', draft: null, manage: false, up: false, done: false, finding: false, q: '', old: false, note: null, open: null, drafts: {}, held: new Set(), hist: [] };

  const now = () => new Date().toISOString(), newId = () => crypto.randomUUID();
  const find = id => S.boxes.find(b => b.id === id), isLoose = b => b.id === Samples.LOOSE_ID, isPlain = b => !isLoose(b) && Logic.isPlain(b);
  const many = box => box.cards.length > 1;
  const isToday = iso => !!iso && new Date(iso).toDateString() === new Date().toDateString();
  const at = (box, itemId) => { for (const [c, card] of box.cards.entries()) { const i = card.items.findIndex(t => t.id === itemId); if (i >= 0) return [c, i]; } };
  // 바로 적은 "할 일" 박스는 계속 쌓이므로 오늘 한 것까지만 보여 줌
  const shown = box => !isLoose(box) ? box : { ...box, cards: box.cards.map(c => ({ ...c, items: c.items.filter(t => !t.done_at || isToday(t.done_at)) })) };
  const opened = () => S.old ? find(S.open) : shown(find(S.open)); // 끝낸 일이나 찾기에서 열면 옛것까지

  // ── 저장 ──
  const tabs = 'BroadcastChannel' in window ? new BroadcastChannel('todo.v1') : null;
  let saving = Promise.resolve(), writes = 0;
  function store(write) {
    writes++;
    saving = saving.then(write).then(() => { tabs?.postMessage(0); Sync.soon(); }, async e => {
      console.error(e);
      await reload();
      say(T.saveFail);
    });
  }
  function commit(before, after) { // 화면 먼저, 저장은 차례대로
    S.boxes[S.boxes.findIndex(b => b.id === after.id)] = after;
    if (S.fresh?.id === after.id && !S.fresh.saved) { // 새 박스는 이름을 적거나 체크할 때 처음 저장
      if (Logic.untouched(after, S.fresh.n)) return;
      S.fresh.saved = true;
      before = null;
    }
    store(() => DB.save(before, after, after.updated_at));
  }
  async function reload() {
    const n = writes, [boxes, forms] = [await DB.load(), await DB.forms()], fresh = S.fresh && !S.fresh.saved && find(S.fresh.id);
    if (n !== writes) { saving = saving.then(reload); return; } // 읽는 동안 새로 고침 → 그것까지 저장한 뒤에 다시
    S.hist = [];
    Object.assign(S, { boxes: fresh ? [...boxes, fresh] : boxes, forms });
    if (S.screen === 'forms' || wide.matches) drawForms();
    S.open && !find(S.open) ? (wide.matches ? showBox(firstBox()) : history.back()) : S.open ? keepFocus($('deck'), drawBox) : drawHome();
  }
  function refresh() { // 다른 탭이나 기기에서 바뀜. 카드 안에 글을 적는 중이면 다 적은 뒤에
    const el = document.activeElement;
    if ($('deck').contains(el) && el.matches('input, textarea') && el.value) el.addEventListener('blur', () => setTimeout(refresh, 300), { once: true });
    else saving = saving.then(reload).catch(console.error);
  }
  function change(id, fn) {
    const before = find(id), after = fn(before);
    if (after === before) return;
    S.open ? S.hist.push(before) : S.hist = [before];
    commit(before, after);
  }
  function undo() {
    const old = S.hist.pop();
    if (!old) return;
    const cur = find(old.id);
    S.held.clear();
    S.note = null;
    commit(cur, Logic.restore(cur, old, now()));
    if (S.open) { drawBox(); if (S.open === old.id) slideTo($('deck'), Logic.currentCard(find(old.id))); } else drawHome();
    say(T.undone);
  }

  let sayTimer;
  function say(text, action, name = T.undo) { // action: 누르면 할 일. 그냥 true면 되돌리기
    clearTimeout(sayTimer);
    $('toast').replaceChildren(h('span', {}, text, action && h('button', { onclick: action === true ? undo : action }, name)));
    sayTimer = setTimeout(() => $('toast').replaceChildren(), name === T.undo ? 2400 : 6000);
  }

  // ── 옆으로 넘기기: 손가락은 기기의 스크롤, 마우스는 끌기 ──
  const pageWidth = el => el.clientWidth + (parseFloat(getComputedStyle(el).columnGap) || 0);
  const pageOf = el => Math.round(el.scrollLeft / pageWidth(el));
  function slideTo(el, k) {
    cancelAnimationFrame(el._anim);
    const from = el.scrollLeft, w = pageWidth(el), to = Math.max(0, Math.min(el.children.length - 1, k)) * w, far = Math.abs(to - from) / w;
    const end = () => { el.scrollLeft = to; el.style.scrollSnapType = ''; };
    if (calm.matches || far < .01) return end();
    const ms = 340 + 120 * Math.max(0, far - 1), t0 = performance.now();
    el.style.scrollSnapType = 'none';
    const step = t => {
      const x = Math.min(1, Math.max(0, (t - t0) / ms));
      if (x === 1) return end();
      el.scrollLeft = from + (to - from) * (1 - (1 - x) ** 3);
      el._anim = requestAnimationFrame(step);
    };
    el._anim = requestAnimationFrame(step);
  }
  function slider(el, onPage) {
    let drag = null, moved = false, page = -1;
    el.addEventListener('scroll', () => { const k = pageOf(el); if (k !== page) onPage(page = k); }, { passive: true });
    el.addEventListener('pointerdown', e => {
      moved = false;
      if (el.style.scrollSnapType) { cancelAnimationFrame(el._anim); el.style.scrollSnapType = ''; }
      if (e.pointerType === 'mouse' && !e.button && !e.target.matches('input, textarea')) {
        drag = { x: e.clientX, left: el.scrollLeft, page: pageOf(el), on: false, last: e.clientX, t: e.timeStamp, v: 0 };
        for (const [t, fn] of moves) addEventListener(t, fn); // 빠르게 끌면 카드 밖으로 나가므로 창 전체에서 받음
      }
    });
    const move = e => {
      const dx = e.clientX - drag.x;
      if (!drag.on) {
        if (Math.abs(dx) < 8) return;
        drag.on = moved = true;
        el.style.scrollSnapType = 'none';
        el.setPointerCapture(e.pointerId);
      }
      drag.v = (e.clientX - drag.last) / Math.max(1, e.timeStamp - drag.t);
      drag.last = e.clientX; drag.t = e.timeStamp;
      el.scrollLeft = drag.left - dx;
    };
    const up = e => {
      const d = drag;
      drag = null;
      for (const [t, fn] of moves) removeEventListener(t, fn);
      if (!d.on) return;
      slideTo(el, Math.abs(d.v) > .35 && e.timeStamp - d.t < 90 ? d.page - Math.sign(d.v) : Math.round(el.scrollLeft / pageWidth(el)));
      setTimeout(() => { moved = false; });
    };
    const moves = [['pointermove', move], ['pointerup', up], ['pointercancel', up]];
    el.addEventListener('dragstart', e => e.preventDefault());
    el.addEventListener('click', e => { if (moved) { e.stopPropagation(); e.preventDefault(); } }, true); // 밀다가 체크되지 않게
  }
  // 새 조각으로 바꾸되 누르던 자리(초점)는 그대로
  function swap(old, el) {
    const key = old.contains(document.activeElement) && document.activeElement.dataset.key;
    old.replaceWith(el);
    if (key) [...el.querySelectorAll('[data-key]')].find(x => x.dataset.key === key)?.focus({ preventScroll: true });
  }

  function keepFocus(root, draw) { // 안을 모두 바꿔도 누르던 자리는 그대로
    const key = root.contains(document.activeElement) && document.activeElement.dataset.key;
    draw();
    if (key) [...root.querySelectorAll('[data-key]')].find(x => x.dataset.key === key)?.focus({ preventScroll: true });
  }

  const check = (cls, text, on, key, onclick) => h('button', { class: `check ${cls}`, role: 'checkbox', 'aria-checked': String(on), 'aria-label': text, 'data-key': key, onclick }, h('span', {}, line('check', 22, 3)));

  // ── 홈 ──
  function drawHome() {
    const finding = S.finding && !wide.matches;
    $('app').classList.toggle('finding', finding); // 휴대폰의 찾기 화면
    const title = S.done ? T.done : T.today;
    if ($('title').textContent !== title) $('title').textContent = title;
    $('q-clear').hidden = !finding && !S.q;
    $('q').placeholder = finding ? T.findHint : T.search;
    // 달라진 줄만 바꿈. 박스를 고르면 표시만 옮김. 모두 바꾸면 이름을 적다가 다른 박스를 누를 때 그 클릭이 사라짐
    const list = $('list'), old = new Map([...list.children].map(x => [x.dataset.key, x]));
    for (const x of list.querySelectorAll('[aria-current]')) x.removeAttribute('aria-current');
    const view = query() || S.done || finding ? pickView() : allView(), want = (view.length || finding ? view : [h('p', { class: 'empty', 'data-key': 'empty' }, T.empty)]).map(x => { const o = old.get(x.dataset.key); return o?.isEqualNode(x) ? o : x; }), keep = new Set(want);
    keepFocus(list, () => {
      for (const x of [...list.children]) if (!keep.has(x)) x.remove();
      want.forEach((x, i) => { if (list.children[i] !== x) list.insertBefore(x, list.children[i] || null); });
    });
    if (S.open) for (const x of want) if ((x.dataset.box || x.dataset.key) === S.open) (x.querySelector('.nav-row, .text') || x).setAttribute('aria-current', 'true');
  }
  function tickHome(box, item) { // 체크 표시를 잠깐 보여 준 뒤 다음 할 일로
    const id = box.id, was = Logic.currentCard(find(id)), [c, i] = at(find(id), item.id);
    if (item.done_at) { change(id, b => Logic.toggle(b, c, i, now())); S.held.delete(item.id); return redraw(id); }
    change(id, b => Logic.toggle(b, c, i, now()));
    S.held.add(item.id);
    redraw(id);
    say(T.checked, true);
    setTimeout(() => {
      if (!S.held.delete(item.id) || (S.open && !wide.matches)) return;
      const cur = Logic.currentCard(find(id));
      redraw(id);
      if (S.open === id && cur !== was) slideTo($('deck'), cur);
    }, HOLD);
  }
  function endHome(id) { change(id, b => Logic.finish(b, now())); redraw(id); say(T.finished, true); }
  function redraw(id) { S.open === id ? drawBox() : S.open ? drawAround() : drawHome(); } // PC: 목록에서 체크해도 가운데와 글이 같이 바뀜

  function allView() {
    const todo = [], did = [];
    const row = (box, key, text, sub, on, tap, enter) => h('div', { class: `all-row ${color(box.color)}${on ? ' done' : ''}`, 'data-key': `row${key}`, 'data-box': box.id },
      check('tint', text, on, key, tap), h('button', { class: 'text', onclick: enter }, h('span', {}, h('b', {}, text), sub && h('small', {}, sub))));
    const flat = b => isLoose(b) || isPlain(b); // 바로 적은 할 일은 하나씩, 맨 위에
    for (const real of [...S.boxes.filter(flat), ...S.boxes.filter(b => !flat(b))]) {
      if (isNew(real)) continue;
      const box = shown(real), name = Logic.titleOf(box), enter = () => wide.matches ? (box.id !== S.open || S.screen) && showBox(box.id) : openBox(box.id);
      if (flat(box)) {
        for (const t of box.cards[0].items) (t.done_at && !S.held.has(t.id) ? did : todo).push(row(box, t.id, t.text, t.note, !!t.done_at, () => tickHome(box, t), enter));
      } else if (box.done_at) {
        if (isToday(box.done_at)) did.push(row(box, box.id, name, '', true, enter, enter));
      } else if (box.cards.length) {
        // 방금 체크한 것이 있으면 잠깐 그대로 보여 줌
        const k = box.cards.findIndex(c => c.items.some(t => S.held.has(t.id))), c = box.cards[k < 0 ? Logic.currentCard(box) : k];
        const t = k < 0 ? c.items[Logic.nextItem(c)] : c.items.find(x => S.held.has(x.id)), n = Logic.countBox(box);
        const next = t ? row(box, t.id, t.text, '', !!t.done_at, () => tickHome(box, t), enter) : row(box, `end${box.id}`, T.finishRow, '', false, () => endHome(box.id), enter);
        todo.push(h('div', { class: 'group', 'data-key': `g${box.id}`, 'data-box': box.id }, navRow(box, '', enter, many(box) ? T.cardAt(Logic.currentCard(box) + 1, box.cards.length) : `${n.did}/${n.all}`), next));
      }
    }
    return [...(todo.length ? [h('h2', { class: 'day', 'data-key': T.next }, T.next)] : []), ...todo, ...(did.length ? [h('h2', { class: 'did', 'data-key': T.did }, T.did), ...did] : [])];
  }

  // ── 목록 조각 ──
  const isNew = b => S.fresh?.id === b.id && Logic.untouched(b, S.fresh.n); // 아직 이름도 체크도 없는 새 박스
  const firstBox = () => (S.boxes.find(b => !isLoose(b) && !b.done_at) || S.boxes.find(isLoose) || S.boxes[0]).id;
  const tile = b => h('span', { class: `tile ${color(b.color)}` }, icon(b.icon, 24));
  const navText = (name, sub) => h('span', { class: 'nav-text' }, h('b', {}, name), sub && h('small', {}, sub));
  const navRow = (b, sub, go, count, key = b.id, name = Logic.titleOf(b)) => h('button', { class: 'nav-row', 'data-key': key, onclick: go }, tile(b), navText(name, sub), count && h('small', {}, count));
  const heading = name => h('h2', { class: 'did', 'data-key': name }, name);
  const doing = () => S.boxes.filter(b => !b.done_at && !isNew(b));
  function nextOf(b) {
    const card = b.cards[Logic.currentCard(b)], i = card ? Logic.nextItem(card) : -1;
    return b.done_at ? b.form_name : i >= 0 ? card.items[i].text : isLoose(b) ? T.add : T.endNext;
  }

  // ── 끝낸 일 · 찾기 (PC는 목록 자리, 휴대폰은 홈 자리) ──
  const query = () => wide.matches || S.finding ? S.q.trim() : '';
  const pickView = () => query() ? findView() : S.finding && !wide.matches ? [] : doneView();
  function goTo(id, page, itemId) { // itemId: 바로 적은 할 일은 오래전에 한 것도 보이게 열고 그 자리로
    const old = id === Samples.LOOSE_ID && !!itemId;
    if (!wide.matches) openBox(id, page, old);
    else if (id !== S.open || S.screen || itemId) showBox(id, page, old);
    const row = itemId && $('deck').querySelector(`[data-key="${itemId}"]`), body = row && row.closest('.card-body');
    if (body) body.scrollTop += row.getBoundingClientRect().top - body.getBoundingClientRect().top - body.clientHeight / 3;
  }
  // 끝낸 박스와 바로 적어서 한 일. shortcut: 모두 그림, 수천 개가 되어 느려지면 나눠 그리기
  const didAll = () => S.boxes.flatMap(b => isLoose(b) ? b.cards[0].items.filter(t => t.done_at).map(t => ({ b, t, at: t.done_at })) : b.done_at ? [{ b, at: b.done_at }] : []);
  function doneView() {
    const list = didAll().sort((a, b) => a.at < b.at ? 1 : -1), year = new Date().getFullYear();
    let day;
    return !list.length ? [h('p', { class: 'empty' }, T.noDone)] : list.flatMap(({ b, t, at }) => {
      const d = new Date(at), name = isToday(at) ? T.today : T.day(d, d.getFullYear() !== year);
      const row = t ? navRow(b, Logic.titleOf(b), () => goTo(b.id, 0, t.id), '', t.id, t.text) : navRow(b, b.form_name || T.fullWord, () => goTo(b.id));
      return day === name ? [row] : [heading(day = name), row];
    });
  }
  function findView() {
    const list = Logic.search(S.boxes.filter(b => !isNew(b)), query());
    return list.length ? [heading(T.found), ...list.map(({ box, card, id, text }) => navRow(box, text ?? nextOf(box), () => goTo(box.id, card, id)))] : [h('p', { class: 'empty' }, T.notFound)];
  }
  function setDone(on) { // 메뉴의 [오늘] [끝낸 일]
    $('drawer').close();
    if (!wide.matches && S.done !== on) return on ? (history.pushState({ done: true }, ''), goHome(true)) : history.back();
    goHome(on);
  }
  function goHome(done = false, finding = false) { // 목록에 무엇을 보일지
    Object.assign(S, { done, finding });
    if (wide.matches || !finding) S.q = $('q').value = '';
    $('list').scrollTop = 0;
    drawHome();
  }
  function openDrawer() {
    $('places').replaceChildren(...[[T.today, doing().length, false], [T.done, didAll().length, true]].map(([name, n, on]) => h('button', { 'aria-current': S.done === on && 'page', onclick: () => setDone(on) }, h('span', {}, name), h('small', {}, n))));
    $('to-login').textContent = Auth.user() ? T.auth.account : T.login;
    $('drawer').showModal();
  }
  function readyGrip(id, pane, name, key, label) { // 칸 너비. 너무 좁거나 넓지 않게 막는 것은 style.css의 --fw, --lw
    const grip = $(id), style = $('app').style, width = () => $(pane).offsetWidth, set = px => style.setProperty(name, `${px}px`);
    const tell = () => { grip.setAttribute('aria-valuenow', width()); grip.setAttribute('aria-valuemax', pane === 'forms' ? innerWidth - 752 : width() + $('box').offsetWidth - 480); };
    const keep = () => {
      tell();
      try { localStorage.setItem(key, width()); } catch { /* 너비 기억만 못 함 */ }
    };
    let from, moved;
    try { const px = parseInt(localStorage.getItem(key), 10); if (px) set(px); } catch { /* 처음 너비로 */ }
    grip.setAttribute('aria-label', label);
    grip.onfocus = tell;
    grip.onpointerdown = e => { if (e.button) return; from = width() - e.clientX; moved = false; grip.setPointerCapture(e.pointerId); };
    grip.onpointermove = e => { if (grip.hasPointerCapture(e.pointerId)) { moved = true; set(from + e.clientX); } };
    grip.onlostpointercapture = () => { if (moved) keep(); };
    grip.ondblclick = () => { // 처음 너비로
      style.removeProperty(name);
      tell();
      try { localStorage.removeItem(key); } catch { /* 너비 기억만 못 함 */ }
    };
    grip.onkeydown = e => {
      const step = { ArrowLeft: -20, ArrowRight: 20 }[e.key];
      if (!step) return;
      e.preventDefault();
      set(width() + step);
      keep();
    };
  }
  function mdParts() { // [AI가 먼저 읽는 정보, 본문]
    const lines = Logic.toMarkdown(find(S.open)).split('\n'), cut = lines.indexOf('---', 1) + 1;
    return [lines.slice(0, cut).map(l => h('div', {}, l)), lines.slice(cut).map(l => {
      const [, mark = '', text = l] = l.match(/^(#{1,3} |- \[[ x]\] | {2}- |- )(.*)$/) || [];
      return h('div', { class: mark[0] === '#' ? `md-h${mark.length - 1}` : mark[0] === ' ' ? 'md-note' : l ? 'md-line' : 'md-gap' }, h('span', {}, mark), text);
    })];
  }
  function openAi() {
    const [head, body] = mdParts();
    $('ai-sub').textContent = wide.matches ? T.aiSub : T.aiSubPhone;
    $('ai-text').replaceChildren(h('details', {}, h('summary', {}, T.mdHead, line('down', 18)), head), ...body);
    $('ai-sheet').showModal();
    $('ai-text').scrollTop = 0;
  }
  async function copyText(text, sheet, sub, fail) {
    try { await navigator.clipboard.writeText(text); } catch { $(sub).textContent = fail; return; } // 다른 방법을 쓸 수 있게 창은 그대로
    $(sheet).close();
    say(T.copied);
  }
  function saveFiles(boxes, sheet) { // 하나면 .md, 여러 개면 zip
    const files = boxes.map(b => ({ name: `${Logic.fileName(b)}.md`, text: Logic.toMarkdown(b) })), d = new Date(), one = files.length === 1, p = n => String(n).padStart(2, '0');
    const url = URL.createObjectURL(one ? new Blob([files[0].text], { type: 'text/markdown' }) : Zip.make(files));
    h('a', { href: url, download: one ? files[0].name : `todo-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}.zip` }).click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    $(sheet).close();
    say(one ? T.saved : T.savedMany(files.length));
  }
  function openExport() { // 하는 중인 박스를 먼저, 미리 골라 둠
    const list = [...doing(), ...S.boxes.filter(b => b.done_at).reverse()].filter(b => b.cards.some(c => c.items.length)), on = new Set(list.filter(b => !b.done_at));
    if (!list.length) return say(T.noExport);
    const picked = () => list.filter(b => on.has(b)), count = () => { $('export-go').textContent = T.exportGo(on.size); $('export-go').disabled = $('export-copy').disabled = !on.size; };
    $('export-title').textContent = wide.matches ? T.exportMany : T.exportAll;
    $('export-sub').textContent = wide.matches ? T.exportSub : T.exportSubPhone;
    $('export-list').replaceChildren(...list.map(b => h('button', { class: 'ex-row', role: 'checkbox', 'aria-checked': String(on.has(b)), onclick: e => {
      on.delete(b) || on.add(b);
      e.currentTarget.setAttribute('aria-checked', String(on.has(b)));
      count();
    } }, h('span', {}, line('check', 18, 3)), h('b', {}, Logic.titleOf(b)), h('small', {}, b.done_at ? T.fullWord : many(b) ? T.cardAt(Logic.currentCard(b) + 1, b.cards.length) : ''))));
    $('export-copy').onclick = () => copyText(picked().map(Logic.toMarkdown).join('\n\n'), 'export-sheet', 'export-sub', T.copyFailMany);
    $('export-go').onclick = () => saveFiles(picked(), 'export-sheet');
    count();
    $('export-sheet').showModal();
    $('export-list').scrollTop = 0;
  }

  // ── 박스를 열면 ──
  function openBox(id, page, old) { history.pushState({ box: id }, ''); showBox(id, page, old); }
  function showBox(id, page, old = false) {
    $('box-name').blur(); // 적던 이름 저장
    closeNote();
    const was = S.open;
    if (S.fresh && S.fresh.id !== id) leaveFresh();
    Object.assign(S, { open: id, old, hist: [], drafts: {} });
    S.held.clear();
    if (was && was !== id) gather(was);
    $('add').value = '';
    $('toast').replaceChildren();
    const k = page ?? Logic.currentCard(find(id));
    drawBox(k);
    $('box').classList.add('on');
    setScreen('');
    if (wide.matches) { history.replaceState({ box: id, wide: true }, ''); return; }
    $('box-back').focus({ preventScroll: true });
  }
  function hideBox() {
    const id = S.open;
    document.activeElement?.blur(); // 적던 이름 저장
    closeNote();
    if (S.fresh) for (const [k, c] of find(id).cards.entries()) { const text = (S.drafts[c.id] || '').trim(); if (text) change(id, b => Logic.addItem(b, k, text, now(), newId)); } // 적고 [추가]를 안 눌러도 남김
    leaveFresh();
    gather(id);
    Object.assign(S, { open: null, hist: [] });
    $('toast').replaceChildren();
    $('box').classList.remove('on');
    setScreen('');
    drawHome();
    $('list').querySelector(`.nav-row[data-key="${id}"]`)?.focus({ preventScroll: true });
  }
  function drawBox(page = pageOf($('deck'))) {
    const box = opened();
    $('box').className = `${color(box.color)}${$('box').classList.contains('on') ? ' on' : ''}`;
    $('box-icon').replaceChildren(icon(box.icon, 26));
    if (document.activeElement !== $('box-name')) $('box-name').value = box.name; // 적는 중이면 그대로
    $('box-name').placeholder = box.form_name || T.nameFree;
    $('box-name').readOnly = isLoose(box);
    $('rail').hidden = !many(box);
    cancelAnimationFrame($('deck')._anim); // 넘어가는 중에 다른 박스를 눌러도 그 박스의 지금 카드로
    $('deck').style.scrollSnapType = '';
    $('deck').replaceChildren(...(box.cards.length ? box.cards.map((c, k) => cardEl(box, k)) : [blankEl()]));
    drawAround(page);
    $('deck').scrollLeft = page * pageWidth($('deck'));
  }
  function drawAround(page = pageOf($('deck'))) { // 카드 말고 체크에 따라 바뀌는 것: 문구, 카드 순서, 아래 버튼
    const box = opened(), n = Logic.countBox(box), full = Logic.isFull(box), cur = Logic.currentCard(box);
    $('box-word').textContent = !n.all ? T.blankWord : full ? T.fullWord : n.did ? T.doneOf(n.did, n.all) : T.startWord;
    const key = document.activeElement?.dataset.key;
    const rail = box.cards.map((c, k) => {
      const m = Logic.count(c), bar = h('i');
      bar.style.width = `${m.all ? m.did / m.all * 100 : 0}%`;
      return h('button', { 'aria-pressed': String(k === page), 'data-key': `rail${k}`, onclick: () => slideTo($('deck'), k) },
        h('span', { class: 'meter pc' }, bar), h('span', { class: 'rail-name' }, Logic.nextItem(c) < 0 && (k < cur || full) && line('check', 18, 3.4), h('span', {}, c.name)));
    });
    // 달라진 것만 바꿈. 모두 바꾸면 이름이나 메모를 적다가 카드 이름을 누를 때 그 클릭이 사라짐
    for (const x of [...$('rail').children].slice(rail.length)) x.remove();
    rail.forEach((x, k) => { const o = $('rail').children[k]; if (!o) $('rail').append(x); else if (!o.isEqualNode(x)) o.replaceWith(x); });
    if (key?.startsWith('rail')) $('rail').children[key.slice(4)]?.focus({ preventScroll: true });
    railTo(page);
    $('undo').hidden = !S.hist.length;
    if (wide.matches) drawHome();
  }
  function drawMain(page = pageOf($('deck'))) { // 아래 줄의 큰 버튼. PC는 [AI에게 보내기]가 위에 있어 [다음 카드]가 이 자리
    const box = find(S.open), end = Logic.isFull(box) && !box.done_at && !isLoose(box) && !isPlain(box), pc = wide.matches;
    const [text, go, look] = !box.cards.length ? [T.start, startBlank, 'tinted']
      : pc && $('add').value.trim() ? [T.addGo, addDock, 'dark']
      : end ? [T.finish, () => { change(box.id, b => Logic.finish(b, now())); drawAround(); say(T.finishedIn); }, 'tinted']
      : pc ? [page < box.cards.length - 1 && T.nextCard, () => slideTo($('deck'), pageOf($('deck')) + 1), 'tinted']
      : [T.toAI, openAi, box.done_at ? 'tinted' : ''];
    $('add-row').hidden = !box.cards.length;
    $('add-card').hidden = !box.cards.length || isLoose(box);
    $('main').hidden = !text;
    $('main').replaceChildren(text || '', ...(text === T.nextCard ? [line('right', 17, 3.2)] : []));
    $('main').className = look;
    $('main').onclick = go;
  }
  function railTo(page) {
    drawMain(page);
    [...$('rail').children].forEach((b, k) => b.setAttribute('aria-pressed', String(k === page)));
    const b = $('rail').children[page];
    if (b) $('rail').scrollTo({ left: b.offsetLeft - 70, behavior: calm.matches ? 'auto' : 'smooth' });
  }
  function rowEl(t) {
    const pen = wide.matches && S.note?.id === t.id && noteParts(), box = check(Logic.isIf(t.text) ? 'ring dash' : 'ring', t.text, !!t.done_at, t.id, () => tickBox(t.id));
    return pen ? h('div', { class: 'noting' }, h('div', { class: 'row' }, box, pen.text), h('div', { class: 'wr' }, pen.note, h('div', {}, pen.drop, pen.end)))
      : h('div', { class: t.done_at ? 'row done' : 'row' }, box, h('button', { class: 'text', 'data-key': `text${t.id}`, onclick: () => openNote(t.id) }, t.text, t.note && h('span', { class: 'note' }, t.note)));
  }

  // ── 할 일 글과 메모: PC는 그 자리에서, 휴대폰은 아래에서 올라오는 판 ──
  function noteParts() { // 적던 글은 S.note에 있어 카드를 다시 그려도 그대로
    const d = S.note, text = h('input', { class: 'note-text', 'aria-label': T.itemText, maxlength: 500, 'data-key': `name${d.id}`, enterkeyhint: 'done', oninput: e => { d.text = e.target.value; }, onchange: keepNote });
    const note = h('textarea', { class: 'note-more', 'aria-label': T.note, placeholder: T.noteHint, rows: 3, autofocus: true, 'data-key': `note${d.id}`, oninput: e => { d.note = e.target.value; }, onchange: keepNote });
    text.value = d.text;
    note.value = d.note;
    text.onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); closeNote(); } };
    return { text, note, drop: h('button', { class: 'danger', 'data-key': 'drop', onclick: dropItem }, T.dropItem), end: h('button', { class: 'dark', 'data-key': 'end', onclick: closeNote }, T.noteDone) };
  }
  function openNote(id) {
    closeNote();
    const box = find(S.open), [c, i] = at(box, id), t = box.cards[c].items[i];
    S.note = { id, c, text: t.text, note: t.note || '' };
    if (wide.matches) {
      drawCard(c);
      const el = $('deck').children[c].querySelector('.note-more');
      el.focus({ preventScroll: true });
      el.closest('.noting').scrollIntoView({ block: 'nearest' });
      return;
    }
    const pen = noteParts();
    $('note-sheet').className = color(box.color);
    $('note-sheet').replaceChildren(...(many(box) ? [h('small', {}, T.noteCard(box.cards[c].name))] : []), pen.text, pen.note, h('div', { class: 'two' }, pen.drop, pen.end));
    $('note-sheet').showModal();
  }
  function keepNote() { // 적은 것을 저장. 할 일 글을 비우면 원래 글 그대로
    const d = S.note, box = d && find(S.open), p = box && at(box, d.id);
    if (!p) return;
    const t = box.cards[p[0]].items[p[1]], to = { text: d.text.trim() || t.text, note: d.note.trim() };
    if (to.text === t.text && to.note === (t.note || '')) return;
    change(S.open, b => Logic.editItem(b, ...p, to, now()));
    drawAround();
  }
  function closeNote() {
    const d = S.note;
    if (!d) return;
    keepNote();
    S.note = null;
    $('note-sheet').close();
    if (!find(S.open)?.cards[d.c]) return;
    drawCard(d.c);
    $('deck').children[d.c].querySelector(`[data-key="text${d.id}"]`)?.focus({ preventScroll: true });
  }
  function dropItem() {
    const d = S.note, p = at(find(S.open), d.id);
    S.note = null;
    $('note-sheet').close();
    if (p) change(S.open, b => Logic.dropItem(b, ...p, now()));
    drawCard(d.c);
    say(T.itemGone, true);
  }

  // ── ⋯ 메뉴, 묻는 창, 휴지통 ──
  function openMore() {
    const item = (pic, name, go, cls) => h('button', { class: cls, onclick: () => { $('more-sheet').close(); go(); } }, line(pic, 22), name);
    $('more-sheet').replaceChildren(item('palette', T.lookTitle, openLook), ...(S.open === Samples.LOOSE_ID ? [] : [item('trash', T.dropBox, dropBox, 'danger')]));
    $('more-sheet').showModal();
  }
  function ask(title, lines, yes, go, danger = false) {
    $('ask-title').textContent = title;
    $('ask-text').replaceChildren(...lines.map(l => h('span', {}, l)));
    $('ask-yes').textContent = yes;
    $('ask-yes').className = danger ? 'danger' : 'dark';
    $('ask-yes').onclick = () => { $('ask').close(); go(); };
    $('ask').showModal();
  }
  function dropBox() {
    const box = find(S.open), unsaved = S.fresh?.id === box.id && !S.fresh.saved, t = now();
    Object.assign(S, { fresh: null, note: null, boxes: S.boxes.filter(b => b !== box) });
    if (!unsaved) store(() => DB.save(box, null, t));
    if (wide.matches) showBox(firstBox());
    else { hideBox(); history.back(); }
    if (!unsaved) say(T.boxGone, () => reviveBox({ ...box, deleted_at: t }));
  }
  function reviveBox({ deleted_at, ...box }) {
    S.boxes = [...S.boxes, box].sort((a, b) => a.created_at < b.created_at ? -1 : 1);
    store(() => DB.revive(box, now()));
    if (wide.matches || !S.open) drawHome();
    say(T.revived);
  }
  async function drawTrash() {
    let list;
    try { await saving; list = (await DB.trash()).sort((a, b) => a.deleted_at < b.deleted_at ? 1 : -1); } catch (e) { console.error(e); return say(T.openFail); }
    const erase = (ids, title) => ask(title, [T.eraseSub], T.erase, () => { store(() => DB.erase(ids, '', now())); $('trash-info').focus(); drawTrash(); say(T.erased); }, true);
    $('trash-clear').hidden = !list.length;
    $('trash-clear').onclick = () => erase(list.map(b => b.id), T.clearAsk(list.length));
    $('trash-list').replaceChildren(...list.map(b => {
      const name = Logic.titleOf(b);
      return h('div', { class: 'trash-row' }, tile(b), navText(name, T.daysLeft(Logic.daysLeft(b.deleted_at, now()))),
        h('button', { class: 'pill', 'aria-label': T.reviveOf(name), onclick: () => { reviveBox(b); $('trash-info').focus(); drawTrash(); } }, T.revive),
        h('button', { class: 'tool danger', 'aria-label': T.eraseOf(name), onclick: () => erase([b.id], T.eraseAsk(name)) }, line('close', 22)));
    }), ...(list.length ? [] : [h('p', { class: 'empty' }, T.trashEmpty)]));
    if (!$('trash').open) $('trash').showModal();
  }
  function addRow(c, k) {
    const go = h('button', { class: 'go', hidden: !S.drafts[c.id], onclick: () => addRowTo(c, k) }, T.addGo);
    const input = h('input', { 'aria-label': T.add, placeholder: T.add, 'data-key': `add${c.id}`, enterkeyhint: 'done', maxlength: 500, onpaste: pasteMany, oninput: e => { S.drafts[c.id] = e.target.value; go.hidden = !e.target.value.trim(); }, onkeydown: e => { if (e.key === 'Enter' && !e.isComposing) addRowTo(c, k); } });
    input.value = S.drafts[c.id] || '';
    return h('div', { class: 'row add' }, h('span', { class: 'check' }, line('plus', 22)), input, go);
  }
  const adder = (k = pageOf($('deck'))) => wide.matches ? $('add') : $('deck').children[k].querySelector('.add input'); // 할 일을 적는 줄
  function cardName(c) { // 카드 이름은 그 자리에서 고침
    const el = h('input', { class: 'card-name', 'aria-label': T.cardName, maxlength: 200, 'data-key': `card${c.id}`, enterkeyhint: 'done', onchange: () => {
      const k = find(S.open).cards.findIndex(x => x.id === c.id), name = el.value.trim(), old = find(S.open).cards[k]?.name;
      if (!old || !name || name === old) { el.value = old || ''; return; }
      change(S.open, b => Logic.renameCard(b, k, name, now()));
      drawAround();
    }, onkeydown: e => { if (e.key === 'Enter' && !e.isComposing) adder().focus({ preventScroll: true }); } });
    el.value = c.name;
    return el;
  }
  function addCard() { // 적던 할 일은 먼저 지금 카드에
    closeNote();
    addDock();
    change(S.open, b => Logic.addCard(b, T.cardNo, now(), newId));
    const k = find(S.open).cards.length - 1;
    drawBox(k);
    const el = $('deck').children[k].querySelector('.card-name');
    el.focus({ preventScroll: true });
    el.select();
  }
  function dropCard(k) { // 빈 카드만
    closeNote();
    change(S.open, b => Logic.dropCard(b, k, now()));
    drawBox(Math.max(0, k - 1));
    adder(Math.max(0, k - 1)).focus({ preventScroll: true });
  }
  function cardEl(box, k) {
    const c = box.cards[k], n = Logic.count(c), ifs = c.items.filter(t => Logic.isIf(t.text));
    return h('section', { class: 'page', 'aria-label': c.name }, h('div', { class: 'card' },
      h('div', { class: 'card-head' }, cardName(c), !c.items.length ? h('button', { class: 'tool', 'aria-label': T.dropCard(c.name), onclick: () => dropCard(k) }, line('trash', 22)) : h('small', {}, `${n.did}/${n.all}`)),
      h('div', { class: 'card-body' }, c.items.filter(t => !Logic.isIf(t.text)).map(rowEl),
        addRow(c, k),
        ifs.length > 0 && h('div', { class: 'if' }, h('h3', {}, T.ifOnly), ifs.map(rowEl)))));
  }
  function drawCard(k) {
    const old = $('deck').children[k], top = old.querySelector('.card-body').scrollTop, el = cardEl(opened(), k);
    swap(old, el);
    el.querySelector('.card-body').scrollTop = top;
    drawAround();
  }
  let nextTimer;
  function tickBox(itemId) {
    const id = S.open, was = Logic.currentCard(find(id)), [c, i] = at(find(id), itemId), to = find(id).cards[c].items[i].done_at ? -1 : Logic.backTo(find(id), c, i);
    if (to >= 0) return ask(T.backAsk(find(id).cards[to].name), T.backSub, T.back2, () => { // 되돌아가는 할 일은 먼저 물음
      closeNote();
      change(id, b => Logic.goBack(b, c, i, now(), newId));
      drawBox();
      slideTo($('deck'), to);
    });
    change(id, b => Logic.toggle(b, c, i, now()));
    drawCard(c);
    clearTimeout(nextTimer);
    const cur = Logic.currentCard(find(id));
    if (cur > was) nextTimer = setTimeout(() => { if (S.open === id && Logic.currentCard(find(id)) === cur) slideTo($('deck'), cur); }, HOLD);
  }
  function addTo(k, text) {
    change(S.open, b => Logic.addItem(b, k, text, now(), newId));
    drawCard(k);
  }
  function addRowTo(c, k) { // 휴대폰: 카드 안의 줄
    const text = (S.drafts[c.id] || '').trim();
    if (!text) return;
    delete S.drafts[c.id];
    addTo(k, text);
    adder(k).focus({ preventScroll: true });
  }
  function addDock() { // PC: 아래 떠 있는 줄. 보고 있는 카드에
    const text = $('add').value.trim(), k = pageOf($('deck'));
    if (!text) return;
    $('add').value = '';
    addTo(k, text);
    const id = find(S.open).cards[k].items.at(-1).id;
    $('deck').children[k].querySelector(`[data-key="${id}"]`)?.parentElement.scrollIntoView({ block: 'nearest' });
    $('add').focus({ preventScroll: true });
  }
  function pasteMany(e) { // 여러 줄이면 한 줄에 하나씩, 제목은 카드로
    const text = e.clipboardData.getData('text/plain').trim(), id = S.open, k = pageOf($('deck'));
    if (!text.includes('\n')) return;
    e.preventDefault();
    addDock();
    change(id, b => Logic.addText(b, k, text, now(), newId, T.cardNo, !isLoose(b)));
    drawBox(k);
    adder(k).focus({ preventScroll: true });
  }
  function writeOne() { // [할 일 적기]: 빈 종이 한 장. 이름이나 카드를 더하면 박스가 됨
    if (S.fresh?.id !== S.open || S.screen || !isNew(find(S.open)) || !isPlain(find(S.open))) {
      if (!wide.matches) history.pushState(null, ''); // 뒤로 가면 홈으로
      newBox({ name: '', color: 'sky', icon: 'lines', body: `## ${T.itemText}` });
    }
    adder(0).focus({ preventScroll: true });
  }
  function gather(id) { // 이름도 카드도 없이 나간 종이의 할 일은 "할 일" 박스로
    const box = find(id), loose = find(Samples.LOOSE_ID), t = now();
    if (!box || !loose || !isPlain(box)) return;
    S.boxes = S.boxes.filter(b => b !== box);
    commit(loose, Logic.gather(loose, box, t));
    store(() => DB.erase([id], '', t)); // 할 일은 위에서 옮겼으므로 빈 종이만 지워짐
  }

  // ── 새 박스 ──
  function newBox(form) { // 이름도 체크도 없이 나가면 남지 않음 (leaveFresh)
    leaveFresh();
    S.up = false;
    if (wide.matches) { drawForms(); if (S.done || S.q) goHome(); }
    const b = Logic.newBox(form, now(), newId);
    S.boxes.push(b);
    Object.assign(S, { fresh: { id: b.id, n: b.cards.flatMap(c => c.items).length, saved: false }, blank: '' });
    history.replaceState({ box: b.id }, '');
    showBox(b.id);
    if (!b.cards.length) $('deck').querySelector('textarea').focus({ preventScroll: true });
    else if (wide.matches) $('box-name').focus({ preventScroll: true });
  }
  function leaveFresh() {
    const f = S.fresh;
    if (!f) return;
    if (!find(f.id).cards.length) change(f.id, b => Logic.fillBlank(b, S.blank, now(), newId)); // 적은 할 일은 [시작하기]를 안 눌러도 남김
    const b = find(f.id);
    S.fresh = null;
    if (!Logic.untouched(b, f.n)) return;
    S.boxes = S.boxes.filter(x => x !== b);
    if (f.saved) store(() => DB.erase([b.id])); // 저장한 뒤에 모두 되돌린 것. 휴지통에도 남기지 않음
  }
  function blankEl() {
    const text = h('textarea', { class: 'field', rows: 9, 'aria-label': T.writeTodos, placeholder: T.blankHint, oninput: e => { S.blank = e.target.value; } });
    text.value = S.blank;
    return h('section', { class: 'page blank' }, h('div', { class: 'card' }, h('h3', {}, T.perLine), text));
  }
  function startBlank() {
    change(S.open, b => Logic.fillBlank(b, S.blank, now(), newId));
    if (find(S.open).cards.length) drawBox(0); else $('deck').querySelector('textarea').focus();
  }

  // ── 양식 고르기와 만들기 ──
  function setScreen(name) { // '' | 'forms' | 'edit'
    if (name === 'forms' && wide.matches) name = ''; // PC는 양식이 늘 보임
    if (S.screen === 'edit' && name !== 'edit') leaveEdit();
    S.screen = name;
    if (name === 'forms') drawForms();
    $('forms').classList.toggle('on', !!name);
    $('edit').classList.toggle('on', name === 'edit');
    $('forms').inert = !wide.matches && name !== 'forms';
    $('edit').inert = name !== 'edit';
    $('home').inert = !wide.matches && !!(name || S.open);
    $('box').inert = !!name || !S.open;
  }
  function openForms() {
    $('toast').replaceChildren();
    S.manage = false;
    if (S.screen === 'forms') return drawForms();
    S.screen ? history.back() : (history.pushState({ forms: true }, ''), setScreen('forms'));
    $('forms-list').scrollTop = 0;
    $('forms-close').focus({ preventScroll: true });
  }
  function drawForms() {
    $('forms-manage').textContent = S.manage ? T.manageEnd : T.manage;
    $('forms-manage').setAttribute('aria-pressed', String(S.manage));
    $('bar-manage').replaceChildren(line('pen', 20), S.manage ? T.manageEnd : T.editForms);
    $('bar-manage').setAttribute('aria-pressed', String(S.manage));
    $('bar-fan').replaceChildren(line(S.up ? 'down' : 'up', 20, 2.8), S.up ? T.fold : T.allForms);
    $('bar-fan').setAttribute('aria-expanded', String(S.up));
    $('forms').classList.toggle('manage', S.manage);
    $('forms').classList.toggle('up', S.up);
    const top = $('forms-list').scrollTop;
    $('forms-list').replaceChildren(...S.forms.map((f, k) => {
      const steps = Logic.parseForm(f.body).map(c => c.name.replace(/ /g, '\u00a0').replace(/·/g, '\u2060·\u2060')).join('\u00a0→ ');
      return h('div', { class: `form ${color(f.color)}` },
        h('button', { class: 'form-pick', title: wide.matches && steps, 'aria-label': S.manage && T.editForm(f.name), onclick: () => S.manage ? openEdit(f) : newBox(f) }, h('b', {}, h('span', {}, f.name), S.manage && line('pen', 18)), h('small', {}, steps)),
        S.manage ? h('span', { class: 'form-tools' }, ...[['up', -1, T.upForm], ['down', 1, T.downForm]].map(([pic, by, name]) => h('button', { 'aria-label': name(f.name), 'data-key': pic + f.id, disabled: !S.forms[k + by], onclick: () => moveForm(k, by) }, line(pic, 22))), h('button', { 'aria-label': T.dropForm(f.name), onclick: () => dropForm(f) }, line('trash', 22)))
          : icon(f.icon, 44));
    }), ...(S.forms.length ? [] : [h('p', { class: 'empty' }, T.noForms)]));
    $('forms-list').scrollTop = top;
  }
  function putForm(...forms) { // 화면과 저장을 같이
    const t = now(), list = forms.map(f => ({ ...f, updated_at: t }));
    S.forms = [...S.forms.filter(x => !list.some(f => f.id === x.id)), ...list.filter(f => !f.deleted_at)].sort((a, b) => a.position - b.position);
    store(() => DB.saveForms(list));
    if (S.screen === 'forms' || wide.matches) drawForms();
  }
  function moveForm(k, by) { // 이웃과 자리를 바꿈. 누르던 버튼에 초점이 남아 이어서 누를 수 있음
    const f = S.forms[k], g = S.forms[k + by], key = by < 0 ? ['up', 'down'] : ['down', 'up'];
    putForm({ ...f, position: g.position }, { ...g, position: f.position });
    key.map(x => $('forms-list').querySelector(`[data-key="${x}${f.id}"]`)).find(x => !x.disabled)?.focus({ preventScroll: true });
  }
  function dropForm(f) {
    putForm({ ...f, deleted_at: now() });
    $(wide.matches ? 'bar-manage' : 'forms-manage').focus({ preventScroll: true });
    say(T.formGone, () => { putForm(f); say(T.undone); });
  }
  const blankForm = () => ({ id: newId(), name: '', body: '', color: 'sky', icon: 'bolt', position: Math.min(0, ...S.forms.map(f => f.position)) - 1, created_at: now(), deleted_at: null });
  function openEdit(form) { // form이 없으면 새 양식. 원래 모습(was)과 달라졌는지로 저장 안 한 글을 알아봄
    goEdit({ ...(form || blankForm()), was: form });
  }
  function goEdit(draft) {
    const how = S.screen === 'edit' ? 'replaceState' : 'pushState';
    showEdit(draft);
    history[how]({ edit: draft.was?.id || 'new' }, '');
  }
  function showEdit(draft) {
    if (S.screen === 'edit') leaveEdit(); // PC: 쓰다가 다른 양식을 눌러도 [이어서 쓰기]
    S.draft = draft;
    setScreen('edit');
    $('edit-name').value = draft.name;
    $('edit-text').value = draft.body;
    drawEdit();
    (draft.was || !wide.matches ? $('edit-back') : $('edit-name')).focus({ preventScroll: true });
  }
  function drawEdit() {
    $('edit').className = `over on ${color(S.draft.color)}`;
    $('edit-look').replaceChildren(icon(S.draft.icon, 36));
    $('edit-count').textContent = $('edit-word').textContent = T.formCount(Logic.sizeOf(Logic.parseForm(S.draft.body)));
  }
  function leaveEdit() {
    const d = S.draft, was = d?.was || { name: '', body: '', color: d?.color, icon: d?.icon };
    S.draft = null;
    if (d && ['name', 'body', 'color', 'icon'].some(k => d[k] !== was[k])) setTimeout(() => say(T.notSaved, () => goEdit(d), T.goOn));
  }
  function saveEdit() {
    const { was, ...form } = S.draft;
    if (!Logic.sizeOf(Logic.parseForm(form.body)).todos) { say(T.formEmpty); return $('edit-text').focus(); }
    S.draft = null;
    S.manage = false;
    putForm({ ...form, name: form.name.trim() || T.newForm });
    $('forms-list').scrollTop = $('forms').scrollTop = 0;
    history.back();
    say(T.formSaved);
  }
  function addLine(prefix, word) {
    const el = $('edit-text'), r = Logic.addLine(el.value, el.selectionStart, prefix, word);
    el.value = S.draft.body = r.body;
    drawEdit();
    el.focus();
    el.setSelectionRange(r.from, r.to);
  }

  // ── 아이콘과 색: 양식을 만드는 중이면 양식, 아니면 연 박스 ──
  function drawLook() {
    const cur = S.draft || find(S.open);
    const pick = look => {
      if (S.draft) { Object.assign(S.draft, look); drawEdit(); } else { change(S.open, b => Logic.paint(b, look, now())); drawBox(); }
      drawLook();
    };
    const button = (kind, key, names, ...kids) => h('button', { 'aria-label': names[key], 'aria-pressed': String(cur[kind] === key), 'data-key': key, class: kind === 'color' ? color(key) : color(cur.color), onclick: () => pick({ [kind]: key }) }, ...kids);
    keepFocus($('look-colors'), () => $('look-colors').replaceChildren(...Object.keys(T.colors).map(c => button('color', c, T.colors, h('span')))));
    keepFocus($('look-icons'), () => $('look-icons').replaceChildren(...Object.keys(T.icons).map(i => button('icon', i, T.icons, icon(i, 28)))));
  }
  function openLook() { drawLook(); $('look-sheet').showModal(); }

  function route() { // 뒤로·앞으로 가기, 다시 열기
    const s = history.state || {}, id = find(s.box)?.id;
    const wasFinding = S.finding;
    for (const d of document.querySelectorAll('dialog[open]')) d.close();
    if (!wide.matches && !id && !s.edit && !s.forms) Object.assign(S, { done: !!s.done, finding: !!s.find });
    if (s.edit) { const f = S.forms.find(x => x.id === s.edit); return showEdit({ ...(f || blankForm()), was: f }); }
    if (s.forms && !wide.matches) { setScreen('forms'); return $('forms-close').focus({ preventScroll: true }); }
    const from = S.screen;
    if (wide.matches) id && id !== S.open ? showBox(id) : S.open ? setScreen('') : showBox(firstBox());
    else if (id && s.wide) { history.replaceState(null, ''); openBox(id); }
    else if (id) showBox(id);
    else if (S.open) hideBox();
    else { setScreen(''); drawHome(); if (wasFinding && !S.finding) $('find').focus({ preventScroll: true }); }
    if (from) $(wide.matches ? 'bar-manage' : 'to-forms').focus({ preventScroll: true });
  }

  // ── 시작 ──
  for (const [id, label, pic, size = 26, width] of [['menu', T.menu, 'menu'], ['share', T.exportAll, 'share'], ['find', T.search, 'search'], ['box-back', T.back, 'down'], ['box-more', T.more, 'dots'], ['undo', T.undo, 'undo'], ['forms-close', T.close, 'close'], ['ai-close', T.close, 'close', 22], ['export-close', T.close, 'close', 22], ['q-clear', T.findEnd, 'close', 22], ['trash-close', T.close, 'close'], ['auth-close', T.close, 'close'], ['look-close', T.close, 'close', 22], ['settings-close', T.close, 'close', 22]]) {
    $(id).setAttribute('aria-label', label);
    $(id).append(line(pic, size, width));
  }
  $('undo').append(h('span', { class: 'pc' }, T.undo));
  $('find-row').prepend(line('search', 21));
  $('edit-back').setAttribute('aria-label', T.close);
  $('edit-back').append(h('span', { class: 'phone' }, line('left')), h('span', { class: 'pc' }, line('close', 22)));
  $('add-row').prepend(line('plus', 21, 2.8));
  $('ai').append(line('share', 20), T.toAI);
  $('plus').append(line('pen', 20), T.writeTodos);
  $('to-forms').append(h('span', { class: 'stack', 'aria-hidden': 'true' }, h('i', { class: 'c-mint' }), h('i', { class: 'c-yellow' }), h('i', { class: 'c-orange' })), T.forms);
  for (const [id, text] of [['trash-title', T.trash], ['trash-info', T.trashInfo(Logic.TRASH_DAYS)], ['trash-clear', T.clear], ['to-trash', T.trash], ['to-login', T.login], ['to-settings', T.settings], ['ask-no', T.keep], ['md-copy', T.copy], ['export-copy', T.copy], ['md-save', T.save], ['forms-title', T.pick], ['edit-what', T.formText], ['edit-tip', T.pasteTip], ['ai-title', T.toAI], ['bar-new', T.newForm], ['edit-save', T.save1], ['edit-title', T.formTitle], ['look-title', T.lookTitle], ['look-done', T.lookDone]]) $(id).textContent = text;
  $('plus').onclick = writeOne;
  $('ai').onclick = openAi;
  $('menu').onclick = openDrawer;
  $('share').onclick = openExport;
  $('export-close').onclick = () => $('export-sheet').close();
  $('to-trash').onclick = () => { $('drawer').close(); drawTrash(); };
  $('to-login').onclick = () => { $('drawer').close(); Auth.open(); };
  $('to-settings').onclick = () => { $('drawer').close(); Pwa.open(); };
  $('trash-close').onclick = () => $('trash').close();
  $('trash-info').tabIndex = -1; // 지운 줄에 있던 초점이 갈 자리
  $('ask-no').onclick = () => $('ask').close();
  $('box-more').onclick = openMore;
  $('note-sheet').onclose = closeNote;
  $('find').onclick = () => { history.pushState({ find: true }, ''); S.q = $('q').value = ''; goHome(S.done, true); $('q').focus(); };
  $('q').oninput = e => { S.q = e.target.value; $('list').scrollTop = 0; drawHome(); };
  $('q').onkeydown = e => { if (e.key === 'Escape' && !e.isComposing && wide.matches && S.q) { e.stopPropagation(); e.preventDefault(); $('q-clear').click(); } };
  $('q-clear').onclick = () => { if (!wide.matches) return history.back(); S.q = $('q').value = ''; drawHome(); $('q').focus(); };
  $('add').onpaste = pasteMany;
  $('add').oninput = () => drawMain();
  $('add').onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) addDock(); };
  $('forms-close').onclick = () => history.back();
  $('forms-manage').onclick = () => { S.manage = !S.manage; drawForms(); };
  $('bar-manage').onclick = () => { S.manage = !S.manage; drawForms(); if (S.screen === 'edit') history.back(); };
  $('bar-fan').onclick = () => { S.up = !S.up; S.manage = false; drawForms(); };
  $('bar-new').onclick = () => openEdit();
  $('bar-new').prepend(line('plus', 20, 2.8));
  $('add-card').append(line('plus', 18, 3), T.card);
  $('add-card').onclick = addCard;
  $('to-forms').onclick = openForms;
  for (const [id, label, hint = label] of [['q', T.search], ['add', T.add], ['edit-name', T.formName], ['edit-text', T.formText, T.formHint]]) { $(id).setAttribute('aria-label', label); $(id).placeholder = hint; }
  for (const id of ['forms', 'edit', 'look-sheet', 'ai-sheet', 'drawer', 'more-sheet', 'note-sheet', 'trash', 'export-sheet']) $(id).setAttribute('aria-label', { 'export-sheet': T.exportAll, drawer: T.menuName, 'more-sheet': T.more, 'note-sheet': T.note, trash: T.trash, forms: T.pick, edit: T.formTitle, 'look-sheet': T.lookTitle, 'ai-sheet': T.toAI }[id]);
  for (const id of ['look-sheet', 'ai-sheet', 'drawer', 'more-sheet', 'note-sheet', 'trash', 'ask', 'export-sheet', 'auth', 'settings']) $(id).onclick = e => { if (e.target === $(id)) $(id).close(); }; // 바깥을 누르면 닫힘
  $('edit-back').onclick = () => history.back();
  $('edit-save').onclick = saveEdit;
  $('edit-name').oninput = e => { S.draft.name = e.target.value; };
  $('edit-text').oninput = e => { S.draft.body = e.target.value; drawEdit(); };
  $('adders').append(...T.adders.map(([name, prefix, word]) => h('button', { onclick: () => addLine(prefix, word) }, line('plus', 18, 3), name)));
  $('settings-close').onclick = () => $('settings').close();
  $('ai-close').onclick = () => $('ai-sheet').close();
  $('look-done').onclick = $('look-close').onclick = () => $('look-sheet').close();
  $('md-copy').onclick = () => copyText(Logic.toMarkdown(find(S.open)), 'ai-sheet', 'ai-sub', T.copyFail);
  $('md-save').onclick = () => saveFiles([find(S.open)], 'ai-sheet');
  for (const w of WIDTHS) readyGrip(...w);
  $('box-icon').setAttribute('aria-label', T.look);
  $('box-icon').onclick = $('edit-look').onclick = openLook;
  $('edit-look').setAttribute('aria-label', T.look);
  $('rail').setAttribute('aria-label', T.order);
  $('box-name').setAttribute('aria-label', T.boxName);
  $('box-name').onchange = e => { const name = e.target.value.trim(); if (S.open && name !== find(S.open).name) { change(S.open, b => Logic.rename(b, name, now())); drawAround(); } };
  $('box-name').onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) e.target.blur(); };
  $('box-back').onclick = () => history.back();
  $('undo').onclick = undo;
  slider($('deck'), k => S.open && railTo(k));
  addEventListener('popstate', route);
  wide.addEventListener('change', () => { // 창 크기가 바뀌면 보던 박스를 그대로
    if (!S.boxes.length) return;
    const id = S.open;
    closeNote();
    drawHome();
    drawForms();
    if (S.screen === 'edit' || (S.screen && !wide.matches)) { if (id) drawBox(); return setScreen(S.screen); }
    if (wide.matches) return showBox(id || firstBox());
    history.replaceState(null, '');
    openBox(id);
  });
  addEventListener('keydown', e => { if (e.key === 'Escape' && !e.isComposing && !document.querySelector('dialog[open]') && (S.screen || (!wide.matches && (S.open || S.done || S.finding)))) history.back(); else if (e.key === 'Escape' && !e.isComposing && wide.matches && S.note) closeNote(); });
  addEventListener('resize', () => { if (S.open && !wide.matches) $('deck').scrollLeft = pageOf($('deck')) * pageWidth($('deck')); });
  let day = new Date().toDateString();
  document.addEventListener('visibilitychange', () => { if (!document.hidden && day !== (day = new Date().toDateString()) && (wide.matches || !S.open)) drawHome(); }); // 날이 바뀌면 "했어요"를 새로
  if (tabs) tabs.onmessage = e => e.data === 'wiped' ? location.reload() : refresh(); // wiped: 로그아웃해서 기기의 내용을 지움

  (async () => {
    try {
      await DB.open();
      if (!await DB.seeded('seeded')) await DB.seed('seeded', now(), { boxes: [Samples.loose()] });
      if (!await DB.seeded('forms')) await DB.seed('forms', now(), { forms: Samples.forms(await (await fetch('data/forms.json')).json()) });
      Object.assign(S, { boxes: await DB.load(), forms: await DB.forms() });
    } catch (e) {
      console.error(e);
      return $('list').replaceChildren(h('p', { class: 'empty', role: 'alert' }, T.openFail));
    }
    const hour = new Date(Date.now() - 36e5).toISOString();
    for (const b of S.boxes.filter(b => isPlain(b) && b.updated_at < hour)) gather(b.id); // 적다가 창을 닫은 종이. 다른 탭에서 적는 중일 수 있어 한 시간 뒤에
    drawHome();
    if (wide.matches) drawForms();
    if (history.state?.box && !find(history.state.box)) history.replaceState(null, '');
    route();
    saving = saving.then(() => DB.erase([], Logic.trashCut(now()))).catch(console.error); // 30일 지난 휴지통
    Sync.init(() => { refresh(); tabs?.postMessage(0); });
    await saving;
    await Auth.init({ onWiped: () => { tabs?.postMessage('wiped'); location.reload(); }, onExport: openExport });
    Pwa.init({ say, used: S.boxes.some(b => !isLoose(b) || b.cards[0].items.length) });
  })();
})();
