// Section dial: a column of separate ticks down the left edge.
// - Every tick's length is redrawn each frame from how close it is to a focus
//   point, so the ticks around it swell out in a smooth wave.
// - The focus follows how far you've scrolled, or the pointer while it's over
//   the dial, and glides to its new spot rather than jumping.
// - Each section gets the tick nearest to where it sits in the page, a little
//   longer and darker, with its name beside it. Click a name to jump there.
(function () {
  var rail = document.querySelector("[data-rail]");
  var sections = Array.prototype.slice.call(document.querySelectorAll("[data-section]"));
  if (!rail || !sections.length) return;

  var reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var GAP = 7; // px between ticks
  var BASE = 8; // resting tick length, px
  var SECTION = 14; // resting length of a section tick
  var SWELL = 32; // extra length at the centre of the wave
  var SPREAD = 40; // how far the wave reaches, px

  var ticks = [];
  var sectionTick = []; // tick index for each section
  var links = sections.map(function (section) {
    var a = document.createElement("a");
    a.href = "#" + section.id;
    a.textContent = section.getAttribute("data-section");
    rail.appendChild(a);
    return a;
  });

  var height = 0;
  var focus = 0; // current focus, px down the dial
  var target = 0; // where the focus is heading
  var hoverY = null;
  var active = -1;

  function build() {
    ticks.forEach(function (t) { t.remove(); });
    ticks = [];
    height = rail.clientHeight;
    var count = Math.floor(height / GAP) + 1;
    for (var i = 0; i < count; i++) {
      var t = document.createElement("span");
      t.className = "rail-tick";
      t.style.top = i * GAP + "px";
      t.setAttribute("aria-hidden", "true");
      rail.insertBefore(t, rail.firstChild);
      ticks.push(t);
    }
    placeSections();
  }

  // Put each section on the tick nearest to where it sits in the page.
  function placeSections() {
    var total = Math.max(document.documentElement.scrollHeight - window.innerHeight, 1);
    ticks.forEach(function (t) { t.classList.remove("is-section"); });
    sectionTick = [];
    sections.forEach(function (section, i) {
      var top = section.getBoundingClientRect().top + window.scrollY - window.innerHeight * 0.3;
      var at = Math.max(0, Math.min(1, top / total));
      var index = Math.round((at * height) / GAP);
      index = Math.min(ticks.length - 1, Math.max(0, index));
      // Keep sections at least three ticks apart so their names don't collide.
      if (i > 0 && index < sectionTick[i - 1] + 3) index = Math.min(ticks.length - 1, sectionTick[i - 1] + 3);
      sectionTick.push(index);
      ticks[index].classList.add("is-section");
      links[i].style.top = index * GAP + "px";
    });
    active = -1;
    updateActive();
    draw();
    target = scrollFocus();
    if (reduceMotion) focus = target;
  }

  function scrollFocus() {
    var total = Math.max(document.documentElement.scrollHeight - window.innerHeight, 1);
    return Math.max(0, Math.min(1, window.scrollY / total)) * height;
  }

  function updateActive() {
    var current = -1;
    sections.forEach(function (section, i) {
      if (section.getBoundingClientRect().top < window.innerHeight * 0.3) current = i;
    });
    if (current === active) return;
    active = current;
    links.forEach(function (link, i) {
      link.classList.toggle("is-active", i === active);
      if (i === active) link.setAttribute("aria-current", "true");
      else link.removeAttribute("aria-current");
    });
    sectionTick.forEach(function (index, i) {
      ticks[index].classList.toggle("is-active", i === active);
    });
  }

  function draw() {
    for (var i = 0; i < ticks.length; i++) {
      var d = (i * GAP - focus) / SPREAD;
      var swell = SWELL * Math.exp(-d * d);
      var rest = ticks[i].classList.contains("is-section") ? SECTION : BASE;
      ticks[i].style.width = (rest + swell).toFixed(1) + "px";
      ticks[i].style.setProperty("--k", (swell / SWELL).toFixed(3)); // darkens with the swell
    }
    // Names slide out a little when the wave passes their tick.
    links.forEach(function (link, i) {
      var d = (sectionTick[i] * GAP - focus) / SPREAD;
      var swell = SWELL * Math.exp(-d * d);
      link.style.left = (SECTION + swell + 10).toFixed(1) + "px";
    });
  }

  var last = performance.now();
  function frame(now) {
    var dt = Math.min(now - last, 50);
    last = now;
    target = hoverY !== null ? hoverY : scrollFocus();
    var gap = target - focus;
    if (Math.abs(gap) > 0.1) {
      focus += reduceMotion ? gap : gap * (1 - Math.exp(-dt / 90));
      draw();
    }
    requestAnimationFrame(frame);
  }

  rail.addEventListener("pointermove", function (event) {
    hoverY = Math.max(0, Math.min(height, event.clientY - rail.getBoundingClientRect().top));
  });
  rail.addEventListener("pointerleave", function () { hoverY = null; });
  window.addEventListener("scroll", updateActive, { passive: true });
  window.addEventListener("resize", build);
  window.addEventListener("load", placeSections);

  build();
  focus = target;
  draw();
  updateActive();
  requestAnimationFrame(frame);
})();

