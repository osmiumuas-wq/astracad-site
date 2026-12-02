/* AstraCAD 30 s ad — one deterministic GSAP timeline over the site's real 3D stage.
 * Every product shot is the live parametric gear; AI-generated b-roll (open-source
 * Wan 2.1) only fills the three mood shots A, E, G, loaded as JPEG sequences.
 * window.__seek(t) renders exactly the frame at time t (tools/render-ad.mjs). */
import '@fontsource-variable/manrope';
import '@fontsource-variable/jetbrains-mono';
import '@fontsource/instrument-serif/400.css';
import '@fontsource/instrument-serif/400-italic.css';
import './ad.css';
import gsap from 'gsap';
import { S, createStage } from './scene.js';

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
export const FPS = 24, DUR = 30;
const portrait = innerHeight > innerWidth;
document.documentElement.classList.toggle('portrait', portrait);
const AI_DIR = portrait ? '/adwork/v' : '/adwork/h';

const stage = createStage($('#stage'), $('#labels'), { manual: true, pixelRatio: 1 });
S.intro = 1;

// words → spans for the caption reveals
$$('.cap__t, .end__tag').forEach((el) => {
  const walk = (node) => [...node.childNodes].forEach((n) => {
    if (n.nodeType === 3) {
      const frag = document.createDocumentFragment();
      n.textContent.split(/(\s+)/).forEach((w) => {
        if (!w) return;
        if (/^\s+$/.test(w)) { frag.append(w); return; }
        const s = document.createElement('span'); s.className = 'w'; s.textContent = w; frag.append(s);
      });
      n.replaceWith(frag);
    } else if (n.nodeType === 1 && !n.classList.contains('w')) walk(n);
  });
  walk(el);
});

/* ------------------------------- poses ---------------------------------- */
const BASE = { gx: 1.55, gy: 0.05, gz: 0, rx: -0.32, ry: -0.62, rz: 0, scale: 1, spin: 0.14, explode: 0, dissolve: 0, wire: 0, wireAlpha: 0, metal: 0, scanOn: 0, scanY: -2.6, grid: 0, dims: 0, rings: 1, dust: 1, bloom: 0.55, exposure: 1, cx: 0, cy: 0, cz: 8.2, lx: 0, ly: 0, lz: 0, fov: 34 };
const P = { ...BASE };
const pose = (o) => ({ ...o });
const POSE = {
  void:   pose({ gx: 2.2, gy: 0.1, gz: -3, rx: -0.5, ry: -0.9, scale: 0.9, dissolve: 1, wire: 0, wireAlpha: 0.9, rings: 0.2, grid: 0, cz: 9.5, spin: 0.05, bloom: 0.9, exposure: 0.8 }),
  dim:    pose({ gx: 1.3, gy: 0.02, gz: 0, rx: -0.08, ry: -0.2, scale: 0.68, dissolve: 1, wire: 1, wireAlpha: 0.75, grid: 0.55, dims: 1, rings: 0, cz: 8.6, cy: 0.15, spin: 0.0, bloom: 0.85, exposure: 0.95 }),
  plan:   pose({ gx: 1.3, gy: 0.05, rx: -0.4, ry: -0.85, scale: 0.95, dissolve: 1, wire: 1, wireAlpha: 0.95, explode: 1, grid: 0.8, dims: 0, cz: 9.6, cy: 0.5, spin: 0.08, bloom: 0.9 }),
  build:  pose({ gx: 1.5, gy: 0.05, rx: -0.32, ry: -0.72, scale: 0.86, dissolve: 0, wire: 1, wireAlpha: 0.1, explode: 0, grid: 0.25, metal: 1, rings: 0.3, cz: 7.9, cy: 0, spin: 0.5, bloom: 0.42, exposure: 0.86 }),
  verify: pose({ gx: 1.4, gy: 0.0, rx: -0.22, ry: -0.5, scale: 1, metal: 1, wireAlpha: 0.05, grid: 0.2, rings: 0.6, scanOn: 1, scanY: -2.3, cz: 8.0, spin: 0.06, bloom: 0.45, exposure: 0.9 }),
  finale: pose({ gx: 0, gy: 1.0, gz: -1.2, rx: -0.42, ry: 0, scale: 0.84, metal: 0, dissolve: 0, wire: 1, wireAlpha: 0.08, scanOn: 0, grid: 0, rings: 1, dust: 1, cz: 9.2, cy: 0, explode: 0, exposure: 0.88, bloom: 0.75, spin: 0.16 }),
};

