const test = require('node:test');
const assert = require('node:assert');
const R = require('../js/rules.js');
const Solver = require('../js/solver.js');

const table = (room, over = {}) => ({ ...R.newGame('t'), room, deck: ['C2', 'C3', 'C4', 'C5', 'C6'], ...over });

test('deck has 44 cards: 26 monsters, 9 weapons, 9 remedies', () => {
  const d = R.fullDeck();
  assert.equal(new Set(d).size, 44);
  assert.equal(d.filter(R.isMonster).length, 26);
});
test('same seed gives the same deck', () => {
  assert.deepEqual(R.newGame('abc'), R.newGame('abc'));
  assert.notDeepEqual(R.newGame('abc').deck, R.newGame('abd').deck);
});
test('fists take full damage, blade takes the difference, never below zero', () => {
  let s = table(['C9', 'D5', 'S3', 'H4']);
  R.play(s, 0, 'fists'); assert.equal(s.hp, 11);
  R.play(s, 1); R.play(s, 2, 'blade'); assert.equal(s.hp, 11);
});
test('a used blade only works on weaker monsters', () => {
  const s = table(['C9', 'S9', 'S8', 'H4'], { weapon: { id: 'D5', slain: [] } });
  R.play(s, 0, 'blade'); assert.equal(s.hp, 16);
  assert.equal(R.canUseBlade(s, 'S9'), false);
  assert.equal(R.play(s, 1, 'blade'), null);
  assert.equal(R.canUseBlade(s, 'S8'), true);
  s.matchEqual = true; assert.equal(R.canUseBlade(s, 'S9'), true);
});
test('a new weapon replaces the old one and its kills', () => {
  const s = table(['D3', 'C2', 'C3', 'C4'], { weapon: { id: 'D9', slain: ['C4'] } });
  R.play(s, 0); assert.deepEqual(s.weapon, { id: 'D3', slain: [] });
});
test('only the first remedy in a room heals, and health caps at 20', () => {
  const s = table(['H5', 'H9', 'C2', 'C3'], { hp: 10 });
  R.play(s, 0); assert.equal(s.hp, 15);
  assert.equal(R.play(s, 1).type, 'waste'); assert.equal(s.hp, 15);
  const t = table(['H9', 'C2', 'C3', 'C4'], { hp: 18 });
  assert.equal(R.play(t, 0).healed, 2);
});
test('the fourth card stays in its place and three new ones join it', () => {
  const s = table(['D2', 'D3', 'S7', 'D4']);
  R.play(s, 0); R.play(s, 1);
  assert.equal(R.play(s, 3).dealt, true);
  assert.deepEqual(s.room, ['C2', 'C3', 'S7', 'C4']);
  assert.equal(s.played, 0);
});
test('no fleeing twice in a row or after playing a card', () => {
  const s = R.newGame('flee'); const room = [...s.room];
  assert.ok(R.flee(s)); assert.deepEqual(s.deck.slice(-4), room);
  assert.equal(R.flee(s), null);
  const t = table(['D2', 'D3', 'S7', 'D4']); R.play(t, 0);
  assert.equal(R.canFlee(t), false);
});
test('scores', () => {
  const s = table(['H7', null, null, null], { deck: [] });
  R.play(s, 0); assert.ok(s.won); assert.equal(R.score(s), 27);
  const d = table(['S14', 'C9', 'H2', 'D2'], { hp: 5, deck: ['C3', 'H9'] });
  R.play(d, 0, 'fists'); assert.ok(d.over && !d.won); assert.equal(R.score(d), -12);
});
test('3,000 random runs all end cleanly', () => {
  for (let g = 0; g < 3000; g++) {
    const s = R.newGame('sim' + g);
    for (let steps = 0; !s.over; steps++) {
      assert.ok(steps < 200 && s.hp > 0 && s.hp <= 20);
      if (R.canFlee(s) && Math.random() < .3) { R.flee(s); continue; }
      const slot = s.room.findIndex(Boolean);
      R.play(s, slot, R.canUseBlade(s, s.room[slot]) ? 'blade' : 'fists');
    }
    if (!s.won) assert.ok(R.score(s) <= 0);
  }
});
test('checking a deck leaves the real game untouched', () => {
  const s = R.newGame('sim1'), before = JSON.stringify(s);
  Solver.solve(s, 40);
  assert.equal(JSON.stringify(s), before);
});
test('the solver finds real winning lines', () => {
  let wins = 0;
  for (let g = 0; g < 20; g++) {
    const path = Solver.solve(R.newGame('sim' + g), 40);
    if (!path) continue;
    const s = R.newGame('sim' + g);
    for (const m of path) assert.ok(m === 'flee' ? R.flee(s) : R.play(s, ...m));
    assert.ok(s.won && s.seen.length === 44 && R.score(s) > 0);
    wins++;
  }
  assert.ok(wins >= 8);
});
