import '@fontsource-variable/manrope';
import '@fontsource-variable/jetbrains-mono';
import '@fontsource/instrument-serif/400.css';
import '@fontsource/instrument-serif/400-italic.css';
import './style.css';

import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { S, createStage } from './scene.js';
import { initLiquidGlass } from './liquid-glass.js';
import { BLUEPRINTS } from './blueprints.js';

gsap.registerPlugin(ScrollTrigger);
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
scrollTo(0, 0);

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const finePointer = matchMedia('(pointer: fine)').matches;
const isMobile = () => innerWidth < 820;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (x) => x * x * (3 - 2 * x);

/* ------------------------------ Split text ------------------------------ */
function splitChars(el) {
  const words = el.textContent.split(/(\s+)/);
  el.textContent = '';
  el.setAttribute('aria-label', words.join(''));
  words.forEach((w) => {
    if (/^\s+$/.test(w)) { el.appendChild(document.createTextNode(' ')); return; }
    const ws = document.createElement('span');
    ws.className = 'w';
    ws.setAttribute('aria-hidden', 'true');
    [...w].forEach((c) => {
      const cs = document.createElement('span');
      cs.className = 'ch';
      cs.textContent = c;
      ws.appendChild(cs);
    });
    el.appendChild(ws);
  });
}
$$('.split').forEach(splitChars);

function splitWords(el) {
  const words = el.textContent.trim().split(/\s+/);
  el.innerHTML = words.map((w) => `<span class="mw">${w}</span>`).join(' ');
}
splitWords($('#manifesto'));

const mq = $('.marquee__track');
mq.innerHTML += mq.innerHTML;

/* ------------------------------ Gallery DOM ----------------------------- */
const track = $('#galleryTrack');
track.innerHTML = BLUEPRINTS.map((b, i) => `
  <article class="bpcard lg" data-lg="28" data-cursor="Drag">
    <div class="bpcard__grid"></div>
    <div class="bpcard__head mono"><span>${String(i + 1).padStart(2, '0')}</span><span>${b.id.toUpperCase()}.SLDPRT</span></div>
    <div class="bpcard__art">${b.svg()}</div>
    <p class="bpcard__prompt"><span class="mono pq">›</span> ${b.prompt}</p>
    <div class="bpcard__feats">${b.feats.map((f) => `<span class="chip mono">${f}</span>`).join('')}</div>
  </article>`).join('') + `
  <article class="bpcard bpcard--end lg" data-lg="28">
    <p class="mono">Your turn</p>
    <h3 class="serif">What will you<br>describe?</h3>
    <a href="#access" class="btn btn--primary magnetic" data-cursor="Join"><span>Request access</span></a>
  </article>`;

/* --------------------------------- Stage -------------------------------- */
const stage = createStage($('#stage'), $('#labels'));
stage.bindDrag($('#heroDrag'));
const STILL = /[?&]still\b/.test(location.search); // poster/OG capture mode: skip the intro
initLiquidGlass();

/* --------------------------------- Lenis -------------------------------- */
const lenis = new Lenis({ lerp: reduced ? 1 : 0.085, smoothWheel: !reduced, wheelMultiplier: 0.95 });
lenis.on('scroll', ScrollTrigger.update);
gsap.ticker.add((t) => lenis.raf(t * 1000));
gsap.ticker.lagSmoothing(0);
lenis.stop();
window.__lenis = lenis;

$$('a[href^="#"]').forEach((a) => a.addEventListener('click', (e) => {
  const id = a.getAttribute('href');
  const target = id === '#top' ? 0 : $(id);
  if (target === null) return;
  e.preventDefault();
  lenis.scrollTo(target, { duration: 1.8, easing: (x) => 1 - Math.pow(1 - x, 4) });
}));

