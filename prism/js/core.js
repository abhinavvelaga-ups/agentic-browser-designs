// Agentic Browser site core, shared by the Orbit, Cyanotype and Prism designs:
// motion switch, smooth scroll, scroll progress for the 3D scene, reveals, tabs, copy buttons,
// count-ups, card tilt and the install terminal. The 3D scene reads window.AB = { p, vel, mx, my, active }.
(function () {
  "use strict";
  var REDUCE = !!window.AB_REDUCE;
  var AB = window.AB || (window.AB = { p: 0, vel: 0, mx: 0, my: 0, active: 0 });
  var root = document.documentElement;

  // ── motion switch (this VM and many laptops report reduced motion; the switch overrides it) ──
  var motionBtn = document.getElementById("motion");
  if (motionBtn) {
    motionBtn.setAttribute("aria-pressed", REDUCE ? "false" : "true");
    var ml = motionBtn.querySelector(".motion-label");
    if (ml) ml.textContent = REDUCE ? "Motion off" : "Motion on";
    motionBtn.addEventListener("click", function () {
      try { localStorage.setItem("ab-motion", REDUCE ? "on" : "off"); } catch (e) {}
      location.reload();
    });
  }

  // ── smooth scroll ──
  var lenis = null;
  if (!REDUCE && window.Lenis) {
    lenis = new Lenis({ lerp: 0.085, wheelMultiplier: 0.95 });
    lenis.on("scroll", function (e) { AB.vel = e.velocity || 0; onScroll(); });
    (function raf(t) { lenis.raf(t); requestAnimationFrame(raf); })(performance.now());
  } else {
    addEventListener("scroll", onScroll, { passive: true });
  }
  AB.lenis = lenis;
  function scrollToEl(el) {
    if (!el) return;
    if (lenis) lenis.scrollTo(el, { offset: 0, duration: 1.5 });
    else el.scrollIntoView({ behavior: REDUCE ? "auto" : "smooth" });
  }
  AB.scrollToEl = scrollToEl;
  document.querySelectorAll('a[href^="#"]').forEach(function (a) {
    a.addEventListener("click", function (e) {
      var id = a.getAttribute("href");
      if (id.length < 2) return;
      var el = id === "#top" ? document.body : document.querySelector(id);
      if (!el) return;
      e.preventDefault();
      if (id === "#top") { if (lenis) lenis.scrollTo(0, { duration: 2 }); else scrollTo({ top: 0, behavior: REDUCE ? "auto" : "smooth" }); }
      else scrollToEl(el);
    });
  });

  // ── scroll progress: p = i while section i fills the screen ──
  // A tall section arrives when its top reaches the top of the screen and holds until its bottom
  // reaches the bottom, so the scene behind it stays put while you read; the move to the next
  // scene happens in the scroll between the two.
  var scenes = [].slice.call(document.querySelectorAll("[data-scene]"));
  AB.sceneCount = scenes.length;
  var A = [], B = [];
  function measure() {
    var y0 = lenis ? lenis.scroll : scrollY, vh = innerHeight;
    A = []; B = [];
    scenes.forEach(function (s) {
      var r = s.getBoundingClientRect(), top = r.top + y0, d = (r.height - vh) / 2;
      A.push(top + Math.min(d, 0)); B.push(top + Math.max(d, r.height - vh));
    });
    if (!A.length) return;
    A[0] = 0; B[0] = Math.max(0, B[0]);
    var n = A.length, maxY = document.documentElement.scrollHeight - vh;
    for (var i = 0; i < n; i++) {
      var cap = maxY - (n - 1 - i) * 2;
      A[i] = Math.min(A[i], cap); B[i] = Math.max(A[i], Math.min(B[i], cap));
      if (i && A[i] < B[i - 1]) A[i] = B[i - 1];
    }
  }
  function progress(y) {
    for (var i = 0; i < A.length; i++) {
      if (y <= B[i]) return (i === 0 || y >= A[i]) ? i : i - 1 + (y - B[i - 1]) / Math.max(1, A[i] - B[i - 1]);
    }
    return Math.max(0, A.length - 1);
  }
  var navLinks = [].slice.call(document.querySelectorAll("[data-nav]"));
  var bar = document.querySelector("[data-progress]");
  var lastP = -1;
  function onScroll() {
    var y = lenis ? lenis.scroll : scrollY;
    var p = progress(y);
    AB.p = p;
    if (!lenis) AB.vel = 0;
    if (bar) { var max = document.documentElement.scrollHeight - innerHeight; bar.style.transform = "scaleX(" + (max > 0 ? Math.min(1, y / max) : 0).toFixed(4) + ")"; }
    if (Math.abs(p - lastP) > 0.0004) {
      lastP = p;
      var a = Math.round(p);
      if (a !== AB.active) {
        AB.active = a;
        navLinks.forEach(function (l) { l.classList.toggle("on", ("," + l.getAttribute("data-nav") + ",").indexOf("," + a + ",") >= 0); });
        root.setAttribute("data-active", a);
      }
      root.style.setProperty("--p", p.toFixed(4));
      dispatchEvent(new Event("ab:scroll"));
    }
  }
  measure(); onScroll();
  function remeasure() { measure(); lastP = -1; onScroll(); }
  AB.remeasure = remeasure;
  addEventListener("resize", remeasure);
  addEventListener("load", remeasure);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(remeasure);
  if ("ResizeObserver" in window) new ResizeObserver(function () { remeasure(); }).observe(document.body);

  // ── pointer (normalised -1..1) ──
  addEventListener("pointermove", function (e) {
    AB.mx = e.clientX / innerWidth * 2 - 1; AB.my = -(e.clientY / innerHeight * 2 - 1);
    AB.px = e.clientX; AB.py = e.clientY; AB.pt = performance.now();
  }, { passive: true });

  // ── reveals ──
  var rv = [].slice.call(document.querySelectorAll(".rv"));
  if (REDUCE || !("IntersectionObserver" in window)) rv.forEach(function (el) { el.classList.add("in"); });
  else {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); } });
    }, { rootMargin: "0px 0px -8% 0px" });
    rv.forEach(function (el) { io.observe(el); });
  }

  // ── count-ups: <b data-count="35" data-dec="0" data-suffix="%">35%</b> ──
  var counts = [].slice.call(document.querySelectorAll("[data-count]"));
  function fmt(el, v) {
    var dec = +(el.getAttribute("data-dec") || 0);
    el.textContent = (el.getAttribute("data-prefix") || "") + v.toFixed(dec) + (el.getAttribute("data-suffix") || "");
  }
  if (!REDUCE && "IntersectionObserver" in window) {
    var cio = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        cio.unobserve(en.target);
        var el = en.target, to = +el.getAttribute("data-count"), from = +(el.getAttribute("data-from") || 0), t0 = performance.now(), dur = 1400;
        (function tick(t) {
          var k = Math.min(1, (t - t0) / dur); k = 1 - Math.pow(1 - k, 3);
          fmt(el, from + (to - from) * k);
          if (k < 1) requestAnimationFrame(tick);
        })(t0);
      });
    }, { threshold: 0.6 });
    counts.forEach(function (el) { fmt(el, +(el.getAttribute("data-from") || 0)); cio.observe(el); });
  }

  // ── tilt toward the pointer ──
  if (!REDUCE && matchMedia("(hover: hover) and (pointer: fine)").matches) {
    document.querySelectorAll("[data-tilt]").forEach(function (card) {
      var max = +card.getAttribute("data-tilt") || 4;
      card.addEventListener("pointermove", function (e) {
        var r = card.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
        card.style.setProperty("--rx", (-y * max).toFixed(2) + "deg"); card.style.setProperty("--ry", (x * max).toFixed(2) + "deg");
        card.style.setProperty("--gx", ((x + 0.5) * 100).toFixed(1) + "%"); card.style.setProperty("--gy", ((y + 0.5) * 100).toFixed(1) + "%");
      });
      card.addEventListener("pointerleave", function () { card.style.setProperty("--rx", "0deg"); card.style.setProperty("--ry", "0deg"); });
    });
  }

  // ── tabs ──
  document.querySelectorAll('[role="tablist"][data-tabs]').forEach(function (list) {
    var tabs = [].slice.call(list.querySelectorAll('[role="tab"]'));
    function select(tab) {
      tabs.forEach(function (t) {
        var on = t === tab;
        t.setAttribute("aria-selected", on ? "true" : "false"); t.tabIndex = on ? 0 : -1;
        var panel = document.getElementById(t.getAttribute("aria-controls"));
        if (panel) panel.hidden = !on;
      });
      dispatchEvent(new CustomEvent("ab:tab", { detail: { list: list.getAttribute("data-tabs"), tab: tab.getAttribute("data-tab") } }));
      remeasure();
    }
    tabs.forEach(function (t, i) {
      t.addEventListener("click", function () { select(t); });
      t.addEventListener("keydown", function (e) {
        var d = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0; if (!d) return;
        var n = tabs[(i + d + tabs.length) % tabs.length]; n.focus(); select(n); e.preventDefault();
      });
    });
  });

  // ── copy buttons ──
  document.querySelectorAll("[data-copy]").forEach(function (b) {
    b.addEventListener("click", function () {
      var code = b.parentElement.querySelector("code").textContent;
      var label = b.textContent;
      var done = function () { b.textContent = "Copied"; b.classList.add("done"); setTimeout(function () { b.textContent = label; b.classList.remove("done"); }, 1600); };
      if (navigator.clipboard) navigator.clipboard.writeText(code).then(done, function () {}); else done();
    });
  });

  // ── install terminal (example session, typed once when it comes into view) ──
  var term = document.getElementById("termout");
  var SCRIPT = [
    ["cmd", "git clone https://github.com/abhinavvelaga-ups/agentic-browser.git"],
    ["out", "Cloning into 'agentic-browser'..."],
    ["cmd", "cd agentic-browser; npm install"],
    ["out", "postinstall: downloading Electron 45..."],
    ["ok", "Electron ready"],
    ["cmd", "npm start -- --task=\"Find the top story on Hacker News\" --url=https://news.ycombinator.com --effort high"],
    ["out", "Agentic Browser 0.5.37 · Auto picked the newest model your key can use"],
    ["out", "plan 0/2 · step 1 · navigate news.ycombinator.com"],
    ["ok", "Verified — 2 requirements met · 4 steps · 21s"]
  ];
  function esc(s) { return s.replace(/[&<>]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]; }); }
  function lineHtml(l) { return l[0] === "cmd" ? '<span class="p">PS&gt;</span> ' + esc(l[1]) : '<span class="' + (l[0] === "ok" ? "ok" : "dim") + '">' + esc(l[1]) + "</span>"; }
  function renderAll() { term.innerHTML = SCRIPT.map(lineHtml).join("\n") + '\n<span class="p">PS&gt;</span> <span class="caret"></span>'; }
  if (term) {
    if (REDUCE || !("IntersectionObserver" in window)) renderAll();
    else {
      var started = false;
      var tio = new IntersectionObserver(function (en) {
        if (!en[0].isIntersecting || started) return;
        started = true; tio.disconnect();
        var out = [], li = 0;
        (function next() {
          if (li >= SCRIPT.length) { renderAll(); return; }
          var l = SCRIPT[li];
          if (l[0] === "cmd") {
            var k = 0;
            (function type() {
              k += 3;
              term.innerHTML = out.concat('<span class="p">PS&gt;</span> ' + esc(l[1].slice(0, k)) + '<span class="caret"></span>').join("\n");
              if (k < l[1].length) setTimeout(type, 16); else { out.push(lineHtml(l)); li++; setTimeout(next, 260); }
            })();
          } else { out.push(lineHtml(l)); li++; term.innerHTML = out.join("\n"); setTimeout(next, l[0] === "ok" ? 380 : 300); }
        })();
      }, { threshold: 0.4 });
      tio.observe(term);
    }
  }
})();
