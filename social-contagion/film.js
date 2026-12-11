// "أشياء معدية تنتقل إليك دون أن تلمسك" — 9:16 scientific motion-graphics film.
// Everything is a pure function of time t: window.renderAt(t) draws one frame (capture.mjs records it).
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const W = 1080, H = 1920, DURATION = 72; // film time; output time comes from timing.json
const TIMING = await (await fetch('timing.json')).json();
const toFilm = (T) => { const s = TIMING.seg.find(x => T < x[3]) || TIMING.seg.at(-1); return s[0] + (T - s[2]) * (s[1] - s[0]) / (s[3] - s[2]); };
const ORANGE = 0xff8a2a, CYAN = 0x8fd0ff;

// ---------- math ----------
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, k) => a + (b - a) * k;
const ss = (a, b, t) => { const k = clamp((t - a) / (b - a)); return k * k * (3 - 2 * k); };
const win = (t, a, b, f = 0.3) => ss(a, a + f, t) * (1 - ss(b - f, b, t)); // fade in at a, out at b
const rnd = (s => () => (s = (s * 16807) % 2147483647) / 2147483647)(7);
const V = (x, y, z) => new THREE.Vector3(x, y, z);

// ---------- renderer ----------
const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('c'), antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1); renderer.setSize(W, H, false);
const scene = new THREE.Scene();
{ // navy radial gradient background
  const cv = document.createElement('canvas'); cv.width = 270; cv.height = 480;
  const g = cv.getContext('2d'), gr = g.createRadialGradient(135, 200, 10, 135, 220, 330);
  gr.addColorStop(0, '#11295a'); gr.addColorStop(0.45, '#081633'); gr.addColorStop(1, '#02060f');
  g.fillStyle = gr; g.fillRect(0, 0, 270, 480);
  scene.background = new THREE.CanvasTexture(cv); scene.background.colorSpace = THREE.SRGBColorSpace;
}
const camera = new THREE.PerspectiveCamera(34, W / H, 0.05, 200);
scene.add(camera);
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(W / 2, H / 2), 0.5, 0.45, 0.5);
composer.addPass(bloom);
composer.addPass(new OutputPass());

// ---------- materials ----------
function holo() {
  return new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(CYAN) }, uBase: { value: new THREE.Color(0x0a1d3e) },
      uGlow: { value: 0 }, uGlowColor: { value: new THREE.Color(ORANGE) }, uOpacity: { value: 1 } },
    vertexShader: `varying vec3 vN; varying vec3 vV; varying vec3 vW;
      void main(){ vec4 mv = modelViewMatrix*vec4(position,1.); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz);
      vW = (modelMatrix*vec4(position,1.)).xyz; gl_Position = projectionMatrix*mv; }`,
    fragmentShader: `uniform vec3 uColor,uBase,uGlowColor; uniform float uGlow,uOpacity; varying vec3 vN; varying vec3 vV; varying vec3 vW;
      void main(){ vec3 n = normalize(vN); float f = pow(1.-max(dot(n,normalize(vV)),0.),2.4);
      float lit = max(dot(n, normalize(vec3(.35,.6,.75))),0.);
      vec3 rim = mix(uColor, uGlowColor, uGlow);
      vec3 base = mix(uBase, uGlowColor*.16, uGlow*.6);
      float scan = .5+.5*sin(vW.y*90.);
      vec3 c = base + lit*rim*.16 + f*rim*(.85+.25*uGlow) + scan*rim*.03;
      gl_FragColor = vec4(c, uOpacity); }`,
    transparent: true,
  });
}
const glowTex = (() => {
  const cv = document.createElement('canvas'); cv.width = cv.height = 128;
  const g = cv.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(cv);
})();
function glow(color, size) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  s.scale.setScalar(size); return s;
}
const add = (m) => new THREE.MeshBasicMaterial({ color: m, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });

