// 그림과 화면 조각 만들기. 사용자가 쓴 글은 textContent로만 넣음 (innerHTML 금지)
const Look = (() => {
  // 박스 아이콘 20개 [진한 모양, 옅은 모양] (메모와 같음)
  const ICONS = {
    lines: ['M4 8h24v5H4zM4 18h15v5H4z', ''],
    grid: ['M4 4h11v11H4zM17 4h11v11H17zM4 17h11v11H4z', 'M17 17h11v11H17z'],
    steps: ['M4 20h7v8H4zM12.5 12h7v16h-7zM21 4h7v24h-7z', ''],
    duo: ['M11 4a8 8 0 1 1 0 16a8 8 0 1 1 0-16z', 'M21 12a8 8 0 1 1 0 16a8 8 0 1 1 0-16z'],
    sun: ['M4 19a12 12 0 0 1 24 0z', 'M4 22h24v5H4z'],
    hash: ['M9 4h4v24H9zM19 4h4v24h-4z', 'M4 9h24v4H4zM4 19h24v4H4z'],
    heart: ['M16 28L5 17a7 7 0 0 1 11-8.5A7 7 0 0 1 27 17z', ''],
    bolt: ['M19 3L6 18h9l-2 11 13-15h-9z', ''],
    drop: ['M16 3c6 8 9 11 9 16a9 9 0 0 1-18 0c0-5 3-8 9-16z', ''],
    flag: ['M10 4h18l-6 7 6 7H10z', 'M5 4h4v25H5z'],
    house: ['M16 4L2.5 16h27z', 'M7 18h18v10H7z'],
    book: ['M4 6h11v21H4z', 'M17 6h11v21H17z'],
    bag: ['M5 12h22v16H5z', 'M10 11V9a6 6 0 0 1 12 0v2h-4V9a2 2 0 0 0-4 0v2z'],
    clock: ['M15 5a12 12 0 1 0 12 12H15z', 'M18 3a11 11 0 0 1 11 11H18z'],
    moon: ['M20 4a12.5 12.5 0 1 0 8 17A11 11 0 0 1 20 4z', ''],
    leaf: ['M5 27C3 12 12 4 28 4c0 16-8 25-23 23z', ''],
    nut: ['M16 3l11.3 6.5v13L16 29 4.7 22.5v-13zM16 11a5 5 0 1 0 0 10a5 5 0 1 0 0-10z', ''],
    peak: ['M2 27L12 8l10 19z', 'M24 27L18.5 16.5 21 12l9 15z'],
    cup: ['M4 8h18v12a7 7 0 0 1-7 7h-4a7 7 0 0 1-7-7z', 'M24 11h1a4.5 4.5 0 0 1 0 9h-1z'],
    clover: ['M10.5 5a5.5 5.5 0 1 1 0 11a5.5 5.5 0 1 1 0-11zM21.5 16a5.5 5.5 0 1 1 0 11a5.5 5.5 0 1 1 0-11z', 'M21.5 5a5.5 5.5 0 1 1 0 11a5.5 5.5 0 1 1 0-11zM10.5 16a5.5 5.5 0 1 1 0 11a5.5 5.5 0 1 1 0-11z'],
  };
  const COLORS = ['yellow', 'orange', 'pink', 'violet', 'cobalt', 'sky', 'mint', 'lime'];
  const LINES = {
    menu: 'M4 8h18M4 13h18M4 18h11', share: 'M13 16V4M8 8.5l5-5 5 5M5 14v7h16v-7', search: 'M18 18l5 5M11.5 5a6.5 6.5 0 1 1 0 13a6.5 6.5 0 1 1 0-13',
    right: 'M10 5l8 8-8 8', down: 'M5 9l8 8 8-8', up: 'M5 17l8-8 8 8', plus: 'M13 4v18M4 13h18', check: 'M6 13.5l5 5L20.5 8', undo: 'M9 5L4 10l5 5M4 10h11a6 6 0 0 1 0 12h-4', dots: 'M5 13h.01M13 13h.01M21 13h.01',
    close: 'M6 6l14 14M20 6L6 20', left: 'M16 5l-8 8 8 8', pen: 'M5 21l1-5L17 5l4 4L10 20z', palette: 'M13 4a9 9 0 1 0 0 18c2 0 2-1.5 1.5-2.5c-.7-1.5 0-3 2-3H19a3 3 0 0 0 3-3.5C21.5 7.5 17.5 4 13 4z', trash: 'M5 8h16M10 8V5h6v3M7 8l1 13h10l1-13',
  };
  const NS = 'http://www.w3.org/2000/svg';
  function svg(box, size, paths) {
    const el = document.createElementNS(NS, 'svg');
    for (const [k, v] of Object.entries({ viewBox: `0 0 ${box} ${box}`, width: size, height: size, 'aria-hidden': 'true' })) el.setAttribute(k, v);
    for (const attrs of paths) { const p = document.createElementNS(NS, 'path'); for (const k in attrs) p.setAttribute(k, attrs[k]); el.append(p); }
    return el;
  }
  const line = (name, size = 26, width = 2.5) => svg(26, size, [{ d: LINES[name], fill: 'none', stroke: 'currentColor', 'stroke-width': name === 'dots' ? 4 : width, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }]);
  const icon = (name, size) => { const [a, b] = ICONS[name] || ICONS.lines; return svg(32, size, [{ d: a, fill: 'currentColor', 'fill-rule': 'evenodd' }, { d: b, fill: 'currentColor', 'fill-opacity': .4 }]); };
  const color = c => `c-${COLORS.includes(c) ? c : 'sky'}`;

  // h('button', { class: 'a', onclick }, '글', 다른 조각)
  function h(tag, props = {}, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (k.startsWith('on')) el[k] = v;
      else if (v != null && v !== false) el.setAttribute(k, v === true ? '' : v);
    }
    el.append(...kids.flat().filter(x => x != null && x !== false));
    return el;
  }
  return { line, icon, color, h };
})();