// Before/after compare sliders: the range input sets where the top layer is cut.
(function () {
  var sliders = document.querySelectorAll("[data-compare]");
  Array.prototype.forEach.call(sliders, function (box) {
    var input = box.querySelector("input[type=range]");
    if (!input) return;
    var set = function () { box.style.setProperty("--pos", input.value + "%"); };
    input.addEventListener("input", set);
    set();
  });
})();


// Component viewers, driven by components.js (built by tools/build-components.mjs).
//
// On the page, each card is one line:
//   <button class="case-demo" type="button" data-component="parlayplay/player-card"
//           data-title="Player card" data-desc="What it does."></button>
// The card shows the component and quietly steps through its variants in the
// site's current theme. It pauses while hovered or focused, while offscreen, and
// never moves with reduced motion turned on.
//
// Clicking a card opens a small Figma window: the instance on a canvas, and a
// Design panel with one dropdown per property (Theme first), plus every variant
// by its Figma name. Picking a combination that doesn't exist lands on the
// closest one, keeping the theme. The window also steps through variants until
// you touch anything. A Prototype tab shows the folder's video, if it has one.
(function () {
  var cards = Array.prototype.slice.call(document.querySelectorAll("[data-component]"));
  var data = window.COMPONENTS;
  if (!cards.length || !data) return;

  var CYCLE_MS = 2500;
  var FADE_MS = 320;
  var reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Manifest paths are relative to the site root, where components.js lives.
  var manifestScript = document.querySelector('script[src*="components.js"]');
  var base = manifestScript ? new URL(".", manifestScript.src) : new URL("../", location.href);
  var resolve = function (path) { return new URL(path, base).href; };

  var idle = window.requestIdleCallback || function (fn) { return setTimeout(fn, 200); };

  function siteTheme() {
    return document.documentElement.getAttribute("data-theme") === "dark" ? "Dark" : "Light";
  }

  function values(comp, prop) {
    var seen = [];
    comp.variants.forEach(function (v) {
      var val = v.properties[prop];
      if (val !== undefined && seen.indexOf(val) < 0) seen.push(val);
    });
    return seen;
  }

  // The variants to cycle through: the ones in the given theme, or all of them
  // if the component has no Theme property.
  function themed(comp, theme) {
    if (comp.props.indexOf("Theme") < 0) return comp.variants.slice();
    var list = comp.variants.filter(function (v) { return v.properties.Theme === theme; });
    return list.length ? list : comp.variants.slice();
  }

  function startTheme(comp) {
    var themes = values(comp, "Theme");
    var want = siteTheme();
    return themes.indexOf(want) >= 0 ? want : themes.indexOf("Light") >= 0 ? "Light" : themes[0];
  }

  // "Player card, light theme, Regular, More"
  function altText(title, v) {
    var parts = [title];
    Object.keys(v.properties).forEach(function (p) {
      var val = v.properties[p];
      parts.push(p === "Theme" ? val.toLowerCase() + " theme" : val.replace(/\s*·\s*/g, ", "));
    });
    return parts.join(", ");
  }

  function picture(comp, v, title, eager) {
    var pic = document.createElement("picture");
    if (v.webp) {
      var source = document.createElement("source");
      source.type = "image/webp";
      source.srcset = resolve(v.webp);
      pic.appendChild(source);
    }
    var img = document.createElement("img");
    img.src = resolve(v.src);
    img.width = comp.width;
    img.height = comp.height;
    img.alt = altText(title, v);
    img.decoding = "async";
    img.loading = eager ? "eager" : "lazy";
    pic.appendChild(img);
    return pic;
  }

  var preloaded = {};
  function preload(comp) {
    comp.variants.forEach(function (v) {
      var src = resolve(v.webp || v.src);
      if (preloaded[src]) return;
      var img = new Image();
      img.decoding = "async";
      img.src = src;
      preloaded[src] = img;
    });
  }

  // Swap what a stage shows with a short crossfade. Layers stack in one grid cell,
  // so the stage keeps its size while two images overlap.
  function swap(stage, node, animate) {
    node.classList.add("cv-layer");
    var old = Array.prototype.slice.call(stage.children);
    if (!animate || reduceMotion || !old.length) {
      stage.replaceChildren(node);
      return;
    }
    node.classList.add("is-entering");
    stage.appendChild(node);
    requestAnimationFrame(function () {
      requestAnimationFrame(function () { node.classList.remove("is-entering"); });
    });
    setTimeout(function () {
      old.forEach(function (el) { if (el.parentNode === stage) el.remove(); });
    }, FADE_MS + 40);
  }

  // Keep the theme fixed and the property you changed, then match as many of the
  // others as possible. Returns the variant's index, or -1.
  function closest(comp, current, prop, value) {
    var best = -1;
    var bestScore = -1;
    comp.variants.forEach(function (v, n) {
      if (v.properties[prop] !== value) return;
      var score = 0;
      comp.props.forEach(function (p) {
        if (p === prop || v.properties[p] !== current[p]) return;
        score += p === "Theme" ? 1000 : 1;
      });
      if (score > bestScore) { best = n; bestScore = score; }
    });
    return best;
  }

  // ---- Cards on the page ----

  var cardStates = [];

  cards.forEach(function (card) {
    var comp = data[card.getAttribute("data-component")];
    if (!comp || !comp.variants.length) return;
    var title = card.getAttribute("data-title") || "Component";

    var thumb = document.createElement("span");
    thumb.className = "case-demo-thumb";
    var stage = document.createElement("span");
    stage.className = "cv-stage";
    stage.style.aspectRatio = comp.width + " / " + comp.height;
    // Show it at its 1x size (the exports are 2x) when it fits.
    stage.style.width = "min(100%, " + comp.width / 2 + "px)";
    thumb.appendChild(stage);

    var meta = document.createElement("span");
    meta.className = "case-demo-meta";
    meta.innerHTML = '<span class="case-demo-name"></span><span class="case-demo-hint"></span>';
    meta.firstChild.textContent = title;
    meta.lastChild.textContent = comp.variants.length + " variants →";

    card.replaceChildren(thumb, meta);
    card.setAttribute("aria-label", title + ", " + comp.variants.length + " variants. Open the component viewer.");

    var state = {
      card: card,
      comp: comp,
      title: title,
      stage: stage,
      list: themed(comp, startTheme(comp)),
      i: 0,
      visible: false,
      paused: false,
      timer: null,
      warmed: false,
    };
    cardStates.push(state);

    var first = picture(comp, state.list[0], title, false);
    first.querySelector("img").alt = "";
    swap(stage, first, false);

    // A folder with a recording plays it as the thumbnail instead of cycling
    // variants (except with reduced motion, which keeps the still image).
    if (comp.video && !reduceMotion) {
      var video = document.createElement("video");
      video.className = "cv-video";
      video.src = resolve(comp.video);
      video.poster = resolve(state.list[0].webp || state.list[0].src);
      video.muted = true;
      video.loop = true;
      video.playsInline = true;
      video.preload = "none";
      video.setAttribute("aria-hidden", "true");
      thumb.replaceChildren(video);
      // The panel takes the video's shape, so the recording fills it edge to edge.
      thumb.classList.add("has-video");
      if (comp.videoWidth && comp.videoHeight) thumb.style.aspectRatio = comp.videoWidth + " / " + comp.videoHeight;
      state.video = video;
    }

    card.addEventListener("pointerenter", function () { state.paused = true; sync(state); });
    card.addEventListener("pointerleave", function () { state.paused = false; sync(state); });
    card.addEventListener("focus", function () { state.paused = true; sync(state); });
    card.addEventListener("blur", function () { state.paused = false; sync(state); });
    card.addEventListener("click", function () { openViewer(state); });
  });

  function step(state) {
    state.i = (state.i + 1) % state.list.length;
    var pic = picture(state.comp, state.list[state.i], state.title, true);
    pic.querySelector("img").alt = "";
    swap(state.stage, pic, true);
  }

  function sync(state) {
    if (state.video) {
      if (state.visible && !dialog.open) state.video.play().catch(function () {});
      else state.video.pause();
      return;
    }
    var run = state.visible && !state.paused && !reduceMotion && state.list.length > 1 && !dialog.open;
    if (run && !state.timer) state.timer = setInterval(function () { step(state); }, CYCLE_MS);
    if (!run && state.timer) {
      clearInterval(state.timer);
      state.timer = null;
    }
  }

  if ("IntersectionObserver" in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        var state = cardStates.filter(function (s) { return s.card === entry.target; })[0];
        if (!state) return;
        state.visible = entry.isIntersecting;
        if (state.visible && !state.warmed) {
          state.warmed = true;
          idle(function () { preload(state.comp); });
        }
        sync(state);
      });
    }, { threshold: 0.25 });
    cardStates.forEach(function (s) { io.observe(s.card); });
  }

  // Follow the site's light/dark toggle.
  new MutationObserver(function () {
    cardStates.forEach(function (state) {
      if (state.video) return;
      var list = themed(state.comp, startTheme(state.comp));
      if (list[0] === state.list[0]) return;
      state.list = list;
      state.i = -1;
      step(state);
    });
  }).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

  // ---- The Figma window ----

  var ICON_INSTANCE =
    '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1.8 14.2 8 8 14.2 1.8 8Z" fill="none" stroke="currentColor" stroke-width="1.3"/></svg>';
  var ICON_CHEVRON =
    '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="m4.5 6.5 3.5 3.5 3.5-3.5" fill="none" stroke="currentColor" stroke-width="1.3"/></svg>';

  var dialog = document.createElement("dialog");
  dialog.className = "fig";
  dialog.setAttribute("aria-labelledby", "fig-title");
  dialog.innerHTML =
    '<div class="fig-top">' +
      '<span class="fig-crumbs">ParlayPlay <span>/</span> Components <span>/</span> <strong id="fig-title"></strong></span>' +
      '<button class="fig-close" type="button" aria-label="Close">×</button>' +
    "</div>" +
    '<div class="fig-main">' +
      '<div class="fig-canvas" data-canvas>' +
        '<div class="fig-instance" data-instance>' +
          '<span class="fig-tag">' + ICON_INSTANCE + '<span data-tag></span></span>' +
          '<div class="fig-select cv-stage" data-stage aria-live="polite"></div>' +
          '<span class="fig-size" data-size></span>' +
        "</div>" +
        '<div class="fig-video" data-video hidden></div>' +
      "</div>" +
      '<aside class="fig-panel">' +
        '<div class="fig-tabs" role="tablist">' +
          '<button type="button" role="tab" aria-selected="true" data-tab="design">Design</button>' +
          '<button type="button" role="tab" aria-selected="false" data-tab="prototype">Prototype</button>' +
        "</div>" +
        '<div data-pane="design">' +
          '<div class="fig-section">' +
            '<p class="fig-instance-name">' + ICON_INSTANCE + '<span data-name></span></p>' +
            '<p class="fig-desc" data-desc></p>' +
          "</div>" +
          '<div class="fig-section" data-props></div>' +
          '<div class="fig-section">' +
            '<p class="fig-head">Variants <span data-count></span></p>' +
            '<ul class="fig-variants" data-list></ul>' +
          "</div>" +
        "</div>" +
        '<div data-pane="prototype" hidden>' +
          '<div class="fig-section">' +
            '<p class="fig-head">Flow</p>' +
            '<p class="fig-flow"><span class="fig-play">▶</span> <span data-flow></span></p>' +
            '<p class="fig-desc">The component in use in the app.</p>' +
          "</div>" +
        "</div>" +
      "</aside>" +
    "</div>";
  document.body.appendChild(dialog);

  var $ = function (sel) { return dialog.querySelector(sel); };
  var stage = $("[data-stage]");
  var propsBox = $("[data-props]");
  var list = $("[data-list]");
  var instance = $("[data-instance]");
  var videoSlot = $("[data-video]");
  var canvas = $("[data-canvas]");
  var protoTab = $('[data-tab="prototype"]');

  var view = { comp: null, title: "", index: 0, selects: {}, rows: [], timer: null, stopped: false, hovering: false, focused: false };

  function show(i, animate) {
    var comp = view.comp;
    view.index = (i + comp.variants.length) % comp.variants.length;
    var v = comp.variants[view.index];
    swap(stage, picture(comp, v, view.title, true), animate);
    comp.props.forEach(function (p) {
      if (view.selects[p]) view.selects[p].value = v.properties[p];
    });
    view.rows.forEach(function (row, n) { row.setAttribute("aria-current", n === view.index ? "true" : "false"); });
  }

  // Auto-cycle inside the window: the current theme's variants, until you touch
  // anything. Hovering the canvas or focusing the panel pauses it.
  function cycleNext() {
    var comp = view.comp;
    var theme = comp.variants[view.index].properties.Theme;
    var order = themed(comp, theme);
    var at = order.indexOf(comp.variants[view.index]);
    show(comp.variants.indexOf(order[(at + 1) % order.length]), true);
  }

  function syncView() {
    var run = dialog.open && view.comp && !view.stopped && !view.hovering && !view.focused && !reduceMotion && !instance.hidden;
    if (run && !view.timer) view.timer = setInterval(cycleNext, CYCLE_MS);
    if (!run && view.timer) {
      clearInterval(view.timer);
      view.timer = null;
    }
  }

  function stop() {
    view.stopped = true;
    syncView();
  }

  function setTab(name) {
    dialog.querySelectorAll("[data-tab]").forEach(function (t) {
      t.setAttribute("aria-selected", t.getAttribute("data-tab") === name ? "true" : "false");
    });
    dialog.querySelectorAll("[data-pane]").forEach(function (p) {
      p.hidden = p.getAttribute("data-pane") !== name;
    });
    var proto = name === "prototype";
    instance.hidden = proto;
    videoSlot.hidden = !proto;
    var vid = videoSlot.querySelector("video");
    if (vid) {
      if (proto) vid.play().catch(function () {});
      else vid.pause();
    }
    syncView();
  }

  function openViewer(card) {
    var comp = card.comp;
    view.comp = comp;
    view.title = card.title;
    view.stopped = false;
    view.hovering = false;
    view.focused = false;

    $("#fig-title").textContent = card.title;
    $("[data-tag]").textContent = card.title;
    $("[data-name]").textContent = card.title;
    $("[data-flow]").textContent = card.title + " in use";
    $("[data-desc]").textContent = card.card.getAttribute("data-desc") || "";
    $("[data-size]").textContent = comp.width / 2 + " × " + comp.height / 2;
    $("[data-count]").textContent = comp.variants.length;

    // Reserve the component's shape so swapping variants never moves anything.
    var w = comp.width / 2;
    var h = comp.height / 2;
    stage.style.aspectRatio = comp.width + " / " + comp.height;
    stage.style.width = "100%";
    instance.style.width = "min(" + w + "px, 100%, calc(var(--fig-max-h) * " + (w / h).toFixed(4) + "))";

    // Prototype tab: only when the folder has a recording.
    videoSlot.replaceChildren();
    protoTab.hidden = !comp.video;
    if (comp.video) {
      var vid = document.createElement("video");
      vid.src = resolve(comp.video);
      vid.muted = true;
      vid.loop = true;
      vid.playsInline = true;
      vid.preload = "metadata";
      videoSlot.appendChild(vid);
    }

    view.selects = {};
    propsBox.replaceChildren();
    comp.props.forEach(function (p) {
      var row = document.createElement("label");
      row.className = "fig-prop";
      var name = document.createElement("span");
      name.textContent = p;
      var wrap = document.createElement("span");
      wrap.className = "fig-dropdown";
      var select = document.createElement("select");
      values(comp, p).forEach(function (val) {
        var o = document.createElement("option");
        o.value = o.textContent = val;
        select.appendChild(o);
      });
      select.addEventListener("change", function () {
        stop();
        var n = closest(comp, comp.variants[view.index].properties, p, select.value);
        if (n >= 0) show(n, true);
      });
      wrap.appendChild(select);
      wrap.insertAdjacentHTML("beforeend", ICON_CHEVRON);
      row.appendChild(name);
      row.appendChild(wrap);
      propsBox.appendChild(row);
      view.selects[p] = select;
    });

    view.rows = comp.variants.map(function (v, n) {
      var li = document.createElement("li");
      var b = document.createElement("button");
      b.type = "button";
      b.textContent = v.name;
      b.addEventListener("click", function () {
        stop();
        show(n, true);
      });
      li.appendChild(b);
      return b;
    });
    list.replaceChildren.apply(list, view.rows.map(function (b) { return b.parentNode; }));

    preload(comp);
    var startAt = comp.variants.indexOf(themed(comp, startTheme(comp))[0]);
    show(Math.max(0, startAt), false);
    setTab("design");
    dialog.showModal();
    cardStates.forEach(sync); // pause the cards behind the window
    syncView();
  }

  $(".fig-close").addEventListener("click", function () { dialog.close(); });
  dialog.querySelectorAll("[data-tab]").forEach(function (t) {
    t.addEventListener("click", function () {
      stop();
      setTab(t.getAttribute("data-tab"));
    });
  });

  canvas.addEventListener("pointerenter", function () { view.hovering = true; syncView(); });
  canvas.addEventListener("pointerleave", function () { view.hovering = false; syncView(); });
  $(".fig-panel").addEventListener("focusin", function () { view.focused = true; syncView(); });
  $(".fig-panel").addEventListener("focusout", function () { view.focused = false; syncView(); });

  dialog.addEventListener("keydown", function (e) {
    if (e.target.tagName === "SELECT" || !view.comp || instance.hidden) return;
    var dir = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (!dir) return;
    e.preventDefault();
    stop();
    show(view.index + dir, true);
  });

  dialog.addEventListener("click", function (e) {
    if (e.target === dialog) dialog.close();
  });

  dialog.addEventListener("close", function () {
    syncView();
    dialog.querySelectorAll("video").forEach(function (v) { v.pause(); });
    cardStates.forEach(sync);
  });
})();