// ---------- people ----------
const G = {
  torso: new THREE.CapsuleGeometry(0.4, 0.75, 8, 28), neck: new THREE.CylinderGeometry(0.11, 0.13, 0.3, 16),
  head: new THREE.SphereGeometry(1, 48, 32), upper: new THREE.CapsuleGeometry(0.1, 0.42, 6, 16),
  fore: new THREE.CapsuleGeometry(0.088, 0.38, 6, 16), hand: new THREE.SphereGeometry(0.11, 20, 14),
  eye: new THREE.SphereGeometry(1, 16, 10), brow: new THREE.BoxGeometry(0.12, 0.022, 0.02),
  ring: new THREE.TorusGeometry(0.5, 0.012, 8, 80), sring: new THREE.TorusGeometry(1, 0.014, 6, 64),
};
const SH_Y = 1.6, UP = 0.6, FORE = 0.56;
const _e = new THREE.Euler(), _f = new THREE.Vector3(), _h = new THREE.Vector3();
function fk(side, a, out) { // hand position in body space for angles a=[sx,sz,ex]
  _f.set(0, -FORE, 0).applyEuler(_e.set(a[2], 0, 0)); _f.y -= UP;
  _f.applyEuler(_e.set(a[0], 0, a[1]));
  return out.set(side ? 0.5 : -0.5, SH_Y, 0).add(_f);
}
function solveIK(side, target) { // deterministic coordinate descent, good enough for 2-bone arms
  const lim = [[-2.8, 0.5], side ? [-1.5, 0.4] : [-0.4, 1.5], [-2.7, 0]];
  const a = [-0.9, side ? -0.3 : 0.3, -1.2];
  const d = (x) => fk(side, x, _h).distanceTo(target);
  let bd = d(a), step = 0.5;
  for (let it = 0; it < 120 && step > 0.004; it++) {
    let imp = false;
    for (let k = 0; k < 3; k++) for (const s of [1, -1]) {
      const c = a.slice(); c[k] = clamp(c[k] + s * step, lim[k][0], lim[k][1]);
      const cd = d(c); if (cd < bd) { bd = cd; a[k] = c[k]; imp = true; }
    }
    if (!imp) step *= 0.5;
  }
  return a;
}
function mouthShapes(open, smile) {
  const n = 16, w = 0.11 * (1 - 0.32 * open) * (1 + 0.14 * Math.max(smile, 0)), up = [], lo = [];
  for (let i = 0; i <= n; i++) {
    const u = -1 + 2 * i / n, x = u * w, c = smile * 0.04 * u * u - smile * 0.018, b = 1 - u * u;
    up.push([x, c + open * 0.035 * b]); lo.push([x, c - open * 0.17 * b]);
  }
  const outer = new THREE.Shape(); outer.moveTo(up[0][0] * 1.06, up[0][1]);
  up.forEach(([x, y]) => outer.lineTo(x * 1.04, y + 0.01));
  [...lo].reverse().forEach(([x, y]) => outer.lineTo(x * 1.04, y - 0.01));
  let inner = null;
  if (open > 0.03) { inner = new THREE.Shape(); inner.moveTo(up[0][0], up[0][1]); up.forEach(([x, y]) => inner.lineTo(x, y)); [...lo].reverse().forEach(([x, y]) => inner.lineTo(x, y)); }
  return [outer, inner];
}
function makePerson({ face = true, ring = true } = {}) {
  const mat = holo(), g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const M = (geo, parent, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m; };
  M(G.torso, body, 0, 1.0).scale.set(1.04, 1, 0.58);
  M(G.neck, body, 0, 1.82);
  const headG = new THREE.Group(); headG.position.y = 2.25; body.add(headG);
  M(G.head, headG).scale.set(0.36, 0.45, 0.4);
  const arms = [0, 1].map(side => {
    const sh = new THREE.Group(); sh.position.set(side ? 0.5 : -0.5, SH_Y, 0); body.add(sh);
    M(G.upper, sh, 0, -0.3); const el = new THREE.Group(); el.position.y = -UP; sh.add(el);
    M(G.fore, el, 0, -0.26); M(G.hand, el, 0, -FORE).scale.set(0.9, 1.15, 0.7);
    return { sh, el };
  });
  const p = { g, body, headG, mat, arms, feat: [], key: '' };
  if (ring) { const r = new THREE.Mesh(G.ring, add(CYAN)); r.rotation.x = Math.PI / 2; r.position.y = 0.2; r.scale.z = 1; g.add(r); p.ringMesh = r; }
  if (face) {
    const fm = () => { const m = new THREE.MeshBasicMaterial({ color: 0xb8dcff, transparent: true }); p.feat.push(m); return m; };
    p.eyeMat = fm(); p.lipMat = fm(); p.inMat = new THREE.MeshBasicMaterial({ color: 0x01040b, transparent: true }); p.feat.push(p.inMat);
    p.eyes = [-1, 1].map(s => { const e = new THREE.Mesh(G.eye, p.eyeMat); e.position.set(s * 0.13, 0.05, 0.372); headG.add(e); return e; });
    p.brows = [-1, 1].map(s => { const b = new THREE.Mesh(G.brow, p.eyeMat); b.position.set(s * 0.13, 0.16, 0.35); headG.add(b); return b; });
    M(G.eye, headG, 0, -0.05, 0.385).scale.set(0.045, 0.08, 0.05); // nose
    p.lips = new THREE.Mesh(new THREE.BufferGeometry(), p.lipMat); p.lips.position.set(0, -0.2, 0.362);
    p.inner = new THREE.Mesh(new THREE.BufferGeometry(), p.inMat); p.inner.position.set(0, -0.2, 0.366);
    headG.add(p.lips, p.inner);
  }
  // state: open/smile/eye/brow/worry/glow/opacity
  p.set = (s = {}) => {
    const st = { open: 0, smile: 0.15, eye: 1, brow: 0, worry: 0, glow: 0, op: 1, ...s };
    mat.uniforms.uGlow.value = st.glow; mat.uniforms.uOpacity.value = st.op;
    if (p.ringMesh) { p.ringMesh.material.opacity = 0.5 * st.op; p.ringMesh.material.color.set(CYAN).lerp(new THREE.Color(mat.uniforms.uGlowColor.value), st.glow); }
    if (!face) return p;
    p.feat.forEach(m => m.opacity = st.op);
    p.eyeMat.color.set(0xb8dcff).lerp(new THREE.Color(0xffc290), st.glow * 0.5); p.lipMat.color.copy(p.eyeMat.color);
    p.eyes.forEach(e => e.scale.set(0.045, 0.026 * Math.max(st.eye, 0.08), 0.018));
    p.brows.forEach((b, i) => { b.position.y = 0.16 + st.brow * 0.05; b.rotation.z = (i ? -1 : 1) * st.worry * 0.38; });
    const k = st.open.toFixed(3) + st.smile.toFixed(3);
    if (k !== p.key) {
      p.key = k; const [o, inn] = mouthShapes(st.open, st.smile);
      p.lips.geometry.dispose(); p.lips.geometry = new THREE.ShapeGeometry(o);
      p.inner.geometry.dispose(); p.inner.geometry = inn ? new THREE.ShapeGeometry(inn) : new THREE.BufferGeometry();
    }
    return p;
  };
  // arm i reaches body-space target with weight k (0 = hanging)
  p.reach = (i, target, k = 1) => {
    const rest = [0.02, i ? 0.12 : -0.12, -0.15], a = target && k > 0 ? solveIK(i, target) : rest;
    const r = rest.map((v, j) => lerp(v, a[j], k));
    p.arms[i].sh.rotation.set(r[0], 0, r[1]); p.arms[i].el.rotation.x = r[2];
  };
  p.world = (x, y, z) => { g.updateMatrixWorld(true); return headG.localToWorld(V(x, y, z)); };
  p.reach(0, null); p.reach(1, null); p.set();
  return p;
}
function place(p, x, z, ry = 0, y = 0) { p.g.position.set(x, y, z); p.g.rotation.y = ry; return p; }
const faceAt = (from, to) => Math.atan2(to.x - from.x, to.z - from.z);

