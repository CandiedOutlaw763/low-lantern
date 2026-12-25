// Low Lantern rules engine. No DOM in here, so it also runs under Node for tests.
// A card id is a suit letter and a value: C and S are monsters, D is a weapon, H is a remedy.
const Rules = (() => {
  const MAX_HP = 20;

  const suit = id => id[0];
  const value = id => +id.slice(1);
  const isMonster = id => suit(id) === 'C' || suit(id) === 'S';

  function fullDeck() {
    const ids = [];
    for (let v = 2; v <= 14; v++) ids.push('C' + v, 'S' + v);
    for (let v = 2; v <= 10; v++) ids.push('D' + v, 'H' + v);
    return ids;
  }

  function random(seed) {
    let h = 2166136261;
    for (const c of String(seed)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
    return () => {
      h = (h + 0x6d2b79f5) | 0;
      let t = Math.imul(h ^ (h >>> 15), 1 | h);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function shuffle(list, rnd) {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }

  function newGame(seed, { matchEqual = false, daily = false } = {}) {
    const s = {
      seed: String(seed), daily, matchEqual,
      deck: shuffle(fullDeck(), random(seed)),
      room: [null, null, null, null],
      hp: MAX_HP, weapon: null,
      played: 0, drank: false, justFled: false,
      rooms: 0, seen: [], last: null, over: false, won: false,
    };
    deal(s);
    return s;
  }

  const cardsInRoom = s => s.room.filter(Boolean).length;

  function deal(s) {
    for (let i = 0; i < 4; i++) {
      if (!s.room[i] && s.deck.length) {
        s.room[i] = s.deck.shift();
        if (!s.seen.includes(s.room[i])) s.seen.push(s.room[i]);
      }
    }
    s.played = 0;
    s.drank = false;
    s.rooms++;
  }

  // A blade that has killed something only works on weaker monsters from then on.
  function bladeLimit(s) {
    if (!s.weapon) return 0;
    const { slain } = s.weapon;
    if (!slain.length) return 14;
    const last = value(slain[slain.length - 1]);
    return s.matchEqual ? last : last - 1;
  }

  const canUseBlade = (s, id) => !!s.weapon && value(id) <= bladeLimit(s);
  const damage = (s, id, how) =>
    how === 'blade' ? Math.max(0, value(id) - value(s.weapon.id)) : value(id);

  const canFlee = s =>
    !s.over && !s.justFled && s.played === 0 && s.deck.length > 0 && cardsInRoom(s) === 4;

  function flee(s) {
    if (!canFlee(s)) return null;
    s.deck.push(...s.room);
    s.room = [null, null, null, null];
    deal(s);
    s.justFled = true;
    return { type: 'flee' };
  }

  // how: 'blade' or 'fists' for monsters, ignored for everything else.
  function play(s, slot, how) {
    const id = s.room[slot];
    if (s.over || !id) return null;
    let event;
    if (isMonster(id)) {
      if (how === 'blade' && !canUseBlade(s, id)) return null;
      const lost = damage(s, id, how);
      if (how === 'blade') s.weapon.slain.push(id);
      s.hp = Math.max(0, s.hp - lost);
      event = { type: how === 'blade' ? 'blade' : 'fists', id, lost };
    } else if (suit(id) === 'D') {
      s.weapon = { id, slain: [] };
      event = { type: 'weapon', id };
    } else if (s.drank) {
      event = { type: 'waste', id };
    } else {
      const healed = Math.min(MAX_HP - s.hp, value(id));
      s.hp += healed;
      s.drank = true;
      event = { type: 'heal', id, healed };
    }
    s.room[slot] = null;
    s.last = id;
    s.played++;
    s.justFled = false;

    if (s.hp === 0) {
      s.over = true;
    } else if (cardsInRoom(s) === 0 && !s.deck.length) {
      s.over = s.won = true;
    } else if (cardsInRoom(s) <= 1 && s.deck.length) {
      deal(s);
      event.dealt = true;
    }
    return event;
  }

  // Win: health left, plus the last remedy if you finish on one at full health.
  // Loss: minus the value of every monster still below.
  function score(s) {
    if (s.won) return s.hp + (s.hp === MAX_HP && suit(s.last) === 'H' ? value(s.last) : 0);
    return -[...s.deck, ...s.room].filter(id => id && isMonster(id)).reduce((n, id) => n + value(id), 0);
  }

  return { MAX_HP, suit, value, isMonster, fullDeck, newGame, bladeLimit, canUseBlade, damage, canFlee, flee, play, score, cardsInRoom };
})();
if (typeof module !== 'undefined') module.exports = Rules;
