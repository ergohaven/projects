(() => {
  'use strict';

  const root = document.documentElement;
  const themeToggle = document.querySelector('[data-theme-toggle]');
  const preference = window.matchMedia('(prefers-color-scheme: dark)');
  const automaticTheme = document.body.classList.contains('product-page--sm62');
  const reducedMotion = (window.sm62ReducedMotion ?? window.matchMedia('(prefers-reduced-motion: reduce)'));
  const themeVideoGroups = Array.from(document.querySelectorAll('[data-theme-video-group]'));
  const adjacentDemos = themeVideoGroups.filter(group => group.matches('[data-entropy-video],[data-portability-video]'));
  const themeVideoPauseTimers = new WeakMap();
  const themeVideoLoadPromises = new WeakMap();
  const themeVideoStates = new WeakMap();

  const storedTheme = () => {
    try {
      const value = localStorage.getItem('ergohaven-projects-theme');
      return value === 'light' || value === 'dark' ? value : null;
    } catch (_) {
      return null;
    }
  };

  const updateThemeButton = () => {
    if (!themeToggle) return;
    const isDark = root.dataset.theme === 'dark';
    themeToggle.setAttribute('aria-pressed', String(isDark));
    themeToggle.setAttribute(
      'aria-label',
      isDark ? themeToggle.dataset.labelLight : themeToggle.dataset.labelDark
    );
  };

  const stateFor = (group) => {
    if (!themeVideoStates.has(group)) {
      themeVideoStates.set(group, {
        nearViewport: false,
        visible: false,
        ratio: 0,
        revision: 0,
        theme: root.dataset.theme,
      });
    }
    return themeVideoStates.get(group);
  };

  const sourceFor = (video) => video.querySelector('source');

  const releaseVideo = (video) => {
    video.pause();
    const source = sourceFor(video);
    if (!source?.hasAttribute('src')) return;
    source.removeAttribute('src');
    themeVideoLoadPromises.delete(video);
    video.load();
  };

  const loadVideo = (video) => {
    const source = sourceFor(video);
    if (!source?.dataset.src) return Promise.resolve();
    if (source.hasAttribute('src')) {
      if (video.readyState >= HTMLMediaElement.HAVE_METADATA) return Promise.resolve();
      if (themeVideoLoadPromises.has(video)) return themeVideoLoadPromises.get(video);
    }

    const pending = new Promise((resolve) => {
      const settle = () => {
        video.removeEventListener('loadedmetadata', settle);
        video.removeEventListener('error', settle);
        themeVideoLoadPromises.delete(video);
        resolve();
      };
      video.addEventListener('loadedmetadata', settle, { once: true });
      video.addEventListener('error', settle, { once: true });
      source.setAttribute('src', source.dataset.src);
      video.load();
    });
    themeVideoLoadPromises.set(video, pending);
    return pending;
  };

  const syncThemeVideoGroup = (group, theme, crossfade = false) => {
    const state = stateFor(group);
    const revision = ++state.revision;
    state.theme = theme;
    const videos = Array.from(group.querySelectorAll('[data-theme-video]'));
    const active = videos.find((video) => video.dataset.themeVideo === theme);
    const outgoing = videos.find((video) => video !== active);
    if (!active) return;
    const shouldPlay = state.visible && !document.hidden && !reducedMotion.matches;
    if (adjacentDemos.includes(group)) {
      group.toggleAttribute('data-video-in-view', shouldPlay);
      if (!shouldPlay) {
        active.controls = false;
        active.pause();
      }
    }

    const previousTimer = themeVideoPauseTimers.get(group);
    if (previousTimer) window.clearTimeout(previousTimer);

    active.setAttribute('aria-hidden', 'false');
    // SM62 Entropy keeps both theme posters out of the first-screen request queue.
    if ((state.nearViewport || state.visible) && active.dataset.poster && !active.hasAttribute('poster')) {
      active.poster = active.dataset.poster;
    }
    videos.filter((video) => video !== active).forEach((video) => {
      video.setAttribute('aria-hidden', 'true');
      video.pause();
    });

    if (reducedMotion.matches || !state.nearViewport) {
      videos.forEach(releaseVideo);
      return;
    }

    const outgoingProgress = outgoing
      && Number.isFinite(outgoing.duration)
      && outgoing.duration > 0
      ? outgoing.currentTime / outgoing.duration
      : null;

    loadVideo(active).then(() => {
      if (state.revision !== revision || state.theme !== theme) return;
      if (
        crossfade
        && outgoingProgress !== null
        && Number.isFinite(active.duration)
        && active.duration > 0
      ) {
        active.currentTime = outgoingProgress * active.duration;
      }
      if (state.visible && !document.hidden && !reducedMotion.matches) {
        active.play().catch(() => {});
      } else {
        active.pause();
      }
    });

    const releaseInactive = () => {
      const currentTheme = stateFor(group).theme;
      videos
        .filter((video) => video.dataset.themeVideo !== currentTheme)
        .forEach(releaseVideo);
    };
    if (crossfade) {
      themeVideoPauseTimers.set(group, window.setTimeout(releaseInactive, 320));
    } else {
      releaseInactive();
    }
  };

  const syncThemeVideos = (theme, crossfade = false) => {
    themeVideoGroups.forEach((group) => syncThemeVideoGroup(group, theme, crossfade));
  };

  const refreshThemeVideos = () => {
    themeVideoGroups.forEach((group) => {
      syncThemeVideoGroup(group, stateFor(group).theme);
    });
  };

  if ('IntersectionObserver' in window) {
    const updateVideoLoadWindow = (entries) => {
      entries.forEach((entry) => {
        const state = stateFor(entry.target);
        state.nearViewport = entry.isIntersecting;
        if (!entry.isIntersecting) state.visible = false;
        syncThemeVideoGroup(entry.target, state.theme);
      });
    };
    const loadObserver = new IntersectionObserver(updateVideoLoadWindow, { rootMargin: '75% 0px' });
    const earlyLoadObserver = new IntersectionObserver(updateVideoLoadWindow, { rootMargin: '150% 0px' });

    const playbackObserver = new IntersectionObserver((entries) => {
      let handoff = false;
      entries.forEach((entry) => {
        const state = stateFor(entry.target);
        if (adjacentDemos.includes(entry.target)) {
          state.ratio = entry.isIntersecting ? entry.intersectionRatio : 0;
          handoff = true;
          return;
        }
        state.visible = entry.isIntersecting && entry.intersectionRatio >= 0.12;
        syncThemeVideoGroup(entry.target, state.theme);
      });
      if (!handoff) return;
      // Hand off decoding to the more visible demo, without resetting either buffer.
      const owner = adjacentDemos.reduce((best, group) => {
        const ratio = stateFor(group).ratio;
        return ratio >= .12 && (!best || ratio > stateFor(best).ratio) ? group : best;
      }, null);
      adjacentDemos.forEach(group => { stateFor(group).visible = group === owner; });
      adjacentDemos.filter(group => group !== owner).forEach(group => syncThemeVideoGroup(group, stateFor(group).theme));
      if (owner) syncThemeVideoGroup(owner, stateFor(owner).theme);
    }, { threshold: [0, .12, .25, .38, .5, .62, .75, .88] });

    themeVideoGroups.forEach((group) => {
      (group.hasAttribute('data-portability-video') ? earlyLoadObserver : loadObserver).observe(group);
      playbackObserver.observe(group);
    });
  } else {
    themeVideoGroups.forEach((group) => {
      const state = stateFor(group);
      state.nearViewport = true;
      state.visible = true;
    });
  }

  const setTheme = (theme, persist = false) => {
    const changed = root.dataset.theme !== theme;
    root.dataset.theme = theme;
    syncThemeVideos(theme, changed);
    updateThemeButton();
    if (!persist) return;
    try {
      localStorage.setItem('ergohaven-projects-theme', theme);
    } catch (_) {
      // Theme switching still works when storage is unavailable.
    }
  };

  updateThemeButton();
  syncThemeVideos(root.dataset.theme);
  themeToggle?.addEventListener('click', () => {
    setTheme(root.dataset.theme === 'dark' ? 'light' : 'dark', true);
  });
  preference.addEventListener?.('change', (event) => {
    if (automaticTheme || !storedTheme()) setTheme(event.matches ? 'dark' : 'light');
  });
  reducedMotion.addEventListener?.('change', refreshThemeVideos);
  document.addEventListener('visibilitychange', refreshThemeVideos);
})();

