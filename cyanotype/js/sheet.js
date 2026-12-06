// Cyanotype drawing-sheet furniture: zone markers round the frame and the title block,
// which names the sheet, its view and its number as you scroll (works without WebGL too).
(function () {
  "use strict";
  function zones(sel, labels) {
    var el = document.querySelector(sel); if (!el) return;
    el.innerHTML = labels.map(function (l) { return "<span>" + l + "</span>"; }).join("");
  }
  var L = "ABCDEFGH".split(""), N = ["1", "2", "3", "4", "5", "6"];
  zones(".zones.top", L); zones(".zones.bottom", L); zones(".zones.left", N); zones(".zones.right", N);

  var secs = [].slice.call(document.querySelectorAll("[data-scene]"));
  var q = function (k) { return document.querySelector('[data-tb="' + k + '"]'); };
  var title = q("title"), view = q("view"), num = q("n"), of = q("of"), tb = document.querySelector(".tb");
  var pad = function (n) { return (n < 10 ? "0" : "") + n; };
  if (of) of.textContent = pad(secs.length);
  var last = -1;
  function update() {
    var a = (window.AB && window.AB.active) || 0;
    if (a === last || !secs[a]) return;
    last = a;
    title.textContent = secs[a].getAttribute("data-sheet");
    view.textContent = secs[a].getAttribute("data-view");
    num.textContent = pad(a + 1);
    if (tb && !window.AB_REDUCE) { tb.classList.remove("flip"); void tb.offsetWidth; tb.classList.add("flip"); }
  }
  addEventListener("ab:scroll", update);
  update();
})();
