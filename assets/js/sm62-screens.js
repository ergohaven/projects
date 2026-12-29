/* Native SM62 screen chapter. Geometry and media are the approved v04 assets. */
(() => {
  'use strict';

  const root = document.querySelector('[data-sm62-screens]');
  const stage = root?.querySelector('[data-sm62-screen-stage]');
  if (!root || !stage || root.dataset.screensInitialized) return;

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const SIDES = ['left', 'right'];
  const YELLOW = '#E0B85A';
  const locale = document.documentElement.lang.toLowerCase().startsWith('en') ? 'en' : 'ru';
  const modes = locale === 'en' ? ['Clock', 'Media', 'Ship', 'Layout'] : ['Часы', 'Медиа', 'Корабль', 'Раскладка'];
  const clamp = value => Math.max(0, Math.min(1, value));
  const smooth = value => { const t = clamp(value); return t * t * (3 - 2 * t); };
  let discovered = false;
  let pauseAuto = () => {};
  const mobileViewport = matchMedia('(max-width:980px) and (pointer:coarse)');
  let mobileVisible = false;
  const staticPhone = () => root.dataset.mobilePresentation === 'static' && mobileViewport.matches;
  // On phones, IO owns runtime eligibility; timer ticks never query layout.
  const runtimeVisible = () => mobileViewport.matches && 'IntersectionObserver' in window ? mobileVisible : inViewport();
  const assetURLs = JSON.parse(root.querySelector('[data-sm62-screen-assets]')?.textContent || '{}');

  // All manifest paths are relative to the published, same-origin resource tree.
  function asset(name) {
    const base = new URL(root.dataset.assetsBase, location.origin);
    const url = new URL(assetURLs[name] || name, base);
    if (base.origin !== location.origin || url.origin !== location.origin) {
      throw new Error('SM62 screen resources must be same-origin');
    }
    return url.href;
  }

  async function manifest(name) {
    const response = await fetch(asset(name));
    if (!response.ok) throw new Error(`SM62 ${name}: HTTP ${response.status}`);
    return response.json();
  }

  function discover(kind, side) {
    pauseAuto();
    // Discovering display modes does not teach the separate physical-key demo.
    root.dataset[kind === 'keys' ? 'keysDiscovered' : 'modesDiscovered'] = 'true';
    if (kind === 'keys' && SIDES.includes(side)) root.dataset[`${side}KeysDiscovered`] = 'true';
    if (discovered) return;
    discovered = true;
    root.dataset.discovered = 'true';
  }

  function report(part, error) {
    root.dataset[part] = 'error';
    console.error(`SM62 screens (${part})`, error);
  }

  function place(element, bounds, width = 1280, height = 639) {
    const [x0, y0, x1, y1] = bounds;
    Object.assign(element.style, {
      left: `${x0 / width * 100}%`, top: `${y0 / height * 100}%`,
      width: `${(x1 - x0) / width * 100}%`, height: `${(y1 - y0) / height * 100}%`
    });
  }

  function align(element, art) {
    for (const property of ['left', 'top', 'width', 'height']) element.style[property] = art.style[property];
  }

  function inViewport() {
    if (staticPhone()) return false;
    const rect = stage.getBoundingClientRect();
    return rect.bottom > 0 && rect.top < innerHeight && rect.right > 0 && rect.left < innerWidth;
  }

  async function initialize() {
    if (root.dataset.screensInitialized || staticPhone()) return;
    root.dataset.screensInitialized = 'true';
    root.dataset.discovered = 'false';
    root.dataset.keysDiscovered = 'false';
    root.dataset.leftKeysDiscovered = 'false';
    root.dataset.rightKeysDiscovered = 'false';
    root.dataset.modesDiscovered = 'false';
    stage.dataset.screenLocale = locale;

    const geo = await manifest('geometry.json');
    observeDownstream();
    const state = { progress: 0, left: 0, right: 1, powered: false, completed: passedBeforeInit };

    const cables = [];
    const screens = new Map();
    const updates = new Set();
    let scrollFrame = 0;

    function notify() { for (const update of updates) update(); }

    if ('IntersectionObserver' in window) new IntersectionObserver(records => {
      mobileVisible = records.some(record => record.isIntersecting);
      if (mobileViewport.matches) notify();
    }, { threshold: 0 }).observe(stage);
    mobileViewport.addEventListener('change', notify);

    for (const [name, record] of Object.entries(geo.cables)) {
      const image = new Image();
      image.src = asset(`${name}.png`);
      image.alt = '';
      image.className = 'cable';
      image.dataset.cable = name;
      place(image, record.crop_px);
      stage.append(image);
      cables.push({ image, record });
    }

    function select(side, mode, interactive = false) {
      if (interactive && !state.powered) return;
      const entry = screens.get(side);
      if (!entry || !Number.isInteger(mode) || mode < 0 || mode > 3) return;
      if (interactive) discover('modes');
      if (entry.mode !== mode) entry.art.src = asset(geo.ui[side][mode].file);
      entry.mode = mode;
      state[side] = mode;
      // One persistent ring per group: CSS interpolates from the current position.
      entry.dots.style.setProperty('--mode', String(mode));
      entry.buttons.forEach((button, index) => {
        button.setAttribute('aria-pressed', String(index === mode));
        button.tabIndex = state.powered && index === mode ? 0 : -1;
      });
      stage.dataset[side] = String(mode);
      notify();
    }

    for (const side of SIDES) {
      const screen = document.createElement('div');
      screen.className = `screen ${side}`;
      screen.style.maskImage = `url("${asset(`${side}-aperture-mask.png`)}")`;
      screen.style.webkitMaskImage = screen.style.maskImage;
      const art = new Image();
      art.alt = locale === 'en' ? `${side === 'left' ? 'Left' : 'Right'} SM62 display` : `${side === 'left' ? 'Левый' : 'Правый'} дисплей SM62`;
      art.dataset.side = side;
      place(art, geo.screens[side].visible_aperture_px);
      screen.append(art);
      stage.append(screen);

      const dots = document.createElement('div');
      dots.className = `dots ${side} screen-discovery-dots`;
      dots.setAttribute('role', 'group');
      dots.setAttribute('aria-label', locale === 'en' ? `${side === 'left' ? 'Left' : 'Right'} display mode` : `${side === 'left' ? 'Левый' : 'Правый'} экран — режим`);
      const indicator = document.createElement('span');
      indicator.className = 'screen-mode-indicator';
      indicator.setAttribute('aria-hidden', 'true');
      indicator.style.pointerEvents = 'none';
      indicator.style.transform = 'translateY(calc(var(--mode) * var(--screen-mode-pitch, 56px)))';
      dots.append(indicator);
      const buttons = modes.map((name, index) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.title = name;
        button.setAttribute('aria-label', name);
        button.dataset.mode = String(index);
        button.disabled = true;
        button.tabIndex = -1;
        button.addEventListener('click', () => select(side, index, true));
        button.addEventListener('keydown', event => {
          if (!state.powered || !inViewport()) return;
          let next;
          if (event.key === 'ArrowDown') next = (state[side] + 1) % 4;
          else if (event.key === 'ArrowUp') next = (state[side] + 3) % 4;
          else if (event.key === 'Home') next = 0;
          else if (event.key === 'End') next = 3;
          else return; // Native Enter/Space continue to dispatch a click.
          event.preventDefault();
          select(side, next, true);
          buttons[next].focus({ preventScroll: true });
        });
        dots.append(button);
        return button;
      });
      stage.append(dots);
      screens.set(side, { screen, art, dots, buttons, mode: -1 });
      select(side, state[side]);
    }

    // Resting pointers and retained focus are normal viewing, not a pause.
    // A real input restarts one six-second interval; held inputs pause until release.
    const reducedMotion = (window.sm62ReducedMotion ?? matchMedia('(prefers-reduced-motion: reduce)'));
    let eligibleSince = 0;
    let mobileAutoTimer = 0;
    const autoPointers = new Set();
    pauseAuto = () => { eligibleSince = performance.now(); if (mobileViewport.matches) cycleModes(); };
    root.addEventListener('focusin', pauseAuto);
    root.addEventListener('pointerdown', event => { autoPointers.add(event.pointerId); pauseAuto(); });
    const releaseAutoPointer = event => {
      if (autoPointers.delete(event.pointerId)) pauseAuto();
    };
    window.addEventListener('pointerup', releaseAutoPointer);
    window.addEventListener('pointercancel', releaseAutoPointer);
    window.addEventListener('blur', () => { autoPointers.clear(); eligibleSince = 0; if (mobileViewport.matches) cycleModes(); });
    function cycleModes() {
      const now = performance.now();
      const eligible = state.powered && runtimeVisible() && !document.hidden &&
        !reducedMotion.matches && !autoPointers.size && !stage.dataset.pressedKeys;
      if (mobileAutoTimer && (!mobileViewport.matches || !eligible)) {
        clearInterval(mobileAutoTimer); mobileAutoTimer = 0;
      }
      if (mobileViewport.matches && eligible && !mobileAutoTimer) mobileAutoTimer = setInterval(cycleModes, 250);
      root.dataset.autoModes = eligible ? 'running' : 'paused';
      if (!eligible) { eligibleSince = 0; return; }
      if (!eligibleSince) eligibleSince = now;
      if (now - eligibleSince < 6000) return;
      eligibleSince = now;
      for (const side of SIDES) select(side, (state[side] + 1) % 4);
    }
    updates.add(cycleModes);
    document.addEventListener('visibilitychange', () => { eligibleSince = 0; cycleModes(); });
    reducedMotion.addEventListener('change', () => { eligibleSince = 0; cycleModes(); });
    // Keep the desktop cadence, but do not leave a phone polling offscreen.
    let desktopAutoTimer = mobileViewport.matches ? 0 : setInterval(cycleModes, 250);
    mobileViewport.addEventListener('change', () => {
      clearInterval(desktopAutoTimer); desktopAutoTimer = 0;
      if (!mobileViewport.matches) desktopAutoTimer = setInterval(cycleModes, 250);
      eligibleSince = 0; cycleModes();
    });

    let lastProgressPaint;
    function setProgress(progress) {
      state.progress = state.completed ? 1 : clamp(progress);
      // Scroll continues across the whole page. Repaint only when this scene's
      // progress, rendered dimensions or viewport eligibility actually changes.
      // Viewport invalidation retains offscreen video pause and held-key release.
      const width = stage.clientWidth, height = stage.clientHeight;
      const visible = inViewport();
      const contentLed = root.classList.contains('is-content-led');
      const signature = [state.progress, width, height, visible, contentLed];
      if (lastProgressPaint && signature.every((value, index) => value === lastProgressPaint[index])) return;
      const visibilityChanged = !lastProgressPaint || visible !== lastProgressPaint[3];
      lastProgressPaint = signature;
      const insertion = smooth((state.progress - 0.13) / 0.48);
      const powered = state.progress >= 0.61;
      const powerChanged = stage.dataset.powered !== String(powered);
      state.powered = powered;
      const reveal = smooth((state.progress - 0.69) / 0.13);
      for (const { image, record } of cables) {
        const [dx, dy] = record.off_translation_px;
        const x = -dx * insertion / 1280 * width, y = -dy * insertion / 639 * height;
        if (image._sm62X !== x || image._sm62Y !== y) {
          image.style.translate = `${x}px ${y}px`;
          image._sm62X = x; image._sm62Y = y;
        }
      }
      for (const entry of screens.values()) {
        if (powerChanged) {
          entry.screen.style.opacity = powered ? '1' : '0';
          entry.buttons.forEach((button, index) => {
            button.disabled = !powered;
            button.tabIndex = powered && index === entry.mode ? 0 : -1;
          });
        }
      }
      // Editorial copy is a sibling of the artwork on the native sticky pin.
      const opacity = String(reveal);
      const copy = root.querySelector('.copy');
      const copyOpacity = contentLed ? '1' : opacity;
      if (copy.style.opacity !== copyOpacity) copy.style.opacity = copyOpacity;
      for (const {dots} of screens.values()) if (dots.style.opacity !== opacity) dots.style.opacity = opacity;
      if (powerChanged) stage.dataset.powered = String(powered);
      stage.dataset.progress = state.progress.toFixed(4);
      // Input, video, clock and layout subscribers only depend on semantic
      // state changes, not intermediate cable positions or copy opacity.
      if (powerChanged || visibilityChanged) notify();
    }

    function scroll() {
      scrollFrame = 0;
      // Stacked copy can be taller than a short phone/tablet viewport. In that
      // case keep a natural reading chapter and its controls powered; an oversized
      // sticky pin otherwise hides the heading before the native power threshold.
      const pin = root.querySelector('[data-sm62-screen-pin]');
      const contentLed = pin.offsetHeight > innerHeight + 1;
      root.classList.toggle('is-content-led', contentLed);
      // Sticky release uses the rendered pin; natural content-led chapters
      // complete when their downstream edge enters the viewport. No storage:
      // a real reload starts a new lifetime, then observes its restored position.
      state.releaseBoundary = root.getBoundingClientRect().bottom + scrollY - Math.min(pin.getBoundingClientRect().height, innerHeight);
      if (window.sm62CanLatchChapter?.(root) !== false && (passedBeforeInit || scrollY > state.releaseBoundary)) state.completed = true;
      if (state.completed) window.sm62CollapseRunway(root);
      root.dataset.completed = String(state.completed);
      const travel = root.offsetHeight - innerHeight;
      // In document flow the copy stays readable while native scrolling still
      // inserts/removes the cables as the artwork enters/leaves the viewport.
      setProgress(contentLed ? (innerHeight - stage.getBoundingClientRect().top) / (innerHeight * .6) : travel <= 0 ? 1 : -root.getBoundingClientRect().top / travel);
    }
    function scheduleScroll() {
      if (!scrollFrame) scrollFrame = requestAnimationFrame(scroll);
    }
    window.addEventListener('scroll', scheduleScroll, { passive: true });
    window.addEventListener('resize', scheduleScroll, { passive: true });
    if ('ResizeObserver' in window) new ResizeObserver(scheduleScroll).observe(stage);
    window.screensDraft = { state, setProgress, geometry: geo, select };
    scroll();
    root.dataset.screenReady = 'true';
    root.dataset.ready = 'true';

    // Independent modules share this instance, never wait on page-global flags.
    const keysReady = initializeKeys({ state, screens, updates, select });
    const referenceReady = initializeReferenceUI({ state, screens, updates });
    const videosReady = initializeVideos({ state, screens, updates });
    const layoutReady = keysReady.then(keyboard => initializeLayout({ state, screens, updates, keyboard }));
    await Promise.all([
      keysReady.catch(error => report('keysReady', error)),
      referenceReady.catch(error => report('referenceUiReady', error)),
      videosReady.catch(error => report('videoReady', error)),
      layoutReady.catch(error => report('layoutsReady', error))
    ]);
  }

  async function initializeKeys({ state, screens, updates, select }) {
    const data = await manifest('keys.json');
    const entries = new Map();
    const pointers = new Map();
    const held = new Map();
    const keyboardInputs = new Map();
    const decodes = [];

    function draw() {
      if (!state.powered) { held.clear(); pointers.clear(); keyboardInputs.clear(); }
      for (const [id, entry] of entries) {
        const active = state.powered && Boolean(held.get(id)?.size);
        entry.patch.style.opacity = active ? '1' : '0';
        entry.hit.setAttribute('aria-pressed', String(active));
        entry.hit.disabled = !state.powered;
        entry.hit.tabIndex = state.powered ? 0 : -1;
      }
      stage.dataset.pressedKeys = [...held].filter(([, sources]) => sources.size).map(([id]) => id).join(',');
    }
    function setHeld(id, source, on) {
      let sources = held.get(id);
      const newlyPressed = on && !sources?.size;
      if (on) {
        if (!sources) { sources = new Set(); held.set(id, sources); }
        sources.add(source);
      } else if (sources) {
        sources.delete(source);
        if (!sources.size) held.delete(id);
      }
      draw();
      if (newlyPressed) {
        discover('keys', entries.get(id).key.side);
        // Match the physical display: this half opens Layout before the same
        // held-key update paints its pressed cell. Keep mode discovery separate.
        select(entries.get(id).key.side, 3);
      }
      // Layout subscribers use the same held map and synchronous release state.
      for (const update of keyboardUpdates) update();
      if (mobileViewport.matches) pauseAuto();
    }
    const keyboardUpdates = new Set();
    function releasePointer(event) {
      const id = pointers.get(event.pointerId);
      if (!id) return;
      pointers.delete(event.pointerId);
      setHeld(id, `pointer:${event.pointerId}`, false);
    }
    function releaseAll() {
      held.clear(); pointers.clear(); keyboardInputs.clear();
      draw();
      for (const update of keyboardUpdates) update();
      if (mobileViewport.matches) pauseAuto();
    }

    for (const key of data.keys) {
      const code = key.event_code || key.id;
      const patch = new Image();
      patch.src = asset(key.overlay);
      patch.className = 'key-down';
      patch.dataset.key = code;
      patch.alt = '';
      patch.style.cssText = 'position:absolute;z-index:5;pointer-events:none;opacity:0';
      place(patch, key.patch_native_px, 3840, 1917);
      stage.append(patch);
      decodes.push(patch.decode());

      const hit = document.createElement('button');
      hit.type = 'button';
      hit.className = 'key-hit';
      hit.dataset.key = code;
      hit.dataset.id = key.id;
      hit.setAttribute('aria-label', `${key.label} — ${locale === 'en' ? 'hold to press' : 'удерживайте для нажатия'}`);
      // Accessible key names stay in aria-label; physical caps have no native hover tooltip.
      hit.disabled = !state.powered;
      hit.tabIndex = state.powered ? 0 : -1;
      hit.style.cssText = 'position:absolute;z-index:8;background:transparent;border:0;padding:0;cursor:pointer;touch-action:none';
      place(hit, key.hit_review_bounds);
      stage.append(hit);
      entries.set(key.id, { key, patch, hit, glow: null });
      hit.addEventListener('pointerdown', event => {
        if (event.button !== 0 || !state.powered || hit.disabled) return;
        event.preventDefault();
        pointers.set(event.pointerId, key.id);
        setHeld(key.id, `pointer:${event.pointerId}`, true);
        try { hit.setPointerCapture(event.pointerId); } catch { /* Pointer already released. */ }
      });
      hit.addEventListener('lostpointercapture', releasePointer);
      hit.addEventListener('blur', () => {
        // A focused key may lose focus before its Enter/Space keyup arrives.
        for (const [code, id] of keyboardInputs) {
          if (id === key.id) { keyboardInputs.delete(code); setHeld(id, `keyboard:${code}`, false); }
        }
      });
      if (code === 'KeyF' || code === 'KeyJ') {
        const cue = document.createElement('span');
        cue.className = 'screen-tap-hint';
        cue.dataset.side = key.side;
        cue.textContent = locale === 'en' ? 'PRESS' : 'НАЖМИТЕ';
        hit.style.containerType = 'inline-size';
        cue.setAttribute('aria-hidden', 'true');
        hit.append(cue);
      }
    }
    window.addEventListener('pointerup', releasePointer);
    window.addEventListener('pointercancel', releasePointer);
    window.addEventListener('blur', releaseAll);
    document.addEventListener('visibilitychange', () => { if (document.hidden) releaseAll(); });
    window.addEventListener('keydown', event => {
      if (!state.powered || !inViewport()) return;
      const target = event.target instanceof Element ? event.target : null;
      const focusedKey = target?.closest('.key-hit');
      let entry;
      if (focusedKey && root.contains(focusedKey) && ['Space', 'Enter'].includes(event.code)) {
        entry = entries.get(focusedKey.dataset.id);
      } else {
        const interactive = target?.closest('input,textarea,select,button,a,[contenteditable]:not([contenteditable="false"]),[role="textbox"]');
        if (interactive) return;
        if ((event.ctrlKey || event.altKey || event.metaKey) && !/^(Control|Alt|Meta)(Left|Right)$/.test(event.code)) return;
        entry = [...entries.values()].find(item => item.key.event_code === event.code);
      }
      if (!entry || entry.hit.disabled) return;
      if (!/^(Control|Alt|Meta)(Left|Right)$/.test(event.code)) event.preventDefault();
      if (keyboardInputs.has(event.code)) return;
      keyboardInputs.set(event.code, entry.key.id);
      setHeld(entry.key.id, `keyboard:${event.code}`, true);
    });
    window.addEventListener('keyup', event => {
      const id = keyboardInputs.get(event.code);
      if (!id) return;
      keyboardInputs.delete(event.code);
      setHeld(id, `keyboard:${event.code}`, false);
    });
    updates.add(draw);
    updates.add(() => { if (!inViewport() && held.size) releaseAll(); });
    const keyboard = { entries, held, pointers, manifest: data, updates: keyboardUpdates };
    window.keyboardDraft = keyboard;
    draw();
    await Promise.all(decodes);
    root.dataset.keysReady = 'true';
    return keyboard;
  }

  async function initializeReferenceUI({ state, screens, updates }) {
    const style = document.createElement('style');
    style.textContent = `
      @font-face{font-family:"Zen Kaku Gothic New";src:url("${asset('zen-regular.woff2')}") format("woff2");font-weight:400;font-display:block}
      @font-face{font-family:"Zen Kaku Gothic New";src:url("${asset('zen-medium.woff2')}") format("woff2");font-weight:500;font-display:block}
      @font-face{font-family:"Zen Kaku Gothic New";src:url("${asset('zen-bold.woff2')}") format("woff2");font-weight:700;font-display:block}
      @font-face{font-family:Unbounded;src:url("${asset('unbounded.ttf')}") format("truetype");font-weight:400;font-display:block}
      [data-sm62-screens] .reference-ui{font-family:"Zen Kaku Gothic New",sans-serif}
      [data-sm62-screens] .reference-ui .live-clock,[data-sm62-screens] .reference-ui .live-date{font-family:Unbounded,sans-serif}
    `;
    root.append(style);
    const entries = [];
    for (const [side, { screen, art }] of screens) {
      const svg = document.createElementNS(SVG_NS, 'svg');
      svg.setAttribute('viewBox', '0 0 240 280');
      svg.setAttribute('lang', locale);
      svg.setAttribute('aria-hidden', 'true');
      svg.classList.add('reference-ui');
      svg.style.cssText = 'position:absolute;pointer-events:none;z-index:2;display:none';
      align(svg, art);
      // Genuine v04 clock/player field masks, header, typography and locale label.
      // Ship mode is the untouched original MP4, with no overlaid cleaning layer.
      svg.innerHTML = `<g class="shared-header"><rect x="8" y="10" width="224" height="70" fill="#000500"/><text class="layer-heading" x="120" y="39" text-anchor="middle" font-size="18" font-weight="400" fill="#fff8e7">LAYER / 0</text><rect class="header-rule" x="76" y="43.5" width="88" height="2" fill="${YELLOW}"/><text class="layer-name" x="120" y="65" text-anchor="middle" font-size="20" font-weight="500" fill="#fff8e7">MAIN</text><rect x="185" y="233" width="50" height="42" fill="#000500"/><text class="locale-label" x="216" y="257" text-anchor="end" font-size="19" font-weight="400" fill="#fff8e7">${locale.toUpperCase()}</text></g><g class="clock-fields"><rect x="16" y="115" width="210" height="76" fill="#000500"/><text class="live-clock" x="120" y="161" text-anchor="middle" font-size="48" font-weight="400" fill="#fff8e7" style="font-variant-numeric:tabular-nums"><tspan class="clock-hours">00</tspan><tspan class="clock-separator" fill="${YELLOW}">:</tspan><tspan class="clock-minutes">00</tspan></text><text class="live-date" x="120" y="184" text-anchor="middle" font-size="18" font-weight="400" fill="#bdbeb8"></text></g><g class="player-fields"><rect x="14" y="112" width="212" height="64" fill="#000500"/><rect class="song-marker" x="25" y="118" width="4" height="16" fill="${YELLOW}"/><text class="song-title" x="42" y="134" font-size="24" font-weight="400" fill="#fff8e7">SONG NAME</text><text class="song-artist" x="25" y="163" font-size="24" font-weight="700" fill="#fff8e7">ARTIST</text></g>`;
      screen.append(svg);
      entries.push({ side, svg, hours: svg.querySelector('.clock-hours'), minutes: svg.querySelector('.clock-minutes'), date: svg.querySelector('.live-date'), clock: svg.querySelector('.clock-fields'), player: svg.querySelector('.player-fields') });
    }
    function update() {
      const now = new Date();
      const pad = number => String(number).padStart(2, '0');
      const hours = pad(now.getHours()), minutes = pad(now.getMinutes());
      const date = `${pad(now.getDate())}.${pad(now.getMonth() + 1)}.${now.getFullYear()}`;
      for (const entry of entries) {
        const mode = state[entry.side];
        entry.svg.style.display = mode < 2 ? 'block' : 'none';
        entry.clock.style.display = mode === 0 ? 'block' : 'none';
        entry.player.style.display = mode === 1 ? 'block' : 'none';
        if (entry.hours.textContent !== hours) entry.hours.textContent = hours;
        if (entry.minutes.textContent !== minutes) entry.minutes.textContent = minutes;
        if (entry.date.textContent !== date) entry.date.textContent = date;
      }
    }
    let clockTimer = 0, desktopClockTimer = 0;
    function syncClock() {
      clearTimeout(clockTimer); clockTimer = 0;
      if (!mobileViewport.matches) { update(); return; }
      if (!state.powered || document.hidden || !runtimeVisible()) return;
      update();
      // The display has no seconds: wake at the next actual minute boundary.
      if (SIDES.some(side => state[side] === 0)) clockTimer = setTimeout(syncClock, 60000 - Date.now() % 60000);
    }
    function clockViewport() {
      clearInterval(desktopClockTimer); desktopClockTimer = 0;
      if (!mobileViewport.matches) desktopClockTimer = setInterval(() => { if (!document.hidden && inViewport()) update(); }, 1000);
      syncClock();
    }
    updates.add(syncClock);
    document.addEventListener('visibilitychange', syncClock);
    mobileViewport.addEventListener('change', clockViewport);
    clockViewport();
    await Promise.all([
      document.fonts.load('400 18px "Zen Kaku Gothic New"'),
      document.fonts.load('500 20px "Zen Kaku Gothic New"'),
      document.fonts.load('700 24px "Zen Kaku Gothic New"'),
      document.fonts.load('400 48px Unbounded')
    ]);
    root.dataset.referenceUiReady = 'true';
  }

  async function initializeVideos({ state, screens, updates }) {
    const clips = await manifest('screen-videos.json');
    const reduced = (window.sm62ReducedMotion ?? matchMedia('(prefers-reduced-motion: reduce)'));
    const entries = [];
    for (const [side, { screen, art }] of screens) {
      const video = document.createElement('video');
      video.dataset.screenSide = side;
      video.muted = true;
      video.defaultMuted = true;
      video.loop = true;
      video.playsInline = true;
      video.preload = mobileViewport.matches ? 'none' : 'auto';
      video.setAttribute('aria-label', locale === 'en' ? 'Original SM62 display animation' : 'Оригинальная анимация дисплея SM62');
      video.style.cssText = 'position:absolute;object-fit:fill;pointer-events:none;z-index:1;display:none';
      align(video, art);
      screen.append(video);
      entries.push({ side, art, video, mode: -1, generation: 0, pending: null });
    }
    const mobileActive = entry => state[entry.side] < 3 && state.powered && runtimeVisible() && !document.hidden && !reduced.matches;
    function showVideo(entry, show) {
      entry.video.style.display = show ? 'block' : 'none';
      entry.art.style.visibility = show ? 'hidden' : 'visible';
    }
    function syncMobile(entry) {
      entry.video.preload = 'none';
      if (!mobileActive(entry)) {
        entry.generation++; entry.pending = null;
        entry.video.pause(); showVideo(entry, false);
        return;
      }
      const mode = state[entry.side];
      if (entry.mode !== mode) {
        entry.generation++; entry.pending = null;
        entry.video.pause(); showVideo(entry, false);
        // Never attach or switch an MP4 until this powered artwork is visible.
        entry.video.src = asset(clips[mode].file);
        entry.mode = mode;
      }
      if (entry.pending) return;
      if (!entry.video.paused) { showVideo(entry, true); return; }
      const generation = ++entry.generation;
      entry.pending = entry.video.play().then(() => {
        // A late play resolution must not restart a departed/replaced scene.
        if (entry.generation !== generation) {
          if (mobileViewport.matches && !mobileActive(entry)) entry.video.pause();
          return;
        }
        entry.pending = null;
        if (!mobileViewport.matches) { sync(); return; }
        if (!mobileActive(entry)) { entry.video.pause(); showVideo(entry, false); return; }
        showVideo(entry, true);
      }).catch(error => {
        if (entry.generation !== generation) return;
        entry.pending = null;
        if (mobileViewport.matches) showVideo(entry, false);
        if (error.name !== 'AbortError') console.warn('SM62 screen video playback', error.name);
      });
    }
    function sync() {
      for (const entry of entries) {
        if (mobileViewport.matches) { syncMobile(entry); continue; }
        entry.video.preload = 'auto';
        const mode = state[entry.side];
        const isVideo = mode < 3;
        if (entry.mode !== mode) {
          entry.video.pause();
          if (isVideo) entry.video.src = asset(clips[mode].file);
          entry.mode = mode;
        }
        entry.video.style.display = isVideo ? 'block' : 'none';
        entry.art.style.visibility = isVideo ? 'hidden' : 'visible';
        const active = isVideo && state.powered && inViewport() && !document.hidden;
        if (active) {
          if (entry.video.paused) entry.video.play().then(() => {
            // A desktop request can settle after resizing into the phone path.
            if (mobileViewport.matches && !mobileActive(entry)) {
              entry.video.pause(); showVideo(entry, false);
            }
          }).catch(error => {
            if (error.name !== 'AbortError') console.warn('SM62 screen video playback', error.name);
          });
        } else entry.video.pause();
      }
    }
    updates.add(sync);
    document.addEventListener('visibilitychange', sync);
    reduced.addEventListener('change', () => { if (mobileViewport.matches) sync(); });
    mobileViewport.addEventListener('change', sync);
    // Phone visibility already comes from the shared stage observer.
    if ('IntersectionObserver' in window) new IntersectionObserver(() => { if (!mobileViewport.matches) sync(); }, { threshold: 0.01 }).observe(stage);
    sync();
    window.originalScreenVideos = { entries, sync };
    root.dataset.videoReady = 'true';
  }

  async function initializeLayout({ state, screens, updates, keyboard }) {
    const dataManifest = await manifest('layout-manifest.json');
    const data = dataManifest.locales[locale];
    const images = new Map(), pending = new Map(), sides = new Map(), fading = new Map();
    let previous = new Set(), frame = 0;
    function load(name) {
      if (pending.has(name)) return pending.get(name);
      const image = new Image();
      image.src = asset(name);
      const promise = image.decode().then(() => { images.set(name, image); return image; });
      pending.set(name, promise);
      return promise;
    }
    for (const [side, { screen, art }] of screens) {
      const canvas = document.createElement('canvas');
      canvas.width = 720;
      canvas.height = 840;
      canvas.className = 'reactive-layout';
      canvas.dataset.side = side;
      canvas.dataset.locale = locale;
      canvas.setAttribute('aria-hidden', 'true');
      canvas.style.cssText = 'position:absolute;z-index:2;pointer-events:none;display:none';
      align(canvas, art);
      screen.append(canvas);
      const context = canvas.getContext('2d');
      if (!context) throw new Error('SM62 reactive layout requires a 2D canvas');
      context.scale(3, 3);
      sides.set(side, { canvas, context, view: Object.keys(data[side].keys)[0] });
      for (const key of Object.values(data[side].keys)) { load(key.base); load(key.ink); }
    }
    await Promise.all(pending.values());

    function paint(time) {
      for (const [side, entry] of sides) {
        const view = data[side].keys[entry.view];
        const context = entry.context;
        entry.canvas.style.display = state[side] === 3 ? 'block' : 'none';
        // Mode selection calls sync immediately; keep key/fade bookkeeping in
        // sync, but do not submit invisible canvas work for other display modes.
        if (state[side] !== 3) continue;
        context.clearRect(0, 0, 240, 280);
        context.drawImage(images.get(view.base), 0, 0);
        const drawn = [], operations = [];
        for (const [id, sources] of keyboard.held) {
          if (sources.size && data[side].keys[id]) operations.push({ id, alpha: 1, held: true });
        }
        for (const [id, start] of fading) {
          if (!data[side].keys[id]) continue;
          const index = Math.max(0, Math.min(2, Math.floor((time - start) / 50)));
          operations.push({ id, alpha: data[side].keys[id].release_alpha[index], held: false });
        }
        for (const operation of operations) {
          const key = data[side].keys[operation.id];
          const row = key.grid_position[0] - view.viewport_start[0];
          const column = key.grid_position[1] - view.viewport_start[1];
          if (row < 0 || row > 2 || column < 0 || column > 2) continue;
          const x = 10 + 75 * column, y = 30 + 75 * row;
          context.save();
          context.globalAlpha = operation.alpha;
          context.fillStyle = YELLOW;
          context.beginPath();
          context.roundRect(x, y, 70, 70, 6);
          context.fill();
          context.drawImage(images.get(key.ink), x, y);
          context.restore();
          if (operation.held) drawn.push(operation.id);
        }
        entry.canvas.dataset.viewKey = entry.view;
        entry.canvas.dataset.activeKeys = drawn.join(',');
        entry.canvas.dataset.fadingKeys = [...fading.keys()].filter(id => data[side].keys[id]).join(',');
      }
    }
    function tick(time) {
      frame = 0;
      for (const [id, start] of fading) if (time - start >= dataManifest.release_end_ms) fading.delete(id);
      paint(time);
      if (fading.size) frame = requestAnimationFrame(tick);
    }
    function sync() {
      const time = performance.now();
      const active = new Set([...keyboard.held].filter(([, sources]) => sources.size).map(([id]) => id));
      if (!state.powered) { active.clear(); fading.clear(); previous.clear(); }
      else {
        for (const id of previous) if (!active.has(id)) fading.set(id, time);
        for (const id of active) fading.delete(id);
      }
      previous = active;
      for (const [side, entry] of sides) {
        const held = [...active].filter(id => data[side].keys[id]);
        if (held.length) entry.view = held[held.length - 1];
      }
      paint(time);
      if (fading.size && !frame) frame = requestAnimationFrame(tick);
    }
    updates.add(sync);
    keyboard.updates.add(sync);
    sync();
    window.reactiveLayout = { manifest: dataManifest, locale, sides, sync, images };
    root.dataset.layoutsReady = 'true';
  }

  // Record a downstream observation even if lazy initialization has not run
  // (e.g. an initial anchor below this chapter), without loading its resources.
  let passedBeforeInit = false;
  function observeDownstream() {
    if (staticPhone()) return;
    if (window.sm62CanLatchChapter?.(root) === false) return;
    const pin = root.querySelector('[data-sm62-screen-pin]');
    if (scrollY > root.getBoundingClientRect().bottom + scrollY - Math.min(pin.getBoundingClientRect().height, innerHeight)) passedBeforeInit = true;
  }
  addEventListener('sm62-before-collapse', observeDownstream);
  addEventListener('scroll', observeDownstream, { passive: true });
  addEventListener('resize', observeDownstream, { passive: true });
  addEventListener('scroll', () => {
    if (passedBeforeInit) window.sm62CollapseRunway(root);
  }, { passive: true });
  observeDownstream();
  // Static phones never initialize the demo; widening can still admit desktop.
  mobileViewport.addEventListener('change', () => {
    if (!staticPhone() && root.getBoundingClientRect().top < innerHeight * 2 && root.getBoundingClientRect().bottom > -innerHeight) initialize().catch(error => report('screenReady', error));
  });
  // No media resources are initialized until the chapter is near.
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(records => {
      if (staticPhone() || !records.some(record => record.isIntersecting)) return;
      observer.disconnect();
      initialize().catch(error => report('screenReady', error));
    }, { rootMargin: '100% 0px' });
    observer.observe(root);
  } else {
    initialize().catch(error => report('screenReady', error));
  }
})();
