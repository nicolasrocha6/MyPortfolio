// Case tile videos on the home page.
// They don't load with the page: each one waits until the intro animation has
// finished AND its tile is near the screen, then loads and plays. That keeps the
// opening animation smooth on a first visit. Tiles that scroll away pause.
// Videos with data-play-times="N" play N times, then stop on their last frame;
// the rest loop. With reduced motion, each shows a still frame instead.
(function () {
  var videos = Array.prototype.slice.call(document.querySelectorAll(".case-media video"));
  if (!videos.length) return;

  var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var INTRO_MS = reduce ? 0 : 2300; // the hero and the case grid finish revealing by then

  // Show the final frame without playing (reduced motion, or autoplay blocked).
  function jumpToEnd(video) {
    video.loop = false;
    var seek = function () {
      video.currentTime = Math.max(0, video.duration - 0.05);
    };
    if (video.readyState >= 1) seek();
    else video.addEventListener("loadedmetadata", seek, { once: true });
  }

  function setUp(video) {
    var times = parseInt(video.getAttribute("data-play-times"), 10) || 0;
    var state = { video: video, times: times, done: false, loaded: false };
    if (times) {
      // Count each loop: when the time jumps back to the start, one play has finished.
      // Turning loop off before the final play lets it end and hold its last frame.
      var played = 1;
      var lastTime = 0;
      video.loop = times > 1;
      video.addEventListener("timeupdate", function () {
        if (video.currentTime + 0.5 < lastTime) {
          played += 1;
          if (played >= times) video.loop = false;
        }
        lastTime = video.currentTime;
      });
      video.addEventListener("ended", function () { state.done = true; });
    }
    return state;
  }

  function start(state) {
    var video = state.video;
    if (!state.loaded) {
      state.loaded = true;
      video.preload = "auto";
      if (reduce) {
        video.preload = "metadata";
        jumpToEnd(video);
        return;
      }
    }
    if (reduce || state.done) return;
    var attempt = video.play();
    if (attempt && attempt.catch) attempt.catch(function () { jumpToEnd(video); });
  }

  function stop(state) {
    if (!state.video.paused) state.video.pause();
  }

  var states = videos.map(setUp);

  function begin() {
    if (!("IntersectionObserver" in window)) {
      states.forEach(start);
      return;
    }
    var io = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          var state = states[videos.indexOf(entry.target)];
          if (entry.isIntersecting) start(state);
          else if (state.loaded) stop(state);
        });
      },
      { rootMargin: "200px 0px" }
    );
    videos.forEach(function (v) { io.observe(v); });
  }

  // Wait out the intro, measured from when the page started loading.
  var wait = Math.max(0, INTRO_MS - performance.now());
  setTimeout(begin, wait);
})();
