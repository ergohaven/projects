/* Preserve original large photo bytes, but bypass the browser's multi-screen
   lazy-image threshold. Preload near entry; direct links and no-IO still work. */
(() => {
  const images = [...document.querySelectorAll('img[data-sm62-deferred-src]')];
  if (!images.length) return;
  const load = image => {
    image.loading = 'eager';
    image.src = image.dataset.sm62DeferredSrc;
    image.removeAttribute('data-sm62-deferred-src');
  };
  if (!('IntersectionObserver' in window)) { images.forEach(load); return; }
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) if (entry.isIntersecting) {
      load(entry.target); observer.unobserve(entry.target);
    }
  }, {rootMargin:'600px 0px',threshold:0});
  for (const image of images) observer.observe(image);
})();

// Reuse the border-only sweep in both framed SM62 chapters.
document.querySelectorAll('.product-page--sm62 :is(#specifications,#connection)').forEach(section => {
  const connection = section.id === 'connection';
  const grid = section.querySelector(connection ? '.sm62-connection__bento' : '.specs-chapter__groups');
  if (!grid || !('IntersectionObserver' in window) || !('ResizeObserver' in window)) return;
  const cards = [...grid.querySelectorAll(connection ? '.sm62-connection__card,.sm62-connection__media' : '.specs-chapter__group')];
  if (connection) for (const card of cards) {
    const layer = document.createElement('span');
    layer.className = 'sm62-frame-wave';
    layer.setAttribute('aria-hidden','true');
    card.append(layer);
  }
  const clocks = [{key:'a',first:[450,1350],rest:[2700,8500]}, {key:'b',first:[1700,9200],rest:[4800,13800]}];
  const placeBeam = clock => {
    if (clock.angle == null) return;
    const radians = clock.angle * Math.PI / 180;
    const x = Math.sin(radians), y = -Math.cos(radians);
    const travel = .64 * (Math.abs(x)*grid.clientWidth + Math.abs(y)*grid.clientHeight);
    grid.style.setProperty(`--sm62-specs-travel-x-${clock.key}`, `${x*travel}px`);
    grid.style.setProperty(`--sm62-specs-travel-y-${clock.key}`, `${y*travel}px`);
  };
  const measure = () => {
    grid.style.setProperty('--sm62-specs-field-h', `${grid.clientHeight}px`);
    for (const card of cards) {
      const local = card.offsetParent === grid;
      card.style.setProperty('--sm62-specs-x', `${card.offsetLeft - (local ? 0 : grid.offsetLeft)}px`);
      card.style.setProperty('--sm62-specs-y', `${card.offsetTop - (local ? 0 : grid.offsetTop)}px`);
      if (connection) card.style.setProperty('--frame-wave-width', getComputedStyle(card,'::after').borderTopWidth);
    }
    clocks.forEach(placeBeam);
  };
  const geometry = new ResizeObserver(measure);
  geometry.observe(grid);
  cards.forEach(card => geometry.observe(card));
  const reduced = (window.sm62ReducedMotion ?? matchMedia('(prefers-reduced-motion: reduce)'));
  const random = (lo, hi) => lo + Math.random() * (hi - lo);
  // Shuffle the four directions without replacement so vertical passes never get crowded out.
  let directions = [];
  let previousDirection;
  const nextDirection = () => {
    if (!directions.length) directions = [0,90,180,270];
    const choices = directions.length > 1 ? directions.filter(d => d !== previousDirection) : directions;
    const direction = choices[Math.floor(random(0,choices.length))];
    directions = directions.filter(d => d !== direction);
    previousDirection = direction;
    return direction;
  };
  let visible = false, running = false;
  const attr = clock => `data-specs-pass-${clock.key}`;
  const schedule = (clock, range) => {
    clock.timer = setTimeout(() => {
      const duration = random(3200,5700);
      const direction = nextDirection();
      clock.angle = direction + (Math.random() < .5 ? -1 : 1) * random(13,28);
      grid.style.setProperty(`--sm62-specs-tilt-${clock.key}`, `${clock.angle}deg`);
      measure();
      grid.style.setProperty(`--sm62-specs-strength-${clock.key}`, `${random(26,46)}%`);
      grid.style.setProperty(`--sm62-specs-duration-${clock.key}`, `${duration}ms`);
      section.setAttribute(attr(clock), '');
      clock.timer = setTimeout(() => {
        section.removeAttribute(attr(clock));
        schedule(clock,clock.rest);
      },duration);
    },random(...range));
  };
  const sync = () => {
    const show = visible && !document.hidden && !reduced.matches;
    if (show === running) return;
    running = show;
    for (const clock of clocks) {
      if (running) schedule(clock,clock.first);
      else { clearTimeout(clock.timer); section.removeAttribute(attr(clock)); }
    }
  };
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync(); }).observe(grid);
  document.addEventListener('visibilitychange', sync);
  reduced.addEventListener('change', sync);
});