/* ------------------------- Keyframed 3D choreography --------------------- */
const BASE = { ...S };
const K = {
  hero:     { gx: 1.55, gy: 0.05, gz: 0, rx: -0.32, ry: -0.62, scale: 1, spin: 0.14, explode: 0, dissolve: 0, wire: 0, wireAlpha: 0, metal: 0, scanOn: 0, scanY: -2.6, grid: 0, dims: 0, rings: 1, dust: 1, bloom: 0.55, exposure: 1, cx: 0, cy: 0, cz: 8.2, lx: 0, ly: 0, lz: 0 },
  describe: { gx: 1.65, gy: 0.0, rx: -0.2, ry: -0.42, rings: 0.55, cz: 7.4, spin: 0.1 },
  plan:     { gx: 1.35, gy: 0.1, rx: -0.36, ry: -0.8, dissolve: 1, wire: 1, wireAlpha: 0.95, explode: 1, grid: 1, rings: 0, cz: 10.2, cy: 0.9, ly: 0, spin: 0.03, bloom: 0.85 },
  dim:      { gx: 0.8, gy: 0.05, scale: 0.8, rx: -0.06, ry: -0.14, dissolve: 1, wire: 1, wireAlpha: 0.7, explode: 0, grid: 0.55, dims: 1, rings: 0, cz: 8.6, cy: 0.2, spin: 0, bloom: 0.8 },
  build:    { gx: 1.55, gy: 0.05, scale: 1, rx: -0.32, ry: -0.72, dissolve: 0, wire: 1, wireAlpha: 0.12, explode: 0, grid: 0.25, dims: 0, metal: 1, rings: 0.25, cz: 7.8, cy: 0, spin: 0.2, bloom: 0.45, exposure: 1.06 },
  verify:   { gx: 1.5, gy: 0.0, rx: -0.24, ry: -0.55, metal: 1, wireAlpha: 0.05, grid: 0.2, rings: 0.6, scanOn: 1, scanY: -2.2, cz: 8.1, spin: 0.05, bloom: 0.4, exposure: 0.86 },
  verify2:  { scanY: 2.3, scanOn: 1 },
  away:     { gx: 2.9, gy: -0.4, gz: -2.6, rx: -0.4, ry: -1.0, metal: 0, scanOn: 0, scanY: 2.4, grid: 0, rings: 0.25, wireAlpha: 0, cz: 8.2, cy: 0, exposure: 0.85, bloom: 0.5, spin: 0.08 },
  studio:   { gx: 0.4, gy: -9, gz: -10, rx: -0.12, ry: 0.45, dissolve: 1, wireAlpha: 0, rings: 0, exposure: 0.75, dust: 0.6, bloom: 0.35 },
  gallery:  { gx: 0, gy: -9, gz: -16, rx: -0.12, ry: 0.4, dissolve: 1, exposure: 0.65, dust: 0.8 },
  console:  { gx: 0.2, gy: 0, gz: -5, rx: -0.1, ry: 0.25, metal: 0, dissolve: 1, wire: 1, wireAlpha: 0.4, rings: 0.35, scanOn: 0, exposure: 0.9, bloom: 0.6 },
  console2: { ry: -0.25, wireAlpha: 0.3 },
  finale:   { gx: 0, gy: 0.1, gz: -2.6, rx: -0.42, ry: 0.0, scale: 1.3, metal: 0, dissolve: 0, wireAlpha: 0.08, scanOn: 0, rings: 1, dust: 1, cz: 9.2, cy: 0, exposure: 0.85, bloom: 0.6, spin: 0.12 },
};
// resolve each keyframe as a full state, inheriting from the previous one
const ORDER = ['hero', 'describe', 'plan', 'dim', 'build', 'verify', 'verify2', 'away', 'studio', 'gallery', 'console', 'console2', 'finale'];
const FULL = {};
ORDER.reduce((prev, k) => (FULL[k] = { ...prev, ...K[k] }), { ...BASE, ...K.hero });

function mobileAdjust(st) {
  if (!isMobile()) {
    const k = clamp(innerWidth / innerHeight / 1.75, 0.62, 1);
    if (k === 1) return st;
    return { ...st, gx: st.gx * k, scale: st.scale * (0.35 + 0.65 * k) };
  }
  const o = { ...st };
  o.gx = st.gx * 0.15;
  o.gy = st.gy + (st.gz < -1 ? 0 : 0.95);
  o.scale = st.scale * 0.62;
  o.cz = st.cz * 1.12;
  return o;
}

let marks = [];
const stPipe = ScrollTrigger.create({ trigger: '#pipeline', start: 'top top', end: () => `+=${innerHeight * 5}`, pin: '.pipeline__pin', anticipatePin: 1 });

