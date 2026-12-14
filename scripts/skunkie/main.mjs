// Skunkie in 3D: the hero waves, dances when tapped and turns toward the pointer.
// Once the hero scrolls away he follows the reader on a ladder at the edge of the
// screen: slides down when scrolling down, fires his rocket jets to go back up.
// Source for /skunkie.js. Build: node scripts/skunkie/build.mjs (see README).
import {WebGLRenderer, Scene, PerspectiveCamera, AnimationMixer, LoopOnce, LoopRepeat, PMREMGenerator,
  DirectionalLight, ACESFilmicToneMapping, SRGBColorSpace, Timer, TextureLoader} from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {RoomEnvironment} from 'three/examples/jsm/environments/RoomEnvironment.js';
import {clone} from 'three/examples/jsm/utils/SkeletonUtils.js';

const stage = document.querySelector('.skunkie-stage');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const hit = stage?.querySelector('.skunkie-hit');
const bubble = stage?.querySelector('.skunkie-bubble');
const lines = ['Watch this!', 'Busting a move!', 'Websites? Easy.', 'Admin? Automated.', 'Tech sorted. Time to dance.', 'One more?'];
let lineIndex = 0, bubbleTimer;

const say = () => {
  if (!bubble) return;
  bubble.textContent = lines[lineIndex++ % lines.length];
  bubble.classList.add('is-on');
  clearTimeout(bubbleTimer);
  bubbleTimer = setTimeout(() => bubble.classList.remove('is-on'), 1900);
};
const notes = el => {
  if (reduceMotion) return;
  const box = el.getBoundingClientRect();
  for (let i = 0; i < 3; i++) {
    const n = document.createElement('span');
    n.className = 'sk-note'; n.textContent = i % 2 ? '♫' : '♪'; n.setAttribute('aria-hidden', 'true');
    n.style.left = (box.left + box.width * (.15 + .3 * i) + scrollX) + 'px';
    n.style.top = (box.top + box.height * .2 + scrollY) + 'px';
    n.style.animationDelay = (i * .18) + 's';
    document.body.append(n);
    setTimeout(() => n.remove(), 1800);
  }
};

const webgl = () => {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); }
  catch { return false; }
};

// One small WebGL view of Skunkie.
class View {
  constructor(canvas, gltf) {
    this.canvas = canvas;
    this.renderer = new WebGLRenderer({canvas, alpha: true, antialias: true, powerPreference: 'low-power'});
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.outputColorSpace = SRGBColorSpace;
    this.scene = new Scene();
    const pm = new PMREMGenerator(this.renderer);
    this.scene.environment = pm.fromScene(new RoomEnvironment(), .04).texture;
    pm.dispose();
    const key = new DirectionalLight(0xffffff, 1.5);
    key.position.set(1, 2, 3);
    this.scene.add(key);
    this.camera = new PerspectiveCamera(27, 288 / 384, .05, 20);
    this.camera.position.set(0, .58, 2.75);
    this.camera.lookAt(0, .5, 0);
    this.model = clone(gltf.scene);
    this.scene.add(this.model);
    this.mixer = new AnimationMixer(this.model);
    this.actions = Object.fromEntries(gltf.animations.map(c => [c.name, this.mixer.clipAction(c)]));
    this.current = null;
    this.yaw = 0;
    this.mixer.addEventListener('finished', e => { if (e.action === this.current && this.after) this.after(); });
  }
  play(name, {once = false, speed = 1, fade = .25, then} = {}) {
    const next = this.actions[name];
    if (!next) return;
    this.after = then;
    next.reset();
    next.setLoop(once ? LoopOnce : LoopRepeat, Infinity);
    next.clampWhenFinished = once;
    next.timeScale = speed;
    if (this.current && this.current !== next) next.crossFadeFrom(this.current, fade, false);
    next.play();
    this.current = next;
  }
  speed(s) { if (this.current) this.current.timeScale = s; }
  resize() {
    const {clientWidth: w, clientHeight: h} = this.canvas;
    if (!w || !h) return;
    const ratio = Math.min(devicePixelRatio || 1, 2);
    if (this.canvas.width !== Math.round(w * ratio)) this.renderer.setPixelRatio(ratio), this.renderer.setSize(w, h, false);
  }
  render(dt) {
    this.mixer.update(dt);
    this.model.rotation.y += (this.yaw - this.model.rotation.y) * Math.min(1, dt * 6);
    this.resize();
    this.renderer.render(this.scene, this.camera);
  }
}

