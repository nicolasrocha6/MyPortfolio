// Intro peeks: hovering (or tabbing to) a .peek link floats a small preview of
// that case study near the pointer. The card trails the pointer on a spring, tilts
// a little with its speed, and scales up from nothing when it appears.
// Touch screens skip all of this; the links just open the case studies.
(function () {
  var links = document.querySelectorAll("[data-peek]");
  if (!links.length || !window.matchMedia("(hover: hover)").matches) return;

  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  var card = document.createElement("div");
  card.className = "peek-card";
  card.setAttribute("aria-hidden", "true");
  card.innerHTML = '<div class="peek-frame"></div><span class="peek-label"></span>';
  document.body.appendChild(card);
  var frame = card.querySelector(".peek-frame");
  var label = card.querySelector(".peek-label");

  // One media element per link, made on first use and kept, so videos don't reload.
  var media = new Map();
  function mediaFor(link) {
    if (media.has(link)) return media.get(link);
    var src = link.getAttribute("data-peek");
    var el;
    if (/\.(mp4|webm|mov)(\?|$)/i.test(src)) {
      el = document.createElement("video");
      el.muted = true;
      el.loop = true;
      el.playsInline = true;
      el.preload = "auto";
    } else {
      el = document.createElement("img");
      el.alt = "";
      el.decoding = "async";
    }
    el.src = src;
    media.set(link, el);
    return el;
  }

  var OFFSET_X = 18;
  var OFFSET_Y = 22;
  var x = 0, y = 0; // where the card is
  var vx = 0, vy = 0; // its velocity
  var tx = 0, ty = 0; // where it's heading
  var scale = 0, targetScale = 0;
  var current = null;
  var running = false;

  function show(link, px, py) {
    if (current === link) return;
    var wasHidden = !current;
    current = link;
    frame.replaceChildren(mediaFor(link));
    frame.style.setProperty("--peek-bg", link.getAttribute("data-peek-bg") || "");
    label.textContent = link.getAttribute("data-peek-label") || "";
    var el = frame.firstChild;
    if (el.tagName === "VIDEO") {
      var p = el.play();
      if (p && p.catch) p.catch(function () {});
    }
    aim(px, py);
    if (wasHidden) {
      x = tx;
      y = ty;
      vx = vy = 0;
      scale = reduceMotion ? 1 : 0.6;
    }
    targetScale = 1;
    card.classList.add("is-on");
    start();
  }

  function hide() {
    if (!current) return;
    var el = frame.firstChild;
    if (el && el.tagName === "VIDEO") el.pause();
    current = null;
    targetScale = reduceMotion ? 1 : 0.8;
    card.classList.remove("is-on");
  }

  // Keep the card on screen: flip it to the other side of the pointer near edges.
  function aim(px, py) {
    var w = card.offsetWidth || 240;
    var h = card.offsetHeight || 180;
    tx = px + OFFSET_X + w > window.innerWidth - 8 ? px - OFFSET_X - w : px + OFFSET_X;
    ty = py + OFFSET_Y + h > window.innerHeight - 8 ? py - OFFSET_Y - h : py + OFFSET_Y;
  }

  var last = 0;
  function tick(now) {
    var dt = Math.min((now - (last || now)) / 1000, 0.05);
    last = now;
    if (reduceMotion) {
      x = tx;
      y = ty;
      scale = targetScale;
    } else {
      // Spring toward the target (stiffness 260, damping 24).
      var ax = (tx - x) * 260 - vx * 24;
      var ay = (ty - y) * 260 - vy * 24;
      vx += ax * dt;
      vy += ay * dt;
      x += vx * dt;
      y += vy * dt;
      scale += (targetScale - scale) * (1 - Math.exp(-dt * 18));
    }
    var tilt = reduceMotion ? 0 : Math.max(-8, Math.min(8, vx / 120));
    card.style.transform =
      "translate3d(" + x.toFixed(1) + "px," + y.toFixed(1) + "px,0) rotate(" + tilt.toFixed(2) + "deg) scale(" + scale.toFixed(3) + ")";

    var settled = Math.abs(tx - x) < 0.3 && Math.abs(ty - y) < 0.3 && Math.abs(vx) < 1 && Math.abs(vy) < 1 && Math.abs(targetScale - scale) < 0.002;
    if (settled && !current) {
      running = false;
      last = 0;
      return;
    }
    requestAnimationFrame(tick);
  }

  function start() {
    if (running) return;
    running = true;
    requestAnimationFrame(tick);
  }

  Array.prototype.forEach.call(links, function (link) {
    link.addEventListener("pointerenter", function (e) { show(link, e.clientX, e.clientY); });
    link.addEventListener("pointermove", function (e) {
      aim(e.clientX, e.clientY);
      start();
    });
    link.addEventListener("pointerleave", hide);
    // Keyboard: show the card under the focused link.
    link.addEventListener("focus", function () {
      var r = link.getBoundingClientRect();
      show(link, r.left, r.bottom - OFFSET_Y + 6);
    });
    link.addEventListener("blur", hide);
  });

  window.addEventListener("scroll", hide, { passive: true });
})();
