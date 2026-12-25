// Looks for a winning line through a deck with every card visible (a beam search, room by room).
// Finding one proves the deck can be beaten. Finding none proves nothing.
const Solver = (() => {
  const R = typeof require !== 'undefined' ? require('./rules.js') : Rules;

  const copy = s => ({
    ...s, deck: s.deck.slice(), room: s.room.slice(),
    seen: [], // not needed here, and sharing the real list would reveal cards to the player
    weapon: s.weapon && { id: s.weapon.id, slain: s.weapon.slain.slice() },
  });
  const key = s => [s.hp, s.weapon ? s.weapon.id + '/' + R.bladeLimit(s) : '-', s.justFled, s.room.map(c => c || '').sort(), s.deck.length, s.deck[0]].join('|');
  const threat = s => [...s.deck, ...s.room].reduce((n, id) => n + (id && R.isMonster(id) ? R.value(id) : 0), 0);
  const worth = s => s.hp + (s.weapon ? R.value(s.weapon.id) * R.bladeLimit(s) / 14 * 1.6 : 0) - threat(s) * 0.45;

  function movesFor(s) {
    return s.room.flatMap((id, i) => !id ? [] :
      !R.isMonster(id) ? [[i, null]] :
      R.canUseBlade(s, id) ? [[i, 'blade'], [i, 'fists']] : [[i, 'fists']]);
  }

  function solve(start, width = 120) {
    let beam = [{ s: start, path: [] }];
    while (beam.length) {
      const found = new Map();
      let win = null;
      const add = (s, path) => { const k = key(s); if (!found.has(k)) found.set(k, { s, path, w: worth(s) }); };
      const walk = (s, path) => {
        for (const m of movesFor(s)) {
          if (win) return;
          const n = copy(s);
          const ev = R.play(n, ...m);
          const p = [...path, m];
          if (n.won) win = p;
          else if (n.over) continue;
          else if (ev.dealt) add(n, p);
          else walk(n, p);
        }
      };
      for (const { s, path } of beam) {
        if (R.canFlee(s)) { const n = copy(s); R.flee(n); add(n, [...path, 'flee']); }
        walk(s, path);
        if (win) return win;
      }
      beam = [...found.values()].sort((a, b) => b.w - a.w).slice(0, width);
      if (beam.length && beam[0].path.length > 120) return null;
    }
    return null;
  }
  return { solve };
})();
if (typeof module !== 'undefined') module.exports = Solver;