const start = gltf => {
  const heroCanvas = document.createElement('canvas');
  heroCanvas.className = 'skunkie-canvas';
  heroCanvas.setAttribute('aria-hidden', 'true');
  hit.querySelector('.skunkie-body').append(heroCanvas);
  const hero = new View(heroCanvas, gltf);
  const idle = () => hero.play('idle');
  if (reduceMotion) { hero.play('idle'); hero.render(0); stage.classList.add('is-3d'); hit.addEventListener('click', say); return; }
  hero.play('wave', {once: true, fade: 0, then: idle});
  hit.addEventListener('click', () => { hero.play('dance', {once: true, fade: .15, then: idle}); notes(hit); say(); });
  addEventListener('pointermove', e => { hero.yaw = ((e.clientX / innerWidth) - .5) * .7; }, {passive: true});

  // Scroll companion
  const companion = document.createElement('div');
  companion.className = 'skunkie-companion';
  companion.setAttribute('aria-hidden', 'true');
  companion.innerHTML = '<div class="skunkie-ladder"></div><button type="button" tabindex="-1" class="skunkie-mini"><canvas class="skunkie-canvas"></canvas></button>';
  document.body.append(companion);
  const mini = companion.querySelector('.skunkie-mini');
  const little = new View(mini.querySelector('canvas'), gltf);
  little.camera.position.set(0, .55, 3.1);
  little.camera.lookAt(0, .48, 0);
  let mode = '', dancing = false;
  const setMode = next => {
    if (next === mode || dancing) return;
    mode = next;
    if (next === 'hang') little.play('slide', {speed: .35});
    else if (next === 'slide') little.play('slide', {fade: .15});
    else little.play('rocket', {fade: .12});
  };
  mini.addEventListener('click', () => {
    dancing = true;
    little.play('dance', {once: true, fade: .15, then: () => { dancing = false; mode = ''; setMode('hang'); }});
    notes(mini);
  });
  let visible = false, heroVisible = true, y = -200, target = -200;
  setMode('hang');
  const measure = () => {
    const rail = companion.clientHeight - mini.offsetHeight;
    const max = document.documentElement.scrollHeight - innerHeight;
    const progress = max > 0 ? Math.min(1, Math.max(0, scrollY / max)) : 0;
    target = visible ? progress * rail : -mini.offsetHeight - 60;
  };
  new IntersectionObserver(([entry]) => {
    heroVisible = entry.isIntersecting;
    visible = entry.intersectionRatio < .7 && entry.boundingClientRect.top < 0;
    companion.classList.toggle('is-visible', visible);
    stage.classList.toggle('is-away', visible);
    measure();
  }, {threshold: [0, .7, 1]}).observe(stage);
  addEventListener('scroll', measure, {passive: true});
  addEventListener('resize', measure);
  measure();

  const timer = new Timer();
  const loop = time => {
    timer.update(time);
    const dt = Math.min(timer.getDelta(), .05);
    if (heroVisible) hero.render(dt);
    const diff = target - y;
    const moving = Math.abs(diff) > .5;
    if (moving) { y += diff * Math.min(1, dt * 7); setMode(diff > 0 ? 'slide' : 'rocket'); }
    else { y = target; setMode('hang'); }
    mini.style.transform = 'translate3d(0,' + y.toFixed(1) + 'px,0)';
    if (visible || moving) little.render(dt);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  stage.classList.add('is-3d');
};

// The face markings ship as a separate image: the CSP blocks the blob: URLs that embedded
// glTF images need, while a plain same-origin image is allowed.
const withFace = gltf => {
  const done = () => start(gltf);
  new TextureLoader().load(globalThis.SKUNKIE_FACE || stage.dataset.face || 'assets/skunkie-face.webp', tex => {
    tex.flipY = false;
    tex.colorSpace = SRGBColorSpace;
    tex.anisotropy = 4;
    gltf.scene.traverse(o => {
      if (o.material && o.material.name === 'Face markings') { o.material.map = tex; o.material.needsUpdate = true; }
    });
    done();
  }, undefined, done);
};

if (stage && hit && webgl()) {
  const loader = new GLTFLoader();
  const inline = globalThis.SKUNKIE_GLB; // base64 model, used only by offline previews
  if (inline) loader.parse(Uint8Array.from(atob(inline), c => c.charCodeAt(0)).buffer, '', withFace, () => {});
  else loader.load(stage.dataset.model || 'assets/skunkie.glb', withFace, undefined, () => {});
} else if (hit) {
  hit.addEventListener('click', say);
}
