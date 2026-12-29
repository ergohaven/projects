(() => {
  'use strict';

  const stage = document.querySelector('.sm62-layout__stage');
  if (!stage || typeof Element.prototype.animate !== 'function') return;

  const panels = [...stage.querySelectorAll('[data-key-layout-layer-panel]')];
  const motion = (window.sm62ReducedMotion ?? window.matchMedia('(prefers-reduced-motion: reduce)'));
  const running = new Set();
  let active = panels.find((panel) => !panel.hidden);

  const stop = () => {
    [...running].forEach((animation) => animation.cancel());
    running.clear();
  };

  const play = (element, frames, timing) => {
    if (!element) return;
    const animation = element.animate(frames, timing);
    running.add(animation);
    const release = () => running.delete(animation);
    animation.onfinish = release;
    animation.oncancel = release;
  };

  const signal = (panel) => {
    stop();
    if (motion.matches || document.hidden) return;

    // Read the whole diagram before starting any animations. The wave travels
    // from the inward-facing columns toward the outer edges of both halves.
    const keys = [...panel.querySelectorAll('.sm62-key')].map((key) => {
      const face = key.querySelector('.sm62-key__face');
      const half = key.closest('svg');
      const box = half.viewBox.baseVal;
      const x = (face.x.baseVal.value + face.width.baseVal.value / 2 - box.x) / box.width;
      const style = getComputedStyle(face);
      return {
        face,
        glyph: key.querySelector('.sm62-key__glyph'),
        distance: half.dataset.half === 'left' ? 1 - x : x,
        stroke: style.stroke
      };
    });
    const nearest = Math.min(...keys.map((key) => key.distance));
    const span = Math.max(...keys.map((key) => key.distance)) - nearest || 1;
    keys.forEach(({ face, glyph, distance, stroke }) => {
      const delay = (distance - nearest) / span * 100;
      const timing = { duration: 300, delay, easing: 'ease-out', fill: 'backwards' };
      // Color only: a growing SVG stroke makes the key edges look like they move.
      play(face, [
        { stroke },
        { offset: 0.4, stroke: '#E0B85A' },
        { stroke }
      ], timing);
      play(glyph, [
        { opacity: .59 },
        { offset: 0.7, opacity: 1 },
        { opacity: 1 }
      ], timing);
    });
  };

  // Follow the existing tab state rather than creating another selection handler.
  new MutationObserver(() => {
    const next = panels.find((panel) => !panel.hidden);
    if (!next || next === active) return;
    active = next;
    stage.dispatchEvent(new Event('sm62-layout-layer-change', { bubbles: true }));
    signal(next);
  }).observe(stage.querySelector('.key-layout-panels'), {
    attributes: true,
    attributeFilter: ['hidden'],
    subtree: true
  });

  motion.addEventListener('change', () => {
    if (motion.matches) stop();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stop();
  });
})();

(() => {
  'use strict';

  const button = document.querySelector('.sm62-back-to-top');
  if (!button || typeof button.animate !== 'function') return;

  const motion = (window.sm62ReducedMotion ?? window.matchMedia('(prefers-reduced-motion: reduce)'));
  const running = new Set();
  const stop = () => {
    [...running].forEach((animation) => animation.cancel());
    running.clear();
  };
  const play = (element, frames) => {
    if (!element) return;
    const animation = element.animate(frames, {
      duration: 300,
      easing: 'ease-out',
      fill: 'none'
    });
    running.add(animation);
    const release = () => running.delete(animation);
    animation.onfinish = release;
    animation.oncancel = release;
  };

  // Feedback only: the existing handler starts scrolling without waiting.
  button.addEventListener('click', () => {
    stop();
    if (motion.matches || document.hidden) return;

    const style = getComputedStyle(button);
    const border = style.borderColor;
    const shadow = style.boxShadow;
    const ink = style.color;
    play(button, [
      { borderColor: border, boxShadow: shadow },
      {
        offset: 0.4,
        borderColor: `color-mix(in srgb, ${border} 50%, ${ink} 50%)`,
        boxShadow: `0 5px 18px -2px rgba(242,219,149,.2), 0 0 16px 2px color-mix(in srgb, ${ink} 9%, transparent)`
      },
      { borderColor: border, boxShadow: shadow }
    ]);
    play(button.querySelector('svg'), [
      { opacity: 0.59 },
      { offset: 0.7, opacity: 1 },
      { opacity: 1 }
    ]);
  });

  motion.addEventListener('change', () => {
    if (motion.matches) stop();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stop();
  });
})();


(() => {
  'use strict';

  const specs = document.querySelector('#specifications .specs-chapter__groups');
  if (!specs) return;
  const mobile = window.matchMedia('(max-width:980px) and (pointer:coarse)');
  const groups = [...specs.querySelectorAll('.specs-chapter__group')];
  const entries = new Map();
  let openIndex = 0;

  const render = () => {
    specs.classList.toggle('specs-chapter__groups--accordion', mobile.matches);
    groups.forEach((group, index) => {
      const heading = group.querySelector('h3');
      const list = group.querySelector('dl');
      let entry = entries.get(group);
      if (!mobile.matches) {
        if (entry) {
          heading.replaceChildren(...entry.titleNodes);
          entries.delete(group);
        }
        group.classList.remove('is-open');
        list.hidden = false;
        return;
      }
      if (!entry) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'specs-chapter__toggle';
        button.textContent = heading.textContent;
        list.id = `${heading.id}-items`;
        button.setAttribute('aria-controls', list.id);
        entry = { button, titleNodes: [...heading.childNodes] };
        heading.replaceChildren(button);
        entries.set(group, entry);
        button.addEventListener('click', () => {
          openIndex = openIndex === index ? -1 : index;
          render();
        });
      }
      const expanded = openIndex === index;
      group.classList.toggle('is-open', expanded);
      entry.button.setAttribute('aria-expanded', String(expanded));
      list.hidden = !expanded;
    });
  };
  mobile.addEventListener('change', render);
  render();
})();