// Request only the responsive switch photograph while passing the preceding
// chapters, rather than waiting for its own entrance to admit the image.
(() => {
  const photo = document.querySelector('[data-sm62-switch-photo]');
  if (!photo || !('IntersectionObserver' in window)) return;
  const observer = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return;
    photo.loading = 'eager';
    observer.disconnect();
  }, {rootMargin:'0px 0px 2600px 0px'});
  observer.observe(photo.closest('#switches'));
})();

/* SM62 reference motion: ascending diagonal text aperture, delayed body,
   image aperture; native document/sticky coordinates never transformed. */
(() => {
  'use strict';
  const story = document.querySelector('.sm62-story');
  const reduced = (window.sm62ReducedMotion ?? matchMedia('(prefers-reduced-motion: reduce)'));
  if (!story || reduced.matches || !('IntersectionObserver' in window) || !Element.prototype.animate) {
    window.sm62HeroBootstrap?.registered();
    return;
  }
  const effects = new Map();
  const deadlines = new Map();
  const pendingStarts = new Set();
  const switchMedia = story.querySelector('#switches .sm62-photo__media');
  let observer;
  const settle = node => {
    pendingStarts.delete(node);
    clearTimeout(deadlines.get(node));
    deadlines.delete(node);
    const effect = effects.get(node);
    effects.delete(node);
    if (effect) effect.cancel();
    observer?.unobserve(node);
    node.removeAttribute('data-sm62-entrance');
  };
  const play = node => {
    const effect = effects.get(node);
    if (!effect) return;
    pendingStarts.delete(node);
    try {
      effect.play();
      // Text must not depend indefinitely on a WAAPI finish notification.
      // Arm only on entry, never from registration for an offscreen chapter.
      if (!/^(half-left|half-right|cable-top)$/.test(node.dataset.sm62Entrance || '')) {
        clearTimeout(deadlines.get(node));
        deadlines.set(node,setTimeout(() => settle(node),effect.effect.getComputedTiming().endTime + 250));
      }
      observer.unobserve(node);
    } catch (_) { settle(node); }
  };
  const settleAll = () => { for (const node of [...effects.keys()]) settle(node); };
  const visible = node => { const r = node.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight * .94 && r.width > 0; };
  const start = (node, intersecting = false) => {
    const effect = effects.get(node);
    if (!effect || effect.playState !== 'paused') return;
    // IO admission is authoritative: its rounded edge can disagree with a
    // second fractional geometry check while the clipped ratio stays zero.
    // Deferred decode/player gates still recheck real visibility on retry.
    if ((!intersecting && !visible(node)) ||
        (node === switchMedia && node.getBoundingClientRect().top > innerHeight * .68) ||
        (node.matches('.sm62-exploded__media') && node.getBoundingClientRect().top > innerHeight * .6) ||
        (node.closest('.sm62-screens .copy') && Number(getComputedStyle(node.closest('.copy')).opacity) < .02)) {
      pendingStarts.add(node);
      return;
    }
    if (node.dataset.sm62Entrance === 'layout-fade') {
      // One trigger for the whole keyboard, including stacked phone halves.
      for (const half of node.closest('.sm62-layout__panel').querySelectorAll('.sm62-layout__half')) {
        const fade = effects.get(half);
        if (fade?.playState === 'paused') play(half);
      }
    } else play(node);
  };
  const register = (node, frames, timing, kind) => {
    try {
    const effect = node.animate(frames, {easing:'cubic-bezier(.22,1,.36,1)',fill:'both',...timing});
    effect.pause(); effect.currentTime = 0;
    effects.set(node,effect); node.dataset.sm62Entrance = kind;
    // An inset(100%) aperture can sit below the root while its full media box
    // fills the viewport. Its real box needs the same event-driven entry check.
    if (kind === 'image') pendingStarts.add(node);
    effect.onfinish = () => settle(node);
    observer.observe(node);
    } catch (_) { settle(node); }
  };
  try {
    const admit = (node, intersecting = false) => {
      if (!effects.has(node) || (!intersecting && !visible(node))) return;
      if (node.id === 'sm62-games-title' && !node.closest('#games').dataset.spacingReady) {
        pendingStarts.add(node);
        return;
      }
      if (node.closest('.sm62-hero__identity') && document.documentElement.dataset.sm62HeroReady === 'pending') {
        pendingStarts.add(node);
        return;
      }
      // Own photographic artwork, not a preceding hidden hover/mask image.
      const image = node.querySelector(':scope > img, :scope > picture > img') || node.querySelector('img');
      if (image && !image.complete && !node.dataset.sm62ImageTimeout) {
        if (!node.dataset.sm62ImageWait) {
          node.dataset.sm62ImageWait = 'true';
          image.loading = 'eager';
          image.addEventListener('load', () => start(node), {once:true});
          image.addEventListener('error', () => settle(node), {once:true});
          setTimeout(() => { node.dataset.sm62ImageTimeout = 'true'; start(node); }, 1400);
        }
        return;
      }
      start(node, intersecting);
    };
    observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const node = entry.target;
        const effect = effects.get(node);
        if (!effect || effect.playState !== 'paused') continue;
        admit(node, true);
      }
    }, { rootMargin: '0px 0px -6% 0px', threshold: [0,.25,.5] });
    // A gate rejected after IO admission needs another wake-up: a fully clipped
    // element may never cross another ratio threshold. Event-driven, no idle loop.
    let retryFrame = 0;
    const retryPending = () => {
      if (!pendingStarts.size || retryFrame) return;
      retryFrame = requestAnimationFrame(() => {
        retryFrame = 0;
        for (const node of pendingStarts) admit(node);
      });
    };
    window.addEventListener('scroll', retryPending, {passive:true});
    window.addEventListener('resize', retryPending, {passive:true});
    window.addEventListener('sm62-hero-ready', retryPending);
    window.addEventListener('sm62-games-spacing-ready', retryPending);
    const savedChapter = [...story.children].filter(node => node.matches('section,[data-sm62-exploded],[data-sm62-screens],[data-sm62-folding]'))[history.state?.sm62Reading?.index];
    const restoredExploded = performance.getEntriesByType('navigation')[0]?.type === 'reload'
      && (['#transport', '#transport-track'].includes(location.hash)
        || (!location.hash && savedChapter?.matches('[data-sm62-exploded]'))
        || [...story.querySelectorAll('.sm62-exploded')].some(node => {
          const r = node.getBoundingClientRect();
          return r.top < innerHeight * .35 && r.bottom > innerHeight * .65;
        }));
    const restoredConnection = performance.getEntriesByType('navigation')[0]?.type === 'reload'
      && (location.hash === '#connection' || (!location.hash && savedChapter?.id === 'connection'));
    if (restoredConnection) for (const photo of story.querySelectorAll('#connection .sm62-connection__media img')) photo.loading = 'eager';
    const selector = 'h1,h2,.sm62-hero__intro,.sm62-series__intro>p,.sm62-photo__copy>p:not(.sm62-index),.sm62-editorial p:not(.sm62-index),.sm62-entropy__copy>.sm62-lead,.sm62-closing>p:not(.sm62-index),.sm62-feature__visual,.sm62-entropy__screen,.sm62-photo__media,.sm62-feature__copy>h3,.sm62-feature__copy li,.sm62-layout__layer-copy>*,.sm62-exploded__copy>p:not(.sm62-index),.sm62-exploded__media,.sm62-screens .copy>p,.sm62-screen-benefits>div,.specs-chapter__header>p,.specs-chapter__heading,.specs-chapter__row,.sm62-connection__copy>h3,.sm62-connection__media,.sm62-scenarios__monitor,.sm62-scenarios__model,.sm62-scenario-layout,.sm62-store,.sm62-entropy__copy>a';
    for (const node of story.querySelectorAll(selector)) {
      // Do not animate hidden tab panels or replace sequence/player choreography.
      if (node.closest('[hidden]') || !node.getClientRects().length) continue;
      // Reloading an already visible disassembly must not hide its poster
      // and copy again while the scroll player restores its position.
      if (restoredExploded && node.closest('.sm62-exploded')) continue;
      if (restoredConnection && node.closest('#connection')) continue;
      // Scenarios owns one decoded scene entrance, not separate layer apertures.
      if (node.closest('.sm62-scenarios__stage,[data-sm62-folding]')) continue;
      // A late motion bundle must not hide a hero already exposed fail-open.
      const heroPhase = document.documentElement.dataset.sm62HeroReady;
      if (node.closest('.sm62-hero__identity') && heroPhase && heroPhase !== 'pending') continue;
      // The assembled player uses exactly the accepted whole-layout fade.
      // Its canvas drawing transform, frame cache and annotations stay separate.
      if (node.matches('.sm62-exploded__media')) {
        register(node,[{opacity:0},{opacity:1}],{duration:280,delay:0,easing:'ease-out'},'exploded-fade');
        continue;
      }
      const image = node.matches('.sm62-feature__visual,.sm62-entropy__screen,.sm62-photo__media,.sm62-connection__media,.sm62-scenarios__monitor,.sm62-scenarios__model,.sm62-scenario-layout');
      // Full-frame hero/player artwork retains its approved geometry and timing.
      const heading = node.matches('h1,h2');
      const delay = image ? (node === switchMedia ? 0 : 160) : heading ? 0 : 190;
      const frames = node.matches('.sm62-scenarios__monitor,.sm62-scenarios__model,.sm62-scenario-layout') ? [
        {clipPath:'inset(100% -100vw -100vh -100vw)',opacity:1},
        {clipPath:'inset(-100vh -100vw -100vh -100vw)',opacity:1}
      ] : image ? [
        {clipPath:'inset(100% 0 0 0)',opacity:1},
        {clipPath:'inset(0% 0 0 0)',opacity:1}
      ] : [
        {clipPath:'polygon(0 0,100% 0,100% -18%,0 0%)',transform:'translateY(22px) skewY(3deg)',transformOrigin:'0 0'},
        {clipPath:'polygon(0 0,100% 0,100% 100%,0 118%)',transform:'translateY(0) skewY(0deg)',transformOrigin:'0 0'}
      ];
      const siblings = node.matches('li,.specs-chapter__row,.sm62-screen-benefits>div') ? [...node.parentElement.children].indexOf(node) : 0;
      const card = node.closest('.specs-chapter__group');
      const cardDelay = card ? [...card.parentElement.children].indexOf(card) % 2 * 90 : 0;
      register(node, frames, {duration:image ? 1000 : heading ? 880 : 760,delay:delay + siblings * 90 + cardDelay}, image ? 'image' : heading ? 'heading' : 'body');
    }
    window.sm62HeroBootstrap?.registered();
    retryPending();
    // Initial appearance belongs to each complete SVG, not individual keys.
    // Both halves share a trigger; layer-switch face/glyph scans stay independent.
    for (const half of story.querySelectorAll('.sm62-layout__panel:not([hidden]) .sm62-layout__half')) {
      register(half,[{opacity:0},{opacity:1}],{duration:280,delay:0,easing:'ease-out'},'layout-fade');
    }
    // Copy remains under the native power/reveal gate. Only its children get
    // aperture effects, starting when the parent's real reveal first opens.
    const screensRoot = story.querySelector('[data-sm62-screens]');
    if (screensRoot) {
      const copy = screensRoot.querySelector('.copy');
      const wakeCopy = () => { for (const node of effects.keys()) if (copy.contains(node)) start(node); };
      new MutationObserver(wakeCopy).observe(copy,{attributes:true,attributeFilter:['style']});
    }
    // The base is a single transparent image. Temporary clipped siblings expose
    // genuine left/right regional pixels; originals return and copies are removed
    // at settlement. Native screen/key overlays and cable insertion stay in place.
    const screenStage = story.querySelector('[data-sm62-screen-stage]');
    const screenPin = screenStage?.closest('[data-sm62-screen-pin]');
    let screenEntered = false;
    let screenPreparing = false, screenEntranceNodes = [], screenEntranceObserver;
    // Both the async entrance and the safety handlers settle the same layers.
    const restoreScreens = () => {
      delete screenPin.dataset.screenEntrance;
      screenEntranceObserver?.disconnect(); screenEntranceNodes = [];
      for (const node of [...effects.keys()]) if (screenStage.contains(node)) settle(node);
      for (const segment of screenStage.querySelectorAll('[data-sm62-segment]')) { for (const node of segment.children) settle(node); segment.remove(); }
      for (const image of screenStage.querySelectorAll('.plate,.foreground,.screen-shadow')) image.style.visibility = '';
    };
    const enterScreens = async () => {
      if (screenEntered || screenPreparing || !screensRoot?.dataset.screenReady || screenPin.dataset.screenEntrance !== 'pending') return;
      if (screenStage.getBoundingClientRect().top >= innerHeight * 2) return;
      screenPreparing = true;
      const images = [...screenStage.querySelectorAll('.plate,.foreground,.screen-shadow,.cable')];
      images.forEach(image => { image.loading = 'eager'; });
      const decoded = await Promise.race([Promise.all(images.map(image => image.decode())).then(() => true, () => false),new Promise(resolve => setTimeout(() => resolve(false),1400))]);
      if (screenEntered) return;
      screenEntered = true;
      if (decoded) delete screenPin.dataset.screenArtwork;
      // The stage was gated before its first paint, even if decode finished
      // after entry. Once the fail-open has exposed it, never rewind the art.
      if (screenPin.dataset.screenEntrance !== 'pending') return;
      if (!decoded || reduced.matches) { delete screenPin.dataset.screenEntrance; return; }
      const clones = [];
      for (const image of images) {
        if (image.matches('.cable')) {
          register(image,[{transform:'translateY(-38vh)',opacity:0},{transform:'translateY(0)',opacity:1}],{duration:920,delay:70},'cable-top');
          observer.unobserve(image); screenEntranceNodes.push(image);
          continue;
        }
        const cleanup = [];
        for (const side of ['left','right']) {
          const clip = document.createElement('div');
          clip.dataset.sm62Segment = side;
          const z = getComputedStyle(image).zIndex;
          clip.style.cssText = `position:absolute;inset:0;pointer-events:none;z-index:${z};clip-path:inset(0 ${side === 'left' ? '50% 0 0' : '0 0 50%'});`;
          const pixels = image.cloneNode();
          pixels.removeAttribute('srcset'); pixels.removeAttribute('sizes'); pixels.src = image.currentSrc;
          pixels.removeAttribute('alt'); pixels.setAttribute('aria-hidden','true');
          pixels.loading = 'eager'; clones.push(pixels);
          clip.append(pixels); screenStage.append(clip); cleanup.push(clip);
          // Transform is on an inner full-size layer; the fixed regional clip
          // prevents either half from leaking through the opposite side.
          register(pixels,[{transform:`translateX(${side === 'left' ? '-' : ''}24vw)`,opacity:0},{transform:'translateX(0)',opacity:1}],{duration:1000,delay:0},`half-${side}`);
          const effect = effects.get(pixels);
          effect.onfinish = () => { settle(pixels); clip.remove(); if (cleanup.every(node => !node.isConnected)) image.style.visibility = ''; };
          observer.unobserve(pixels); screenEntranceNodes.push(pixels);
        }
      }
      try { await Promise.all(clones.map(image => image.decode())); }
      catch (_) { restoreScreens(); return; }
      if (screenPin.dataset.screenEntrance !== 'pending') { restoreScreens(); return; }
      screenEntranceObserver = new IntersectionObserver(([entry]) => {
        if (!entry.isIntersecting) return;
        screenEntranceObserver.disconnect();
        if (screenStage.dataset.powered === 'true') { restoreScreens(); return; }
        for (const image of images) if (!image.matches('.cable')) image.style.visibility = 'hidden';
        const nodes = screenEntranceNodes; screenEntranceNodes = [];
        for (const node of nodes) play(node);
        delete screenPin.dataset.screenEntrance;
        setTimeout(restoreScreens, 1260);
      }, {threshold:.1});
      screenEntranceObserver.observe(screenStage);
    };
    if (screenStage) {
      const screenObserver = new IntersectionObserver(() => enterScreens(),{rootMargin:'0px 0px 95% 0px'});
      screenObserver.observe(screenStage);
      new MutationObserver(() => enterScreens()).observe(screensRoot,{attributes:true,attributeFilter:['data-screen-ready']});
      document.addEventListener('focusin', event => { if (screenPin.contains(event.target)) restoreScreens(); });
      document.addEventListener('keydown',event => { if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'f') restoreScreens(); });
      reduced.addEventListener('change',restoreScreens);
      window.addEventListener('beforeprint',restoreScreens);
      window.addEventListener('hashchange',restoreScreens);
      document.addEventListener('visibilitychange',() => { if (document.hidden && screenPin.dataset.screenEntrance !== 'pending') restoreScreens(); });
    }
    // Focus, browser find and fragment navigation always win over decoration.
    document.addEventListener('focusin', event => {
      for (const node of effects.keys()) if (node.contains(event.target) || event.target.contains(node)) settle(node);
    });
    document.addEventListener('keydown', event => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'f') settleAll();
    });
    window.addEventListener('beforeprint', settleAll);
    window.addEventListener('hashchange', settleAll);
    document.addEventListener('visibilitychange', () => { if (document.hidden) settleAll(); });
    reduced.addEventListener('change', () => { if (reduced.matches) settleAll(); });
  } catch (_) { settleAll(); observer?.disconnect(); }
})();