function buildMarks() {
  const vh = innerHeight;
  const P0 = stPipe.start, L = stPipe.end - stPipe.start;
  const top = (sel) => $(sel).getBoundingClientRect().top + scrollY;
  const pinOffset = 0; // pin spacer already included in layout positions
  marks = [
    ['hero', 0],
    ['describe', P0 - vh * 0.05],
    ['describe', P0 + L * 0.1],
    ['plan', P0 + L * 0.3],
    ['plan', P0 + L * 0.36],
    ['dim', P0 + L * 0.5],
    ['dim', P0 + L * 0.56],
    ['build', P0 + L * 0.7],
    ['build', P0 + L * 0.76],
    ['verify', P0 + L * 0.84],
    ['verify2', P0 + L * 0.99],
    ['away', top('.manifesto') + pinOffset + vh * 0.1],
    ['studio', top('#studio') + vh * 0.2],
    ['gallery', top('#gallery') + vh * 0.1],
    ['console', top('#verify') - vh * 0.25],
    ['console2', top('#verify') + vh * 0.5],
    ['finale', top('#access') - vh * 0.1],
  ];
}
ScrollTrigger.addEventListener('refresh', buildMarks);

const target = { ...FULL.hero };
const KEYS = Object.keys(K.hero);
function sampleScroll(y) {
  let i = 0;
  while (i < marks.length - 1 && y > marks[i + 1][1]) i++;
  const [ka, ya] = marks[i];
  const [kb, yb] = marks[Math.min(i + 1, marks.length - 1)];
  const t = yb > ya ? smooth(clamp((y - ya) / (yb - ya))) : 0;
  const A = mobileAdjust(FULL[ka]), B = mobileAdjust(FULL[kb]);
  for (const k of KEYS) target[k] = A[k] + (B[k] - A[k]) * t;
}

let introDone = false;
gsap.ticker.add(() => {
  if (!marks.length) return;
  sampleScroll(lenis.animatedScroll ?? scrollY);
  const a = introDone ? 0.085 : 1;
  for (const k of KEYS) S[k] += (target[k] - S[k]) * a;
});

/* ------------------------------ Pipeline UI ----------------------------- */
const chapters = $$('.chapter');
const pin = $('.pipeline__pin');
const bignums = $$('.bignums span');
const tcEl = $('#timecode'), sceneEl = $('#hudScene');
const SCENES = ['DESCRIBE', 'PLAN', 'DIMENSION', 'BUILD', 'VERIFY'];
const pad = (n) => String(n).padStart(2, '0');
const dimform = $('#dimform'), checks = $('#checks'), bar = $('#pipeBar');
let activeCh = -1;
ScrollTrigger.create({
  trigger: '#pipeline', start: 'top top', end: () => `+=${innerHeight * 5}`,
  onUpdate(self) {
    const p = self.progress;
    bar.style.transform = `scaleX(${p})`;
    pin.classList.toggle('is-film', p > 0.002 && p < 0.998);
    document.documentElement.classList.toggle('in-film', p > 0.002 && p < 0.998);
    const frames = Math.floor(p * 48 * 24);
    tcEl.textContent = `00:00:${pad(Math.floor(frames / 24))}:${pad(frames % 24)}`;
    const ci = p < 0.2 ? 0 : p < 0.4 ? 1 : p < 0.6 ? 2 : p < 0.78 ? 3 : 4;
    if (ci !== activeCh) {
      activeCh = ci;
      chapters.forEach((c, i) => c.classList.toggle('is-on', i === ci));
      bignums.forEach((c, i) => c.classList.toggle('is-on', i === ci));
      sceneEl.textContent = `SC ${pad(ci + 1)} · ${SCENES[ci]}`;
      dimform.classList.toggle('is-on', ci === 2);
      checks.classList.toggle('is-on', ci === 4);
    }
    if (ci === 4) {
      const k = clamp((p - 0.8) / 0.18);
      $$('.check', checks).forEach((c, i) => c.classList.toggle('ok', k > (i + 0.5) / 5.5));
    }
  },
});