(() => {
  'use strict';

  const scrollCue = document.querySelector('[data-phenom-scroll-cue]');
  const backToTop = document.querySelector('[data-phenom-back-to-top]');
  if (!scrollCue && !backToTop) return;

  const reducedMotion = (window.sm62ReducedMotion ?? window.matchMedia('(prefers-reduced-motion: reduce)'));
  let frame = 0;

  const scrollBehavior = () => reducedMotion.matches ? 'auto' : 'smooth';

  scrollCue?.addEventListener('click', (event) => {
    const target = document.querySelector(scrollCue.getAttribute('href'));
    if (!target) return;
    event.preventDefault();
    target.scrollIntoView({ behavior: scrollBehavior(), block: 'start' });
  });

  backToTop?.addEventListener('click', (event) => {
    event.preventDefault();
    window.scrollTo({ top: 0, behavior: scrollBehavior() });
  });

  const updateBackToTop = () => {
    frame = 0;
    if (!backToTop) return;
    const scrollableHeight = Math.max(
      0,
      document.documentElement.scrollHeight - window.innerHeight
    );
    const revealAfter = scrollableHeight / 3;
    const visible = window.scrollY > revealAfter;
    backToTop.classList.toggle('is-visible', visible);
    backToTop.setAttribute('aria-hidden', String(!visible));
    backToTop.tabIndex = visible ? 0 : -1;
  };

  const requestUpdate = () => {
    if (!frame) frame = window.requestAnimationFrame(updateBackToTop);
  };

  window.addEventListener('scroll', requestUpdate, { passive: true });
  window.addEventListener('resize', requestUpdate, { passive: true });
  updateBackToTop();
})();