// Playable pack rip. Drag across the pack's top strip (or click it, or press
// Enter on it) to tear it off; the cards rise out and fan, face down. Click a
// card to flip it. "Rip another" puts everything back.
(function () {
  Array.prototype.forEach.call(document.querySelectorAll("[data-rip]"), function (rip) {
    var pack = rip.querySelector("[data-rip-pack]");
    var hint = rip.querySelector("[data-rip-hint]");
    var reset = rip.querySelector("[data-rip-reset]");
    var cards = Array.prototype.slice.call(rip.querySelectorAll(".rip-card"));
    var startX = null;
    var dragged = false;

    cards.forEach(function (card, n) {
      card.tabIndex = -1;
      card.addEventListener("click", function () {
        if (!rip.classList.contains("is-ripped")) return;
        var flipped = card.classList.toggle("is-flipped");
        var label = card.querySelector(".rip-card-front").textContent.trim() || "Card " + (n + 1);
        card.setAttribute("aria-label", flipped ? label + ", face up." : "Card " + (n + 1) + ", face down. Flip it.");
        if (cards.every(function (c) { return c.classList.contains("is-flipped"); })) hint.textContent = "That's the pull. Sell it back, or ship it home.";
      });
    });

    function open() {
      if (rip.classList.contains("is-ripped")) return;
      rip.classList.add("is-ripped");
      pack.style.removeProperty("--tear");
      hint.textContent = "Tap the cards to flip them";
      reset.hidden = false;
      cards.forEach(function (c) { c.tabIndex = 0; });
      setTimeout(function () { cards[0].focus({ preventScroll: true }); }, 700);
    }

    // Dragging sideways across the pack tears the strip a little at a time;
    // past 45% of the pack's width, it rips.
    pack.addEventListener("pointerdown", function (e) {
      startX = e.clientX;
      dragged = false;
      pack.setPointerCapture(e.pointerId);
    });
    pack.addEventListener("pointermove", function (e) {
      if (startX === null) return;
      var progress = Math.min(1, Math.abs(e.clientX - startX) / (pack.offsetWidth * 0.45));
      if (progress > 0.05) dragged = true;
      pack.querySelector(".rip-pack-top").style.setProperty("--tear", progress.toFixed(3));
      if (progress >= 1) {
        startX = null;
        open();
      }
    });
    var release = function () {
      if (startX === null) return;
      startX = null;
      if (!rip.classList.contains("is-ripped")) pack.querySelector(".rip-pack-top").style.setProperty("--tear", "0");
    };
    pack.addEventListener("pointerup", release);
    pack.addEventListener("pointercancel", release);
    // A plain click (or Enter / Space) also rips it.
    pack.addEventListener("click", function () {
      if (!dragged) open();
      dragged = false;
    });

    reset.addEventListener("click", function () {
      rip.classList.remove("is-ripped");
      cards.forEach(function (c, n) {
        c.classList.remove("is-flipped");
        c.tabIndex = -1;
        c.setAttribute("aria-label", "Card " + (n + 1) + ", face down. Flip it.");
      });
      pack.querySelector(".rip-pack-top").style.setProperty("--tear", "0");
      hint.textContent = "Drag across the top of the pack to rip it open";
      reset.hidden = true;
      pack.focus({ preventScroll: true });
    });
  });
})();