// ---------- links (light lines that show "B sees A") ----------
function makeLink(a, b, { lift = 0.4, color = CYAN, r = 0.01, arrow = true } = {}) {
  const mid = a.clone().add(b).multiplyScalar(0.5); mid.y += lift;
  const curve = new THREE.QuadraticBezierCurve3(a, mid, b), g = new THREE.Group();
  const geo = new THREE.TubeGeometry(curve, 80, r, 6, false), mat = add(color);
  const tube = new THREE.Mesh(geo, mat), pk = glow(color, 0.32);
  const head = new THREE.Mesh(new THREE.ConeGeometry(r * 4, r * 11, 12), add(color));
  head.position.copy(b); head.quaternion.setFromUnitVectors(V(0, 1, 0), curve.getTangent(1));
  g.add(tube, pk, head);
  return {
    g, set(draw, packet = -1, op = 1) {
      const n = geo.index.count; geo.setDrawRange(0, Math.floor(n * clamp(draw) / 6) * 6);
      mat.opacity = 0.75 * op; head.visible = arrow && draw > 0.98; head.material.opacity = op;
      pk.visible = packet > 0 && packet < 1 && op > 0; if (pk.visible) pk.position.copy(curve.getPoint(packet));
      pk.material.opacity = op; g.visible = draw > 0 && op > 0;
    },
  };
}

// ---------- brain (illustrative point cloud) ----------
function makeBrain() {
  const pts = [], rs = [];
  const push = (x, y, z) => { pts.push(x, y, z); rs.push(rnd()); };
  const sph = () => { let x, y, z, l; do { x = rnd() * 2 - 1; y = rnd() * 2 - 1; z = rnd() * 2 - 1; l = x * x + y * y + z * z; } while (l > 1 || l < 1e-3); l = Math.sqrt(l); return [x / l, y / l, z / l]; };
  for (let i = 0; i < 7000; i++) {
    const s = i % 2 ? 1 : -1, [x, y, z] = sph(), shell = i % 6 === 0 ? 0.35 + 0.6 * rnd() : 1;
    let px = x * 0.38, py = y * 0.52, pz = z * 0.82;
    const fold = 1 + 0.07 * Math.sin(px * 26 + py * 9) * Math.sin(pz * 17 + py * 13) + 0.03 * Math.sin(py * 40 + pz * 30);
    px *= fold * shell; py *= fold * shell; pz *= fold * shell;
    if (py < -0.22) py = -0.22 + (py + 0.22) * 0.45;
    if (x * s < -0.6) continue; // flatten inner wall of each hemisphere
    push(px + s * 0.3, py + 0.05, pz);
  }
  for (let i = 0; i < 1100; i++) { const [x, y, z] = sph(); const f = 1 + 0.06 * Math.sin(y * 60); push(x * 0.48 * f, -0.38 + y * 0.18 * f, -0.58 + z * 0.28); }
  for (let i = 0; i < 400; i++) { const a = rnd() * 6.283, h = rnd(); push(Math.cos(a) * 0.1, -0.35 - h * 0.6, -0.25 - h * 0.12 + Math.sin(a) * 0.1); }
  const uni = { uTime: { value: 0 }, uWave: { value: -9 }, uAmp: { value: 0 }, uOp: { value: 0 }, uSize: { value: 12 } };
  const vs = `uniform float uTime,uWave,uAmp,uSize; attribute float aR; varying float vB; varying float vHot;
    void main(){ vec4 mv = modelViewMatrix*vec4(position,1.); float d = position.z-uWave; float w = exp(-d*d*14.)*uAmp;
    vB = .28+.18*sin(uTime*3.+aR*40.)+w*1.3; vHot = w; gl_PointSize = uSize*(.5+aR*.9)*(1.+w*.8)/(-mv.z); gl_Position = projectionMatrix*mv; }`;
  const fs = (pt) => `uniform float uOp; varying float vB; varying float vHot;
    void main(){ ${pt ? 'float r = length(gl_PointCoord-.5); if(r>.5) discard; float a = smoothstep(.5,.0,r);' : 'float a = .35;'}
    vec3 c = mix(vec3(.3,.68,1.), vec3(1.,.58,.18), clamp(vHot,0.,1.)); gl_FragColor = vec4(c*vB, a*uOp); }`;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); geo.setAttribute('aR', new THREE.Float32BufferAttribute(rs, 1));
  const common = { uniforms: uni, vertexShader: vs, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };
  const points = new THREE.Points(geo, new THREE.ShaderMaterial({ ...common, fragmentShader: fs(true) }));
  const seg = [], sr = [], N = pts.length / 3;
  for (let i = 0; i < 1500; i++) { // neural links between nearby points
    const a = Math.floor(rnd() * N); let best = -1, bd = 0.04;
    for (let j = 0; j < 80; j++) { const b = Math.floor(rnd() * N); const dx = pts[a * 3] - pts[b * 3], dy = pts[a * 3 + 1] - pts[b * 3 + 1], dz = pts[a * 3 + 2] - pts[b * 3 + 2], d = dx * dx + dy * dy + dz * dz; if (d < bd && d > 0.002) { bd = d; best = b; } }
    if (best >= 0) { seg.push(...pts.slice(a * 3, a * 3 + 3), ...pts.slice(best * 3, best * 3 + 3)); const r = rnd(); sr.push(r, r); }
  }
  const lg = new THREE.BufferGeometry();
  lg.setAttribute('position', new THREE.Float32BufferAttribute(seg, 3)); lg.setAttribute('aR', new THREE.Float32BufferAttribute(sr, 1));
  const lines = new THREE.LineSegments(lg, new THREE.ShaderMaterial({ ...common, fragmentShader: fs(false) }));
  const g = new THREE.Group(); g.add(points, lines);
  return { g, uni };
}

