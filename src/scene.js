import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

/* ------------------------------------------------------------------ *
 *  Shared, tweenable scene state. GSAP timelines in main.js drive it,
 *  the render loop only reads it.
 * ------------------------------------------------------------------ */
export const S = {
  // model placement (outer group)
  gx: 1.55, gy: 0.05, gz: 0, rx: -0.32, ry: -0.62, rz: 0, scale: 1,
  spin: 0.12,          // rad/s around the part axis
  explode: 0,          // 0 assembled → 1 fully exploded
  dissolve: 1,         // 1 = solid hidden (burned away), 0 = solid
  wire: 0,             // edge draw-in 0..1
  wireAlpha: 0,        // edge opacity
  metal: 0,            // 0 glass → 1 machined metal
  scanY: -3, scanOn: 0,
  grid: 0, dims: 0, rings: 0, dust: 1,
  bloom: 0.55, exposure: 1.0,
  // camera
  cx: 0, cy: 0, cz: 8.2, lx: 0, ly: 0, lz: 0, fov: 34,
  // global intro
  intro: 0,
};

/* Real-world parameters (mm) → normalised visual geometry. The part is always
 * drawn with a 1.6-unit pitch radius; everything else keeps true proportions. */
export const GEAR_DEFAULT = { z: 48, mm: 2, bore: 20, face: 14, holes: 6 };
function visual(p) {
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const pcd = p.z * p.mm;
  const pitchR = 1.6, m = pitchR / (p.z / 2);
  const rimIn = pitchR - 1.25 * m - Math.max(0.12, 2.2 * m);
  const boreV = clamp(pitchR * p.bore / pcd, 0.08, rimIn * 0.42);
  const hubR = clamp(boreV * 2.6, boreV + 0.14, rimIn * 0.62);
  const ringR = (hubR + rimIn) / 2;
  const n = Math.round(p.holes);
  const holeR = n ? Math.max(0, Math.min((rimIn - hubR) / 2 - 0.07, ringR * Math.sin(Math.PI / n) - 0.06, 0.32)) : 0;
  const depth = clamp((p.face / pcd) * 3.0, 0.12, 0.95);
  return { ...p, pcd, pitchR, m, rimIn, boreV, hubR, ringR, n: holeR > 0.03 ? n : 0, holeR, depth };
}

/* ---------------------------- GLSL bits ---------------------------- */
const NOISE = /* glsl */ `
  float h3(vec3 p){ p = fract(p*0.3183099 + .1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
  float vn(vec3 x){
    vec3 i = floor(x); vec3 f = fract(x); f = f*f*(3.0-2.0*f);
    return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x), mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),
               mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x), mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y), f.z);
  }
  float fbm3(vec3 p){ float a = .5, s = 0.; for(int i=0;i<4;i++){ s += a*vn(p); p *= 2.03; a *= .5; } return s; }
`;