function applyPose() {
  const o = { ...P };
  if (portrait) {           // centre the part in the upper half of a 9:16 frame
    o.gx = P.gx * 0.08;
    o.gy = P.gy + 1.15;
    o.scale = P.scale * 0.56;
    o.cz = P.cz * 1.08;
  }
  Object.assign(S, o);
  S.intro = 1;
}

/* ------------------------------ timeline -------------------------------- */
if (portrait) gsap.set('#card, #checks', { xPercent: -50 });
const tl = gsap.timeline({ paused: true, defaults: { ease: 'power3.inOut' } });
const typ = { n: 0 };
const PROMPT = 'Spur gear, 48 teeth, module 2, 6 lightening holes, keyed 20 mm bore.';
const capIn = (k, at, out) => {
  const el = $(`[data-cap="${k}"]`);
  tl.set(el, { opacity: 1 }, at)
    .fromTo(el.querySelector('.cap__eye'), { opacity: 0, x: -24 }, { opacity: 1, x: 0, duration: 0.7, ease: 'power3.out' }, at)
    .fromTo(el.querySelectorAll('.w'), { opacity: 0, yPercent: 60, filter: 'blur(14px)' }, { opacity: 1, yPercent: 0, filter: 'blur(0px)', duration: 0.9, stagger: 0.07, ease: 'expo.out' }, at + 0.08)
    .to(el, { opacity: 0, y: -18, filter: 'blur(10px)', duration: 0.45, ease: 'power2.in' }, out - 0.45);
};
const flash = (at, peak = 0.85) => tl.fromTo('#flash', { opacity: 0 }, { opacity: peak, duration: 0.12, ease: 'power2.in' }, at - 0.12).to('#flash', { opacity: 0, duration: 0.5, ease: 'power2.out' }, at);
const aiShow = (from, to) => tl.set('.ai', { opacity: 1 }, from).set('.ai', { opacity: 0 }, to);

tl.set(P, BASE, 0).set(P, POSE.void, 0);
tl.to('#fade', { opacity: 0, duration: 0.8, ease: 'power2.out' }, 0);

// A · 0–3 · AI: light over machined steel
aiShow(0, 3.0);
capIn('a', 0.5, 3.0);
flash(3.0);

// B · 3–7 · the sentence
tl.to('#prompt', { opacity: 1, duration: 0.5 }, 3.0)
  .fromTo(typ, { n: 0 }, { n: PROMPT.length, duration: 2.4, ease: 'none' }, 3.35)
  .to(P, { ...POSE.void, wire: 0.55, gz: -2.2, ry: -0.7, duration: 3.2, ease: 'power2.out' }, 3.6)
  .to('#prompt', { opacity: 0, y: -40, filter: 'blur(12px)', duration: 0.55, ease: 'power2.in' }, 6.45);
capIn('b', 3.2, 6.9);

// C · 7–11 · it asks for every dimension
tl.to(P, { ...POSE.dim, duration: 1.4 }, 6.6)
  .to(P, { cz: 7.9, ry: -0.32, duration: 2.8, ease: 'sine.inOut' }, 8.0)
  .fromTo('#card', { opacity: 0, y: 30, scale: 0.96 }, { opacity: 1, y: 0, scale: 1, duration: 0.8, ease: 'expo.out' }, 7.3)
  .fromTo('#card .row', { opacity: 0, x: -16 }, { opacity: 1, x: 0, duration: 0.5, stagger: 0.28, ease: 'power3.out' }, 7.6)
  .fromTo('#card .card__btn', { opacity: 0.25 }, { opacity: 1, duration: 0.3 }, 9.3)
  .to('#card .card__btn', { scale: 0.95, duration: 0.12, yoyo: true, repeat: 1, ease: 'power2.inOut' }, 10.0)
  .to('#card', { opacity: 0, y: -24, filter: 'blur(10px)', duration: 0.5, ease: 'power2.in' }, 10.4);
capIn('c', 7.4, 11.0);

// D · 11–15 · plan explodes, then the real part materialises
tl.to(P, { ...POSE.plan, duration: 1.2 }, 10.7)
  .to(P, { ...POSE.build, duration: 2.2, ease: 'expo.inOut' }, 12.1)
  .to(P, { ry: -0.25, cz: 7.2, spin: 0.25, duration: 1.4, ease: 'sine.inOut' }, 13.6);
flash(12.9, 0.55);
capIn('d', 11.4, 15.0);
flash(15.0);

