/* Illustrative game bindings. No application detection or factory-profile claim. */
(() => {
  'use strict';
  for (const root of document.querySelectorAll('[data-sm62-scenarios]')) {
    const panels = [...root.querySelectorAll('[data-scenario-panel]')];
    if (!panels.length || root.dataset.enhanced !== undefined) continue;
    const images = panels.map(panel => panel.querySelector('[data-scenario-image]'));
    const labels = panels.map(panel => panel.dataset.scenarioLabel);
    let mediaReady = false;
    const stage = root.querySelector('.sm62-scenarios__stage');
    const monitor = root.querySelector('.sm62-scenarios__monitor');
    const decoded = new Set();
    const foreground = [...stage.querySelectorAll('img:not([data-scenario-image])')];
    const revealScene = constructionReady => {
      // Only a failed asset falls back to the monitor. Slow assets reveal
      // together so a successful load cannot produce an incomplete scene.
      if (!constructionReady) foreground.forEach(image => { image.dataset.sceneMissing = 'true'; });
      delete stage.dataset.scenePending;
      root.dataset.sceneReady = 'true';
      // A single start for the existing z-index owners; no parent clip/filter
      // compositor and no independently timed monitor/product/catcher curtains.
      if (!(window.sm62ReducedMotion ?? matchMedia('(prefers-reduced-motion: reduce)')).matches) {
        const start = document.timeline.currentTime;
        for (const node of stage.children) {
          const effect = node.animate([{opacity:0},{opacity:1}], {duration:520,easing:'ease-out'});
          effect.startTime = start;
        }
      }
    };
    // Let media warm up offscreen, but run the entrance only in view.
    let prepared = null, entranceVisible = !('IntersectionObserver' in window);
    const tryReveal = () => {
      if (prepared === null || !entranceVisible || root.dataset.sceneReady) return;
      entrance?.disconnect();
      revealScene(prepared);
      schedule();
    };
    const entrance = entranceVisible ? null : new IntersectionObserver(([entry]) => {
      entranceVisible = entry.isIntersecting && entry.intersectionRatio >= .12;
      tryReveal();
    }, { threshold: [.12] });
    entrance?.observe(monitor);
    const loadMedia = () => {
      if (root.dataset.mediaLoading) return;
      root.dataset.mediaLoading = 'true';
      const requestImage = (image, i) => {
        if (image.dataset.srcset) { image.sizes = image.dataset.sizes; image.srcset = image.dataset.srcset; }
        image.src = image.dataset.src;
        return image.decode().then(() => {
          decoded.add(i);
          if (i === current) { mediaReady = true; root.dataset.mediaReady = 'true'; select(current); schedule(); }
        }).catch(() => {
          image.dataset.sceneMissing = 'true'; root.dataset.mediaError = 'true';
          if (i === current) {
            clearPending(); current = painted;
            feedback.textContent = ru ? 'Не удалось загрузить игровой пример' : 'Could not load the game example';
            schedule();
          }
        });
      };
      // Start the opening frame first. Other genres must not compete with it.
      images[0].fetchPriority = 'high';
      const openingFrame = requestImage(images[0], 0);
      openingFrame.then(() => images.slice(1).forEach((image, i) => requestImage(image, i + 1)));
      const foregroundReady = Promise.all(foreground.map(image => {
        image.loading = 'eager';
        if (image.dataset.foregroundSrc) image.src = image.dataset.foregroundSrc;
        return image.decode().then(() => true, () => false);
      }));
      Promise.all([openingFrame, foregroundReady]).then(([, layers]) => {
        prepared = layers.every(Boolean);
        tryReveal();
      });
    };
    if ('IntersectionObserver' in window) {
      const near = new IntersectionObserver(entries => {
        if (entries.some(entry => entry.isIntersecting)) { loadMedia(); near.disconnect(); }
      }, { rootMargin: '0px 0px 320px' });
      near.observe(root);
    } else {
      queueMicrotask(loadMedia);
    }
    const reduced = (window.sm62ReducedMotion ?? matchMedia('(prefers-reduced-motion: reduce)'));
    const nativePhone = matchMedia('(max-width:980px) and (pointer:coarse)');
    const desktopScale = () => nativePhone.matches ? 1 : (parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--sm-ds')) || 1);
    // One native-coordinate contour; the monitor's 1.08 transform is applied
    // only by CSS. The sole label travels with this path, never a hit region.
    const chrome = monitor.querySelector('.sm62-scenarios__chrome');
    const contour = chrome.querySelector('path');
    const tabs = [...monitor.querySelectorAll('[data-scenario-tab]')];
    let frameRAF = 0, activeX = 0, frameWidth = 0, frameHeight = 0, tabWidth = 0, base = 30;
    const paintFrame = x => {
      activeX = x;
      const ds = desktopScale(), edge = .5 * ds, corner = 7 * ds;
      const l = edge, r = frameWidth - edge, b = frameHeight - edge;
      if (nativePhone.matches) {
        const t=.5,c=Math.min(7,(r-l)/4,(b-t)/4);
        contour.setAttribute('d',`M${l+c} ${t} H${r-c} Q${r} ${t} ${r} ${t+c} V${b-c} Q${r} ${b} ${r-c} ${b} H${l+c} Q${l} ${b} ${l} ${b-c} V${t+c} Q${l} ${t} ${l+c} ${t} Z`);
        contour.dataset.frameKind='rectangle';return;
      }
      contour.dataset.frameKind='tabbed';
      const a = Math.max(l, Math.min(r - tabWidth, x)), z = a + tabWidth;
      const lf = Math.min(corner, Math.max(0, a - l)), rf = Math.min(corner, Math.max(0, r - z));
      const lc = Math.min(corner, Math.max(0, a - lf - l)), rc = Math.min(corner, Math.max(0, r - z - rf));
      const t = edge, c = Math.min(8 * ds, tabWidth / 4);
      contour.setAttribute('d', `M${l} ${base+lc} Q${l} ${base} ${l+lc} ${base} H${a-lf} Q${a} ${base} ${a} ${base-lf} V${t+c} Q${a} ${t} ${a+c} ${t} H${z-c} Q${z} ${t} ${z} ${t+c} V${base-rf} Q${z} ${base} ${z+rf} ${base} H${r-rc} Q${r} ${base} ${r} ${base+rc} V${b-corner} Q${r} ${b} ${r-corner} ${b} H${l+corner} Q${l} ${b} ${l} ${b-corner} Z`);
      chrome.dataset.activeX = String(a);

    };
    const moveFrame = (index, instant = false) => {
      cancelAnimationFrame(frameRAF); frameRAF = 0;
      const target = .5 * desktopScale() + index * tabWidth;
      if (instant || reduced.matches || nativePhone.matches) { paintFrame(target); return; }
      const from = activeX, start = performance.now();
      const tick = now => {
        const p = Math.min(1, (now - start) / 300);
        paintFrame(from + (target - from) * (1 - Math.pow(1-p, 3)));
        frameRAF = p < 1 ? requestAnimationFrame(tick) : 0;
      };
      frameRAF = requestAnimationFrame(tick);
    };
    const measureFrame = () => {
      cancelAnimationFrame(frameRAF); frameRAF = 0;
      // Computed dimensions are pre-transform; client rectangles are not.
      frameWidth = parseFloat(getComputedStyle(chrome).width);
      frameHeight = parseFloat(getComputedStyle(chrome).height);
      base = -parseFloat(getComputedStyle(chrome).top);
      tabWidth = (frameWidth - desktopScale()) / panels.length;

      chrome.setAttribute('viewBox', `0 0 ${frameWidth} ${frameHeight}`);
      moveFrame(Number(root.dataset.activeScenario || 0), true);
    };
    const frameResize = new ResizeObserver(measureFrame);
    frameResize.observe(monitor);
    measureFrame();
    const ru = document.documentElement.lang.startsWith('ru');
    // Literal MAIN-layer codes identify native physical faces, including the
    // left thumb Ctrl/Space. These are configurable examples, not game defaults.
    const profiles = [
      // FPS: movement, sprint/crouch/jump, weapons, reload/use and utility.
      ['KC_W','KC_A','KC_S','KC_D','KC_LSFT','KC_LCTL','KC_SPC','KC_1','KC_2','KC_3','KC_R','KC_E','KC_F','KC_Q','KC_C','KC_G','KC_TAB'],
      // MOBA: a compact ability and item cluster, not a full control map.
      ['KC_Q','KC_W','KC_E','KC_R','KC_D','KC_F','KC_Z','KC_X','KC_C','KC_1','KC_2','KC_TAB'],
      // RPG: movement and quick slots, interaction, inventory/map/journal/skills.
      ['KC_W','KC_A','KC_S','KC_D','KC_E','KC_F','KC_I','KC_M','KC_J','KC_K','KC_TAB','KC_ESC','KC_SPC','KC_LSFT','KC_1','KC_2','KC_3','KC_4','KC_B'],
      // RTS: ten control groups, selection/queue modifiers and command hotkeys.
      ['KC_1','KC_2','KC_3','KC_4','KC_5','KC_6','KC_7','KC_8','KC_9','KC_0','KC_LCTL','KC_LSFT','KC_TAB','KC_SPC','KC_B','KC_V','KC_H','KC_A','KC_S','KC_D','KC_F','KC_G','KC_Q','KC_E'],
      // MMORPG: movement and a short action bar, with clear unlit separation.
      ['KC_1','KC_2','KC_3','KC_4','KC_W','KC_A','KC_S','KC_D','KC_Q','KC_E','KC_R','KC_F','KC_LCTL','KC_LSFT','KC_SPC','KC_I']
    ];
    const keys = [...root.querySelectorAll('.sm62-scenario-layout .sm62-key')];
    const ambient = document.createElement('div');
    ambient.className = 'sm62-scenarios__ambient';
    ambient.setAttribute('aria-hidden', 'true');
    const glows = panels.map((_, i) => {
      const glow = document.createElement('span');
      glow.dataset.tone = String(i); ambient.append(glow); return glow;
    });
    root.querySelector('.sm62-scenarios__monitor').prepend(ambient);
    const feedback = document.createElement('span');
    feedback.className = 'sm62-scenarios__feedback';
    feedback.setAttribute('role', 'status'); root.append(feedback);
    let animation, timer = null, visible = false, held = false, manual = false, current = 0, painted = 0;
    // Always retain one opaque image below the incoming layer. Never fade
    // against the viewport background or leave hidden outgoing animations.
    const settleMedia = () => {
      if (animation) { animation.onfinish = null; animation.cancel(); animation = null; }
      panels.forEach((panel, i) => {
        panel.hidden = i !== painted;
        panel.style.removeProperty('z-index');
        panel.setAttribute('aria-hidden', String(i !== painted));
      });
    };
    const stop = () => { clearTimeout(timer); timer = null; root.dataset.autocycle = 'paused'; };
    const clearPending = () => tabs.forEach(tab => tab.removeAttribute('data-scenario-loading'));
    const schedule = () => {
      stop();
      if (!root.dataset.sceneReady || !mediaReady || !decoded.has(current) || !visible || document.hidden || reduced.matches || held) return;
      root.dataset.autocycle = 'running';
      timer = setTimeout(() => { timer = null; select((current + 1) % panels.length); schedule(); }, 6000);
    };
    const select = (index, instant = false) => {
      const previous = painted;
      current = index;
      clearPending();
      // Keep the currently decoded image and label while entry media prepares.
      // loadMedia commits the latest request, not a captured obsolete index.
      if (!decoded.has(index) && !instant) {
        if (images[index].dataset.sceneMissing) { current = painted; return; }
        if (manual) {
          images[index].fetchPriority = 'high';
          tabs[index].dataset.scenarioLoading = 'true';
          feedback.textContent = ru ? `Загружается ${labels[index]}` : `Loading ${labels[index]}`;
        }
        return;
      }
      delete images[index].dataset.sceneMissing;
      const changed = previous !== index;
      settleMedia();
      painted = index;
      root.dataset.activeScenario = root.dataset.appliedScenario = String(index);
      tabs.forEach((tab, i) => { tab.setAttribute('aria-selected', String(i === index)); tab.tabIndex = i === index ? 0 : -1; });
      moveFrame(index, instant);
      const blend = changed && mediaReady && !instant && !reduced.matches && visible && !document.hidden;
      panels.forEach((panel, i) => {
        panel.hidden = i !== index && !(blend && i === previous);
        panel.setAttribute('aria-hidden', String(i !== index));
        glows[i].classList.toggle('is-active', i === index);
      });
      if (blend) {
        panels[index].style.zIndex = '1';
        animation = panels[index].animate([{ opacity: 0 }, { opacity: 1 }], { duration: 360, easing: 'linear' });
        animation.onfinish = settleMedia;
      }
      const bindings = [];
      keys.forEach(key => {
        const active = profiles[index].includes(key.dataset.keycode);
        key.classList.toggle('is-highlighted', active);
        if (active) bindings.push(key.dataset.keycode.replace('KC_', ''));
      });
      root.querySelector('[data-scenario-layout]').setAttribute('aria-label', `${ru ? 'Выделенные клавиши' : 'Highlighted keys'} — ${labels[index]}: ${bindings.join(', ')}`);
      if (manual) feedback.textContent = `${labels[index]}: ${bindings.join(', ')}`;
    };
    tabs.forEach((tab, i) => {
      tab.addEventListener('click', () => { manual = true; stop(); select(i); manual = false; schedule(); });
      tab.addEventListener('keydown', event => {
        const next = event.key === 'Home' ? 0 : event.key === 'End' ? panels.length - 1 : event.key === 'ArrowRight' ? (i + 1) % panels.length : event.key === 'ArrowLeft' ? (i + panels.length - 1) % panels.length : -1;
        if (next < 0) return;
        event.preventDefault(); tabs[next].focus(); tabs[next].click();
      });
      tab.addEventListener('pointerdown', () => { held = true; stop(); });
    });
    root.querySelectorAll('[data-scenario-step]').forEach(button => {
      button.addEventListener('click', () => {
        manual = true; stop();
        select((current + Number(button.dataset.scenarioStep) + panels.length) % panels.length);
        manual = false; schedule();
      });
      button.addEventListener('pointerdown', () => { held = true; stop(); });
    });
    // Ordinary hover and retained focus are viewing, not a permanent pause.
    const release = () => { if (held) { held = false; schedule(); } };
    addEventListener('pointerup', release);
    addEventListener('pointercancel', release);
    addEventListener('blur', release);
    document.addEventListener('visibilitychange', () => { if (document.hidden) { settleMedia(); moveFrame(painted, true); } schedule(); });
    reduced.addEventListener('change', () => { if (reduced.matches) settleMedia(); moveFrame(painted, true); schedule(); });
    const scenarioViewport = nativePhone;
    // The stacked phone chapter can never expose 45% of its full height.
    // Observe the actual monitor there; keep the approved desktop root gate.
    const visibilityTarget = () => scenarioViewport.matches ? monitor : root;
    const observer = new IntersectionObserver(entries => {
      const entry = entries.find(record => record.target === visibilityTarget());
      if (!entry) return;
      visible = entry.isIntersecting && entry.intersectionRatio >= .45;
      if (!visible) { settleMedia(); moveFrame(painted, true); }
      schedule();
    }, { threshold: [0, .45] });
    const observeVisibility = () => {
      observer.disconnect(); visible = false; schedule();
      observer.observe(visibilityTarget());
    };
    observeVisibility();
    scenarioViewport.addEventListener('change', () => { measureFrame(); observeVisibility(); });
    addEventListener('pagehide', () => { stop(); settleMedia(); cancelAnimationFrame(frameRAF); observer.disconnect(); });
    addEventListener('pageshow', event => { if (event.persisted) observeVisibility(); });
    root.dataset.enhanced = ''; select(0, true);
  }
})();

/* Tighten the real title-to-monitor gap, then balance the visible composition.
   Translations preserve native media size/registration and do not spend a new
   size-container budget. Side hints/diagrams retain their readable anchors. */
(() => {
  const root=document.querySelector('[data-sm62-scenarios]');
  if(!root)return;
  const inner=root.querySelector('.sm62-editorial__inner'),intro=root.querySelector('.sm62-scenarios__intro'),heading=intro?.querySelector('h2'),stage=root.querySelector('.sm62-scenarios__stage'),chrome=root.querySelector('.sm62-scenarios__chrome'),art=root.querySelector('.sm62-scenarios__compact-art');
  if(!inner||!heading||!stage||!chrome||!art)return;
  const nativePhone=matchMedia('(max-width:980px) and (pointer:coarse)');
  let raf=0,alphaSource='',alphaBottom=1;
  let titleFontsReady=false;
  const textCanvas=document.createElement('canvas'),textContext=textCanvas.getContext('2d');
  const imageBottom=()=>{
    // Both registered v11 WebPs have the same 3105×688 geometry and end
    // at row 566 (alpha > 16). Resolve the approved gap before download.
    if (/\/sm62-scenarios-v11-product-(ru|en)\.webp$/.test(art.dataset.foregroundSrc || '')) {
      const group=art.closest('.sm62-scenarios__physical-group').getBoundingClientRect();
      return group.top+group.height*.36627997851+group.width*.76438676792*566/3105;
    }
    if(!art.complete||!art.naturalWidth)return null;
    if(alphaSource!==art.currentSrc){
      try{
        const c=document.createElement('canvas');c.width=art.naturalWidth;c.height=art.naturalHeight;
        const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(art,0,0);
        const rgba=ctx.getImageData(0,0,c.width,c.height).data;
        let last=0;
        outer:for(let y=c.height-1;y>=0;y--)for(let x=0;x<c.width;x++)if(rgba[(y*c.width+x)*4+3]>16){last=y+1;break outer;}
        alphaBottom=last/c.height;alphaSource=art.currentSrc;
      }catch{return null;}
    }
    const r=art.getBoundingClientRect();return r.top+r.height*alphaBottom;
  };
  const measure=()=>{
    raf=0;
    if(document.hidden||!titleFontsReady)return;
    for(const key of ['--scenario-tighten-y','--scenario-center-y','--scenario-card-lift','--scenario-title-y','--scenario-scene-y'])root.style.setProperty(key,'0px');
    if(nativePhone.matches){markSpacingReady('phone');return;}
    const ds=parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--sm-ds'))||1;
    // Offset coordinates exclude the existing scene translations and scroll
    // anchoring; viewport rectangles can change while those offsets reset.
    const layoutTop=node=>{let y=0;for(let e=node;e&&e!==root;e=e.offsetParent)y+=e.offsetTop;return y;};
    const letterbox=(root.clientHeight-1440*ds)/2;
    const titleTop=layoutTop(intro),stageTop=layoutTop(stage);
    const center=letterbox+149.08203125*ds-titleTop;
    const tighten=stageTop+center-(letterbox+396.49609375*ds);
    const card=root.querySelector('.sm62-scenarios__side-copy'),hints=root.querySelector('.sm62-scenarios__hints');
    const cardTop=card&&hints?layoutTop(card)-hints.offsetHeight-stage.clientWidth*.03:0;
    const cardLift=card?cardTop+center-(letterbox+382.255859375*ds):0;
    const gap=Math.max(0,stageTop-titleTop-heading.offsetHeight);
    root.style.setProperty('--scenario-tighten-y',`${tighten}px`);root.style.setProperty('--scenario-center-y',`${center}px`);root.style.setProperty('--scenario-card-lift',`${cardLift}px`);
    // Balance three PAINTED gaps, not transparent PNG padding or font line boxes.
    // Move the entire registered scene together; cards/diagrams keep their anchors.
    const productBottom=imageBottom();
    if(productBottom!==null&&textContext){
      const rr=root.getBoundingClientRect(),cr=chrome.getBoundingClientRect(),style=getComputedStyle(heading);
      textContext.font=`${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
      const ink=textContext.measureText(heading.textContent.trim()),line=parseFloat(style.lineHeight);
      const baseline=(line-ink.fontBoundingBoxAscent-ink.fontBoundingBoxDescent)/2+ink.fontBoundingBoxAscent;
      const stableHeadingTop=rr.top+layoutTop(heading)+center;
      const inkTop=stableHeadingTop+baseline-ink.actualBoundingBoxAscent,inkBottom=stableHeadingTop+baseline+ink.actualBoundingBoxDescent;
      const visibleHeight=inkBottom-inkTop,sceneHeight=productBottom-cr.top;
      const breathing=(rr.height-visibleHeight-sceneHeight)/3;
      if(Number.isFinite(breathing)&&breathing>0){
        root.style.setProperty('--scenario-title-y',`${rr.top+breathing-inkTop}px`);
        root.style.setProperty('--scenario-scene-y',`${rr.top+2*breathing+visibleHeight-cr.top}px`);
        root.dataset.spacingBalancedGap=String(breathing);
      }
    }
    root.dataset.spacingGapBefore=String(gap);markSpacingReady('true');
  };
  const markSpacingReady=value=>{
    const first=!root.dataset.spacingReady;
    root.dataset.spacingReady=value;
    if(first)window.dispatchEvent(new Event('sm62-games-spacing-ready'));
  };
  const schedule=()=>{if(!raf)raf=requestAnimationFrame(measure);};
  const observer=new ResizeObserver(schedule);for(const node of [root,intro,stage])observer.observe(node);
  const titleStyle=getComputedStyle(heading);
  const font=`${titleStyle.fontWeight} ${titleStyle.fontSize} ${titleStyle.fontFamily}`;
  (document.fonts?.load(font,heading.textContent.trim()) || Promise.resolve()).catch(()=>{}).then(()=>{titleFontsReady=true;schedule();});
  art.addEventListener('load',schedule);addEventListener('resize',schedule,{passive:true});addEventListener('pageshow',schedule);nativePhone.addEventListener('change',schedule);
  document.addEventListener('visibilitychange',schedule);
  addEventListener('pagehide',()=>{cancelAnimationFrame(raf);raf=0;});schedule();
})();
