// Agentic Browser — "Prism" 3D world.
// A bright optical studio. Your sentence is a frosted card that sends out seven coloured rays; they pass
// through eleven printed glass plates (the eleven accuracy layers), bend at each one, spiral together and
// leave as a single ultramarine beam that lights the answer card from behind.
// Three passes: (1) the room — sky, floor with glass shadows and rainbow caustics, cards, rays, motes —
// into a multisampled target; (2) that target to the screen, then the glass plates, back to front, each
// refracting the room with per-channel dispersion, reflecting a procedural softbox, printed by canvas,
// marking the stencil; (3) whatever stands in front of a plate (rays, cards) drawn again, stencil-tested,
// so glass never wrongly covers it. Scroll (window.AB.p) moves the camera; the demo's events light plates.
import * as THREE from "three";

const AB = window.AB || (window.AB = { p: 0, vel: 0, mx: 0, my: 0 });
const REDUCE = !!window.AB_REDUCE;
const canvas = document.getElementById("gl");

let renderer = null;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, stencil: true, alpha: false, powerPreference: "high-performance" });
} catch (e) {
  console.warn("3D studio unavailable:", e && e.message);
  document.documentElement.classList.add("no-gl");
}
if (renderer) init();

function init() {
  const narrow = () => innerWidth < 820;
  let DPR = Math.min(window.devicePixelRatio || 1, 1.75);
  renderer.setPixelRatio(DPR);
  renderer.setSize(innerWidth, innerHeight, false);
  renderer.autoClear = false;
  renderer.setClearColor(0xeef1f6, 1);

  let needs = true;
  const kick = () => { needs = true; };

  // sRGB hex -> vec3 as-is: every shader here writes display colours directly, with no colour management
  const hex = (h) => { const n = parseInt(h.slice(1), 16); return new THREE.Vector3((n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255); };
  const SPEC = ["#FF4D5E", "#FF8A3D", "#FFB020", "#22C17D", "#1FB5E6", "#3D6BFF", "#8A5CFF"].map(hex);
  const ULTRA = hex("#2B3BFF"), OK = hex("#12A36D"), AMBER = hex("#E39A00");
  const acc = ULTRA.clone();                       // the exit beam's colour (themes can tint it)

  // ── layout ──
  const N = 11, Y0 = 2.05, GAP = 1.8, XC = -16.5, XA = 16.2;
  const PLW = 5.2, PLH = 3.4, SIZE = new THREE.Vector2(PLW + 0.07, PLH + 0.07);
  const plateX = (k, spread) => (k - 5) * GAP * spread;

  const camera = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 0.5, 500);
  const scene = new THREE.Scene();
  const L_ROOM = 1, L_GLASS = 2, L_FRONT = 3;

  const size = new THREE.Vector2();
  renderer.getDrawingBufferSize(size);
  const isGL2 = renderer.capabilities.isWebGL2;
  const roomRT = new THREE.WebGLRenderTarget(size.x, size.y, { samples: isGL2 ? 4 : 0, depthBuffer: true });

  // ── shared GLSL ──
  const HUE = /* glsl */`
    vec3 hue(float h) { return clamp(abs(mod(h * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0); }
    float hash(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }`;
  const ENV = /* glsl */`
    // a studio for the glass to reflect: grey floor, bright ceiling, two long softboxes and one black flag
    vec3 env(vec3 r) {
      vec3 c = mix(vec3(0.74, 0.77, 0.82), vec3(0.985, 0.99, 1.0), smoothstep(-0.25, 0.45, r.y));
      float sb = smoothstep(0.42, 0.5, r.y) * ((1.0 - smoothstep(0.14, 0.2, abs(r.z - 0.3))) + (1.0 - smoothstep(0.06, 0.1, abs(r.z + 0.45))));
      c = mix(c, vec3(1.0), clamp(sb, 0.0, 1.0));
      float flag = (1.0 - smoothstep(0.08, 0.2, abs(r.x + 0.55))) * (1.0 - smoothstep(0.28, 0.5, abs(r.y - 0.12)));
      return mix(c, vec3(0.14, 0.16, 0.2), flag * 0.85);
    }`;
  const SOLID_VERT = /* glsl */`
    varying vec3 vW, vNw, vNo, vPo, vNv;
    void main() {
      vPo = position; vNo = normal;
      vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz;
      vNw = normalize(mat3(modelMatrix) * normal);
      vNv = normalize(normalMatrix * normal);
      gl_Position = projectionMatrix * viewMatrix * w;
    }`;
  const HITS = 21;
  const HIT_LOOP = /* glsl */`
    for (int i = 0; i < ${HITS}; i++) {
      vec3 h = uHit[i]; if (h.z < 0.01) continue;
      vec2 dd = vPo.xy - h.xy; float d2 = dot(dd, dd);
      float s = (exp(-d2 / 0.005) + 0.4 * exp(-d2 / 0.07)) * h.z * face;
      C = mix(C, uHitC[i], clamp(s, 0.0, 1.0)); A = max(A, clamp(s * 0.9, 0.0, 1.0));
    }`;
  const hitUniforms = () => ({ uHit: { value: Array.from({ length: HITS }, () => new THREE.Vector3()) }, uHitC: { value: Array.from({ length: HITS }, () => new THREE.Vector3(1, 1, 1)) } });

  // ── glass plates ──
  const GLASS_FRAG = /* glsl */`
    uniform sampler2D tRoom, tPrint;
    uniform vec2 uRes, uSize;
    uniform float uHi, uGlow, uFade;
    uniform vec3 uAcc, uGlowCol;
    uniform vec3 uHit[${HITS}]; uniform vec3 uHitC[${HITS}];
    varying vec3 vW, vNw, vNo, vPo, vNv;
    ${ENV}
    void main() {
      vec3 N = normalize(vNw);
      vec3 V = normalize(cameraPosition - vW);
      float ndv = clamp(dot(N, V), 0.0, 1.0);
      float fr = 0.04 + 0.96 * pow(1.0 - ndv, 5.0);
      float face = smoothstep(0.96, 0.995, abs(vNo.z));
      float edge = 1.0 - face;
      vec2 suv = gl_FragCoord.xy / uRes;
      vec2 off = normalize(vNv).xy * mix(0.005, 0.042, edge);
      vec3 refr = vec3(texture2D(tRoom, suv - off).r, texture2D(tRoom, suv - off * 1.16).g, texture2D(tRoom, suv - off * 1.34).b);
      vec3 E = env(reflect(-V, N));
      vec2 uv = vPo.xy / uSize + 0.5;
      // the face: almost clear, a little frost when the layer is singled out, reflections at grazing angles
      vec3 C = mix(mix(vec3(0.95, 0.985, 0.98), refr, 0.5), E, 0.55);
      float A = clamp(0.05 + fr * 0.85, 0.0, 1.0);
      // singled out: the plate frosts over, hiding the stack behind it
      C = mix(C, vec3(0.975, 0.98, 1.0), uHi * 0.75); A = max(A, uHi * 0.66);
      // the edges: looking down the length of the glass — green, darker, bending the room behind
      vec3 eC = mix(refr * vec3(0.5, 0.65, 0.63), E, 0.28);
      C = mix(C, eC, edge); A = mix(A, 0.96, edge);
      // a highlighted plate gets a coloured rim
      vec2 ed = min(uv, 1.0 - uv) * uSize;
      float rim = (1.0 - smoothstep(0.045, 0.1, min(ed.x, ed.y))) * face;
      float inner = (1.0 - smoothstep(0.0, 0.5, min(ed.x, ed.y))) * face;
      float hiA = max(uHi, uGlow);
      vec3 hl = mix(uAcc, uGlowCol, uGlow > uHi ? 1.0 : 0.0);
      C = mix(C, hl, inner * hiA * 0.2); A = max(A, inner * hiA * 0.3);
      C = mix(C, hl, rim * hiA * 0.95); A = max(A, rim * hiA * 0.95);
      // each ray marks the plate where it crosses
      ${HIT_LOOP}
      // the print: crisp on the front, faint and mirrored from behind
      vec4 pr = texture2D(tPrint, uv);
      float pa = pr.a * face * (vNo.z > 0.0 ? 1.0 : 0.3);
      C = mix(C, pr.rgb, pa); A = max(A, pa);
      // a working layer glows
      C = mix(C, uGlowCol, uGlow * 0.16 * face); A = max(A, uGlow * 0.22 * face);
      float k = 1.0 - uFade * 0.85;
      gl_FragColor = vec4(C * A * k, A * k);
    }`;

  function rrectShape(w, h, r) {
    const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
    s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
    s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
    s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
    return s;
  }
  function slab(depth) {
    const g = new THREE.ExtrudeGeometry(rrectShape(PLW, PLH, 0.22), { depth, bevelEnabled: true, bevelThickness: 0.035, bevelSize: 0.035, bevelSegments: 3, curveSegments: 8 });
    g.translate(0, 0, -depth / 2);
    return g;
  }
  const plateGeo = slab(0.05), cardGeo = slab(0.14);

  // ── canvas prints ──
  const PW = 1024, PH = 670;
  const FA = '"Archivo", system-ui, sans-serif', FM = '"Red Hat Mono", ui-monospace, monospace';
  const prints = [];
  function makePrint(draw) {
    const c = document.createElement("canvas"); c.width = PW; c.height = PH;
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.NoColorSpace; tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    const o = { c, ctx: c.getContext("2d"), tex, draw };
    o.redraw = () => { o.ctx.setTransform(1, 0, 0, 1, 0, 0); o.ctx.clearRect(0, 0, PW, PH); o.draw(o.ctx); tex.needsUpdate = true; kick(); };
    o.redraw(); prints.push(o); return o;
  }
  function setFont(ctx, w, px, fam, stretch, ls) {
    ctx.font = `${w} ${px}px ${fam}`;
    if ("fontStretch" in ctx) ctx.fontStretch = stretch || "normal";
    if ("letterSpacing" in ctx) ctx.letterSpacing = ls || "0px";
  }
  function rr(ctx, x, y, w, h, r) { ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h); }
  function wrap(ctx, text, maxW) {
    const out = []; let line = "";
    for (const w of String(text).split(/\s+/)) { const t = line ? line + " " + w : w; if (line && ctx.measureText(t).width > maxW) { out.push(line); line = w; } else line = t; }
    if (line) out.push(line); return out;
  }
  function ticks(ctx, col) {
    ctx.strokeStyle = col || "rgba(21,24,30,.5)"; ctx.lineWidth = 2.5;
    const m = 22, l = 26;
    [[m, m, 1, 1], [PW - m, m, -1, 1], [m, PH - m, 1, -1], [PW - m, PH - m, -1, -1]].forEach(([x, y, sx, sy]) => {
      ctx.beginPath(); ctx.moveTo(x + sx * l, y); ctx.lineTo(x, y); ctx.lineTo(x, y + sy * l); ctx.stroke();
    });
  }
  function specLine(ctx, x, y, w, h) {
    const g = ctx.createLinearGradient(x, 0, x + w, 0);
    ["#FF5A5A", "#FFB020", "#26C281", "#20B7E8", "#7A5CFF"].forEach((c, i) => g.addColorStop(i / 4, c));
    ctx.fillStyle = g; rr(ctx, x, y, w, h, h / 2); ctx.fill();
  }
  function fitFont(ctx, text, maxW, hi, lo, w, fam, stretch) {
    let px = hi; setFont(ctx, w, px, fam, stretch);
    while (px > lo && ctx.measureText(text).width > maxW) { px -= 2; setFont(ctx, w, px, fam, stretch); }
    return px;
  }
  function check(ctx, x, y, r, col) {
    ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#fff"; ctx.lineWidth = r * 0.22; ctx.lineCap = "round"; ctx.lineJoin = "round";
    ctx.beginPath(); ctx.moveTo(x - r * 0.42, y + r * 0.02); ctx.lineTo(x - r * 0.1, y + r * 0.34); ctx.lineTo(x + r * 0.46, y - r * 0.32); ctx.stroke();
  }

  const LAYERS = [
    ["Perception", "Tags every element you could click — shadow DOM, iframes and one screen below the fold."],
    ["Action", "Trusted input that React and Vue fields accept. Never Ctrl+A."],
    ["Slow websites", "37 s → 0.5 s per step on an ad-heavy news site."],
    ["Planning & memory", "A checklist and evidence notes, re-sent with every step."],
    ["Independent verifier", "Each requirement checked against the evidence, item by item."],
    ["Anti-failure", "Notices loops and pages that stop changing, and changes approach."],
    ["Stability", "Tabs can close at any moment; the app stays up."],
    ["Tabs & sessions", "A page opened beside the first keeps its session."],
    ["Speed", "−44% cost per step on a long benchmark task, same score."],
    ["Model reasoning", "Thinks harder only when a page stops responding."],
    ["Model choice", "Auto picks the newest frontier model your key can use."]
  ];
  function drawPlate(k) {
    return (ctx) => {
      const [name, desc] = LAYERS[k], num = String(k + 1).padStart(2, "0");
      ticks(ctx);
      setFont(ctx, 600, 30, FM); ctx.textBaseline = "middle";
      const pw = ctx.measureText(num).width + 40;
      ctx.fillStyle = "#2B3BFF"; rr(ctx, 58, 58, pw, 54, 27); ctx.fill();
      ctx.fillStyle = "#fff"; ctx.fillText(num, 78, 86);
      setFont(ctx, 500, 22, FM, "normal", "3px"); ctx.fillStyle = "rgba(74,82,98,.9)"; ctx.textAlign = "right";
      ctx.fillText("LAYER " + num + " / 11", PW - 62, 86); ctx.textAlign = "left";
      // the name runs up the left edge like a spine, one size on every plate, so the stack reads as a shelf of titles
      ctx.save(); ctx.translate(0, PH - 58); ctx.rotate(-Math.PI / 2);
      ctx.textBaseline = "alphabetic"; ctx.fillStyle = "#15181E";
      setFont(ctx, 800, 58, FA, "semi-expanded", "-1px");
      const span = PH - 216;
      let sl = [name];
      if (ctx.measureText(name).width > span) { const sp = name.split(" "), mid = Math.ceil(sp.length / 2); sl = [sp.slice(0, mid).join(" "), sp.slice(mid).join(" ")]; }
      sl.forEach((l, i) => ctx.fillText(l, 0, 186 - (sl.length - 1 - i) * 64));
      ctx.restore();
      // a quiet right side: the light crosses here; one line of what the layer does sits below it
      ctx.strokeStyle = "rgba(21,24,30,.16)"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(214, 150); ctx.lineTo(214, PH - 58); ctx.stroke();
      setFont(ctx, 400, 29, FA); ctx.fillStyle = "rgba(52,58,72,.92)";
      const lines = wrap(ctx, desc, PW - 312).slice(0, 2);
      lines.forEach((l, i) => ctx.fillText(l, 246, PH - 112 - (lines.length - 1 - i) * 38));
      specLine(ctx, 246, PH - 70, PW - 308, 4);
    };
  }

  let taskText = "Find the price of the blue mug on shop.example and add 2 to the cart.";
  function drawSentence(ctx) {
    ticks(ctx);
    for (let i = 0; i < 7; i++) { ctx.fillStyle = ["#FF4D5E", "#FF8A3D", "#FFB020", "#22C17D", "#1FB5E6", "#3D6BFF", "#8A5CFF"][i]; ctx.beginPath(); ctx.arc(76 + i * 22, 86, 7, 0, Math.PI * 2); ctx.fill(); }
    setFont(ctx, 500, 24, FM, "normal", "3px"); ctx.fillStyle = "rgba(74,82,98,.95)"; ctx.textBaseline = "middle";
    ctx.fillText("YOUR SENTENCE", 250, 88);
    ctx.textAlign = "right"; ctx.fillText("CTRL+K", PW - 64, 88); ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
    let px = 66, lines;
    for (; px >= 38; px -= 2) { setFont(ctx, 700, px, FA, "semi-expanded", "-1px"); lines = wrap(ctx, taskText, PW - 140); if (lines.length * px * 1.14 <= 360) break; }
    ctx.fillStyle = "#15181E";
    lines.slice(0, 6).forEach((l, i) => ctx.fillText(l, 62, 190 + px * 0.8 + i * px * 1.14));
    specLine(ctx, 64, PH - 92, PW - 128, 5);
    setFont(ctx, 500, 21, FM, "normal", "3px"); ctx.fillStyle = "rgba(74,82,98,.85)";
    ctx.fillText("PLAIN WORDS IN · SEVEN RAYS OUT", 64, PH - 50);
  }
  let ans = { ok: true, reqs: ["Find the blue mug price", "Add 2 to the cart"], steps: 11, secs: 24 };
  function drawAnswer(ctx) {
    ticks(ctx);
    const col = ans.ok ? "#12A36D" : "#C77700";
    check(ctx, 92, 88, 28, col);
    setFont(ctx, 600, 26, FM, "normal", "4px"); ctx.fillStyle = col; ctx.textBaseline = "middle";
    ctx.fillText(ans.ok ? "VERIFIED" : "STOPPED · NOT VERIFIED", 136, 89);
    setFont(ctx, 500, 22, FM, "normal", "2px"); ctx.fillStyle = "rgba(74,82,98,.9)"; ctx.textAlign = "right";
    ctx.fillText(ans.steps + " STEPS · " + ans.secs + " S", PW - 64, 89); ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
    const n = ans.reqs.length, head = ans.ok ? n + (n === 1 ? " requirement met" : " requirements met") : "Answer not verified";
    const px = fitFont(ctx, head, PW - 128, 92, 54, 800, FA, "expanded");
    setFont(ctx, 800, px, FA, "expanded", "-2px"); ctx.fillStyle = "#15181E"; ctx.fillText(head, 60, 236);
    setFont(ctx, 400, 34, FA);
    ans.reqs.slice(0, 3).forEach((r, i) => {
      const y = 330 + i * 70;
      check(ctx, 84, y - 11, 17, ans.ok ? "#12A36D" : "#9AA3B2");
      ctx.fillStyle = "rgba(40,45,56,.95)"; ctx.fillText(r, 120, y);
    });
    ctx.fillStyle = "#2B3BFF"; rr(ctx, 64, PH - 92, PW - 128, 5, 2.5); ctx.fill();
    setFont(ctx, 500, 21, FM, "normal", "3px"); ctx.fillStyle = "rgba(74,82,98,.85)";
    ctx.fillText("ONE BEAM IN · ONE CHECKED ANSWER", 64, PH - 50);
  }

  // ── the plates ──
  const plates = [];
  for (let k = 0; k < N; k++) {
    const pr = makePrint(drawPlate(k));
    const m = new THREE.Mesh(plateGeo, new THREE.ShaderMaterial({
      vertexShader: SOLID_VERT, fragmentShader: GLASS_FRAG,
      uniforms: Object.assign({
        tRoom: { value: roomRT.texture }, tPrint: { value: pr.tex }, uRes: { value: size }, uSize: { value: SIZE },
        uHi: { value: 0 }, uGlow: { value: 0 }, uFade: { value: 0 }, uAcc: { value: acc }, uGlowCol: { value: ULTRA.clone() }
      }, hitUniforms()),
      transparent: true, depthWrite: true,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      stencilWrite: true, stencilRef: 1, stencilFunc: THREE.AlwaysStencilFunc, stencilZPass: THREE.ReplaceStencilOp
    }));
    m.layers.set(L_GLASS);
    m.rotation.y = Math.PI / 2;
    m.position.set(plateX(k, 1), Y0, 0);
    m.userData = { k, hi: 0, glow: 0 };
    scene.add(m); plates.push(m);
  }

  // ── the two frosted cards: your sentence, and the answer ──
  const CARD_FRAG = /* glsl */`
    uniform sampler2D tPrint;
    uniform vec2 uSize;
    uniform float uGlow;
    uniform vec3 uGlowCol;
    uniform vec3 uHit[${HITS}]; uniform vec3 uHitC[${HITS}];
    varying vec3 vW, vNw, vNo, vPo, vNv;
    ${ENV}
    void main() {
      vec3 N = normalize(vNw);
      vec3 V = normalize(cameraPosition - vW);
      float ndv = clamp(dot(N, V), 0.0, 1.0);
      float fr = 0.04 + 0.96 * pow(1.0 - ndv, 5.0);
      float face = smoothstep(0.96, 0.995, abs(vNo.z));
      vec2 uv = vPo.xy / uSize + 0.5;
      vec3 C = vec3(0.992, 0.995, 1.0) * (0.95 + 0.05 * smoothstep(-0.3, 1.0, N.y));
      C = mix(C, env(reflect(-V, N)), fr * 0.7);
      C = mix(C, vec3(0.78, 0.86, 0.87) * (0.8 + 0.2 * env(reflect(-V, N))), (1.0 - face) * 0.85);
      // the back of the card is a plain frosted panel; light behind it glows through
      float A = 1.0;
      ${HIT_LOOP}
      vec2 ed = min(uv, 1.0 - uv) * uSize;
      float rim = (1.0 - smoothstep(0.035, 0.08, min(ed.x, ed.y))) * face;
      C = mix(C, uGlowCol, rim * uGlow);
      C = mix(C, uGlowCol, uGlow * 0.06 * face);
      vec4 pr = texture2D(tPrint, uv);
      C = mix(C, pr.rgb, pr.a * face * step(0.0, vNo.z));
      gl_FragColor = vec4(C, 1.0);
    }`;
  function makeCard(drawFn, x) {
    const pr = makePrint(drawFn);
    const m = new THREE.Mesh(cardGeo, new THREE.ShaderMaterial({
      vertexShader: SOLID_VERT, fragmentShader: CARD_FRAG,
      uniforms: Object.assign({ tPrint: { value: pr.tex }, uSize: { value: SIZE }, uGlow: { value: 0 }, uGlowCol: { value: OK.clone() } }, hitUniforms()),
      stencilWrite: false, stencilRef: 1, stencilFunc: THREE.EqualStencilFunc, stencilWriteMask: 0
    }));
    m.layers.set(L_ROOM); m.layers.enable(L_FRONT);
    m.rotation.y = Math.PI / 2; m.position.set(x, Y0, 0);
    m.userData.print = pr;
    scene.add(m); return m;
  }
  const sentence = makeCard(drawSentence, XC);
  const answer = makeCard(drawAnswer, XA);

  // ── floor: pearl studio sweep, faint glass shadows with a rainbow at their far edge, opaque card shadows ──
  const PANELS = N + 2;
  const floorU = {
    uPearl: { value: hex("#EEF1F6") }, uHz: { value: hex("#E2E7EE") }, uAcc: { value: acc },
    uPanX: { value: new Array(PANELS).fill(0) }, uPanO: { value: [...new Array(N).fill(0), 1, 1] }, uPanZ: { value: new Array(PANELS).fill(0) },
    uX0: { value: XC }, uX1: { value: XA }, uXEnd: { value: plateX(N - 1, 1) }, uBeam: { value: 1 }
  };
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), new THREE.ShaderMaterial({
    uniforms: floorU,
    vertexShader: "varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }",
    fragmentShader: /* glsl */`
      uniform vec3 uPearl, uHz, uAcc; uniform float uPanX[${PANELS}], uPanO[${PANELS}], uPanZ[${PANELS}]; uniform float uX0, uX1, uXEnd, uBeam;
      varying vec3 vW;
      ${HUE}
      void main() {
        vec2 p = vW.xz;
        vec3 col = uPearl;
        vec2 q = p * vec2(0.03, 0.085);
        col = mix(col * 0.982, vec3(0.972, 0.978, 0.988), exp(-dot(q, q)));
        for (int i = 0; i < ${PANELS}; i++) {
          // light from above, behind-left: a standing panel at height 0.35..3.75 throws a sheared footprint
          float h = (p.x - uPanX[i]) / 0.35;
          if (h < -3.0 || h > 8.0) continue;
          float hb = clamp(h, 0.0, 3.8);
          float z = p.y - 0.25 * hb - uPanZ[i];
          float d = max((abs(h - 2.05) - 1.72) * 0.35, abs(z) - 2.63);
          float sh = 1.0 - smoothstep(-0.25 - 0.06 * hb, 0.22 + 0.13 * hb, d);
          if (uPanO[i] > 0.5) { col *= 1.0 - 0.12 * sh; }
          else {
            col *= 1.0 - 0.04 * sh;
            vec3 rb = hue(clamp((h - 0.6) / 3.3, 0.0, 1.0) * 0.78);
            col = mix(col, col * (0.72 + 0.42 * rb), 0.3 * sh * smoothstep(1.4, 3.6, h) * (1.0 - smoothstep(3.6, 4.2, h)));
          }
        }
        // light the beam scatters onto the floor below it
        float bz = exp(-p.y * p.y * 0.7);
        float bx = smoothstep(uX0, uX0 + 2.5, p.x) * (1.0 - smoothstep(uX1 - 0.8, uX1, p.x));
        vec3 bc = mix(hue(fract(p.x * 0.045 + 0.6) * 0.8), uAcc, smoothstep(uXEnd - 0.5, uXEnd + 1.5, p.x));
        col = mix(col, col * (0.82 + 0.3 * bc), 0.35 * bz * bx * uBeam);
        float fog = 1.0 - exp(-pow(length(vW - cameraPosition) / 120.0, 2.0));
        col = mix(col, uHz, fog);
        col += (hash(gl_FragCoord.xy) - 0.5) / 255.0;
        gl_FragColor = vec4(col, 1.0);
      }`
  }));
  floor.rotation.x = -Math.PI / 2; floor.layers.set(L_ROOM); scene.add(floor);

  // ── sky (screen quad, ray-direction gradient that meets the floor fog at the horizon) ──
  const quadGeo = new THREE.PlaneGeometry(2, 2);
  const ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const skyU = { uInvProj: { value: new THREE.Matrix4() }, uCamW: { value: new THREE.Matrix4() }, uTop: { value: hex("#FAFBFD") }, uHz: floorU.uHz };
  const skyScene = new THREE.Scene();
  const sky = new THREE.Mesh(quadGeo, new THREE.ShaderMaterial({
    uniforms: skyU, depthTest: false, depthWrite: false,
    vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
    fragmentShader: /* glsl */`
      uniform mat4 uInvProj, uCamW; uniform vec3 uTop, uHz; varying vec2 vUv;
      ${HUE}
      void main() {
        vec4 v = uInvProj * vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
        vec3 d = normalize(mat3(uCamW) * (v.xyz / v.w));
        vec3 c = mix(uHz, uTop, smoothstep(-0.01, 0.42, d.y));
        c += (hash(gl_FragCoord.xy) - 0.5) / 255.0;
        gl_FragColor = vec4(c, 1.0);
      }`
  }));
  sky.frustumCulled = false; skyScene.add(sky);
  const blitScene = new THREE.Scene();
  const blit = new THREE.Mesh(quadGeo, new THREE.ShaderMaterial({
    uniforms: { t: { value: roomRT.texture } }, depthTest: false, depthWrite: false,
    vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
    fragmentShader: "uniform sampler2D t; varying vec2 vUv; void main(){ gl_FragColor = vec4(texture2D(t, vUv).rgb, 1.0); }"
  }));
  blit.frustumCulled = false; blitScene.add(blit);

  // ── rays: camera-facing ribbons with a gaussian core and halo, light flowing along them ──
  const CZ = [0, -1.62, 1.62], R0 = [1.22, 0.6, 0.6];
  const PATHS = [];
  for (let b = 0; b < 3; b++) for (let i = 0; i < 7; i++) PATHS.push({ b, i, n: N + 1, w: 0.15, pts: Array.from({ length: N + 1 }, () => new THREE.Vector3()), cols: Array.from({ length: N + 1 }, () => new THREE.Vector3()) });
  for (let b = 0; b < 3; b++) PATHS.push({ b, i: -1, n: 2, w: 0.36, pts: [new THREE.Vector3(), new THREE.Vector3()], cols: [new THREE.Vector3(), new THREE.Vector3()] });
  let NV = 0; PATHS.forEach((p) => { p.base = NV; NV += p.n * 2; });
  const rg = new THREE.BufferGeometry();
  const A3 = () => new THREE.BufferAttribute(new Float32Array(NV * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const A1 = () => new THREE.BufferAttribute(new Float32Array(NV), 1).setUsage(THREE.DynamicDrawUsage);
  rg.setAttribute("position", A3()); rg.setAttribute("aPrev", A3()); rg.setAttribute("aNext", A3()); rg.setAttribute("aCol", A3());
  rg.setAttribute("aSide", A1()); rg.setAttribute("aU", A1()); rg.setAttribute("aW", A1()); rg.setAttribute("aA", A1());
  const idx = [];
  PATHS.forEach((p) => {
    for (let j = 0; j < p.n; j++) { rg.attributes.aSide.array[p.base + j * 2] = -1; rg.attributes.aSide.array[p.base + j * 2 + 1] = 1; }
    for (let j = 0; j < p.n - 1; j++) { const a = p.base + j * 2; idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
  });
  rg.setIndex(idx);
  const rayU = { uTime: { value: 0 }, uPulse: { value: [-99, -99, -99, -99] }, uFront: { value: 999 }, uDim: { value: 0 } };
  const rays = new THREE.Mesh(rg, new THREE.ShaderMaterial({
    uniforms: rayU, transparent: true, depthWrite: false,
    stencilWrite: false, stencilRef: 1, stencilFunc: THREE.EqualStencilFunc, stencilWriteMask: 0,
    vertexShader: /* glsl */`
      attribute vec3 aPrev, aNext, aCol; attribute float aSide, aU, aW, aA;
      varying float vSide, vU, vA; varying vec3 vCol;
      void main() {
        vec3 T = aNext - aPrev; T = length(T) > 1e-5 ? normalize(T) : vec3(1.0, 0.0, 0.0);
        vec3 S = cross(T, normalize(cameraPosition - position)); S = length(S) > 1e-5 ? normalize(S) : vec3(0.0, 1.0, 0.0);
        vSide = aSide; vU = aU; vA = aA; vCol = aCol;
        gl_Position = projectionMatrix * viewMatrix * vec4(position + S * aSide * aW, 1.0);
      }`,
    fragmentShader: /* glsl */`
      uniform float uTime, uPulse[4], uFront, uDim;
      varying float vSide, vU, vA; varying vec3 vCol;
      void main() {
        float v = vSide;
        float core = exp(-v * v * 36.0), halo = exp(-v * v * 4.5);
        float flow = 0.5 + 0.5 * sin(vU * 2.1 - uTime * 4.6);
        float pl = 0.0;
        for (int i = 0; i < 4; i++) { float d = vU - uPulse[i]; pl += exp(-d * d * 1.2); }
        float a = core * (0.82 + 0.18 * flow) + halo * (0.13 + 0.07 * flow) + pl * (halo * 0.45 + core * 0.3);
        vec3 col = mix(vCol, vec3(1.0), core * (0.22 + 0.4 * min(pl, 1.0)));
        float on = 1.0 - smoothstep(uFront - 2.5, uFront, vU);
        gl_FragColor = vec4(col, clamp(a, 0.0, 1.0) * vA * on * (1.0 - uDim));
      }`
  }));
  rays.frustumCulled = false; rays.layers.set(L_ROOM); rays.layers.enable(L_FRONT); scene.add(rays);

  // ── motes drifting in the light ──
  const MOTES = 300, mg = new THREE.BufferGeometry(), mp = new Float32Array(MOTES * 3), ms = new Float32Array(MOTES);
  for (let i = 0; i < MOTES; i++) {
    const x = XC + 1 + Math.random() * (XA - XC - 2), r = 0.3 + Math.pow(Math.random(), 0.7) * 2.3, a = Math.random() * Math.PI * 2;
    mp[i * 3] = x; mp[i * 3 + 1] = Y0 + Math.sin(a) * r; mp[i * 3 + 2] = Math.cos(a) * r * 1.2; ms[i] = Math.random();
  }
  mg.setAttribute("position", new THREE.BufferAttribute(mp, 3)); mg.setAttribute("aSeed", new THREE.BufferAttribute(ms, 1));
  const moteU = { uTime: { value: 0 }, uPx: { value: DPR }, uAcc: { value: acc }, uXEnd: floorU.uXEnd, uOn: { value: 1 } };
  const motes = new THREE.Points(mg, new THREE.ShaderMaterial({
    uniforms: moteU, transparent: true, depthWrite: false,
    vertexShader: /* glsl */`
      attribute float aSeed; uniform float uTime, uPx, uXEnd; uniform vec3 uAcc;
      varying vec3 vC; varying float vA;
      ${HUE}
      void main() {
        float s = aSeed * 6.2832; vec3 p = position;
        p += vec3(sin(uTime * 0.21 + s * 0.7) * 0.45, sin(uTime * 0.33 + s) * 0.28, cos(uTime * 0.26 + s * 1.3) * 0.3);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = (1.6 + 2.6 * fract(aSeed * 7.13)) * uPx * (22.0 / -mv.z);
        vC = mix(hue(fract(aSeed * 3.7) * 0.8), uAcc, smoothstep(uXEnd, uXEnd + 2.0, p.x));
        vA = 0.25 + 0.75 * pow(0.5 + 0.5 * sin(uTime * 1.6 + s * 3.0), 3.0);
      }`,
    fragmentShader: /* glsl */`
      uniform float uOn; varying vec3 vC; varying float vA;
      void main() { float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(vC, smoothstep(0.5, 0.1, d) * vA * 0.85 * uOn); }`
  }));
  motes.frustumCulled = false; motes.layers.set(L_ROOM); scene.add(motes);

  // ── scenes: one keyframe per [data-scene] section ──
  // focus: point framed · sx/sy: where it sits on screen · dist/az/el: view · spread: plate spacing · fan: deal the plates
  // hi: plate singled out (-1 none) · cyc: the 4-movement cycle · par: parallel tasks · fade: plates recede behind text
  const xk = (k) => plateX(k, 1);
  const K = [
    { focus: [0, 2.0, 0], sx: 8.5, sy: 0.6, dist: 40, az: 72, el: 9, spread: 1, fan: 0, hi: -1, cyc: 0, par: 0, fade: 0, ans: 0, turn: 0 },
    { focus: [0, 2.0, 0], sx: 11, sy: -0.6, dist: 44, az: 62, el: 11, spread: 1, fan: 0, hi: -1, cyc: 1, par: 0, fade: 0, ans: 0, turn: 0 },
    { focus: [0, 2.0, 0], sx: 0, sy: -1.5, dist: 54, az: 10, el: 24, spread: 1, fan: 0, hi: -1, cyc: 0, par: 0, fade: 0.75, ans: 0, turn: 0 },
    { focus: [XA, 2.0, 0], sx: -5.4, sy: 0, dist: 21, az: 70, el: 10, spread: 1, fan: 0, hi: -1, cyc: 0, par: 0, fade: 0, ans: 1, turn: 0 },
    { focus: [0, 2.0, 0], sx: 15.5, sy: 0, dist: 50, az: 48, el: 24, spread: 1, fan: 0, hi: -1, cyc: 0, par: 1, fade: 0, ans: 0, turn: 0 },
    { focus: [0, 2.4, 0], sx: 15, sy: 8, dist: 72, az: 62, el: 24, spread: 1.32, fan: 1, hi: -1, cyc: 0, par: 0, fade: 0, ans: 0, turn: 0 },
    { focus: [xk(3), 2.0, 0], sx: 9.5, sy: 0.3, dist: 22, az: 74, el: 8, spread: 1, fan: 0, hi: 3, cyc: 0, par: 0, fade: 0, ans: 0, turn: 0 },
    { focus: [XC + 1, 2.0, 0], sx: -5.6, sy: 0, dist: 24, az: 32, el: 12, spread: 1, fan: 0, hi: -1, cyc: 0, par: 0, fade: 0, ans: 0, turn: 0 },
    { focus: [xk(10), 2.0, 0], sx: 10.5, sy: 0.4, dist: 26, az: 70, el: 8, spread: 1, fan: 0, hi: 10, cyc: 0, par: 0, fade: 0, ans: 0, turn: 0 },
    { focus: [XA, 2.0, 0], sx: 15, sy: 6.5, dist: 40, az: 58, el: 10, spread: 1, fan: 0, hi: -1, cyc: 0, par: 0, fade: 0.5, ans: 1, turn: 0 },
    { focus: [0, 2.0, 0], sx: 13, sy: 7.5, dist: 50, az: 60, el: 14, spread: 1, fan: 0, hi: -1, cyc: 0, par: 0, fade: 0, ans: 0, turn: 0 },
    { focus: [0, 2.0, 0], sx: 0, sy: 5.6, dist: 47, az: 18, el: 14, spread: 1, fan: 0, hi: -1, cyc: 0, par: 0, fade: 0, ans: 0.6, turn: 0.95 }
  ];
  const THEMES_IDX = 10;
  const ease = (x) => x * x * x * (x * (x * 6 - 15) + 10);
  const lerp = (a, b, t) => a + (b - a) * t;
  function frame(p) {
    const n = K.length, i = Math.max(0, Math.min(n - 1, Math.floor(p))), j = Math.min(n - 1, i + 1), t = ease(Math.max(0, Math.min(1, p - i)));
    const a = K[i], b = K[j], f = {};
    for (const k in a) { if (k === "hi") continue; f[k] = Array.isArray(a[k]) ? a[k].map((v, q) => lerp(v, b[k][q], t)) : lerp(a[k], b[k], t); }
    f.hiA = a.hi; f.hiB = b.hi; f.t = t;
    if (narrow()) { // phones: the hero shows the stack in a clear band above the headline; later it recedes behind text
      const asp = innerWidth / innerHeight, hero = Math.max(0, Math.min(1, 1 - p));
      f.sx = -1.3 * hero; f.dist *= (asp < 1 ? 1.1 / Math.max(asp, 0.45) : 1) * (1 - 0.36 * hero);
      f.sy = lerp(f.sy * 0.3, 7.4, hero);
      f.fade = lerp(Math.max(f.fade, 0.62), 0, hero);
    }
    return f;
  }

  // ── state driven by the demo ──
  const pulses = [-99, -99, -99, -99]; let pulseSlot = 0, pulseIdle = 0;
  const firePulse = () => { pulses[pulseSlot] = 0; pulseSlot = (pulseSlot + 1) % 4; };
  let front = 999, ansGlow = 0, sentGlow = 0, runStart = 0, demoRunning = false;
  function glowPlate(k, col, amt) { const u = plates[k].userData; u.glow = Math.max(u.glow, amt || 1); plates[k].material.uniforms.uGlowCol.value.copy(col || ULTRA); }

  addEventListener("ab:demo", (e) => {
    const d = e.detail, k = d.kind;
    if (k === "start") {
      demoRunning = true; runStart = performance.now();
      const sc = AB.demo && AB.demo.state && AB.demo.state.sc;
      if (sc && sc.task) { taskText = sc.task; sentence.userData.print.redraw(); }
      front = REDUCE ? 999 : 0; sentGlow = 1;
    }
    if (k === "continue" || k === "resume") demoRunning = true;
    if (k === "stop" || k === "pause") demoRunning = false;
    if (k === "look" || k === "seen") glowPlate(0);
    if (k === "type" || k === "click") glowPlate(1, ULTRA, 0.8);
    if (k === "nav" || k === "slow") glowPlate(2);
    if (k === "step") { glowPlate(3, ULTRA, 0.7); firePulse(); }
    if (k === "steer") glowPlate(3);
    if (k === "check" || k === "review") glowPlate(4, OK);
    if (k === "gap") { glowPlate(4, AMBER); glowPlate(5, AMBER); }
    if (k === "effort") glowPlate(9);
    if (k === "verified") { ansGlow = 1.4; answer.material.uniforms.uGlowCol.value.copy(OK); firePulse(); }
    if (k === "done") {
      demoRunning = false;
      const S = AB.demo && AB.demo.state, sc = S && S.sc;
      ans = { ok: !!d.verified, reqs: (sc && sc.plan) || ans.reqs, steps: d.steps || (S && S.step) || ans.steps, secs: Math.max(1, Math.round(S && S.t > 0 ? S.t : (performance.now() - runStart) / 1000)) };
      answer.userData.print.redraw();
      answer.material.uniforms.uGlowCol.value.copy(d.verified ? OK : AMBER); ansGlow = 1.4; firePulse();
    }
    kick();
  });

  // themes tint the beam on the themes section
  let themeAcc = null;
  addEventListener("ab:theme", (e) => { themeAcc = hex(e.detail.accent); kick(); });

  // fonts arrive after the first paint: reprint everything once they are in
  if (document.fonts && document.fonts.load) {
    Promise.all([document.fonts.load('800 80px "Archivo"'), document.fonts.load('400 30px "Archivo"'), document.fonts.load('500 24px "Red Hat Mono"')])
      .then(() => document.fonts.ready).then(() => prints.forEach((p) => p.redraw())).catch(() => {});
  }

  // ── resize, visibility ──
  addEventListener("ab:scroll", kick);
  function resize() {
    camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight, false);
    renderer.getDrawingBufferSize(size); roomRT.setSize(size.x, size.y);
    moteU.uPx.value = DPR;
    kick();
  }
  addEventListener("resize", resize);
  let hidden = false;
  const clock = new THREE.Clock();
  document.addEventListener("visibilitychange", () => { hidden = document.hidden; if (!hidden) clock.getDelta(); });

  // ── loop ──
  const UP = new THREE.Vector3(0, 1, 0), dir = new THREE.Vector3(), right = new THREE.Vector3(), upv = new THREE.Vector3(), look = new THREE.Vector3();
  const sm = { x: 0, y: 0 }, loc = new THREE.Vector3();
  const CYC = [[3], [0, 1], [4], []]; // plan · drive · verify · report (the answer card)
  let t = 0, frames = 0, slowAcc = 0, tuned = false;
  const smooth = (cur, goal, dt, rate) => REDUCE ? goal : cur + (goal - cur) * (1 - Math.exp(-dt * rate));

  function loop() {
    requestAnimationFrame(loop);
    if (hidden) return;
    let dt = Math.min(clock.getDelta(), 0.05);
    if (REDUCE) { if (!needs) return; dt = 0; }
    needs = false;
    t += dt;
    const p = AB.p || 0, f = frame(p);

    // camera
    const k = REDUCE ? 1 : 1 - Math.exp(-dt * 2.5);
    sm.x += ((REDUCE ? 0 : AB.mx || 0) - sm.x) * k; sm.y += ((REDUCE ? 0 : AB.my || 0) - sm.y) * k;
    const az = THREE.MathUtils.degToRad(f.az + sm.x * 4), el = THREE.MathUtils.degToRad(Math.max(2, Math.min(80, f.el + sm.y * 2.5)));
    dir.set(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az));
    right.crossVectors(UP, dir).normalize(); upv.crossVectors(dir, right);
    look.set(...f.focus).addScaledVector(right, -f.sx).addScaledVector(upv, -f.sy);
    camera.position.copy(look).addScaledVector(dir, f.dist); camera.lookAt(look);
    camera.updateMatrixWorld();
    skyU.uInvProj.value.copy(camera.projectionMatrixInverse); skyU.uCamW.value.copy(camera.matrixWorld);

    // the accent: the theme's on the themes section, ultramarine elsewhere
    const onThemes = Math.max(0, 1 - Math.abs(p - THEMES_IDX) * 1.5);
    acc.lerp(themeAcc && onThemes > 0.5 ? themeAcc : ULTRA, REDUCE ? 1 : 1 - Math.exp(-dt * 3));

    // plates: spacing, fan, float; highlight from the section, the 4-movement cycle and the demo
    const phase = Math.floor(t / 1.7) % 4;
    for (const m of plates) {
      const kk = m.userData.k, u = m.material.uniforms;
      const fanA = f.fan * (kk - 5) * 0.1;
      m.position.set(plateX(kk, f.spread), Y0 + (REDUCE ? 0 : Math.sin(t * 0.7 + kk * 0.6) * 0.035), f.fan * (kk - 5) * 0.12);
      m.rotation.set(0, Math.PI / 2 + fanA, f.fan * (kk - 5) * -0.012);
      let goal = (f.hiA === kk ? 1 - f.t : 0) + (f.hiB === kk ? f.t : 0);
      if (!REDUCE && f.cyc > 0.01 && CYC[phase].includes(kk)) goal = Math.max(goal, f.cyc);
      m.userData.hi = smooth(m.userData.hi, goal, dt, 6);
      m.userData.glow = REDUCE ? 0 : Math.max(0, m.userData.glow - dt * 1.1);
      u.uHi.value = m.userData.hi; u.uGlow.value = m.userData.glow; u.uFade.value = f.fade;
      m.updateMatrixWorld();
    }
    floorU.uXEnd.value = plates[N - 1].position.x;
    plates.forEach((m, i) => { floorU.uPanX.value[i] = m.position.x; floorU.uPanZ.value[i] = m.position.z; });
    floorU.uPanX.value[N] = XC; floorU.uPanX.value[N + 1] = XA;
    answer.rotation.y = Math.PI / 2 - f.turn; // turned to face the viewer on the closing view
    sentence.updateMatrixWorld(); answer.updateMatrixWorld();

    // rays: defined in each plate's own plane, so they always pass through the glass, spiralling together
    const tw = REDUCE ? 0 : t * 0.12;
    const par = f.par;
    const pos = rg.attributes.position.array, prv = rg.attributes.aPrev.array, nxt = rg.attributes.aNext.array, col = rg.attributes.aCol.array;
    const uA = rg.attributes.aU.array, wA = rg.attributes.aW.array, aA = rg.attributes.aA.array;
    const plateHits = plates.map((m) => m.material.uniforms.uHit.value), plateHitC = plates.map((m) => m.material.uniforms.uHitC.value);
    const sentHit = sentence.material.uniforms.uHit.value, sentHitC = sentence.material.uniforms.uHitC.value;
    const ansHit = answer.material.uniforms.uHit.value, ansHitC = answer.material.uniforms.uHitC.value;
    const rayLen = [0, 0, 0];
    for (const P of PATHS) {
      const bA = P.b === 0 ? 1 : par;
      if (P.i >= 0) {
        for (let j = 0; j <= N; j++) {
          const kk = j - 1; // -1 is the sentence card
          const s = kk < 0 ? 1.08 : Math.pow(1 - (kk + 1) / N, 0.85);
          const r = R0[P.b] * s, th = (P.i / 7) * Math.PI * 2 + (kk + 1) * 0.36 + tw + P.b * 0.7;
          loc.set(CZ[P.b] + r * Math.cos(th), r * Math.sin(th), kk < 0 ? 0.09 : 0);
          const hIdx = P.b * 7 + P.i;
          const mix = kk < 0 ? 0 : Math.pow((kk + 1) / N, 1.6) * 0.8;
          P.cols[j].copy(SPEC[P.i]).lerp(acc, mix);
          if (kk < 0) { sentHit[hIdx].set(loc.x, loc.y, bA * 0.9); sentHitC[hIdx].copy(SPEC[P.i]); P.pts[j].copy(loc).applyMatrix4(sentence.matrixWorld); }
          else { plateHits[kk][hIdx].set(loc.x, loc.y, bA * (kk === N - 1 ? 0.45 : 0.75)); plateHitC[kk][hIdx].copy(P.cols[j]); P.pts[j].copy(loc).applyMatrix4(plates[kk].matrixWorld); }
        }
      } else {
        loc.set(CZ[P.b], 0, 0); P.pts[0].copy(loc).applyMatrix4(plates[N - 1].matrixWorld);
        loc.set(CZ[P.b] * 0.8, 0, -0.09); P.pts[1].copy(loc).applyMatrix4(answer.matrixWorld);
        P.cols[0].copy(acc); P.cols[1].copy(acc);
        ansHit[P.b].set(CZ[P.b] * 0.8, 0, bA * (0.7 + ansGlow * 0.3)); ansHitC[P.b].copy(acc);
      }
      let u = P.i >= 0 ? 0 : rayLen[P.b];
      for (let j = 0; j < P.n; j++) {
        if (j) u += P.pts[j].distanceTo(P.pts[j - 1]);
        const a = P.pts[j], pr = P.pts[Math.max(0, j - 1)], nx = P.pts[Math.min(P.n - 1, j + 1)], c = P.cols[j];
        for (let s = 0; s < 2; s++) {
          const v = P.base + j * 2 + s;
          pos[v * 3] = a.x; pos[v * 3 + 1] = a.y; pos[v * 3 + 2] = a.z;
          prv[v * 3] = pr.x; prv[v * 3 + 1] = pr.y; prv[v * 3 + 2] = pr.z;
          nxt[v * 3] = nx.x; nxt[v * 3 + 1] = nx.y; nxt[v * 3 + 2] = nx.z;
          col[v * 3] = c.x; col[v * 3 + 1] = c.y; col[v * 3 + 2] = c.z;
          uA[v] = u; wA[v] = P.w * (P.b ? 0.8 : 1); aA[v] = bA;
        }
      }
      if (P.i === 0) rayLen[P.b] = u;
    }
    for (let i = 3; i < HITS; i++) ansHit[i].z = 0;
    ["position", "aPrev", "aNext", "aCol", "aU", "aW", "aA"].forEach((n) => { rg.attributes[n].needsUpdate = true; });

    // pulses of light along the rays; one drifts through every few seconds when idle
    if (!REDUCE) {
      pulseIdle += dt;
      if (pulseIdle > (demoRunning ? 99 : 2.8)) { pulseIdle = 0; firePulse(); }
      for (let i = 0; i < 4; i++) if (pulses[i] > -50) { pulses[i] += dt * 11; if (pulses[i] > 60) pulses[i] = -99; }
      front = Math.min(999, front + dt * 16);
    }
    rayU.uPulse.value = pulses.map((v) => v);
    rayU.uFront.value = front > 80 ? 999 : front;
    rayU.uTime.value = REDUCE ? 0 : t;
    rayU.uDim.value = f.fade * 0.5;
    moteU.uTime.value = REDUCE ? 0 : t;
    moteU.uOn.value = 1 - f.fade * 0.6;
    floorU.uBeam.value = 1 - f.fade * 0.5;

    // cards
    ansGlow = REDUCE ? 0 : Math.max(0, ansGlow - dt * 0.7);
    sentGlow = REDUCE ? 0 : Math.max(0, sentGlow - dt * 0.9);
    const cycAns = !REDUCE && f.cyc > 0.01 && phase === 3 ? f.cyc : 0;
    answer.material.uniforms.uGlow.value = Math.min(1, Math.max(ansGlow, f.ans * 0.85, cycAns));
    if (cycAns > 0 && ansGlow <= 0) answer.material.uniforms.uGlowCol.value.copy(OK);
    sentence.material.uniforms.uGlow.value = sentGlow; sentence.material.uniforms.uGlowCol.value.copy(acc);

    // ── draw ──
    // 1 · the room, into the multisampled target
    rays.material.stencilWrite = false; sentence.material.stencilWrite = false; answer.material.stencilWrite = false;
    renderer.setRenderTarget(roomRT); renderer.clear(true, true, false);
    renderer.render(skyScene, ortho);
    camera.layers.set(L_ROOM); renderer.render(scene, camera);
    // 2 · the room on screen, then the glass over it
    renderer.setRenderTarget(null); renderer.clear(true, true, true);
    renderer.render(blitScene, ortho);
    camera.layers.set(L_GLASS); renderer.render(scene, camera);
    // 3 · what stands in front of the glass, only where glass was drawn
    rays.material.stencilWrite = true; sentence.material.stencilWrite = true; answer.material.stencilWrite = true;
    camera.layers.set(L_FRONT); renderer.render(scene, camera);

    // adaptive resolution after the first couple of seconds
    if (!tuned && !REDUCE) {
      frames++; slowAcc += dt;
      if (frames === 90) {
        tuned = true;
        if (slowAcc / frames > 0.034 && DPR > 1) { DPR = Math.max(1, DPR * 0.7); renderer.setPixelRatio(DPR); resize(); }
      }
    }
  }
  loop();
  document.documentElement.classList.add("gl-ready");
}
