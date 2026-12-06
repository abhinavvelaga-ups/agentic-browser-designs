// Agentic Browser — "Orbit" 3D world.
// The app icon rebuilt as a glass orrery (two dispersive glass rings around light filaments, a crystal
// four-point star), inside a spiral galaxy of ~1,400 tiny web pages drawn procedurally into one atlas.
// The agent is a satellite that leaves its orbit to visit pages; extra satellites appear for parallel agents.
// Scroll (window.AB.p) moves the camera through 12 keyframed chapters; the galaxy re-forms into 11 clusters
// for the layers chapter and condenses into the icon's two orbits at the end.
import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";

const AB = window.AB || (window.AB = { p: 0, vel: 0, mx: 0, my: 0 });
const REDUCE = !!window.AB_REDUCE;
const canvas = document.getElementById("gl");

let renderer = null;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
} catch (e) {
  console.warn("3D scene unavailable:", e && e.message);
  document.documentElement.classList.add("no-gl");
  renderer = null;
}
if (renderer) init();

function init() {
  const narrow = () => innerWidth < 820;
  const SMALL = narrow();
  let DPR = Math.min(window.devicePixelRatio || 1, SMALL ? 1.5 : 1.75);
  renderer.setPixelRatio(DPR);
  renderer.setSize(innerWidth, innerHeight, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const C = {
    abyss: new THREE.Color("#05060F"), night: new THREE.Color("#141a52"), peri: new THREE.Color("#8E95FF"), ion: new THREE.Color("#3FD8F6"),
    star: new THREE.Color("#F2F4FF"), lilac: new THREE.Color("#C9B8FF"), ok: new THREE.Color("#5BE3B0"), amber: new THREE.Color("#FFC86B"), rose: new THREE.Color("#FF8FD8")
  };

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, 0.1, 260);
  camera.position.set(0, 0.6, 9.5);

  // ── environment for the glass: a dark dome with coloured softboxes ──
  {
    const envScene = new THREE.Scene();
    const m = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      vertexShader: "varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: `varying vec3 vP;
        float box(vec3 d, vec3 c, float a, float b){ return smoothstep(a, b, dot(d, normalize(c))); }
        void main(){
          vec3 d = normalize(vP);
          vec3 col = mix(vec3(0.004, 0.005, 0.018), vec3(0.035, 0.04, 0.13), smoothstep(-0.5, 0.9, d.y));
          col += vec3(0.62, 0.66, 1.9) * box(d, vec3(-0.65, 0.55, 0.55), 0.90, 0.975);
          col += vec3(0.18, 1.35, 1.7) * box(d, vec3(0.75, 0.15, 0.55), 0.92, 0.985);
          col += vec3(1.3, 0.55, 1.25) * 0.55 * box(d, vec3(0.1, -0.75, -0.6), 0.94, 0.99);
          col += vec3(1.6) * box(d, vec3(0.0, 0.95, 0.25), 0.975, 0.995);
          col += vec3(0.9, 0.95, 1.4) * 0.35 * smoothstep(0.0, 0.03, 0.03 - abs(d.y - 0.05));
          gl_FragColor = vec4(col, 1.0);
        }`
    });
    envScene.add(new THREE.Mesh(new THREE.SphereGeometry(10, 48, 24), m));
    const pm = new THREE.PMREMGenerator(renderer);
    scene.environment = pm.fromScene(envScene, 0.02).texture;
    pm.dispose();
  }

  // ── nebula dome ──
  const NOISE = `
    float h3(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
    float n3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
                 mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
    float fbm(vec3 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++){ s += a * n3(p); p = p * 2.03 + 11.7; a *= 0.5; } return s; }`;
  const nebulaU = { uTime: { value: 0 }, uA: { value: C.abyss }, uB: { value: C.night }, uC: { value: C.peri }, uD: { value: C.ion }, uE: { value: C.rose } };
  const nebula = new THREE.Mesh(new THREE.SphereGeometry(120, 64, 32), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: nebulaU,
    vertexShader: "varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: NOISE + `
      uniform float uTime; uniform vec3 uA, uB, uC, uD, uE; varying vec3 vD;
      void main(){
        vec3 d = normalize(vD);
        float n = fbm(d * 2.3 + vec3(0.0, uTime * 0.012, 0.0));
        float n2 = fbm(d * 5.1 - vec3(uTime * 0.007));
        float band = exp(-pow(d.y * 2.4 - 0.35 * sin(d.x * 2.7 + d.z), 2.0));
        vec3 col = uA;
        col = mix(col, uB * 0.55, smoothstep(0.3, 0.85, n) * 0.9);
        col += uC * pow(smoothstep(0.42, 0.95, n2 * (0.45 + band)), 2.2) * 0.42;
        col += uD * pow(smoothstep(0.55, 1.0, n * n2 * 1.9 * band), 3.0) * 0.32;
        col += uE * pow(smoothstep(0.6, 1.0, n2 * (1.0 - band) * 1.3), 4.0) * 0.12;
        gl_FragColor = vec4(col, 1.0);
      }`
  }));
  nebula.renderOrder = -10;
  scene.add(nebula);

  // ── stars ──
  {
    const N = SMALL ? 1800 : 3600, pos = new Float32Array(N * 3), size = new Float32Array(N), ph = new Float32Array(N), tint = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, r = 40 + Math.random() * 70, s = Math.sqrt(1 - u * u);
      pos.set([Math.cos(a) * s * r, u * r * 0.8, Math.sin(a) * s * r], i * 3);
      size[i] = Math.pow(Math.random(), 6) * 3.2 + 0.5; ph[i] = Math.random() * 6.28; tint[i] = Math.random();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("aSize", new THREE.BufferAttribute(size, 1));
    g.setAttribute("aPh", new THREE.BufferAttribute(ph, 1)); g.setAttribute("aTint", new THREE.BufferAttribute(tint, 1));
    const stars = new THREE.Points(g, new THREE.ShaderMaterial({
      blending: THREE.AdditiveBlending, depthWrite: false,
      uniforms: { uTime: nebulaU.uTime, uPR: { value: DPR }, uA: { value: C.peri }, uB: { value: C.ion } },
      vertexShader: `attribute float aSize, aPh, aTint; uniform float uTime, uPR; varying float vA; varying float vT;
        void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv;
          vA = 0.55 + 0.45 * sin(uTime * (0.6 + aTint) + aPh); vT = aTint;
          gl_PointSize = aSize * uPR * (1.0 + step(2.6, aSize) * 2.0); }`,
      fragmentShader: `uniform vec3 uA, uB; varying float vA; varying float vT;
        void main(){ vec2 c = gl_PointCoord - 0.5; float d = length(c);
          float core = smoothstep(0.5, 0.0, d); float spike = max(0.0, 1.0 - abs(c.x) * 18.0) * max(0.0, 1.0 - abs(c.y) * 2.2) + max(0.0, 1.0 - abs(c.y) * 18.0) * max(0.0, 1.0 - abs(c.x) * 2.2);
          vec3 col = mix(vec3(1.0), mix(uA, uB, vT), 0.45);
          gl_FragColor = vec4(col * (core * core + spike * 0.35) * vA * 0.9, 1.0); }`
    }));
    stars.renderOrder = -6;
    scene.add(stars);
  }

  // ── page atlas: 8×8 tiny web pages, dark UI so they glow additively ──
  const GRID = 8, CW = 320, CH = 214;
  const atlasCanvas = document.createElement("canvas");
  atlasCanvas.width = CW * GRID; atlasCanvas.height = CH * GRID;
  drawAtlas(atlasCanvas.getContext("2d"));
  const atlas = new THREE.CanvasTexture(atlasCanvas);
  atlas.colorSpace = THREE.SRGBColorSpace; atlas.anisotropy = 4; atlas.generateMipmaps = true; atlas.minFilter = THREE.LinearMipmapLinearFilter;

  function drawAtlas(ctx) {
    const P = ["#8E95FF", "#3FD8F6", "#F2F4FF", "#C9B8FF", "#5BE3B0", "#FFC86B", "#FF8FD8"];
    let seed = 7;
    const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const pick = (a) => a[Math.floor(R() * a.length)];
    const rr = (x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); };
    const line = (x, y, w, a, c, hgt) => { ctx.fillStyle = hexA(c || "#F2F4FF", a); rr(x, y, w, hgt || 5, 2.5); ctx.fill(); };
    function hexA(h, a) { const n = parseInt(h.slice(1), 16); return "rgba(" + (n >> 16) + "," + ((n >> 8) & 255) + "," + (n & 255) + "," + a + ")"; }
    for (let cell = 0; cell < GRID * GRID; cell++) {
      const x0 = (cell % GRID) * CW, y0 = Math.floor(cell / GRID) * CH, kind = cell % 12, acc = pick(P);
      ctx.save(); ctx.translate(x0, y0);
      ctx.beginPath(); ctx.rect(0, 0, CW, CH); ctx.clip();
      ctx.fillStyle = "#06081a"; ctx.fillRect(0, 0, CW, CH);
      ctx.fillStyle = "rgba(142,149,255,0.16)"; ctx.fillRect(0, 0, CW, 24);
      for (let k = 0; k < 3; k++) { ctx.fillStyle = "rgba(242,244,255,0.35)"; ctx.beginPath(); ctx.arc(12 + k * 11, 12, 3.2, 0, 7); ctx.fill(); }
      ctx.fillStyle = "rgba(242,244,255,0.13)"; rr(52, 6, CW * 0.55, 12, 6); ctx.fill();
      ctx.fillStyle = hexA(acc, 0.6); rr(CW - 46, 6, 34, 12, 6); ctx.fill();
      const top = 34, L = 16, W = CW - 32;
      if (kind === 0) { // search results
        line(L, top, 70, 0.9, acc, 9); ctx.strokeStyle = "rgba(242,244,255,0.3)"; ctx.lineWidth = 1.5; rr(L + 84, top - 3, W - 84, 16, 8); ctx.stroke();
        for (let r = 0; r < 5; r++) { const y = top + 28 + r * 30; line(L, y, 90 + R() * 120, 0.85, "#8E95FF", 6); line(L, y + 10, 70, 0.55, "#3FD8F6", 3); line(L, y + 17, W * (0.6 + R() * 0.35), 0.22); }
      } else if (kind === 1) { // shop grid
        for (let r = 0; r < 2; r++) for (let c = 0; c < 3; c++) {
          const x = L + c * (W / 3), y = top + r * 86, w = W / 3 - 10;
          ctx.strokeStyle = "rgba(242,244,255,0.16)"; rr(x, y, w, 78, 8); ctx.stroke();
          const g = ctx.createLinearGradient(x, y, x + w, y + 40); g.addColorStop(0, hexA(pick(P), 0.75)); g.addColorStop(1, hexA(pick(P), 0.25));
          ctx.fillStyle = g; rr(x + 14, y + 10, w - 46, 34, 6); ctx.fill();
          line(x + 8, y + 52, w * 0.6, 0.5); line(x + 8, y + 62, 34, 0.9, "#FFC86B", 7);
        }
      } else if (kind === 2) { // article
        line(L, top, W * 0.8, 0.9, "#F2F4FF", 12); line(L, top + 18, W * 0.5, 0.9, "#F2F4FF", 12);
        const g = ctx.createLinearGradient(L, top + 40, L + W, top + 110); g.addColorStop(0, hexA(acc, 0.7)); g.addColorStop(1, "rgba(20,24,60,0.4)");
        ctx.fillStyle = g; rr(L, top + 40, W * 0.48, 70, 8); ctx.fill();
        for (let r = 0; r < 8; r++) line(L + W * 0.52, top + 42 + r * 9, W * (0.36 + R() * 0.1), 0.24, "#F2F4FF", 4);
        for (let r = 0; r < 6; r++) line(L, top + 124 + r * 9, W * (0.7 + R() * 0.3), 0.22, "#F2F4FF", 4);
      } else if (kind === 3) { // form
        line(L, top, 110, 0.9, "#F2F4FF", 10);
        for (let r = 0; r < 4; r++) { const y = top + 22 + r * 32; line(L, y, 50, 0.45, "#C9B8FF", 4); ctx.strokeStyle = r === 1 ? hexA("#3FD8F6", 0.9) : "rgba(242,244,255,0.25)"; ctx.lineWidth = r === 1 ? 2 : 1.2; rr(L, y + 8, W * 0.7, 16, 5); ctx.stroke(); }
        ctx.fillStyle = hexA("#3FD8F6", 0.85); rr(L, top + 152, 90, 18, 9); ctx.fill();
      } else if (kind === 4) { // spreadsheet
        ctx.strokeStyle = "rgba(142,149,255,0.25)"; ctx.lineWidth = 1;
        for (let r = 0; r <= 9; r++) { ctx.beginPath(); ctx.moveTo(L, top + r * 18); ctx.lineTo(L + W, top + r * 18); ctx.stroke(); }
        for (let c = 0; c <= 6; c++) { ctx.beginPath(); ctx.moveTo(L + c * W / 6, top); ctx.lineTo(L + c * W / 6, top + 162); ctx.stroke(); }
        for (let r = 0; r < 9; r++) for (let c = 0; c < 6; c++) if (R() > 0.35) line(L + c * W / 6 + 5, top + r * 18 + 7, (W / 6 - 12) * (0.4 + R() * 0.6), r === 0 ? 0.8 : 0.3, r === 0 ? "#8E95FF" : "#F2F4FF", 4);
        ctx.strokeStyle = hexA("#5BE3B0", 0.95); ctx.lineWidth = 2; ctx.strokeRect(L + 2 * W / 6, top + 3 * 18, W / 6, 18);
      } else if (kind === 5) { // map
        for (let k = 0; k < 7; k++) { ctx.fillStyle = hexA(k % 2 ? "#5BE3B0" : "#3FD8F6", 0.12 + R() * 0.12); ctx.beginPath(); ctx.ellipse(L + R() * W, top + R() * 160, 30 + R() * 60, 20 + R() * 40, R() * 3, 0, 7); ctx.fill(); }
        ctx.strokeStyle = "rgba(242,244,255,0.18)"; ctx.lineWidth = 3; for (let k = 0; k < 5; k++) { ctx.beginPath(); ctx.moveTo(L, top + R() * 170); ctx.bezierCurveTo(L + W * 0.3, top + R() * 170, L + W * 0.6, top + R() * 170, L + W, top + R() * 170); ctx.stroke(); }
        ctx.strokeStyle = hexA("#FFC86B", 0.95); ctx.lineWidth = 3.5; ctx.setLineDash([7, 5]); ctx.beginPath(); ctx.moveTo(L + 20, top + 140); ctx.bezierCurveTo(L + 90, top + 40, L + 170, top + 160, L + W - 30, top + 40); ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle = "#FF8FD8"; ctx.beginPath(); ctx.arc(L + W - 30, top + 40, 6, 0, 7); ctx.fill();
      } else if (kind === 6) { // chat
        for (let r = 0; r < 6; r++) { const me = r % 2 === 1, w = 80 + R() * 110, y = top + r * 28; ctx.fillStyle = me ? hexA("#8E95FF", 0.55) : "rgba(242,244,255,0.12)"; rr(me ? L + W - w : L, y, w, 20, 9); ctx.fill(); }
        ctx.strokeStyle = "rgba(242,244,255,0.25)"; rr(L, top + 168, W, 14, 7); ctx.stroke();
      } else if (kind === 7) { // dashboard
        for (let k = 0; k < 3; k++) { ctx.fillStyle = "rgba(142,149,255,0.12)"; rr(L + k * W / 3, top, W / 3 - 8, 38, 7); ctx.fill(); line(L + k * W / 3 + 8, top + 10, 30, 0.5); line(L + k * W / 3 + 8, top + 20, 50, 0.95, pick(P), 9); }
        for (let k = 0; k < 12; k++) { const hgt = 20 + R() * 80; ctx.fillStyle = hexA(k === 8 ? "#3FD8F6" : "#8E95FF", k === 8 ? 0.95 : 0.5); rr(L + k * (W / 12) + 2, top + 160 - hgt, W / 12 - 6, hgt, 3); ctx.fill(); }
        ctx.strokeStyle = hexA("#5BE3B0", 0.9); ctx.lineWidth = 2; ctx.beginPath(); for (let k = 0; k <= 12; k++) { const x = L + k * W / 12, y = top + 110 - Math.sin(k * 0.7) * 20 - k * 3; k ? ctx.lineTo(x, y) : ctx.moveTo(x, y); } ctx.stroke();
      } else if (kind === 8) { // video grid
        for (let r = 0; r < 2; r++) for (let c = 0; c < 3; c++) {
          const x = L + c * W / 3, y = top + r * 84, w = W / 3 - 8;
          const g = ctx.createLinearGradient(x, y, x + w, y + 54); g.addColorStop(0, hexA(pick(P), 0.6)); g.addColorStop(1, hexA(pick(P), 0.15));
          ctx.fillStyle = g; rr(x, y, w, 54, 6); ctx.fill();
          ctx.fillStyle = "rgba(242,244,255,0.85)"; ctx.beginPath(); ctx.moveTo(x + w / 2 - 6, y + 19); ctx.lineTo(x + w / 2 + 9, y + 27); ctx.lineTo(x + w / 2 - 6, y + 35); ctx.fill();
          line(x, y + 62, w * 0.8, 0.45); line(x, y + 71, w * 0.5, 0.22);
        }
      } else if (kind === 9) { // calendar
        line(L, top, 90, 0.9, "#F2F4FF", 10);
        for (let r = 0; r < 5; r++) for (let c = 0; c < 7; c++) {
          const x = L + c * W / 7, y = top + 22 + r * 29, on = R() > 0.82, pickDay = r === 2 && c === 5;
          ctx.fillStyle = pickDay ? hexA("#3FD8F6", 0.95) : on ? hexA("#8E95FF", 0.5) : "rgba(242,244,255,0.07)"; rr(x + 2, y, W / 7 - 6, 24, 5); ctx.fill();
        }
      } else if (kind === 10) { // code repo
        for (let r = 0; r < 4; r++) { line(L, top + r * 13, 12, 0.6, "#C9B8FF", 7); line(L + 18, top + r * 13 + 1, 60 + R() * 60, 0.45, "#F2F4FF", 5); }
        ctx.fillStyle = "rgba(10,12,34,1)"; rr(L, top + 58, W, 118, 8); ctx.fill();
        for (let r = 0; r < 10; r++) { let x = L + 10 + (r % 3) * 12; for (let k = 0; k < 3; k++) { const w = 14 + R() * 50; line(x, top + 66 + r * 11, w, 0.85, pick(["#8E95FF", "#3FD8F6", "#5BE3B0", "#FFC86B", "#F2F4FF"]), 4); x += w + 6; } }
      } else { // pdf
        ctx.fillStyle = "rgba(242,244,255,0.85)"; rr(L + W * 0.2, top, W * 0.6, 176, 4); ctx.fill();
        for (let r = 0; r < 14; r++) { ctx.fillStyle = r === 0 ? "rgba(10,12,34,0.8)" : "rgba(10,12,34,0.35)"; rr(L + W * 0.24, top + 10 + r * 11.5, W * (r === 0 ? 0.3 : 0.44 + R() * 0.08), r === 0 ? 7 : 4, 2); ctx.fill(); }
        ctx.fillStyle = hexA("#FFC86B", 0.5); rr(L + W * 0.24, top + 10 + 6 * 11.5 - 2, W * 0.3, 8, 2); ctx.fill();
      }
      if (R() < 0.42) { // the agent's view: numbered perception tags
        ctx.font = "600 10px ui-monospace, monospace";
        for (let k = 0; k < 4; k++) {
          const x = L + R() * (W - 60), y = top + R() * 140, w = 30 + R() * 50, h = 14 + R() * 12;
          ctx.strokeStyle = hexA("#3FD8F6", 0.85); ctx.lineWidth = 1.5; rr(x, y, w, h, 3); ctx.stroke();
          ctx.fillStyle = "#3FD8F6"; rr(x - 4, y - 8, 16, 12, 3); ctx.fill(); ctx.fillStyle = "#06081a"; ctx.fillText(String(1 + Math.floor(R() * 40)), x - 1, y + 1);
        }
      }
      ctx.restore();
    }
  }

  // ── galaxy of pages (instanced quads, billboarded in view space, additive) ──
  const N = SMALL ? 700 : (REDUCE ? 1000 : 1400);
  const orb = new Float32Array(N * 4), posB = new Float32Array(N * 3), posC = new Float32Array(N * 3), info = new Float32Array(N * 2), hi = new Float32Array(N);
  const gauss = () => { let u = 0, v = 0; while (!u) u = Math.random(); while (!v) v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(6.2832 * v); };
  const ICON_TILT = 0.49, ICON_A = 2.2, ICON_K = 0.46;
  for (let i = 0; i < N; i++) {
    const arm = i % 3, t = Math.pow(Math.random(), 0.75), r = 3.4 + t * 19;
    const a0 = arm * 2.0944 + Math.log(r) * 1.95 + gauss() * 0.32 * (1.15 - t * 0.6);
    orb[i * 4] = r; orb[i * 4 + 1] = a0; orb[i * 4 + 2] = gauss() * (0.25 + 0.55 * (1 - t)); orb[i * 4 + 3] = 0.07 / Math.sqrt(r) * (0.75 + Math.random() * 0.5);
    // B: eleven clusters on a ring (the eleven layers)
    const k = i % 11, ka = k / 11 * 6.2832 - 1.5708, cr = 1.15 * Math.cbrt(Math.random());
    const ct = Math.random() * 6.2832, cp = Math.acos(2 * Math.random() - 1);
    posB.set([Math.cos(ka) * 8.6 + cr * Math.sin(cp) * Math.cos(ct), cr * Math.cos(cp) * 0.8, Math.sin(ka) * 8.6 + cr * Math.sin(cp) * Math.sin(ct)], i * 3);
    // C: the icon's two orbits, at the orrery's final scale
    const side = i % 2 ? 1 : -1, th = Math.random() * 6.2832, band = ICON_A * 2.8 * (0.9 + Math.random() * 0.24);
    const ex = Math.cos(th) * band, ey = Math.sin(th) * band * ICON_K, ca = Math.cos(side * ICON_TILT), sa = Math.sin(side * ICON_TILT);
    posC.set([ex * ca - ey * sa, ex * sa + ey * ca, gauss() * 0.35 - 0.6], i * 3);
    info[i * 2] = Math.floor(Math.random() * GRID * GRID); info[i * 2 + 1] = (0.26 + Math.random() * 0.42) * (r < 6 ? 0.85 : 1);
  }
  const base = new THREE.PlaneGeometry(1.5, 1);
  const wgeo = new THREE.InstancedBufferGeometry();
  wgeo.index = base.index; wgeo.setAttribute("position", base.getAttribute("position")); wgeo.setAttribute("uv", base.getAttribute("uv"));
  wgeo.instanceCount = N;
  wgeo.setAttribute("aOrb", new THREE.InstancedBufferAttribute(orb, 4));
  wgeo.setAttribute("aPosB", new THREE.InstancedBufferAttribute(posB, 3));
  wgeo.setAttribute("aPosC", new THREE.InstancedBufferAttribute(posC, 3));
  wgeo.setAttribute("aInfo", new THREE.InstancedBufferAttribute(info, 2));
  const hiAttr = new THREE.InstancedBufferAttribute(hi, 1); hiAttr.setUsage(THREE.DynamicDrawUsage); wgeo.setAttribute("aHi", hiAttr);
  const winU = {
    uTime: { value: 0 }, uB: { value: 0 }, uC: { value: 0 }, uTilt: { value: 0.42 }, uAtlas: { value: atlas }, uGrid: { value: GRID },
    uBright: { value: 1 }, uRim: { value: C.peri.clone() }, uHiCol: { value: C.ion.clone() }, uScale: { value: 1 }
  };
  const windows = new THREE.Mesh(wgeo, new THREE.ShaderMaterial({
    uniforms: winU, transparent: false, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute vec4 aOrb; attribute vec3 aPosB; attribute vec3 aPosC; attribute vec2 aInfo; attribute float aHi;
      uniform float uTime, uB, uC, uTilt, uScale;
      varying vec2 vUv; varying float vIdx; varying float vHi; varying float vFade;
      void main(){
        float ang = aOrb.y + uTime * aOrb.w;
        vec3 g = vec3(cos(ang) * aOrb.x, aOrb.z, sin(ang) * aOrb.x);
        float c = cos(uTilt), s = sin(uTilt);
        g = vec3(g.x, c * g.y + s * g.z, -s * g.y + c * g.z);
        vec3 p = mix(mix(g, aPosB, uB), aPosC, uC);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        float sz = aInfo.y * uScale * (1.0 + aHi * 0.6);
        mv.xy += position.xy * sz;
        gl_Position = projectionMatrix * mv;
        vUv = uv; vIdx = aInfo.x; vHi = aHi;
        vFade = smoothstep(70.0, 8.0, -mv.z) * smoothstep(0.4, 2.2, -mv.z);
      }`,
    fragmentShader: `
      uniform sampler2D uAtlas; uniform float uGrid, uBright; uniform vec3 uRim, uHiCol;
      varying vec2 vUv; varying float vIdx; varying float vHi; varying float vFade;
      float rbox(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
      void main(){
        vec2 q = (vUv - 0.5) * vec2(1.5, 1.0);
        float d = rbox(q, vec2(0.75, 0.5), 0.07);
        float aa = fwidth(d) * 1.2;
        float mask = 1.0 - smoothstep(-aa, aa, d);
        if (mask < 0.01) discard;
        float cell = floor(vIdx + 0.5);
        vec2 cuv = (vec2(mod(cell, uGrid), uGrid - 1.0 - floor(cell / uGrid)) + vUv) / uGrid;
        vec3 tex = texture2D(uAtlas, cuv).rgb;
        float rim = 1.0 - smoothstep(0.0, aa * 2.5 + 0.012, abs(d + 0.012));
        vec3 col = tex * (0.62 + vHi * 1.1) + mix(uRim * 0.35, uHiCol * 2.6, vHi) * rim;
        col += uHiCol * vHi * 0.12;
        gl_FragColor = vec4(col * mask * uBright * vFade, 1.0);
      }`
  }));
  windows.frustumCulled = false;
  scene.add(windows);
  function winPos(i, out) {
    const r = orb[i * 4], a = orb[i * 4 + 1] + winU.uTime.value * orb[i * 4 + 3];
    let x = Math.cos(a) * r, y = orb[i * 4 + 2], z = Math.sin(a) * r;
    const c = Math.cos(winU.uTilt.value), s = Math.sin(winU.uTilt.value), y2 = c * y + s * z, z2 = -s * y + c * z;
    const b = winU.uB.value, cc = winU.uC.value;
    x = x + (posB[i * 3] - x) * b; let yy = y2 + (posB[i * 3 + 1] - y2) * b; let zz = z2 + (posB[i * 3 + 2] - z2) * b;
    x = x + (posC[i * 3] - x) * cc; yy = yy + (posC[i * 3 + 1] - yy) * cc; zz = zz + (posC[i * 3 + 2] - zz) * cc;
    return out.set(x, yy, zz);
  }

  // ── dust in the galaxy plane ──
  {
    const M = SMALL ? 1500 : 3200, p = new Float32Array(M * 3);
    for (let i = 0; i < M; i++) { const r = 2 + Math.pow(Math.random(), 0.6) * 24, a = Math.random() * 6.2832; p.set([Math.cos(a) * r, gauss() * 0.5, Math.sin(a) * r], i * 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(p, 3));
    const dust = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.045, color: C.lilac.clone().multiplyScalar(0.55), blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true }));
    dust.rotation.x = 0.42; dust.renderOrder = -5; scene.add(dust);
    AB._dust = dust;
  }

  // ── the orrery ──
  const orrery = new THREE.Group(); scene.add(orrery);
  const glass = (att) => new THREE.MeshPhysicalMaterial({
    color: 0xffffff, metalness: 0, roughness: 0.04, transmission: 1, thickness: 0.55, ior: 1.62, dispersion: 6,
    iridescence: 0.7, iridescenceIOR: 1.35, iridescenceThicknessRange: [180, 620], clearcoat: 1, clearcoatRoughness: 0.03,
    attenuationColor: att, attenuationDistance: 1.6, specularIntensity: 1, envMapIntensity: 1.5
  });
  const filU = [];
  function makeRing(sign, att) {
    const holder = new THREE.Group(); holder.rotation.z = sign * ICON_TILT; holder.scale.set(1, ICON_K, 1);
    const tube = new THREE.Mesh(new THREE.TorusGeometry(ICON_A, 0.11, 48, 320), glass(att));
    const u = { uTime: { value: 0 }, uA: { value: C.peri.clone() }, uB: { value: C.ion.clone() }, uPulse: { value: 0 }, uFlash: { value: new THREE.Color(0, 0, 0) }, uSign: { value: sign } };
    filU.push(u);
    const fil = new THREE.Mesh(new THREE.TorusGeometry(ICON_A, 0.026, 12, 320), new THREE.ShaderMaterial({
      uniforms: u,
      vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: `uniform float uTime, uPulse, uSign; uniform vec3 uA, uB, uFlash; varying vec2 vUv;
        void main(){
          float a = vUv.x;
          vec3 col = mix(uA, uB, 0.5 + 0.5 * sin(a * 6.2832 + uSign));
          float pk = fract(a * uSign - uTime * 0.11); float packet = pow(smoothstep(0.92, 1.0, pk), 3.0) + pow(smoothstep(0.97, 1.0, fract(a * uSign - uTime * 0.11 + 0.5)), 3.0);
          col = col * 2.1 + vec3(2.4, 2.6, 3.0) * packet * 1.6 + uFlash * 3.0 + col * uPulse * 2.0;
          gl_FragColor = vec4(col, 1.0);
        }`
    }));
    holder.add(fil, tube);
    orrery.add(holder);
    return holder;
  }
  const ringA = makeRing(1, new THREE.Color("#b7bcff"));
  const ringB = makeRing(-1, new THREE.Color("#9df0ff"));

  function starShape(R, k) {
    const s = new THREE.Shape();
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 2 + i * Math.PI / 2, b = a + Math.PI / 2;
      const t1 = [Math.cos(a) * R, Math.sin(a) * R], t2 = [Math.cos(b) * R, Math.sin(b) * R];
      if (i === 0) s.moveTo(t1[0], t1[1]);
      s.bezierCurveTo(t1[0] * k, t1[1] * k, t2[0] * k, t2[1] * k, t2[0], t2[1]);
    }
    return s;
  }
  const starGeo = new THREE.ExtrudeGeometry(starShape(1, 0.13), { depth: 0.16, bevelEnabled: true, bevelThickness: 0.09, bevelSize: 0.06, bevelSegments: 8, curveSegments: 28 });
  starGeo.center();
  const crystal = new THREE.Mesh(starGeo, new THREE.MeshPhysicalMaterial({
    color: 0xffffff, roughness: 0.02, transmission: 1, thickness: 0.8, ior: 1.95, dispersion: 9, iridescence: 0.5, iridescenceIOR: 1.4,
    clearcoat: 1, attenuationColor: new THREE.Color("#d8ccff"), attenuationDistance: 2.4, envMapIntensity: 1.8, specularIntensity: 1
  }));
  crystal.scale.setScalar(0.78);
  const coreGeo = new THREE.ExtrudeGeometry(starShape(1, 0.1), { depth: 0.05, bevelEnabled: false, curveSegments: 24 }); coreGeo.center();
  const coreMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 3.3, 3.8) });
  const core = new THREE.Mesh(coreGeo, coreMat); core.scale.setScalar(0.36);
  orrery.add(crystal, core);

  function glowTex(stops) {
    const c = document.createElement("canvas"); c.width = c.height = 128; const g = c.getContext("2d");
    const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); stops.forEach((s) => gr.addColorStop(s[0], s[1]));
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }
  const haloTex = glowTex([[0, "rgba(255,255,255,1)"], [0.25, "rgba(255,255,255,0.35)"], [1, "rgba(255,255,255,0)"]]);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex, color: new THREE.Color("#7a6cff").multiplyScalar(0.55), blending: THREE.AdditiveBlending, depthWrite: false }));
  halo.scale.setScalar(4.2); orrery.add(halo);

  // ── satellites (the agent) with ribbon trails ──
  const TRAIL = 70;
  class Sat {
    constructor(color, size) {
      this.color = new THREE.Color(color);
      this.group = new THREE.Group(); scene.add(this.group);
      this.core = new THREE.Mesh(new THREE.SphereGeometry(0.075 * size, 20, 14), new THREE.MeshBasicMaterial({ color: this.color.clone().multiplyScalar(5) }));
      this.halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex, color: this.color.clone().multiplyScalar(0.9), blending: THREE.AdditiveBlending, depthWrite: false }));
      this.halo.scale.setScalar(0.9 * size);
      this.group.add(this.core, this.halo);
      this.hist = Array.from({ length: TRAIL }, () => new THREE.Vector3());
      const g = new THREE.BufferGeometry(), pos = new Float32Array(TRAIL * 2 * 3), t = new Float32Array(TRAIL * 2), idx = [];
      for (let i = 0; i < TRAIL; i++) { t[i * 2] = t[i * 2 + 1] = i / (TRAIL - 1); if (i < TRAIL - 1) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
      g.setAttribute("position", new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute("aT", new THREE.BufferAttribute(t, 1)); g.setIndex(idx);
      this.trailU = { uA: { value: this.color.clone() }, uB: { value: C.peri.clone() }, uO: { value: 1 } };
      this.trail = new THREE.Mesh(g, new THREE.ShaderMaterial({
        uniforms: this.trailU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
        vertexShader: "attribute float aT; varying float vT; void main(){ vT = aT; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
        fragmentShader: "uniform vec3 uA, uB; uniform float uO; varying float vT; void main(){ float a = pow(1.0 - vT, 2.2); gl_FragColor = vec4(mix(uA, uB, vT) * 2.2 * a * uO, a * uO); }"
      }));
      this.trail.frustumCulled = false; scene.add(this.trail);
      this.size = size; this.from = new THREE.Vector3(); this.to = new THREE.Vector3(); this.leg = 1; this.legDur = 1.6; this.idx = -1;
      this.pos = new THREE.Vector3(); this.wpos = new THREE.Vector3(); this.phase = Math.random() * 6.28; this.flash = 0; this.inited = false;
    }
    pickNext() {
      this.from.copy(this.wpos);
      let best = -1, tries = 0; const tmp = new THREE.Vector3();
      while (tries++ < 12) { const i = Math.floor(Math.random() * N); winPos(i, tmp); if (tmp.distanceTo(camera.position) < 26 && tmp.distanceTo(this.from) > 1.5) { best = i; break; } best = i; }
      this.idx = best; this.leg = 0; this.legDur = 1.1 + Math.random() * 0.9;
    }
    update(dt, orbitPos, w, opacity) {
      if (this.leg >= 1 || this.idx < 0) { if (this.idx >= 0) { hi[this.idx] = 1; hiAttr.needsUpdate = true; lit.add(this.idx); this.flash = 1; } this.pickNext(); }
      this.leg = Math.min(1, this.leg + dt / this.legDur);
      winPos(this.idx, this.to);
      const k = this.leg < 0.5 ? 4 * this.leg ** 3 : 1 - Math.pow(-2 * this.leg + 2, 3) / 2;
      this.wpos.lerpVectors(this.from, this.to, k); this.wpos.y += Math.sin(Math.PI * k) * 0.7;
      this.pos.lerpVectors(orbitPos, this.wpos, w);
      if (!this.inited) { this.hist.forEach((h) => h.copy(this.pos)); this.inited = true; }
      this.group.position.copy(this.pos);
      this.flash = Math.max(0, this.flash - dt * 2.5);
      this.halo.scale.setScalar((0.9 + this.flash * 1.6) * this.size * (0.3 + 0.7 * opacity));
      this.core.visible = this.halo.visible = this.trail.visible = opacity > 0.02;
      this.core.scale.setScalar(Math.max(0.001, opacity));
      this.trailU.uO.value = opacity;
      // trail
      for (let i = TRAIL - 1; i > 0; i--) this.hist[i].copy(this.hist[i - 1]);
      this.hist[0].copy(this.pos);
      const arr = this.trail.geometry.attributes.position.array, view = new THREE.Vector3(), tan = new THREE.Vector3(), side = new THREE.Vector3();
      for (let i = 0; i < TRAIL; i++) {
        const a = this.hist[Math.max(0, i - 1)], b = this.hist[Math.min(TRAIL - 1, i + 1)];
        tan.subVectors(a, b); if (tan.lengthSq() < 1e-8) tan.set(1, 0, 0);
        view.subVectors(camera.position, this.hist[i]);
        side.crossVectors(tan, view).normalize().multiplyScalar(0.05 * this.size * (1 - i / TRAIL));
        arr[i * 6] = this.hist[i].x + side.x; arr[i * 6 + 1] = this.hist[i].y + side.y; arr[i * 6 + 2] = this.hist[i].z + side.z;
        arr[i * 6 + 3] = this.hist[i].x - side.x; arr[i * 6 + 4] = this.hist[i].y - side.y; arr[i * 6 + 5] = this.hist[i].z - side.z;
      }
      this.trail.geometry.attributes.position.needsUpdate = true;
    }
  }
  const lit = new Set();
  const sats = [new Sat("#3FD8F6", 1.0), new Sat("#C9B8FF", 0.8), new Sat("#5BE3B0", 0.8)];

  // shockwaves (verified / gap / done)
  const waves = [];
  for (let i = 0; i < 3; i++) {
    const m = new THREE.Mesh(new THREE.RingGeometry(0.96, 1, 160), new THREE.ShaderMaterial({
      uniforms: { uC: { value: new THREE.Color() }, uO: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: "uniform vec3 uC; uniform float uO; void main(){ gl_FragColor = vec4(uC * 2.5 * uO, uO); }"
    }));
    m.visible = false; scene.add(m); waves.push({ m, t: 1 });
  }
  function wave(color) {
    const w = waves.find((x) => x.t >= 1) || waves[0];
    w.t = 0; w.m.material.uniforms.uC.value.copy(color); w.m.visible = true;
  }

  // ── post: bloom + lens (chromatic fringe, vignette, grain) ──
  const rt = new THREE.WebGLRenderTarget(innerWidth, innerHeight, { type: THREE.HalfFloatType, samples: SMALL ? 0 : 4 });
  const composer = new EffectComposer(renderer, rt);
  composer.setPixelRatio(DPR); composer.setSize(innerWidth, innerHeight);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.95, 0.65, 0.6);
  composer.addPass(bloom);
  const lens = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uCA: { value: 0.0045 }, uGrain: { value: 0.022 }, uVig: { value: 0.55 }, uRes: { value: new THREE.Vector2(innerWidth, innerHeight) } },
    vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime, uCA, uGrain, uVig; uniform vec2 uRes; varying vec2 vUv;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void main(){
        vec2 c = vUv - 0.5; float r2 = dot(c, c); vec2 off = c * r2 * uCA * 2.6;
        vec3 col = vec3(texture2D(tDiffuse, vUv + off).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - off).b);
        col *= 1.0 - uVig * smoothstep(0.12, 0.75, r2 * 1.5);
        col += (hash(vUv * uRes + fract(uTime) * 91.7) - 0.5) * uGrain;
        gl_FragColor = vec4(max(col, 0.0), 1.0);
      }`
  });
  composer.addPass(lens);
  composer.addPass(new OutputPass());

  // ── chapters: one keyframe per [data-scene] section ──
  // cam, look, orb (orrery position), orbS (scale), orbR (rotation), form [B, C], wander (agent leaves orbit), bright, bloom, sats (parallel agents), tilt
  const K = [
    { cam: [0, 0.6, 9.5], look: [0, 0, 0], orb: [2.5, 0.15, 0], orbS: 1, orbR: [0.12, -0.35, 0], form: [0, 0], wander: 0, bright: 0.95, bloom: 1.0, sats: 0, tilt: 0.42 },
    { cam: [5.4, 2.4, 9.6], look: [1.6, 0, 0], orb: [2.6, 0, 0], orbS: 1.05, orbR: [0.55, 0.65, 0.2], form: [0, 0], wander: 0.15, bright: 0.85, bloom: 1.0, sats: 0, tilt: 0.42 },
    { cam: [0, 7.5, 15.5], look: [0, -1.2, 0], orb: [0, 0.4, -3], orbS: 0.85, orbR: [1.2, 0, 0], form: [0, 0], wander: 0.7, bright: 0.6, bloom: 0.75, sats: 0, tilt: 0.5 },
    { cam: [-6.6, 1.1, 6.4], look: [-2.2, 0, 0], orb: [-2.6, 0.3, -0.5], orbS: 0.9, orbR: [0.3, 1.2, 0], form: [0, 0], wander: 1, bright: 1.05, bloom: 1.1, sats: 0, tilt: 0.22 },
    { cam: [-2.5, 3.3, 9.2], look: [0.6, 0, 0], orb: [2.6, 0, 0], orbS: 0.95, orbR: [0.6, 2.0, 0.3], form: [0, 0], wander: 1, bright: 1.05, bloom: 1.1, sats: 1, tilt: 0.3 },
    { cam: [0, 10.8, 11.8], look: [0, -0.6, 0], orb: [0, 0, 0], orbS: 1.25, orbR: [1.57, 0, 0], form: [1, 0], wander: 0, bright: 1.0, bloom: 1.0, sats: 0, tilt: 0.3 },
    { cam: [1.1, 0.45, 4.7], look: [2.4, 0, 0], orb: [2.65, 0, 0], orbS: 1.0, orbR: [0.25, -0.9, 0.1], form: [0, 0], wander: 0, bright: 0.85, bloom: 1.15, sats: 0, tilt: 0.42 },
    { cam: [-4.8, -1.0, 7.2], look: [-1.8, 0, 0], orb: [-2.3, 0, 0], orbS: 1.1, orbR: [-0.3, 0.8, -0.4], form: [0, 0], wander: 0.35, bright: 0.75, bloom: 1.0, sats: 0, tilt: 0.6 },
    { cam: [6.0, 1.6, 6.2], look: [1.6, 0, 0], orb: [2.3, 0, 0], orbS: 1.0, orbR: [0.9, -0.4, 0.6], form: [0, 0], wander: 0.55, bright: 0.9, bloom: 1.0, sats: 0, tilt: 0.42 },
    { cam: [0, 21, 17], look: [0, 0, 0], orb: [0, 0, 0], orbS: 1.0, orbR: [1.57, 0, 0], form: [0, 0], wander: 0.9, bright: 1.1, bloom: 0.95, sats: 1, tilt: 0.0 },
    { cam: [3.4, 0.6, 6.9], look: [2.0, 0, 0], orb: [2.5, 0, 0], orbS: 1.05, orbR: [0.2, 0.3, 0], form: [0, 0], wander: 0, bright: 0.7, bloom: 1.1, sats: 0, tilt: 0.42 },
    { cam: [0, 0, 16], look: [0, 0, 0], orb: [0, 0, 0], orbS: 2.8, orbR: [0, 0, 0], form: [0, 1], wander: 0, bright: 1.0, bloom: 1.0, sats: 0, tilt: 0 }
  ];
  const THEMES_IDX = 10;
  const ease = (x) => x * x * x * (x * (x * 6 - 15) + 10);
  const L = (a, b, t) => a + (b - a) * t;
  const LA = (a, b, t) => a.map((v, i) => L(v, b[i], t));
  function frame(p) {
    const n = K.length, i = Math.max(0, Math.min(n - 1, Math.floor(p))), j = Math.min(n - 1, i + 1), t = ease(Math.max(0, Math.min(1, p - i)));
    const a = K[i], b = K[j], f = {};
    for (const key in a) f[key] = Array.isArray(a[key]) ? LA(a[key], b[key], t) : L(a[key], b[key], t);
    if (narrow()) { // keep the orrery centred and further away on phones
      f.orb[0] *= 0.08; f.look[0] *= 0.1; f.cam = f.cam.map((v) => v * 1.32);
    }
    return f;
  }

  // ── state, events ──
  const cur = { cam: new THREE.Vector3(0, 0.6, 9.5), look: new THREE.Vector3(), init: false };
  let demoRunning = false, themeAccent = null;
  addEventListener("ab:demo", (e) => {
    const k = e.detail.kind;
    if (k === "start" || k === "continue" || k === "resume") demoRunning = true;
    if (k === "stop" || k === "pause" || k === "done") demoRunning = false;
    if (k === "click") { sats[0].flash = 1; if (sats[0].leg > 0.4) sats[0].leg = 1; }
    if (k === "verified") { wave(C.ok); filU.forEach((u) => u.uFlash.value.copy(C.ok).multiplyScalar(0.6)); }
    if (k === "gap") { wave(C.amber); filU.forEach((u) => u.uFlash.value.copy(C.amber).multiplyScalar(0.6)); }
    if (k === "done") wave(C.ion);
    kick();
  });
  addEventListener("ab:theme", (e) => { themeAccent = new THREE.Color(e.detail.accent); kick(); });

  let needs = true;
  function kick() { needs = true; }
  addEventListener("ab:scroll", kick);
  addEventListener("resize", () => {
    camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight, false); composer.setSize(innerWidth, innerHeight);
    lens.uniforms.uRes.value.set(innerWidth, innerHeight); kick();
  });

  // ── loop ──
  const clock = new THREE.Clock();
  let t = 0, gt = 30, frames = 0, slowAcc = 0, tuned = false, hidden = false;
  document.addEventListener("visibilitychange", () => { hidden = document.hidden; if (!hidden) clock.getDelta(); });
  const tmpOrbit = new THREE.Vector3(), orbitLocal = new THREE.Vector3();
  const satW = [0, 0, 0];

  function loop() {
    requestAnimationFrame(loop);
    if (hidden) return;
    let dt = Math.min(clock.getDelta(), 0.05);
    if (REDUCE) { if (!needs) return; dt = 0; }
    needs = false;
    t += dt;
    const vel = Math.min(Math.abs(AB.vel || 0), 60);
    gt += dt * (1 + vel * 0.06);

    const f = frame(AB.p || 0);
    // camera
    const target = new THREE.Vector3(...f.cam), look = new THREE.Vector3(...f.look);
    const px = REDUCE ? 0 : (AB.mx || 0), py = REDUCE ? 0 : (AB.my || 0);
    target.x += px * 0.55; target.y += py * 0.35;
    const damp = REDUCE || !cur.init ? 1 : 1 - Math.exp(-dt * 3.2);
    cur.cam.lerp(target, damp); cur.look.lerp(look, damp); cur.init = true;
    camera.position.copy(cur.cam); camera.lookAt(cur.look);

    // orrery
    orrery.position.set(...f.orb);
    orrery.scale.setScalar(f.orbS);
    orrery.rotation.set(f.orbR[0] + Math.sin(t * 0.21) * 0.06, f.orbR[1] + Math.sin(t * 0.13) * 0.28, f.orbR[2]);
    ringA.rotation.x = Math.sin(t * 0.31) * 0.09; ringB.rotation.y = Math.sin(t * 0.27 + 1) * 0.09;
    crystal.rotation.set(Math.sin(t * 0.4) * 0.25, t * 0.35, 0); core.rotation.copy(crystal.rotation);
    halo.material.opacity = 0.85 + Math.sin(t * 1.3) * 0.15;
    orrery.updateMatrixWorld(true);

    // galaxy
    winU.uTime.value = gt; winU.uB.value = f.form[0]; winU.uC.value = f.form[1]; winU.uTilt.value = f.tilt;
    winU.uBright.value = f.bright; winU.uScale.value = 1 + f.form[1] * 0.25;
    if (AB._dust) { AB._dust.rotation.y = gt * 0.01; AB._dust.rotation.x = f.tilt; AB._dust.material.opacity = 1 - f.form[1]; }
    nebulaU.uTime.value = t;
    for (const u of filU) {
      u.uTime.value = t; u.uFlash.value.multiplyScalar(REDUCE ? 0 : Math.exp(-dt * 1.8));
      const tA = AB.active === THEMES_IDX && themeAccent ? themeAccent : C.peri, tB = AB.active === THEMES_IDX && themeAccent ? themeAccent : C.ion;
      u.uA.value.lerp(tA, REDUCE ? 1 : 1 - Math.exp(-dt * 3)); u.uB.value.lerp(tB, REDUCE ? 1 : 1 - Math.exp(-dt * 3));
    }
    // decay highlights
    if (lit.size) {
      for (const i of lit) { hi[i] *= Math.exp(-dt * 0.9); if (hi[i] < 0.01) { hi[i] = 0; lit.delete(i); } }
      hiAttr.needsUpdate = true;
    }

    // satellites: orbit on ring B, or out among the pages
    const wanderMain = Math.max(f.wander, demoRunning && AB.active === 2 ? 1 : 0);
    satW[0] += ((REDUCE ? 1 : 0) * 0 + wanderMain - satW[0]) * (REDUCE ? 1 : 1 - Math.exp(-dt * 1.5));
    sats.forEach((s, i) => {
      const ph = t * (0.55 + i * 0.13) + i * 2.1;
      orbitLocal.set(Math.cos(ph) * ICON_A, Math.sin(ph) * ICON_A * ICON_K, 0).applyAxisAngle(new THREE.Vector3(0, 0, 1), (i % 2 ? 1 : -1) * ICON_TILT);
      tmpOrbit.copy(orbitLocal).applyMatrix4(orrery.matrixWorld);
      const w = i === 0 ? satW[0] : 1;
      const op = i === 0 ? 1 : f.sats;
      s.update(dt || 0.016, tmpOrbit, w, op);
    });

    // waves
    for (const w of waves) {
      if (w.t >= 1) { w.m.visible = false; continue; }
      w.t = Math.min(1, w.t + (dt || 0.02) / 1.4);
      w.m.position.copy(orrery.position); w.m.lookAt(camera.position);
      w.m.scale.setScalar(0.5 + w.t * 7 * f.orbS); w.m.material.uniforms.uO.value = (1 - w.t) * (1 - w.t);
    }

    bloom.strength = 0.95 * f.bloom; lens.uniforms.uTime.value = t;
    composer.render();

    // adaptive resolution after the first couple of seconds
    if (!tuned && !REDUCE) {
      frames++; slowAcc += dt;
      if (frames === 90) {
        tuned = true;
        if (slowAcc / frames > 0.034 && DPR > 1) { DPR = Math.max(1, DPR * 0.7); renderer.setPixelRatio(DPR); composer.setPixelRatio(DPR); composer.setSize(innerWidth, innerHeight); }
      }
    }
  }
  loop();
  document.documentElement.classList.add("gl-ready");
}
