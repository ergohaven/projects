(() => {
  'use strict';
  if (new URLSearchParams(location.search).get('title-fonts') !== '1') return;
  const root = document.documentElement;
  const group = document.querySelector('.sm62-title-comparison');
  const title = document.getElementById('product-title');
  if (!group || !title) return;
  const variants = [...group.querySelectorAll('.sm62-title-variant')];
  const context = document.createElement('canvas').getContext('2d');
  if (!context) return;
  let frame = 0;
  const layout = () => {
    root.removeAttribute('data-sm62-title-review');
    const original = getComputedStyle(title);
    const size = original.fontSize;
    const color = original.color;
    const family = original.fontFamily;
    const weight = original.fontWeight;
    group.style.setProperty('--sm62-review-title-size', size);
    group.style.setProperty('--sm62-review-title-color', color);
    context.font = `${weight} 100px ${family}`;
    const capHeight = context.measureText('SPACE MISSION').actualBoundingBoxAscent;
    variants.forEach(row => {
      const digits = row.querySelector('[data-digit-font]');
      context.font = `600 100px "SM62 digits ${digits.dataset.digitFont}"`;
      const ascent = context.measureText('62').actualBoundingBoxAscent;
      digits.style.setProperty('--digit-scale', String(capHeight / ascent));
      row.hidden = false;
    });
    root.dataset.sm62TitleReview = 'v01';
    frame = 0;
  };
  const ready = Promise.all(variants.map(row => document.fonts.load(`600 100px "SM62 digits ${row.querySelector('[data-digit-font]').dataset.digitFont}"`, '62')));
  Promise.all([document.fonts.ready, ready]).then(layout).catch(error => console.error('SM62 title review:', error));
  window.addEventListener('resize', () => { if (!frame) frame = requestAnimationFrame(layout); }, { passive: true });
})();
