// 처음 켰을 때의 내용. id는 모든 기기에서 같고 아주 옛 시각이라, 나중에 로그인해도 겹치거나 고친 것을 덮지 않음 (docs/data-model.md 3번)
const Samples = (() => {
  const OLD = '2000-01-01T00:00:00.000Z', fixed = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
  const LOOSE_ID = fixed(201);
  function loose() { // 바로 적은 할 일이 모이는 박스
    const box = Logic.newBox({ name: '', color: 'sky', icon: 'lines', body: '## 할 일' }, OLD, () => fixed(202));
    return { ...box, id: LOOSE_ID, name: '할 일' };
  }
  const forms = list => list.map(({ name, color, icon, cards }, k) => ({ id: fixed(101 + k), name, body: Logic.formText(cards), color, icon, position: k, created_at: OLD, updated_at: OLD, deleted_at: null }));
  return { LOOSE_ID, loose, forms };
})();
