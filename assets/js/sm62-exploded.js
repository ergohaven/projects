/* Snapshot every release boundary before either chapter changes geometry. */
window.sm62CollapseRunway = root => {
  if (root.classList.contains('is-completed')) return;
  dispatchEvent(new Event('sm62-before-collapse'));
  const anchor = root.nextElementSibling;
  const before = anchor?.getBoundingClientRect().top;
  const y = scrollY, downstream = root.getBoundingClientRect().top <= 0;
  const html = document.documentElement, anchoring = html.style.overflowAnchor;
  html.style.overflowAnchor = 'none';
  const height = root.getBoundingClientRect().height;
  root.classList.add('is-completed');
  // Shrinking a final chapter can synchronously clamp scrollY. Compare document
  // coordinates, not viewport positions measured across that implicit scroll.
  const after = anchor ? anchor.getBoundingClientRect().top + scrollY : 0;
  const removed = height - root.getBoundingClientRect().height;
  if (downstream && removed > 0) {
    scrollTo({top:y + (anchor ? after - (before + y) : -removed),behavior:'instant'});
    // Cancel the existing glide via its external-scroll guard before its next RAF.
    dispatchEvent(new Event('scroll'));
  }
  root.dataset.removedRunway = String(removed);
  root.dataset.collapseAnchorDelta = String(anchor ? anchor.getBoundingClientRect().top - before : 0);
  requestAnimationFrame(() => { html.style.overflowAnchor = anchoring; });
};
(() => {
  'use strict';
  const track = document.querySelector('[data-sm62-exploded]');
  if (!track || track.dataset.initialized) return;
  track.dataset.initialized = 'true';
  const section = track.querySelector('.sm62-exploded');
  const media = track.querySelector('.sm62-exploded__media');
  const canvas = media.querySelector('canvas');
  const ctx = canvas.getContext('2d', { alpha: true });
  if (!ctx || !window.createImageBitmap) return;
  const frames = JSON.parse(track.querySelector('[data-sm62-frames]').textContent);
  const narrow = matchMedia('(max-width:760px)');
  const tabletPortrait = matchMedia('(max-width:980px) and (orientation:portrait)');
  const portrait = matchMedia('(max-width:760px), (max-width:980px) and (orientation:portrait)');
  const compact = matchMedia('(max-width:980px) and (pointer:coarse)');
  const reduced = (window.sm62ReducedMotion ?? matchMedia('(prefers-reduced-motion: reduce)'));
  const quality = new URLSearchParams(location.search).get('sm62-quality');
  // Candidate stays opt-in until cadence AND visual acceptance are established.
  const responsiveQuality = quality === 'responsive';
  let tier = portrait.matches ? 'mobile' : 'desktop';
  function requiredSourceWidth() {
    const box = canvas.getBoundingClientRect();
    // Match the existing bounded canvas backing-store DPR, including browser zoom.
    const dpr = Math.min(devicePixelRatio || 1, 1.5);
    return Math.min(box.width / (portrait.matches ? .625 : 1), box.height * 16 / 9) * dpr;
  }
  function selectTier() {
    if (!responsiveQuality) return portrait.matches ? 'mobile' : 'desktop';
    const need = requiredSourceWidth();
    return need <= 1280 ? 'mobile' : need <= 1920 ? 'medium' : 'desktop';
  }
  const lastFrame = frames[tier].length - 1;
  const debug = new URLSearchParams(location.search).has('sm62-debug');
  // Raw-target prefetch remains opt-in after the measured cadence regression.
  const legacyScheduler = new URLSearchParams(location.search).get('sm62-scheduler') !== 'raw';
  const annotations = section.querySelector('[data-sm62-callouts]');
  const labels = annotations ? [...annotations.querySelectorAll('[data-layer-callout]')] : [];
  const readout = annotations?.querySelector('[data-layer-readout]');
  const tooltip = annotations?.querySelector('[data-mobile-part-tip]');
  const tipLine = annotations?.querySelector('[data-mobile-part-line]');
  const mobilePoster = () => tabletPortrait.matches || (narrow.matches && compact.matches);
  const interactiveCallouts = () => compact.matches || mobilePoster();
  const fallback = media.querySelector('img');
  const mobileSource = media.querySelector('source');
  const state = { ready: false, tier, targetIndex: 0, displayIndex: -1, errors: [], completed: false };
  if (debug) window.sm62Exploded = state;
  // v36 is strictly opt-in. Alpha is composited through the existing canvas,
  // retaining the responsive radial backdrop and exact source-space transform.
  const videoRequested = new URLSearchParams(location.search).get('sm62-player') === 'video';
  const warmMode = new URLSearchParams(location.search).get('sm62-player');
  // The accepted contact bridge is the desktop default. Keep explicit
  // diagnostics and the previous raster player available for comparison.
  const layerMode = warmMode === 'layers' || (!warmMode && quality === null && legacyScheduler);
  const layerRoot = track.dataset.layerRoot || '/prototypes/sm62-exploded-layers-v02/';
  const contactRoot = track.dataset.contactRoot || '/prototypes/sm62-exploded-contact-v03/';
  const contactEnd = 14;
  let layerDeck = null, layerAssets = null, layerFailed = false, layerLoading = false;
  let layerStack, contactFrames, shownContact = -1;
  let startupAtlas = null, startupLoading = false, startupShown = -1;
  function loadStartupAtlas() {
    if (startupLoading || layerAssets || !track.dataset.startupAtlas) return;
    startupLoading = true;
    const image = new Image();
    image.fetchPriority = 'high';
    image.src = track.dataset.startupAtlas;
    image.decode().then(() => {
      if (!layerAssets) startupAtlas = image;
      schedule();
    }).catch(() => {});
  }
  function paintStartup(desired) {
    if (!startupAtlas) return;
    // Keep the approved sharp still at rest, using the atlas only while
    // the definitive compositor is still downloading and decoding.
    if (desired === 0) {
      media.classList.remove('is-ready'); startupShown = -1;
      state.displayIndex = 0; section.dataset.frame = '0';
      return;
    }
    const {width: cw, height: ch} = canvas.getBoundingClientRect();
    const dpr = Math.min(devicePixelRatio || 1, 1.5);
    const width = Math.max(1, Math.round(cw * dpr)), height = Math.max(1, Math.round(ch * dpr));
    const index = Math.max(1, Math.round(desired / 3));
    if (startupShown === index && canvas.width === width && canvas.height === height) return;
    if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
    const tileW = 398, tileH = 360, columns = 6;
    const scale = Math.min(width / 640, height / tileH);
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(startupAtlas, index % columns * tileW, Math.floor(index / columns) * tileH, tileW, tileH,
      0, -height / 45, tileW * scale, tileH * scale);
    media.classList.add('is-ready');
    startupShown = index;
    state.displayIndex = index * 3; section.dataset.frame = String(index * 3);
    state.startupDraws = (state.startupDraws || 0) + 1;
  }
  async function loadLayers() {
    if (layerLoading || layerAssets || layerFailed) return;
    layerLoading = true;
    try {
      const contactTask = Promise.all(Array.from({length: contactEnd}, async (_, index) => {
        const image = new Image(); image.alt = '';
        if (index !== 0) image.fetchPriority = 'low';
        image.className = 'sm62-exploded__contact' + (index === 0 ? ' is-assembled' : '');
        image.src = index === 0 ? frames.desktop[0] : index <= 5 ? frames.medium[index] :
          `${contactRoot}${String(index).padStart(3, '0')}.webp`;
        await image.decode();
        return image;
      }));
      const [assets, contact] = await Promise.all([(async () => {
        const response = await fetch(layerRoot + 'scene.json');
        if (!response.ok) throw Error(`Layer manifest: HTTP ${response.status}`);
        const scene = await response.json();
        return Promise.all(scene.layers.map(async layer => {
          const image = new Image(); image.alt = '';
          image.src = `${layerRoot}${layer.id}.webp`;
          Object.assign(image.style,{left:`${layer.x/scene.width*100}%`,top:`${layer.y/scene.height*100}%`,width:`${layer.w/scene.width*100}%`});
          await image.decode();
          return {image,layer};
        }));
      })(), contactTask]);
      const deck = document.createElement('div');
      deck.className = 'sm62-exploded__layer-deck';
      const stack = document.createElement('div');
      stack.className = 'sm62-exploded__layer-stack';
      for (const {image} of assets) stack.append(image);
      deck.append(stack, ...contact);
      layerStack = stack; contactFrames = contact;
      layerDeck = deck; layerAssets = assets;
      media.append(deck);
      schedule();
    } catch (error) { layerFailed = true; state.layerError = String(error); schedule(); }
  }
  const fullWarm = warmMode === 'predecode-ready' || (!layerMode && !warmMode && quality === null && (navigator.deviceMemory ?? 8) >= 4);
  const unifiedWarm = warmMode === 'predecode-unified';
  const warmRequested = fullWarm || unifiedWarm || ['predecode-sharp', 'predecode', 'predecode-stream'].includes(warmMode);
  const heroImage = document.querySelector('.sm62-hero__media img');
  let heroPrepared = false;
  if (fullWarm && heroImage) heroImage.decode().catch(() => {}).then(() => {
    heroPrepared = true;
    prepareWarm();
  });
  // The medium pack occupies x < 1186, y < 1031 in all 97 poses.
  // Keep the pixels at native resolution but do not store the empty margins.
  const warmCrop = {width: 1192, height: 1032, fullWidth: 1920, fullHeight: 1080};
  let warm = null, warmNear = false;
  function releaseWarm() {
    if (!warm) return;
    warm.controller.abort();
    for (const bitmap of warm.bitmaps.values()) bitmap.close();
    warm = null;
    state.predecoded = 0;
  }
  function prepareWarm() {
    if (warm || (!fullWarm && !warmNear) || (fullWarm && heroImage && !heroPrepared && !near)
      || disposed || state.completed || state.predecodeError || !active() || portrait.matches) return;
    const owner = warm = {controller: new AbortController(), bitmaps: new Map(), next: 0, started: new Set()};
    const signal = owner.controller.signal;
    function nextPose() {
      const desired = state.renderIndex || 0;
      const sign = Math.sign((state.targetIndex || 0) - desired) || 1;
      // On the first pass, follow the wheel instead of filling unseen poses
      // in order. Keep neighbours on both sides ready for reversals.
      const ahead = Math.min(7, Math.abs((state.targetIndex || 0) - desired));
      const offsets = unifiedWarm || fullWarm ? [0, ahead, 2, 4, -2, 1, -1, 3, -3, 5, 6, 7] : [0, 1, -1, 2, -2, 3, -3];
      for (const delta of offsets) {
        const index = desired + delta * sign;
        if (index >= (unifiedWarm ? 1 : 0) && index <= lastFrame - (fullWarm ? 0 : 1) && !owner.started.has(index)) return index;
      }
      while (owner.started.has(owner.next)) owner.next++;
      return owner.next;
    }
    async function worker() {
      while (!signal.aborted) {
        const index = nextPose();
        if (index >= (unifiedWarm ? lastFrame : frames.medium.length)) return;
        owner.started.add(index);
        try {
          const endpoint = fullWarm && (index === 0 || index === lastFrame);
          const response = await fetch((endpoint ? frames.desktop : frames.medium)[index], {signal, priority: index === state.renderIndex && index > 0 ? 'high' : 'low'});
          if (!response.ok) throw Error(`Frame ${index}: HTTP ${response.status}`);
          const blob = await response.blob();
          const bitmap = endpoint ? await createImageBitmap(blob) : await createImageBitmap(blob, 0, 0, warmCrop.width, warmCrop.height);
          if (signal.aborted) { bitmap.close(); return; }
          owner.bitmaps.set(index, bitmap);
          state.predecoded = owner.bitmaps.size;
          if (index === state.renderIndex || (unifiedWarm || fullWarm) && (index - current) * (state.renderIndex - index) >= 0) schedule();
        } catch (error) {
          if (!signal.aborted) { state.predecodeError = String(error); releaseWarm(); lastTarget = -1; schedule(); }
          return;
        }
      }
    }
    // The retired stream URL remains an alias for the sharp preview.
    if (unifiedWarm) { owner.started.add(0); owner.next = 1; }
    worker(); worker(); worker();
  }
  let video = null, videoWanted = 0, videoPending = -1, videoDecoded = -1;
  function initVideo() {
    if (video) return;
    video = document.createElement('video');
    video.muted = true; video.playsInline = true; video.preload = 'auto';
    state.player = 'video'; state.seeks = 0; state.presentations = [];
    video.addEventListener('loadeddata', () => { videoDecoded = 0; schedule(); });
    video.addEventListener('seeked', () => {
      videoDecoded = videoPending; videoPending = -1;
      state.seekedTime = performance.now(); schedule();
    });
    video.addEventListener('error', () => {
      state.errors.push(`Video decode error ${video.error?.code}`);
      state.player = 'video-error';
    });
    if (video.requestVideoFrameCallback) {
      const presented = (now, metadata) => {
        state.presentations.push({ now, mediaTime: metadata.mediaTime, presentedFrames: metadata.presentedFrames });
        video.requestVideoFrameCallback(presented);
      };
      video.requestVideoFrameCallback(presented);
    }
    video.src = frames.video;
  }
  function paintVideo(desired) {
    initVideo(); videoWanted = desired;
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(devicePixelRatio || 1, 1.5);
    const width = Math.max(1, Math.round(rect.width * dpr));
    const height = Math.max(1, Math.round(rect.height * dpr));
    const resized = canvas.width !== width || canvas.height !== height;
    if (videoDecoded >= 0 && (!state.completed || videoDecoded === lastFrame) && video.readyState >= 2 && !video.seeking && (current !== videoDecoded || resized)) {
      if (resized) { canvas.width = width; canvas.height = height; }
      const sampledWidth = portrait.matches ? video.videoWidth * .625 : video.videoWidth;
      const scale = Math.min(canvas.width / sampledWidth, canvas.height / video.videoHeight);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(video, 0, 0, sampledWidth, video.videoHeight, 0,
        -canvas.height / 45, sampledWidth * scale, video.videoHeight * scale);
      current = videoDecoded; section.dataset.frame = String(current);
      media.classList.add('is-ready');
      Object.assign(state, { ready: true, displayIndex: current, sourceWidth: video.videoWidth,
        sourceHeight: video.videoHeight, loadedTime: video.currentTime, drawnTime: performance.now() });
      state.frameUpdates = (state.frameUpdates || 0) + 1;
    }
    // Only one outstanding seek; changes during decoding collapse to latest desired pose.
    if (video.readyState >= 2 && !video.seeking && videoPending < 0 && videoDecoded !== videoWanted) {
      videoPending = videoWanted; state.seeks++;
      video.currentTime = videoWanted / 24 + .001;
    }
    showCallouts(state.completed || (state.progress === 1 && current === lastFrame));
  }
  let cache = null, raf = 0, current = -1, lastTarget = -1;
  let near = false, disposed = false, startHold = 72, endHold = 72, travel = 360;
  let renderProgress = null, previousTime = 0, selectedLayer = mobilePoster() ? -1 : 0;

  function active() {
    return !mobilePoster() && !reduced.matches && !(compact.matches && innerHeight <= 650);
  }
  function positionTip() {
    if (!tooltip || !tipLine) return;
    const label = labels[selectedLayer];
    const visible = mobilePoster() && !!label;
    tooltip.hidden = !visible;
    tipLine.parentElement.toggleAttribute('hidden', !visible);
    if (!visible) return;
    tooltip.textContent = label.dataset.label;
    // Measure against the full stage, not the previous label’s right-edge position.
    tooltip.style.left = '12px';
    const stage = section.getBoundingClientRect();
    const marker = label.querySelector('.sm62-exploded__badge').getBoundingClientRect();
    const mediaHeight = media.getBoundingClientRect().height;
    const rightSide = [0,2,3,5].includes(selectedLayer);
    const x = marker.left - stage.left + marker.width / 2;
    const y = marker.top - stage.top + marker.height / 2;
    const edge = rightSide ? Math.min(stage.width - 18, x + 24) : Math.max(18, x - 24);
    const w=tooltip.offsetWidth,h=tooltip.offsetHeight;
    const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
    const preferred=[rightSide ? edge : edge-w, selectedLayer===2 ? y-78 : selectedLayer===1 ? y-h-20 : y-h/2];
    const bounds=labels.map(item=>item.querySelector('.sm62-exploded__badge').getBoundingClientRect());
    const fits=([l,t])=>bounds.every(r=>l+w+4<=r.left-stage.left || l-4>=r.right-stage.left || t+h+4<=r.top-stage.top || t-4>=r.bottom-stage.top);
    const candidates=[preferred];
    for (const cy of [y-h/2,y-h-23,y+23,y-h-55,y+55]) {
      for (const cx of [preferred[0],x-24-w,x+24,x-w/2,12,stage.width-w-12]) candidates.push([cx,cy]);
    }
    const [left,top]=candidates.map(([l,t])=>[clamp(l,12,stage.width-w-12),clamp(t,10,mediaHeight-h-8)]).find(fits)
      ?? [12,10];
    tooltip.style.left = `${left}px`;
    tooltip.style.top = `${top}px`;
    const endY=clamp(y,top,top+h);
    const endX=clamp(selectedLayer===2 ? stage.width-30 : x,left,left+w);
    const startX=x+Math.sign(endX-x)*marker.width/2;
    tipLine.setAttribute('d', Math.abs(endX-x)<marker.width/2
      ? `M ${x} ${y+Math.sign(endY-y)*marker.height/2} V ${endY}`
      : `M ${startX} ${y} H ${endX} V ${endY}`);
  }
  function selectLayer(index) {
    selectedLayer = index;
    labels.forEach((label, i) => {
      label.classList.toggle('is-active', i === index);
      label.querySelector('button').setAttribute('aria-pressed', String(i === index));
      annotations.querySelector(`[data-layer-line="${i}"]`)?.classList.toggle('is-active', i === index);
    });
    if (readout) readout.textContent = labels[index] ? `${String(index + 1).padStart(2, '0')} / ${labels[index].dataset.label}` : '';
    positionTip();
  }
  labels.forEach((label, index) => {
    const button = label.querySelector('button');
    button.addEventListener('click', () => { if (interactiveCallouts()) selectLayer(index); });
    button.addEventListener('focus', () => { if (interactiveCallouts()) selectLayer(index); });
    button.addEventListener('keydown', event => { if (event.key === 'Escape' && mobilePoster()) selectLayer(-1); });
  });
  if (annotations) selectLayer(selectedLayer);

  function showCallouts(visible) {
    if (!annotations) return;
    visible = visible || state.completed;
    annotations.classList.toggle('is-visible', visible);
    annotations.inert = !visible;
    annotations.setAttribute('aria-hidden', String(!visible));
    state.callouts = visible;
  }
  function positionCallouts() {
    if (!annotations) return;
    labels.forEach((label, index) => {
      const button = label.querySelector('button');
      button.tabIndex = interactiveCallouts() ? 0 : -1;
      if (interactiveCallouts()) button.setAttribute('aria-pressed', String(index === selectedLayer));
      else button.removeAttribute('aria-pressed');
    });
    const box = canvas.getBoundingClientRect();
    const stage = section.getBoundingClientRect();
    const sourceWidth = 2560; // normalized artwork space, independent of decoded tier
    const sourceHeight = sourceWidth * 9 / 16;
    const sampledWidth = portrait.matches ? sourceWidth * 0.625 : sourceWidth;
    const scale = Math.min(box.width / sampledWidth, box.height / sourceHeight);
    const offsetX = box.left - stage.left;
    // Match all media paths: top-aligned contain, lifted 1/45 of the media box.
    // The source cable is already cut at y=0; keep that cap outside the clip.
    const offsetY = box.top - stage.top - box.height / 45;
    // Fixed artwork-space positions. Only entry timing is irregular, never geometry.
    const delays = [80, 430, 180, 650, 300, 790, 540];
    // The composited reference predates the current artwork geometry. Register
    // each layer to its visible landmark, not just the reference viewport box.
    // Deltas are measured at 2541 × 1268 (keycap corner, clock, plate edge,
    // foam and housing); keep mobile hit areas and the approved media lift intact.
    const layerDeltaY = { keycaps: -19, switches: -19, ips: -20, plate: -14, pcb: -9, foam: -9, housing: 2 };
    const referenceScale = sourceHeight * scale / 1268;
    annotations.style.setProperty('--plate-scale', String(referenceScale));
    labels.forEach((label, index) => {
      // Keep phone hit areas separate while remaining on the same plate surface.
      const regionX = Number(interactiveCallouts() ? label.dataset.mobileX : label.dataset.x);
      const x = offsetX + regionX * sourceWidth * scale;
      const y = offsetY + Number(interactiveCallouts() ? label.dataset.mobileY : label.dataset.y) * sourceHeight * scale
        + (interactiveCallouts() ? 0 : layerDeltaY[label.dataset.anchorId] * referenceScale);
      const width = label.getBoundingClientRect().width;
      const half = width / 2;
      label.style.left = `${Math.max(offsetX + half + 6, Math.min(box.right - stage.left - half - 6, x))}px`;
      label.style.top = `${y}px`;
      label.style.setProperty('--callout-delay', `${delays[index]}ms`);
    });
    if (readout) readout.style.top = `${box.bottom - stage.top + 8}px`;
    positionTip();
  }
  function initCache() {
    if (cache) return;
    const urls = frames[tier];
    const owner = new window.Sm62FrameCache({
      limit: 8, concurrency: 2, count: urls.length,
      load: async (index) => {
        const response = await fetch(urls[index], { priority: index === owner.target ? 'high' : 'low' });
        if (!response.ok) throw Error(`Frame ${index}: HTTP ${response.status}`);
        return createImageBitmap(await response.blob());
      },
      onReady: schedule,
      onError: (_, error) => state.errors.push(String(error))
    });
    cache = owner;
    if (state.completed) cache.retainOnly(lastFrame);
  }
  function layout() {
    section.classList.toggle('is-mobile-poster', mobilePoster());
    if (!mobilePoster() && selectedLayer < 0) selectLayer(0);
    const motion = active();
    if (layerMode && motion && !portrait.matches) loadLayers();
    if (warmRequested && (!motion || portrait.matches)) releaseWarm();
    track.classList.toggle('is-scroll', motion);
    const height = section.getBoundingClientRect().height;
    // Calibrated against the user's 22-notch traversal: 0.705 aims for 15–16.
    startHold = Math.round(Math.max(60, Math.min(120, height * 0.12)) * 0.705);
    travel = Math.round(Math.max(420, Math.min(1200, height * 0.9)) * 0.705);
    endHold = Math.round(Math.max(240, Math.min(800, height * 0.6)) * 0.705);
    track.style.height = motion && !state.completed ? `${height + startHold + travel + endHold}px` : '';
    const nextTier = selectTier();
    if (tier !== nextTier) {
      if (cache) { cache.dispose(); cache = null; }
      tier = nextTier; lastTarget = -1;
    }
    current = -1;
    startupShown = -1;
    Object.assign(state, { tier, requiredSourceWidth: requiredSourceWidth(), quality: responsiveQuality ? 'responsive' : 'original' });
    const fallbackIndex = motion && !state.completed ? 0 : lastFrame;
    fallback.src = frames.desktop[fallbackIndex];
    if (mobileSource) mobileSource.srcset = frames.mobile[fallbackIndex];
    if (!motion) {
      media.classList.remove('is-ready');
      if (cache) { cache.dispose(); cache = null; }
      lastTarget = -1;
      state.ready = true;
      state.displayIndex = lastFrame;
    }
    positionCallouts();
    showCallouts(!motion || (state.completed && current === lastFrame));
    schedule();
  }
  function observeCompletion() {
    if (state.completed || window.sm62CanLatchChapter?.(track) === false) return;
    const boundary = track.getBoundingClientRect().bottom + scrollY - section.getBoundingClientRect().height;
    if (scrollY <= boundary) return;
    state.completed = true;
    releaseWarm();
    cache?.retainOnly(lastFrame);
    if (!layerMode || !layerAssets || !active() || portrait.matches) {
      fallback.src = frames.desktop[lastFrame];
      if (mobileSource) mobileSource.srcset = frames.mobile[lastFrame];
    }
    if (current !== lastFrame) media.classList.remove('is-ready');
  }
  addEventListener('sm62-before-collapse', observeCompletion);
  function paint(time) {
    raf = 0;
    if (disposed) return;
    const motion = active();
    const rect = track.getBoundingClientRect();
    const distance = -rect.top;
    // Native sticky release, after the entire final-pose hold. Observing a
    // restored/deep-linked position beyond it also completes this document.
    state.releaseBoundary = rect.bottom + scrollY - section.getBoundingClientRect().height;
    observeCompletion();
    if (state.completed) window.sm62CollapseRunway(track);
    track.dataset.completed = String(state.completed);
    const progress = state.completed ? 1 : motion ? Math.max(0, Math.min(1, (distance - startHold) / travel)) : 1;
    const elapsed = previousTime ? Math.min(48, time - previousTime) : 16.7;
    previousTime = time;
    if (renderProgress === null || !motion || state.completed) renderProgress = progress;
    else renderProgress += (progress - renderProgress) * (1 - Math.exp(-elapsed / 65));
    if (Math.abs(progress - renderProgress) < 0.0005) renderProgress = progress;
    const desired = Math.round(renderProgress * lastFrame);
    Object.assign(state, {
      targetIndex: Math.round(progress * lastFrame), renderIndex: desired, renderProgress,
      progress, mode: motion ? 'scroll' : mobilePoster() ? 'static-mobile' : reduced.matches ? 'static-reduced' : 'static-short-viewport',
      startHold, endHold, travel, scrollBudget: motion ? startHold + travel + endHold : 0,
      reduced: reduced.matches
    });
    const showLayers = layerMode && motion && !portrait.matches && !layerFailed;
    if (layerDeck && !showLayers) layerDeck.classList.remove('is-visible');
    const intersectsViewport = fullWarm && rect.bottom > 0 && rect.top < innerHeight;
    if (!motion || (!near && !intersectsViewport && !(showLayers && state.completed && layerAssets))) {
      showCallouts(!motion || (state.completed && state.displayIndex === lastFrame));
      return;
    }
    if (showLayers) {
      if (layerAssets) {
        // The brief contact range uses one baked image per pose. It starts
        // with the exact closed render, then matches the moving layer deck.
        const contact = desired < contactEnd ? desired : -1;
        if (shownContact !== contact) {
          contactFrames[shownContact]?.classList.remove('is-current');
          contactFrames[contact]?.classList.add('is-current');
          layerStack.classList.toggle('is-covered', contact >= 0);
          shownContact = contact;
        }
        const p = renderProgress, u = (p - .9375) / .0625;
        const t = p <= .9375 ? 1.005 * p / .9375 : 1 + .005 * (1 - u * u * (3 - 2 * u));
        if (contact < 0 && layerDeck.dataset.pose !== String(p)) {
          for (const {image,layer} of layerAssets) image.style.transform = `translate3d(${layer.dx*t/layer.w*100}%,${layer.dy*t/layer.h*100}%,0)`;
          layerDeck.dataset.pose = String(p);
          state.layerDraws = (state.layerDraws || 0) + 1;
        }
        if (!layerDeck.classList.contains('is-visible')) layerDeck.classList.add('is-visible');
        state.ready = true;
        state.displayIndex = desired;
        if (section.dataset.frame !== String(desired)) section.dataset.frame = String(desired);
        showCallouts(progress === 1 && desired === lastFrame);
        startupAtlas = null; startupShown = -1;
      } else {
        loadStartupAtlas();
        paintStartup(desired);
        showCallouts(progress === 1 && state.displayIndex === lastFrame);
      }
      if (renderProgress !== progress) schedule();
      return;
    }
    if (videoRequested) {
      paintVideo(desired);
      if (renderProgress !== progress) schedule();
      return;
    }
    if (warmRequested) prepareWarm();
    // Use each prepared pose immediately; the tail of the batch must not
    // delay the first movement after a hard reload.
    const warmActive = !state.completed && warm && (fullWarm || desired > 0 && desired < lastFrame);
    let preparedPose = warmActive && warm.bitmaps.has(desired) ? desired : undefined;
    if ((unifiedWarm || fullWarm) && warmActive && preparedPose === undefined) {
      const stopAt = Math.max(0, current);
      for (let i = desired; i !== stopAt; i += Math.sign(stopAt - desired)) {
        if (warm.bitmaps.has(i)) { preparedPose = i; break; }
      }
    }
    const resident = preparedPose !== undefined ? warm.bitmaps : null;
    initCache();
    const requestTarget = legacyScheduler || unifiedWarm && warm ? desired : state.targetIndex;
    if (!resident && !(fullWarm && warm) && !(unifiedWarm && warmActive) && lastTarget !== requestTarget) { lastTarget = requestTarget; cache.setTarget(requestTarget, unifiedWarm && warm ? 0 : 3); }
    // Use decoded poses that advance toward the requested frame. Waiting for
    // only the exact moving target can starve drawing while the wheel is active.
    const available = [...cache.cache.keys()].filter((index) => state.completed ? index === lastFrame : current < 0 ? index === desired :
      desired >= current ? index >= current && index <= desired : index <= current && index >= desired);
    const actual = resident ? preparedPose : (unifiedWarm && warmActive ? undefined : available.sort((a, b) => Math.abs(a - desired) - Math.abs(b - desired))[0]);
    if (actual !== undefined) {
      const bitmap = resident ? resident.get(actual) : cache.get(actual);
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(devicePixelRatio || 1, 1.5);
      const width = Math.max(1, Math.round(rect.width * dpr));
      const height = Math.max(1, Math.round(rect.height * dpr));
      const resized = canvas.width !== width || canvas.height !== height;
      if (resized || current !== actual || state.residentDraw !== Boolean(resident)) {
        if (resized) { canvas.width = width; canvas.height = height; }
        const sampledWidth = portrait.matches ? bitmap.width * 0.625 : bitmap.width;
        const cropped = resident && !(fullWarm && (actual === 0 || actual === lastFrame));
        const scale = cropped ? Math.min(width / warmCrop.fullWidth, height / warmCrop.fullHeight) : Math.min(width / sampledWidth, height / bitmap.height);
        const drawnWidth = sampledWidth * scale, drawnHeight = bitmap.height * scale;
        ctx.clearRect(0, 0, width, height);
        ctx.drawImage(bitmap, 0, 0, sampledWidth, bitmap.height, 0, -height / 45, drawnWidth, drawnHeight);
        current = actual;
        if (!resident) cache.markDisplayed(actual);
        state.residentDraw = Boolean(resident);
        media.classList.add('is-ready');
        section.dataset.frame = String(actual);
        state.frameUpdates = (state.frameUpdates || 0) + 1;
        state.drawX = 0;
      }
      Object.assign(state, { ready: true, displayIndex: actual, decoded: cache.cache.size,
        inflight: cache.inflight.size, peakDecoded: cache.peak, sourceWidth: bitmap.width, sourceHeight: bitmap.height });
    }
    showCallouts(progress === 1 && current === lastFrame);
    if (renderProgress !== progress) schedule();
  }
  function schedule() {
    if (!raf && !disposed) raf = requestAnimationFrame(paint);
  }
  const observer = new IntersectionObserver((entries) => {
    near = entries[0].isIntersecting;
    if (!near) { renderProgress = null; previousTime = 0; }
    schedule();
  }, { rootMargin: '1000px' });
  observer.observe(track);
  if (warmRequested && !fullWarm) new IntersectionObserver(([entry]) => {
    warmNear = entry.isIntersecting;
    if (warmNear) prepareWarm();
    else releaseWarm();
  }, {rootMargin: '3000px 0px 1700px 0px'}).observe(track);
  addEventListener('scroll', schedule, { passive: true });
  addEventListener('resize', layout, { passive: true });
  portrait.addEventListener('change', layout);
  let dprQuery;
  function watchDpr() {
    dprQuery?.removeEventListener('change', dprChanged);
    dprQuery = matchMedia(`(resolution: ${devicePixelRatio}dppx)`);
    dprQuery.addEventListener('change', dprChanged);
  }
  function dprChanged() { watchDpr(); layout(); }
  watchDpr();
  reduced.addEventListener('change', layout);
  fallback.addEventListener('load', positionCallouts);
  document.fonts?.ready.then(positionCallouts);
  addEventListener('pagehide', () => {
    disposed = true; cancelAnimationFrame(raf); raf = 0;
    releaseWarm();
    if (cache) { cache.dispose(); cache = null; }
    lastTarget = -1; current = -1;
  });
  addEventListener('pageshow', () => { disposed = false; layout(); });
  layout();
  if (fullWarm) prepareWarm();
})();