// ---------- dust that floats in front of the camera ----------
{
  const n = 500, p = [], r = [];
  for (let i = 0; i < n; i++) { p.push((rnd() - 0.5) * 6, (rnd() - 0.5) * 10, -1.5 - rnd() * 12); r.push(rnd()); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); geo.setAttribute('aR', new THREE.Float32BufferAttribute(r, 1));
  const dust = new THREE.Points(geo, new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `uniform float uTime; attribute float aR; varying float vA;
      void main(){ vec3 q = position; q.x += sin(uTime*.2+aR*30.)*.4; q.y = mod(q.y + uTime*(.05+aR*.08) + 5., 10.) - 5.;
      vec4 mv = modelViewMatrix*vec4(q,1.); vA = .25+.35*aR; gl_PointSize = (4.+aR*10.)/(-mv.z)*6.; gl_Position = projectionMatrix*mv; }`,
    fragmentShader: `varying float vA; void main(){ float r = length(gl_PointCoord-.5); if(r>.5) discard; gl_FragColor = vec4(.55,.75,1., smoothstep(.5,0.,r)*vA); }`,
  }));
  camera.add(dust); window.__dust = dust;
}

// ---------- camera ----------
function cam(t, keys) { // keys: [t, [pos], [look]]
  let i = 0; while (i < keys.length - 2 && t > keys[i + 1][0]) i++;
  const [t0, p0, l0] = keys[i], [t1, p1, l1] = keys[i + 1], k = ss(t0, t1, t);
  const L = (a, b) => V(lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k));
  const pos = L(p0, p1).add(V(Math.sin(t * 0.7) * 0.025, Math.sin(t * 0.53) * 0.02, 0));
  camera.position.copy(pos); camera.lookAt(L(l0, l1));
}

// ---------- scenes ----------
const scenes = [];
const S = (t0, t1, build) => { const g = new THREE.Group(); scene.add(g); const update = build(g); scenes.push({ t0, t1, g, update }); };
const rings = (g, n = 3) => Array.from({ length: n }, () => { const m = new THREE.Mesh(G.sring, add(CYAN)); g.add(m); return m; });
function soundRings(rs, p, t, start, color = ORANGE) { // audible laughter = expanding sound rings from the mouth
  rs.forEach((m, i) => {
    const ph = ((t - start) * 1.4 + i / rs.length) % 1, on = t > start;
    m.visible = on; if (!on) return;
    m.position.copy(p.world(0, -0.2, 0.45)); m.quaternion.copy(p.headG.getWorldQuaternion(new THREE.Quaternion()));
    m.scale.setScalar(0.08 + ph * 0.55); m.material.color.set(color); m.material.opacity = (1 - ph) * 0.8 * ss(start, start + 0.3, t);
  });
}

// 1) intro: one person, a crowd, light lines between them
let net;
S(0, 7, (g) => {
  const c = makePerson(); g.add(c.g);
  const ring = Array.from({ length: 8 }, (_, i) => { const a = i / 8 * Math.PI * 2, p = makePerson(); place(p, Math.sin(a) * 2.6, Math.cos(a) * 2.6, a + Math.PI); g.add(p.g); return p; });
  const hd = (p) => p.world(0, 0.1, 0);
  const spokes = ring.map(p => { const l = makeLink(hd(c), hd(p), { lift: 0.9, arrow: false }); g.add(l.g); return l; });
  const rim = ring.map((p, i) => { const l = makeLink(hd(p), hd(ring[(i + 1) % 8]), { lift: 0.3, arrow: false, r: 0.007 }); g.add(l.g); return l; });
  net = { c, ring, spokes, rim };
  return (t) => {
    cam(t, [[0, [0, 2.25, 4.2], [0, 1.9, 0]], [1.6, [0, 2.7, 5.6], [0, 1.8, 0]], [4.4, [0, 10, 12.5], [0, 0.6, 0]], [7, [0.6, 11, 14], [0, 0.6, 0]]]);
    c.set({ op: ss(0.4, 1.4, t), glow: ss(4.1, 4.6, t), smile: 0.2 });
    ring.forEach((p, i) => p.set({ op: ss(1.5 + i * 0.12, 2.3 + i * 0.12, t), glow: ss(4.4 + i * 0.08, 5 + i * 0.08, t) * 0.6 }));
    spokes.forEach((l, i) => { const a = 2.6 + i * 0.13; l.set(ss(a, a + 0.7, t), ((t - a) * 0.7) % 1); });
    rim.forEach((l, i) => { const a = 3.5 + i * 0.1; l.set(ss(a, a + 0.6, t), -1, 0.7); });
  };
});