function makePartMaterial(uniforms) {
  const mat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    metalness: 0,
    roughness: 0.04,
    transmission: 1,
    thickness: 0.9,
    ior: 1.52,
    dispersion: 4.5,
    iridescence: 0.55,
    iridescenceIOR: 1.32,
    iridescenceThicknessRange: [180, 620],
    clearcoat: 1,
    clearcoatRoughness: 0.05,
    attenuationColor: new THREE.Color('#cfe0ff'),
    attenuationDistance: 3.2,
    specularIntensity: 1,
    envMapIntensity: 1.1,
    side: THREE.FrontSide,
  });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vDPos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvDPos = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vDPos;
        uniform float uDissolve; uniform float uScanY; uniform float uScanOn; uniform float uTime;
        uniform vec3 uEdge;
        ${NOISE}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        {
          float n = fbm3(vDPos * 2.6 + vec3(0.0, 0.0, uTime*0.05));
          float t = mix(-0.12, 1.02, uDissolve);
          if (n < t) discard;
          float edge = 1.0 - smoothstep(0.0, 0.07, n - t);
          totalEmissiveRadiance += uEdge * edge * 5.0 * step(0.002, uDissolve) * step(uDissolve, 0.995);
          float band = exp(-pow((vDPos.y - uScanY) * 7.0, 2.0)) * uScanOn;
          float lines = smoothstep(.92, 1., fract(vDPos.y * 18.0)) * exp(-pow((vDPos.y - uScanY) * 2.2, 2.0)) * uScanOn;
          totalEmissiveRadiance += vec3(0.22, 0.65, 1.0) * (band * 0.9 + lines * 0.3);
        }`);
  };
  return mat;
}

/* --------------------------- Geometry ------------------------------ */
function circlePath(r, cx = 0, cy = 0, seg = 64, cw = false) {
  const p = new THREE.Path();
  for (let i = 0; i <= seg; i++) {
    const a = (i / seg) * Math.PI * 2 * (cw ? -1 : 1);
    const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
    i === 0 ? p.moveTo(x, y) : p.lineTo(x, y);
  }
  return p;
}

function gearShape(V) {
  const { z, pitchR, m } = V;
  const ro = pitchR + m, rf = pitchR - 1.25 * m, rb = pitchR - 0.2 * m;
  const s = new THREE.Shape();
  const P = (Math.PI * 2) / z;
  const prof = [
    [0.0, rf], [0.12, rf], [0.2, rb], [0.27, pitchR], [0.33, ro - 0.15 * m], [0.37, ro],
    [0.63, ro], [0.67, ro - 0.15 * m], [0.73, pitchR], [0.8, rb], [0.88, rf],
  ];
  let first = true;
  for (let i = 0; i < z; i++) {
    for (const [f, r] of prof) {
      const a = (i + f) * P;
      const x = Math.cos(a) * r, y = Math.sin(a) * r;
      if (first) { s.moveTo(x, y); first = false; } else s.lineTo(x, y);
    }
  }
  s.closePath();
  s.holes.push(circlePath(V.rimIn, 0, 0, 128, true));
  return s;
}

function disc(r, seg) {
  const s = new THREE.Shape();
  for (let i = 0; i <= seg; i++) {
    const a = (i / seg) * Math.PI * 2;
    i === 0 ? s.moveTo(Math.cos(a) * r, Math.sin(a) * r) : s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  return s;
}

function webShape(V) {
  const s = disc(V.rimIn + 0.04, 128);
  for (let k = 0; k < V.n; k++) {
    const a = (k / V.n) * Math.PI * 2 + Math.PI / V.n;
    s.holes.push(circlePath(V.holeR, Math.cos(a) * V.ringR, Math.sin(a) * V.ringR, 48, true));
  }
  s.holes.push(circlePath(V.hubR - 0.06, 0, 0, 64, true));
  return s;
}

function hubShape(V) {
  const s = disc(V.hubR, 96);
  // bore with keyway
  const b = V.boreV, kw = b * 0.32, kh = b * 0.37;
  const hole = new THREE.Path();
  const a0 = Math.asin(kw / b);
  hole.moveTo(kw, Math.cos(a0) * b);
  hole.lineTo(kw, b + kh);
  hole.lineTo(-kw, b + kh);
  hole.lineTo(-kw, Math.cos(a0) * b);
  for (let i = 0; i <= 64; i++) {
    const a = Math.PI / 2 + a0 + (i / 64) * (Math.PI * 2 - 2 * a0);
    hole.lineTo(Math.cos(a) * b, Math.sin(a) * b);
  }
  s.holes.push(hole);
  return s;
}

function extrude(shape, depth, bevel = 0.025, curve = 24) {
  const g = new THREE.ExtrudeGeometry(shape, {
    depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 4, curveSegments: curve,
  });
  g.translate(0, 0, -depth / 2);
  g.computeVertexNormals();
  return g;
}

// [geometry, edge-source geometry, edge angle, z offset] per part, in a fixed order
function partGeometries(V) {
  const d = V.depth;
  const shaft = new THREE.CylinderGeometry(V.boreV * 0.975, V.boreV * 0.975, Math.max(1.9, d * 3), 64, 1);
  shaft.rotateX(Math.PI / 2);
  const key = new THREE.BoxGeometry(V.boreV * 0.6, V.boreV * 0.62, d * 1.36);
  key.translate(0, V.boreV + V.boreV * 0.18, 0);
  const collar = new THREE.TorusGeometry(V.boreV * 1.5, Math.max(0.03, V.boreV * 0.22), 24, 96);
  const collar2 = collar.clone();
  return [
    [extrude(gearShape(V), d, 0.02, 12), extrude(gearShape(V), d + 0.04, 0, 12), 30, 0],
    [extrude(webShape(V), d * 0.36, 0.02, 24), extrude(webShape(V), d * 0.36 + 0.04, 0, 24), 28, 0],
    [extrude(hubShape(V), d * 1.4, 0.03, 32), extrude(hubShape(V), d * 1.4 + 0.06, 0, 32), 28, 0],
    [shaft, shaft, 40, 0],
    [key, key, 28, 0],
    [collar, collar, 40, d * 0.82],
    [collar2, collar2, 40, -d * 0.82],
  ];
}

function buildPart(uniforms) {
  const mat = makePartMaterial(uniforms);
  const lineMat = () => new THREE.LineBasicMaterial({ color: 0x8cc8ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  const META = [[0.0, 'rim'], [-1.0, 'web'], [1.05, 'hub'], [2.6, 'shaft'], [1.85, 'key'], [3.4, 'collarF'], [-2.0, 'collarB']];
  const parts = META.map(([explodeZ, name]) => {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(new THREE.BufferGeometry(), mat), new THREE.LineSegments(new THREE.BufferGeometry(), lineMat()));
    g.userData = { explodeZ, name, total: 0 };
    return g;
  });
  function rebuild(V) {
    partGeometries(V).forEach(([geo, edgeSrc, angle, z], i) => {
      const [mesh, lines] = parts[i].children;
      mesh.geometry.dispose(); lines.geometry.dispose();
      mesh.geometry = geo;
      lines.geometry = new THREE.EdgesGeometry(edgeSrc, angle);
      if (edgeSrc !== geo) edgeSrc.dispose();
      mesh.position.z = z; lines.position.z = z;
      parts[i].userData.total = lines.geometry.attributes.position.count;
    });
  }
  return { parts, mat, rebuild };
}

/* ---------------------------- Dimensions --------------------------- */
function dimLines() {
  const mat = new THREE.LineBasicMaterial({ color: 0xa9d4ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  const lines = new THREE.LineSegments(new THREE.BufferGeometry(), mat);
  const anchors = [0, 1, 2, 3].map(() => ({ p: new THREE.Vector3(), t: '' }));
  function update(V) {
    const pts = [];
    const seg = (a, b) => pts.push(new THREE.Vector3(...a), new THREE.Vector3(...b));
    const z = V.depth / 2 + 0.1;
    const R = V.pitchR, top = 2.15;
    seg([-R, 0.4, z], [-R, top + 0.1, z]);
    seg([R, 0.4, z], [R, top + 0.1, z]);
    seg([-R, top, z], [R, top, z]);
    const arrow = (x, y, dir) => { seg([x, y, z], [x + dir * 0.12, y + 0.05, z]); seg([x, y, z], [x + dir * 0.12, y - 0.05, z]); };
    arrow(-R, top, 1); arrow(R, top, -1);
    const bz = V.depth * 0.7 + 0.04, b = V.boreV;
    seg([-b, 0, bz], [b, 0, bz]);
    seg([b, 0, bz], [0.9, -0.95, bz]);
    const fy = -1.78, fy2 = -2.12, h = V.depth / 2;
    seg([0, fy, -h], [0, fy2 - 0.08, -h]);
    seg([0, fy, h], [0, fy2 - 0.08, h]);
    seg([0, fy2, -h], [0, fy2, h]);
    seg([1.18, 1.18, z], [2.1, 1.65, z]);
    seg([2.1, 1.65, z], [2.65, 1.65, z]);
    lines.geometry.dispose();
    lines.geometry = new THREE.BufferGeometry().setFromPoints(pts);
    const f2 = (v) => v.toFixed(2);
    anchors[0].p.set(0, top + 0.12, z); anchors[0].t = `Ø ${f2(V.pcd)} PCD`;
    anchors[1].p.set(0.95, -1.05, bz); anchors[1].t = `Ø ${f2(V.bore)} BORE · KEYED`;
    anchors[2].p.set(0, fy2 - 0.32, 0); anchors[2].t = `${f2(V.face)} FACE`;
    anchors[3].p.set(2.68, 1.65, z); anchors[3].t = `${V.z}T · m ${V.mm.toFixed(1)}`;
  }
  return { lines, anchors, update };
}

/* ---------------------------- Background --------------------------- */
function skySphere(uniforms) {
  const geo = new THREE.SphereGeometry(60, 64, 32);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms,
    vertexShader: `varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `
      varying vec3 vP; uniform float uTime; uniform float uIntro;
      ${NOISE}
      void main(){
        vec3 p = vP;
        float y = p.y;
        vec3 base = mix(vec3(0.006,0.009,0.03), vec3(0.012,0.02,0.06), smoothstep(-.6,.5,y));
        float n = fbm3(vec3(p.x*2.2 + uTime*0.012, p.y*3.4, p.z*2.2 - uTime*0.01));
        float n2 = fbm3(vec3(p.x*3.5 - uTime*0.008, p.y*1.6 + 3.0, p.z*3.0));
        float band = smoothstep(.25, .85, n) * smoothstep(-.35,.25,y) * smoothstep(.75,.05,y);
        vec3 cobalt = vec3(0.10,0.22,0.95);
        vec3 violet = vec3(0.42,0.20,0.95);
        vec3 aqua   = vec3(0.10,0.75,0.95);
        vec3 peach  = vec3(1.0,0.55,0.42);
        vec3 aur = mix(cobalt, violet, smoothstep(.3,.7,n2));
        aur = mix(aur, aqua, smoothstep(.62,.85,n) * .6);
        aur = mix(aur, peach, smoothstep(.7,.9,n2) * .35);
        vec3 col = base + aur * band * .55;
        col += vec3(0.05,0.08,0.2) * pow(1.0 - abs(y), 6.0) * .5;
        gl_FragColor = vec4(col * uIntro, 1.0);
      }`,
  });
  return new THREE.Mesh(geo, mat);
}

