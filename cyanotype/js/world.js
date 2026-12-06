// Agentic Browser — "Cyanotype" 3D world.
// The browser itself, drawn as a live engineering blueprint. Every mesh writes a G-buffer (view normal,
// depth, ink id + light) with one small shader; a full-screen pass then makes the drawing: ink, normal and
// depth discontinuities become inked lines that "boil" at 7 frames a second like hand animation, shade
// becomes hatching, and empty space becomes cyanotype paper with fibres, mottling and fold creases.
// HTML callouts with leader lines are projected from 3D anchors every frame. Scroll (window.AB.p) moves
// the camera through the 12 sheets; the demo's events drive the drawn cursor, tags and checklist.
import * as THREE from "three";

const AB = window.AB || (window.AB = { p: 0, vel: 0, mx: 0, my: 0 });
const REDUCE = !!window.AB_REDUCE;
const canvas = document.getElementById("gl");

let renderer = null;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
} catch (e) {
  console.warn("3D drawing unavailable:", e && e.message);
  document.documentElement.classList.add("no-gl");
}
if (renderer) init();

function init() {
  const narrow = () => innerWidth < 820;
  let DPR = Math.min(window.devicePixelRatio || 1, narrow() ? 1.5 : 1.6);
  renderer.setPixelRatio(DPR);
  renderer.setSize(innerWidth, innerHeight, false);
  renderer.setClearColor(0x000000, 0);
  const HALF = !!(renderer.extensions.has("EXT_color_buffer_float") || renderer.extensions.has("EXT_color_buffer_half_float"));

  // sRGB hex -> vec3 as-is (the composite writes these straight to the screen, no colour management)
  const hex = (h) => { const n = parseInt(h.slice(1), 16); return new THREE.Vector3((n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255); };
  const PAL = { paper: "#0B2D5B", deep: "#071E3D", wash: "#1F4F8C", ink: "#EEF4FB", faded: "#8FB8E3", sodium: "#FFD049", rouge: "#FF6B5E", mint: "#7CF0C5" };
  // ink ids: 0 paper · 1 structure · 2 secondary · 3 agent · 4 gap · 5 verified · 6 spare · 7 ground grid
  const FAR = 170;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, innerWidth / innerHeight, 0.5, FAR);
  const lightV = new THREE.Vector3();
  const LIGHT_W = new THREE.Vector3(-0.45, 0.8, 0.4).normalize();

  // ── G-buffer material ──
  const gVert = /* glsl */`
    #include <common>
    varying vec3 vN; varying float vZ; varying vec3 vW;
    #ifdef USE_INSTANCING_COLOR
      varying float vInkI;
    #endif
    #if defined(DASHED) || defined(CENTER)
      attribute float lineDistance; varying float vLD;
    #endif
    void main() {
      #include <beginnormal_vertex>
      #include <defaultnormal_vertex>
      #include <begin_vertex>
      #include <project_vertex>
      vN = transformedNormal;
      vZ = -mvPosition.z;
      vec4 wp = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        wp = instanceMatrix * wp;
      #endif
      vW = (modelMatrix * wp).xyz;
      #ifdef USE_INSTANCING_COLOR
        vInkI = instanceColor.r;
      #endif
      #if defined(DASHED) || defined(CENTER)
        vLD = lineDistance;
      #endif
    }`;
  const gFrag = /* glsl */`
    uniform float uInk, uFar, uDash; uniform vec3 uLight;
    varying vec3 vN; varying float vZ; varying vec3 vW;
    #ifdef USE_INSTANCING_COLOR
      varying float vInkI;
    #endif
    #if defined(DASHED) || defined(CENTER)
      varying float vLD;
    #endif
    void main() {
      #ifdef DASHED
        if (fract(vLD * uDash) > 0.52) discard;
      #endif
      #ifdef CENTER
        float f = fract(vLD * uDash * 0.5);
        if (!(f < 0.6 || (f > 0.72 && f < 0.8))) discard;
      #endif
      float ink = uInk;
      #ifdef USE_INSTANCING_COLOR
        ink = floor(vInkI + 0.5);
      #endif
      #ifdef LINE
        vec3 n = vec3(0.0, 0.0, 1.0); float sh = 1.0;
      #else
        vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n;
        float d = dot(n, uLight);
        float sh = clamp(0.2 + 0.8 * max(d, 0.0), 0.0, 1.0);
      #endif
      #ifdef GRID
        vec2 g = vW.xz; vec2 fw = fwidth(g);
        vec2 a = abs(fract(g - 0.5) - 0.5) / max(fw, vec2(1e-4));
        float minor = 1.0 - min(min(a.x, a.y), 1.0);
        vec2 g5 = vW.xz / 5.0; vec2 fw5 = fwidth(g5);
        vec2 b = abs(fract(g5 - 0.5) - 0.5) / max(fw5, vec2(1e-4));
        float major = 1.0 - min(min(b.x, b.y), 1.0);
        sh = max(minor * 0.4 * (1.0 - smoothstep(0.18, 0.45, max(fw.x, fw.y))), major);
      #endif
      gl_FragColor = vec4(n.xy * 0.5 + 0.5, vZ / uFar, (ink + 0.05 + sh * 0.9) / 8.0);
    }`;
  const mats = new Map();
  function gm(ink, flags = "") {
    const key = ink + ":" + flags;
    if (mats.has(key)) return mats.get(key);
    const defines = {};
    if (flags.includes("d")) defines.DASHED = "";
    if (flags.includes("c")) defines.CENTER = "";
    if (flags.includes("l")) defines.LINE = "";
    if (flags.includes("g")) defines.GRID = "";
    const m = new THREE.ShaderMaterial({
      vertexShader: gVert, fragmentShader: gFrag, defines,
      uniforms: { uInk: { value: ink }, uFar: { value: FAR }, uDash: { value: flags.includes("c") ? 1.1 : 2.4 }, uLight: { value: lightV } },
      side: flags.includes("2") ? THREE.DoubleSide : THREE.FrontSide
    });
    mats.set(key, m);
    return m;
  }

  // ── building blocks ──
  const BOX = new THREE.BoxGeometry(1, 1, 1);
  const CYL = new THREE.CylinderGeometry(1, 1, 1, 28);
  // box with its bottom at y (so stacking reads like DOM nesting)
  function box(parent, w, h, d, x, y, z, ink = 1) {
    const m = new THREE.Mesh(BOX, gm(ink));
    m.scale.set(w, h, d); m.position.set(x, y + h / 2, z);
    m.userData = { ink, top: y + h, y0: y, sy: h };
    parent.add(m); return m;
  }
  function cyl(parent, r, h, x, y, z, ink = 1) {
    const m = new THREE.Mesh(CYL, gm(ink));
    m.scale.set(r, h, r); m.position.set(x, y + h / 2, z);
    m.userData = { ink, top: y + h, y0: y, sy: h };
    parent.add(m); return m;
  }
  function flatShape(pts, depth) {
    const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))), { depth, bevelEnabled: false });
    g.rotateX(-Math.PI / 2); // shape +y points to -z (up the page); extrusion goes up (+y)
    return g;
  }
  const cursorGeo = flatShape([[0, 0], [0, -1.0], [0.26, -0.76], [0.46, -1.2], [0.62, -1.13], [0.43, -0.69], [0.77, -0.69]], 0.16);
  const checkGeo = flatShape([[-0.32, 0.02], [-0.22, 0.12], [-0.1, 0.0], [0.24, 0.34], [0.34, 0.24], [-0.1, -0.2]], 0.1);
  const RING = new THREE.TorusGeometry(1, 0.04, 6, 64); RING.rotateX(Math.PI / 2);
  // dynamic line segments (dashed or centre lines); positions rewritten per frame
  function dynLines(nSeg, ink, flags) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(nSeg * 6), 3));
    g.setAttribute("lineDistance", new THREE.BufferAttribute(new Float32Array(nSeg * 2), 1));
    const l = new THREE.LineSegments(g, gm(ink, flags)); l.frustumCulled = false; return l;
  }
  function setSeg(l, i, a, b) {
    const p = l.geometry.attributes.position.array, d = l.geometry.attributes.lineDistance.array;
    p[i * 6] = a.x; p[i * 6 + 1] = a.y; p[i * 6 + 2] = a.z; p[i * 6 + 3] = b.x; p[i * 6 + 4] = b.y; p[i * 6 + 5] = b.z;
    d[i * 2] = 0; d[i * 2 + 1] = a.distanceTo(b);
  }
  function flushLines(l) { l.geometry.attributes.position.needsUpdate = true; l.geometry.attributes.lineDistance.needsUpdate = true; }

  // ── the browser assembly ──
  const rig = new THREE.Group(); scene.add(rig);
  const chassis = new THREE.Group(); rig.add(chassis);
  box(chassis, 16.4, 0.4, 11.2, 0, -0.4, -0.3, 1);
  const tabs = [-6.3, -3.4, -0.5].map((x, i) => box(chassis, 2.7, 0.14, 0.62, x, 0, -5.42, i === 1 ? 3 : 1));
  box(chassis, 0.42, 0.1, 0.42, 1.35, 0, -5.42, 2);
  [-7.35, -6.8, -6.25].forEach((x) => cyl(chassis, 0.17, 0.12, x, 0, -4.6, 2));
  const addr = box(chassis, 9.0, 0.12, 0.5, -0.75, 0, -4.6, 1);
  box(chassis, 0.95, 0.14, 0.42, 4.55, 0, -4.6, 1); // Ask
  const agentBtn = box(chassis, 1.35, 0.16, 0.42, 5.85, 0, -4.6, 3);
  box(chassis, 0.45, 0.12, 0.42, 7.2, 0, -4.6, 2);

  // page: the DOM as a city — each element extruded by how deeply it is nested
  const page = new THREE.Group(); rig.add(page);
  const T = 0.14, HT = T + 0.12;
  const plate = box(page, 15.6, T, 8.9, 0, 0, 0.3, 1);
  const pageParts = [];
  const P = (m) => { pageParts.push(m); return m; };
  P(box(page, 15.2, 0.12, 0.7, 0, T, -3.72, 2));
  P(box(page, 1.3, 0.3, 0.4, -6.6, HT, -3.72, 1));
  [-4.75, -3.75, -2.75].forEach((x) => P(box(page, 0.75, 0.08, 0.16, x, HT, -3.72, 2)));
  const I = []; // interactive elements, in perception-tag order
  I.push(P(box(page, 4.6, 0.24, 0.46, 1.1, HT, -3.72, 1)));   // 1 search
  I.push(P(box(page, 1.1, 0.3, 0.44, 6.5, HT, -3.72, 1)));    // 2 cart
  P(box(page, 9.4, 0.55, 3.0, -2.7, T, -1.5, 1));             // hero
  P(box(page, 5.6, 0.12, 0.34, -4.4, T + 0.55, -2.45, 2));
  P(box(page, 4.0, 0.1, 0.22, -5.2, T + 0.55, -1.85, 2));
  I.push(P(box(page, 2.1, 0.3, 0.5, -6.0, T + 0.55, -1.0, 1))); // 3 call to action
  P(box(page, 5.2, 0.3, 3.0, 4.9, T, -1.5, 1));               // side list
  [-2.45, -1.5, -0.55].forEach((z, i) => { const r = P(box(page, 4.4, 0.1, 0.5, 4.9, T + 0.3, z, 2)); if (i === 0) I.push(r); }); // 4 first row
  [-5.7, -1.9, 1.9, 5.7].forEach((x) => {
    P(box(page, 3.45, 0.3, 2.7, x, T, 1.55, 1));
    P(box(page, 3.0, 0.42, 1.35, x, T + 0.3, 1.05, 2));
    P(box(page, 1.6, 0.08, 0.2, x - 0.6, T + 0.3, 2.05, 2));
    I.push(P(box(page, 1.15, 0.24, 0.38, x + 0.9, T + 0.3, 2.45, 1))); // 5–8 add buttons
  });
  P(box(page, 15.2, 0.1, 0.5, 0, T, 4.2, 2));

  // perception tags above each interactive element, with dashed drop lines
  const tagMeshes = I.map(() => box(page, 0.62, 0.07, 0.36, 0, 0, 0, 3));
  const drops = dynLines(I.length, 3, "dl"); page.add(drops);

  // the agent's cursor, its planned arc and click rings
  const cursor = new THREE.Mesh(cursorGeo, gm(3)); page.add(cursor);
  const TRAIL_N = 40;
  const trailG = new THREE.BufferGeometry();
  trailG.setAttribute("position", new THREE.BufferAttribute(new Float32Array(TRAIL_N * 3), 3));
  trailG.setAttribute("lineDistance", new THREE.BufferAttribute(new Float32Array(TRAIL_N), 1));
  const trail = new THREE.Line(trailG, gm(3, "dl")); trail.frustumCulled = false; page.add(trail);
  const rings = [0, 1, 2].map(() => { const m = new THREE.Mesh(RING, gm(3)); m.visible = false; page.add(m); return { m, t: 1, big: 1 }; });
  const scan = box(page, 0.09, 0.05, 8.9, 0, 0, 0.3, 3); scan.visible = false;

  // plan & verifier: a checklist slab floating above the page
  const plan = new THREE.Group(); page.add(plan);
  const planSlab = box(plan, 4.6, 0.14, 3.4, 0, 0, 0, 1);
  const rowsBox = [], rowsCheck = [];
  [-1.0, 0, 1.0].forEach((z) => {
    rowsBox.push(box(plan, 0.42, 0.12, 0.42, -1.75, 0.14, z, 1));
    box(plan, 2.9, 0.08, 0.2, 0.3, 0.14, z, 2);
    const ck = new THREE.Mesh(checkGeo, gm(5)); ck.position.set(-1.75, 0.27, z); ck.scale.setScalar(0.001); plan.add(ck); rowsCheck.push(ck);
  });
  plan.position.set(4.9, 2.4, -1.1);

  // console: command bar, live status, answer card
  const consoleG = new THREE.Group(); page.add(consoleG);
  box(consoleG, 6.6, 0.18, 0.95, 0, 0, 0, 1);
  box(consoleG, 1.4, 0.1, 0.5, -2.35, 0.18, 0, 2);
  box(consoleG, 3.0, 0.06, 0.14, 0.2, 0.18, 0, 2);
  cyl(consoleG, 0.24, 0.14, 2.75, 0.18, 0, 3);
  const status = new THREE.Group(); consoleG.add(status); status.position.set(0, 0, -0.78);
  box(status, 6.6, 0.1, 0.34, 0, 0, 0, 1);
  const prog = box(status, 1, 0.06, 0.08, 0, 0.1, 0.09, 3);
  cyl(status, 0.07, 0.08, -3.0, 0.1, -0.05, 3);
  const answer = new THREE.Group(); consoleG.add(answer); answer.position.set(0, 0.55, -2.25);
  box(answer, 6.6, 0.14, 2.3, 0, 0, 0, 1);
  const ansCheck = new THREE.Mesh(checkGeo, gm(5)); ansCheck.scale.setScalar(1.25); ansCheck.position.set(-2.75, 0.14, -0.62); answer.add(ansCheck);
  [[-0.9, -0.75, 3.2], [-0.3, -0.3, 4.6], [-0.3, 0.15, 4.6]].forEach(([x, z, w]) => box(answer, w, 0.06, 0.16, x, 0.14, z, 2));
  [-2.4, -1.3, -0.2, 0.9].forEach((x) => box(answer, 0.95, 0.1, 0.3, x, 0.14, 0.8, 2));

  // agent panel drawer
  const drawer = new THREE.Group(); page.add(drawer);
  box(drawer, 4.3, 0.22, 8.9, 0, 0, 0, 1);
  const dTabs = [0, 1, 2, 3].map((i) => box(drawer, 0.9, 0.08, 0.36, -1.55 + i * 1.03, 0.22, -3.95, i === 0 ? 3 : 2));
  for (let i = 0; i < 8; i++) box(drawer, i % 3 === 0 ? 3.6 : 2.8, 0.05, 0.28, i % 3 === 0 ? 0 : 0.4, 0.22, -3.1 + i * 0.95, i === 5 ? 3 : i % 3 === 0 ? 1 : 2);

  // trust boundary: a dashed box round the page content
  const boundG = new THREE.EdgesGeometry(new THREE.BoxGeometry(16.3, 2.8, 9.6));
  const bound = new THREE.LineSegments(boundG, gm(4, "dl")); bound.computeLineDistances(); bound.position.set(0, 1.2, 0.3); page.add(bound);

  // assembly centre lines (visible when exploded)
  const centres = dynLines(8, 2, "cl"); rig.add(centres);

  // parallel agents: two more browsers, each with its own cursor
  function miniRig() {
    const g = new THREE.Group();
    box(g, 16.4, 0.4, 11.2, 0, -0.4, -0.3, 1);
    box(g, 9, 0.12, 0.5, -0.75, 0, -4.6, 2);
    box(g, 2.7, 0.14, 0.62, -6.3, 0, -5.42, 3);
    box(g, 15.6, T, 8.9, 0, 0, 0.3, 1);
    box(g, 9.4, 0.55, 3, -2.7, T, -1.5, 1);
    box(g, 5.2, 0.3, 3, 4.9, T, -1.5, 2);
    [-5.7, -1.9, 1.9, 5.7].forEach((x) => box(g, 3.45, 0.3, 2.7, x, T, 1.55, 1));
    const cur = new THREE.Mesh(cursorGeo, gm(3)); g.add(cur); g.userData.cur = cur;
    g.visible = false; scene.add(g); return g;
  }
  const clones = [miniRig(), miniRig()];
  clones[0].position.set(8, 0, -15);
  clones[1].position.set(16, 0, -30);

  // test-results chart: the suites and the Odysseys rubric averages, to scale
  const chart = new THREE.Group(); scene.add(chart); chart.position.set(0, -0.4, 13); chart.visible = false;
  box(chart, 17, 0.12, 2.6, 0, 0, 0, 2);
  const BARS = [[-7.2, 1, 1], [-5.4, 1, 1], [-3.6, 1, 1], [0.4, 1, 1], [2.2, 0.52, 4], [4.0, 0.96, 5], [5.8, 0.89, 1]];
  const bars = BARS.map(([x, v, ink]) => { const b = box(chart, 1.3, 1, 1.3, x, 0.12, 0, ink); b.userData.v = v; return b; });
  const BAR_H = 7;
  const baseline = dynLines(2, 2, "dl"); chart.add(baseline);
  setSeg(baseline, 0, new THREE.Vector3(-0.6, 0.12 + 0.31 * BAR_H, 0.75), new THREE.Vector3(6.8, 0.12 + 0.31 * BAR_H, 0.75));
  setSeg(baseline, 1, new THREE.Vector3(-0.6, 0.12 + 0.445 * BAR_H, 0.75), new THREE.Vector3(6.8, 0.12 + 0.445 * BAR_H, 0.75));
  flushLines(baseline);

  // drafting table with a grid
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(420, 420), gm(7, "g2"));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.42; scene.add(ground);

  // ── G-buffer target + the drawing pass ──
  const size = new THREE.Vector2();
  renderer.getDrawingBufferSize(size);
  const gRT = new THREE.WebGLRenderTarget(size.x, size.y, {
    type: HALF ? THREE.HalfFloatType : THREE.UnsignedByteType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: true, stencilBuffer: false
  });
  const inks = [PAL.paper, PAL.ink, PAL.faded, PAL.sodium, PAL.rouge, PAL.mint, PAL.faded, PAL.faded].map(hex);
  const compU = {
    tG: { value: gRT.texture }, uRes: { value: size.clone() }, uPx: { value: DPR }, uTime: { value: 0 }, uBoil: { value: REDUCE ? 0 : 1 },
    uDim: { value: 0 }, uHalf: { value: HALF ? 1 : 0 },
    uPaper: { value: hex(PAL.paper) }, uDeep: { value: hex(PAL.deep) }, uWash: { value: hex(PAL.wash) }, uInk: { value: inks }
  };
  const COMP = /* glsl */`
    uniform sampler2D tG; uniform vec2 uRes; uniform float uPx, uTime, uBoil, uDim, uHalf;
    uniform vec3 uPaper, uDeep, uWash; uniform vec3 uInk[8];
    varying vec2 vUv;
    float hash(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
    float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
    float fbm(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { v += a * noise(p); p = p * 2.07 + 13.7; a *= 0.5; } return v; }
    float inkOf(vec4 g) { return floor(g.a * 8.0 + 0.002); }
    float shadeOf(vec4 g) { float v = g.a * 8.0; return clamp((v - floor(v + 0.002) - 0.05) / 0.9, 0.0, 1.0); }
    bool solid(float k) { return k > 0.5 && k < 6.5; }
    vec3 nrm(vec4 g) { vec2 n = g.xy * 2.0 - 1.0; return vec3(n, sqrt(max(0.0, 1.0 - dot(n, n)))); }
    void main() {
      vec2 px = uPx / uRes;
      float fr = floor(uTime * 7.0);                       // the line boil runs at 7 drawings a second
      vec2 q = gl_FragCoord.xy / (22.0 * uPx);
      vec2 jit = (vec2(noise(q + fr * 3.17), noise(q.yx + 9.1 + fr * 1.73)) - 0.5) * uBoil * 1.5 * px;
      vec2 uv = vUv + jit;

      vec4 c = texture2D(tG, uv); float kc = inkOf(c); bool sc = solid(kc);
      float dc = sc ? c.b : 1.0; vec3 nc = nrm(c);
      vec2 offs[8];
      offs[0] = vec2(-1, 0); offs[1] = vec2(1, 0); offs[2] = vec2(0, 1); offs[3] = vec2(0, -1);
      offs[4] = vec2(1, 1); offs[5] = vec2(-1, -1); offs[6] = vec2(1, -1); offs[7] = vec2(-1, 1);
      float eI = 0.0, eN = 0.0, lap = -4.0 * dc, nearD = sc ? dc : 2.0, nearK = sc ? kc : 1.0;
      for (int i = 0; i < 8; i++) {
        vec4 g = texture2D(tG, uv + offs[i] * px); float k = inkOf(g); bool s = solid(k); float d = s ? g.b : 1.0;
        if (i < 4) lap += d;
        float a = s ? k : 0.0, b = sc ? kc : 0.0;
        if (abs(a - b) > 0.5) eI = 1.0;
        if (s && sc && abs(k - kc) < 0.5) eN = max(eN, 1.0 - dot(nrm(g), nc));
        if (s && d < nearD) { nearD = d; nearK = k; }
      }
      float eD = sc ? smoothstep(0.014, 0.045, abs(lap) / max(dc, 0.02)) * uHalf : 0.0;
      float e = max(eI, max(smoothstep(0.08, 0.22, eN), eD));

      // paper: mottled exposure, fibres, vignette, fold creases, grain
      vec2 pu = vUv * vec2(uRes.x / uRes.y, 1.0);
      float m = fbm(pu * 2.4 + 3.0);
      vec3 paper = mix(uDeep, uPaper, 0.55 + 0.45 * smoothstep(0.25, 0.75, m));
      paper = mix(paper, uWash, 0.24 * smoothstep(0.5, 0.85, fbm(pu * 1.25 + 11.0)));
      float fib = noise(vec2(pu.x * 380.0, pu.y * 24.0)) * noise(vec2(pu.x * 70.0, pu.y * 260.0));
      paper += (fib - 0.25) * 0.03;
      vec2 cv = (vUv - 0.5) * vec2(1.0, 0.92);
      paper = mix(paper, uDeep * 0.82, smoothstep(0.3, 0.9, length(cv) * 1.3) * 0.78);
      float fx = min(abs(vUv.x - 0.3333), abs(vUv.x - 0.6667)) * uRes.x / uPx;
      float fy = abs(vUv.y - 0.5) * uRes.y / uPx;
      paper += exp(-fx * fx * 0.35) * 0.03 + exp(-fy * fy * 0.35) * 0.022;
      paper += (hash(gl_FragCoord.xy + fr * 17.0) - 0.5) * 0.026;

      vec3 col = paper;
      float live = 1.0 - uDim;
      if (sc) {
        float sh = shadeOf(c);
        vec3 tint = uInk[int(kc)];
        vec3 fill = mix(paper * 0.9, mix(paper, uWash, 0.6), sh);
        fill = mix(fill, tint, (kc > 2.5 ? 0.14 : 0.03) + 0.05 * sh);
        col = mix(col, fill, 1.0 - uDim * 0.7);
        // hatching: one direction for shade, a cross for deep shade, wobbling like a hand
        vec2 fc = gl_FragCoord.xy / uPx;
        float wv = (noise(fc / 34.0 + fr * 0.21) - 0.5) * 0.6;
        float h1 = abs(fract((fc.x + fc.y) / 6.5 + wv) - 0.5);
        float h2 = abs(fract((fc.x - fc.y) / 6.5 - wv) - 0.5);
        float dark = 1.0 - sh;
        float hatch = (1.0 - smoothstep(0.07, 0.17, h1)) * smoothstep(0.36, 0.56, dark) + (1.0 - smoothstep(0.07, 0.17, h2)) * smoothstep(0.6, 0.8, dark) * 0.85;
        col = mix(col, tint, hatch * 0.3 * (0.35 + 0.65 * live));
      } else if (kc > 6.5) {
        float gfade = 1.0 - smoothstep(0.16, 0.5, c.b);
        col = mix(col, uInk[2], shadeOf(c) * 0.2 * gfade * (0.4 + 0.6 * live));
      }
      float lp = 0.74 + 0.26 * noise(gl_FragCoord.xy / (60.0 * uPx) + fr * 0.37);
      float fade = 1.0 - 0.5 * smoothstep(0.22, 0.65, nearD);
      col = mix(col, uInk[int(nearK)], clamp(e * lp * fade * (1.0 - uDim * 0.6), 0.0, 1.0));

      // the agent, gaps and checks glow a little, like a highlighter on the print
      vec3 glow = vec3(0.0);
      for (int i = 0; i < 8; i++) {
        float an = float(i) * 0.785398 + 0.39;
        vec4 g = texture2D(tG, vUv + vec2(cos(an), sin(an)) * 7.0 * px);
        float k = inkOf(g);
        if (k > 2.5 && k < 5.5) glow += uInk[int(k)];
      }
      col += glow / 8.0 * 0.3 * (1.0 - uDim * 0.5);
      gl_FragColor = vec4(col, 1.0);
    }`;
  const post = new THREE.Scene();
  const ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const compMesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: compU, vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }", fragmentShader: COMP, depthTest: false, depthWrite: false
  }));
  compMesh.frustumCulled = false; post.add(compMesh);

  // ── sheets: one keyframe per [data-scene] section ──
  // focus: point framed · sx/sy: where it sits on screen · dist/az/el: the view · e: explode
  const K = [
    { focus: [0, 0.6, 0], sx: 5.6, sy: -0.4, dist: 37, az: 32, el: 34, e: 0.22, tags: 0.6, nums: 0, plan: 0, cons: 0, drawer: 0, bound: 0, clones: 0, chart: 0, dim: 0 },
    { focus: [0, 2.8, 0], sx: 6.2, sy: 0.2, dist: 43, az: -26, el: 27, e: 1, tags: 1, nums: 1, plan: 1, cons: 0, drawer: 0, bound: 0, clones: 0, chart: 0, dim: 0 },
    { focus: [0, 0, 0.2], sx: 0, sy: -3.5, dist: 50, az: 0, el: 86, e: 0, tags: 0.3, nums: 0, plan: 0, cons: 0, drawer: 0, bound: 0, clones: 0, chart: 0, dim: 0.72 },
    { focus: [0, 0.9, 2.4], sx: -10.2, sy: 0.6, dist: 35, az: 14, el: 44, e: 0, tags: 0, nums: 0, plan: 0, cons: 1, drawer: 1, bound: 0, clones: 0, chart: 0, dim: 0 },
    { focus: [8, 0, -15], sx: 19, sy: -1.5, dist: 80, az: -18, el: 32, e: 0.3, tags: 0, nums: 0, plan: 0, cons: 0.2, drawer: 0, bound: 0, clones: 1, chart: 0, dim: 0 },
    { focus: [0, 3.4, 0.3], sx: 18.5, sy: 9.5, dist: 86, az: 72, el: 10, e: 1.5, tags: 1, nums: 0, plan: 1, cons: 0.3, drawer: 0, bound: 0, clones: 0, chart: 0, dim: 0 },
    { focus: [5.65, 1.2, 0.3], sx: 10, sy: 0, dist: 30, az: -18, el: 46, e: 0.1, tags: 0, nums: 0, plan: 0, cons: 0, drawer: 1, bound: 0, clones: 0, chart: 0, dim: 0 },
    { focus: [0, 0.8, 0], sx: -8.6, sy: 0, dist: 44, az: -36, el: 32, e: 0.4, tags: 0.4, nums: 0, plan: 0, cons: 0, drawer: 0, bound: 1, clones: 0, chart: 0, dim: 0 },
    { focus: [0, 0, 0], sx: 13, sy: 0, dist: 55, az: 0, el: 72, e: 0, tags: 0, nums: 0, plan: 0, cons: 0.2, drawer: 0, bound: 0, clones: 0, chart: 0, dim: 0 },
    { focus: [0, 3.2, 13], sx: 15, sy: 7.5, dist: 92, az: 16, el: 14, e: 0, tags: 0, nums: 0, plan: 0, cons: 0, drawer: 0, bound: 0, clones: 0, chart: 1, dim: 0 },
    { focus: [0, 0.6, 0], sx: 12, sy: 6.5, dist: 72, az: 24, el: 36, e: 0.5, tags: 0.5, nums: 0, plan: 0, cons: 0, drawer: 0, bound: 0, clones: 0, chart: 0, dim: 0 },
    { focus: [0, 0.6, 0], sx: 0, sy: -1.8, dist: 37, az: 42, el: 30, e: 0, tags: 0, nums: 0, plan: 0, cons: 0, drawer: 0, bound: 0, clones: 0, chart: 0, dim: 0.15 }
  ];
  const THEMES_IDX = 10;
  const ease = (x) => x * x * x * (x * (x * 6 - 15) + 10);
  const lerp = (a, b, t) => a + (b - a) * t;
  function frame(p) {
    const n = K.length, i = Math.max(0, Math.min(n - 1, Math.floor(p))), j = Math.min(n - 1, i + 1), t = ease(Math.max(0, Math.min(1, p - i)));
    const a = K[i], b = K[j], f = {};
    for (const k in a) f[k] = Array.isArray(a[k]) ? a[k].map((v, q) => lerp(v, b[k][q], t)) : lerp(a[k], b[k], t);
    if (narrow()) { // phones: centre the drawing, step back, and keep the text readable over it
      const asp = innerWidth / innerHeight;
      f.sx = 0; f.sy *= 0.3; f.dist *= asp < 1 ? 1.05 / Math.max(asp, 0.45) : 1;
      f.dim = Math.max(f.dim, 0.6);
    }
    return f;
  }

  // ── state driven by the demo ──
  const pageLocal = (x, z) => new THREE.Vector3(-7.8 + x * 15.6, 0, -4.15 + z * 8.9);
  const C = { pos: new THREE.Vector3(1.1, 0, -3.6), from: new THREE.Vector3(), to: new THREE.Vector3(1.1, 0, -3.6), toY: 0.5, t: 1, dur: 1, hold: 0.5, idx: 0, press: 0, el: null, driven: 0, trailT: 0 };
  const rowState = [0, 0, 0];
  let planSeq = 0, planTimer = 0, slabFlash = 0, ansPop = 0, progress = 0.15, scanT = 1, rebuild = 1, demoRunning = false;
  const flashes = new Set();

  function elAt(p) { // the interactive element under a page-local point, if any
    let best = null, bd = 1e9;
    for (const el of I) {
      const dx = Math.abs(p.x - el.position.x) - el.scale.x / 2, dz = Math.abs(p.z - el.position.z) - el.scale.z / 2;
      const d = Math.max(dx, dz);
      if (d < bd) { bd = d; best = el; }
    }
    return bd < 0.6 ? best : null;
  }
  function goTo(p, el, dur) {
    C.from.copy(C.pos); C.to.set(p.x, 0, p.z); C.toY = el ? el.userData.top : T + 0.3; C.el = el;
    C.t = 0; C.dur = dur || Math.min(1.4, Math.max(0.6, C.from.distanceTo(C.to) / 9)); C.trailT = 1;
  }
  function pickNext() {
    C.idx = (C.idx + 1 + Math.floor(Math.random() * 3)) % I.length;
    const el = I[C.idx];
    goTo(new THREE.Vector3(el.position.x + el.scale.x * 0.18, 0, el.position.z + el.scale.z * 0.1), el);
  }
  function flash(el) { if (!el) return; el.material = gm(3); el.userData.fl = 0.7; flashes.add(el); }
  function pulse(x, y, z, big) {
    const r = rings.find((q) => q.t >= 1) || rings[0];
    r.t = 0; r.big = big || 1; r.m.position.set(x, y + 0.02, z); r.m.visible = true;
  }
  function setRow(i, s) { rowState[i] = s; rowsBox[i].material = gm(s === 1 ? 5 : s === 2 ? 4 : 1); }
  function resetRows() { for (let i = 0; i < 3; i++) setRow(i, 0); }

  addEventListener("ab:demo", (e) => {
    const d = e.detail, k = d.kind;
    if (k === "start") { demoRunning = true; resetRows(); progress = 0.02; planSeq = 99; rebuild = 0; }
    if (k === "continue" || k === "resume") demoRunning = true;
    if (k === "stop" || k === "pause") demoRunning = false;
    if (k === "step") progress = Math.min(0.94, progress + 0.08);
    if (k === "click" && typeof d.x === "number") {
      const p = pageLocal(d.x, d.y); C.driven = 4; goTo(p, elAt(p), 0.45);
    }
    if (k === "type") { flash(I[0]); C.driven = 3; }
    if (k === "look") scanT = 0;
    if (k === "nav") rebuild = 0;
    if (k === "check") { const i = rowState.indexOf(0); if (i >= 0) setRow(i, 1); }
    if (k === "gap") { const i = rowState.indexOf(0); setRow(i >= 0 ? i : 2, 2); }
    if (k === "verified") { for (let i = 0; i < 3; i++) setRow(i, 1); slabFlash = 1.2; ansPop = 1; }
    if (k === "done") { demoRunning = false; progress = 1; const w = consoleG.position; pulse(w.x, w.y + 0.2, w.z, 3); planSeq = 0; planTimer = -3; }
    kick();
  });

  // themes re-ink the drawing
  const DEF = { paper: hex(PAL.paper), wash: hex(PAL.wash), deep: hex(PAL.deep), ink: hex(PAL.ink), agent: hex(PAL.sodium) };
  let themeTo = null;
  addEventListener("ab:theme", (e) => {
    const t = e.detail, bg = hex(t.bg), acc = hex(t.accent);
    themeTo = t.light
      ? { paper: DEF.paper.clone(), wash: DEF.wash.clone(), deep: DEF.deep.clone(), ink: bg.clone().lerp(DEF.ink, 0.15), agent: acc }
      : { paper: bg.clone().lerp(hex(t.panel), 0.55), wash: hex(t.panel).lerp(acc, 0.12), deep: bg.clone().multiplyScalar(0.7), ink: DEF.ink.clone(), agent: acc };
    kick();
  });

  // ── callouts and tag numbers (HTML, projected from 3D) ──
  const NS = "http://www.w3.org/2000/svg";
  const svg = document.querySelector(".leaders"), coWrap = document.querySelector(".co-wrap");
  const v = new THREE.Vector3();
  const at = (obj, x, y, z) => (out) => obj.localToWorld(out.set(x, y, z));
  const CO = [
    { s: 0, k: "A", t: "Command bar · Ctrl+K", a: at(consoleG, 3.3, 0.18, 0.3), dx: 50, dy: 70 },
    { s: 0, k: "B", t: "The agent's cursor", a: (o) => cursor.localToWorld(o.set(0, 0.16, 0)), dx: 90, dy: -70 },
    { s: 0, k: "C", t: "Tab it opened", a: at(tabs[1], 0, 0.5, 0), dx: 60, dy: -46 },
    { s: 1, k: "1", t: "Plan · checklist + notes", a: at(planSlab, 0.5, 0.5, -0.5), dx: 70, dy: -60 },
    { s: 1, k: "2", t: "Drive · real input", a: (o) => cursor.localToWorld(o.set(0, 0.16, 0)), dx: 170, dy: 64 },
    { s: 1, k: "3", t: "Verify · each requirement", a: (o) => rowsCheck[0].localToWorld(o.set(0, 0.1, 0)), dx: 120, dy: 26 },
    { s: 1, k: "4", t: "Report · answer + cost", a: at(consoleG, 3.3, 0.18, 0), dx: 60, dy: 128 },
    { s: 3, k: "A", t: "Command bar", a: at(consoleG, -3.3, 0.18, 0.3), dx: -80, dy: 50 },
    { s: 3, k: "B", t: "Live status", a: at(status, -3.3, 0.1, 0), dx: -90, dy: 0 },
    { s: 3, k: "C", t: "Answer card", a: at(answer, -3.3, 0.14, -0.9), dx: -80, dy: -50 },
    { s: 3, k: "D", t: "Agent panel · Ctrl+Shift+A", a: at(drawer, 0, 0.22, -3.6), dx: -170, dy: -40 },
    { s: 6, k: "H", t: "History", a: at(dTabs[0], 0, 0.5, 0), dx: 40, dy: -150 },
    { s: 6, k: "W", t: "Workflows", a: at(dTabs[1], 0, 0.5, 0), dx: 60, dy: -110 },
    { s: 6, k: "F", t: "Files", a: at(dTabs[2], 0, 0.5, 0), dx: 80, dy: -70 },
    { s: 7, k: "!", t: "Page content is data", a: at(bound, -8.15, 1.4, -4.8), dx: 40, dy: -60 },
    { s: 7, k: "L", t: "Logins · DPAPI, local only", a: at(addr, -3.5, 0.5, 0), dx: -30, dy: -90 },
    { s: 7, k: "K", t: "Keys · OS keychain", a: at(agentBtn, 0, 0.5, 0), dx: -40, dy: 120 }
  ];
  CO.forEach((c) => {
    c.el = document.createElement("div"); c.el.className = "co" + (c.dx < 0 ? " l" : "");
    const b = document.createElement("b"); b.textContent = c.k; const s = document.createElement("span"); s.textContent = c.t;
    c.el.append(b, s); coWrap.appendChild(c.el);
    c.path = document.createElementNS(NS, "path"); c.dot = document.createElementNS(NS, "circle"); c.dot.setAttribute("r", "2.6");
    c.path.style.opacity = c.dot.style.opacity = 0; svg.append(c.path, c.dot);
  });
  const TN = I.map((_, i) => { const el = document.createElement("span"); el.className = "tn"; el.textContent = i + 1; coWrap.appendChild(el); return el; });
  function toScreen(o) {
    o.project(camera);
    return { x: (o.x + 1) / 2 * innerWidth, y: (1 - o.y) / 2 * innerHeight, ok: o.z < 1 && o.z > -1 };
  }
  function updateCallouts(p, f) {
    const hideAll = narrow();
    for (const c of CO) {
      let o = hideAll ? 0 : Math.max(0, 1 - Math.abs(p - c.s) * 2.6);
      let s = null;
      if (o > 0.01) { c.a(v); s = toScreen(v); if (!s.ok) o = 0; }
      if (o <= 0.01) { if (c.on) { c.el.style.opacity = c.path.style.opacity = c.dot.style.opacity = 0; c.on = false; } continue; }
      if (!c.on) c.w = c.el.offsetWidth || 160;
      c.on = true;
      const sg = c.dx < 0 ? -1 : 1;
      let lx = s.x + c.dx, ly = Math.max(100, Math.min(innerHeight - 40, s.y + c.dy));
      lx = sg > 0 ? Math.min(lx, innerWidth - 44 - c.w) : Math.max(lx, 44 + c.w); // keep labels inside the sheet frame
      c.el.style.transform = `translate(${lx.toFixed(1)}px, ${ly.toFixed(1)}px) translate(${sg > 0 ? 0 : -100}%, -50%)`;
      c.path.setAttribute("d", `M${s.x.toFixed(1)} ${s.y.toFixed(1)} L${(lx - sg * 18).toFixed(1)} ${ly.toFixed(1)} H${lx.toFixed(1)}`);
      c.dot.setAttribute("cx", s.x.toFixed(1)); c.dot.setAttribute("cy", s.y.toFixed(1));
      c.el.style.opacity = c.path.style.opacity = c.dot.style.opacity = o.toFixed(3);
    }
    const no = hideAll ? 0 : f.nums * (1 - f.dim);
    TN.forEach((el, i) => {
      if (no < 0.02) { if (el._on) { el.style.opacity = 0; el._on = false; } return; }
      tagMeshes[i].localToWorld(v.set(-0.5, 0.5, -0.5)); const s = toScreen(v);
      el._on = true; el.style.opacity = s.ok ? no.toFixed(3) : 0;
      el.style.transform = `translate(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px) translate(-50%, -100%)`;
    });
  }

  // ── resize, visibility ──
  let needs = true;
  const kick = () => { needs = true; };
  addEventListener("ab:scroll", kick);
  function resize() {
    camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight, false);
    renderer.getDrawingBufferSize(size); gRT.setSize(size.x, size.y); compU.uRes.value.copy(size);
    kick();
  }
  addEventListener("resize", resize);
  let hidden = false;
  const clock = new THREE.Clock();
  document.addEventListener("visibilitychange", () => { hidden = document.hidden; if (!hidden) clock.getDelta(); });

  // ── loop ──
  const UP = new THREE.Vector3(0, 1, 0), dir = new THREE.Vector3(), right = new THREE.Vector3(), upv = new THREE.Vector3(), look = new THREE.Vector3();
  const sm = { x: 0, y: 0 };
  const a3 = new THREE.Vector3(), b3 = new THREE.Vector3();
  let t = 0, frames = 0, slowAcc = 0, tuned = false;

  function loop() {
    requestAnimationFrame(loop);
    if (hidden) return;
    let dt = Math.min(clock.getDelta(), 0.05);
    if (REDUCE) { if (!needs) return; dt = 0; }
    needs = false;
    t += dt;
    const p = AB.p || 0, f = frame(p);

    // camera from the sheet's view, with a little pointer parallax
    const k = REDUCE ? 1 : 1 - Math.exp(-dt * 2.5);
    sm.x += ((REDUCE ? 0 : AB.mx || 0) - sm.x) * k; sm.y += ((REDUCE ? 0 : AB.my || 0) - sm.y) * k;
    const az = THREE.MathUtils.degToRad(f.az + sm.x * 4), el = THREE.MathUtils.degToRad(Math.min(87, f.el + sm.y * 2.5));
    dir.set(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az));
    right.crossVectors(UP, dir).normalize(); upv.crossVectors(dir, right);
    look.set(...f.focus).addScaledVector(right, -f.sx).addScaledVector(upv, -f.sy);
    camera.position.copy(look).addScaledVector(dir, f.dist); camera.lookAt(look);
    camera.updateMatrixWorld();
    lightV.copy(LIGHT_W).transformDirection(camera.matrixWorldInverse);

    // explode the assembly
    const e = f.e;
    page.position.y = e * 1.6;
    I.forEach((elm, i) => {
      const tg = tagMeshes[i];
      tg.visible = f.tags > 0.02;
      tg.position.set(elm.position.x - elm.scale.x / 2 + 0.36, elm.userData.top + 0.3 + e * 1.6 + 0.035, elm.position.z - elm.scale.z / 2 + 0.05);
      tg.scale.set(0.62 * f.tags, 0.07, 0.36 * f.tags);
      setSeg(drops, i, a3.set(tg.position.x, elm.userData.top, tg.position.z), b3.set(tg.position.x, tg.position.y, tg.position.z));
    });
    drops.visible = f.tags > 0.3 && e > 0.05; flushLines(drops);

    // plan / verifier slab
    plan.visible = f.plan > 0.02;
    plan.scale.setScalar(Math.max(0.001, f.plan));
    plan.position.y = 2.4 + e * 3.2;
    if (!demoRunning && plan.visible && !REDUCE) { // idle: tick, gap, fix, tick, verified, rest
      planTimer += dt;
      if (planTimer > 1.25) {
        planTimer = 0; planSeq = (planSeq + 1) % 8;
        if (planSeq === 0) resetRows();
        if (planSeq === 1) setRow(0, 1);
        if (planSeq === 2) setRow(1, 2);
        if (planSeq === 3) setRow(1, 1);
        if (planSeq === 4) setRow(2, 1);
        if (planSeq === 5) { slabFlash = 1; ansPop = 1; }
      }
    }
    if (REDUCE && planSeq !== 42) { setRow(0, 1); setRow(1, 1); setRow(2, 1); planSeq = 42; }
    rowsCheck.forEach((ck, i) => { const target = rowState[i] === 1 ? 1 : 0.001; ck.scale.setScalar(REDUCE ? target : lerp(ck.scale.x, target, 1 - Math.exp(-dt * 10))); });
    slabFlash = Math.max(0, slabFlash - dt); planSlab.material = gm(slabFlash > 0 ? 5 : 1);

    // centre lines from the chassis up through the exploded parts
    centres.visible = e > 0.08;
    if (centres.visible) {
      const py = page.position.y;
      [[-7.8, -4.15], [7.8, -4.15], [-7.8, 4.75], [7.8, 4.75]].forEach(([x, z], i) => setSeg(centres, i, a3.set(x, -0.4, z), b3.set(x, py + T + 0.6, z)));
      const pl = plan.position, s = plan.scale.x;
      [[-2.3, -1.7], [2.3, -1.7], [-2.3, 1.7], [2.3, 1.7]].forEach(([x, z], i) => setSeg(centres, 4 + i, a3.set(pl.x + x * s, py + T, pl.z + z * s), b3.set(pl.x + x * s, py + pl.y + 0.3, pl.z + z * s)));
      if (f.plan < 0.05) for (let i = 4; i < 8; i++) setSeg(centres, i, a3.set(0, 0, 0), b3.set(0, 0, 0));
      flushLines(centres);
    }

    // console, answer card, drawer, boundary
    consoleG.position.set(0, T + 0.35 + f.cons * 0.9 + e * 0.6, 3.62);
    answer.visible = f.cons > 0.3; answer.scale.set(1, Math.max(0.001, (f.cons - 0.3) / 0.7), 1);
    if (!demoRunning && !REDUCE) progress = (progress + dt * 0.06) % 1;
    const pw = Math.max(0.05, progress * 6.4); prog.scale.x = pw; prog.position.x = -3.25 + pw / 2;
    ansPop = Math.max(0, ansPop - dt * 0.8);
    ansCheck.scale.setScalar(1.25 * (1 + Math.sin(Math.min(1, 1 - ansPop) * Math.PI) * 0.35 * (ansPop > 0 ? 1 : 0)));
    drawer.visible = f.drawer > 0.01;
    drawer.position.set(5.65 + (1 - f.drawer) * 8, T + 0.8 + e * 0.4, 0.3);
    bound.visible = f.bound > 0.02;
    bound.scale.setScalar(0.94 + 0.06 * f.bound);

    // page rebuild after a navigation: elements are re-drawn from the plate up
    if (rebuild < 1) {
      rebuild = Math.min(1, rebuild + (dt || 1) / 0.9);
      pageParts.forEach((m, i) => {
        const g = Math.max(0.02, Math.min(1, rebuild * 1.9 - (i / pageParts.length) * 0.9));
        m.scale.y = m.userData.sy * g; m.position.y = m.userData.y0 + m.scale.y / 2;
      });
    }

    // the cursor: idle tour of the tagged elements, or following the demo's clicks
    C.driven = Math.max(0, C.driven - dt);
    const hover = 0.95 + e * 2.4;
    if (C.t < 1) {
      C.t = Math.min(1, C.t + (dt || 1) / C.dur);
      const u = ease(C.t);
      C.pos.lerpVectors(C.from, C.to, u);
      if (C.t >= 1) { C.press = 1; pulse(C.to.x, C.toY, C.to.z, 1); flash(C.el); C.hold = 0.5 + Math.random() * 0.5; }
    } else if (!REDUCE) {
      C.hold -= dt;
      if (C.hold <= 0 && C.driven <= 0 && !demoRunning) pickNext();
    }
    C.press = Math.max(0, C.press - dt * 2.6);
    const arc = C.t < 1 ? Math.sin(C.t * Math.PI) * (0.8 + C.from.distanceTo(C.to) * 0.06) : 0;
    const dip = Math.sin(C.press * Math.PI);
    cursor.position.set(C.pos.x, C.toY + hover + arc - dip * (hover - 0.1), C.pos.z);
    cursor.rotation.y = Math.sin(t * 0.7) * 0.08;
    // planned arc, dashed
    C.trailT = C.t < 1 ? 1 : Math.max(0, C.trailT - dt * 2.5);
    trail.visible = C.trailT > 0.05 && !REDUCE;
    if (trail.visible) {
      const pa = trailG.attributes.position.array, la = trailG.attributes.lineDistance.array, dist = C.from.distanceTo(C.to);
      let acc = 0;
      for (let i = 0; i < TRAIL_N; i++) {
        const s = i / (TRAIL_N - 1);
        const x = lerp(C.from.x, C.to.x, s), z = lerp(C.from.z, C.to.z, s), y = C.toY + hover + Math.sin(s * Math.PI) * (0.8 + dist * 0.06);
        if (i) acc += Math.hypot(x - pa[i * 3 - 3], y - pa[i * 3 - 2], z - pa[i * 3 - 1]);
        pa[i * 3] = x; pa[i * 3 + 1] = y; pa[i * 3 + 2] = z; la[i] = acc;
      }
      trailG.attributes.position.needsUpdate = true; trailG.attributes.lineDistance.needsUpdate = true;
    }
    for (const r of rings) {
      if (r.t >= 1) { r.m.visible = false; continue; }
      r.t = Math.min(1, r.t + (dt || 1) / 0.7);
      const s = (0.15 + r.t * 0.85) * r.big; r.m.scale.set(s, 1, s); r.m.visible = r.t < 0.92;
    }
    for (const m of flashes) { m.userData.fl -= dt || 1; if (m.userData.fl <= 0) { m.material = gm(m.userData.ink); flashes.delete(m); } }
    scan.visible = scanT < 1;
    if (scan.visible) { scanT = Math.min(1, scanT + (dt || 1) / 0.9); scan.position.set(-7.8 + scanT * 15.6, HT + 0.75, 0.3); }

    // parallel agents
    clones.forEach((g, i) => {
      g.visible = f.clones > 0.01; if (!g.visible) return;
      g.scale.setScalar(Math.max(0.001, f.clones));
      const ph = t * (0.5 + i * 0.17) + i * 2;
      g.userData.cur.position.set(Math.sin(ph) * 6, T + 1.1 + Math.abs(Math.sin(ph * 2.3)) * 0.6, Math.cos(ph * 1.3) * 3);
    });

    // chart
    chart.visible = f.chart > 0.01;
    if (chart.visible) bars.forEach((b, i) => {
      const h = Math.max(0.02, BAR_H * b.userData.v * Math.min(1, Math.max(0, f.chart * 1.6 - i * 0.08)));
      b.scale.y = h; b.position.y = 0.12 + h / 2;
    });

    // ink: theme colours on the finish-schedule sheet, otherwise the cyanotype inks
    const onThemes = Math.max(0, 1 - Math.abs(p - THEMES_IDX) * 1.5);
    const tk = REDUCE ? 1 : 1 - Math.exp(-dt * 3);
    const goal = themeTo && onThemes > 0.5 ? themeTo : DEF;
    compU.uPaper.value.lerp(goal.paper, tk); compU.uWash.value.lerp(goal.wash, tk); compU.uDeep.value.lerp(goal.deep, tk);
    inks[1].lerp(goal.ink, tk); inks[3].lerp(goal.agent, tk);

    compU.uTime.value = REDUCE ? 0 : t;
    compU.uDim.value = f.dim;
    renderer.setRenderTarget(gRT); renderer.clear(); renderer.render(scene, camera);
    renderer.setRenderTarget(null); renderer.render(post, ortho);
    updateCallouts(p, f);

    // adaptive resolution after the first couple of seconds
    if (!tuned && !REDUCE) {
      frames++; slowAcc += dt;
      if (frames === 90) {
        tuned = true;
        if (slowAcc / frames > 0.034 && DPR > 1) { DPR = Math.max(1, DPR * 0.7); renderer.setPixelRatio(DPR); compU.uPx.value = DPR; resize(); }
      }
    }
  }
  pickNext();
  loop();
  document.documentElement.classList.add("gl-ready");
}
