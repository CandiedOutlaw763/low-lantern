{
  const $ = id => document.getElementById(id);
  const SUIT = { S: '♠\uFE0E', C: '♣\uFE0E', D: '♦\uFE0E', H: '♥\uFE0E' };
  const load = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } };
  const small = matchMedia('(max-width: 760px)');
  const detail = (id, text) => { $(id).querySelector('span').textContent = text; };

  // ---------- Your record, your run, today's deck ----------
  function refresh() {
    const stats = { runs: 0, wins: 0, streak: 0, best: null, ...load('lantern-stats', {}) };
    const row = (label, n) => `<div><dt>${label}</dt><dd>${String(n).replace('-', '−')}</dd></div>`;
    $('record').innerHTML = stats.runs
      ? row('Best', stats.best) + row('Escapes', `${stats.wins}/${stats.runs}`) + (stats.streak > 1 ? row('Streak', stats.streak) : '')
      : '<div><dt>No runs finished yet</dt></div>';

    const run = load('lantern-run', null)?.game;
    const going = !!run && !run.over && run.seen.length > 4;
    $('m-continue').hidden = !going;
    if (going) detail('m-continue', `Room ${run.rooms}, ${run.hp} health`);
    $('m-continue').classList.toggle('first', going);
    $('m-new').classList.toggle('first', !going);

    const now = new Date(), day = [now.getFullYear(), now.getMonth() + 1, now.getDate()].join('-');
    const daily = load('lantern-daily', null);
    const mins = Math.ceil((new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1) - now) / 60000);
    const next = mins >= 60 ? `${Math.floor(mins / 60)}h ${mins % 60}m` : `${mins}m`;
    detail('m-daily', daily?.day === day ? `${daily.won ? 'Escaped' : 'Lost'}. Next in ${next}` : `Changes in ${next}`);

    const met = new Set([...load('lantern-met', []), ...(run?.seen ?? [])]);
    detail('m-cards', `${met.size} of 44 cards met`);
    fillWall(met);
    fillCards(met);

    const prefs = { sound: true, matchEqual: false, ...load('lantern-prefs', {}) };
    $('btn-sound').textContent = prefs.sound ? 'Sound on' : 'Sound off';
    $('btn-sound').setAttribute('aria-pressed', prefs.sound);
    $('opt-sound').checked = prefs.sound;
    $('opt-equal').checked = prefs.matchEqual;
  }
  const setPref = (key, value) => {
    try { localStorage.setItem('lantern-prefs', JSON.stringify({ ...load('lantern-prefs', {}), [key]: value })); } catch { /* not saved */ }
    refresh();
  };

  // ---------- Collection ----------
  function fillCards(met) {
    $('cards-text').textContent = met.size === 44 ? 'You have met everything down there.' : `You have met ${met.size} of 44 cards. The rest are still in the dark.`;
    $('cards').innerHTML = ['S', 'C', 'D', 'H'].flatMap(s => Rules.fullDeck().filter(id => id[0] === s)).map(id =>
      `<article class="card ${id[0]} ${met.has(id) ? '' : 'unmet'}"><div class="num">${id.slice(1)}<span>${SUIT[id[0]]}</span></div><div class="face">${Art.svg(id)}</div><h3>${met.has(id) ? Art.name(id) : 'Not met yet'}</h3></article>`).join('');
  }

  // ---------- The cellar: the same monsters twice, dark and lit ----------
  const order = ['S14', 'C11', 'S5', 'C7', 'S10', 'C6', 'S13', 'C10', 'S4', 'C13', 'S7', 'C8', 'S9', 'C4', 'S12', 'C3', 'S3', 'C9', 'S11', 'C12', 'S6', 'C5', 'S8', 'C14', 'S2', 'C2', 'S5', 'S14'];
  function fillWall(met) {
    const wall = order.slice(0, small.matches ? 15 : 28).map((id, i) =>
      Art.svg(id).replace('<svg', `<svg class="${met.has(id) ? 'met' : ''}" style="--d:${-(i * 2.7) % 7}s"`)).join('');
    document.querySelectorAll('#cellar > div').forEach(d => { d.innerHTML = wall; });
  }

  // The lantern follows the pointer, and wanders by itself until there is one.
  const lobby = $('lobby'), cellar = $('cellar');
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const light = (x, y) => { cellar.style.setProperty('--x', x + 'px'); cellar.style.setProperty('--y', y + 'px'); };
  const rest = () => light(cellar.clientWidth * (small.matches ? .5 : .7), cellar.clientHeight * .5);
  let held = 0, visible = true;
  lobby.addEventListener('pointermove', e => {
    const box = cellar.getBoundingClientRect();
    held = performance.now();
    light(e.clientX - box.left, e.clientY - box.top);
  });
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(lobby);
  const wander = t => {
    if (visible && !still.matches && (!held || t - held > 4000)) {
      const phone = small.matches;
      light(cellar.clientWidth * ((phone ? .5 : .7) + Math.sin(t / 2300) * (phone ? .34 : .22)), cellar.clientHeight * (.5 + Math.sin(t / 1500) * .3));
    }
    requestAnimationFrame(wander);
  };

  // ---------- Input ----------
  $('m-cards').onclick = () => $('dlg-cards').showModal();
  $('btn-settings').onclick = () => $('dlg-settings').showModal();
  $('btn-sound').onclick = () => setPref('sound', !$('opt-sound').checked);
  $('opt-sound').onchange = e => setPref('sound', e.target.checked);
  $('opt-equal').onchange = e => setPref('matchEqual', e.target.checked);
  addEventListener('keydown', e => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (!step || document.querySelector('dialog[open]') || scrollY > innerHeight / 2) return;
    const items = [...$('menu').children].filter(m => !m.hidden);
    const at = items.indexOf(document.activeElement);
    items[at < 0 ? 0 : (at + step + items.length) % items.length].focus();
    e.preventDefault();
  });
  small.addEventListener('change', () => { refresh(); rest(); });
  addEventListener('pageshow', e => { if (e.persisted) refresh(); });
  setInterval(refresh, 60000);

  refresh();
  rest();
  requestAnimationFrame(wander);
}