// Numbers that count up once when they scroll into view:
//   <span data-countup="500" data-prefix="~$" data-suffix="k">~$500k</span>
(function () {
  var els = document.querySelectorAll("[data-countup]");
  if (!els.length || !("IntersectionObserver" in window)) return;
  if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (!entry.isIntersecting) return;
      io.unobserve(entry.target);
      var el = entry.target;
      var end = parseFloat(el.getAttribute("data-countup"));
      var pre = el.getAttribute("data-prefix") || "";
      var suf = el.getAttribute("data-suffix") || "";
      var t0 = performance.now();
      var DURATION = 1400;
      (function tick(now) {
        var t = Math.min(1, (now - t0) / DURATION);
        var eased = 1 - Math.pow(1 - t, 3);
        el.textContent = pre + Math.round(end * eased) + suf;
        if (t < 1) requestAnimationFrame(tick);
      })(t0);
    });
  }, { threshold: 0.6 });

  Array.prototype.forEach.call(els, function (el) { io.observe(el); });
})();

// While a dark feature band sits behind the middle of the screen, switch the
// section dial to light colours so it stays readable.
(function () {
  var bands = document.querySelectorAll(".case-feature");
  if (!bands.length || !("IntersectionObserver" in window)) return;
  var over = new Set();
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (e.isIntersecting) over.add(e.target);
      else over.delete(e.target);
    });
    document.body.classList.toggle("rail-on-dark", over.size > 0);
  }, { rootMargin: "-50% 0px -50% 0px" });
  Array.prototype.forEach.call(bands, function (b) { io.observe(b); });
})();