/* -------------------------------- Intro --------------------------------- */
function intro() {
  if (STILL) {
    $('#loader').style.display = 'none';
    S.intro = 1; introDone = true; lenis.start();
    $('#typed').textContent = PROMPTS[0];
    return;
  }
  const count = $('#loaderCount');
  const o = { v: 0 };
  const tl = gsap.timeline();
  tl.from('.loader__word span', { yPercent: 120, opacity: 0, duration: 1, stagger: 0.05, ease: 'expo.out' }, 0)
    .fromTo('.loader__mark path', { strokeDashoffset: 120 }, { strokeDashoffset: 0, duration: 1.8, ease: 'power2.inOut', stagger: 0.25 }, 0)
    .to('.loader__mark path:first-child', { fillOpacity: 1, duration: 0.6, ease: 'power2.out' }, 1.5);
  tl.to(o, {
    v: 100, duration: reduced ? 0.2 : 2.1, ease: 'power2.inOut',
    onUpdate: () => {
      count.textContent = String(Math.round(o.v)).padStart(3, '0');
      $('.loader__arc').style.strokeDashoffset = String(339.3 * (1 - o.v / 100));
    },
  })
    .to('.loader__bars i', { scaleY: 0, stagger: 0.05, duration: 0.5, ease: 'power3.in' }, '-=0.2')
    .to('.loader__word span', { yPercent: -120, opacity: 0, duration: 0.6, stagger: 0.03, ease: 'expo.in' }, '<')
    .to('#loader', { clipPath: 'inset(0 0 100% 0)', duration: 1.1, ease: 'expo.inOut' }, '-=0.15')
    .add(() => { $('#loader').style.display = 'none'; })
    .to(S, { intro: 1, duration: 2.6, ease: 'power3.out' }, '-=0.9')
    .from('.nav', { y: -40, opacity: 0, duration: 1.2, ease: 'expo.out' }, '-=2.2')
    .from('.hero__title .ch', { yPercent: 115, rotate: 8, opacity: 0, duration: 1.3, stagger: 0.028, ease: 'expo.out' }, '-=2.1')
    .from('.hero .reveal-up', { y: 30, opacity: 0, filter: 'blur(10px)', duration: 1.2, stagger: 0.1, ease: 'expo.out' }, '-=1.4')
    .from('.hero__hud > div', { y: 16, opacity: 0, duration: 0.9, stagger: 0.08, ease: 'expo.out' }, '-=1.0')
    .from('.scroll-cue', { opacity: 0, duration: 0.8 }, '-=0.6')
    .add(() => { introDone = true; lenis.start(); typeLoop(); }, '-=1.6');
}

/* ------------------------------ Typed prompt ---------------------------- */
const PROMPTS = [
  'Spur gear, 48 teeth, module 2, keyed 20 mm bore',
  'NACA 2412 wing, 1.2 m span, 240 mm root chord',
  'Bicycle chainring spider, 5 arms, 130 BCD',
  'M8 × 40 flanged hex bolt, rolled thread',
  'Planetary stage 4:1 with three planets',
];
async function typeLoop() {
  const el = $('#typed');
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  let i = 0;
  for (;;) {
    const s = PROMPTS[i++ % PROMPTS.length];
    for (let k = 1; k <= s.length; k++) { el.textContent = s.slice(0, k); await wait(28 + Math.random() * 45); }
    await wait(2300);
    for (let k = s.length; k >= 0; k--) { el.textContent = s.slice(0, k); await wait(14); }
    await wait(350);
  }
}

/* --------------------------- Section animations ------------------------- */
// hero scroll-out
gsap.to('.hero__inner', {
  yPercent: -18, opacity: 0, filter: 'blur(12px)', ease: 'none',
  scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom 25%', scrub: true },
});
gsap.to('.hero__hud, .scroll-cue', {
  opacity: 0, ease: 'none',
  scrollTrigger: { trigger: '.hero', start: 'top top', end: '30% top', scrub: true },
});

// nav state
ScrollTrigger.create({ start: 80, onToggle: (s) => $('#nav').classList.toggle('is-scrolled', s.isActive) });

// manifesto
const mws = $$('.mw');
ScrollTrigger.create({
  trigger: '.manifesto', start: 'top 75%', end: 'bottom 55%', scrub: true,
  onUpdate(self) {
    const n = self.progress * mws.length * 1.05;
    mws.forEach((w, i) => { const k = clamp(n - i); w.style.opacity = String(0.12 + 0.88 * k); w.style.filter = `blur(${(1 - k) * 4}px)`; });
  },
});

// section titles
$$('.sec-title, .finale__title').forEach((t) => {
  gsap.from($$('.ch', t), {
    yPercent: 110, opacity: 0, rotate: 6, duration: 1.2, ease: 'expo.out', stagger: 0.016,
    scrollTrigger: { trigger: t, start: 'top 85%' },
  });
});
$$('.eyebrow, .sec-body, .sec-aside').forEach((e) => {
  if (e.closest('.hero') || e.closest('.pipeline')) return;
  gsap.from(e, { y: 24, opacity: 0, duration: 1, ease: 'expo.out', scrollTrigger: { trigger: e, start: 'top 90%' } });
});

