// Lately cover flow: cards sit around one continuous position, so while they
// move every card slides, turns and overlaps its neighbours smoothly instead of
// jumping between fixed slots. The middle card lies flat; the rest curve away
// to the sides like the inside of a wall, angled and stacked.
//
// Drag (or swipe sideways on a trackpad) to move it freely, with momentum; it
// rests wherever it stops. Hovering or clicking a number in the index, clicking
// a side card, or the arrow keys glide a card to the middle. When nobody is
// interacting, it glides to the next card every few seconds.
(function () {
  var flow = document.querySelector("[data-flow]");
  if (!flow) return;

  var stage = flow.querySelector("[data-flow-stage]");
  var index = flow.querySelector("[data-flow-index]");
  var caption = document.querySelector("[data-flow-caption]");
  var cards = Array.prototype.slice.call(stage.querySelectorAll("[data-flow-card]"));
  var n = cards.length;
  if (!n) return;

  var reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var canHover = window.matchMedia && window.matchMedia("(hover: hover)").matches;
  var ADVANCE_EVERY = 4500; // ms of no interaction before moving on

  var pos = 0; // which card is in the middle; 2.5 means halfway between cards 2 and 3
  var vel = 0; // cards per ms, for momentum after a drag
  var target = null; // where a glide is heading
  var dirty = true;
  var active = -1;
  var cardW = 0;
  var maxVisible = 3;
  var lastInteraction = 0;
  var videosReady = false; // set once the videos are allowed to load (below)

  // Build the numbered index from each card's data-title and data-meta.
  var tabs = cards.map(function (card, i) {
    var li = document.createElement("li");
    var tab = document.createElement("button");
    tab.type = "button";
    tab.className = "flow-tab";
    [
      ["flow-num", (i + 1 < 10 ? "0" : "") + (i + 1)],
      ["flow-name", card.getAttribute("data-title") || ""],
      ["flow-meta", card.getAttribute("data-meta") || ""]
    ].forEach(function (part) {
      var span = document.createElement("span");
      span.className = part[0];
      span.textContent = part[1];
      tab.appendChild(span);
    });
    li.appendChild(tab);
    index.appendChild(li);

    tab.addEventListener("click", function () { goTo(i); });
    if (canHover) tab.addEventListener("mouseenter", function () { goTo(i); });
    tab.addEventListener("keydown", function (event) {
      var step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
      if (!step) return;
      event.preventDefault();
      var next = wrap(Math.round(pos) + step);
      goTo(next);
      tabs[next].focus();
    });
    return tab;
  });

  function wrap(i) { return ((i % n) + n) % n; }

  // Distance of card i from the middle, wrapping around the loop: -1.3, 0.2, 2…
  function offsetOf(i) {
    var o = (((i - pos) % n) + n) % n;
    return o > n / 2 ? o - n : o;
  }

  function measure() {
    cardW = cards[0].offsetWidth;
    // The camera sits two card-widths away, so the curve looks the same at any size.
    stage.style.perspective = Math.round(cardW * 2) + "px";
    maxVisible = window.innerWidth <= 640 ? 2 : 5;
    dirty = true;
  }

  // Every card's place is a smooth function of its distance from the middle, so
  // cards turn and overlap gradually as they pass each other.
  function render() {
    var w = cardW;
    cards.forEach(function (card, i) {
      var o = offsetOf(i);
      var a = Math.abs(o);
      var side = o < 0 ? -1 : 1;
      var near = Math.min(a, 1); // 0 in the middle, 1 at the first side slot
      var far = Math.max(a - 1, 0); // how far past the first side slot

      // Shaped like the inside of a curved wall, measured from Motion's coverflow
      // reference: a side card's outer edge comes toward you and its inner edge
      // falls away. Halfway out a card is still nearly full size and only lightly
      // turned, so the two cards around the middle part like pages; at the first
      // side slot it is turned 58° and sits just clear of the middle card. Past
      // that, cards stack behind, turning further so each shows a narrow strip.
      var x = side * w * (1.0 * near + 0.34 * far);
      var z = -w * (0.62 * near + 0.18 * far);
      var turn = -side * (58 * Math.pow(near, 0.7) + 8 * Math.min(far, 1.5));
      card.style.transform =
        "translate3d(" + x.toFixed(1) + "px,0," + z.toFixed(1) + "px) rotateY(" + turn.toFixed(2) + "deg)";
      card.style.zIndex = String(1000 - Math.round(a * 100));
      card.style.setProperty("--fade", Math.min(0.12 * near + 0.14 * far, 0.55).toFixed(3));
      var show = Math.max(0, Math.min(1, maxVisible + 0.6 - a));
      // The card opposite the middle (n/2 away) is where the loop wraps: it would
      // jump from one edge to the other in plain sight. Fade cards out as they
      // near that seam so the jump happens while they're invisible.
      var seam = Math.max(0, Math.min(1, (n / 2 - 0.15 - a) / 0.75));
      show *= seam;
      card.style.opacity = show.toFixed(3);
      card.style.pointerEvents = show < 0.5 ? "none" : "";
    });

    var now = wrap(Math.round(pos));
    if (now !== active) {
      active = now;
      cards.forEach(function (card, i) {
        card.classList.toggle("is-active", i === active);
        card.setAttribute("aria-hidden", i === active ? "false" : "true");
        // Only the middle card's video plays.
        var video = card.querySelector("video");
        if (!video) return;
        if (i === active && !reduceMotion && videosReady) {
          var attempt = video.play();
          if (attempt && attempt.catch) attempt.catch(function () {});
        } else {
          video.pause();
        }
      });
      // Caption above the carousel: "03 / 06", the title, and the date.
      if (caption) {
        var card = cards[active];
        caption.textContent = "";
        [
          ["flow-caption-num", (active + 1 < 10 ? "0" : "") + (active + 1) + " / " + (n < 10 ? "0" : "") + n],
          ["flow-caption-title", card.getAttribute("data-title") || ""],
          ["flow-caption-meta", card.getAttribute("data-meta") || ""]
        ].forEach(function (part) {
          var span = document.createElement("span");
          span.className = part[0];
          span.textContent = part[1];
          caption.appendChild(span);
        });
        caption.classList.remove("is-changing");
        void caption.offsetWidth; // restart the fade-in
        caption.classList.add("is-changing");
      }
      tabs.forEach(function (tab, i) {
        tab.classList.toggle("is-active", i === active);
        if (i === active) tab.setAttribute("aria-current", "true");
        else tab.removeAttribute("aria-current");
      });
    }
  }

  // Glide the shortest way around the loop to card i.
  function goTo(i) {
    lastInteraction = performance.now();
    var d = (((i - pos) % n) + n) % n;
    if (d > n / 2) d -= n;
    vel = 0;
    if (reduceMotion) {
      pos += d;
      target = null;
      dirty = true;
    } else {
      target = pos + d;
    }
  }

  // Animation loop: glides ease out toward their target; after a drag, momentum
  // slows down with friction and stops wherever it ends up.
  var last = performance.now();
  function frame(now) {
    var dt = Math.min(now - last, 50);
    last = now;
    if (!dragging) {
      if (target !== null) {
        var d = target - pos;
        if (Math.abs(d) < 0.0005) {
          pos = target;
          target = null;
        } else {
          pos += d * (1 - Math.exp(-dt / 150));
        }
        dirty = true;
      } else if (vel) {
        pos += vel * dt;
        vel *= Math.pow(0.93, dt / 16);
        if (Math.abs(vel) < 0.00005) vel = 0;
        dirty = true;
      }
    }
    if (dirty) {
      render();
      dirty = false;
    }
    requestAnimationFrame(frame);
  }

  // Drag: the cards follow the pointer one-to-one, then coast.
  var dragging = false;
  var moved = false;
  var startX = 0;
  var startPos = 0;
  var lastX = 0;
  var lastT = 0;
  function pxPerCard() { return cardW * 0.6 || 300; }

  stage.addEventListener("pointerdown", function (event) {
    if (event.button !== undefined && event.button !== 0) return;
    dragging = true;
    moved = false;
    startX = lastX = event.clientX;
    lastT = performance.now();
    startPos = pos;
    target = null;
    vel = 0;
    lastInteraction = lastT;
  });

  window.addEventListener("pointermove", function (event) {
    if (!dragging) return;
    var dx = event.clientX - startX;
    if (!moved && Math.abs(dx) > 6) {
      moved = true;
      stage.classList.add("is-dragging");
    }
    if (!moved) return;
    var t = performance.now();
    var step = -(event.clientX - lastX) / pxPerCard();
    var instant = step / Math.max(t - lastT, 1);
    vel = vel * 0.6 + instant * 0.4; // smoothed, for the throw
    lastX = event.clientX;
    lastT = t;
    pos = startPos - dx / pxPerCard();
    lastInteraction = t;
    dirty = true;
  });

  function endDrag() {
    if (!dragging) return;
    dragging = false;
    stage.classList.remove("is-dragging");
    // No throw if the pointer paused before letting go.
    if (performance.now() - lastT > 80) vel = 0;
    vel = Math.max(-0.012, Math.min(0.012, vel));
    if (reduceMotion) vel = 0;
    lastInteraction = performance.now();
  }
  window.addEventListener("pointerup", endDrag);
  window.addEventListener("pointercancel", endDrag);
  stage.addEventListener("dragstart", function (event) { event.preventDefault(); });

  // Click a side card to bring it to the middle (ignored right after a drag).
  cards.forEach(function (card, i) {
    card.addEventListener("click", function () {
      if (moved) return;
      goTo(i);
    });
  });

  // Two-finger sideways swipe on a trackpad moves it freely too. Vertical
  // scrolling is left alone so the page still scrolls past it.
  stage.addEventListener(
    "wheel",
    function (event) {
      if (Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return;
      event.preventDefault();
      target = null;
      vel = 0;
      pos += event.deltaX / pxPerCard();
      lastInteraction = performance.now();
      dirty = true;
    },
    { passive: false }
  );

  // Move on by itself, only while on screen and nobody is interacting.
  var onScreen = false;
  var holding = false;
  flow.addEventListener("pointerenter", function () { holding = true; });
  flow.addEventListener("pointerleave", function () { holding = false; });
  flow.addEventListener("focusin", function () { holding = true; });
  flow.addEventListener("focusout", function () { holding = false; });
  // Videos show only their poster until the intro animation has finished AND the
  // carousel is near the screen; then they load, and the middle one plays. That
  // keeps the page's opening animation smooth on a first visit.
  var INTRO_MS = reduceMotion ? 0 : 2300;
  function loadVideos() {
    if (videosReady) return;
    videosReady = true;
    cards.forEach(function (card) {
      var video = card.querySelector("video");
      if (video) video.preload = "auto";
    });
    active = -1; // re-run the play/pause pass now that videos are loading
    dirty = true;
  }
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(
      function (entries) {
        onScreen = entries[0].isIntersecting;
        if (onScreen && !videosReady) {
          setTimeout(loadVideos, Math.max(0, INTRO_MS - performance.now()));
        }
      },
      { rootMargin: "300px 0px" }
    ).observe(flow);
  } else {
    setTimeout(loadVideos, INTRO_MS);
  }
  if (!reduceMotion) {
    setInterval(function () {
      var idle = performance.now() - lastInteraction > ADVANCE_EVERY;
      if (onScreen && !holding && !dragging && target === null && !vel && idle && !document.hidden) {
        goTo(wrap(Math.round(pos) + 1));
      }
    }, 500);
  }

  window.addEventListener("resize", measure);
  measure();
  render();
  requestAnimationFrame(frame);
})();