// Pack carousel: copy the list once so the CSS drift can loop seamlessly. The
// copy is hidden from screen readers, and pauses offscreen to save battery.
(function () {
  Array.prototype.forEach.call(document.querySelectorAll("[data-pack-reel]"), function (reel) {
    var track = reel.querySelector(".pack-reel-track");
    if (!track) return;
    var setScrollbar = function () {
      document.documentElement.style.setProperty("--scrollbar", window.innerWidth - document.documentElement.clientWidth + "px");
    };
    setScrollbar();
    window.addEventListener("resize", setScrollbar);
    if (!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches)) {
      Array.prototype.slice.call(track.children).forEach(function (li) {
        var copy = li.cloneNode(true);
        copy.setAttribute("aria-hidden", "true");
        copy.querySelector("img").alt = "";
        track.appendChild(copy);
      });
    }
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (entries) {
        track.style.animationPlayState = entries[0].isIntersecting ? "" : "paused";
      }).observe(reel);
    }
  });
})();

// "Lights down" into the Pack rips band (styles in case.css). A fixed dark layer
// fades in as the band's top edge rises from the bottom of the screen to near
// the top, so the page dims with your scroll. When the band arrives it's lit:
// the spotlight turns on and the heading rises in. As the band's bottom edge
// leaves, the layer fades back out. With reduced motion there's no dimming and
// the band is simply lit.
(function () {
  var band = document.querySelector("[data-spotlight]");
  if (!band) return;
  if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    band.classList.add("is-lit");
    return;
  }
  band.classList.add("is-armed"); // the heading waits for the light only when JS runs

  var layer = document.createElement("div");
  layer.className = "lights-down";
  layer.setAttribute("aria-hidden", "true");
  // Put it next to the band so both share a stacking context (a wrapper higher
  // up starts its own), letting the band sit above it.
  band.parentNode.insertBefore(layer, band);

  var clamp = function (v) { return Math.max(0, Math.min(1, v)); };
  var ticking = false;

  function update() {
    ticking = false;
    var vh = window.innerHeight;
    var r = band.getBoundingClientRect();
    // In: 0 when the band's top is at the bottom of the screen, 1 at 25% from the top.
    var down = clamp((vh - r.top) / (vh * 0.75));
    // Out: the lights come back up as the band's bottom passes the middle.
    var up = clamp((vh * 0.6 - r.bottom) / (vh * 0.4));
    var dim = down * (1 - up);
    // Ease it so the room darkens slowly at first, then settles.
    layer.style.opacity = (dim * dim * (3 - 2 * dim)).toFixed(3);
    band.classList.toggle("is-lit", r.top < vh * 0.35 && r.bottom > vh * 0.3);
  }

  function onScroll() {
    if (!ticking) {
      ticking = true;
      requestAnimationFrame(update);
    }
  }
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onScroll);
  update();
})();