/* Native navigation owns a semantic destination, not coordinates from the
   temporary animation runway. No pose is persisted across documents. */
(() => {
  'use strict';
  const story = document.querySelector('.sm62-story');
  if (!story) return;
  const chapters = () => [...story.children].filter(node => node.matches('section,[data-sm62-exploded],[data-sm62-screens],[data-sm62-folding]'));
  let generation = 0;
  let navigationTarget = null;
  // Earlier chapters may collapse before the destination is committed. Only
  // its own/later players must ignore transient native-restoration coordinates.
  window.sm62CanLatchChapter = node => !window.sm62NavigationSettling || Boolean(
    navigationTarget && navigationTarget !== node &&
    (node.compareDocumentPosition(navigationTarget) & Node.DOCUMENT_POSITION_FOLLOWING));
  const cancel = () => { generation++; window.sm62NavigationSettling = false; navigationTarget = null; };
  for (const name of ['wheel','touchstart','pointerdown','keydown','pagehide']) addEventListener(name,cancel,{passive:true});
  // Store reading identity on this history entry only, never completed poses.
  const remember = () => {
    const nodes = chapters();
    const node = nodes.find(node => node.getBoundingClientRect().bottom > 0);
    if (!node) return;
    history.replaceState({...history.state,sm62Reading:{index:nodes.indexOf(node),offset:-node.getBoundingClientRect().top}},'');
  };
  // Reload snapshots history before pagehide; record settled native positions
  // while the entry is still active, not only during its teardown.
  addEventListener('scrollend',remember,{passive:true});
  addEventListener('pagehide',remember);
  const navigate = () => {
    const token = ++generation;
    window.sm62NavigationSettling = false;
    navigationTarget = null;
    let node, offset = 0;
    if (location.hash) {
      try { node = document.getElementById(decodeURIComponent(location.hash.slice(1))); } catch (_) { return; }
    } else if (['reload','back_forward'].includes(performance.getEntriesByType('navigation')[0]?.type)) {
      const saved = history.state?.sm62Reading;
      if (saved) { node = chapters()[saved.index]; offset = saved.offset; }
    }
    if (!node) return;
    // This immutable node/offset is the source throughout both collapse passes.
    // A sticky child reports its current pin, not the chapter's document start.
    node = node.closest('[data-sm62-exploded],[data-sm62-screens],[data-sm62-folding]') || node;
    // Native reload restoration may briefly expose a downstream coordinate.
    // Players must not latch that transient position before this semantic move.
    navigationTarget = node;
    window.sm62NavigationSettling = true;
    const destination = () => scrollY + node.getBoundingClientRect().top + offset;
    dispatchEvent(new Event('sm62-before-collapse'));
    scrollTo({top:destination(),behavior:'instant'});
    // Let native restoration, fonts and lazy players publish their real layout.
    // Only two writes: enter the requested chapter, then settle its final layout.
    Promise.all([document.fonts?.ready, document.readyState === 'complete' ? Promise.resolve() : new Promise(resolve => addEventListener('load',resolve,{once:true}))]).then(() => {
      let frames = 0, stable = 0, previous = '';
      const settle = () => {
        if (token !== generation) return;
        const screen = document.querySelector('[data-sm62-screens]');
        const nearScreen = screen && Math.abs(screen.getBoundingClientRect().top) < innerHeight * 2;
        const signature = [destination(),document.documentElement.scrollHeight,screen?.offsetHeight].join(':');
        stable = signature === previous ? stable + 1 : 0; previous = signature;
        if ((stable >= 4 && (!nearScreen || screen.dataset.screenReady === 'true')) || ++frames >= 90) {
          dispatchEvent(new Event('sm62-before-collapse'));
          scrollTo({top:destination(),behavior:'instant'});
          window.sm62NavigationSettling = false;
          navigationTarget = null;
          dispatchEvent(new Event('scroll'));
        } else requestAnimationFrame(settle);
      };
      requestAnimationFrame(settle);
    });
  };
  // Deferred initialization precedes load/pageshow: reserve semantic position
  // before slow images let native restoration paint an unrelated chapter.
  navigate();
  addEventListener('pageshow',navigate);
  addEventListener('hashchange',navigate);
  addEventListener('popstate',navigate);
})();

