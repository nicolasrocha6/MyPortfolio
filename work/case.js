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

// Component detail view. Each .case-demo card names a <template> holding the
// component's demo video ([data-demo-video]) and its variants ([data-variant]).
// Clicking the card opens one shared dialog: the video on the left, and a variant
// viewer on the right you can click through with the chips, the arrows, or the
// left/right keys.
(function () {
  var cards = document.querySelectorAll("[data-demo]");
  if (!cards.length) return;

  var dialog = document.createElement("dialog");
  dialog.className = "demo-dialog";
  dialog.setAttribute("aria-labelledby", "demo-title");
  dialog.innerHTML =
    '<div class="demo-head">' +
      '<div><h2 id="demo-title"></h2><p data-desc></p></div>' +
      '<button class="demo-close" type="button" aria-label="Close">×</button>' +
    "</div>" +
    '<div class="demo-body">' +
      '<div><p class="demo-col-label">In use</p><div class="demo-video" data-video></div></div>' +
      "<div>" +
        '<p class="demo-col-label">Variants</p>' +
        '<div class="demo-stage" data-stage aria-live="polite"></div>' +
        '<div class="demo-nav">' +
          '<button type="button" data-prev aria-label="Previous variant">&larr;</button>' +
          "<span data-count></span>" +
          '<button type="button" data-next aria-label="Next variant">&rarr;</button>' +
        "</div>" +
        '<div class="demo-variants" role="tablist" aria-label="Variants" data-chips></div>' +
      "</div>" +
    "</div>";
  document.body.appendChild(dialog);

  var title = dialog.querySelector("#demo-title");
  var desc = dialog.querySelector("[data-desc]");
  var videoSlot = dialog.querySelector("[data-video]");
  var stage = dialog.querySelector("[data-stage]");
  var chipsBox = dialog.querySelector("[data-chips]");
  var count = dialog.querySelector("[data-count]");

  var variants = [];
  var chips = [];
  var index = 0;

  function select(i, direction) {
    if (!variants.length) return;
    index = (i + variants.length) % variants.length;
    var el = variants[index].cloneNode(true);
    el.style.setProperty("--from", (direction || 0) * 12 + "px");
    stage.replaceChildren(el);
    if (el.tagName === "VIDEO") {
      el.muted = true;
      el.loop = true;
      el.playsInline = true;
      el.play().catch(function () {});
    }
    chips.forEach(function (chip, n) {
      chip.setAttribute("aria-selected", n === index ? "true" : "false");
      chip.tabIndex = n === index ? 0 : -1;
    });
    count.textContent = index + 1 + " / " + variants.length;
  }

  function open(card) {
    var tpl = document.getElementById(card.getAttribute("data-demo"));
    if (!tpl) return;
    var content = tpl.content;
    title.textContent = tpl.getAttribute("data-title") || "";
    desc.textContent = tpl.getAttribute("data-desc") || "";

    var video = content.querySelector("[data-demo-video]");
    videoSlot.replaceChildren(video ? video.cloneNode(true) : "");
    var v = videoSlot.querySelector("video");
    if (v) {
      v.muted = true;
      v.loop = true;
      v.playsInline = true;
      v.play().catch(function () {});
    }

    variants = Array.prototype.slice.call(content.querySelectorAll("[data-variant]"));
    chips = variants.map(function (variant, n) {
      var chip = document.createElement("button");
      chip.type = "button";
      chip.className = "demo-chip";
      chip.setAttribute("role", "tab");
      chip.textContent = variant.getAttribute("data-variant");
      chip.addEventListener("click", function () { select(n, n > index ? 1 : -1); });
      return chip;
    });
    chipsBox.replaceChildren.apply(chipsBox, chips);
    select(0, 0);
    dialog.showModal();
  }

  Array.prototype.forEach.call(cards, function (card) {
    card.addEventListener("click", function () { open(card); });
  });

  dialog.querySelector(".demo-close").addEventListener("click", function () { dialog.close(); });
  dialog.querySelector("[data-prev]").addEventListener("click", function () { select(index - 1, -1); });
  dialog.querySelector("[data-next]").addEventListener("click", function () { select(index + 1, 1); });

  dialog.addEventListener("keydown", function (e) {
    if (e.key === "ArrowRight") { select(index + 1, 1); e.preventDefault(); }
    if (e.key === "ArrowLeft") { select(index - 1, -1); e.preventDefault(); }
  });

  // Click on the dimmed backdrop (outside the panel) closes it.
  dialog.addEventListener("click", function (e) {
    if (e.target === dialog) dialog.close();
  });

  dialog.addEventListener("close", function () {
    dialog.querySelectorAll("video").forEach(function (v) { v.pause(); });
  });
})();