function stars(count = 2600) {
  const g = new THREE.BufferGeometry();
  const pos = new Float32Array(count * 3), sz = new Float32Array(count), ph = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const u = Math.random() * 2 - 1, t = Math.random() * Math.PI * 2, r = 30 + Math.random() * 25;
    const s = Math.sqrt(1 - u * u);
    pos.set([Math.cos(t) * s * r, u * r, Math.sin(t) * s * r], i * 3);
    sz[i] = Math.random() ** 3 * 2.4 + 0.4;
    ph[i] = Math.random() * 6.28;
  }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aSize', new THREE.BufferAttribute(sz, 1));
  g.setAttribute('aPh', new THREE.BufferAttribute(ph, 1));
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uPR: { value: 1 }, uA: { value: 1 } },
    vertexShader: `attribute float aSize; attribute float aPh; uniform float uTime; uniform float uPR; varying float vA;
      void main(){ vec4 mv = modelViewMatrix*vec4(position,1.); gl_Position = projectionMatrix*mv;
      vA = .45 + .55*sin(uTime*1.3 + aPh); gl_PointSize = aSize * uPR * 1.6; }`,
    fragmentShader: `varying float vA; uniform float uA; void main(){ float d = length(gl_PointCoord-.5); float a = smoothstep(.5,0.,d);
      gl_FragColor = vec4(vec3(.8,.88,1.), a*a*vA*uA); }`,
  });
  return new THREE.Points(g, m);
}

