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
