// The flock: every chicken in the guest book, shared by the book (guestbook.js)
// and the chicken strip at the bottom of every page.
//
// Storage is a mockup: saved chickens live only in this browser (localStorage),
// so each visitor sees the samples plus their own. Swapping in real storage later
// means changing all() and add() here, nothing else.
//
// Also builds the chicken strip: any element with data-flock-strip gets a thin,
// slowly drifting row of chickens (just the drawings, faded back as decoration),
// which refreshes when someone adds one.
(function () {
  var STORE = "guestbook-mock-v1";
  var INK = "#3a3a3a"; // the one pen color: dark gray

  // A simple line-drawn chicken, in the same dark gray pen visitors get
  function chickenSVG(tilt) {
    return (
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 170" fill="none" stroke="' + INK +
      '" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round">' +
      '<g transform="rotate(' + tilt + ' 100 95)">' +
      '<path d="M56 98 C40 90 34 70 44 62 C47 78 54 85 62 87" />' +
      '<path d="M55 100 C50 70 80 56 110 66 C116 46 138 38 150 54 C158 66 151 80 141 86 C151 110 121 129 90 125 C68 122 57 112 55 100 Z" />' +
      '<path d="M137 44 C137 33 147 33 147 42 C151 33 161 38 155 48" />' +
      '<path d="M156 58 L170 62 L156 67" />' +
      '<circle cx="146" cy="57" r="2.6" fill="' + INK + '" stroke="none" />' +
      '<path d="M78 93 C88 83 105 87 109 100 C97 106 86 103 78 93 Z" />' +
      '<path d="M92 125 L89 146 M82 148 L97 148 M110 123 L113 145 M106 147 L120 147" />' +
      "</g></svg>"
    );
  }

  // TODO: replace these samples with your own first chickens.
  var SAMPLES = [
    { date: "2026-11-02", img: chickenSVG(-4) },
    { date: "2026-11-14", img: chickenSVG(3) },
    { date: "2026-11-27", img: chickenSVG(-1) }
  ].map(function (s) {
    return { date: s.date, img: "data:image/svg+xml;charset=utf-8," + encodeURIComponent(s.img), sample: true };
  });

  function loadSaved() {
    try { return JSON.parse(localStorage.getItem(STORE) || "[]"); } catch (e) { return []; }
  }

  var flock = {
    INK: INK,
    all: function () { return SAMPLES.concat(loadSaved()); },
    add: function (entry) {
      var saved = loadSaved();
      saved.push(entry);
      try { localStorage.setItem(STORE, JSON.stringify(saved)); } catch (e) {}
      document.dispatchEvent(new CustomEvent("flock:change"));
    }
  };
  window.GuestFlock = flock;

  // ---------------------------------------------------------------- the strip

  var reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var SPEED = 28; // px per second

  function buildStrip(strip) {
    var track = strip.querySelector("[data-flock-track]");
    if (!track) {
      track = document.createElement("ul");
      track.className = "flock-track";
      track.setAttribute("data-flock-track", "");
      strip.appendChild(track);
    }
    track.classList.remove("is-moving");
    track.textContent = "";
    var chickens = flock.all();
    if (!chickens.length) return;

    function item(c, hidden) {
      var li = document.createElement("li");
      li.className = "flock-chicken";
      if (hidden) li.setAttribute("aria-hidden", "true");
      var img = document.createElement("img");
      img.src = c.img;
      img.alt = hidden ? "" : "A chicken drawn by a visitor";
      img.loading = "lazy";
      img.decoding = "async";
      img.draggable = false;
      li.appendChild(img);
      return li;
    }

    // One full set for screen readers, then repeats (hidden) until the row is
    // wider than the screen, then the whole row once more so it loops seamlessly.
    chickens.forEach(function (c) { track.appendChild(item(c, false)); });
    if (reduceMotion) {
      strip.classList.add("is-still");
      return;
    }
    var setWidth = track.scrollWidth || 1;
    var repeats = Math.max(0, Math.ceil(window.innerWidth / setWidth) - 1);
    for (var r = 0; r < repeats; r++) chickens.forEach(function (c) { track.appendChild(item(c, true)); });
    Array.prototype.slice.call(track.children).forEach(function (li) {
      var copy = li.cloneNode(true);
      copy.setAttribute("aria-hidden", "true");
      copy.querySelector("img").alt = "";
      track.appendChild(copy);
    });
    var loop = track.scrollWidth / 2;
    track.style.setProperty("--flock-duration", Math.round(loop / SPEED) + "s");
    track.classList.add("is-moving");
  }

  function buildAll() {
    Array.prototype.forEach.call(document.querySelectorAll("[data-flock-strip]"), buildStrip);
  }

  var resizeTimer;
  window.addEventListener("resize", function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(buildAll, 200);
  });
  document.addEventListener("flock:change", buildAll);
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", buildAll);
  else buildAll();
})();