function dust(count = 420) {
  const g = new THREE.BufferGeometry();
  const pos = new Float32Array(count * 3), seed = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    pos.set([(Math.random() - 0.5) * 14, (Math.random() - 0.5) * 9, (Math.random() - 0.5) * 8], i * 3);
    seed[i] = Math.random();
  }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uPR: { value: 1 }, uA: { value: 1 } },
    vertexShader: `attribute float aSeed; uniform float uTime; uniform float uPR; varying float vS;
      void main(){ vec3 p = position; p.y += sin(uTime*.25 + aSeed*20.)*.25; p.x += cos(uTime*.18 + aSeed*12.)*.25;
      vec4 mv = modelViewMatrix*vec4(p,1.); gl_Position = projectionMatrix*mv; vS = aSeed;
      gl_PointSize = (1.5 + aSeed*5.) * uPR / -mv.z; }`,
    fragmentShader: `varying float vS; uniform float uA; void main(){ float d = length(gl_PointCoord-.5); float a = smoothstep(.5,.0,d);
      vec3 c = mix(vec3(.55,.75,1.), vec3(.8,.65,1.), vS); gl_FragColor = vec4(c, a*.22*uA); }`,
  });
  return new THREE.Points(g, m);
}

function grid() {
  const geo = new THREE.PlaneGeometry(40, 40);
  geo.rotateX(-Math.PI / 2);
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uA: { value: 0 } },
    vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix*vec4(position,1.); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `varying vec3 vW; uniform float uA;
      float g(vec2 p, float s){ vec2 q = abs(fract(p/s - .5) - .5) / fwidth(p/s); return 1. - min(min(q.x,q.y),1.); }
      void main(){ float d = length(vW.xz); float f = smoothstep(9.,0.5,d);
        float l = g(vW.xz, .25)*.35 + g(vW.xz, 1.)*.9;
        gl_FragColor = vec4(vec3(.35,.62,1.)*l, l*f*uA*.28); }`,
  });
  const mesh = new THREE.Mesh(geo, m);
  mesh.position.y = -2.3;
  return mesh;
}