// bento cards
gsap.from('.bento .card', {
  y: 80, opacity: 0, rotateX: 10, duration: 1.4, ease: 'expo.out', stagger: 0.09,
  scrollTrigger: { trigger: '.bento', start: 'top 80%' },
});

// gallery horizontal
const gal = gsap.to(track, {
  x: () => -(track.scrollWidth - innerWidth + (isMobile() ? 24 : 64)), ease: 'none',
  scrollTrigger: { trigger: '#gallery', start: 'top top', end: () => `+=${track.scrollWidth - innerWidth * 0.5}`, pin: '.gallery__pin', scrub: 1, invalidateOnRefresh: true, anticipatePin: 1 },
});
$$('.bpcard').forEach((card) => {
  const paths = $$('.draw', card);
  paths.forEach((p) => { const L = p.getTotalLength(); p.style.strokeDasharray = `${L}`; p.style.strokeDashoffset = `${L}`; p.dataset.len = L; });
  const txt = $('.bp__t', card);
  ScrollTrigger.create({
    trigger: card, containerAnimation: gal, start: 'left 95%', end: 'center 55%', scrub: true,
    onUpdate(self) {
      const p = self.progress;
      paths.forEach((path, i) => {
        const k = clamp(p * 1.6 - (i / paths.length) * 0.6);
        path.style.strokeDashoffset = String(path.dataset.len * (1 - k));
      });
      if (txt) txt.style.opacity = String(clamp((p - 0.6) / 0.3));
      card.style.setProperty('--p', p.toFixed(3));
    },
  });
});

// console
const LOG = [
  ['cmd', '$ astracad build "spur gear, 48 teeth, module 2, keyed 20 mm bore"'],
  ['dim', '[plan]    strata → 7 features · 4 values needed'],
  ['dim', '[ask]     teeth=48  module=2.0  face=14  bore=20   ✓ confirmed'],
  ['dim', '[build]   Sketch1 → Boss-Extrude1 → Cut-Extrude1'],
  ['dim', '[build]   CirPattern1 (6×) → Fillet1 → Cut-Keyway'],
  ['ok',  '[verify]  pitch Ø   96.000 / 96.000 mm          PASS'],
  ['ok',  '[verify]  bore Ø    20.000 / 20.000 mm          PASS'],
  ['ok',  '[verify]  pattern   6 / 6                       PASS'],
  ['ok',  '[verify]  rebuild errors 0 · single solid body  PASS'],
  ['cmd', '[done]    gear_48t.SLDPRT · feature history intact'],
];
ScrollTrigger.create({
  trigger: '#console', start: 'top 75%', once: true,
  onEnter: async () => {
    const body = $('#consoleBody');
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    for (const [cls, line] of LOG) {
      const row = document.createElement('div');
      row.className = `ln ln--${cls}`;
      body.appendChild(row);
      if (cls === 'cmd' && line.startsWith('$')) {
        for (let k = 1; k <= line.length; k++) { row.textContent = line.slice(0, k); await wait(16); }
        await wait(300);
      } else {
        row.textContent = line;
        await wait(cls === 'ok' ? 260 : 380);
      }
    }
    const cap = document.createElement('div');
    cap.className = 'ln ln--note';
    cap.textContent = '# example log of the pipeline on the gear shown above';
    body.appendChild(cap);
  },
});

// footer big type
gsap.from('.footer__big', { yPercent: 40, opacity: 0, ease: 'none', scrollTrigger: { trigger: '.footer', start: 'top bottom', end: 'bottom bottom', scrub: true } });

/* ------------------------------ Interactions ---------------------------- */
// tilt cards with specular glow
$$('.tilt').forEach((card) => {
  card.addEventListener('pointermove', (e) => {
    const r = card.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    card.style.setProperty('--mx', `${x * 100}%`);
    card.style.setProperty('--my', `${y * 100}%`);
    gsap.to(card, { rotateY: (x - 0.5) * 8, rotateX: (0.5 - y) * 8, duration: 0.6, ease: 'power3.out', transformPerspective: 1000 });
  });
  card.addEventListener('pointerleave', () => gsap.to(card, { rotateX: 0, rotateY: 0, duration: 1, ease: 'elastic.out(1, .5)' }));
});