// 2) yawning: A yawns -> B sees -> (illustrative) brain processing -> B yawns
S(7, 17, (g) => {
  const A = place(makePerson(), -0.6, 0, 0.6), B = place(makePerson(), 0.6, 0, -0.6); g.add(A.g, B.g);
  const brain = makeBrain(); brain.g.position.set(0, 0.1, -0.02); brain.g.scale.setScalar(0.25); B.headG.add(brain.g);
  const link = makeLink(A.world(0, -0.2, 0.42), B.world(0, 0.05, 0.38), { lift: 0.25, color: CYAN }); g.add(link.g);
  const yawn = (t, a) => ss(a, a + 1.1, t) * (1 - ss(a + 2.1, a + 2.9, t));
  return (t) => {
    cam(t, [[7, [-0.2, 2.2, 3.9], [-0.6, 2.12, 0]], [10.1, [-0.18, 2.2, 3.6], [-0.6, 2.12, 0]], [11.3, [0, 2.3, 5.6], [0, 1.95, 0]],
      [12.5, [1.92, 2.36, 0.9], [0.6, 2.32, 0]], [14.6, [1.8, 2.36, 0.82], [0.6, 2.32, 0]], [15.6, [0.2, 2.2, 3.9], [0.55, 2.12, 0]], [17, [0.15, 2.2, 3.6], [0.55, 2.12, 0]]]);
    const ya = yawn(t, 7.6), yb = yawn(t, 15.1);
    A.headG.rotation.x = -0.28 * ya; B.headG.rotation.x = -0.28 * yb;
    const see = ss(12, 12.8, t) * (1 - ss(14.6, 15.3, t));
    A.set({ open: ya, eye: 1 - 0.9 * ya, brow: 0.4 * ya, glow: ya * 0.9 });
    B.set({ open: yb, eye: 1 - 0.9 * yb, brow: 0.4 * yb, glow: Math.max(yb, see * 0.3), op: 1 - 0.92 * see });
    A.reach(0, V(-0.15, 1.95, 0.45), ss(8.2, 8.8, t) * (1 - ss(9.8, 10.4, t))); // hand over the mouth
    brain.uni.uOp.value = see; brain.uni.uAmp.value = ss(12.8, 13.1, t); brain.uni.uTime.value = t;
    brain.uni.uWave.value = -1.1 + (((t - 12.8) / 1.0) % 1) * 2.3;
    link.set(ss(10.3, 11.1, t), (t - 10.9) / 0.9, 1 - ss(12.2, 12.6, t));
  };
});

// 3) laughter spreads person to person
S(17, 26, (g) => {
  const X = [-1.5, -0.75, 0, 0.75, 1.5], Z = [-1.6, -0.7, 0.2, -0.7, -1.6];
  const P = X.map((x, i) => { const p = place(makePerson(), x, Z[i], -x * 0.22); g.add(p.g); return p; });
  const start = [21.3, 19.3, 17.5, 20.3, 22.1];
  const R = P.map(() => rings(g));
  const src = { 1: 2, 3: 2, 0: 1, 4: 3 }; // each catches it from the nearest laughing neighbour
  const links = Object.entries(src).map(([j, i]) => { const l = makeLink(P[i].world(0, -0.2, 0.4), P[j].world(0, 0.05, 0.38), { lift: 0.35 }); g.add(l.g); return [l, start[j]]; });
  return (t) => {
    cam(t, [[17, [0.05, 2.25, 3.9], [0, 2.12, 0.2]], [19.0, [-0.4, 2.3, 4.4], [-0.5, 2.05, -0.5]], [21, [0, 3.0, 9.0], [0, 1.75, -0.6]], [26, [0, 3.2, 9.8], [0, 1.75, -0.6]]]);
    P.forEach((p, i) => {
      const k = ss(start[i], start[i] + 0.4, t), wob = Math.sin(t * 14 + i);
      p.set({ open: k * (0.42 + 0.14 * wob), smile: lerp(0.15, 1, k), eye: 1 - 0.65 * k, brow: 0.2 * k, glow: k * 0.85 });
      p.headG.rotation.x = k * (0.07 * wob - 0.12); p.body.rotation.x = -0.04 * k * (1 + wob);
      soundRings(R[i], p, t, start[i]);
    });
    links.forEach(([l, s]) => l.set(ss(s - 0.7, s - 0.2, t), (t - (s - 0.45)) / 0.45, 1 - ss(s + 0.6, s + 1, t)));
  };
});

// 4) itching: skin close-up with (illustrative) sensory points, then an observer scratches
S(26, 35, (g) => {
  const arm = new THREE.Group(); g.add(arm); arm.position.set(0, 12, 0); arm.rotation.z = 1.05; // diagonal fits 9:16
  const am = holo(); const fore = new THREE.Mesh(new THREE.CapsuleGeometry(0.34, 3, 10, 40), am); fore.rotation.z = Math.PI / 2; fore.scale.set(1, 1, 0.85); arm.add(fore);
  const hand = new THREE.Group(); arm.add(hand);
  const hm = holo(); hm.uniforms.uGlow.value = 0.5;
  const palm = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), hm); palm.scale.set(0.42, 0.13, 0.36); hand.add(palm);
  const fingers = [-0.27, -0.09, 0.09, 0.27].map(x => { const f = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.32, 4, 10), hm); f.position.set(x, -0.08, 0.42); f.rotation.x = 1.25; hand.add(f); return f; });
  const dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.03, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }), 120);
  const dpos = [], m4 = new THREE.Matrix4(), col = new THREE.Color();
  for (let i = 0; i < 120; i++) { const x = (rnd() - 0.5) * 3.2, a = -0.3 + rnd() * 2.0; const v = V(x, Math.sin(a) * 0.345, Math.cos(a) * 0.3); dpos.push(v); m4.makeTranslation(v.x, v.y, v.z); dots.setMatrixAt(i, m4); }
  arm.add(dots);
  const heat = glow(ORANGE, 1.4); arm.add(heat);
  // second half: A scratches, B watches and starts scratching
  const A = place(makePerson(), -0.55, -1.4, 0.35), B = place(makePerson(), 0.45, 0.3, -0.3); g.add(A.g, B.g);
  const look = makeLink(B.world(0, 0.05, 0.38), A.world(-0.9, -1.0, 0.3), { lift: 0.2 }); g.add(look.g);
  const bDots = Array.from({ length: 7 }, (_, i) => { const s = glow(ORANGE, 0.12); s.position.set(-0.02 + (rnd() - 0.5) * 0.1, -0.15 - i * 0.06, 0.1); B.arms[0].sh.add(s); return s; });
  const scratch = (p, t, a) => { const k = ss(a, a + 0.5, t); p.reach(1, V(-0.5, 1.33 + 0.07 * Math.sin(t * 15), 0.2), k); return k; };
  return (t) => {
    if (t < 30.6) {
      cam(t, [[26, [0.25, 12.3, 4.4], [0, 12.0, 0]], [30.6, [-0.15, 12.25, 3.3], [-0.1, 12.0, 0]]]);
      const hx = 0.25 * Math.sin(t * 8.5) - 0.1, on = ss(26.6, 27.1, t);
      hand.position.set(hx, 0.47 + 0.03 * Math.abs(Math.cos(t * 8.5)), -0.02); hand.rotation.z = 0.08 * Math.cos(t * 8.5);
      fingers.forEach(f => f.rotation.x = 1.25 + 0.25 * Math.sin(t * 17));
      dpos.forEach((v, i) => { const d = Math.abs(v.x - hx), hot = on * Math.exp(-d * d * 3) * (v.y > 0 ? 1 : 0.5); col.setRGB(0.3 + hot * 0.7, 0.6 + hot * 0.0, 1 - hot * 0.8).multiplyScalar(0.4 + hot * 0.9 + 0.15 * Math.sin(t * 5 + i)); dots.setColorAt(i, col); });
      dots.instanceColor.needsUpdate = true; heat.position.set(hx, 0.3, 0.1); heat.material.opacity = 0.3 * on;
      am.uniforms.uGlow.value = 0.25 * on;
    } else {
      cam(t, [[30.6, [0, 2.5, 5.6], [0, 1.9, -0.5]], [35, [0.35, 2.3, 4.3], [0.4, 1.9, 0.3]]]);
      const ka = scratch(A, t, 30.7), kb = scratch(B, t, 32.7);
      A.set({ glow: ka * 0.8, eye: 0.85, smile: -0.1 }); B.set({ glow: kb * 0.8, brow: ss(31.6, 32.2, t) * 0.3, smile: 0 });
      B.headG.rotation.y = 0.35 * ss(31, 31.5, t) * (1 - ss(32.6, 33, t));
      look.set(ss(31.2, 31.8, t), (t - 31.7) / 0.6, 1 - ss(32.5, 32.9, t));
      bDots.forEach((s, i) => s.material.opacity = ss(32.1 + i * 0.05, 32.4 + i * 0.05, t) * (0.7 + 0.3 * Math.sin(t * 9 + i)));
    }
  };
});

