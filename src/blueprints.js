/* Procedural blueprint drawings for the gallery. Every path is generated,
 * so the drawings are crisp at any size and can be stroke-drawn on scroll. */

const f = (n) => n.toFixed(2);

function gearPath(cx, cy, z, rp, m, internal = false) {
  const ro = internal ? rp - m : rp + m;
  const rf = internal ? rp + 1.25 * m : rp - 1.25 * m;
  const P = (Math.PI * 2) / z;
  const prof = [[0, rf], [0.18, rf], [0.3, ro], [0.62, ro], [0.74, rf], [1, rf]];
  let d = '';
  for (let i = 0; i < z; i++) {
    for (const [t, r] of prof) {
      const a = (i + t) * P;
      d += `${d ? 'L' : 'M'}${f(cx + Math.cos(a) * r)} ${f(cy + Math.sin(a) * r)} `;
    }
  }
  return d + 'Z';
}

const circle = (cx, cy, r) => `M${f(cx + r)} ${f(cy)} A${r} ${r} 0 1 0 ${f(cx - r)} ${f(cy)} A${r} ${r} 0 1 0 ${f(cx + r)} ${f(cy)}`;
const line = (x1, y1, x2, y2) => `M${f(x1)} ${f(y1)} L${f(x2)} ${f(y2)}`;
const poly = (pts, close = true) => pts.map((p, i) => `${i ? 'L' : 'M'}${f(p[0])} ${f(p[1])}`).join(' ') + (close ? ' Z' : '');

function naca(mm, pp, tt, x0, y0, c) {
  const m = mm / 100, p = pp / 10, t = tt / 100;
  const up = [], lo = [], cam = [];
  const N = 80;
  for (let i = 0; i <= N; i++) {
    const beta = (i / N) * Math.PI;
    const x = (1 - Math.cos(beta)) / 2;
    const yt = 5 * t * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1036 * x ** 4);
    let yc, dy;
    if (x < p) { yc = (m / (p * p)) * (2 * p * x - x * x); dy = (2 * m / (p * p)) * (p - x); }
    else { yc = (m / ((1 - p) ** 2)) * (1 - 2 * p + 2 * p * x - x * x); dy = (2 * m / ((1 - p) ** 2)) * (p - x); }
    const th = Math.atan(dy);
    up.push([x0 + (x - yt * Math.sin(th)) * c, y0 - (yc + yt * Math.cos(th)) * c]);
    lo.push([x0 + (x + yt * Math.sin(th)) * c, y0 - (yc - yt * Math.cos(th)) * c]);
    cam.push([x0 + x * c, y0 - yc * c]);
  }
  return { skin: poly([...up, ...lo.reverse()]), camber: poly(cam, false) };
}

function arrowDim(x1, y1, x2, y2) {
  const a = Math.atan2(y2 - y1, x2 - x1), s = 7, w = 0.45;
  const h = (x, y, dir) => `M${f(x + Math.cos(a + w) * s * dir)} ${f(y + Math.sin(a + w) * s * dir)} L${f(x)} ${f(y)} L${f(x + Math.cos(a - w) * s * dir)} ${f(y + Math.sin(a - w) * s * dir)}`;
  return `${line(x1, y1, x2, y2)} ${h(x1, y1, 1)} ${h(x2, y2, -1)}`;
}

function svg(paths, labels) {
  const p = paths.map(([d, cls = '']) => `<path class="draw ${cls}" d="${d}"/>`).join('');
  const t = labels.map(([x, y, s, a = 'middle']) => `<text x="${x}" y="${y}" text-anchor="${a}">${s}</text>`).join('');
  return `<svg viewBox="0 0 400 300" class="bp" aria-hidden="true">${p}<g class="bp__t">${t}</g></svg>`;
}

const cl = (cx, cy, r) => [`${line(cx - r, cy, cx + r, cy)} ${line(cx, cy - r, cx, cy + r)}`, 'c'];