/* One coarse-wheel owner: 140ms glide, then bounded directional chapter settle.
   Touch/precision trackpads, zoom, nested controls and keyboard stay native. */
(() => {
  'use strict';
  if (!document.querySelector('.sm62-story')) return;
  const reduced = (window.sm62ReducedMotion ?? matchMedia('(prefers-reduced-motion: reduce)'));
  const desktop = matchMedia('(min-width:981px)');
  const story = document.querySelector('.sm62-story');
  let frame = 0, target = null, written = null, previous = 0, position = scrollY;
  let idle = 0, direction = 0, settling = null;
  const cancel = () => {
    clearTimeout(idle); idle = 0;
    cancelAnimationFrame(frame); frame = 0; target = written = settling = null;
  };
  const activePin = () => [...story.querySelectorAll('.sm62-exploded-track,.sm62-screens-track,.sm62-folding-track.is-scroll')].some(section => {
    const r = section.getBoundingClientRect();
    return !section.classList.contains('is-completed') && r.bottom > 0 && r.top < innerHeight;
  });
  const destination = (section, anchor = 'center') => {
    const r = section.getBoundingClientRect();
    if (!r.width || (section.matches('.sm62-exploded-track,.sm62-screens-track,.sm62-folding-track.is-scroll') && !section.classList.contains('is-completed'))) return null;
    // Facts and the portrait overview can be taller than a short desktop.
    // Never center-crop them: settle only their entry/exit boundaries.
    // Other content-led chapters still have no alignment points.
    if (section.id === 'specifications' || section.id === 'overview') {
      const fits = r.height <= innerHeight + 2;
      if (fits !== (anchor === 'center')) return null;
      return scrollY + r.top + (fits ? (r.height - innerHeight) / 2 : anchor === 'end' ? r.height - innerHeight : 0);
    }
    if (anchor !== 'center' || Math.abs(r.height - innerHeight) > 2) return null;
    return scrollY + r.top + (r.height - innerHeight) / 2;
  };
  const scheduleSettle = () => {
    const quietY = scrollY;
    idle = setTimeout(() => {
      idle = 0;
      if (reduced.matches || !desktop.matches || document.hidden || Math.abs(scrollY - quietY) > 1 || activePin()) return;
      const radius = innerHeight * .18;
      const points = [...story.children].filter(s => s.tagName === 'SECTION').flatMap(section => {
        const anchors = (section.id === 'specifications' || section.id === 'overview') && section.getBoundingClientRect().height > innerHeight + 2
          ? [direction > 0 ? 'start' : 'end'] : ['center'];
        return anchors.map(anchor => ({section,anchor,y:destination(section,anchor)}));
      })
        .filter(p => p.y !== null && direction * (p.y - scrollY) > 1 && Math.abs(p.y - scrollY) <= radius && p.y >= 0 && p.y <= document.documentElement.scrollHeight - innerHeight)
        .sort((a,b) => Math.abs(a.y - scrollY) - Math.abs(b.y - scrollY));
      if (!points.length) return;
      settling = {...points[0],from:scrollY,start:performance.now(),height:document.documentElement.scrollHeight};
      target = settling.y; position = written = scrollY; previous = performance.now();
      frame = requestAnimationFrame(tick);
    },180);
  };
  const nested = node => {
    for (let el = node instanceof Element ? node : null; el && el !== document.body; el = el.parentElement) {
      if (el.matches('input,textarea,select,[contenteditable="true"]')) return true;
      if (el.scrollHeight > el.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(el).overflowY)) return true;
    }
    return false;
  };
  const tick = now => {
    if (target === null || reduced.matches || !desktop.matches || document.hidden) return cancel();
    // Clamp the glide too: a lazy/collapse reflow must not leave an unreachable target.
    target = Math.min(target,Math.max(0,document.documentElement.scrollHeight - innerHeight));
    if (settling && (activePin() || destination(settling.section,settling.anchor) === null ||
      Math.abs(destination(settling.section,settling.anchor) - settling.y) > 1 || document.documentElement.scrollHeight !== settling.height)) return cancel();
    const dt = Math.min(64, Math.max(0, now - previous)); previous = now;
    const progress = settling ? Math.min(1,(now - settling.start) / 240) : 0;
    const next = settling ? settling.from + (target - settling.from) * (progress * progress * (3 - 2 * progress)) : position + (target - position) * (1 - Math.exp(-dt / 140));
    position = next;
    const done = settling ? progress === 1 : Math.abs(target - next) < 1;
    scrollTo({top:done ? target : next,behavior:'instant'});
    written = scrollY;
    if (done) {
      const wasSettling = !!settling;
      cancel();
      if (!wasSettling) scheduleSettle();
    } else frame = requestAnimationFrame(tick);
  };
  window.addEventListener('wheel', event => {
    const delta = event.deltaY;
    const coarse = event.deltaMode !== 0 || (Math.abs(delta) >= 40 && Number.isInteger(delta));
    if (!desktop.matches || reduced.matches || document.hidden || !event.cancelable || event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || !coarse || Math.abs(event.deltaX) > Math.abs(delta) || nested(event.target)) return cancel();
    if (!delta) return;
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? innerHeight : 1;
    const carry = !settling && target !== null && Math.sign(target - scrollY) === Math.sign(delta) ? target : scrollY;
    // A fresh gesture owns this same RAF, including reversal during settlement.
    if (settling) cancel();
    clearTimeout(idle); idle = 0;
    direction = Math.sign(delta);
    target = Math.max(0,Math.min(document.documentElement.scrollHeight - innerHeight,carry + delta * unit));
    event.preventDefault();
    if (!frame) { position = scrollY; previous = performance.now(); frame = requestAnimationFrame(tick); }
  }, {passive:false});
  window.addEventListener('scroll', () => { if (frame && written !== null && Math.abs(scrollY - written) > 2) cancel(); }, {passive:true});
  for (const event of ['pointerdown','touchstart','keydown','click','hashchange','popstate','resize','pagehide','sm62-before-collapse']) window.addEventListener(event,cancel,{passive:true});
  document.addEventListener('focusin',cancel);
  document.addEventListener('visibilitychange',cancel);
  reduced.addEventListener('change',cancel);
  desktop.addEventListener('change',cancel);
})();