// 5) fear: one face, then the crowd catches it
S(35, 44, (g) => {
  const pos = [[0, 1.2], [-0.85, 0.3], [0.85, 0.3], [-1.5, -0.9], [-0.4, -0.8], [0.55, -0.9], [1.45, -0.8], [-1.0, -2.1], [0.15, -2.2], [1.1, -2.0]];
  const P = pos.map(([x, z]) => { const p = place(makePerson(), x, z, -x * 0.12); p.mat.uniforms.uGlowColor.value.set(0xff5a2a); g.add(p.g); return p; });
  const tk = (k) => k === 0 ? 35.8 : 38.0 + (k - 1) * 0.28;
  const links = P.slice(1, 7).map((p, k) => { const l = makeLink(p.world(0, 0.05, 0.38), P[0].world(0, 0.05, 0.3), { lift: 0.3, color: 0xffb070 }); g.add(l.g); return [l, tk(k + 1)]; });
  return (t) => {
    cam(t, [[35, [0.05, 2.25, 5.0], [0, 2.12, 1.2]], [37.3, [0.07, 2.25, 4.7], [0, 2.12, 1.2]], [40.6, [-1.0, 3.5, 9.3], [0, 1.8, -0.5]], [44, [-1.1, 3.7, 10.0], [0, 1.8, -0.5]]]);
    P.forEach((p, k) => {
      const a = tk(k), f = k === 0 ? ss(a, a + 0.18, t) : ss(a + 0.55, a + 1.1, t) * 0.8, turn = k === 0 ? f : ss(a, a + 0.3, t);
      const jit = f * 0.012 * Math.sin(t * 47 + k * 3);
      p.headG.rotation.y = k === 0 ? 0.9 * f : lerp(0, faceAt(p.g.position, P[0].g.position) - p.g.rotation.y, turn * (1 - f)) + 0.8 * f;
      p.headG.rotation.x = -0.08 * f + jit; p.body.rotation.x = -0.1 * f;
      p.set({ open: 0.22 * f, smile: -0.5 * f, eye: 1 + 0.7 * f, brow: f, worry: f, glow: f * 0.85 });
    });
    links.forEach(([l, a]) => l.set(ss(a, a + 0.35, t), (t - a - 0.2) / 0.4, 1 - ss(a + 0.9, a + 1.3, t)));
  };
});

// 6a) a smile is answered by a smile
S(44, 49, (g) => {
  const A = place(makePerson(), -0.5, 0, 0.7), B = place(makePerson(), 0.5, 0, -0.7); g.add(A.g, B.g);
  const l = makeLink(B.world(0, 0.05, 0.38), A.world(0, -0.2, 0.42), { lift: 0.18 }); g.add(l.g);
  return (t) => {
    cam(t, [[44, [0, 2.3, 5.0], [0, 2.0, 0]], [49, [0.25, 2.25, 3.7], [0.35, 2.0, 0]]]);
    const a = ss(44.3, 44.9, t), b = ss(46.3, 47.3, t);
    A.set({ smile: lerp(0.1, 1, a), open: 0.06 * a, eye: 1 - 0.3 * a, glow: 0.8 * a });
    B.set({ smile: lerp(-0.85, 1, b), open: 0.05 * b, eye: 1 - 0.25 * b, worry: 0.9 * (1 - b), brow: -0.3 * (1 - b), glow: 0.8 * b });
    B.headG.rotation.x = 0.18 * (1 - b);
    l.set(ss(45.2, 45.8, t), (t - 45.7) / 0.6, 1 - ss(46.6, 47, t));
  };
});