// E · 15–18.5 · AI: machining
aiShow(15.0, 18.5);
capIn('e', 15.3, 18.5);
tl.set(P, { ...POSE.verify, scanY: -2.4 }, 18.4);
flash(18.5, 0.7);

// F · 18.5–22.5 · verify
tl.to(P, { scanY: 2.4, duration: 2.6, ease: 'sine.inOut' }, 18.7)
  .to(P, { ry: -0.85, cz: 7.6, duration: 4, ease: 'sine.inOut' }, 18.5)
  .fromTo('#checks', { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: 0.7, ease: 'expo.out' }, 18.8)
  .fromTo('#checks .chk', { opacity: 0.12 }, { opacity: 1, duration: 0.25, stagger: 0.42 }, 19.2)
  .fromTo('#checks .chk i', { scale: 0 }, { scale: 1, duration: 0.45, stagger: 0.42, ease: 'back.out(3)' }, 19.2)
  .to('#checks', { opacity: 0, y: -24, filter: 'blur(10px)', duration: 0.45, ease: 'power2.in' }, 22.0);
capIn('f', 19.0, 22.5);
flash(22.5);

// G · 22.5–25 · AI: the workstation at night
aiShow(22.5, 25.0);
capIn('g', 22.7, 25.0);
tl.set(P, { ...POSE.finale, gz: -6, scale: 0.7, rx: -0.9, exposure: 0.4, wire: 1 }, 24.9);
flash(25.0, 0.6);

// H · 25–30 · end card
tl.to(P, { ...POSE.finale, duration: 2.6, ease: 'expo.out' }, 25.0)
  .to(P, { cz: 9.8, duration: 2.4, ease: 'sine.inOut' }, 27.6)
  .fromTo('.end__mark', { opacity: 0, y: 30, scale: 0.94 }, { opacity: 1, y: 0, scale: 1, duration: 1.1, ease: 'expo.out' }, 25.8)
  .set('#end', { opacity: 1 }, 25.8)
  .fromTo('.end__tag .w', { opacity: 0, yPercent: 60, filter: 'blur(14px)' }, { opacity: 1, yPercent: 0, filter: 'blur(0px)', duration: 1, stagger: 0.08, ease: 'expo.out' }, 26.4)
  .fromTo('.end__meta', { opacity: 0 }, { opacity: 1, duration: 0.8 }, 27.0)
  .fromTo('.end__cta', { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: 0.8, ease: 'expo.out' }, 27.3)
  .to('#fade', { opacity: 1, duration: 0.5, ease: 'power2.in' }, DUR - 0.5);
tl.set({}, {}, DUR);

/* ----------------------------- AI frames -------------------------------- */
const SHOTS = [{ id: 'A', a: 0, b: 3.0 }, { id: 'E', a: 15.0, b: 18.5 }, { id: 'G', a: 22.5, b: 25.0 }];
const img = $('#aiImg');
let shown = '';
async function aiFrame(t) {
  const s = SHOTS.find((x) => t >= x.a && t < x.b);
  if (!s) return;
  const local = t - s.a, len = s.b - s.a;
  const n = Math.floor(local * FPS) + 1;
  const src = `${AI_DIR}/${s.id}/${String(n).padStart(4, '0')}.jpg`;
  // slow push-in across the shot
  img.style.transform = `scale(${1.1 - 0.08 * (local / len)})`;
  if (src === shown) return;
  shown = src;
  img.src = src;
  try { await img.decode(); } catch { /* missing frame: keep last */ }
}

const promptEl = $('#promptText'), caret = $('.caret');
async function seek(t) {
  tl.seek(t, false);
  applyPose();
  promptEl.textContent = PROMPT.slice(0, Math.round(typ.n));
  caret.style.opacity = (Math.floor(t * 2.2) % 2 === 0 || typ.n < PROMPT.length) ? 1 : 0;
  await aiFrame(t);
  stage.step(1 / FPS);
  return true;
}
window.__seek = seek;
window.__ad = { FPS, DUR };

// preview: ?t=12 freezes there, otherwise play in real time
const q = new URLSearchParams(location.search);
await document.fonts.ready;
if (q.has('t')) {
  const T = parseFloat(q.get('t'));
  // warm up so spin/drag state is settled, then land on T
  for (let i = 0; i < 4; i++) await seek(Math.max(0, T - (4 - i) / FPS));
  await seek(T);
  window.__ready = true;
} else if (!q.has('render')) {
  let t0 = performance.now();
  const play = async () => { const t = ((performance.now() - t0) / 1000) % DUR; await seek(t); requestAnimationFrame(play); };
  play();
} else {
  window.__ready = true;
}
