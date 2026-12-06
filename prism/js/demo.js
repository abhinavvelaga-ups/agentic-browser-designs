// Agentic Browser site widgets, shared by the three designs:
//  [data-run]    a scripted, interactive preview of a task in the Compact layout (command bar, live status,
//                plan, perception labels, agent cursor, steer, + Steps, Pause, Take over, Stop/Continue,
//                queue, the independent review, the answer card, the agent panel drawer, tidy tabs)
//  [data-themes] the 15 real app themes (colours from ui/renderer.js) with a start-page preview
//  [data-keys]   the keyboard shortcuts, lit as you press them
//  [data-update] the update flow (notice, card, one click, restart)
// Everything here is a scripted illustration; nothing calls a model. Events go out as "ab:demo" / "ab:theme".
(function () {
  "use strict";
  var REDUCE = !!window.AB_REDUCE;
  var AB = window.AB || (window.AB = {});
  function emit(kind, detail) { dispatchEvent(new CustomEvent("ab:demo", { detail: Object.assign({ kind: kind }, detail || {}) })); }
  function qs(s, r) { return (r || document).querySelector(s); }
  function qsa(s, r) { return [].slice.call((r || document).querySelectorAll(s)); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }

  var ICON = {
    sparkle: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5l2.1 6.4 6.4 2.1-6.4 2.1L12 19.5l-2.1-6.4L3.5 11l6.4-2.1z" fill="currentColor"/><path d="M19 15.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z" fill="currentColor" opacity=".7"/></svg>',
    send: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5M5.5 11.5L12 5l6.5 6.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.2 4.2L19 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    shield: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l7 3v5.5c0 4.4-3 8.2-7 9.5-4-1.3-7-5.1-7-9.5V6z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/><path d="M8.6 12.2l2.4 2.4 4.4-4.6" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    gap: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.3-5.6M20 4v4h-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    x: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
    xc: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="1.9"/><path d="M9.3 9.3l5.4 5.4M14.7 9.3l-5.4 5.4" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>',
    chat: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 6.5a2 2 0 0 1 2-2h11a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H10l-4.5 3.5V16.5h0a2 2 0 0 1-1-1.7z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>',
    pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6v12M15 6v12" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>',
    play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z" fill="currentColor"/></svg>',
    hand: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 11V5.8a1.4 1.4 0 0 1 2.8 0V11M10.8 10V4.4a1.4 1.4 0 0 1 2.8 0V10M13.6 10.2V5.6a1.4 1.4 0 0 1 2.8 0v6.8M16.4 9.6a1.4 1.4 0 0 1 2.8 0v4.2c0 3.6-2.6 6.4-6.2 6.4h-.6c-2 0-3.4-.9-4.6-2.4L4.6 13.9a1.5 1.5 0 0 1 2.3-1.9L8 13.3" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    stop: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6.5" y="6.5" width="11" height="11" rx="2.2" fill="currentColor"/></svg>',
    fold: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9.5l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    panel: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="4.5" width="17" height="15" rx="2.5" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M14.5 4.5v15" stroke="currentColor" stroke-width="1.8"/></svg>',
    copy: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8.5" y="8.5" width="11" height="11" rx="2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M15.5 8.5V6a1.5 1.5 0 0 0-1.5-1.5H6A1.5 1.5 0 0 0 4.5 6v8A1.5 1.5 0 0 0 6 15.5h2.5" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>',
    flow: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="4" width="7" height="6" rx="1.6" fill="none" stroke="currentColor" stroke-width="1.8"/><rect x="13.5" y="14" width="7" height="6" rx="1.6" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M7 10v4.5a2 2 0 0 0 2 2h4.5" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>',
    again: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 12a7.5 7.5 0 0 1 13-5.1M19.5 12a7.5 7.5 0 0 1-13 5.1M17.5 3.5v3.6h-3.6M6.5 20.5v-3.6h3.6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    file: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 3.5h7l4 4v13h-11z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M13.5 3.5v4h4M9 13h6M9 16.5h6" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>',
    bell: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 16.5V11a5.5 5.5 0 0 1 11 0v5.5l1.5 1.5H5z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M10 20.5a2.2 2.2 0 0 0 4 0" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>',
    target: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="12" cy="12" r="4.2" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="12" cy="12" r="1.3" fill="currentColor"/></svg>',
    back: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 6l-6 6 6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    fwd: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.5 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    reload: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12a7 7 0 1 1-2.1-5M19 4.5V8h-3.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    search: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6" fill="none" stroke="currentColor" stroke-width="2"/><path d="M15.5 15.5L20 20" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
    plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>'
  };
  AB.ICON = ICON;

  // ── list prices (Claude Sonnet 5.5, per the app's pricing table: $ per million tokens) ──
  var PRICE = { inp: 2, cr: 0.10, cw: 2.50, out: 10 };
  function fmtTok(n) { return n < 1000 ? String(Math.round(n)) : n < 1e6 ? (n / 1000).toFixed(n < 10000 ? 1 : 0).replace(/\.0$/, "") + "k" : (n / 1e6).toFixed(1).replace(/\.0$/, "") + "M"; }
  function fmtTime(s) { s = Math.round(s); return s < 60 ? s + "s" : Math.floor(s / 60) + "m " + (s % 60) + "s"; }
  function fmtClock(s) { s = Math.floor(s); return Math.floor(s / 60) + ":" + ("0" + (s % 60)).slice(-2); }

  // next Friday, for the flight task
  var FRI = (function () {
    var d = new Date(); d.setHours(12, 0, 0, 0);
    var add = (5 - d.getDay() + 7) % 7 || 7; d.setDate(d.getDate() + add);
    return { long: d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }), day: d.getDate(), month: d.toLocaleDateString("en-US", { month: "long", year: "numeric" }), first: new Date(d.getFullYear(), d.getMonth(), 1).getDay(), days: new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate() };
  })();

  // ── mock web pages (the web, not the app) ──
  function mug(c, big) { return '<span class="pg-mug' + (big ? " big" : "") + '" style="--mug:' + c + '"><i></i></span>'; }
  var PAGES = {
    start: function () {
      return '<div class="pg-start"><div class="pg-orb">' + ICON.sparkle + '</div><p class="pg-greet">Good day</p><h4>What can I do for you?</h4>' +
        '<div class="pg-tiles">' + ORDER.map(function (k) { var s = SC[k]; return '<button class="pg-tile" data-k="tile-' + k + '" data-task="' + k + '"><b style="--tc:' + s.color + '">' + s.tile + '</b><span>' + s.desc + "</span></button>"; }).join("") + "</div></div>";
    },
    shopHome: function (o) {
      return '<div class="pg pg-shop">' + shopHeader(o) +
        '<div class="pg-searchrow"><div class="pg-field"><span class="pg-input" data-k="search" data-ph="Search mugs, cups, lids"></span><div class="pg-sugg" hidden></div></div><span class="pg-btn" data-k="go">Search</span></div>' +
        '<div class="pg-hero"><div><small>Winter edit</small><h5>Mugs that keep it warm</h5><p>Stoneware, glass and enamel. Free returns for 30 days.</p></div>' + mug("#3b6fd8", true) + "</div>" +
        '<div class="pg-cats"><span data-k="c1">Stoneware</span><span data-k="c2">Glass</span><span data-k="c3">Travel</span><span data-k="c4">Sets</span></div>' +
        (o.cookie === false ? "" : '<div class="pg-cookie"><p>We use cookies to run the shop and, if you agree, for ads.</p><span class="pg-btn ghost" data-k="accept">Accept all</span><span class="pg-btn" data-k="reject">Only essential</span></div>') +
        "</div>";
    },
    shopResults: function (o) {
      var items = [["Blue Mug", "$12.99", "#3b6fd8", "4.7"], ["Blue Mug Set (4)", "$34.00", "#5b8be6", "4.5"], ["Red Enamel Mug", "$11.49", "#d4463b", "4.6"], ["Glass Mug", "$9.99", "#9fc9d6", "4.2"]];
      return '<div class="pg pg-shop">' + shopHeader(o) + '<p class="pg-crumb">4 results for <b>“blue mug”</b></p><div class="pg-grid">' +
        items.map(function (it, i) { return '<div class="pg-card" data-k="p' + (i + 1) + '">' + mug(it[2]) + "<b>" + it[0] + '</b><span class="pg-price">' + it[1] + '</span><span class="pg-stars">★ ' + it[3] + "</span></div>"; }).join("") + "</div></div>";
    },
    product: function (o) {
      return '<div class="pg pg-shop">' + shopHeader(o) + '<p class="pg-crumb">Shop › Stoneware › Blue Mug</p><div class="pg-prod">' + mug("#3b6fd8", true) +
        '<div class="pg-prod-info"><h5>Blue Mug</h5><span class="pg-price big">$12.99</span><span class="pg-stars">★ 4.7 · 1,204 reviews</span>' +
        '<div class="pg-qty"><span data-k="minus">−</span><b data-qty>' + (o.qty || 1) + '</b><span data-k="plus">+</span></div>' +
        '<span class="pg-btn wide" data-k="add">Add to cart</span><small>Ships in 2 days · 350 ml stoneware</small></div></div>' +
        (o.added ? '<div class="pg-flash">Added ' + o.qty + " × Blue Mug to your cart</div>" : "") + "</div>";
    },
    cart: function (o) {
      return '<div class="pg pg-shop">' + shopHeader(o) + '<h5 class="pg-title">Your cart</h5><div class="pg-cartrow">' + mug("#3b6fd8") + "<b>Blue Mug</b><span>2 × $12.99</span><b>$25.98</b></div>" +
        '<div class="pg-total"><span>Total</span><b>$25.98</b></div><span class="pg-btn wide" data-k="checkout">Checkout</span></div>';
    },
    news: function () {
      return '<div class="pg pg-news"><header class="pg-nh"><b>news.example</b><span>top</span><span>new</span><span>ask</span><span>show</span></header><ol>' +
        NEWS.concat([["Postmortem: the day our DNS forgot itself", "143"], ["Ask: what's your most boring, reliable tool?", "131"], ["Typesetting maths in the browser, fast", "97"]]).map(function (n, i) {
          return '<li><span class="pg-link" data-k="s' + (i + 1) + '">' + n[0] + "</span><small>" + (n[1] || (300 - i * 37)) + " points · " + (40 + i * 13) + " comments</small></li>";
        }).join("") + "</ol></div>";
    },
    flights: function (o) {
      var cal = "";
      if (o.cal) {
        cal = '<div class="pg-cal"><b>' + FRI.month + '</b><div class="pg-calgrid">' + ["S", "M", "T", "W", "T", "F", "S"].map(function (d) { return "<i>" + d + "</i>"; }).join("");
        for (var e = 0; e < FRI.first; e++) cal += "<span></span>";
        for (var d = 1; d <= FRI.days; d++) cal += '<span class="d' + (d === FRI.day ? " fri" : "") + '"' + (d === FRI.day ? ' data-k="day"' : "") + ">" + d + "</span>";
        cal += "</div></div>";
      }
      return '<div class="pg pg-fly"><header class="pg-fh"><b>✈ flights.example</b><span>Flights</span><span>Hotels</span></header><h5 class="pg-title">Where to?</h5><div class="pg-form">' +
        '<label>From<div class="pg-field"><span class="pg-input" data-k="from" data-ph="City or airport">' + (o.from || "") + '</span><div class="pg-sugg" hidden></div></div></label>' +
        '<label>To<div class="pg-field"><span class="pg-input" data-k="to" data-ph="City or airport">' + (o.to || "") + '</span><div class="pg-sugg" hidden></div></div></label>' +
        '<label>Depart<div class="pg-field"><span class="pg-input" data-k="date" data-ph="Add date">' + (o.date || "") + "</span>" + cal + "</div></label>" +
        '<span class="pg-btn" data-k="go">Search flights</span></div></div>';
    },
    flightResults: function (o) {
      var rows = [["Skyline 980", "6:00 → 12:55", "1 stop · ORD", 162], ["Skyline 214", "7:05 → 10:31", "Nonstop", 189], ["Pacifica 31", "6:15 → 9:48", "Nonstop", 221], ["Bluebird 88", "9:40 → 13:02", "Nonstop", 204], ["Coastal 57", "11:20 → 14:47", "Nonstop", 238]];
      if (o.nonstop) rows = rows.filter(function (r) { return r[2] === "Nonstop"; });
      if (o.sorted) rows = rows.slice().sort(function (a, b) { return a[3] - b[3]; });
      return '<div class="pg pg-fly"><header class="pg-fh"><b>✈ flights.example</b><span>JFK → SFO · ' + FRI.long + '</span></header><div class="pg-filters">' +
        '<span class="pg-check' + (o.nonstop ? " on" : "") + '" data-k="nonstop"><i></i>Nonstop only</span><span class="pg-sort" data-k="sort">Sort: ' + (o.sorted ? "Price ↑" : "Best") + "</span><small>" + rows.length + " flights</small></div>" +
        '<table class="pg-table"><tbody>' + rows.map(function (r) { return "<tr><td><b>" + r[0] + "</b></td><td>" + r[1] + "</td><td>" + r[2] + '</td><td class="pg-price">$' + r[3] + "</td></tr>"; }).join("") + "</tbody></table></div>";
    },
    skeleton: function () {
      return '<div class="pg pg-skel"><i style="width:40%"></i><i style="width:85%"></i><i style="width:70%"></i><div class="pg-skelrow"><i></i><i></i><i></i></div><i style="width:60%"></i><span class="pg-spin"></span></div>';
    }
  };
  function shopHeader(o) {
    return '<header class="pg-h"><b class="pg-logo">Mugs &amp; Co</b><nav><span>Shop</span><span>Sale</span><span>Help</span></nav><span class="pg-cartlink" data-k="cart">Cart (' + (o.cartN || 0) + ")</span></header>";
  }
  var NEWS = [
    ["A field guide to building tiny search engines", "412"], ["Show: a spreadsheet that runs in one HTML file", "377"], ["Why our CI got 4× faster after deleting caches", "301"],
    ["The quiet comeback of server-rendered HTML", "266"], ["A year of running a home lab on solar", "240"]
  ];

  // ── the three scripted tasks (the start page's templates) ──
  var SC = {
    mug: {
      tile: "Shop for me", desc: "Find a price, add 2 to the cart", color: "#475569",
      task: "Find the price of the blue mug on shop.example and add 2 to the cart.",
      keys: /mug|cart|shop|price/i,
      plan: ["Find the blue mug price", "Add 2 to the cart"],
      steps: [
        { act: "nav", url: "shop.example", page: "shopHome", title: "Mugs & Co", say: "Opening shop.example" },
        { act: "click", k: "reject", say: "Closing the cookie banner (only essential cookies)", set: { cookie: false } },
        { act: "type", k: "search", text: "blue mug", say: "Typing “blue mug” into Search" },
        { act: "suggest", k: "search", items: ["Blue Mug", "Blue Mug Set (4)", "Blue mug lid"], pick: 0, say: "Waiting for the suggestions, then picking “Blue Mug”" },
        { act: "nav", url: "shop.example/search?q=blue+mug", page: "shopResults", say: "Reading 4 results" },
        { act: "click", k: "p1", say: "Opening Blue Mug (it opens in a new tab, so it follows)", nav: { url: "shop.example/p/blue-mug", page: "product", tab: "Blue Mug – Mugs & Co" } },
        { act: "read", say: "Reading the price", note: "Blue Mug — $12.99", check: 0 },
        { act: "click", k: "plus", say: "Setting the quantity to 2", set: { qty: 2 } },
        { act: "click", k: "add", say: "Adding 2 to the cart", set: { added: true, cartN: 2 }, check: 1 },
        { act: "review", verifyOnly: true, gap: { ok: ["Find the blue mug price"], miss: ["Report that 2 were added to the cart"], why: "The answer doesn't say that 2 mugs were added to the cart." } },
        { act: "click", k: "cart", verifyOnly: true, say: "Opening the cart to confirm", nav: { url: "shop.example/cart", page: "cart" } },
        { act: "read", verifyOnly: true, say: "Reading the cart: 2 × Blue Mug", note: "Cart shows 2 × Blue Mug, $25.98" },
        { act: "review", ok: ["Find the blue mug price", "Add 2 to the cart"] },
        { act: "answer", html: "<b>Blue Mug</b> costs <b>$12.99</b>. I added <b>2</b> of them to the cart (the cart shows “2 × Blue Mug”, $25.98).", fast: "<b>Blue Mug</b> costs <b>$12.99</b>. I added 2 to the cart.", pill: "Blue Mug · $12.99 · 2 in cart", flow: "/mug-order" }
      ]
    },
    news: {
      tile: "Brief me on the news", desc: "Top 5 stories, summarised with links", color: "#c26b2d",
      task: "Brief me on the news: summarise the top 5 stories on news.example, with links.",
      keys: /news|stor|brief|summar/i,
      plan: ["Open the top stories", "Summarise the top 5", "Give each one a link"],
      steps: [
        { act: "nav", url: "news.example", page: "news", title: "Top stories", say: "Opening news.example" },
        { act: "read", say: "Reading the front page", note: "Top 5 titles and links saved", check: 0 },
        { act: "think", text: "Five stories; open all five in tabs and read them in the same step rather than one at a time." },
        { act: "multi", n: 5, say: "Opening stories 1–5 in new tabs and reading each, in one step", check: 1 },
        { act: "read", say: "Writing one line per story, with its link", note: "5 summaries drafted", check: 2 },
        { act: "review", ok: ["Top 5 stories", "A summary for each", "A link for each"] },
        {
          act: "answer", pill: "Top 5 stories · summarised", flow: "/news-brief",
          html: "<ol>" + ["an inverted index, a stemmer and 200 lines get you surprisingly far.", "formulas, charts and sharing, with no server at all.", "most of their cache was invalidated on every run anyway.", "why teams are moving rendering back to the server.", "panels, a battery and what actually stayed online."].map(function (s, i) { return '<li><a href="#" tabindex="-1">' + NEWS[i][0] + "</a> — " + s + "</li>"; }).join("") + "</ol>"
        }
      ]
    },
    flights: {
      tile: "Plan a trip", desc: "3 cheapest nonstop flights, saved as CSV", color: "#0f766e",
      task: "Find the 3 cheapest nonstop flights from New York (JFK) to San Francisco next Friday and save them to a CSV.",
      keys: /fl(y|ight)|trip|csv|jfk|sfo/i,
      plan: ["Search JFK → SFO next Friday", "Keep nonstop, pick the 3 cheapest", "Save them to a CSV"],
      steps: [
        { act: "nav", url: "flights.example", page: "flights", title: "Flights", say: "Opening flights.example" },
        { act: "type", k: "from", text: "JFK", say: "Typing “JFK” into From" },
        { act: "suggest", k: "from", items: ["JFK Airport Hotel", "New York (JFK) — John F. Kennedy Intl", "Jakarta (CGK)"], pick: 1, hi: 0, value: "New York (JFK)", say: "Picking New York (JFK); Enter would have chosen the highlighted hotel" },
        { act: "type", k: "to", text: "SFO", say: "Typing “SFO” into To" },
        { act: "suggest", k: "to", items: ["San Francisco (SFO) — International", "Santa Fe (SAF)"], pick: 0, value: "San Francisco (SFO)", say: "Picking San Francisco (SFO)" },
        { act: "click", k: "date", say: "Opening the calendar", set: { cal: true } },
        { act: "click", k: "day", say: "Picking " + FRI.long + " (the calendar only takes real clicks)", set: { cal: false, date: FRI.long }, check: 0 },
        { act: "click", k: "go", say: "Searching", nav: { url: "flights.example/r/JFK-SFO", page: "flightResults", slow: 2100 } },
        { act: "click", k: "nonstop", say: "Keeping nonstop flights only", set: { nonstop: true } },
        { act: "click", k: "sort", say: "Sorting by price", set: { sorted: true } },
        { act: "read", say: "Reading the 3 cheapest", note: "Skyline 214 $189 · Bluebird 88 $204 · Pacifica 31 $221", check: 1 },
        { act: "file", name: "flights.csv", meta: "3 rows · CSV · Downloads › Agentic Browser", say: "Saving flights.csv to Downloads › Agentic Browser", check: 2 },
        { act: "review", ok: ["Nonstop JFK → SFO on " + FRI.long, "The 3 cheapest", "Saved as a CSV"] },
        { act: "answer", pill: "3 nonstop flights · flights.csv", flow: "/friday-flights", html: "The 3 cheapest nonstop flights from JFK to SFO on <b>" + FRI.long + "</b>: <b>Skyline 214</b> 7:05 → 10:31, <b>$189</b>; <b>Bluebird 88</b> 9:40 → 13:02, <b>$204</b>; <b>Pacifica 31</b> 6:15 → 9:48, <b>$221</b>. The cheaper Skyline 980 ($162) has a stop, so it's left out. Saved to flights.csv." }
      ]
    }
  };
  var ORDER = ["mug", "news", "flights"];

  // ── sounds (off until switched on; the app plays distinct chimes for done / needs you / error) ──
  var actx = null, soundOn = false;
  function chime(kind) {
    if (!soundOn) return;
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      var notes = kind === "done" ? [523.25, 659.25, 783.99] : kind === "ask" ? [880, 0, 880] : [392, 293.66];
      notes.forEach(function (f, i) {
        if (!f) return;
        var t = actx.currentTime + i * (kind === "done" ? 0.07 : 0.14), o = actx.createOscillator(), g = actx.createGain();
        o.type = "sine"; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.06, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
        o.connect(g).connect(actx.destination); o.start(t); o.stop(t + 1);
      });
    } catch (e) {}
  }

  // ─────────────────────────── the run preview ───────────────────────────
  function mountRun(host) {
    host.innerHTML =
      '<div class="abr" data-state="idle">' +
      '<div class="abr-top"><span class="abr-note">Scripted preview · three tasks · nothing here calls a model</span>' +
      '<button type="button" class="abr-mini" data-sound aria-pressed="false">' + ICON.bell + "<span>Sounds</span></button></div>" +
      '<div class="abr-win">' +
      '<div class="abr-tabs" role="presentation"><div class="abr-tabstrip"></div><span class="abr-newtab" aria-hidden="true">' + ICON.plus + "</span></div>" +
      '<div class="abr-bar"><span class="abr-nav">' + ICON.back + ICON.fwd + ICON.reload + '</span><div class="abr-url">' + ICON.search + '<span class="abr-urltext">New tab</span><span class="abr-ask">' + ICON.sparkle + "Ask</span></div>" +
      '<button type="button" class="abr-agent">' + ICON.sparkle + '<span>Agent</span></button><button type="button" class="abr-panelbtn" aria-label="Open the agent panel" title="Agent panel (Ctrl+Shift+A)">' + ICON.panel + "</button></div>" +
      '<div class="abr-stage">' +
      '<div class="abr-page"></div><div class="abr-tags" aria-hidden="true"></div><div class="abr-scan" aria-hidden="true"></div>' +
      '<div class="abr-cursor" aria-hidden="true"><svg viewBox="0 0 32 32"><path d="M6 3.5l19 11.2-8.4 1.9-4.2 7.9z" fill="currentColor" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg><span class="abr-cursor-tag">Agent</span></div>' +
      '<div class="abr-takeover" hidden><span>You have the page — the agent is paused.</span><button type="button" data-giveback>Give it back</button></div>' +
      '<div class="abr-console">' +
      '<div class="abr-msg" role="status" aria-live="polite"></div>' +
      '<div class="abr-queue" hidden></div>' +
      '<div class="abr-card" hidden></div>' +
      '<div class="abr-stopped" hidden></div>' +
      '<div class="abr-live" hidden>' +
      '<div class="abr-live-row"><span class="abr-dot"></span><span class="abr-now" role="status" aria-live="polite">Starting</span>' +
      '<span class="abr-meta"><span data-m="step">step 0</span><span data-m="time">0:00</span><span data-m="cost">$0.00</span></span>' +
      '<span class="abr-btns">' +
      '<button type="button" data-steer title="Tell it something (it reads it after its current action)" aria-label="Steer">' + ICON.chat + "</button>" +
      '<button type="button" data-more title="Give it more steps">+ Steps</button>' +
      '<button type="button" data-pause title="Pause" aria-label="Pause">' + ICON.pause + "</button>" +
      '<button type="button" data-take title="Take over the page">' + ICON.hand + "<span>Take over</span></button>" +
      '<button type="button" data-stop class="danger" title="Stop" aria-label="Stop">' + ICON.stop + "</button>" +
      '<button type="button" data-fold title="Fold into a pill" aria-label="Fold">' + ICON.fold + "</button></span></div>" +
      '<div class="abr-progress" title=""><i></i></div>' +
      '<div class="abr-stepsmenu" hidden><span>Give it more steps</span>' + ["+25", "+100", "+500", "+1,000", "+5,000", "No limit"].map(function (s) { return '<button type="button" data-add="' + s + '">' + s + "</button>"; }).join("") + "</div>" +
      '<form class="abr-steerbox" hidden><input type="text" placeholder="Tell it something — or Alt+Enter to queue a next task" aria-label="Message to the agent"><button type="submit">Send</button><button type="button" data-queue>Queue</button></form>' +
      "</div>" +
      '<form class="abr-cmd"><div class="abr-cmd-in"><input type="text" aria-label="Describe a task" placeholder="Describe a task — or pick one above. Type / for workflows"><div class="abr-slash" hidden></div></div>' +
      '<div class="abr-cmd-row"><div class="abr-seg" role="radiogroup" aria-label="Effort">' +
      '<button type="button" role="radio" data-effort="low" aria-checked="false" title="Quickest; no double-check">Fast</button>' +
      '<button type="button" role="radio" data-effort="medium" aria-checked="true" title="The answer is independently checked against every requirement">Verified</button>' +
      '<button type="button" role="radio" data-effort="high" aria-checked="false" title="Extended thinking, 2.5× step budget, verified">Max</button></div>' +
      '<button type="button" class="abr-chip" data-goal aria-pressed="false" title="No step limit; stops only when the goal is achieved and verified">' + ICON.target + "Goal</button>" +
      '<span class="abr-model" title="Auto picks the most capable model your key can use">Auto · Claude Sonnet 5.5</span>' +
      '<button type="submit" class="abr-send" aria-label="Run">' + ICON.send + "</button></div></form>" +
      '<button type="button" class="abr-pill" hidden></button>' +
      "</div>" +
      '<aside class="abr-drawer" aria-label="Agent panel" hidden><header><b>' + ICON.sparkle + 'Agent</b><button type="button" class="abr-mini" data-stepsview aria-pressed="false">Steps</button><button type="button" class="abr-x" data-closedrawer aria-label="Close the agent panel">' + ICON.x + "</button></header>" +
      '<div class="abr-log"><p class="abr-empty">The whole conversation lands here: your task, the plan, notes, your messages, the review and the answer. Switch on <b>Steps</b> to watch every action.</p></div></aside>' +
      "</div></div></div>";

    var R = qs(".abr", host), stage = qs(".abr-stage", R), pageEl = qs(".abr-page", R), tagsEl = qs(".abr-tags", R), cursor = qs(".abr-cursor", R);
    var live = qs(".abr-live", R), now = qs(".abr-now", R), card = qs(".abr-card", R), pill = qs(".abr-pill", R), cmd = qs(".abr-cmd", R), cmdIn = qs(".abr-cmd input", R);
    var msgEl = qs(".abr-msg", R), queueEl = qs(".abr-queue", R), stoppedEl = qs(".abr-stopped", R), drawer = qs(".abr-drawer", R), log = qs(".abr-log", R);
    var steerBox = qs(".abr-steerbox", R), stepsMenu = qs(".abr-stepsmenu", R), takeEl = qs(".abr-takeover", R), urlText = qs(".abr-urltext", R), strip = qs(".abr-tabstrip", R);
    var slash = qs(".abr-slash", R);

    var S = { gen: 0, running: false, paused: false, took: false, effort: "medium", goal: false, sc: null, key: "", idx: 0, step: 0, budget: 30, unlimited: false, t: 0, tok: { inp: 0, cr: 0, cw: 0, out: 0 }, done: [], tabs: [], page: "start", pstate: {}, steer: [], queue: [], gapSeen: false, flows: ["/news-brief"], files: [] };
    var STOP = {};

    // tabs
    function renderTabs() {
      strip.innerHTML = S.tabs.map(function (t, i) { var n = !t.shown; t.shown = true; return '<div class="abr-tab' + (t.on ? " on" : "") + (t.agent ? " agent" : "") + (n ? " new" : "") + '" style="--i:' + i + '"><span class="fav"></span><span class="tt">' + esc(t.title) + "</span>" + ICON.x + "</div>"; }).join("");
      strip.style.setProperty("--n", S.tabs.length);
    }
    function resetTabs() { S.tabs = [{ title: "What can I do for you?", on: true, home: true }]; renderTabs(); }
    function openTab(title, agent) { S.tabs.forEach(function (t) { t.on = false; }); S.tabs.push({ title: title, on: true, agent: agent }); renderTabs(); }
    function titleTab(title) { var t = S.tabs.filter(function (x) { return x.on; })[0]; if (t) { t.title = title; renderTabs(); } }

    // page
    function render(page, st) {
      var fresh = S.page !== page;
      S.page = page; if (st) S.pstate = st;
      pageEl.innerHTML = PAGES[page](S.pstate);
      if (fresh && pageEl.firstElementChild) pageEl.firstElementChild.classList.add("fresh");
      var n = 0;
      qsa("[data-k]", pageEl).forEach(function (el) { el.setAttribute("data-i", ++n); });
      if (page === "start") qsa("[data-task]", pageEl).forEach(function (b) { b.addEventListener("click", function () { if (!S.running) start(b.getAttribute("data-task")); }); });
    }
    function el(k) { return qs('[data-k="' + k + '"]', pageEl); }
    function center(node) {
      var a = stage.getBoundingClientRect(), b = node.getBoundingClientRect();
      return { x: b.left - a.left + Math.min(b.width * 0.5, 60), y: b.top - a.top + b.height * 0.55 };
    }

    // waits that respect Pause and Stop
    function wait(ms) {
      var g = S.gen;
      return new Promise(function (res, rej) {
        var left = REDUCE ? ms * 0.35 : ms, last = performance.now();
        (function tick() {
          if (S.gen !== g) return rej(STOP);
          var t = performance.now(); if (!S.paused) left -= t - last; last = t;
          if (left <= 0) res(); else setTimeout(tick, 30);
        })();
      });
    }
    function speed() { return S.effort === "low" ? 0.75 : S.effort === "high" ? 1.25 : 1; }

    function look() {
      // perception: index every visible interactive element, then act
      tagsEl.innerHTML = "";
      var a = stage.getBoundingClientRect();
      qsa("[data-i]", pageEl).forEach(function (n) {
        var b = n.getBoundingClientRect(); if (!b.width || b.top - a.top > a.height + 40) return;
        var t = document.createElement("span"); t.textContent = n.getAttribute("data-i");
        t.style.left = (b.left - a.left - 4) + "px"; t.style.top = (b.top - a.top - 8) + "px"; tagsEl.appendChild(t);
      });
      tagsEl.classList.remove("on"); void tagsEl.offsetWidth; tagsEl.classList.add("on");
      emit("look", { n: tagsEl.children.length });
    }
    function moveTo(node) {
      var c = center(node); cursor.classList.add("on");
      cursor.style.transform = "translate(" + c.x.toFixed(1) + "px," + c.y.toFixed(1) + "px)";
      return c;
    }
    function ripple(c) {
      var r = document.createElement("span"); r.className = "abr-ripple"; r.style.left = c.x + "px"; r.style.top = c.y + "px";
      stage.appendChild(r); setTimeout(function () { r.remove(); }, 900);
      var a = stage.getBoundingClientRect();
      emit("click", { x: c.x / a.width, y: c.y / a.height });
    }

    function meters() {
      var tot = S.tok.inp + S.tok.cr + S.tok.cw + S.tok.out;
      var cost = (S.tok.inp * PRICE.inp + S.tok.cr * PRICE.cr + S.tok.cw * PRICE.cw + S.tok.out * PRICE.out) / 1e6;
      qs('[data-m="step"]', R).textContent = "step " + S.step + (S.unlimited ? " · no limit" : " of " + S.budget);
      qs('[data-m="time"]', R).textContent = fmtClock(S.t);
      qs('[data-m="cost"]', R).textContent = "$" + cost.toFixed(2);
      var plan = S.sc ? S.sc.plan.length : 1, done = S.done.filter(Boolean).length;
      qs(".abr-progress i", R).style.transform = "scaleX(" + (S.sc ? Math.max(0.03, done / plan) : 0) + ")";
      qs(".abr-progress", R).title = done + " of " + plan + " plan items done";
      qs(".abr-more, [data-more]", R).classList.toggle("glow", !S.unlimited && S.budget - S.step <= 3);
      return { tot: tot, cost: cost };
    }
    function spend(extra) {
      S.step++;
      S.tok.inp += 650 + Math.random() * 300; S.tok.cr += 8000 + S.step * 1600; S.tok.cw += 1000 + Math.random() * 400; S.tok.out += 180 + Math.random() * 120 + (S.effort === "high" ? 520 : 0) + (extra || 0);
      S.t += (1.1 + Math.random() * 1.6) * speed();
      meters();
      emit("step", { n: S.step });
    }

    // transcript (agent panel)
    function logAdd(cls, html) {
      var empty = qs(".abr-empty", log); if (empty) empty.remove();
      var d = document.createElement("div"); d.className = "abr-e " + cls; d.innerHTML = html; log.appendChild(d); log.scrollTop = log.scrollHeight; return d;
    }
    function planHtml() {
      return '<div class="abr-plan-h"><b>Plan</b><span>' + S.done.filter(Boolean).length + "/" + S.sc.plan.length + "</span></div>" +
        S.sc.plan.map(function (p, i) { return '<div class="abr-pi' + (S.done[i] ? " done" : "") + '">' + (S.done[i] ? ICON.check : "<i></i>") + "<span>" + esc(p) + "</span></div>"; }).join("");
    }
    var planNode = null;
    function updatePlan() { if (planNode) planNode.innerHTML = planHtml(); meters(); }
    function toast(text, ms) {
      msgEl.textContent = text; msgEl.classList.add("on");
      clearTimeout(toast.t); toast.t = setTimeout(function () { msgEl.classList.remove("on"); }, ms || 3200);
    }

    function setState(s) { R.setAttribute("data-state", s); }

    // ── run one step ──
    async function doStep(st) {
      if (st.verifyOnly && S.effort === "low" && !S.goal) return;
      if (st.act === "think") {
        if (S.effort !== "high") return;
        now.textContent = "Thinking…"; logAdd("abr-act think", "<i>Thinking</i> " + esc(st.text)); await wait(1100); return;
      }
      if (st.act === "review") {
        if (S.effort === "low" && !S.goal) return;
        now.textContent = "Double-checking the answer…"; R.classList.add("reviewing"); emit("review");
        await wait(1500 * speed());
        R.classList.remove("reviewing");
        if (st.gap && !S.gapSeen) {
          S.gapSeen = true;
          logAdd("abr-rev gap", '<div class="h">' + ICON.gap + "Found gaps — continuing to fix them</div>" +
            st.gap.ok.map(function (x) { return '<div class="r ok">' + ICON.check + esc(x) + "</div>"; }).join("") +
            st.gap.miss.map(function (x) { return '<div class="r miss">' + ICON.xc + esc(x) + "</div>"; }).join("") + "<p>" + esc(st.gap.why) + "</p>");
          toast("The review sent it back: one requirement isn't shown yet. It keeps working.");
          emit("gap");
          return;
        }
        if (st.ok) {
          logAdd("abr-rev ok", '<div class="h">' + ICON.shield + "Verified — " + st.ok.length + " requirements met</div>" + st.ok.map(function (x) { return '<div class="r ok">' + ICON.check + esc(x) + "</div>"; }).join(""));
          emit("verified");
        }
        return;
      }
      if (st.act === "answer") return finish(st);

      spend(st.act === "multi" ? 900 : 0);
      now.textContent = st.say;
      logAdd("abr-act", "<i>" + st.act.replace("multi", "new_tab ×5 + extract_text").replace("nav", "navigate").replace("suggest", "pick suggestion").replace("read", "extract_text").replace("file", "save_file") + "</i> " + esc(st.say));
      var T = 520 / speed();

      if (st.act === "nav") {
        if (st.tab) openTab(st.title || st.url, true); else if (st.title) titleTab(st.title);
        urlText.textContent = st.url;
        if (st.slow) { render("skeleton"); now.textContent = "Page still loading — waiting for it, not reloading"; await wait(st.slow); now.textContent = st.say; }
        render(st.page, S.page === st.page ? S.pstate : Object.assign({}, S.pstate));
        emit("nav", { url: st.url });
        await wait(260); look(); await wait(T + 300);
      } else if (st.act === "type") {
        var f = el(st.k); look(); await wait(T * 0.8);
        ripple(moveTo(f)); await wait(T);
        f.classList.add("focus");
        for (var i = 1; i <= st.text.length; i++) { f.textContent = st.text.slice(0, i); emit("type"); await wait(REDUCE ? 10 : 70); }
        await wait(T * 0.5);
      } else if (st.act === "suggest") {
        var fld = el(st.k), list = fld.parentNode.querySelector(".pg-sugg");
        list.hidden = false; list.innerHTML = '<span class="pg-loading">Loading suggestions…</span>';
        await wait(800);
        list.innerHTML = st.items.map(function (x, i) { return '<span class="pg-opt' + (i === (st.hi != null ? st.hi : -1) ? " hi" : "") + '" data-k="opt' + i + '">' + esc(x) + "</span>"; }).join("");
        var n = qsa("[data-k]", pageEl).length; qsa(".pg-opt", list).forEach(function (o) { o.setAttribute("data-i", ++n); });
        look(); await wait(T);
        var opt = qs('[data-k="opt' + st.pick + '"]', list); ripple(moveTo(opt)); opt.classList.add("pick"); await wait(T);
        fld.textContent = st.value || st.items[st.pick]; fld.classList.remove("focus"); list.hidden = true;
        if (st.k === "from") S.pstate.from = fld.textContent; if (st.k === "to") S.pstate.to = fld.textContent;
        await wait(T * 0.4);
      } else if (st.act === "click") {
        var c = el(st.k); look(); await wait(T * 0.8);
        ripple(moveTo(c)); c.classList.add("press"); await wait(T);
        if (st.set) { Object.assign(S.pstate, st.set); render(S.page); }
        if (st.nav) {
          if (st.nav.tab) openTab(st.nav.tab, true);
          urlText.textContent = st.nav.url;
          if (st.nav.slow) { render("skeleton"); now.textContent = "Results still loading (2.1 s) — waiting for them, not reloading"; emit("slow"); await wait(st.nav.slow); }
          render(st.nav.page, S.pstate); emit("nav", { url: st.nav.url }); await wait(300); look();
        }
        await wait(T * 0.6);
      } else if (st.act === "read") {
        var sc = qs(".abr-scan", R); sc.classList.remove("on"); void sc.offsetWidth; sc.classList.add("on");
        await wait(1100);
        if (st.note) { logAdd("abr-note", "<i>save_note</i> " + esc(st.note)); }
      } else if (st.act === "multi") {
        for (var j = 0; j < st.n; j++) { openTab(NEWS[j][0], true); await wait(170); }
        var sc2 = qs(".abr-scan", R); sc2.classList.remove("on"); void sc2.offsetWidth; sc2.classList.add("on");
        await wait(900);
        S.tabs.forEach(function (t, i) { t.on = i === 1; }); renderTabs();
      } else if (st.act === "file") {
        S.files.push({ name: st.name, meta: st.meta });
        toast("Saved " + st.name + " to Downloads › Agentic Browser");
        await wait(900);
      }
      if (st.check != null) { S.done[st.check] = true; updatePlan(); emit("check", { i: st.check }); }
      await handleSteer();
    }

    async function handleSteer() {
      if (!S.steer.length) return;
      var m = S.steer.shift();
      m.node.querySelector(".st").textContent = "✓ Seen";
      await wait(400);
      var reply = /cheap|cheaper|price/i.test(m.text) ? "Got it — I'll double-check there isn't a cheaper option before I answer." :
        /stop|wait|hold/i.test(m.text) ? "Got it — I'll finish this action and hold there." :
          "Got it — I'll take that into account from the next step.";
      logAdd("abr-say", esc(reply));
      toast(reply, 3600);
      emit("seen");
    }

    async function runFrom() {
      var g = S.gen;
      try {
        var steps = S.sc.steps;
        for (; S.idx < steps.length; S.idx++) {
          if (!S.unlimited && S.step >= S.budget) { outOfSteps(); return; }
          await doStep(steps[S.idx]);
          if (S.gen !== g) return;
        }
      } catch (e) { if (e !== STOP) throw e; }
    }

    function start(key, text) {
      var sc = SC[key]; if (!sc) return;
      S.gen++; S.sc = sc; S.key = key; S.idx = 0; S.step = 0; S.t = 0; S.tok = { inp: 0, cr: 0, cw: 0, out: 0 }; S.done = []; S.gapSeen = false; S.steer = []; S.files = []; S.pstate = {};
      S.goal = qs("[data-goal]", R).getAttribute("aria-pressed") === "true";
      S.unlimited = S.goal; S.budget = S.effort === "low" ? 15 : S.effort === "high" ? 75 : 30;
      S.running = true; S.paused = false;
      setState("running"); R.classList.add("driving"); R.classList.remove("paused", "user");
      card.hidden = true; pill.hidden = true; stoppedEl.hidden = true; live.hidden = false; cmd.hidden = true; takeEl.hidden = true;
      qs("[data-pause]", R).innerHTML = ICON.pause; qs("[data-pause]", R).setAttribute("aria-label", "Pause");
      log.innerHTML = "";
      logAdd("abr-user", esc(text || sc.task) + '<span class="st">' + (S.effort === "low" ? "Fast" : S.effort === "high" ? "Max" : "Verified") + (S.goal ? " · Goal" : "") + "</span>");
      planNode = logAdd("abr-plan", ""); updatePlan();
      now.textContent = "Planning: " + sc.plan.length + " requirements";
      resetTabs(); titleTab("What can I do for you?");
      meters();
      emit("start", { task: key, effort: S.effort });
      setTimeout(function () { runFrom(); }, REDUCE ? 100 : 700);
    }

    function finish(st) {
      S.running = false; R.classList.remove("driving", "paused", "user", "reviewing"); setState("done");
      var m = meters(), verified = S.effort !== "low" || S.goal;
      var opened = S.tabs.filter(function (t) { return t.agent; }).length;
      // tidy tabs: close what it opened, go back to the tab it started in
      setTimeout(function () {
        if (S.running) return;
        resetTabs(); urlText.textContent = "New tab"; render("start", {}); cursor.classList.remove("on");
        if (opened) toast("Closed the " + (opened === 1 ? "tab" : opened + " tabs") + " it opened · back to the tab you started in", 3600);
      }, 900);
      live.hidden = true; steerBox.hidden = true; stepsMenu.hidden = true;
      var html = (S.effort === "low" && !S.goal && st.fast) ? st.fast : st.html;
      var tip = "Uncached input " + fmtTok(S.tok.inp) + " · cache reads " + fmtTok(S.tok.cr) + " · cache writes " + fmtTok(S.tok.cw) + " · output " + fmtTok(S.tok.out) + " — at Claude Sonnet 5.5 list prices";
      card.innerHTML = '<div class="abr-card-h">' + ICON.check + "<b>Done</b>" + (verified ? '<span class="abr-ver">' + ICON.shield + "Verified</span>" : '<span class="abr-ver fast">Fast · not double-checked</span>') +
        '<button type="button" data-cfold aria-label="Fold into a pill">' + ICON.fold + '</button><button type="button" data-cclose aria-label="Close">' + ICON.x + "</button></div>" +
        '<div class="abr-card-b">' + html + "</div>" +
        S.files.map(function (f) { return '<div class="abr-file">' + ICON.file + "<span><b>" + esc(f.name) + "</b><small>" + esc(f.meta) + '</small></span><button type="button" data-fileopen>Open</button><button type="button" data-fileopen>Show in folder</button></div>'; }).join("") +
        '<div class="abr-card-f"><span class="abr-cost" tabindex="0">' + S.step + " steps · " + fmtTime(S.t) + " · " + fmtTok(m.tot) + " tokens · $" + m.cost.toFixed(2) + '<span class="abr-tip" role="tooltip">' + esc(tip) + "</span></span>" +
        '<span class="abr-acts"><button type="button" data-ccopy>' + ICON.copy + 'Copy</button><button type="button" data-cflow="' + st.flow + '">' + ICON.flow + 'Save as workflow</button><button type="button" data-cagain>' + ICON.again + "Run again</button></span></div>" +
        '<form class="abr-follow"><input type="text" aria-label="Follow-up" placeholder="Ask a follow-up — it remembers this task"><button type="submit" aria-label="Send follow-up">' + ICON.send + "</button></form>";
      card.hidden = false; card.classList.remove("in"); void card.offsetWidth; card.classList.add("in");
      pill.innerHTML = ICON.check + "<span>" + esc(st.pill) + "</span>";
      logAdd("abr-ans", '<div class="h">' + ICON.check + "Done" + (verified ? " · Verified" : "") + "</div>" + html);
      chime("done");
      emit("done", { verified: verified, steps: S.step });
      bindCard(st);
      if (S.queue.length) setTimeout(nextQueued, 2400);
    }
    function bindCard(st) {
      qs("[data-cfold]", card).onclick = function () { fold(true); };
      qs("[data-cclose]", card).onclick = function () { card.hidden = true; cmd.hidden = false; setState("idle"); };
      qs("[data-ccopy]", card).onclick = function () {
        var t = qs(".abr-card-b", card).textContent; if (navigator.clipboard) navigator.clipboard.writeText(t).catch(function () {}); toast("Answer copied");
      };
      qs("[data-cflow]", card).onclick = function () {
        var f = this.getAttribute("data-cflow"); if (S.flows.indexOf(f) < 0) S.flows.push(f);
        toast("Saved as workflow " + f + " — run it by typing " + f + ", or schedule it hourly, daily or weekly.", 4200);
      };
      qs("[data-cagain]", card).onclick = function () { start(S.key); };
      qsa("[data-fileopen]", card).forEach(function (b) { b.onclick = function () { toast("In the app this opens the file (CSVs open straight in Excel)."); }; });
      qs(".abr-follow", card).onsubmit = function (e) {
        e.preventDefault(); var v = this.querySelector("input").value.trim(); if (!v) return;
        this.querySelector("input").value = "";
        if (/^(continue|keep going|yes)$/i.test(v)) { toast("“" + v + "” picks the finished task up again, in the same conversation."); return; }
        var k = match(v); if (k) start(k, v); else toast("The app answers follow-ups in the same conversation. This preview only runs its three tasks.", 4200);
      };
    }
    function fold(on) {
      if (on) { card.hidden = true; live.classList.add("folded"); pill.hidden = false; }
      else { pill.hidden = true; live.classList.remove("folded"); if (S.running) live.hidden = false; else card.hidden = false; }
    }
    pill.addEventListener("click", function () { fold(false); });

    function outOfSteps() {
      S.running = false; R.classList.remove("driving"); setState("stopped"); chime("err");
      stoppedEl.innerHTML = "<span>Out of steps at step " + S.step + '. Nothing is lost.</span><button type="button" data-cont>Continue (+30 steps)</button><button type="button" data-new>New task</button>';
      stoppedEl.hidden = false; live.hidden = true; bindStopped();
    }
    function stop() {
      if (!S.running) return;
      S.gen++; S.running = false; S.paused = false; R.classList.remove("driving", "paused", "user", "reviewing");
      setState("stopped"); live.hidden = true; steerBox.hidden = true; stepsMenu.hidden = true; takeEl.hidden = true;
      stoppedEl.innerHTML = "<span>Stopped at step " + S.step + '. Its plan, notes and tabs are kept.</span><button type="button" data-cont>Continue</button><button type="button" data-new>New task</button>';
      stoppedEl.hidden = false; bindStopped(); chime("err"); emit("stop");
      logAdd("abr-say muted", "Stopped by you at step " + S.step + ".");
    }
    function bindStopped() {
      qs("[data-cont]", stoppedEl).onclick = function () {
        if (/\+30/.test(this.textContent)) S.budget += 30;
        stoppedEl.hidden = true; live.hidden = false; S.running = true; S.gen++; setState("running"); R.classList.add("driving");
        now.textContent = "Continuing: " + S.sc.task; logAdd("abr-say muted", "Continuing from step " + S.step + " — same conversation, plan and notes.");
        emit("continue"); setTimeout(function () { runFrom(); }, 500);
      };
      qs("[data-new]", stoppedEl).onclick = function () { reset(); };
    }
    function reset() {
      S.gen++; S.running = false; S.paused = false; setState("idle"); R.classList.remove("driving", "paused", "user", "reviewing");
      live.hidden = true; card.hidden = true; pill.hidden = true; stoppedEl.hidden = true; takeEl.hidden = true; cmd.hidden = false;
      resetTabs(); urlText.textContent = "New tab"; render("start", {}); cursor.classList.remove("on");
    }

    // controls
    qs("[data-pause]", R).addEventListener("click", function () {
      if (!S.running) return;
      S.paused = !S.paused; S.took = false; takeEl.hidden = true; R.classList.toggle("paused", S.paused); R.classList.remove("user");
      this.innerHTML = S.paused ? ICON.play : ICON.pause; this.setAttribute("aria-label", S.paused ? "Resume" : "Pause");
      now.textContent = S.paused ? "Paused — Resume carries on from this step" : "Resuming";
      emit(S.paused ? "pause" : "resume");
    });
    qs("[data-take]", R).addEventListener("click", function () {
      if (!S.running) return;
      S.paused = true; S.took = true; takeEl.hidden = false; R.classList.add("user"); R.classList.remove("paused");
      now.textContent = "You have the page"; emit("pause");
    });
    qs("[data-giveback]", R).addEventListener("click", function () {
      S.paused = false; S.took = false; takeEl.hidden = true; R.classList.remove("user"); qs("[data-pause]", R).innerHTML = ICON.pause; now.textContent = "Back to the agent"; emit("resume");
    });
    qs("[data-stop]", R).addEventListener("click", stop);
    qs("[data-fold]", R).addEventListener("click", function () { live.hidden = true; pill.innerHTML = '<span class="abr-dot"></span><span>step ' + S.step + " · " + esc(now.textContent) + "</span>"; pill.hidden = false; });
    qs("[data-more]", R).addEventListener("click", function () { stepsMenu.hidden = !stepsMenu.hidden; steerBox.hidden = true; });
    qsa("[data-add]", R).forEach(function (b) {
      b.addEventListener("click", function () {
        var v = b.getAttribute("data-add");
        if (v === "No limit") S.unlimited = true; else S.budget += +v.replace(/[^0-9]/g, "");
        stepsMenu.hidden = true; meters(); toast(v === "No limit" ? "No step limit: it runs until it's done or you stop it." : v + " steps added.");
      });
    });
    qs("[data-steer]", R).addEventListener("click", function () { steerBox.hidden = !steerBox.hidden; stepsMenu.hidden = true; if (!steerBox.hidden) steerBox.querySelector("input").focus(); });
    function queueTask(v) {
      S.queue.push(v); renderQueue(); toast("Queued. It starts on its own when this task is done.");
    }
    function renderQueue() {
      queueEl.hidden = !S.queue.length;
      queueEl.innerHTML = S.queue.map(function (q, i) { return '<span class="abr-q"><b>Next</b>' + esc(q) + '<button type="button" data-unq="' + i + '" aria-label="Remove from the queue">' + ICON.x + "</button></span>"; }).join("");
      qsa("[data-unq]", queueEl).forEach(function (b) { b.onclick = function () { S.queue.splice(+b.getAttribute("data-unq"), 1); renderQueue(); }; });
    }
    function nextQueued() {
      if (S.running || !S.queue.length) return;
      var v = S.queue.shift(); renderQueue();
      var k = match(v); if (k) start(k, v); else toast("This preview runs its three tasks only — install the app to run “" + v + "”.", 4200);
    }
    steerBox.addEventListener("submit", function (e) {
      e.preventDefault(); var inp = steerBox.querySelector("input"), v = inp.value.trim(); if (!v) return; inp.value = "";
      var node = logAdd("abr-user steer", esc(v) + '<span class="st">Sent</span>');
      S.steer.push({ text: v, node: node }); toast("Sent — it reads this right after its current action.");
      emit("steer");
    });
    steerBox.querySelector("input").addEventListener("keydown", function (e) {
      if (e.key === "Enter" && e.altKey) { e.preventDefault(); var v = this.value.trim(); if (v) { this.value = ""; queueTask(v); } }
    });
    qs("[data-queue]", R).addEventListener("click", function () { var inp = steerBox.querySelector("input"), v = inp.value.trim(); if (v) { inp.value = ""; queueTask(v); } });

    function match(v) {
      if (/^\//.test(v)) { if (/mug/.test(v)) return "mug"; if (/news/.test(v)) return "news"; if (/fl/.test(v)) return "flights"; }
      for (var i = 0; i < ORDER.length; i++) if (SC[ORDER[i]].keys.test(v)) return ORDER[i];
      return null;
    }
    qsa("[data-effort]", R).forEach(function (b) {
      b.addEventListener("click", function () {
        S.effort = b.getAttribute("data-effort");
        qsa("[data-effort]", R).forEach(function (x) { x.setAttribute("aria-checked", x === b ? "true" : "false"); });
        emit("effort", { effort: S.effort });
      });
    });
    qs("[data-goal]", R).addEventListener("click", function () { var on = this.getAttribute("aria-pressed") !== "true"; this.setAttribute("aria-pressed", on); if (on) toast("Goal mode: no step limit, always verified, retries temporary errors."); });
    qs("[data-sound]", R).addEventListener("click", function () { soundOn = !soundOn; this.setAttribute("aria-pressed", soundOn); if (soundOn) chime("done"); });
    qs("[data-stepsview]", R).addEventListener("click", function () { var on = this.getAttribute("aria-pressed") !== "true"; this.setAttribute("aria-pressed", on); drawer.classList.toggle("steps", on); });
    function toggleDrawer(on) { drawer.hidden = !on; R.classList.toggle("drawer", on); qs(".abr-panelbtn", R).setAttribute("aria-expanded", on); }
    qs(".abr-panelbtn", R).addEventListener("click", function () { toggleDrawer(drawer.hidden); });
    qs("[data-closedrawer]", R).addEventListener("click", function () { toggleDrawer(false); });
    qs(".abr-agent", R).addEventListener("click", function () { if (S.running) { steerBox.hidden = false; steerBox.querySelector("input").focus(); } else { if (cmd.hidden) reset(); cmdIn.focus(); } });
    qs(".abr-ask", R).addEventListener("click", function () { if (!S.running) { cmdIn.value = "About this page: "; cmdIn.focus(); toast("Ask opens the agent with the current page as context."); } });

    cmd.addEventListener("submit", function (e) {
      e.preventDefault(); var v = cmdIn.value.trim(); slash.hidden = true;
      if (!v) { cmdIn.placeholder = "Pick a task above, or type one about the mug, the news or flights"; cmdIn.focus(); return; }
      var k = match(v); cmdIn.value = "";
      if (k) start(k, /^\//.test(v) ? SC[k].task : v);
      else toast("This preview runs three scripted tasks — try one of the tiles. The app runs anything you type.", 4200);
    });
    cmdIn.addEventListener("input", function () {
      if (/^\//.test(cmdIn.value)) {
        slash.hidden = false;
        slash.innerHTML = S.flows.map(function (f) { return '<button type="button" data-flow="' + f + '">' + ICON.flow + f + "</button>"; }).join("") + "<small>Your workflows · run one by name</small>";
        qsa("[data-flow]", slash).forEach(function (b) { b.onclick = function () { cmdIn.value = b.getAttribute("data-flow"); slash.hidden = true; cmd.requestSubmit ? cmd.requestSubmit() : cmd.dispatchEvent(new Event("submit")); }; });
      } else slash.hidden = true;
    });
    R.addEventListener("keydown", function (e) {
      if (e.key === "Escape") { if (!card.hidden) fold(true); else if (!drawer.hidden) toggleDrawer(false); else if (!live.hidden) { qs("[data-fold]", R).click(); } }
    });

    resetTabs(); render("start", {});
    var api = { start: start, stop: stop, reset: reset, focus: function () { if (cmd.hidden && !S.running) reset(); cmdIn.focus(); }, state: S, root: R };
    return api;
  }

  // ─────────────────────────── themes ───────────────────────────
  var THEMES = [
    ["aurora", "core", "Aurora", "Theme 1 · Original", "#0b0d14", "#181c29", "#7c5cff", ["#5b3bff", "#0ea5c6", "#c0268f"]],
    ["cobalt", "core", "Cobalt", "Theme 2 · Slate Blue", "#0e1014", "#1a1e26", "#3b82f6", ["#1e3a5f", "#1d4ed8", "#334155"]],
    ["obsidian", "core", "Obsidian", "Graphite · Default", "#0b0c0e", "#181b21", "#e4e7ec", ["#262c38", "#1b2028", "#333a47"]],
    ["executive", "core", "Boardroom", "Navy & Gold", "#0a0f18", "#182233", "#cfa861", ["#1a2b48", "#59451f", "#1e2e44"]],
    ["pine", "nature", "Pine Forest", "Evergreen Slate", "#0c0f0e", "#1a211e", "#2ea87e", ["#133a2c", "#1f6b50", "#1e2b26"]],
    ["ocean", "nature", "Deep Ocean", "Abyssal Teal", "#081014", "#15242d", "#22a6b8", ["#0f3b4a", "#17697a", "#162c36"]],
    ["desert", "nature", "Desert Dusk", "Canyon Terracotta", "#14100d", "#271e1a", "#d47452", ["#4f2718", "#7a3c25", "#33241d"]],
    ["sakura", "nature", "Sakura Mist", "Dusty Rose Dark", "#120f13", "#231d27", "#c97b96", ["#442433", "#69394d", "#2c2130"]],
    ["meadow", "nature", "Meadow", "Botanical Light", "#f3f7f4", "#e1ebe4", "#1f6f54", ["#b7d9c8", "#8fc9ad", "#d5e6dc"]],
    ["terminal", "tech", "Terminal", "Engineering Green", "#090c0a", "#161f19", "#22c55e", ["#103b20", "#166534", "#1a291f"]],
    ["cyber", "tech", "Silicon", "Gunmetal & Cyan", "#0a0e13", "#18202c", "#38bdf8", ["#0f3452", "#0369a1", "#1d2a3a"]],
    ["carbon", "tech", "Nordic Dev", "Arctic Steel", "#12161f", "#222938", "#81a1c1", ["#23334c", "#3b5478", "#252e40"]],
    ["sandstone", "editorial", "Sandstone", "Warm Bronze Dark", "#11100e", "#211e1a", "#d48954", ["#4a2c18", "#7c4a26", "#2e261f"]],
    ["daylight", "editorial", "Daylight", "Crisp Light", "#f6f7f9", "#e7ebf0", "#1f2937", ["#cbd5e1", "#93c5fd", "#e2e8f0"]],
    ["paper", "editorial", "Warm Paper", "Sepia Light", "#f6f2ea", "#e5dfd1", "#9a5b32", ["#e5d5bf", "#d8bfa0", "#ece2d2"]]
  ];
  AB.THEMES = THEMES;
  var LIGHT = { meadow: 1, daylight: 1, paper: 1 };
  function mountThemes(host) {
    var sectors = [["all", "All"], ["core", "Core"], ["nature", "Nature"], ["tech", "Tech"], ["editorial", "Light & Editorial"]];
    host.innerHTML = '<div class="abt"><div class="abt-filter" role="group" aria-label="Filter themes">' + sectors.map(function (s, i) { return '<button type="button" data-sector="' + s[0] + '" aria-pressed="' + (i === 0) + '">' + s[1] + "</button>"; }).join("") + "</div>" +
      '<div class="abt-body"><div class="abt-grid" role="radiogroup" aria-label="Theme">' + THEMES.map(function (t) {
        return '<button type="button" role="radio" class="abt-sw" data-theme="' + t[0] + '" data-sec="' + t[1] + '" aria-checked="' + (t[0] === "obsidian") + '" style="--bg:' + t[4] + ";--pn:" + t[5] + ";--ac:" + t[6] + ";--b1:" + t[7][0] + ";--b2:" + t[7][1] + '"><i></i><b>' + t[2] + "</b><small>" + t[3] + "</small></button>";
      }).join("") + "</div>" +
      '<div class="abt-prev" aria-live="polite"><div class="abt-blobs"><i></i><i></i><i></i></div><div class="abt-in"><div class="abt-orb">' + ICON.sparkle + '</div><small class="abt-greet">Good day</small><b class="abt-h">What can I do for you?</b>' +
      '<div class="abt-comp"><span>Describe a task — I\'ll open sites, click, type and research on my own.</span><div class="abt-row"><span class="abt-seg"><i>Fast</i><i class="on">Verified</i><i>Max</i></span><span class="abt-chip">Goal</span><span class="abt-send">' + ICON.send + '</span></div></div>' +
      '<div class="abt-tiles"><i>Brief me on the news</i><i>Compare products</i><i>Plan a trip</i></div></div><span class="abt-name"></span></div></div></div>';
    var prev = qs(".abt-prev", host), name = qs(".abt-name", host);
    function pick(id) {
      var t = THEMES.filter(function (x) { return x[0] === id; })[0]; if (!t) return;
      qsa(".abt-sw", host).forEach(function (b) { b.setAttribute("aria-checked", b.getAttribute("data-theme") === id); });
      prev.style.setProperty("--bg", t[4]); prev.style.setProperty("--pn", t[5]); prev.style.setProperty("--ac", t[6]);
      prev.style.setProperty("--b1", t[7][0]); prev.style.setProperty("--b2", t[7][1]); prev.style.setProperty("--b3", t[7][2]);
      prev.classList.toggle("light", !!LIGHT[id]);
      name.textContent = t[2] + " · " + t[3];
      dispatchEvent(new CustomEvent("ab:theme", { detail: { id: id, name: t[2], bg: t[4], panel: t[5], accent: t[6], blobs: t[7], light: !!LIGHT[id] } }));
    }
    qsa(".abt-sw", host).forEach(function (b) { b.addEventListener("click", function () { pick(b.getAttribute("data-theme")); }); });
    qsa("[data-sector]", host).forEach(function (b) {
      b.addEventListener("click", function () {
        var s = b.getAttribute("data-sector");
        qsa("[data-sector]", host).forEach(function (x) { x.setAttribute("aria-pressed", x === b); });
        qsa(".abt-sw", host).forEach(function (sw) { sw.hidden = s !== "all" && sw.getAttribute("data-sec") !== s; });
      });
    });
    pick("obsidian");
  }

  // ─────────────────────────── shortcuts ───────────────────────────
  var KEYS = [
    [["Ctrl", "K"], "The agent's box (command bar)", "k"], [["Ctrl", "Shift", "A"], "The agent panel", "a"], [["Esc"], "Fold or close the console", "escape"],
    [["Ctrl", "T"], "New tab", "t"], [["Ctrl", "W"], "Close tab", "w"], [["Ctrl", "L"], "Address bar", "l"], [["Ctrl", "Tab"], "Next tab", "tab"],
    [["Ctrl", "Shift", "L"], "All tabs", "l+s"], [["Alt", "Enter"], "Queue the next task", "enter+alt"], [["F11"], "Full screen", "f11"], [["F12"], "Page DevTools", "f12"]
  ];
  function mountKeys(host) {
    host.innerHTML = '<ul class="abk">' + KEYS.map(function (k) { return '<li data-key="' + k[2] + '">' + k[0].map(function (x) { return "<kbd>" + x + "</kbd>"; }).join('<span class="abk-plus">+</span>') + "<span>" + k[1] + "</span></li>"; }).join("") + "</ul>";
    addEventListener("keydown", function (e) {
      var key = e.key.toLowerCase(), id = key;
      if (key === "l" && e.shiftKey) id = "l+s"; if (key === "enter" && e.altKey) id = "enter+alt";
      var li = qs('[data-key="' + id + '"]', host); if (!li) return;
      li.classList.remove("hit"); void li.offsetWidth; li.classList.add("hit");
    });
  }

  // ─────────────────────────── updates ───────────────────────────
  function mountUpdate(host) {
    host.innerHTML = '<div class="abu"><div class="abu-bar"><span class="abu-dots"><i></i><i></i><i></i></span><span class="abu-url">' + ICON.search + 'news.example</span><button type="button" class="abu-btn">Update<b>2</b></button></div>' +
      '<div class="abu-card" hidden><b>Update ready</b><ul><li>Faster first step: the model is picked in the background at start-up</li><li>Learned website tips now expand on click in Settings → Memory</li></ul><div class="abu-acts"><button type="button" data-now>Update now</button><button type="button" data-later>Later</button></div></div>' +
      '<div class="abu-status" role="status" aria-live="polite">v0.5.37 · update available · 2</div><small class="abu-note">Illustration of the flow. Updates wait while the agent is running a task.</small></div>';
    var btn = qs(".abu-btn", host), c = qs(".abu-card", host), s = qs(".abu-status", host);
    btn.addEventListener("click", function () { c.hidden = !c.hidden; });
    qs("[data-later]", host).addEventListener("click", function () { c.hidden = true; s.textContent = "Later — the Update button stays in the toolbar"; });
    qs("[data-now]", host).addEventListener("click", function () {
      c.hidden = true; btn.disabled = true; btn.classList.add("busy");
      var seq = ["Downloading the new version (a few MB)…", "Checking it against the release's description…", "Restarting on the new version…", "What's new: 2 changes · up to date"];
      seq.forEach(function (t, i) { setTimeout(function () { s.textContent = t; if (i === seq.length - 1) { btn.hidden = true; host.classList.add("fresh"); } }, (REDUCE ? 300 : 1100) * i); });
    });
  }

  // ─────────────────────────── mount ───────────────────────────
  function boot() {
    var runs = qsa("[data-run]").map(mountRun);
    AB.demo = runs[0] || null;
    qsa("[data-themes]").forEach(mountThemes);
    qsa("[data-keys]").forEach(mountKeys);
    qsa("[data-update]").forEach(mountUpdate);
    // Ctrl+K anywhere: jump to the preview's command bar, as in the app
    addEventListener("keydown", function (e) {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === "k" && AB.demo) {
        e.preventDefault(); if (AB.scrollToEl) AB.scrollToEl(AB.demo.root.closest("section") || AB.demo.root); setTimeout(function () { AB.demo.focus(); }, 700);
      }
    });
    qsa("[data-start-task]").forEach(function (b) {
      b.addEventListener("click", function () { if (!AB.demo) return; var k = b.getAttribute("data-start-task"); setTimeout(function () { AB.demo.start(k); }, 900); });
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
})();