// Proximity snap can leave the closing Phenom chapter half-visible when
// returning from the short footer. Complete that one upward transition only;
// keep normal scrolling through the rest of the page and into the footer.
(() => {
  'use strict';

  const closingChapter = document.querySelector('body.product-page--phenom #phenom-cta');
  if (!closingChapter) return;
  // Native phone scrolling must not snap using its scaled 2000px viewport.
  if (document.documentElement.classList.contains('phenom-handheld-desktop') || window.matchMedia('(pointer: coarse)').matches) return;

  const desktop = window.matchMedia('(min-width: 960px)');
  const reducedMotion = (window.sm62ReducedMotion ?? window.matchMedia('(prefers-reduced-motion: reduce)'));
  let startY = window.scrollY;
  let lastY = startY;
  let direction = 0;
  let scrolling = false;
  let settleTimer = 0;

  const settle = () => {
    const chapterTop = closingChapter.getBoundingClientRect().top;
    const chapterY = chapterTop + window.scrollY;
    const cameFromFooter = startY > chapterY + 4;
    const movedUp = direction < 0;
    scrolling = false;
    startY = window.scrollY;
    direction = 0;

    if (
      desktop.matches
      && cameFromFooter
      && movedUp
      && chapterTop > 4
      && chapterTop < window.innerHeight * 0.6
    ) {
      closingChapter.scrollIntoView({
        behavior: reducedMotion.matches ? 'instant' : 'smooth',
        block: 'start',
      });
    }
  };

  window.addEventListener('scroll', () => {
    const nextY = window.scrollY;
    if (!scrolling) {
      startY = lastY;
      scrolling = true;
    }
    direction = Math.sign(nextY - lastY) || direction;
    lastY = nextY;
    if (!('onscrollend' in window)) {
      window.clearTimeout(settleTimer);
      settleTimer = window.setTimeout(settle, 140);
    }
  }, { passive: true });

  if ('onscrollend' in window) window.addEventListener('scrollend', settle);
})();