// 3D pack reveal. Nothing loads until you press play: then the reveal (its own
// WebGL page, in play/pack-reveal/) runs in an iframe in the poster's place.
// Phones and touch screens get it full screen, so swipes rip the pack instead
// of fighting the page's scroll. Inline, it's paused whenever it's scrolled out
// of view, so it never costs anything while you read.
(function () {
  Array.prototype.forEach.call(document.querySelectorAll("[data-reveal3d]"), function (box) {
    var start = box.querySelector("[data-reveal3d-start]");
    var frame = null;
    var overlay = null;
    var visible = true;

    function send(action) {
      if (frame && frame.contentWindow) frame.contentWindow.postMessage({ packReveal: action }, "*");
    }

    function fullScreen() {
      return window.matchMedia && window.matchMedia("(max-width: 700px), (pointer: coarse)").matches;
    }

    function play() {
      if (frame) return;
      frame = document.createElement("iframe");
      frame.src = box.getAttribute("data-src");
      frame.title = "3D pack opening: swipe across the top of the pack to rip it";
      frame.allow = "autoplay; fullscreen";
      frame.addEventListener("load", function () {
        if (!overlay && !visible) send("pause");
        frame.focus({ preventScroll: true }); // keys go to the reveal, the page stays put
      });
      if (fullScreen()) {
        overlay = document.createElement("div");
        overlay.className = "reveal3d-overlay";
        overlay.setAttribute("role", "dialog");
        overlay.setAttribute("aria-label", "3D pack opening");
        var close = document.createElement("button");
        close.className = "reveal3d-close";
        close.type = "button";
        close.setAttribute("aria-label", "Close the 3D pack opening");
        close.textContent = "×";
        close.addEventListener("click", stop);
        overlay.appendChild(frame);
        overlay.appendChild(close);
        document.body.appendChild(overlay);
        document.documentElement.classList.add("reveal3d-open");
      } else {
        box.appendChild(frame);
        box.classList.add("is-playing");
      }
    }

    function stop() {
      if (overlay) overlay.remove(); // frees the WebGL context
      else if (frame) frame.remove();
      frame = overlay = null;
      box.classList.remove("is-playing");
      document.documentElement.classList.remove("reveal3d-open");
      start.focus({ preventScroll: true });
    }

    start.addEventListener("click", play);
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && overlay) stop();
    });

    if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (entries) {
        visible = entries[0].isIntersecting;
        if (!overlay) send(visible ? "resume" : "pause");
      }, { threshold: 0.05 }).observe(box);
    }
  });
})();
