// Skunkie, drawn with WebGL from the original rendered artwork (assets/skunkie-atlas.webp).
// The atlas holds a sixteen-view turnaround, so he can turn toward the pointer, spin when
// dragged and do a full turn when he arrives; plus rocket-boot frames. Tap him and he asks what you need.
// Once the hero scrolls away he follows the reader down the edge of the screen on his rocket boots.
// Source for /skunkie.js. Build: node scripts/skunkie/build.mjs (see README).

// Atlas layout: built by skunkworks-academy/portal scripts/build-skunkie-atlas-v4.py
// (the skunkie-atlas-v4-site output: the turnaround and the rocket boots)
const ATLAS = {cols: 8, rows: 3, cell: [400, 640]};
const SETS = {turn: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], rocket: [16, 17, 18, 19]};
const VIEWS_PER_DEGREE = 16 / 360;

const stage = document.querySelector('.skunkie-stage');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const hit = stage?.querySelector('.skunkie-hit');
// Tap Skunkie and he asks what you need, with three places to go. "None of the above"
// shows the next set of three, and after the last set it starts again.
const CHOICE_SETS = [
  {ask: 'Hi! What do you need?', choices: [
    ['A new website', 'websites.html'],
    ['Explore Skunkworks', 'explore.html'],
    ['Talk to someone', 'contact.html'],
  ]},
  {ask: 'No worries. How about these?', choices: [
    ['Automate my admin', 'automation.html'],
    ['Fix my computers and email', 'business-it.html'],
    ['A free tech check-up', 'checkup.html'],
  ]},
  {ask: 'Hmm, maybe one of these?', choices: [
    ['About us', 'about.html'],
    ['Shop the store', 'https://store.skunkworksau.com/'],
    ['Join the team', 'careers/sales.html'],
  ]},
  {ask: 'One more try. Any of these?', choices: [
    ['Custom software', 'custom-software.html'],
    ['I have a question', 'services.html#faq'],
    ['Take the business tech survey', 'forms/business.html'],
  ]},
];
let menu = null, opener = null, anchor = null, openedAt = 0, setIndex = 0;
const closeAsk = () => {
  if (!menu?.classList.contains('is-on')) return;
  menu.classList.remove('is-on');
  opener?.setAttribute('aria-expanded', 'false');
  opener = anchor = null;
};
// beside the tapped Skunkie where there is room, and always on screen
const place = () => {
  const box = anchor.getBoundingClientRect(), m = menu.getBoundingClientRect(), gap = 10;
  let left = box.left + box.width * .62, side = 'right';
  if (left + m.width > innerWidth - gap) { left = box.left - m.width - gap; side = 'left'; }
  left = Math.max(gap, Math.min(innerWidth - m.width - gap, left));
  const top = Math.max(gap, Math.min(innerHeight - m.height - gap, box.top + box.height * .08));
  menu.dataset.side = side;
  menu.style.left = left + 'px';
  menu.style.top = top + 'px';
};
const fill = i => {
  setIndex = i % CHOICE_SETS.length;
  const {ask, choices} = CHOICE_SETS[setIndex];
  menu.querySelector('.skunkie-ask-q').textContent = ask;
  const list = menu.querySelector('ul');
  list.replaceChildren(...choices.map(([label, href]) => {
    const li = document.createElement('li'), a = document.createElement('a');
    a.href = href; a.textContent = label;
    li.append(a);
    return li;
  }));
};
const buildAsk = () => {
  menu = document.createElement('div');
  menu.className = 'skunkie-ask';
  menu.setAttribute('role', 'dialog');
  menu.setAttribute('aria-label', 'Skunkie asks what you need');
  const q = document.createElement('p');
  q.className = 'skunkie-ask-q';
  q.setAttribute('aria-live', 'polite');
  const list = document.createElement('ul');
  const more = document.createElement('button');
  more.type = 'button';
  more.className = 'skunkie-ask-more';
  more.textContent = 'None of the above';
  more.addEventListener('click', () => {
    fill(setIndex + 1);
    menu.classList.remove('is-reroll'); void menu.offsetWidth; menu.classList.add('is-reroll');
    place();
    menu.querySelector('a').focus({preventScroll: true});
  });
  menu.append(q, list, more);
  document.body.append(menu);
  addEventListener('keydown', e => { if (e.key === 'Escape' && menu.classList.contains('is-on')) { const o = opener; closeAsk(); o?.focus?.(); } });
  addEventListener('pointerdown', e => { if (!menu.contains(e.target) && !opener?.contains(e.target)) closeAsk(); });
  addEventListener('scroll', () => { if (Math.abs(scrollY - openedAt) > 40) closeAsk(); }, {passive: true});  // a nudge is fine
  addEventListener('resize', closeAsk);
};
const ask = (el, from = el) => {
  if (!menu) buildAsk();
  if (opener === el && menu.classList.contains('is-on')) { closeAsk(); return; }
  closeAsk();
  opener = el; anchor = from;
  openedAt = scrollY;
  el.setAttribute('aria-expanded', 'true');
  fill(0);  // each time he is tapped, he starts with the first question
  menu.classList.remove('is-reroll');
  menu.style.left = menu.style.top = '0px';
  menu.classList.add('is-on');
  place();
  menu.querySelector('a').focus({preventScroll: true});
};
if (hit) { hit.setAttribute('aria-haspopup', 'dialog'); hit.setAttribute('aria-expanded', 'false'); }
const askHero = () => ask(hit, hit.querySelector('.skunkie-body') || hit);