(() => {
  'use strict';

  const reducedMotion = (window.sm62ReducedMotion ?? window.matchMedia('(prefers-reduced-motion: reduce)'));
  const transitionStates = new WeakMap();
  const smoothLayouts = document.body.matches('.product-page--phenom, .product-page--k04');

  const settleLayoutTransition = (container, state, visible) => {
    state.animations.forEach((animation) => animation.cancel());
    state.items.forEach((item) => {
      item.hidden = item !== visible;
      item.classList.remove('is-layout-entering', 'is-layout-leaving');
      item.removeAttribute('aria-hidden');
    });
    container.classList.remove('is-layout-transitioning');
    transitionStates.delete(container);
  };

  const switchLayoutView = (container, items, target) => {
    const interrupted = transitionStates.get(container);
    const current = interrupted?.target || items.find((item) => !item.hidden);

    if (interrupted) settleLayoutTransition(container, interrupted, current);
    if (current === target) return;

    if (
      !current
      || reducedMotion.matches
      || typeof current.animate !== 'function'
      || !smoothLayouts
    ) {
      items.forEach((item) => { item.hidden = item !== target; });
      return;
    }

    target.hidden = false;
    current.setAttribute('aria-hidden', 'true');
    target.setAttribute('aria-hidden', 'false');
    current.classList.add('is-layout-leaving');
    target.classList.add('is-layout-entering');
    container.classList.add('is-layout-transitioning');

    const animations = [
      current.animate(
        [{ opacity: 1 }, { opacity: 0 }],
        { duration: 90, easing: 'ease-out', fill: 'forwards' }
      ),
      target.animate(
        [{ opacity: 0.72 }, { opacity: 1 }],
        { duration: 140, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'both' }
      )
    ];
    const state = { animations, items, target };
    transitionStates.set(container, state);

    Promise.allSettled(animations.map((animation) => animation.finished)).then(() => {
      if (transitionStates.get(container) === state) {
        settleLayoutTransition(container, state, target);
      }
    });
  };

  const prewarmLayoutImages = (root) => {
    root.querySelectorAll('.key-layout-diagram img').forEach((image) => {
      image.loading = 'eager';
      image.decode?.().catch(() => {});
    });
  };

  document.querySelectorAll('[data-key-layout]').forEach((root) => {
    const modelControls = Array.from(
      root.querySelectorAll('[data-key-layout-model-control]')
    );
    const modelStages = Array.from(root.querySelectorAll('[data-key-layout-model-view]'));

    const activateLayer = (stage, tab, moveFocus = false) => {
      const target = tab.dataset.keyLayoutLayerTarget;
      const tabs = Array.from(stage.querySelectorAll('[data-key-layout-layer-target]'));
      const panels = Array.from(stage.querySelectorAll('[data-key-layout-layer-panel]'));

      tabs.forEach((candidate) => {
        const active = candidate === tab;
        candidate.classList.toggle('is-active', active);
        candidate.setAttribute('aria-selected', String(active));
        candidate.tabIndex = active ? 0 : -1;
      });

      const targetPanel = panels.find((panel) => panel.dataset.keyLayoutLayerPanel === target);
      if (targetPanel) switchLayoutView(stage.querySelector('.key-layout-panels'), panels, targetPanel);

      // Avoid scrolling overflow-hidden ancestors of K04's fixed scene.
      if (!root.classList.contains('k04-vector-explorer')) {
        tab.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      }
      if (moveFocus) tab.focus({ preventScroll: root.classList.contains('k04-vector-explorer') });
    };

    const activateModel = (control) => {
      const target = control.dataset.keyLayoutModelControl;
      const targetStage = modelStages.find((stage) => stage.dataset.keyLayoutModelView === target);
      const stageContainer = root.querySelector('.key-layout-model-stages');
      if (stageContainer && targetStage) switchLayoutView(stageContainer, modelStages, targetStage);
    };

    if (
      smoothLayouts
      && 'IntersectionObserver' in window
    ) {
      const observer = new IntersectionObserver((entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        prewarmLayoutImages(root);
        observer.disconnect();
      }, { rootMargin: '100% 0px' });
      observer.observe(root);
    } else if (smoothLayouts) {
      prewarmLayoutImages(root);
    }

    modelControls.forEach((control) => {
      control.addEventListener('change', () => {
        if (control.checked) activateModel(control);
      });
    });

    modelStages.forEach((stage) => {
      const tabs = Array.from(stage.querySelectorAll('[data-key-layout-layer-target]'));

      tabs.forEach((tab, index) => {
        tab.addEventListener('click', () => activateLayer(stage, tab));
        tab.addEventListener('keydown', (event) => {
          let nextIndex = null;

          if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
            nextIndex = (index + 1) % tabs.length;
          } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
            nextIndex = (index - 1 + tabs.length) % tabs.length;
          } else if (event.key === 'Home') {
            nextIndex = 0;
          } else if (event.key === 'End') {
            nextIndex = tabs.length - 1;
          }

          if (nextIndex === null) return;
          event.preventDefault();
          activateLayer(stage, tabs[nextIndex], true);
        });
      });
    });
  });
  // Chapter 07 remains the positioning reference, including its intrinsic width.
  const fingerCopy = document.querySelector('#phenom-finger-geometry .visual-chapter__copy');
  const keycapsTitle = document.querySelector('#phenom-keycaps-switches h2');
  if (fingerCopy && keycapsTitle) {
    const alignFingerCopy = () => {
      const reference = keycapsTitle.getBoundingClientRect();
      const gutter = parseFloat(getComputedStyle(document.documentElement).fontSize) * 1.25;
      fingerCopy.style.setProperty('--photo-copy-width', `${reference.width}px`);
      fingerCopy.style.setProperty('--photo-heading-room', `${Math.max(reference.width, window.innerWidth - reference.left - gutter)}px`);
    };
    const copyObserver = new ResizeObserver(alignFingerCopy);
    copyObserver.observe(keycapsTitle);
    window.addEventListener('resize', alignFingerCopy, { passive: true });
    document.fonts.ready.then(alignFingerCopy);
    alignFingerCopy();
  }
})();
