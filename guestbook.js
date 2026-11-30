// Guest book.
//
// The book: a leather cover that swings open on its spine, then two-page spreads
// with one chicken per page, dated at the bottom. The last spread is the latest
// chicken on the left and a blank page to draw on at the right, with its
// buttons under it. The book opens straight to it.
//
// Page folding: grab a page anywhere and the paper point under your finger
// follows you. The fold is the line halfway between where that point started and
// where it is now (so a corner grab folds diagonally, an edge grab turns flat).
// The part past the fold is mirrored over, showing the page's other side; the
// page underneath shows through where it lifted. The paper can't tear off the
// spine, so the grab point stays within reach of both spine corners.
// Motion runs on springs: the page trails your finger slightly, keeps its
// momentum when thrown, and settles with a little give, so it feels like it has
// weight. Shadows under and on the fold deepen mid-turn and fade at the ends.
//
// Storage is a mockup: drawings are saved only in this browser (see flock.js).
(function () {
  var root = document.querySelector(".gb");
  var stage = document.querySelector("[data-gb]");
  var book = document.querySelector("[data-gb-book]");
  if (!root || !stage || !book) return;

  var intro = stage.querySelector("[data-gb-intro]");
  var countEl = stage.querySelector("[data-gb-count]");
  var openBtn = stage.querySelector("[data-gb-open]");
  var controls = stage.querySelector("[data-gb-controls]");
  var prevBtn = stage.querySelector("[data-gb-prev]");
  var nextBtn = stage.querySelector("[data-gb-next]");
  var closeBtn = stage.querySelector("[data-gb-close]");
  var whereEl = stage.querySelector("[data-gb-where]");
  var reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var COVER_RATIO = 1000 / 877;

  // ---------------------------------------------------------------- data
  // The flock (sample chickens plus saved ones) lives in flock.js, shared with
  // the chicken strip at the bottom of every page.

  var flock = window.GuestFlock;
  if (!flock) return;
  var INK = flock.INK;
  var entries = flock.all();
  var justAdded = -1;

  function updateCount() {
    var n = entries.length;
    if (countEl) countEl.textContent = "(" + n + (n === 1 ? " chicken" : " chickens") + " so far)";
  }
  updateCount();

  // ---------------------------------------------------------------- build the book

  function el(tag, cls, parent) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (parent) parent.appendChild(e);
    return e;
  }

  el("div", "gb-board", book);
  el("div", "gb-thick gb-thick--left", book);
  el("div", "gb-thick gb-thick--right", book);
  var pages = el("div", "gb-pages", book);
  var underL = el("div", "gb-slot gb-slot--left gb-under", pages);
  var underR = el("div", "gb-slot gb-slot--right gb-under", pages);
  var shadeL = el("div", "gb-shade gb-slot--left", pages);
  var shadeR = el("div", "gb-shade gb-slot--right", pages);
  shadeL.style.left = "0";
  shadeR.style.left = "var(--pw)";
  var shadeStripL = el("div", "gb-strip", shadeL);
  var shadeStripR = el("div", "gb-strip", shadeR);
  var slotL = el("div", "gb-slot gb-slot--left gb-static", pages);
  var slotR = el("div", "gb-slot gb-slot--right gb-static", pages);
  var flapWrap = el("div", "gb-flapwrap", pages);
  var flap = el("div", "gb-flap", flapWrap);
  var flapStrip = el("div", "gb-strip", flap);
  flapStrip.style.zIndex = "3";
  var cover = el("div", "gb-cover", book);
  var coverFront = el("div", "gb-cover-face gb-cover-front", cover);
  el("div", "gb-cover-face gb-cover-back", cover);
  coverFront.setAttribute("role", "button");
  coverFront.setAttribute("aria-label", "Open the guest book");

  // ---------------------------------------------------------------- pages

  var faceCache = {};
  function pad2(n) { return (n < 10 ? "0" : "") + n; }
  function niceDate(iso) {
    var d = new Date(iso + (iso.length === 10 ? "T12:00:00" : ""));
    if (isNaN(d)) return "";
    return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  }

  // Pages, in order: one drawing per page, oldest first, then your blank page.
  // The blank page must land on the right, so when the count would put it on the
  // left, a title page goes first. Spread k shows pages 2k (left) and 2k + 1 (right),
  // so the last spread is always the latest chicken next to your blank page.
  function pageList() {
    var list = entries.map(function (e, i) { return { kind: "drawing", i: i }; });
    list.push({ kind: "canvas" });
    if (list.length % 2) list.unshift({ kind: "title" });
    return list;
  }
  var pagesList = pageList();
  function lastSpread() { return pagesList.length / 2 - 1; }
  function pageFace(index) {
    var p = pagesList[index];
    return p ? face(p, index) : null;
  }
  function leftFace(k) { return pageFace(2 * k); }
  function rightFace(k) { return pageFace(2 * k + 1); }

  function face(p, index) {
    var key = p.kind + ":" + (p.i === undefined ? "" : p.i) + ":" + index;
    if (faceCache[key]) return faceCache[key];
    var side = index % 2 ? "right" : "left";
    var f = el("div", "gb-face gb-face--" + side + " gb-face--" + p.kind);

    if (p.kind === "drawing") {
      var e = entries[p.i];
      var num = el("span", "gb-num", f);
      num.textContent = "No. " + pad2(p.i + 1);
      var img = el("img", "gb-drawing", f);
      img.alt = "A chicken drawn by a visitor";
      img.src = e.img;
      img.draggable = false;
      var sig = el("p", "gb-sig", f);
      el("span", "gb-sig-date", sig).textContent = niceDate(e.date);
      if (p.i === justAdded) el("p", "gb-sig-thanks", f).textContent = "Welcome to the flock!";
    } else if (p.kind === "title") {
      var t = el("div", "gb-titlepage", f);
      el("p", "gb-titlepage-name", t).textContent = "The Flock";
      el("p", "gb-titlepage-sub", t).textContent = "chickens drawn by visitors";
    } else if (p.kind === "canvas") {
      buildCanvas(f);
      buildToolbar(f);
    }
    faceCache[key] = f;
    return f;
  }

  // ---------------------------------------------------------------- drawing

  var pen = { color: INK, size: 4 }; // the only pen
  var strokes = [];
  var canvas = null;
  var ctx = null;
  var hint = null;
  var submitBtn = null;
  var toolset = null;
  var toolsHome = null;
  var dock = document.createElement("div");
  dock.className = "gb-dock";
  dock.setAttribute("aria-label", "Drawing tools");
  stage.insertBefore(dock, controls);

  // Wide screens: the signing line sits on the blank page. Narrow screens: in a tray under the book.
  function placeToolset() {
    if (!toolset) return;
    var docked = narrow && isOpen && spread === lastSpread();
    if (docked && toolset.parentNode !== dock) dock.appendChild(toolset);
    if (!docked && toolsHome && toolset.parentNode !== toolsHome) toolsHome.appendChild(toolset);
    dock.classList.toggle("is-active", docked);
  }

  // Along the bottom of the blank page: add and clear.
  function buildToolbar(f) {
    var bar = el("div", "gb-toolbar", f);
    toolset = el("div", "gb-toolset", bar);
    toolsHome = bar;

    var act = el("div", "gb-actions", toolset);
    submitBtn = el("button", "gb-submit", act);
    submitBtn.type = "button";
    submitBtn.textContent = "Add to the flock";
    submitBtn.addEventListener("click", submit);
    var clear = el("button", "gb-tool", act);
    clear.type = "button";
    clear.textContent = "Clear";
    clear.addEventListener("click", function () { strokes = []; redraw(); });
  }

  // One pen: dark gray, one size. Undo is Cmd/Ctrl+Z while your page is open
  // (but not while typing in a field, where it undoes the typing instead).
  document.addEventListener("keydown", function (event) {
    if (!(event.metaKey || event.ctrlKey) || event.shiftKey || event.key.toLowerCase() !== "z") return;
    if (!isOpen || spread !== lastSpread() || !strokes.length) return;
    if (event.target && event.target.closest && event.target.closest("input, textarea, [contenteditable]")) return;
    event.preventDefault();
    strokes.pop();
    redraw();
  });

  function buildCanvas(f) {
    canvas = el("canvas", "gb-canvas", f);
    canvas.setAttribute("aria-label", "Drawing area");
    hint = el("div", "gb-canvas-hint", f);
    var undoKeys = /Mac|iPhone|iPad/.test(navigator.platform || "") ? "\u2318Z" : "Ctrl+Z";
    hint.innerHTML = "";
    el("span", "", hint).textContent = "draw your chicken here";
    el("small", "", hint).textContent = undoKeys + " to undo";
    ctx = canvas.getContext("2d");

    var current = null;
    function pos(event) {
      var r = canvas.getBoundingClientRect();
      return { x: ((event.clientX - r.left) / r.width) * canvas.width, y: ((event.clientY - r.top) / r.height) * canvas.height };
    }
    canvas.addEventListener("pointerdown", function (event) {
      if (event.button !== 0 && event.pointerType === "mouse") return;
      event.stopPropagation();
      try { canvas.setPointerCapture(event.pointerId); } catch (e) {}
      var scale = canvas.width / canvas.getBoundingClientRect().width;
      current = { color: pen.color, size: pen.size * scale, points: [pos(event)] };
      strokes.push(current);
      redraw();
    });
    canvas.addEventListener("pointermove", function (event) {
      if (!current) return;
      var events = event.getCoalescedEvents ? event.getCoalescedEvents() : [];
      if (!events.length) events = [event];
      events.forEach(function (e) { current.points.push(pos(e)); });
      redraw();
    });
    var stop = function () { current = null; };
    canvas.addEventListener("pointerup", stop);
    canvas.addEventListener("pointercancel", stop);
  }

  function sizeCanvas() {
    if (!canvas) return;
    var r = canvas.getBoundingClientRect();
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    // Measure without the transform of a turning page
    var w = Math.round(canvas.offsetWidth * dpr), h = Math.round(canvas.offsetHeight * dpr);
    if (!w || !h || (canvas.width === w && canvas.height === h)) return;
    var sx = w / (canvas.width || w), sy = h / (canvas.height || h);
    strokes.forEach(function (s) {
      s.size *= sx;
      s.points.forEach(function (p) { p.x *= sx; p.y *= sy; });
    });
    canvas.width = w;
    canvas.height = h;
    redraw();
    void r;
  }

  // Smooth strokes: curves through the midpoints between samples
  function redraw() {
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    strokes.forEach(function (s) {
      var p = s.points;
      ctx.strokeStyle = s.color;
      ctx.fillStyle = s.color;
      ctx.lineWidth = s.size;
      if (p.length === 1) {
        ctx.beginPath();
        ctx.arc(p[0].x, p[0].y, s.size / 2, 0, Math.PI * 2);
        ctx.fill();
        return;
      }
      ctx.beginPath();
      ctx.moveTo(p[0].x, p[0].y);
      for (var i = 1; i < p.length - 1; i++) {
        ctx.quadraticCurveTo(p[i].x, p[i].y, (p[i].x + p[i + 1].x) / 2, (p[i].y + p[i + 1].y) / 2);
      }
      ctx.lineTo(p[p.length - 1].x, p[p.length - 1].y);
      ctx.stroke();
    });
    if (hint) hint.classList.toggle("is-hidden", strokes.length > 0);
  }

  function submit() {
    if (!strokes.length) {
      submitBtn.classList.remove("is-nudging");
      void submitBtn.offsetWidth;
      submitBtn.classList.add("is-nudging");
      if (hint && hint.firstChild) hint.firstChild.textContent = "a chicken first, please";
      return;
    }
    // Export on a white page so the drawing reads anywhere it's shown later
    var out = document.createElement("canvas");
    out.width = canvas.width;
    out.height = canvas.height;
    var o = out.getContext("2d");
    o.drawImage(canvas, 0, 0);
    var entry = {
      date: new Date().toISOString().slice(0, 10),
      img: out.toDataURL("image/png")
    };
    flock.add(entry); // saves it and tells the chicken strip
    entries.push(entry);
    justAdded = entries.length - 1;

    // Fresh tools and canvas for the next chicken
    strokes = [];
    faceCache = {};
    if (toolset && toolset.parentNode) toolset.parentNode.removeChild(toolset);
    canvas = ctx = hint = null;
    toolset = toolsHome = null;
    pagesList = pageList();
    updateCount();
    showSpread(lastSpread()); // their chicken on the left, signed, and a fresh page beside it
    updateControls();
  }

  // ---------------------------------------------------------------- layout

  var bw = 0, bh = 0, pw = 0, ph = 0, ins = 0;
  var spread = 0; // which spread is showing
  var isOpen = false;
  var narrow = false;

  function layout() {
    var W = stage.clientWidth;
    narrow = W < 860;
    bw = narrow ? Math.min(420, Math.floor((W - 8) / 2)) : Math.round(Math.min(440, W * 0.31));
    bh = Math.round(bw / COVER_RATIO);
    ins = Math.max(5, Math.round(bw * 0.025));
    pw = bw - ins;
    ph = bh - ins * 2;
    [stage, book].forEach(function (n) {
      n.style.setProperty("--bw", bw + "px");
      n.style.setProperty("--bh", bh + "px");
      n.style.setProperty("--pw", pw + "px");
      n.style.setProperty("--ph", ph + "px");
      n.style.setProperty("--ins", ins + "px");
    });
    positionBook();
    sizeCanvas();
    placeToolset();
  }

  // The spine sits at the right when closed (cover on the right), centred when open.
  function positionBook() {
    var W = stage.clientWidth;
    var spineX;
    if (narrow) spineX = isOpen ? W / 2 : W / 2 - bw / 2;
    else spineX = isOpen ? W / 2 : W - bw - Math.max(0, (W - 1100) / 2);
    book.style.transform = "translateX(" + Math.round(spineX - bw) + "px)";
  }

  function mount(slot, f) {
    if (slot.firstChild === f && slot.childNodes.length === 1) return;
    while (slot.firstChild) slot.removeChild(slot.firstChild);
    if (f) slot.appendChild(f);
  }

  function showSpread(k) {
    spread = k;
    mount(slotL, leftFace(k));
    mount(slotR, rightFace(k));
    mount(underL, null);
    mount(underR, null);
    resetFold();
    sizeCanvas();
    updateControls();
    placeToolset();
  }

  function updateControls() {
    if (!prevBtn) return;
    prevBtn.disabled = spread <= 0;
    nextBtn.disabled = spread >= lastSpread();
    whereEl.textContent = spread >= lastSpread() ? "Your page" : "Page " + (spread + 1) + " of " + (lastSpread() + 1);
  }

  // ---------------------------------------------------------------- open and close

  var coverBusy = false;
  function openBook() {
    if (isOpen || coverBusy) return;
    isOpen = true;
    coverBusy = true;
    showSpread(lastSpread());
    root.classList.add("is-open");
    controls.hidden = false;
    positionBook();
    coverFront.setAttribute("aria-label", "Guest book cover");
    var done = function () {
      coverBusy = false;
      root.classList.add("is-settled");
      sizeCanvas();
    };
    if (reduceMotion) done();
    else setTimeout(done, 1250);
  }

  function closeBook() {
    if (!isOpen || coverBusy || turn) return;
    isOpen = false;
    coverBusy = true;
    root.classList.remove("is-settled");
    root.classList.remove("is-open");
    controls.hidden = true;
    positionBook();
    placeToolset();
    coverFront.setAttribute("aria-label", "Open the guest book");
    setTimeout(function () { coverBusy = false; }, reduceMotion ? 0 : 1250);
  }

  cover.addEventListener("click", function () { if (!isOpen) openBook(); });
  if (openBtn) openBtn.addEventListener("click", openBook);
  if (closeBtn) closeBtn.addEventListener("click", closeBook);
  if (prevBtn) prevBtn.addEventListener("click", function () { autoTurn(-1); });
  if (nextBtn) nextBtn.addEventListener("click", function () { autoTurn(1); });
  book.addEventListener("keydown", function (event) {
    if (event.target !== book) return;
    if (!isOpen && (event.key === "Enter" || event.key === " ")) { event.preventDefault(); openBook(); }
    if (isOpen && event.key === "ArrowLeft") { event.preventDefault(); autoTurn(-1); }
    if (isOpen && event.key === "ArrowRight") { event.preventDefault(); autoTurn(1); }
    if (isOpen && event.key === "Escape") closeBook();
  });

  // ---------------------------------------------------------------- folding

  // Coordinates: "outward" (u, v) per side. u is the distance from the spine
  // out toward that page's outer edge, v is down from the top of the page.
  // s = +1 turns the right page (forward), s = -1 the left page (backward).
  var turn = null;

  function canTurn(s) {
    if (!isOpen || coverBusy) return false;
    return s > 0 ? spread < lastSpread() : spread > 0;
  }

  function beginTurn(s, G, mode) {
    turn = {
      s: s, G: G, P: { u: G.u, v: G.v }, V: { u: 0, v: 0 }, T: { u: G.u, v: G.v }, mode: mode, commit: false, grab: null,
      // While peeling on hover: the lift is an offset from the grab point, and the
      // grab point itself glides along the edge after the cursor.
      Gt: { u: G.u, v: G.v }, O: { u: 0, v: 0 }, OV: { u: 0, v: 0 }, TO: { u: 0, v: 0 }
    };
    var under = s > 0 ? underR : underL;
    mount(under, s > 0 ? rightFace(spread + 1) : leftFace(spread - 1));
    mount(flap, s > 0 ? leftFace(spread + 1) : rightFace(spread - 1));
    flap.appendChild(flapStrip);
    flap.style.visibility = "visible";
    startLoop();
  }

  function finishTurn() {
    var s = turn.s;
    var commit = turn.commit;
    turn = null;
    if (commit) showSpread(spread + s);
    else {
      mount(underL, null);
      mount(underR, null);
      resetFold();
    }
  }

  function resetFold() {
    [slotL, slotR].forEach(function (slot) { slot.style.clipPath = ""; });
    flap.style.visibility = "hidden";
    flap.style.clipPath = "";
    while (flap.firstChild && flap.firstChild !== flapStrip) flap.removeChild(flap.firstChild);
    if (flap.lastChild !== flapStrip) flap.appendChild(flapStrip);
    flapWrap.style.filter = "";
    shadeL.style.clipPath = shadeR.style.clipPath = "polygon(0 0, 0 0, 0 0)";
  }
  resetFold();

  // Keep the paper attached: the grabbed point can't get farther from either
  // spine corner than it started.
  function clampToSpine(P, G) {
    var S = [{ u: 0, v: 0 }, { u: 0, v: ph }];
    for (var pass = 0; pass < 3; pass++) {
      S.forEach(function (c) {
        var r = Math.hypot(G.u - c.u, G.v - c.v);
        var du = P.u - c.u, dv = P.v - c.v;
        var d = Math.hypot(du, dv);
        if (d > r && d > 0) {
          P.u = c.u + (du * r) / d;
          P.v = c.v + (dv * r) / d;
        }
      });
    }
    return P;
  }

  // Cut a polygon by the line f(X) = (X - M)·n, keeping f <= 0 (keep = -1) or f >= 0 (keep = +1)
  function cut(poly, M, n, keep) {
    var out = [];
    for (var i = 0; i < poly.length; i++) {
      var a = poly[i], b = poly[(i + 1) % poly.length];
      var fa = keep * ((a.u - M.u) * n.u + (a.v - M.v) * n.v);
      var fb = keep * ((b.u - M.u) * n.u + (b.v - M.v) * n.v);
      if (fa >= 0) out.push(a);
      if ((fa >= 0) !== (fb >= 0)) {
        var t = fa / (fa - fb);
        out.push({ u: a.u + (b.u - a.u) * t, v: a.v + (b.v - a.v) * t });
      }
    }
    return out;
  }

  function polygon(points, toLocal) {
    if (points.length < 3) return "polygon(0 0, 0 0, 0 0)";
    return "polygon(" + points.map(function (p) {
      var q = toLocal(p);
      return q.x.toFixed(2) + "px " + q.y.toFixed(2) + "px";
    }).join(", ") + ")";
  }

  function render() {
    if (!turn) return;
    var s = turn.s, G = turn.G, P = turn.P;
    var du = G.u - P.u, dv = G.v - P.v;
    var len = Math.hypot(du, dv);
    var front = s > 0 ? slotR : slotL;
    var shade = s > 0 ? shadeR : shadeL;
    var strip = s > 0 ? shadeStripR : shadeStripL;
    if (len < 0.5) {
      front.style.clipPath = "";
      flap.style.visibility = "hidden";
      shade.style.clipPath = "polygon(0 0, 0 0, 0 0)";
      return;
    }
    flap.style.visibility = "visible";
    var n = { u: du / len, v: dv / len }; // points toward the grabbed side
    var M = { u: (G.u + P.u) / 2, v: (G.v + P.v) / 2 };
    var rect = [{ u: 0, v: 0 }, { u: pw, v: 0 }, { u: pw, v: ph }, { u: 0, v: ph }];
    var stays = cut(rect, M, n, -1); // still lying flat, spine side of the fold
    var lifts = cut(rect, M, n, 1); // lifted and mirrored over

    // Local coordinates: a slot on side s, and the flap (laid out as a page on the other side)
    var slotLocal = function (p) { return { x: s > 0 ? p.u : pw - p.u, y: p.v }; };
    var flapLocal = function (p) { return { x: s > 0 ? pw - p.u : p.u, y: p.v }; };

    front.style.clipPath = polygon(stays, slotLocal);
    shade.style.clipPath = polygon(lifts, slotLocal);
    flap.style.clipPath = polygon(lifts, flapLocal);

    // Flap transform: flap-local point -> paper point (u, v) -> mirrored over the fold -> page area
    var reflect = function (p) {
      var f = (p.u - M.u) * n.u + (p.v - M.v) * n.v;
      return { u: p.u - 2 * f * n.u, v: p.v - 2 * f * n.v };
    };
    var toArea = function (p) { return { x: pw + s * p.u, y: p.v }; };
    var map = function (x, y) { return toArea(reflect({ u: s > 0 ? pw - x : x, v: y })); };
    var o = map(0, 0), ax = map(1, 0), ay = map(0, 1);
    flap.style.transform =
      "matrix(" + [ax.x - o.x, ax.y - o.y, ay.x - o.x, ay.y - o.y, o.x, o.y].map(function (k) { return k.toFixed(5); }).join(",") + ")";

    // How far through the turn: 0 flat, 1 fully over. Shadows peak in the middle.
    var progress = Math.max(0, Math.min(1, (G.u - P.u) / (2 * G.u)));
    var depth = Math.sin(Math.PI * Math.min(1, progress * 1.15));
    // Even a small peel should read as rolled paper, not a flat crease
    depth = Math.max(depth, Math.min(1, len / 60) * 0.6);
    var span = Math.min(len, 2 * G.u);

    // Shadow cast on the page underneath, just past the fold
    var shadowW = Math.max(12, Math.min(70, span * 0.35));
    var Ml = slotLocal(M);
    var nl = { x: s > 0 ? n.u : -n.u, y: n.v };
    strip.style.width = shadowW + "px";
    strip.style.transform =
      "translate(" + Ml.x.toFixed(2) + "px," + Ml.y.toFixed(2) + "px) rotate(" + Math.atan2(nl.y, nl.x).toFixed(4) + "rad) translateY(-50%)";
    strip.style.background =
      "linear-gradient(to right, rgba(40,25,10," + (0.38 * depth).toFixed(3) + "), rgba(40,25,10," + (0.12 * depth).toFixed(3) + ") 35%, rgba(40,25,10,0))";

    // Shading on the lifted flap: dark in the crease, a soft highlight on the curl
    var curlW = Math.max(20, Math.min(150, span * 0.6));
    var Mf = flapLocal(M);
    var nf = { x: s > 0 ? -n.u : n.u, y: n.v };
    flapStrip.style.width = curlW + "px";
    flapStrip.style.transform =
      "translate(" + Mf.x.toFixed(2) + "px," + Mf.y.toFixed(2) + "px) rotate(" + Math.atan2(nf.y, nf.x).toFixed(4) + "rad) translateY(-50%)";
    flapStrip.style.background =
      "linear-gradient(to right, rgba(60,40,20," + (0.28 * depth).toFixed(3) + "), rgba(255,255,255," + (0.35 * depth).toFixed(3) + ") 22%, rgba(255,255,255,0) 55%, rgba(60,40,20," + (0.08 * depth).toFixed(3) + "))";

    // The lifted page casts a soft shadow over whatever is under it
    flapWrap.style.filter = "drop-shadow(0 0 " + (4 + 10 * depth).toFixed(1) + "px rgba(40,25,10," + (0.28 * depth).toFixed(3) + "))";
  }

  // ---------------------------------------------------------------- physics

  var looping = false;
  var last = 0;
  function startLoop() {
    if (looping) return;
    looping = true;
    last = performance.now();
    requestAnimationFrame(step);
  }

  function step(now) {
    if (!turn) { looping = false; return; }
    var dt = Math.min((now - last) / 1000, 1 / 30);
    last = now;
    // Spring settings per mode: dragging follows closely, letting go settles softly
    var k, c;
    if (turn.mode === "drag") { k = 900; c = 50; }
    else if (turn.mode === "peek") { k = 420; c = 34; }
    else if (turn.mode === "auto") { k = 150; c = 21; }
    else { k = 190; c = 23; }
    // A few small steps per frame keep the springs steady
    var sub = 4, h = dt / sub;
    if (turn.mode === "peek") {
      var glide = 1 - Math.exp(-dt / 0.07);
      turn.G.u += (turn.Gt.u - turn.G.u) * glide;
      turn.G.v += (turn.Gt.v - turn.G.v) * glide;
      for (var j = 0; j < sub; j++) {
        turn.OV.u += (k * (turn.TO.u - turn.O.u) - c * turn.OV.u) * h;
        turn.OV.v += (k * (turn.TO.v - turn.O.v) - c * turn.OV.v) * h;
        turn.O.u += turn.OV.u * h;
        turn.O.v += turn.OV.v * h;
      }
      turn.P = clampToSpine({ u: turn.G.u + turn.O.u, v: turn.G.v + turn.O.v }, turn.G);
      turn.V = { u: turn.OV.u, v: turn.OV.v };
      render();
      requestAnimationFrame(step);
      return;
    }
    for (var i = 0; i < sub; i++) {
      var au = k * (turn.T.u - turn.P.u) - c * turn.V.u;
      var av = k * (turn.T.v - turn.P.v) - c * turn.V.v;
      turn.V.u += au * h;
      turn.V.v += av * h;
      turn.P.u += turn.V.u * h;
      turn.P.v += turn.V.v * h;
      clampToSpine(turn.P, turn.G);
    }
    render();

    if (turn.mode === "release" || turn.mode === "auto") {
      var gap = Math.hypot(turn.T.u - turn.P.u, turn.T.v - turn.P.v);
      var speed = Math.hypot(turn.V.u, turn.V.v);
      if (gap < 0.6 && speed < 25) {
        finishTurn();
        looping = false;
        return;
      }
    }
    requestAnimationFrame(step);
  }

  function letGo(commit) {
    if (!turn) return;
    turn.commit = commit;
    turn.mode = "release";
    turn.T = commit ? { u: -turn.G.u, v: turn.G.v } : { u: turn.G.u, v: turn.G.v };
    if (reduceMotion) { turn.P = { u: turn.T.u, v: turn.T.v }; render(); finishTurn(); }
  }

  // Click, button or arrow key: turn the page on its own, with a little lift.
  function autoTurn(s) {
    if (turn) {
      if (turn.mode === "peek" && turn.s === s) { letGo(true); turn.mode = "auto"; }
      return;
    }
    if (!canTurn(s)) return;
    if (reduceMotion) { showSpread(spread + s); return; }
    // Lift from near the bottom corner with an upward flick, so it curls diagonally
    var G = { u: pw, v: ph * 0.96 };
    beginTurn(s, G, "auto");
    turn.commit = true;
    turn.T = { u: -G.u, v: G.v };
    turn.V = { u: -pw * 2.2, v: -ph * 2.4 };
  }

  // ---------------------------------------------------------------- pointer

  function sideAndPoint(event) {
    var r = pages.getBoundingClientRect();
    var x = event.clientX - r.left, y = event.clientY - r.top;
    var s = x >= pw ? 1 : -1;
    return { s: s, u: s * (x - pw), v: y };
  }

  function interactive(target) {
    return target && target.closest && target.closest("button, input, canvas, a, [contenteditable]");
  }

  var press = null;

  pages.addEventListener("pointerdown", function (event) {
    if (!isOpen || coverBusy) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    if (interactive(event.target)) return;
    var at = sideAndPoint(event);
    if (!canTurn(at.s)) return;
    if (turn && turn.mode !== "peek") return;
    press = { id: event.pointerId, s: at.s, x: event.clientX, y: event.clientY, at: at, started: false };
    try { pages.setPointerCapture(event.pointerId); } catch (e) {}
    event.preventDefault();
  });

  pages.addEventListener("pointermove", function (event) {
    if (press && event.pointerId === press.id) {
      var moved = Math.hypot(event.clientX - press.x, event.clientY - press.y);
      var at = sideAndPoint(event);
      var p = { u: press.s === at.s ? at.u : -at.u, v: at.v };
      if (!press.started && moved > 4) {
        press.started = true;
        pages.classList.add("is-dragging");
        if (turn && turn.mode === "peek" && turn.s === press.s) {
          // Pick up the peeled edge where it is
          turn.mode = "drag";
          turn.V = { u: turn.OV.u, v: turn.OV.v };
          turn.grab = { u: turn.P.u - press.at.u, v: turn.P.v - press.at.v };
        } else {
          if (turn) return;
          var G = { u: Math.max(press.at.u, pw * 0.2), v: Math.max(0, Math.min(ph, press.at.v)) };
          beginTurn(press.s, G, "drag");
          turn.grab = { u: G.u - press.at.u, v: G.v - press.at.v };
        }
      }
      if (press.started && turn) {
        // Pointer position on the turning side (it may have crossed the spine)
        var r = pages.getBoundingClientRect();
        var x = event.clientX - r.left;
        var u = turn.s * (x - pw);
        turn.T = clampToSpine({ u: u + turn.grab.u, v: event.clientY - r.top + turn.grab.v }, turn.G);
        // Track recent velocity for throws
        var t = performance.now();
        if (press.lastT) {
          var dtt = Math.max(1, t - press.lastT);
          press.vu = 0.7 * (press.vu || 0) + 0.3 * ((u - press.lastU) / dtt);
        }
        press.lastT = t;
        press.lastU = u;
      }
      void p;
      return;
    }
    hoverPeek(event);
  });

  function endPress(event) {
    if (!press || event.pointerId !== press.id) return;
    var p = press;
    press = null;
    pages.classList.remove("is-dragging");
    if (!p.started) {
      // A click on a page turns it
      if (turn && turn.mode === "peek") { letGo(true); turn.mode = "auto"; turn.V = { u: -pw * 2, v: -ph * 0.6 }; return; }
      autoTurn(p.s);
      return;
    }
    if (!turn) return;
    var fling = (p.vu || 0) * 1000; // px/s, negative = toward the spine
    var commit = turn.P.u < 0 || (fling < -500 && turn.P.u < turn.G.u * 0.95);
    if (fling > 500) commit = false;
    letGo(commit);
    turn.V.u += Math.max(-2500, Math.min(2500, fling)) * 0.3;
  }
  pages.addEventListener("pointerup", endPress);
  pages.addEventListener("pointercancel", endPress);

  // Hovering anywhere along a page's outer edge peels that spot up under the
  // cursor: straight up in the middle, curling diagonally near the corners. The
  // lift deepens as the cursor moves in, and press-and-drag picks it up from there.
  function hoverPeek(event) {
    if (!isOpen || coverBusy || press || event.pointerType !== "mouse") return;
    var at = sideAndPoint(event);
    var zone = Math.max(30, pw * 0.11);
    var onEdge = at.u > pw - zone && at.u <= pw + 4 && at.v >= -4 && at.v <= ph + 4 &&
      canTurn(at.s) && !interactive(event.target);
    pages.classList.toggle("is-grabbable", !!onEdge);

    if (!onEdge) {
      if (turn && turn.mode === "peek") letGo(false);
      return;
    }
    if (turn && turn.s !== at.s) {
      if (turn.mode === "peek") letGo(false);
      return;
    }
    if (turn && turn.mode === "release" && !turn.commit) {
      // Catch a page that's still settling back down
      turn.mode = "peek";
      turn.O = { u: turn.P.u - turn.G.u, v: turn.P.v - turn.G.v };
      turn.OV = { u: turn.V.u, v: turn.V.v };
      turn.Gt = { u: turn.G.u, v: turn.G.v };
    }
    if (!turn) beginTurn(at.s, { u: pw, v: Math.max(0, Math.min(ph, at.v)) }, "peek");
    if (turn.mode !== "peek") return;

    // Near a corner, hold the corner itself; elsewhere, the spot by the cursor
    var corner = zone * 1.3;
    var v = at.v < corner ? 0 : at.v > ph - corner ? ph : at.v;
    turn.Gt = { u: pw, v: v };
    var lift = Math.max(zone * 1.15, pw - at.u + zone * 0.8);
    var towardMiddle = (v - ph / 2) / (ph / 2); // -1 at the top, 1 at the bottom
    turn.TO = { u: -lift, v: -towardMiddle * lift * 0.75 };
  }
  pages.addEventListener("pointerleave", function () {
    pages.classList.remove("is-grabbable");
    if (turn && turn.mode === "peek" && !press) letGo(false);
  });

  // ---------------------------------------------------------------- go

  window.addEventListener("resize", function () {
    layout();
    if (turn) render();
  });
  layout();
  showSpread(lastSpread());
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(layout);
})();
