{
  const $ = id => document.getElementById(id);
  const SUIT = { C: '♣\uFE0E', S: '♠\uFE0E', D: '♦\uFE0E', H: '♥\uFE0E' };
  const FACE = { 11: 'J', 12: 'Q', 13: 'K', 14: 'A' };
  const { suit, value, isMonster } = Rules;

  // ---------- Saved data ----------
  const load = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } };
  const save = (key, data) => { try { localStorage.setItem(key, JSON.stringify(data)); } catch { /* private mode: play on without saving */ } };
  const stats = { runs: 0, wins: 0, streak: 0, best: null, ...load('lantern-stats', {}) };
  const prefs = { sound: true, matchEqual: false, ...load('lantern-prefs', {}) };

  let game, undo = [], fresh = new Set(), busy = false, sure = null, message = '';

  // ---------- Starting runs ----------
  // Tries decks until the solver finds a way through one.
  function beatable(nextSeed, opts) {
    let first;
    for (let i = 0; i < 25; i++) {
      const s = Rules.newGame(nextSeed(i), opts);
      first ??= s;
      if (Solver.solve(s, 40)) return s;
    }
    return first;
  }
  const today = () => { const d = new Date(); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].join('-'); };

  function start(kind) {
    const opts = { matchEqual: prefs.matchEqual, daily: kind === 'daily' };
    if (kind === 'same') game = Rules.newGame(game.seed, { ...opts, daily: game.daily });
    // Easier weapons are switched off here so everyone gets the same deck on the same day.
    else if (kind === 'daily') game = { ...beatable(i => `day-${today()}-${i}`, { daily: true }), matchEqual: opts.matchEqual };
    else game = beatable(() => Math.random().toString(36).slice(2, 10), opts);
    undo = [];
    sure = null;
    message = 'Play three of the four. The last one follows you down.';
    fresh = new Set(game.room);
    document.querySelectorAll('dialog[open]').forEach(d => d.close());
    sound('deal');
    render();
  }

  // ---------- Playing ----------
  const COMMENT = {
    blade: e => e.lost ? `${Art.name(e.id)} is dead. It got ${e.lost} past your guard.` : `${Art.name(e.id)} is dead. It never touched you.`,
    fists: e => `You beat ${Art.name(e.id)} bare-handed and took ${e.lost}.`,
    weapon: e => `You pick up: ${Art.name(e.id)}.`,
    heal: e => e.healed ? `${Art.name(e.id)}. You get ${e.healed} back.` : `${Art.name(e.id)}. You were already at full health.`,
    waste: e => `${Art.name(e.id)} does nothing. One remedy per room.`,
    flee: () => 'You slip past. That room is waiting at the bottom now.',
  };

  function act(slot, how) {
    const id = game.room[slot];
    if (busy || game.over || !id) return;
    if (isMonster(id)) {
      if (how === 'blade' && !Rules.canUseBlade(game, id)) return;
      const k = slot + how;
      if (Rules.damage(game, id, how) >= game.hp && sure !== k) { sure = k; message = 'That would kill you. Press again if you mean it.'; render(); return; }
    }
    const before = JSON.stringify(game), room = [...game.room];
    const e = Rules.play(game, slot, how);
    if (!e) return;
    undo.push(before);
    // Once new cards are face up there is no taking it back.
    if (e.dealt || game.over) undo = [];
    finish(e, room, slot);
  }

  function flee() {
    if (busy) return;
    const room = [...game.room];
    const e = Rules.flee(game);
    if (!e) return;
    undo = [];
    finish(e, room, null);
  }

  function finish(e, room, slot) {
    busy = true;
    sure = null;
    message = COMMENT[e.type](e);
    fresh = new Set(game.room.filter(id => id && !room.includes(id)));
    if (e.type === 'flee') fresh = new Set(game.room);
    sound({ blade: 'slash', fists: 'thud', weapon: 'steel', heal: 'drink', waste: 'empty', flee: 'deal' }[e.type]);

    const slots = $('room').children;
    for (const [i, el] of [...slots].entries()) if (slot === null || i === slot) el.classList.add('gone');
    const n = e.lost ? '−' + e.lost : e.healed ? '+' + e.healed : '';
    if (n && slot !== null) slots[slot].firstElementChild.insertAdjacentHTML('beforeend', `<b class="float">${n}</b>`);
    if (e.lost) { $('room').classList.remove('hurt'); void $('room').offsetWidth; $('room').classList.add('hurt'); }
    renderStatus();

    if (game.over) record();
    persist();
    setTimeout(() => {
      busy = false;
      if (e.dealt) sound('deal');
      render();
      if (game.over) showEnd();
    }, 330);
  }

  function takeBack() {
    if (busy || !undo.length) return;
    game = JSON.parse(undo.pop());
    sure = null;
    fresh = new Set();
    message = 'Taken back.';
    render();
  }

  // ---------- Drawing ----------
  function actions(id, i) {
    const btn = (how, label, cls = '') => `<button data-slot="${i}" data-how="${how}" class="${cls}">${label}</button>`;
    if (suit(id) === 'D') return btn('', 'Take');
    if (suit(id) === 'H') return game.drank ? btn('', 'Throw away', 'second') : btn('', `Use <b>+${Math.min(20 - game.hp, value(id))}</b>`);
    const fight = (how, word, cls) => {
      const n = Rules.damage(game, id, how), lethal = n >= game.hp;
      return btn(how, sure === i + how ? 'Die here?' : `${word} <b>${n ? '−' + n : 0}</b>`, lethal ? 'lethal' : cls);
    };
    return Rules.canUseBlade(game, id) ? fight('blade', 'Blade', '') + fight('fists', 'Fists', 'second') : fight('fists', 'Fists', '');
  }

  function render() {
    let n = 0;
    $('room').innerHTML = game.room.map((id, i) => !id ? '<div class="slot empty"></div>' :
      `<div class="slot"><article class="card ${suit(id)} ${fresh.has(id) ? 'deal' : ''}" style="--n:${fresh.has(id) ? n++ : 0}">
        <div class="num">${value(id)}<span>${SUIT[suit(id)]}</span></div>
        <div class="face">${Art.svg(id)}</div>
        <h3>${Art.name(id)}</h3>
        <div class="acts">${actions(id, i)}</div>
      </article></div>`).join('');
    fresh = new Set();
    renderStatus();
    persist();
  }

  function renderStatus() {
    const s = game;
    $('log').textContent = message;
    $('depth').textContent = (s.daily ? "Today's deck, " : '') + (s.deck.length ? `${s.deck.length} cards below` : 'nothing below');
    $('btn-flee').disabled = !Rules.canFlee(s);
    $('btn-flee').textContent = s.justFled && s.played === 0 ? "Can't slip past twice" : 'Slip past this room';
    $('btn-undo').disabled = !undo.length;
    $('hp').textContent = s.hp;
    $('flames').innerHTML = Array.from({ length: 20 }, (_, i) => `<i class="${i < s.hp ? 'lit' : ''}"></i>`).join('');
    document.body.classList.toggle('low', s.hp <= 6);
    document.documentElement.style.setProperty('--light', s.hp / 20);
    const limit = Rules.bladeLimit(s);
    $('blade').innerHTML = !s.weapon ? '<div><strong>Bare hands</strong>Diamonds are weapons.</div>' :
      `${Art.svg(s.weapon.id)}<div><strong>${Art.name(s.weapon.id)}, ${value(s.weapon.id)}</strong>
       ${!s.weapon.slain.length ? 'Fresh. Works on anything.' : limit < 2 ? 'Worn out. Nothing is weak enough.' : `Works on ${limit === 2 ? '2s' : limit + ' or lower'}.`}
       <div class="slain">${s.weapon.slain.map(id => `<span class="pip">${value(id)}<i>${SUIT[suit(id)]}</i></span>`).join('')}</div></div>`;
  }

  // ---------- Endings and records ----------
  function record() {
    const score = Rules.score(game);
    stats.runs++;
    stats.wins += game.won ? 1 : 0;
    stats.streak = game.won ? stats.streak + 1 : 0;
    stats.newBest = stats.best === null || score > stats.best;
    if (stats.newBest) stats.best = score;
    save('lantern-stats', stats);
    if (game.daily) {
      const day = game.seed.split('-').slice(1, 4).join('-'), last = load('lantern-daily', null);
      // Keep the win if today's deck has already been beaten.
      if (last?.day !== day || !last.won) save('lantern-daily', { day, won: game.won, score });
    }
  }

  function showEnd() {
    const left = [...game.deck, ...game.room].filter(id => id && isMonster(id)).length;
    $('end-art').innerHTML = Art.svg(game.last);
    $('end-title').textContent = game.won ? 'You made it out' : `${Art.name(game.last)} got you`;
    $('end-text').textContent = game.won
      ? `All 44 cards cleared, with ${game.hp} health to spare.`
      : `${left} ${left === 1 ? 'monster was' : 'monsters were'} still ahead of you.${game.daily ? '' : ' This deck can be beaten, if you want another go at it.'}`;
    const row = (label, n) => `<div><dt>${label}</dt><dd>${n}</dd></div>`;
    const signed = n => String(n).replace('-', '−');
    $('end-stats').innerHTML = row(stats.newBest && stats.runs > 1 ? 'Score, your best yet' : 'Score', signed(Rules.score(game)))
      + row('Best', signed(stats.best)) + row('Escapes', `${stats.wins} of ${stats.runs}`) + (stats.streak > 1 ? row('In a row', stats.streak) : '');
    sound(game.won ? 'win' : 'lose');
    $('dlg-end').showModal();
  }

  function showSeen() {
    const row = (title, letter, top) => `<div><h3>${title} ${SUIT[letter]}</h3>${Array.from({ length: top - 1 }, (_, i) => {
      const id = letter + (i + 2), met = game.seen.includes(id);
      return `<span class="pip ${met ? 'met' : ''}" title="${met ? Art.name(id) : 'Not met yet'}">${i + 2}</span>`;
    }).join('')}</div>`;
    $('seen').innerHTML = row('Monsters', 'S', 14) + row('Monsters', 'C', 14) + row('Weapons', 'D', 10) + row('Remedies', 'H', 10);
    $('dlg-seen').showModal();
  }

  const met = new Set(load('lantern-met', []));
  const persist = () => {
    save('lantern-run', { game, undo, message });
    const before = met.size;
    game.seen.forEach(id => met.add(id));
    if (met.size > before) save('lantern-met', [...met]);
  };

  // ---------- Sound, made on the fly ----------
  let audio;
  function sound(name) {
    if (!prefs.sound || !audio) return;
    const t = audio.currentTime;
    const tone = (type, from, to, at, len, vol) => {
      const o = audio.createOscillator(), g = audio.createGain();
      o.type = type;
      o.frequency.setValueAtTime(from, t + at);
      o.frequency.exponentialRampToValueAtTime(to, t + at + len);
      g.gain.setValueAtTime(vol, t + at);
      g.gain.exponentialRampToValueAtTime(.001, t + at + len);
      o.connect(g).connect(audio.destination);
      o.start(t + at); o.stop(t + at + len);
    };
    const noise = (freq, at, len, vol) => {
      const b = audio.createBuffer(1, audio.sampleRate * len, audio.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2;
      const src = audio.createBufferSource(), f = audio.createBiquadFilter(), g = audio.createGain();
      src.buffer = b; f.type = 'bandpass'; f.frequency.value = freq; g.gain.value = vol;
      src.connect(f).connect(g).connect(audio.destination);
      src.start(t + at);
    };
    ({
      deal: () => [0, .07, .14].forEach(at => noise(2400, at, .06, .35)),
      slash: () => { noise(4200, 0, .14, .5); tone('triangle', 900, 240, .02, .16, .12); },
      thud: () => { tone('sine', 150, 45, 0, .22, .5); noise(500, 0, .1, .5); },
      steel: () => { tone('triangle', 1250, 1180, 0, .4, .12); tone('triangle', 1880, 1800, .03, .3, .07); },
      drink: () => [320, 410, 520].forEach((f, i) => tone('sine', f, f * 1.25, i * .08, .1, .2)),
      empty: () => tone('sine', 260, 170, 0, .18, .16),
      win: () => [262, 330, 392, 523, 659].forEach((f, i) => tone('triangle', f, f, i * .13, .5, .16)),
      lose: () => [220, 185, 147, 98].forEach((f, i) => tone('triangle', f, f * .97, i * .2, .5, .2)),
    })[name]();
  }
  // Browsers only allow audio after the player has done something.
  for (const type of ['pointerdown', 'keydown']) addEventListener(type, () => {
    try { audio ??= new AudioContext(); if (audio.state === 'suspended') audio.resume(); } catch { /* no audio here */ }
  }, true);
  const showSound = () => { $('btn-sound').textContent = prefs.sound ? 'Sound on' : 'Sound off'; $('btn-sound').setAttribute('aria-pressed', prefs.sound); };

  // ---------- Input ----------
  $('room').addEventListener('click', e => {
    const b = e.target.closest('button');
    if (b) act(+b.dataset.slot, b.dataset.how);
  });
  $('btn-flee').onclick = flee;
  $('btn-undo').onclick = takeBack;
  $('btn-rules').onclick = () => $('dlg-rules').showModal();
  $('btn-seen').onclick = showSeen;
  $('btn-new').onclick = () => {
    if (game.over) return showEnd();
    $('new-text').textContent = 'The run you are on will be dropped. It won\'t count against you.';
    $('dlg-new').showModal();
  };
  $('btn-sound').onclick = () => { prefs.sound = !prefs.sound; save('lantern-prefs', prefs); showSound(); sound('steel'); };
  $('opt-equal').checked = prefs.matchEqual;
  $('opt-equal').onchange = e => { prefs.matchEqual = e.target.checked; save('lantern-prefs', prefs); };
  document.querySelectorAll('[data-start]').forEach(b => b.onclick = () => start(b.dataset.start));
  addEventListener('keydown', e => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]')) return;
    const n = /^(Digit|Numpad)([1-4])$/.exec(e.code);
    if (n) {
      const slot = n[2] - 1, id = game.room[slot];
      if (id) act(slot, !isMonster(id) ? '' : !e.shiftKey && Rules.canUseBlade(game, id) ? 'blade' : 'fists');
    } else if (e.code === 'KeyF') flee();
    else if (e.code === 'KeyZ') takeBack();
  });

  // ---------- Boot ----------
  showSound();
  const saved = load('lantern-run', null);
  const running = saved?.game?.room && !saved.game.over;
  const wantsDaily = location.hash === '#daily' && !(running && saved.game.seed.startsWith(`day-${today()}-`));
  const wantsNew = location.hash === '#new';
  if (location.hash) history.replaceState(null, '', location.pathname);
  if (running) {
    ({ game, undo, message } = saved);
    render();
    // Don't throw away a run in progress without asking.
    if (wantsDaily || wantsNew) game.seen.length > 4 ? $('btn-new').click() : start(wantsDaily ? 'daily' : 'random');
  } else start(wantsDaily ? 'daily' : 'random');
}
