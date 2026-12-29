(() => {
  'use strict';
  const canvas = document.querySelector('#layout .sm62-layout__starfield');
  const ctx = canvas?.getContext('2d');
  if (!ctx) return;
  const section = canvas.parentElement;
  const wide = matchMedia('(min-width:1100px) and (min-aspect-ratio:4/3)');
  const reduce = (window.sm62ReducedMotion ?? matchMedia('(prefers-reduced-motion: reduce)'));
  const random = (i, salt) => {
    const n = Math.sin(i * 164.73 + salt * 29.17) * 43758.5453;
    return n - Math.floor(n);
  };
  const smooth = (lo, hi, x) => {
    const t = Math.max(0, Math.min(1, (x - lo) / (hi - lo)));
    return t * t * (3 - 2 * t);
  };
  const stars = Array.from({length: 152}, (_, i) => {
    const side = i % 2 ? 1 : -1;
    const vertical = i % 4 < 2 ? -1 : 1;
    const angle = .62 + random(i, 2) * .78;
    return {
      dx: side * Math.min(1, 1 / angle), dy: vertical * Math.min(1, angle),
      phase: random(i, 3), speed: .18 + random(i, 4) * .17,
      near: random(i, 5), strength: .34 + random(i, 6) * .66,
      tint: random(i, 7) > .84
    };
  });
  let visible = false, frame = 0, last = null, elapsed = 0;
  let lastScroll = window.scrollY, thrust = 0, layerPulseUntil = 0;
  let w = 1, h = 1, unit = 1, density = 1, dark = false;
  const draw = (t, still) => {
    ctx.clearRect(0, 0, w, h);
    for (const s of stars) {
      const p = (s.phase + t * s.speed) % 1;
      // Perspective projection: stars cover more distance each frame near the viewer.
      const distance = .29 + 1.03 * p ** 1.9;
      const nx = s.dx * distance, ny = s.dy * distance;
      const edgeX = Math.abs(nx), edgeY = Math.abs(ny);
      // Fade in through the vacant corners, never over the diagram or copy.
      const gate = smooth(.40, .65, edgeX) * smooth(ny < 0 ? .43 : .39, .66, edgeY);
      const alpha = gate * (1 - smooth(.94, 1.08, Math.max(edgeX, edgeY))) * s.strength;
      if (alpha < .018) continue;
      const x = w * (.5 + nx * .5), y = h * (.5 + ny * .5);
      const ink = dark ? (s.tint ? '215 197 160' : '226 222 214') : (s.tint ? '91 63 29' : '42 40 38');
      const power = Math.min(1,alpha * (dark ? .92 : 1.24));
      const tail = (4 + 80 * s.near ** 2 * p ** 2) * unit * (.24 + .76 * thrust);
      const vx = s.dx * w, vy = s.dy * h, norm = Math.hypot(vx, vy);
      if (!still && tail > 3) {
        const x0 = x - vx / norm * tail, y0 = y - vy / norm * tail;
        const trail = ctx.createLinearGradient(x0, y0, x, y);
        trail.addColorStop(0, `rgb(${ink} / 0)`);
        trail.addColorStop(.58, `rgb(${ink} / ${power * .31})`);
        trail.addColorStop(1, `rgb(${ink} / ${power * .88})`);
        ctx.strokeStyle = trail;
        ctx.lineWidth = (.62 + s.near * .69) * unit * (dark ? 1 : 1.22);
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x, y); ctx.stroke();
      }
      const size = (.92 + s.near * 1.56) * unit * (dark ? 1 : 1.24);
      ctx.fillStyle = `rgb(${ink} / ${power})`;
      ctx.fillRect(x - size / 2, y - size / 2, size, size);
    }
  };
  const resize = () => {
    w = canvas.clientWidth || 1; h = canvas.clientHeight || 1;
    unit = Math.max(.65, Math.min(1.35, w / 1900));
    density = Math.min(window.devicePixelRatio || 1, 1.5, Math.sqrt(3200000 / (w * h)));
    canvas.width = Math.max(1, Math.round(w * density));
    canvas.height = Math.max(1, Math.round(h * density));
    ctx.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
  };
  const tick = now => {
    const dt = last === null ? 0 : (now - last) / 1000;
    const y = window.scrollY;
    if (dt > 0) {
      // Use actual movement, including the end of smooth scrolling. Both
      // directions accelerate the outward flight without intercepting input.
      const scrollThrust = Math.abs(y - lastScroll) / (dt * Math.max(560, h * 1.05));
      const target = Math.min(1, Math.max(scrollThrust, now < layerPulseUntil ? 1 : 0));
      const response = target > thrust ? .065 : .31;
      thrust += (target - thrust) * (1 - Math.exp(-dt / response));
      elapsed += Math.min(.05, dt) * (.075 + 1.62 * thrust);
    }
    lastScroll = y;
    last = now;
    draw(elapsed, false);
    frame = requestAnimationFrame(tick);
  };
  const reconcile = () => {
    if (frame) cancelAnimationFrame(frame);
    frame = 0; last = null; lastScroll = window.scrollY;
    if (!wide.matches || !visible || document.hidden) {
      thrust = 0; layerPulseUntil = 0;
      if (canvas.width !== 1 || canvas.height !== 1) { canvas.width = 1; canvas.height = 1; }
      return;
    }
    dark = document.documentElement.dataset.theme === 'dark';
    resize();
    draw(elapsed, reduce.matches);
    if (!reduce.matches) frame = requestAnimationFrame(tick);
  };
  section.addEventListener('sm62-layout-layer-change', () => {
    if (frame && !reduce.matches && !document.hidden) layerPulseUntil = performance.now() + 230;
  });
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; reconcile(); }).observe(section);
  new ResizeObserver(reconcile).observe(section);
  new MutationObserver(reconcile).observe(document.documentElement, {attributes: true, attributeFilter: ['data-theme']});
  wide.addEventListener('change', reconcile);
  reduce.addEventListener('change', reconcile);
  document.addEventListener('visibilitychange', reconcile);
})();
