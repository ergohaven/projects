/* One-shot source-pixel cable emergence. No scroll/input ownership. */
(() => {
  'use strict';
  const root = document.querySelector('[data-cable-emergence]');
  const original = root?.querySelector('img');
  const reduced = (window.sm62ReducedMotion ?? matchMedia('(prefers-reduced-motion: reduce)'));
  if (!original || reduced.matches || !window.IntersectionObserver || !Element.prototype.animate) return;
  const chapter = root.closest('#connection');
  const chapters = [...chapter.closest('.sm62-story').children].filter(node => node.matches('section,[data-sm62-exploded],[data-sm62-screens],[data-sm62-folding]'));
  const restored = performance.getEntriesByType('navigation')[0]?.type === 'reload' &&
    (location.hash === '#connection' || (!location.hash && chapters[history.state?.sm62Reading?.index] === chapter));
  if (restored) { original.loading = 'eager'; root.dataset.cableState = 'done'; return; }
  let state = 'waiting', observer, near, deadline, readyTimer;
  const layers = [], effects = [];
  const cleanup = [];
  const listen = (target, name, fn) => { target.addEventListener(name, fn); cleanup.push(() => target.removeEventListener(name, fn)); };
  const settle = () => {
    if (state === 'done') return;
    state = 'done'; root.dataset.cableState = state;
    clearTimeout(deadline); clearTimeout(readyTimer); observer?.disconnect(); near?.disconnect();
    root.classList.remove('cable-emergence-active');
    effects.forEach(effect => effect.cancel()); layers.forEach(layer => layer.remove());
    cleanup.forEach(fn => fn()); reduced.removeEventListener('change', settle);
  };
  const visible = () => {
    const r = root.getBoundingClientRect();
    return !document.hidden && r.width > 0 && Math.min(r.bottom, innerHeight) - Math.max(r.top, 0) >= Math.min(r.height * .25, innerHeight * .25);
  };
  const start = () => {
    if (state !== 'ready' || !visible()) return;
    state = 'running'; root.dataset.cableState = state; observer.disconnect();
    // Start below the actual baseline, including both alpha shadow radii.
    try {
      layers.forEach((layer, i) => effects.push(layer.animate([
        {transform:'translateY(calc(100% + 32px))'}, {transform:'translateY(0)'}
      ], {duration:[450,450,500][i], delay:[0,220,460][i], easing:'cubic-bezier(.22,1,.36,1)', fill:'both'})));
      deadline = setTimeout(settle, 1210);
      Promise.all(effects.map(effect => effect.finished)).then(settle, settle);
    } catch (_) { settle(); }
  };
  listen(document, 'visibilitychange', () => { if (state === 'running') settle(); else if (!document.hidden) start(); });
  for (const event of ['pagehide','beforeprint','hashchange']) listen(window,event,settle);
  listen(document,'focusin', event => { if (root.contains(event.target)) settle(); });
  listen(document,'keydown', event => { if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'f') settle(); });
  listen(window,'resize', () => { if (state === 'running') settle(); else start(); });
  reduced.addEventListener('change', settle);
  const prepare = () => {
    if (state !== 'waiting') return;
    near?.disconnect();
    state = 'loading'; root.dataset.cableState = state;
    // Never hide a cable that may already have painted on entry.
    const bounds = root.getBoundingClientRect();
    if (bounds.top >= innerHeight) root.classList.add('cable-emergence-active');
    else { original.loading = 'eager'; settle(); return; }
    original.loading = 'eager';
    const masks = ['c','a','coil'].map(name => {
      const image = new Image(); image.src = root.dataset['mask' + name[0].toUpperCase() + name.slice(1)];
      return image.decode().then(() => image.src);
    });
    Promise.all([original.decode(), ...masks]).then(([, ...urls]) => {
      if (state === 'done') return;
      clearTimeout(readyTimer);
      urls.forEach((url,i) => {
        const layer = document.createElement('span'); layer.className = 'sm62-cable-piece'; layer.dataset.cablePiece = ['c','a','coil'][i]; layer.setAttribute('aria-hidden','true');
        const image = original.cloneNode(false); image.alt = ''; image.removeAttribute('id'); image.loading = 'eager';
        image.style.maskImage = `url("${url}")`; layer.append(image); root.append(layer); layers.push(layer);
      });
      state = 'ready'; root.dataset.cableState = state; start();
    }).catch(settle);
  };
  // A small near-entry allowance prepares decoding without fetching at the top.
  near = new IntersectionObserver(entries => {
    if (entries.some(entry => entry.isIntersecting)) prepare();
  }, {rootMargin:'1600px 0px',threshold:0});
  observer = new IntersectionObserver(() => {
    if (state === 'loading' && visible() && !readyTimer) readyTimer = setTimeout(settle, 250);
    start();
  },{threshold:[0,.25,.5,1]});
  near.observe(root); observer.observe(root);
})();
