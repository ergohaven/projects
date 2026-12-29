/* Entropy: a broken grid with traveling light waves and a fading pointer trace. */
(() => {
  const section = document.querySelector('#software.sm62-entropy');
  const host = section?.querySelector('.sm62-entropy__field');
  if (!host) return;
  const canvases = [...host.querySelectorAll('canvas')];
  const [base, trace] = canvases.map(canvas => canvas.getContext('2d'));
  if (!base || !trace) return;
  const reduced = (window.sm62ReducedMotion ?? matchMedia('(prefers-reduced-motion: reduce)'));
  const active = new Map(), index = new Map();
  const copy = section.querySelector('.sm62-entropy__copy');
  const life = 1150, waveLife = 5200;
  let width, height, step, ink, dpr, pointer, previous, frame = 0;
  let visible = false, timer = 0, wave = null, sweep = 0;
  const clear = () => {
    cancelAnimationFrame(frame); frame = 0;
    clearTimeout(timer); timer = 0; wave = null;
    pointer = previous = null; active.clear();
    trace.clearRect(0, 0, width || 0, height || 0);
  };
  const gaussian = (x, y, cx, cy, sx, sy) => Math.exp(-.5 * (((x - cx) / sx) ** 2 + ((y - cy) / sy) ** 2));
  const noise = (i, j, k) => {
    const n = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453;
    return n - Math.floor(n);
  };
  function paint(ctx, line, alpha) {
    ctx.globalAlpha = alpha;
    const a = line.vertical ? 'y' : 'x', b = line.vertical ? 'x' : 'y';
    const cross = Math.round(line[b] * dpr) / dpr;
    const start = line[a] + line.start;
    if (line.vertical) ctx.fillRect(cross, start, 1 / dpr, line.length);
    else ctx.fillRect(start, cross, line.length, 1 / dpr);
  }
  function build() {
    clear(); index.clear();
    const css = getComputedStyle(host);
    width = host.clientWidth; height = host.clientHeight;
    if (!width || !height) return;
    step = parseFloat(css.getPropertyValue('--entropy-grid-step')) || 44;
    ink = css.color;
    dpr = Math.min(2, window.devicePixelRatio || 1);
    for (const canvas of canvases) { canvas.width = Math.ceil(width * dpr); canvas.height = Math.ceil(height * dpr); }
    for (const ctx of [base, trace]) { ctx.setTransform(dpr,0,0,dpr,0,0); ctx.fillStyle = ink; }
    for (let j = 0; j * step < height; j++) for (let i = 0; i * step < width; i++) {
      const x = i * step, y = j * step;
      const u = x / width, v = y / height;
      const weight = Math.min(1, .9 * gaussian(u,v,.79,.07,.19,.15) + .75 * gaussian(u,v,.24,.89,.24,.14) + .45 * gaussian(u,v,.94,.71,.13,.23));
      const cell = [];
      for (let k = 0; k < 2; k++) {
        const n = noise(i,j,k);
        if (n < .18 - weight * .12) continue;
        const line = {x,y,vertical:k===1,start:1,length:step-2,weight};
        if (n < .37) { line.start += step * .14; line.length *= .66; }
        cell.push(line);
        paint(base,line,(.016 + weight * .065) * (.44 + n * .56));
      }
      if (cell.length) index.set(`${i}:${j}`, cell);
    }
    scheduleWave();
  }
  function scheduleWave() {
    if (timer || wave || !step || !visible || document.hidden || reduced.matches) return;
    timer = setTimeout(startWave, sweep ? 950 : 320);
  }
  function startWave() {
    timer = 0;
    if (!visible || document.hidden || reduced.matches) return;
    const box = host.getBoundingClientRect();
    const text = copy?.getBoundingClientRect();
    const reverse = sweep++ % 2 !== 0;
    const lines = [];
    for (const cell of index.values()) for (const line of cell) {
      const middle = line.start + line.length/2;
      const x = line.x + (line.vertical ? 0 : middle), y = line.y + (line.vertical ? middle : 0);
      const u = reverse ? 1-x/width : x/width, v = y/height;
      // One curved front, followed by a softer echo, both crossing the chapter.
      const arrival = u + .20*(v-.5) + .09*Math.sin(v*Math.PI*2.35);
      const distance = text ? Math.hypot(Math.max(0,text.left-box.left-x,x-(text.right-box.left)),Math.max(0,text.top-box.top-y,y-(text.bottom-box.top))) : step;
      const power = (2/3) * (.14 + .065*line.weight) * (.42 + .58*Math.min(1,distance/step));
      lines.push({line,arrival,power});
    }
    wave = {time:performance.now(),lines};
    if (!frame) frame = requestAnimationFrame(render);
  }
  function crest(distance,width) {
    const weight = 1 - (distance/width)**2;
    return weight > 0 ? weight**2 : 0;
  }
  function deposit(x,y,now,copyBox) {
    const i = Math.floor(x/step), j = Math.floor(y/step);
    for (let yy = j-4; yy <= j+3; yy++) for (let xx = i-4; xx <= i+3; xx++) {
      for (const line of index.get(`${xx}:${yy}`) || []) {
        const primary = line.vertical ? y - line.y : x - line.x;
        const across = line.vertical ? x - line.x : y - line.y;
        const along = primary - Math.max(line.start, Math.min(line.start+line.length,primary));
        const dx = line.vertical ? across : along, dy = line.vertical ? along : across;
        // Tilted, uneven lobes soften the outline without drawing a filled spot.
        const u = (.87 * dx + .49 * dy) / (step * 2.1);
        const v = (-.49 * dx + .87 * dy) / (step * 1.32);
        const angle = Math.atan2(v,u);
        const edge = 1 + .22 * Math.cos(3*angle+.7) + .13 * Math.sin(2*angle-.4);
        const reach = 1 - Math.hypot(u,v) / edge;
        if (reach <= 0) continue;
        const mid = line.start + line.length/2;
        const mx = line.x + (line.vertical ? 0 : mid), my = line.y + (line.vertical ? mid : 0);
        const clearance = copyBox ? Math.hypot(Math.max(0,copyBox.left-mx,mx-copyBox.right),Math.max(0,copyBox.top-my,my-copyBox.bottom)) : step;
        // Keep the same reach; quieten the lines behind the copy and feather its edges.
        const power = (.20 + line.weight * .04) * (.5 + .5*Math.min(1,clearance/step)) * reach**1.1;
        const old = active.get(line);
        if (!old || power > old.power * Math.max(0,1-(now-old.time)/life)**2) active.set(line,{time:now,power});
      }
    }
  }
  function render(now) {
    frame = 0;
    if (pointer && step) {
      const box = host.getBoundingClientRect();
      const x = pointer.x - box.left, y = pointer.y - box.top;
      if (x >= 0 && x < width && y >= 0 && y < height) {
        const distance = previous ? Math.hypot(x-previous.x,y-previous.y) : 0;
        if (!previous || distance >= 3) {
          const count = previous && distance < 360 ? Math.ceil(distance/14) : 1;
          const text = copy?.getBoundingClientRect();
          const copyBox = text && {left:text.left-box.left,right:text.right-box.left,top:text.top-box.top,bottom:text.bottom-box.top};
          for (let n = 1; n <= count; n++) {
            const t = n/count;
            deposit(count === 1 ? x : previous.x+(x-previous.x)*t,count === 1 ? y : previous.y+(y-previous.y)*t,now,copyBox);
          }
          previous = {x,y};
        }
      }
      pointer = null;
    }
    trace.clearRect(0,0,width,height);
    for (const [line,{time,power}] of active) {
      const left = 1-(now-time)/life;
      if (left <= 0) active.delete(line);
      else if (!wave) paint(trace,line,power*left**2);
    }
    if (wave) {
      const phase = (now-wave.time)/waveLife;
      const front = -.33 + 1.87*phase;
      for (const {line,arrival,power} of wave.lines) {
        const distance = front-arrival;
        const ambient = power * Math.max(crest(distance,.16),.58*crest(distance-.24,.13));
        const touch = active.get(line);
        const cursor = touch ? touch.power * (1-(now-touch.time)/life)**2 : 0;
        if (ambient || cursor) paint(trace,line,Math.max(ambient,cursor));
      }
      if (phase >= 1) { wave = null; scheduleWave(); }
    }
    if (!active.size) previous = null;
    if (active.size || wave) frame = requestAnimationFrame(render);
  }
  const track = e => {
    if (e.pointerType !== 'mouse' || reduced.matches || document.hidden) return;
    pointer = {x:e.clientX,y:e.clientY};
    if (!frame) frame = requestAnimationFrame(render);
  };
  section.addEventListener('pointerenter', track, {passive:true});
  section.addEventListener('pointermove', track, {capture:true,passive:true});
  section.addEventListener('pointerleave', () => { pointer = previous = null; });
  window.addEventListener('scroll', () => { pointer = previous = null; }, {passive:true});
  window.addEventListener('blur', clear);
  window.addEventListener('focus', scheduleWave);
  document.addEventListener('visibilitychange', () => { if (document.hidden) clear(); else scheduleWave(); });
  reduced.addEventListener('change', () => { clear(); scheduleWave(); });
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) scheduleWave(); else { clear(); sweep = 0; }
  },{threshold:.15}).observe(host);
  new ResizeObserver(build).observe(host);
  new MutationObserver(build).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
  build();
})();
