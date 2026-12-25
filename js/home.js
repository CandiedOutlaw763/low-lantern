{
  const SUIT = { S: '♠\uFE0E', C: '♣\uFE0E', D: '♦\uFE0E', H: '♥\uFE0E' };
  const card = id => `<article class="card ${id[0]}"><div class="num">${id.slice(1)}<span>${SUIT[id[0]]}</span></div><div class="face">${Art.svg(id)}</div><h3>${Art.name(id)}</h3></article>`;
  document.querySelectorAll('[data-card]').forEach(el => el.insertAdjacentHTML('afterbegin', card(el.dataset.card)));

  // The same monsters twice: once in the dark, once lit.
  const order = ['S14', 'C11', 'S5', 'C7', 'S10', 'C6', 'S13', 'C10', 'S4', 'C13', 'S7', 'C8', 'S9', 'C4', 'S12', 'C3', 'S3', 'C9', 'S11', 'C12', 'S6', 'C5', 'S8', 'C14', 'S2', 'C2'];
  const small = matchMedia('(max-width: 760px)');
  const fill = () => {
    const wall = order.concat('S5', 'S14').slice(0, small.matches ? 20 : 28).map(Art.svg).join('');
    document.querySelectorAll('#cellar > div').forEach(d => { d.innerHTML = wall; });
  };
  fill();
  small.addEventListener('change', fill);

  // The lantern follows the pointer, and wanders by itself until there is one.
  const hero = document.querySelector('.hero'), cellar = document.getElementById('cellar');
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const light = (x, y) => { hero.style.setProperty('--x', x + 'px'); hero.style.setProperty('--y', y + 'px'); };
  let held = 0, visible = true;
  hero.addEventListener('pointermove', e => {
    const box = cellar.getBoundingClientRect();
    held = performance.now();
    light(e.clientX - box.left, e.clientY - box.top);
  });
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(hero);
  const wander = t => {
    if (visible && !still.matches && (!held || t - held > 4000)) {
      const w = cellar.clientWidth, h = cellar.clientHeight, a = small.matches ? .5 : .69;
      light(w * (a + Math.sin(t / 2300) * (small.matches ? .34 : .22)), h * (.5 + Math.sin(t / 1500) * .3));
    }
    requestAnimationFrame(wander);
  };
  if (small.matches || still.matches) light(cellar.clientWidth * (small.matches ? .5 : .69), cellar.clientHeight * .5);
  requestAnimationFrame(wander);

  try {
    const run = JSON.parse(localStorage.getItem('lantern-run'))?.game;
    if (run && !run.over && run.seen.length > 4) document.getElementById('play').textContent = 'Continue your run';
  } catch { /* no saved run */ }
}
