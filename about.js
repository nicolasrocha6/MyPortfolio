// About page photo reel.
// - Drifts slowly to the left on its own, looping without a seam (the row is
//   copied once; the copy is hidden from screen readers).
// - Drag it with a mouse or swipe it sideways on a phone; let go mid-swipe and
//   it glides, then eases back into the drift.
// - A sideways trackpad swipe moves it too; vertical scrolling is left to the page.
// - Pauses while offscreen. With reduced motion it doesn't drift, but can still
//   be dragged.
// - Click (or Enter on) a photo to open it large in a lightbox: arrows, arrow
//   keys or a swipe step through, and Esc, × or a click outside closes it. A
//   drag never counts as a click. The reel holds still while it's open.
(function () {
  var reel = document.querySelector("[data-about-reel]");
  if (!reel) return;
  var track = reel.querySelector(".about-reel-track");
  var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  var DRIFT = reduce ? 0 : -0.03; // px per ms (negative = leftward)

  // Copy the photos once so the loop has no gap.
  Array.prototype.slice.call(track.children).forEach(function (li) {
    var copy = li.cloneNode(true);
    copy.setAttribute("aria-hidden", "true");
    var img = copy.querySelector("img");
    if (img) img.alt = "";
    track.appendChild(copy);
  });

  // One loop = from the first photo to the first copied photo (photos + gaps).
  var count = track.children.length / 2;
  var loop = 0;
  function measure() {
    loop = track.children[count].offsetLeft - track.children[0].offsetLeft;
  }

  var x = 0; // track offset
  var v = DRIFT; // current speed, px per ms
  var dragging = false;
  var onScreen = true;
  var held = false; // true while the lightbox is open

  function wrap() {
    if (!loop) return;
    // Keep x within one loop: (-loop, 0]
    x = ((x % loop) - loop) % loop;
  }

  function place() {
    track.style.transform = "translate3d(" + x.toFixed(2) + "px,0,0)";
  }

  var last = performance.now();
  function frame(now) {
    var dt = Math.min(now - last, 50);
    last = now;
    if (!dragging && onScreen && !held) {
      // Ease the speed back toward the drift after a fling.
      v += (DRIFT - v) * (1 - Math.exp(-dt / 600));
      x += v * dt;
      wrap();
      place();
    }
    requestAnimationFrame(frame);
  }

  // Drag
  var startX = 0, startOffset = 0, lastX = 0, lastT = 0, moved = false;
  reel.addEventListener("pointerdown", function (e) {
    if (e.button !== undefined && e.button !== 0) return;
    dragging = true;
    moved = false;
    startX = lastX = e.clientX;
    startOffset = x;
    lastT = performance.now();
    v = 0;
  });

  window.addEventListener("pointermove", function (e) {
    if (!dragging) return;
    var dx = e.clientX - startX;
    if (!moved && Math.abs(dx) > 4) {
      moved = true;
      reel.classList.add("is-dragging");
    }
    if (!moved) return;
    var t = performance.now();
    var dt = Math.max(t - lastT, 1);
    v = v * 0.5 + ((e.clientX - lastX) / dt) * 0.5;
    lastX = e.clientX;
    lastT = t;
    x = startOffset + dx;
    wrap();
    place();
  });

  function endDrag() {
    if (!dragging) return;
    dragging = false;
    reel.classList.remove("is-dragging");
    // No fling if the pointer rested before letting go.
    if (performance.now() - lastT > 80) v = 0;
    v = Math.max(-3, Math.min(3, v));
  }
  window.addEventListener("pointerup", endDrag);
  window.addEventListener("pointercancel", endDrag);

  reel.addEventListener(
    "wheel",
    function (e) {
      if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
      e.preventDefault();
      x -= e.deltaX;
      v = 0;
      wrap();
      place();
    },
    { passive: false }
  );

  if ("IntersectionObserver" in window) {
    new IntersectionObserver(function (entries) {
      onScreen = entries[0].isIntersecting;
    }).observe(reel);
  }

  window.addEventListener("resize", measure);
  window.addEventListener("load", measure);
  // Photos load lazily; re-measure as each one arrives.
  Array.prototype.forEach.call(track.querySelectorAll("img"), function (img) {
    if (!img.complete) img.addEventListener("load", measure, { once: true });
  });

  // ---- Lightbox ----

  var originals = Array.prototype.slice.call(track.children, 0, count);
  var photos = originals.map(function (li) {
    var img = li.querySelector("img");
    var cap = li.querySelector("p");
    return {
      src: img.getAttribute("data-full") || img.getAttribute("src"),
      alt: img.alt,
      caption: cap ? cap.textContent : "",
    };
  });

  // Each photo (and its copy) opens the lightbox; the originals are keyboard-reachable.
  Array.prototype.forEach.call(track.children, function (li, n) {
    var i = n % count;
    if (n < count) {
      li.tabIndex = 0;
      li.setAttribute("role", "button");
      li.setAttribute("aria-label", "Open " + (photos[i].caption || photos[i].alt || "photo") + " larger");
      li.addEventListener("keydown", function (e) {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          openAt(i);
        }
      });
    }
    li.addEventListener("click", function () {
      if (moved) return; // that was a drag
      openAt(i);
    });
  });

  var box = document.createElement("dialog");
  box.className = "lightbox";
  box.setAttribute("aria-label", "Photo viewer");
  box.innerHTML =
    '<div class="lightbox-stage" data-stage></div>' +
    '<p class="lightbox-caption" aria-live="polite"><span data-cap></span><span class="lightbox-count" data-count></span></p>' +
    '<button class="lightbox-btn lightbox-close" type="button" aria-label="Close">×</button>' +
    '<button class="lightbox-btn lightbox-prev" type="button" aria-label="Previous photo">&larr;</button>' +
    '<button class="lightbox-btn lightbox-next" type="button" aria-label="Next photo">&rarr;</button>';
  document.body.appendChild(box);
  var stage = box.querySelector("[data-stage]");
  var capEl = box.querySelector("[data-cap]");
  var countEl = box.querySelector("[data-count]");
  var current = 0;

  function show(i) {
    current = (i + photos.length) % photos.length;
    var p = photos[current];
    var img = document.createElement("img");
    img.src = p.src;
    img.alt = p.alt;
    img.draggable = false;
    stage.replaceChildren(img);
    capEl.textContent = p.caption;
    countEl.textContent = current + 1 + " / " + photos.length;
    // Warm up the neighbours so stepping through is instant.
    [current - 1, current + 1].forEach(function (k) {
      var q = photos[(k + photos.length) % photos.length];
      new Image().src = q.src;
    });
  }

  var opener = null;
  function openAt(i) {
    opener = document.activeElement;
    show(i);
    held = true;
    box.showModal();
  }

  box.addEventListener("close", function () {
    held = false;
    if (opener && opener.focus) opener.focus({ preventScroll: true });
  });

  box.querySelector(".lightbox-close").addEventListener("click", function () { box.close(); });
  box.querySelector(".lightbox-prev").addEventListener("click", function () { show(current - 1); });
  box.querySelector(".lightbox-next").addEventListener("click", function () { show(current + 1); });

  // Click on the dark area (not the photo or a button) closes it.
  var swiped = false;
  box.addEventListener("click", function (e) {
    if (swiped) { swiped = false; return; }
    if (e.target === box || e.target === stage || e.target.classList.contains("lightbox-caption")) box.close();
  });

  box.addEventListener("keydown", function (e) {
    if (e.key === "ArrowRight") { show(current + 1); e.preventDefault(); }
    if (e.key === "ArrowLeft") { show(current - 1); e.preventDefault(); }
  });

  // Swipe left or right on the photo to step through.
  var swipeX = null;
  stage.addEventListener("pointerdown", function (e) { swipeX = e.clientX; });
  stage.addEventListener("pointerup", function (e) {
    if (swipeX === null) return;
    var dx = e.clientX - swipeX;
    swipeX = null;
    if (Math.abs(dx) > 50) {
      swiped = true; // the click that follows a swipe shouldn't close the viewer
      show(current + (dx < 0 ? 1 : -1));
    }
  });

  measure();
  place();
  requestAnimationFrame(frame);
})();