// edge light position for gallery cards
$$('.bpcard').forEach((card) => card.addEventListener('pointermove', (e) => {
  const r = card.getBoundingClientRect();
  card.style.setProperty('--mx', `${e.clientX - r.left}px`);
  card.style.setProperty('--my', `${e.clientY - r.top}px`);
}));

// magnetic buttons
if (finePointer) $$('.magnetic').forEach((m) => {
  m.addEventListener('pointermove', (e) => {
    const r = m.getBoundingClientRect();
    gsap.to(m, { x: (e.clientX - r.left - r.width / 2) * 0.28, y: (e.clientY - r.top - r.height / 2) * 0.35, duration: 0.5, ease: 'power3.out' });
  });
  m.addEventListener('pointerleave', () => gsap.to(m, { x: 0, y: 0, duration: 0.9, ease: 'elastic.out(1, .4)' }));
});

// cursor
if (finePointer && !reduced) {
  document.documentElement.classList.add('has-cursor');
  const c = $('#cursor'), lbl = $('#cursorLabel');
  const pos = { x: innerWidth / 2, y: innerHeight / 2 }, cur = { ...pos };
  addEventListener('pointermove', (e) => { pos.x = e.clientX; pos.y = e.clientY; });
  gsap.ticker.add(() => {
    cur.x += (pos.x - cur.x) * 0.2; cur.y += (pos.y - cur.y) * 0.2;
    c.style.transform = `translate3d(${cur.x}px, ${cur.y}px, 0)`;
  });
  document.addEventListener('pointerover', (e) => {
    const t = e.target.closest('a, button, [data-cursor], input');
    c.classList.toggle('is-hover', !!t);
    lbl.textContent = t?.dataset.cursor || '';
    c.classList.toggle('has-label', !!t?.dataset.cursor);
  });
  document.addEventListener('pointerdown', () => c.classList.add('is-down'));
  document.addEventListener('pointerup', () => c.classList.remove('is-down'));
}

// signup (no backend in this build: say so honestly)
$('#signup').addEventListener('submit', (e) => {
  e.preventDefault();
  const inp = $('#signup input');
  const note = $('#signupNote');
  if (!inp.checkValidity() || !inp.value) {
    note.textContent = 'Enter a valid email address.';
    gsap.fromTo('#signup', { x: -8 }, { x: 0, duration: 0.6, ease: 'elastic.out(1, .3)' });
    return;
  }
  note.textContent = '✓ Noted. This preview build has no mailing list connected, so nothing was sent.';
  inp.value = '';
});

/* ------------------------------ Nav pill -------------------------------- */
const navPill = $('.nav__pill');
const navLinks = $$('.nav__links a');
let navActive = null;
function movePill(a) {
  if (!a) { navPill.style.opacity = '0'; return; }
  navPill.style.opacity = '1';
  navPill.style.width = `${a.offsetWidth}px`;
  navPill.style.transform = `translateX(${a.offsetLeft}px)`;
}
navLinks.forEach((a) => {
  a.addEventListener('pointerenter', () => movePill(a));
  ScrollTrigger.create({
    trigger: $(a.getAttribute('href')), start: 'top 55%', end: 'bottom 55%',
    onToggle: (self) => {
      a.classList.toggle('is-active', self.isActive);
      if (self.isActive) navActive = a;
      else if (navActive === a) navActive = null;
      movePill(navActive);
    },
  });
});
$('.nav__links').addEventListener('pointerleave', () => movePill(navActive));

/* ------------------------- Flowing serif gradient ------------------------ */
// each glyph samples one shared gradient sized to its whole phrase
function spanGradient() {
  $$('.split.serif').forEach((el) => {
    const r = el.getBoundingClientRect();
    $$('.ch', el).forEach((c) => {
      c.style.setProperty('--gx', `${c.getBoundingClientRect().left - r.left}px`);
      c.style.setProperty('--gw', `${r.width || 1}px`);
    });
  });
}
addEventListener('resize', () => requestAnimationFrame(spanGradient));

/* -------------------------------- Boot ---------------------------------- */
addEventListener('load', () => ScrollTrigger.refresh());
document.fonts.ready.then(() => { spanGradient(); ScrollTrigger.refresh(); buildMarks(); intro(); });