const VERT = `
attribute vec2 corner;
uniform float tilt, bob, squash;
varying vec2 uv;
void main() {
  uv = corner * .5 + .5;
  // turn the card a little around its vertical axis, with perspective, so it reads as 3D
  float x = corner.x * cos(tilt), z = corner.x * sin(tilt);
  float y = (corner.y + 1.) * squash - 1. + bob;
  gl_Position = vec4(x, y, 0., 1. + z * .28);
}`;
const FRAG = `
precision mediump float;
uniform sampler2D map;
uniform vec4 frameA, frameB;
uniform float blend, shade;
varying vec2 uv;
void main() {
  vec4 a = texture2D(map, frameA.xy + uv * frameA.zw);
  vec4 b = texture2D(map, frameB.xy + uv * frameB.zw);
  vec4 c = mix(a, b, blend);
  c.rgb *= 1. + shade * (uv.x - .5) * .5;  // the side turned toward the light is a touch brighter
  gl_FragColor = c;
}`;

// One WebGL view of Skunkie: a textured card that cross-fades between atlas frames.
class View {
  constructor(canvas, image) {
    this.canvas = canvas;
    const opts = {alpha: true, premultipliedAlpha: true, antialias: true, powerPreference: 'low-power'};
    const gl = this.gl = canvas.getContext('webgl2', opts) || canvas.getContext('webgl', opts);
    const shader = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
    const prog = gl.createProgram();
    gl.attachShader(prog, shader(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error('Skunkie shaders did not link');
    gl.useProgram(prog);
    this.u = Object.fromEntries(['tilt', 'shade', 'bob', 'squash', 'frameA', 'frameB', 'blend'].map(n => [n, gl.getUniformLocation(prog, n)]));
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const at = gl.getAttribLocation(prog, 'corner');
    gl.enableVertexAttribArray(at);
    gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    const webgl2 = typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext;
    if (webgl2) gl.generateMipmap(gl.TEXTURE_2D);  // the atlas is not a power of two: mipmaps need WebGL 2
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, webgl2 ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    this.tilt = 0; this.targetTilt = 0; this.time = 0; this.bob = true;
    this.anim = null;
    this.pose(SETS.turn[0]);
  }
  rect(i) {  // where frame i sits in the atlas, in texture coordinates (v counted from the top)
    const w = 1 / ATLAS.cols, h = 1 / ATLAS.rows;
    return [(i % ATLAS.cols) * w, Math.floor(i / ATLAS.cols) * h + h, w, -h];
  }
  pose(a, b = a, blend = 0) { this.a = a; this.b = b; this.blend = blend; }
  // play a list of frames: {frames, fps, loop, then}
  play(frames, {fps = 8, loop = true, then} = {}) { this.anim = {frames, fps, loop, then, t: 0}; }
  // turn to an angle measured in turnaround views (0 = front, 2 = side, 4 = back; fractional = in between)
  turn(views) {
    this.anim = null;
    const n = SETS.turn.length, v = ((views % n) + n) % n, i = Math.floor(v);
    const f = Math.min(1, Math.max(0, (v - i - .3) / .4));  // hold each view, fade quickly between them
    this.pose(SETS.turn[i], SETS.turn[(i + 1) % n], f * f * (3 - 2 * f));
  }
  resize() {
    const {clientWidth: w, clientHeight: h} = this.canvas;
    const ratio = Math.min(devicePixelRatio || 1, 2) * (this.zoom || 1);  // zoom: drawn bigger by a CSS scale
    if (w && this.canvas.width !== Math.round(w * ratio)) { this.canvas.width = Math.round(w * ratio); this.canvas.height = Math.round(h * ratio); }
  }
  render(dt) {
    this.time += dt;
    const anim = this.anim;
    if (anim) {
      anim.t += dt * anim.fps;
      const n = anim.frames.length;
      if (!anim.loop && anim.t >= n - 1) { this.pose(anim.frames[n - 1]); this.anim = null; anim.then?.(); }
      else {
        const k = Math.floor(anim.t) % n;
        this.pose(anim.frames[k]);  // poses change on the beat, like hand-drawn frames
      }
    }
    this.tilt += (this.targetTilt - this.tilt) * Math.min(1, dt * 6);
    this.resize();
    const {gl, u} = this;
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform4fv(u.frameA, this.rect(this.a));
    gl.uniform4fv(u.frameB, this.rect(this.b));
    gl.uniform1f(u.blend, this.blend);
    gl.uniform1f(u.tilt, this.tilt);
    gl.uniform1f(u.shade, this.tilt);
    gl.uniform1f(u.bob, this.bob ? Math.sin(this.time * 2.2) * .012 : 0);
    gl.uniform1f(u.squash, this.bob ? 1 + Math.sin(this.time * 2.2 + 1.2) * .006 : 1);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
}

const start = image => {
  const heroCanvas = document.createElement('canvas');
  heroCanvas.className = 'skunkie-canvas';
  heroCanvas.setAttribute('aria-hidden', 'true');
  hit.querySelector('.skunkie-body').append(heroCanvas);
  const hero = new View(heroCanvas, image);
  if (reduceMotion) {
    hero.bob = false; hero.render(0); stage.classList.add('is-3d'); hit.addEventListener('click', askHero); return;
  }

  // Hero: a full turn to say hello, then he watches the pointer. Drag to spin him, tap and he asks what you need.
  let angle = 0, look = 0, spin = SETS.turn.length;  // angles are counted in views
  addEventListener('pointermove', e => {
    const box = hit.getBoundingClientRect();
    const dx = (e.clientX - (box.left + box.width / 2)) / innerWidth;
    look = Math.round(Math.max(-1, Math.min(1, dx * 3)) * 45 * VIEWS_PER_DEGREE);  // up to 45 degrees either way, always resting on a whole view (between two he shows double)
  }, {passive: true});
  let drag = null;
  hit.addEventListener('pointerdown', e => { drag = {x: e.clientX, moved: false}; hit.setPointerCapture?.(e.pointerId); });
  hit.addEventListener('pointermove', e => {
    if (!drag) return;
    const dx = e.clientX - drag.x;
    if (Math.abs(dx) > 6) drag.moved = true;
    if (drag.moved) { spin = 0; angle += dx / 2.4 * VIEWS_PER_DEGREE; drag.x = e.clientX; }  // about 2.4px of drag per degree
  });
  hit.addEventListener('pointerup', () => { if (drag?.moved) hit.dataset.dragged = '1'; drag = null; });
  hit.addEventListener('click', () => {
    if (hit.dataset.dragged) { delete hit.dataset.dragged; return; }
    askHero();
  });

  // Scroll companion
  const companion = document.createElement('div');
  companion.className = 'skunkie-companion';
  companion.setAttribute('aria-hidden', 'true');
  companion.innerHTML = '<button type="button" tabindex="-1" class="skunkie-mini"><canvas class="skunkie-canvas"></canvas></button>';
  document.body.append(companion);
  const mini = companion.querySelector('.skunkie-mini');
  const little = new View(mini.querySelector('canvas'), image);
  let mode = '';
  const setMode = next => {  // rocket boots all the time, flying or hovering
    if (next === mode) return;
    mode = next;
    // one steady rocket-boots pose (the other rocket frames punch and wave, which reads as dancing);
    // the motion comes from the spring, tilt and hover bob in the loop
    little.pose(SETS.rocket[0]);
  };
  mini.addEventListener('click', () => {
    ask(mini);
  });
  // When the hero scrolls away, Skunkie shrinks and jumps from the hero to the edge of the
  // screen, then boosts up and down with the page. Scrolling back, he jumps home again.
  let away = false, heroVisible = true, y = 0, vy = 0, target = 0, jump = null, hover = 0, bob = 0;
  setMode('hover');
  const measure = () => {
    const rail = companion.clientHeight - mini.offsetHeight;
    const max = document.documentElement.scrollHeight - innerHeight;
    const progress = max > 0 ? Math.min(1, Math.max(0, scrollY / max)) : 0;
    target = progress * rail;
  };
  const heroSpot = () => {  // the hero character's place and size, in the companion's coordinates
    const h = hit.querySelector('.skunkie-body').getBoundingClientRect(), c = companion.getBoundingClientRect();
    return {x: h.left - c.left, y: h.top - c.top, s: h.width / mini.offsetWidth};
  };
  const leap = dir => {
    measure();
    const home = heroSpot(), edge = {x: 0, y: target, s: 1};
    jump = dir > 0 ? {from: home, to: edge, t: 0, dir} : {from: {x: 0, y, s: 1}, to: home, t: 0, dir};
    // size the small canvas for the biggest point of the jump once, rather than on every frame
    little.zoom = Math.max(1, Math.ceil(home.s * 4) / 4);
    if (dir < 0) { spin = 0; angle = Math.round(angle / SETS.turn.length) * SETS.turn.length; }  // he lands facing front
    closeAsk();
    companion.classList.add('is-visible');
    stage.classList.add('is-away');
  };
  new IntersectionObserver(([entry]) => { heroVisible = entry.isIntersecting; }).observe(stage);
  // He leaves as the hero scrolls away, and goes home when it comes back.
  const onScroll = () => {
    measure();
    // leave once the hero is on its way off the top of the screen, so you can still scroll him into view and tap him
    const max = document.documentElement.scrollHeight - innerHeight, box = hit.getBoundingClientRect();
    const leaveAt = Math.max(48, Math.min(max * .8, box.top + scrollY + box.height / 2 - innerHeight * .3));
    const next = away ? scrollY > leaveAt * .6 : scrollY > leaveAt;
    if (next !== away) { away = next; leap(away ? 1 : -1); }
  };
  addEventListener('scroll', onScroll, {passive: true});
  addEventListener('resize', measure);
  measure();

  let last = performance.now();
  const loop = now => {
    const dt = Math.min((now - last) / 1000, .05);
    last = now;
    if (heroVisible) {
      {
        if (spin > 0) { const step = Math.min(spin, dt * 144 * VIEWS_PER_DEGREE); spin -= step; angle += step; }  // the hello turn, 144 degrees a second
        else if (!drag?.moved) {
          // settle on the nearest front-facing turn, then follow the pointer
          const n = SETS.turn.length, home = Math.round(angle / n) * n;
          angle += (home + look - angle) * Math.min(1, dt * 4);
        }
        hero.turn(angle);
      }
      hero.targetTilt = look / (45 * VIEWS_PER_DEGREE) * .18;
      hero.render(dt);
    }
    let x = 0, s = 1, tilt = 0;
    if (jump) {
      jump.t = Math.min(1, jump.t + dt / .75);
      if (jump.dir > 0) { measure(); jump.to.y = target; }
      else jump.to = heroSpot();
      const k = jump.t < .5 ? 2 * jump.t * jump.t : 1 - (-2 * jump.t + 2) ** 2 / 2;  // ease in and out
      const {from, to} = jump;
      x = from.x + (to.x - from.x) * k;
      y = from.y + (to.y - from.y) * k - Math.sin(Math.PI * k) * 90;  // an arc: up and over
      s = from.s + (to.s - from.s) * k;
      tilt = (to.x - from.x > 0 ? 1 : -1) * Math.sin(Math.PI * k) * 14;
      vy = 0;
      // near the hero he wears the hero's pose, so the swap between the two is seamless
      const nearHero = jump.dir > 0 ? k < .15 : k > .85;
      if (nearHero) { mode = 'stand'; little.turn(angle); } else setMode('fly');
      if (jump.t >= 1) {
        if (jump.dir < 0) {  // home: the hero and the small one swap places on the same frame
          stage.classList.remove('is-away');
          companion.classList.remove('is-visible');
        }
        little.zoom = 1;
        jump = null;
      }
    } else if (away) {
      // a soft spring toward the reading position: smooth boosts up and down
      vy += ((target - y) * 38 - vy * 12) * dt;
      y += vy * dt;
      tilt = Math.max(-10, Math.min(10, vy * .02));
      // hysteresis, so he does not flicker between flying and hovering
      setMode(Math.abs(vy) > 20 ? 'fly' : Math.abs(vy) < 6 ? 'hover' : mode || 'hover');
    }
    bob += ((away && !jump && mode === 'hover' ? 1 : 0) - bob) * Math.min(1, dt * 2);  // ease the hover bob in and out
    hover = Math.sin(now / 420) * 3 * bob;
    const shown = away || jump;
    mini.style.transform = 'translate3d(' + x.toFixed(1) + 'px,' + (y + hover).toFixed(1) + 'px,0) scale(' + s.toFixed(3) + ') rotate(' + tilt.toFixed(1) + 'deg)';
    if (shown) little.render(dt);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  stage.classList.add('is-3d');
};

const webgl = () => {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); }
  catch { return false; }
};

if (stage && hit && webgl()) {
  const image = new Image();
  image.decoding = 'async';
  image.onload = () => { try { start(image); } catch { hit.addEventListener('click', askHero); } };
  image.onerror = () => hit.addEventListener('click', askHero);
  image.src = globalThis.SKUNKIE_ATLAS || stage.dataset.atlas || 'assets/skunkie-atlas.webp';
} else if (hit) {
  hit.addEventListener('click', askHero);
}