function orbitRings() {
  const grp = new THREE.Group();
  const mk = (r, dash, op) => {
    const pts = [];
    for (let i = 0; i <= 256; i++) { const a = (i / 256) * Math.PI * 2; pts.push(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, 0)); }
    const g = new THREE.BufferGeometry().setFromPoints(pts);
    const m = dash
      ? new THREE.LineDashedMaterial({ color: 0x9fc8ff, dashSize: 0.05, gapSize: 0.09, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false })
      : new THREE.LineBasicMaterial({ color: 0x9fc8ff, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false });
    const l = new THREE.Line(g, m);
    if (dash) l.computeLineDistances();
    l.userData.base = op;
    return l;
  };
  const a = mk(2.35, true, 0.55), b = mk(2.7, false, 0.16), c = mk(3.15, true, 0.3);
  b.rotation.x = 0.08; c.rotation.y = 0.12;
  grp.add(a, b, c);
  // tick marks
  const ticks = [];
  for (let i = 0; i < 72; i++) {
    const t = (i / 72) * Math.PI * 2, r1 = 2.5, r2 = i % 6 === 0 ? 2.62 : 2.55;
    ticks.push(new THREE.Vector3(Math.cos(t) * r1, Math.sin(t) * r1, 0), new THREE.Vector3(Math.cos(t) * r2, Math.sin(t) * r2, 0));
  }
  const tl = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(ticks),
    new THREE.LineBasicMaterial({ color: 0xbfd8ff, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }));
  tl.userData.base = 0.35;
  grp.add(tl);
  return grp;
}

/* --------------------------- Studio env ---------------------------- */
// A hand-built light studio for reflections/refraction: brand-tinted dome
// plus soft strip lights, so highlights stay controlled (no blown hotspots).
function studioEnvScene() {
  const sc = new RoomEnvironment();
  const strip = (w, h, color, k, pos) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), side: THREE.DoubleSide }));
    m.position.set(...pos); m.lookAt(0, 0, 0); sc.add(m);
  };
  strip(0.8, 6, '#6fb6ff', 9, [-6.5, 1, 2]);
  strip(0.8, 5, '#a08cff', 8, [6.5, 0, -2]);
  strip(5, 0.6, '#ffb08f', 5, [2, -5.5, 3]);
  return sc;
}