// 6b) applause: one person, then the whole hall
S(49, 55, (g) => {
  const P = [], first = [0, 4];
  const rowMat = new THREE.MeshBasicMaterial({ color: 0x07142c });
  for (let r = 0; r < 5; r++) {
    const y = r * 0.5, z = -r * 1.35;
    const bar = new THREE.Mesh(new THREE.BoxGeometry(10, 0.9, 0.5), rowMat); bar.position.set(0, y + 0.5, z + 0.5); g.add(bar);
    const edge = new THREE.Mesh(new THREE.BoxGeometry(10, 0.015, 0.015), add(CYAN)); edge.material.opacity = 0.35; edge.position.set(0, y + 0.96, z + 0.76); g.add(edge);
    for (let c = 0; c < 8; c++) {
      const p = place(makePerson({ ring: false }), (c - 3.5) * 1.0 + (r % 2) * 0.25, z, 0, y); g.add(p.g);
      const d = Math.hypot(r - first[0], c - first[1]);
      p.start = d === 0 ? 49.5 : 50.3 + d * 0.42 + rnd() * 0.35; p.ph = rnd() * 6; P.push(p);
    }
  }
  const f = P[first[0] * 8 + first[1]], fp = f.g.position;
  return (t) => {
    cam(t, [[49, [fp.x + 0.15, fp.y + 2.1, fp.z + 3.3], [fp.x, fp.y + 1.85, fp.z]], [50.6, [fp.x + 0.2, fp.y + 2.5, fp.z + 4.6], [fp.x, fp.y + 1.7, fp.z - 0.5]],
      [53.6, [0, 7, 13], [0, 1.6, -2.8]], [55, [0, 7.6, 14.2], [0, 1.6, -2.8]]]);
    P.forEach((p) => {
      const k = ss(p.start, p.start + 0.35, t), d = 0.05 + 0.13 * (0.5 + 0.5 * Math.sin(t * 16 + p.ph));
      p.reach(0, V(-d, 1.2, 0.55), k); p.reach(1, V(d, 1.2, 0.55), k);
      p.set({ glow: k * (p === f ? 1 : 0.6), smile: 0.15 + 0.6 * k, eye: 1 - 0.2 * k });
    });
  };
});

// 7) mirroring, freeze frame, then the whole network
S(55, DURATION, (g) => {
  const A = place(makePerson(), -0.6, 0, 1.1), B = place(makePerson(), 0.6, 0, -1.1); g.add(A.g, B.g);
  const mirror = new THREE.Mesh(new THREE.PlaneGeometry(0.012, 2.6), add(0xffffff)); mirror.position.set(0, 1.7, 0.2); g.add(mirror);
  const crowd = Array.from({ length: 14 }, (_, i) => { const a = i / 14 * Math.PI * 2 + 0.2, r = 4.6 + (i % 2) * 1.2, p = place(makePerson(), Math.sin(a) * r, Math.cos(a) * r - 1, a + Math.PI); g.add(p.g); return p; });
  const L = crowd.map((p, i) => { const l = makeLink(V(0, 2.4, 0), p.world(0, 0.1, 0), { lift: 1.2, arrow: false }); g.add(l.g); return l; });
  const L2 = crowd.map((p, i) => { const l = makeLink(p.world(0, 0.1, 0), crowd[(i + 3) % 14].world(0, 0.1, 0), { lift: 0.8, arrow: false, r: 0.006, color: ORANGE }); g.add(l.g); return l; });
  const FREEZE = 59.6, UNFREEZE = 61.4;
  return (T) => {
    const t = T > FREEZE && T < UNFREEZE ? FREEZE : T;
    cam(T, [[55, [0, 2.3, 6.0], [0, 1.95, 0]], [59.6, [0, 2.3, 5.0], [0, 1.95, 0]], [61.4, [0, 2.3, 5.0], [0, 1.95, 0]], [65.5, [0, 11, 17], [0, 1.2, -1]], [72, [0, 12, 18.5], [0, 1.2, -1]]]);
    const a = ss(56.2, 57.2, t), b = ss(58.1, 59.1, t);
    A.reach(0, V(-0.08, 1.92, 0.42), a); B.reach(1, V(0.08, 1.92, 0.42), b);
    A.headG.rotation.z = 0.12 * a; B.headG.rotation.z = -0.12 * b;
    A.set({ glow: 0.7 * a, eye: 0.9 }); B.set({ glow: 0.7 * b, eye: 0.9 });
    mirror.material.opacity = 0.6 * ss(58.8, 59.4, t) * (1 - ss(61.5, 62.2, T)); mirror.scale.y = ss(58.8, 59.4, t);
    crowd.forEach((p, i) => p.set({ op: ss(61.8 + i * 0.05, 62.6 + i * 0.05, T), glow: ss(62.8 + i * 0.12, 63.4 + i * 0.12, T) * 0.6 }));
    L.forEach((l, i) => { const s = 62.2 + i * 0.1; l.set(ss(s, s + 0.8, T), ((T - s) * 0.6) % 1); });
    L2.forEach((l, i) => { const s = 63 + i * 0.08; l.set(ss(s, s + 0.7, T), -1, 0.6); });
  };
});

