/* Liquid glass: per-element SVG displacement filter used as a backdrop-filter.
 * A displacement map is generated from the element's rounded-rect SDF so the
 * backdrop bends at the bezel like a thick lens. Chromium renders SVG
 * backdrop filters; other engines keep the CSS frosted-glass fallback. */

const NS = 'http://www.w3.org/2000/svg';
const isChromium = /Chrome\/\d+/.test(navigator.userAgent) && !/Firefox\//.test(navigator.userAgent);

let uid = 0;

function sdRoundRect(px, py, w, h, r) {
  const qx = Math.abs(px) - (w / 2 - r);
  const qy = Math.abs(py) - (h / 2 - r);
  const ox = Math.max(qx, 0), oy = Math.max(qy, 0);
  return Math.min(Math.max(qx, qy), 0) + Math.hypot(ox, oy) - r;
}

function makeMap(w, h, r, bezel) {
  const s = 0.5; // half-resolution map, stretched by feImage
  const cw = Math.max(2, Math.round(w * s)), ch = Math.max(2, Math.round(h * s));
  const c = document.createElement('canvas');
  c.width = cw; c.height = ch;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(cw, ch);
  const d = img.data;
  const e = 0.75;
  for (let y = 0; y < ch; y++) {
    for (let x = 0; x < cw; x++) {
      const px = (x + 0.5) / s - w / 2;
      const py = (y + 0.5) / s - h / 2;
      const sd = sdRoundRect(px, py, w, h, r);
      // gradient (normal) by central differences
      const gx = sdRoundRect(px + e, py, w, h, r) - sdRoundRect(px - e, py, w, h, r);
      const gy = sdRoundRect(px, py + e, w, h, r) - sdRoundRect(px, py - e, w, h, r);
      const gl = Math.hypot(gx, gy) || 1;
      const dist = -sd; // inside distance from edge
      let k = 0;
      if (dist > 0 && dist < bezel) {
        const u = 1 - dist / bezel;
        k = u * u * (3 - 2 * u); // smooth convex lip
      }
      const i = (y * cw + x) * 4;
      // displace sampling inward (towards centre) → magnified, bent edge
      d[i] = 128 + (gx / gl) * k * 127;
      d[i + 1] = 128 + (gy / gl) * k * 127;
      d[i + 2] = 128;
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c.toDataURL();
}

function buildFilter(el, defs) {
  const rect = el.getBoundingClientRect();
  const w = Math.round(rect.width), h = Math.round(rect.height);
  if (w < 8 || h < 8) return;
  const cs = getComputedStyle(el);
  const r = Math.min(parseFloat(cs.borderTopLeftRadius) || 0, w / 2, h / 2);
  const bezel = Math.min(parseFloat(el.dataset.lg) || 24, r || 24, Math.min(w, h) / 2);
  const id = el.dataset.lgId || `lg-${++uid}`;
  el.dataset.lgId = id;

  let f = defs.querySelector(`#${id}`);
  if (f) f.remove();
  f = document.createElementNS(NS, 'filter');
  f.setAttribute('id', id);
  f.setAttribute('x', '0'); f.setAttribute('y', '0');
  f.setAttribute('width', String(w)); f.setAttribute('height', String(h));
  f.setAttribute('filterUnits', 'userSpaceOnUse');
  f.setAttribute('primitiveUnits', 'userSpaceOnUse');
  f.setAttribute('color-interpolation-filters', 'sRGB');
  f.innerHTML = `
    <feGaussianBlur in="SourceGraphic" stdDeviation="${el.classList.contains('lg--clear') ? 0.6 : 2.2}" result="b"/>
    <feImage href="${makeMap(w, h, r, bezel)}" x="0" y="0" width="${w}" height="${h}" preserveAspectRatio="none" result="m"/>
    <feDisplacementMap in="b" in2="m" scale="${Math.min(70, bezel * 2.2)}" xChannelSelector="R" yChannelSelector="G" result="d"/>
    <feColorMatrix in="d" type="saturate" values="1.55"/>`;
  defs.appendChild(f);
  el.style.setProperty('--lg-filter', `url(#${id})`);
}

export function initLiquidGlass() {
  if (!isChromium) return;
  document.documentElement.classList.add('lg-refract');
  const defs = document.querySelector('#lg-defs defs');
  const els = [...document.querySelectorAll('.lg')];
  const pending = new Set();
  let raf = 0;
  const flush = () => { raf = 0; pending.forEach((el) => buildFilter(el, defs)); pending.clear(); };
  const ro = new ResizeObserver((entries) => {
    entries.forEach((e) => pending.add(e.target));
    if (!raf) raf = requestAnimationFrame(() => setTimeout(flush, 60));
  });
  els.forEach((el) => ro.observe(el));
}

export function refreshLiquidGlass(el) {
  if (!isChromium) return;
  const defs = document.querySelector('#lg-defs defs');
  buildFilter(el, defs);
}