/* ----------------------------- Post FX ----------------------------- */
const FinalShader = {
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) }, uCA: { value: 0.0022 }, uStreak: { value: 1 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uTime; uniform vec2 uRes; uniform float uCA; uniform float uStreak; varying vec2 vUv;
    float rnd(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
    void main(){
      vec2 c = vUv - .5; float d = length(c);
      vec2 off = c * d * uCA * 6.0;
      vec3 col;
      col.r = texture2D(tDiffuse, vUv + off).r;
      col.g = texture2D(tDiffuse, vUv).g;
      col.b = texture2D(tDiffuse, vUv - off).b;
      // anamorphic lens streak: horizontal smear of the brightest highlights
      if (uStreak > 0.001) {
        vec3 st = vec3(0.);
        float px = 9.0 / uRes.x;
        for (int i = 1; i <= 14; i++) {
          float fi = float(i); float w = exp(-fi * 0.2);
          vec3 a = texture2D(tDiffuse, vUv + vec2(fi * px, 0.)).rgb;
          vec3 b = texture2D(tDiffuse, vUv - vec2(fi * px, 0.)).rgb;
          st += (max(a - 1.7, 0.) + max(b - 1.7, 0.)) * w;
        }
        col += vec3(.42, .66, 1.) * min(dot(st, vec3(.333)) * .1, .35) * uStreak;
      }
      float vig = smoothstep(1.05, .25, d);
      col *= mix(.55, 1., vig);
      col += (rnd(vUv*uRes + fract(uTime)*100.) - .5) * .018;
      gl_FragColor = vec4(col, 1.);
    }`,
};

/* ------------------------------ Stage ------------------------------ */
export function createStage(canvas, labelsEl, opts = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', alpha: false });
  let PR = opts.pixelRatio || Math.min(window.devicePixelRatio || 1, 1.75);
  const coarse = matchMedia('(pointer: coarse)').matches;
  if (coarse) PR = Math.min(PR, 1.5);
  renderer.setPixelRatio(PR);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(S.fov, 1, 0.1, 200);
  camera.position.set(0, 0, 8.2);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(studioEnvScene(), 0.03).texture;
  scene.environment = env;
  scene.environmentIntensity = 0.78;
  scene.environmentRotation = new THREE.Euler(0.25, 0.7, 0);

  const U = {
    uDissolve: { value: 1 }, uScanY: { value: -3 }, uScanOn: { value: 0 }, uTime: { value: 0 },
    uEdge: { value: new THREE.Color('#6fc1ff') },
  };
  const skyU = { uTime: { value: 0 }, uIntro: { value: 0 } };
  scene.add(skySphere(skyU));
  const starPts = stars();
  scene.add(starPts);
  const dustPts = dust();
  scene.add(dustPts);
  const gridMesh = grid();
  scene.add(gridMesh);

  // lights for extra specular shape on metal
  const key = new THREE.DirectionalLight(0xdbe6ff, 1.6); key.position.set(4, 5, 6); scene.add(key);
  const rim = new THREE.DirectionalLight(0x9b7dff, 2.2); rim.position.set(-6, 2, -4); scene.add(rim);
  const fill = new THREE.PointLight(0x4fb6ff, 18, 14); fill.position.set(-2.5, -2, 3); scene.add(fill);

  const outer = new THREE.Group();
  const inner = new THREE.Group();
  outer.add(inner);
  scene.add(outer);

  const { parts, mat, rebuild } = buildPart(U);
  parts.forEach((p) => inner.add(p));

  const rings = orbitRings();
  outer.add(rings);

  // laser scan sheet for the verify pass
  const laser = new THREE.Mesh(
    new THREE.PlaneGeometry(5.2, 0.9),
    new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { uA: { value: 0 } },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `varying vec2 vUv; uniform float uA;
        void main(){ float y = abs(vUv.y - .5) * 2.; float x = smoothstep(0., .18, vUv.x) * smoothstep(1., .82, vUv.x);
          float core = exp(-y*y*900.); float halo = exp(-y*y*14.) * .22;
          gl_FragColor = vec4(vec3(.35,.78,1.) * (core*2.2 + halo), (core + halo) * x * uA); }`,
    })
  );
  laser.position.z = 0.45;
  outer.add(laser);

  const dims = dimLines();
  outer.add(dims.lines);
  const labelEls = dims.anchors.map(() => {
    const el = document.createElement('div');
    el.className = 'dimlabel mono';
    labelsEl.appendChild(el);
    return el;
  });
  function setGear(p) {
    const V = visual({ ...GEAR_DEFAULT, ...p });
    rebuild(V);
    dims.update(V);
    dims.anchors.forEach((a, i) => { labelEls[i].textContent = a.t; labelEls[i]._w = 0; });
    return V;
  }
  setGear(GEAR_DEFAULT);
  document.fonts?.ready.then(() => labelEls.forEach((el) => { el._w = 0; }));

  // composer
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.35, 0.55, 0.92);
  composer.addPass(bloom);
  const fin = new ShaderPass(FinalShader);
  composer.addPass(fin);
  composer.addPass(new OutputPass());

  let W = 1, H = 1;
  function resize() {
    W = window.innerWidth; H = window.innerHeight;
    renderer.setSize(W, H, false);
    composer.setSize(W, H);
    composer.setPixelRatio(PR);
    bloom.resolution.set(W * PR * 0.5, H * PR * 0.5);
    fin.uniforms.uRes.value.set(W * PR, H * PR);
    camera.aspect = W / H;
    camera.updateProjectionMatrix();
    starPts.material.uniforms.uPR.value = PR;
    dustPts.material.uniforms.uPR.value = PR * H * 0.012;
  }
  resize();
  window.addEventListener('resize', resize);

  // pointer parallax
  const ptr = { x: 0, y: 0, sx: 0, sy: 0 };
  window.addEventListener('pointermove', (e) => {
    ptr.x = (e.clientX / W) * 2 - 1;
    ptr.y = (e.clientY / H) * 2 - 1;
  });

  // drag to spin: a spring pulls the part back to its scripted pose
  const drag = { on: false, lx: 0, ly: 0, ry: 0, rx: 0, vy: 0, vx: 0 };
  function bindDrag(el) {
    el.addEventListener('pointerdown', (e) => {
      drag.on = true; drag.lx = e.clientX; drag.ly = e.clientY;
      el.setPointerCapture?.(e.pointerId);
      document.documentElement.classList.add('is-dragging');
    });
    el.addEventListener('pointermove', (e) => {
      if (!drag.on) return;
      drag.vy += (e.clientX - drag.lx) * 0.0016;
      drag.vx += (e.clientY - drag.ly) * 0.0011;
      drag.lx = e.clientX; drag.ly = e.clientY;
    });
    const up = () => { drag.on = false; document.documentElement.classList.remove('is-dragging'); };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
  }

  // adaptive quality: drop resolution and lens effects if the GPU can't hold ~45 fps
  const perf = { n: 0, acc: 0, tier: 2 };
  function degrade() {
    perf.tier--;
    PR = Math.max(1, PR * 0.75);
    renderer.setPixelRatio(PR);
    resize();
    fin.uniforms.uStreak.value = perf.tier >= 2 ? 1 : 0;
    if (perf.tier <= 0) { mat.dispersion = 0.01; bloom.enabled = false; }
  }

  const glass = new THREE.Color('#ffffff');
  const steel = new THREE.Color('#a9b2c4');
  const tmpV = new THREE.Vector3();
  const look = new THREE.Vector3();
  const clock = new THREE.Clock();
  let spinA = 0;
  let running = true;
  document.addEventListener('visibilitychange', () => { running = !document.hidden; if (running) clock.getDelta(); });

  // opts.manual: no rAF loop; the caller advances a fixed clock with step(dt)
  // so offline capture (the ad renderer) is frame-exact.
  function loop() {
    requestAnimationFrame(loop);
    if (!running) return;
    const rawDt = clock.getDelta();
    frame(rawDt, clock.elapsedTime);
  }
  let manualT = 0;
  function frame(rawDt, t) {
    const dt = Math.min(rawDt, 0.05);
    if (!opts.manual && S.intro > 0.99 && perf.tier > 0) {
      perf.n++; perf.acc += rawDt;
      if (perf.n === 90) { if (perf.acc / perf.n > 1 / 42) degrade(); perf.n = 0; perf.acc = 0; }
    }
    // drag spring
    drag.ry += drag.vy; drag.rx += drag.vx;
    if (!drag.on) { drag.vy += -drag.ry * 0.012; drag.vx += -drag.rx * 0.02; }
    drag.vy *= 0.9; drag.vx *= 0.88;

    ptr.sx += (ptr.x - ptr.sx) * 0.04;
    ptr.sy += (ptr.y - ptr.sy) * 0.04;

    // part
    spinA += S.spin * dt;
    inner.rotation.z = spinA;
    outer.position.set(S.gx, S.gy + Math.sin(t * 0.6) * 0.06, S.gz);
    const ii = 1 - Math.pow(1 - S.intro, 3);
    outer.rotation.set(S.rx + ptr.sy * 0.12 + drag.rx, S.ry + ptr.sx * 0.18 + (1 - ii) * 1.4 + drag.ry, S.rz);
    outer.scale.setScalar(S.scale * (0.55 + 0.45 * ii));

    const ease = (x) => x * x * (3 - 2 * x);
    parts.forEach((p, i) => {
      const e = ease(Math.min(1, Math.max(0, S.explode * 1.15 - i * 0.025)));
      p.position.z = p.userData.explodeZ * e;
      const lines = p.children[1];
      const w = Math.min(1, Math.max(0, S.wire * 1.25 - i * 0.04));
      lines.geometry.setDrawRange(0, Math.floor(p.userData.total * w / 2) * 2);
      lines.material.opacity = S.wireAlpha;
      lines.visible = S.wireAlpha > 0.002;
    });

    U.uDissolve.value = S.dissolve;
    U.uScanY.value = S.scanY;
    U.uScanOn.value = S.scanOn;
    U.uTime.value = t;
    const mtl = S.metal;
    // keep transmission/dispersion above 0 so the shader never recompiles mid-scroll
    mat.transmission = Math.max(0.002, 1 - mtl);
    mat.metalness = mtl;
    mat.roughness = 0.04 + mtl * 0.3;
    mat.iridescence = 0.55 * (1 - mtl) + 0.12 * mtl;
    mat.dispersion = Math.max(0.01, 4.5 * (1 - mtl));
    mat.color.copy(glass).lerp(steel, mtl);
    mat.envMapIntensity = 1.1 + mtl * 0.8;
    mat.visible = S.dissolve < 0.999;

    rings.rotation.z = -t * 0.05;
    rings.children.forEach((l, i) => {
      l.material.opacity = l.userData.base * S.rings;
      if (i === 2) l.rotation.z = t * 0.08;
    });
    rings.visible = S.rings > 0.002;

    laser.position.y = S.scanY;
    laser.material.uniforms.uA.value = S.scanOn * Math.min(1, Math.max(0, 1.6 - Math.abs(S.scanY) * 0.6));
    laser.visible = S.scanOn > 0.002;

    dims.lines.material.opacity = S.dims * 0.9;
    dims.lines.visible = S.dims > 0.002;

    gridMesh.material.uniforms.uA.value = S.grid;
    gridMesh.visible = S.grid > 0.002;
    dustPts.material.uniforms.uTime.value = t;
    dustPts.material.uniforms.uA.value = S.dust * S.intro;
    starPts.material.uniforms.uTime.value = t;
    starPts.material.uniforms.uA.value = S.intro;
    skyU.uTime.value = t;
    skyU.uIntro.value = S.intro;
    starPts.rotation.y = t * 0.004;

    // camera
    camera.position.set(S.cx + ptr.sx * 0.35, S.cy - ptr.sy * 0.22, S.cz);
    look.set(S.lx, S.ly, S.lz);
    camera.lookAt(look);
    if (camera.fov !== S.fov) { camera.fov = S.fov; camera.updateProjectionMatrix(); }

    bloom.strength = S.bloom * 0.55;
    renderer.toneMappingExposure = S.exposure * (0.2 + 0.8 * S.intro);
    fin.uniforms.uTime.value = t;

    // projected labels
    outer.updateMatrixWorld();
    dims.anchors.forEach((a, i) => {
      const el = labelEls[i];
      const k = Math.min(1, Math.max(0, S.dims * 1.6 - i * 0.18));
      if (k <= 0.001) { el.style.opacity = 0; return; }
      tmpV.copy(a.p).applyMatrix4(outer.matrixWorld).project(camera);
      // keep the whole pill on screen (narrow phones clip the right-hand label)
      if (!el._w) el._w = el.offsetWidth;
      const half = el._w / 2 + 10;
      const x = Math.min(W - half, Math.max(half, (tmpV.x * 0.5 + 0.5) * W)), y = (-tmpV.y * 0.5 + 0.5) * H;
      el.style.opacity = k;
      el.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -120%) scale(${0.9 + 0.1 * k})`;
    });

    composer.render();
  }
  if (opts.manual) frame(1 / 60, 0); else loop();
  const step = (dt) => { manualT += dt; frame(dt, manualT); };

  return { renderer, scene, camera, bindDrag, setGear, step };
}