// ---------- 2D overlay (Arabic titles and captions) ----------
const $ = (s) => document.querySelector(s);
const CAPS = [
  [0.35, 3.9, 'هل تعلم أن هناك أشياء يمكن أن تنتقل إليك من شخص آخر دون أن يلمسك؟'],
  [3.9, 6.85, 'وليس المقصود الأمراض!'],
  [7.1, 9.0, 'أولاً: التثاؤب!'],
  [9.0, 13.4, 'عندما ترى شخصاً يتثاءب، قد تجد نفسك تتثاءب بعده مباشرة.'],
  [13.4, 16.85, 'تسمى هذه الظاهرة: التثاؤب المعدي.'],
  [17.1, 19.0, 'ثانياً: الضحك!'],
  [19.0, 22.5, 'لماذا عندما يبدأ شخص بالضحك، تجد الآخرين يضحكون معه؟'],
  [22.5, 25.85, 'لأن الضحك يمكن أن ينتشر اجتماعياً، حتى قبل أن تعرف سببه!'],
  [26.1, 28.0, 'ثالثاً: الحكة!'],
  [28.0, 34.85, 'مجرد مشاهدة شخص يحك جلده قد تجعلك تشعر برغبة في حك جلدك أنت أيضاً!'],
  [35.1, 37.0, 'رابعاً: الخوف!'],
  [37.0, 41.0, 'عندما ترى مجموعة من الناس خائفة، قد تشعر بالخوف أنت أيضاً،'],
  [41.0, 43.9, 'حتى قبل أن تعرف ما الذي حدث!'],
  [44.1, 45.8, 'خامساً: الابتسامة!'],
  [45.8, 48.9, 'ابتسامة واحدة قد تجعلك تبتسم دون أن تشعر.'],
  [49.1, 50.8, 'وسادساً: التصفيق!'],
  [50.8, 54.85, 'يبدأ شخص واحد، ثم ينضم إليه الآخرون حتى تصفق القاعة بأكملها!'],
  [55.1, 57.0, 'وأخيراً: تقليد الحركات!'],
  [57.0, 61.4, 'أحياناً تجد نفسك تقلد طريقة جلوس شخص أو حركة يده دون أن تنتبه.'],
  [61.4, 65.4, 'كل هذه الأمثلة تذكرنا بأن الإنسان يتأثر بالناس من حوله أكثر مما يتخيل!'],
];
const TAGS = [
  [7.3, 16.8, 'التثاؤب', 'عدوى سلوكية'], [17.3, 25.8, 'الضحك', 'عدوى سلوكية وعاطفية'], [26.3, 34.8, 'الحكة', 'عدوى سلوكية'],
  [35.3, 41.0, 'الخوف', 'عدوى عاطفية'], [44.3, 48.85, 'الابتسامة', 'محاكاة تعبيرات الوجه'], [49.3, 54.85, 'التصفيق', 'عدوى سلوكية جماعية'],
  [55.3, 65.2, 'تقليد الحركات', 'محاكاة اجتماعية'],
];
const TITLES = [[4.15, 6.85, 'العدوى<br><em>الاجتماعية!</em>'], [41.2, 43.9, 'العدوى<br><em>العاطفية</em>']];
const NOTES = [[12.6, 15.0, 'توضيح للآلية، وليس تصويراً مباشراً لنشاط الدماغ'], [27.0, 30.4, 'توضيح: نقاط الإحساس في الجلد']];
const CUTS = [7, 17, 26, 35, 44, 49, 55];
const SEG = [[0, 7], [7, 17], [17, 26], [26, 35], [35, 44], [44, 55], [55, 65.5]];
function show(el, list, t, fill, rise = 24) {
  const cur = list.find(([a, b]) => t >= a && t < b);
  if (!cur) { el.style.opacity = 0; return; }
  const [a, b] = cur, k = win(t, a, b, 0.25);
  if (el.__cur !== cur) { el.__cur = cur; fill(cur); }
  el.style.opacity = k; el.style.transform = `translateY(${(1 - ss(a, a + 0.3, t)) * rise}px)`;
}
const CAPS_T = CAPS.map((c, i) => [...TIMING.caps[i], c[2]]); // captions follow the voice, in output time
function overlay(t, T) {
  show($('#cap'), CAPS_T, T, (c) => $('#cap span').textContent = c[2]);
  show($('#tag'), TAGS, t, (c) => { $('#tag .n').textContent = c[2]; $('#tag .c').textContent = c[3]; });
  show($('#note'), NOTES, t, (c) => $('#note span').textContent = c[2], 10);
  show($('#title'), TITLES, t, (c) => $('#title').innerHTML = c[2], 0);
  const tc = TITLES.find(([a, b]) => t >= a && t < b); if (tc) $('#title').style.transform = `scale(${1.25 - 0.25 * ss(tc[0], tc[0] + 0.35, t) + 0.04 * Math.max(0, Math.sin((t - tc[0]) * 3))})`;
  document.querySelectorAll('#prog b').forEach((b, i) => b.style.width = `${ss(SEG[i][0], SEG[i][1], t) * 100}%`);
  $('#prog').style.opacity = 1 - ss(65.3, 65.8, t);
  // cuts: short dip to black; opening fade in; dim for the end cards; final fade out
  let black = 1 - ss(0, 0.5, t);
  CUTS.slice(1).forEach(c => black = Math.max(black, 1 - Math.min(1, Math.abs(t - c) / 0.16)));
  black = Math.max(black, 0.6 * ss(65.4, 66.2, t), ss(71.3, 72, t));
  $('#black').style.opacity = black;
  $('#flash').style.opacity = 0.85 * (1 - ss(59.6, 60.0, t)) * (t >= 59.6 ? 1 : 0);
  $('#freeze').style.opacity = t >= 59.6 && t < 61.4 ? 1 - ss(61.1, 61.4, t) : 0;
  const end = $('#end'); end.style.opacity = t > 65.6 ? 1 - ss(71.3, 72, t) : 0;
  [...end.children].forEach((c, i) => { const a = TIMING.end[i], k = ss(a, a + 0.45, t); c.style.opacity = k; c.style.transform = `translateY(${(1 - k) * 30}px) scale(${1 + (1 - k) * 0.08})`; });
}

window.DURATION = TIMING.duration;
window.renderAt = (T) => {
  const t = toFilm(T);
  for (const s of scenes) { s.g.visible = t >= s.t0 && t < s.t1; if (s.g.visible) s.update(t); }
  window.__dust.material.uniforms.uTime.value = t;
  overlay(t, T);
  composer.render();
};
window.ready = document.fonts.ready.then(() => document.fonts.load('900 50px Cairo')).then(() => { window.renderAt(0); return true; });