export const BLUEPRINTS = [
  {
    id: 'gear',
    prompt: 'Spur gear, 24 teeth, module 3, six lightening holes, keyed 20 mm bore',
    feats: ['Sketch', 'Extrude', 'Cut', 'Circular pattern', 'Fillet'],
    svg: () => {
      const cx = 190, cy = 150;
      const holes = Array.from({ length: 6 }, (_, k) => {
        const a = (k / 6) * Math.PI * 2 + Math.PI / 6;
        return [circle(cx + Math.cos(a) * 58, cy + Math.sin(a) * 58, 15)];
      });
      return svg([
        [gearPath(cx, cy, 24, 100, 8.3)],
        [circle(cx, cy, 82)],
        ...holes,
        [circle(cx, cy, 30)],
        [circle(cx, cy, 14)],
        [circle(cx, cy, 100), 'c'],
        cl(cx, cy, 125),
        [arrowDim(cx - 100, 270, cx + 100, 270), 'd'],
        [`${line(cx - 100, 160, cx - 100, 278)} ${line(cx + 100, 160, cx + 100, 278)}`, 'd'],
      ], [[cx, 264, 'Ø 72 PCD'], [345, 40, '24T', 'start'], [345, 56, 'm 3', 'start']]);
    },
  },
  {
    id: 'naca',
    prompt: 'NACA 2412 wing section, 1.2 m span, 240 mm root chord, taper 0.6',
    feats: ['Spline', 'Loft', 'Shell', 'Rib pattern'],
    svg: () => {
      const n = naca(2, 4, 12, 40, 150, 320);
      const ribs = [0.15, 0.3, 0.45, 0.6, 0.75].map((x) => [line(40 + x * 320, 105, 40 + x * 320, 190), 'c']);
      return svg([
        [n.skin],
        [n.camber, 'c'],
        [line(30, 150, 370, 150), 'c'],
        ...ribs,
        [arrowDim(40, 240, 360, 240), 'd'],
        [`${line(40, 160, 40, 248)} ${line(360, 152, 360, 248)}`, 'd'],
        [line(168, 128, 210, 70), 'd'],
      ], [[200, 234, 'c = 240'], [214, 64, 'm 2% · p 40% · t 12%', 'start']]);
    },
  },
  {
    id: 'crank',
    prompt: 'Bicycle chainring spider, 5 arms, 130 mm BCD, square-taper spindle',
    feats: ['Sketch', 'Extrude', 'Circular pattern', 'Hole wizard', 'Fillet'],
    svg: () => {
      const cx = 200, cy = 150, R = 95;
      const arms = Array.from({ length: 5 }, (_, k) => {
        const a = (k / 5) * Math.PI * 2 - Math.PI / 2;
        const ex = cx + Math.cos(a) * R, ey = cy + Math.sin(a) * R;
        const nx = -Math.sin(a), ny = Math.cos(a);
        const w0 = 20, w1 = 11;
        return [poly([
          [cx + nx * w0 + Math.cos(a) * 34, cy + ny * w0 + Math.sin(a) * 34],
          [ex + nx * w1, ey + ny * w1],
          [ex - nx * w1, ey - ny * w1],
          [cx - nx * w0 + Math.cos(a) * 34, cy - ny * w0 + Math.sin(a) * 34],
        ])];
      });
      const bolts = Array.from({ length: 5 }, (_, k) => {
        const a = (k / 5) * Math.PI * 2 - Math.PI / 2;
        return [circle(cx + Math.cos(a) * R, cy + Math.sin(a) * R, 6)];
      });
      return svg([
        [circle(cx, cy, 40)],
        ...arms,
        ...bolts,
        [poly([[cx - 11, cy - 11], [cx + 11, cy - 11], [cx + 11, cy + 11], [cx - 11, cy + 11]])],
        [circle(cx, cy, R), 'c'],
        cl(cx, cy, 120),
        [line(cx + 67, cy + 67, cx + 120, cy + 120), 'd'],
      ], [[cx + 124, cy + 132, '130 BCD', 'start']]);
    },
  },
  {
    id: 'bolt',
    prompt: 'M8 × 40 flanged hex bolt, 13 mm across flats, rolled thread',
    feats: ['Revolve', 'Polygon cut', 'Cosmetic thread', 'Chamfer'],
    svg: () => {
      const y = 150;
      const threads = Array.from({ length: 16 }, (_, i) => [line(150 + i * 12, y - 22, 156 + i * 12, y + 22), 'c']);
      const hx = 330, hy = 150, hr = 42;
      const hex = poly(Array.from({ length: 6 }, (_, i) => [hx + Math.cos((i / 6) * Math.PI * 2) * hr, hy + Math.sin((i / 6) * Math.PI * 2) * hr]));
      return svg([
        [poly([[60, y - 40], [110, y - 40], [114, y - 36], [114, y + 36], [110, y + 40], [60, y + 40], [56, y + 36], [56, y - 36]])],
        [poly([[114, y - 50], [124, y - 50], [124, y + 50], [114, y + 50]])],
        [poly([[124, y - 22], [338 - 90, y - 22], [252, y - 18], [252, y + 18], [248, y + 22], [124, y + 22]])],
        ...threads.slice(0, 10),
        [line(40, y, 268, y), 'c'],
        [hex],
        [circle(hx, hy, 36)],
        cl(hx, hy, 55),
        [arrowDim(124, 230, 252, 230), 'd'],
        [`${line(124, 176, 124, 238)} ${line(252, 172, 252, 238)}`, 'd'],
      ], [[188, 224, '40'], [hx, 216, '13 A/F'], [86, 108, 'M8']]);
    },
  },
  {
    id: 'bracket',
    prompt: 'L-bracket 5 mm plate, 80 × 60 × 40, two M6 slots, R3 bend',
    feats: ['Base flange', 'Sketched bend', 'Slot cut', 'Mirror'],
    svg: () => {
      const iso = (x, y, z) => [200 + (x - z) * 1.55, 210 + (x + z) * 0.85 - y * 1.75];
      const P = (...a) => poly(a.map((p) => iso(...p)));
      const T = 5;
      return svg([
        [P([-40, 0, -30], [40, 0, -30], [40, 0, 30], [-40, 0, 30])],
        [P([-40, 0, 30], [40, 0, 30], [40, T, 30], [-40, T, 30])],
        [P([40, 0, -30], [40, 0, 30], [40, T, 30], [40, T, -30])],
        [P([-40, T, -30], [-40, 60, -30], [40, 60, -30], [40, T, -30])],
        [P([-40, 60, -30], [-40, 60, -30 + T], [40, 60, -30 + T], [40, 60, -30])],
        [P([40, T, -30 + T], [40, 60, -30 + T], [40, 60, -30], [40, T, -30])],
        [P([-22, 0.1, 4], [-10, 0.1, 4], [-10, 0.1, 16], [-22, 0.1, 16])],
        [P([10, 0.1, 4], [22, 0.1, 4], [22, 0.1, 16], [10, 0.1, 16])],
        [P([-25, 30, -30.1], [-12, 30, -30.1], [-12, 40, -30.1], [-25, 40, -30.1])],
        [P([12, 30, -30.1], [25, 30, -30.1], [25, 40, -30.1], [12, 40, -30.1])],
        [`${line(...iso(-40, 0, 36), ...iso(40, 0, 36))}`, 'd'],
      ], [[iso(0, 0, 44)[0], iso(0, 0, 44)[1] + 12, '80'], [iso(48, 30, -30)[0] + 8, iso(48, 30, -30)[1], '60', 'start']]);
    },
  },
  {
    id: 'planet',
    prompt: 'Planetary gear stage 4:1, three planets, module 1.5, carrier output',
    feats: ['Gear profile', 'Extrude', 'Pattern ×3', 'Assembly mates'],
    svg: () => {
      const cx = 200, cy = 150;
      const planets = [0, 1, 2].map((k) => {
        const a = (k / 3) * Math.PI * 2 - Math.PI / 2;
        return [[gearPath(cx + Math.cos(a) * 56, cy + Math.sin(a) * 56, 14, 28, 4)], [circle(cx + Math.cos(a) * 56, cy + Math.sin(a) * 56, 6)]];
      }).flat();
      const carrier = poly([0, 1, 2].map((k) => { const a = (k / 3) * Math.PI * 2 - Math.PI / 2; return [cx + Math.cos(a) * 56, cy + Math.sin(a) * 56]; }));
      return svg([
        [gearPath(cx, cy, 14, 28, 4)],
        [circle(cx, cy, 8)],
        ...planets,
        [gearPath(cx, cy, 42, 84, 4, true)],
        [circle(cx, cy, 104)],
        [carrier, 'c'],
        cl(cx, cy, 125),
      ], [[345, 40, '4 : 1', 'start'], [345, 56, 'm 1.5', 'start']]);
    },
  },
];
