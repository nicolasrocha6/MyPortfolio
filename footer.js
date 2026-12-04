// Footer: the email button copies the address (and rolls to "Copied"), and the
// logo's chicken, in pixels, lives along the footer line under a little farm
// fence. It struts, pecks, looks around and turns at the ends. Click to drop
// feed and it runs over to eat; click the chicken and it hops.
(function () {
  var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // --- Copy the email -------------------------------------------------------
  // The link is a plain mailto: without JavaScript. With it, a click copies the
  // address instead; if the clipboard is unavailable, the mailto: goes ahead.
  var email = document.querySelector("[data-copy-email]");
  if (email) {
    var address = email.textContent.trim();
    var word = function (text, cls) {
      var w = document.createElement("span");
      w.className = "roll-word " + cls;
      text.split("").forEach(function (ch, i) {
        var c = document.createElement("span");
        c.textContent = ch;
        c.style.setProperty("--i", i);
        w.appendChild(c);
      });
      return w;
    };
    var icon = '<svg class="footer-email-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true">' +
      '<rect x="5" y="5" width="9" height="9" rx="2"/><path d="M11 5V3.5A1.5 1.5 0 0 0 9.5 2h-6A1.5 1.5 0 0 0 2 3.5v6A1.5 1.5 0 0 0 3.5 11H5"/></svg>';
    var roll = document.createElement("span");
    roll.className = "roll";
    roll.setAttribute("aria-hidden", "true");
    roll.appendChild(word(address, "roll-word--main"));
    roll.appendChild(word("Copied to clipboard", "roll-word--alt"));
    email.textContent = "";
    email.insertAdjacentHTML("afterbegin", icon);
    email.appendChild(roll);
    email.setAttribute("aria-label", "Copy email address, " + address);
    var live = document.createElement("span");
    live.className = "visually-hidden";
    live.setAttribute("aria-live", "polite");
    email.after(live);

    var timer;
    email.addEventListener("click", function (event) {
      if (!navigator.clipboard || !window.isSecureContext) return; // let mailto: open
      event.preventDefault();
      navigator.clipboard.writeText(address).then(function () {
        email.classList.add("is-copied");
        live.textContent = "Email address copied";
        clearTimeout(timer);
        timer = setTimeout(function () {
          email.classList.remove("is-copied");
          live.textContent = "";
        }, 1800);
      }, function () {
        location.href = email.href;
      });
    });
  }


  // --- The black band and its pixel edge ------------------------------------
  var footer = document.querySelector(".site-footer");
  var ground = document.querySelector("[data-footer-ground]");
  if (!footer || !ground) return;

  var dpr = Math.min(2, window.devicePixelRatio || 1);
  var makeCanvas = function (cls) {
    var cv = document.createElement("canvas");
    cv.className = cls;
    cv.setAttribute("aria-hidden", "true");
    footer.prepend(cv);
    return cv;
  };
  var stage = makeCanvas("footer-stage");
  var dither = makeCanvas("footer-dither");
  var dctx = dither.getContext("2d");
  var sctx = stage.getContext("2d");
  var css = getComputedStyle(footer);
  var BLACK = css.getPropertyValue("--bg").trim() || "#0a0b0a";

  // The edge: a little pixel farm in silhouette. A rail fence runs along the
  // top of the band with grass growing in tufts at its foot, all in the band's
  // black. Hashed from the column, so it stays put on resize. "reveal" grows
  // it out of the ground when it is first seen, and the tall blades sway.
  var U = 3; // screen pixels per farm pixel
  var reveal = reduce ? 1 : 0;
  var hash = function (x, y) {
    var n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
    return n - Math.floor(n);
  };
  var noise = function (x) {
    var i = Math.floor(x), f = x - i;
    f = f * f * (3 - 2 * f);
    return hash(i, 7) * (1 - f) + hash(i + 1, 7) * f;
  };
  var grassAt = function (i) {
    if (noise(i / 5) < 0.3) return 0; // bare patches between the tufts
    var r = hash(i, 3);
    return r < 0.32 ? 1 : r < 0.56 ? 2 : r < 0.7 ? 3 : r < 0.77 ? 4 : 0;
  };
  // Dark mode: the sky over the fence is early night (styles.css), with a
  // pixel crescent moon hanging over the right side.
  var isDark = function () {
    return document.documentElement.getAttribute("data-theme") === "dark";
  };
  var MOON = [
    "....#####...",
    "..####......",
    ".####.......",
    ".###........",
    "####........",
    "####........",
    "####........",
    "####........",
    ".####......#",
    ".#####....##",
    "..#########.",
    "....#####...",
  ];
  var drawMoon = function (w) {
    var M = 3; // screen pixels per moon pixel
    var mx = Math.round((w * 0.8) / M) * M, my = 24;
    // A soft glow: round, in pixels, fading out in a few steps
    var cx = 6, cy = 6;
    for (var gy = -6; gy < 18; gy++) {
      for (var gx = -6; gx < 18; gx++) {
        var d = Math.hypot(gx + 0.5 - cx, gy + 0.5 - cy);
        if (d < 6 || d > 12) continue;
        var a = d < 8 ? 0.09 : d < 10 ? 0.05 : 0.025;
        dctx.fillStyle = "rgba(236, 232, 200, " + a + ")";
        dctx.fillRect(mx + gx * M, my + gy * M, M, M);
      }
    }
    for (var r = 0; r < MOON.length; r++) {
      for (var c = 0; c < MOON[r].length; c++) {
        if (MOON[r][c] !== "#") continue;
        // Lit edge bright, inner edge a touch dimmer, so it reads round
        var inner = c > 0 && MOON[r][c - 1] === "#" && c + 1 < MOON[r].length && MOON[r][c + 1] !== "#";
        dctx.fillStyle = inner ? "#cfc9a6" : "#f3eed3";
        dctx.fillRect(mx + c * M, my + r * M, M, M);
      }
    }
  };
  var drawDither = function (now) {
    var w = footer.clientWidth;
    var h = parseFloat(css.getPropertyValue("--dither")) || 72;
    if (dither.width !== Math.round(w * dpr) || dither.height !== Math.round(h * dpr)) {
      dither.width = Math.round(w * dpr);
      dither.height = Math.round(h * dpr);
    }
    dctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    dctx.clearRect(0, 0, w, h);
    if (isDark()) drawMoon(w);
    dctx.fillStyle = BLACK;
    var grow = function (n) { return Math.round(n * reveal); };

    // Fence: posts every 22 farm pixels, two rails between them
    var postH = grow(13), postW = 2;
    for (var px0 = 7; px0 * U < w; px0 += 22) {
      dctx.fillRect(px0 * U, h - postH * U, postW * U, postH * U);
      if (postH >= 13) dctx.fillRect((px0 + 0.5) * U, h - 14 * U, U, U); // a cap
    }
    if (postH >= 11) dctx.fillRect(0, h - 11 * U, w, U);
    if (postH >= 6) dctx.fillRect(0, h - 6 * U, w, U);

    // Grass tufts; the tall blades lean with the wind
    var t = (now || 0) / 1000;
    for (var i = 0; i * U < w; i++) {
      var g = grow(grassAt(i));
      for (var k = 0; k < g; k++) {
        var lean = k >= 2 && !reduce ? Math.round(Math.sin(t * 1.6 + i * 0.35) * 0.9 * (k - 1) / 2) : 0;
        dctx.fillRect((i + lean) * U, h - (k + 1) * U, U, U);
      }
    }
  };

  // --- The pixel chicken ----------------------------------------------------
  // The logo's chicken, pixelated: same silhouette, light on the black band,
  // facing right. Rows 0-5 from column 15 are the head, which moves on its
  // own (thrusts forward with each step, jerks around when looking, dips to
  // peck). The legs are worked out live from where each foot is in its stride,
  // so the same legs stroll, sprint and tuck up for a hop.
  var P = 2; // screen pixels per sprite pixel
  var BODY = [
    "..#...............####...",
    ".####.............#####..",
    ".#####............#####..",
    "..#####..........#######.",
    "...#####.........#######.",
    "..######........#######..",
    "..#####################..",
    "..#####################..",
    "..####################...",
    "..####################...",
    "...##################....",
    "...#################.....",
    "....################.....",
    "......##############.....",
    "........############.....",
    ".........###########.....",
    "...........########......",
    "............######.......",
  ];
  var COLS = 25, ROWS = BODY.length, LEG = 4, EYE = [2, 20];
  var HIPS = [13, 15]; // side on, the legs come from nearly the same point
  var REACH = LEG + 0.5; // hip to foot when the leg is straight
  var INK = "#eceeeb", WING = "#b4b9b3", FEATHER = "#d3d6d1";
  var HEART = [".R.R.", "RRRRR", ".RRR.", "..R.."];
  var SW = COLS * P, SH = (ROWS + LEG) * P;

  // Where each foot is in the cycle. g is the gait: s, how far the foot
  // reaches either side of the hip; duty, the share of the cycle it spends on
  // the ground; lift, how high it comes up. On the ground it slides back at
  // exactly the speed the body moves, so it stays planted; in the air it
  // lifts up behind (toes curled), swings through and reaches out to land.
  var footAt = function (phase, g) {
    if (phase < g.duty) return { x: g.s - (2 * g.s * phase) / g.duty, y: 0, down: true };
    var t = (phase - g.duty) / (1 - g.duty);
    var e = t * t * (3 - 2 * t);
    return { x: -g.s + 2 * g.s * Math.pow(e, 1.4), y: -Math.sin(Math.PI * Math.pow(t, 0.8)) * g.lift, down: false };
  };

  // pose: { bob, crouch, hop, tilt, hx, hy (head), tail, wing (0 folded .. 1 up), feet: [{x, y, down}], blink }
  var drawChicken = function (ctx, x, dir, pose) {
    var X = Math.round(x / P) * P;
    var gx = function (c) { return dir > 0 ? X + c * P : X + (COLS - 1 - c) * P; };
    var gy = function (r) { return floorY + r * P; }; // r < 0 is above the floor
    var top = -(ROWS + LEG) + pose.crouch - pose.bob - pose.hop;
    var shear = function (c) { return Math.round((c - 12) * pose.tilt); };
    var dot = function (c, r) { ctx.fillRect(gx(Math.round(c)), gy(Math.round(r)), P, P); };
    var line = function (x0, y0, x1, y1) {
      var n = Math.max(1, Math.round(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
      for (var k = 0; k <= n; k++) dot(x0 + ((x1 - x0) * k) / n, y0 + ((y1 - y0) * k) / n);
    };
    ctx.fillStyle = INK;

    // Legs: hip to foot, bending backward at the ankle when the foot is close
    HIPS.forEach(function (hc, n) {
      var hy = top + ROWS - 1 + shear(hc);
      var f = pose.feet[n];
      var fx = hc + f.x, fy = -1 + f.y - pose.hop;
      var dx = fx - hc, dy = fy - hy, d = Math.hypot(dx, dy) || 1;
      var bend = Math.sqrt(Math.max(0, (REACH / 2) * (REACH / 2) - (d / 2) * (d / 2)));
      var nx = -dy / d, ny = dx / d;
      if (nx > 0) { nx = -nx; ny = -ny; } // the joint points backward
      var jx = hc + dx / 2 + nx * bend, jy = hy + dy / 2 + ny * bend;
      line(hc, hy, jx, jy);
      line(jx, jy, fx, fy);
      fx = Math.round(fx); fy = Math.round(fy);
      if (f.down) { dot(fx + 1, fy); dot(fx + 2, fy); dot(fx - 1, fy); } // toes spread
      else { dot(fx + 1, fy + 1); } // curled
    });

    // Body (the tail bounces on its own), then the head over it
    for (var r = 0; r < ROWS; r++) {
      for (var c = 0; c < COLS; c++) {
        if (BODY[r][c] !== "#" || (r <= 5 && c >= 15)) continue;
        var tail = c <= 8 && r <= 8 ? pose.tail : 0;
        dot(c, top + r + shear(c) + tail);
        if (tail && r >= 7) dot(c, top + r + shear(c)); // no seam where the tail bends
      }
    }
    for (r = 0; r <= 5; r++) {
      for (c = 15; c < COLS; c++) {
        if (BODY[r][c] !== "#") continue;
        dot(c + pose.hx, top + r + pose.hy + shear(c));
        // Fill the neck between the head and where it sits, so it never notches
        var n = Math.max(Math.abs(pose.hx), Math.abs(pose.hy));
        if (r >= 4) for (var k = 0; k < n; k++) {
          dot(c + Math.round(pose.hx * k / n), top + r + Math.round(pose.hy * k / n) + shear(c));
        }
      }
    }
    // The wing: a triangle hinged along the back that beats up above it;
    // folded, it is part of the silhouette
    if (pose.wing > 0.15) {
      ctx.fillStyle = WING;
      var bx0 = 9, bx1 = 15, by = top + 6;
      var tx = 9 - pose.wing * 3, ty = by - pose.wing * 8;
      for (var wr = Math.min(by, Math.round(ty)); wr <= Math.max(by, Math.round(ty)); wr++) {
        var t = (wr - by) / (ty - by || 1);
        if (t < 0 || t > 1) continue;
        var l = bx0 + (tx - bx0) * t, rr = bx1 + (tx - bx1) * t;
        for (c = Math.round(Math.min(l, rr)); c <= Math.round(Math.max(l, rr)); c++) dot(c, wr + shear(c));
      }
    }
    if (!pose.blink) {
      ctx.fillStyle = BLACK;
      dot(EYE[1] + pose.hx, top + EYE[0] + pose.hy + shear(EYE[1]));
    }
  };

  // --- World ----------------------------------------------------------------
  var W = 0, H = 0, floorY = 0;
  var size = function () {
    W = footer.clientWidth;
    H = footer.clientHeight;
    floorY = ground.offsetTop + ground.offsetHeight;
    stage.width = Math.round(W * dpr);
    stage.height = Math.round(H * dpr);
    sctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    sctx.imageSmoothingEnabled = false;
    drawDither(performance.now());
  };
  size();

  var rand = function (a, b) { return a + Math.random() * (b - a); };
  var hen = {
    x: rand(0.55, 0.8) * (W - SW),
    dir: -1,
    mode: "walk", // walk | dash | look | peck | seek | eat
    until: 0,
    target: null,
    eatAt: 0,
    phase: 0, // where the legs are in their cycle, 0..1
    hop: 0, hopV: 0, hops: 0, // hop height in px, its speed, hops still to do
    crouchAt: -1e9, landAt: -1e9,
    look: { hx: 0, hy: 0, next: 0 },
    peckAt: 0,
    dustAt: 0,
  };
  var pellets = []; // { x, y, vy, landed }
  var bits = []; // crumbs, dust and hearts: { x, y, vx, vy, life, kind }
  var GRAVITY = 1400;

  // Where the beak is, for lining up with a pellet
  var beakX = function () { return hen.dir > 0 ? hen.x + (COLS - 1) * P : hen.x; };

  var hop = function (now, times) {
    if (hen.hop > 0 || now - hen.crouchAt < 120) return;
    hen.hops = times;
    hen.crouchAt = now; // a quick crouch, then up
  };
  var dust = function (x, n, spread) {
    for (var k = 0; k < n; k++) {
      bits.push({ x: x + rand(-3, 3), y: floorY - P, vx: rand(-1, 1) * spread, vy: rand(-36, -12), life: rand(0.3, 0.5), kind: "dust" });
    }
  };

  var chooseIdle = function (now) {
    var r = Math.random();
    if (hen.mode === "walk" && r < 0.4) { hen.mode = "peck"; hen.peckAt = now; hen.until = now + 320 * Math.round(rand(2, 5)); }
    else if (hen.mode === "walk" && r < 0.62) { hen.mode = "look"; hen.until = now + rand(900, 1800); }
    else if (hen.mode === "walk" && r < 0.7) { hop(now, 1); hen.until = now + rand(1500, 3000); }
    else if (hen.mode === "walk" && r < 0.8) { hen.mode = "dash"; hen.until = now + rand(900, 1800); } // zoomies
    else {
      if (hen.mode === "look" && Math.random() < 0.5) hen.dir *= -1;
      hen.mode = "walk";
      hen.until = now + rand(2500, 6000);
    }
  };

  var nearestPellet = function () {
    var best = null, bestD = Infinity;
    pellets.forEach(function (p) {
      if (!p.landed) return;
      var d = Math.abs(p.x - beakX());
      if (d < bestD) { bestD = d; best = p; }
    });
    return best;
  };

  var step = function (now, dt) {
    // Pellets fall, bounce once, and settle on the floor
    pellets.forEach(function (p) {
      if (p.landed) return;
      p.vy += GRAVITY * dt;
      p.y += p.vy * dt;
      if (p.y >= floorY - 2 * P) {
        p.y = floorY - 2 * P;
        if (p.vy > 260) p.vy = -p.vy * 0.28;
        else { p.vy = 0; p.landed = true; }
      }
    });
    bits = bits.filter(function (b) {
      b.life -= dt;
      b.x += b.vx * dt;
      b.vy += (b.kind === "heart" ? -20 : b.kind === "dust" ? 30 : b.kind === "feather" ? 90 : GRAVITY * 0.6) * dt;
      if (b.kind === "feather") { b.vy = Math.min(b.vy, 40); b.vx *= 1 - dt * 1.5; b.x += Math.sin(b.life * 8 + b.seed) * 0.4; }
      b.y += b.vy * dt;
      if (b.kind === "crumb" && b.y > floorY - P) { b.y = floorY - P; b.vx *= 0.8; }
      return b.life > 0;
    });

    // Hopping: crouch for a beat, spring up, land with a squash and a puff
    if (hen.hops > 0 && hen.hop === 0 && now - hen.crouchAt > 90 && now - hen.landAt > 140) {
      hen.hops--;
      hen.hopV = 230;
      hen.hop = 0.01;
    }
    if (hen.hop > 0) {
      hen.hopV -= GRAVITY * dt;
      hen.hop += hen.hopV * dt;
      if (hen.hop <= 0) {
        hen.hop = 0;
        hen.landAt = now;
        dust(hen.x + SW / 2, 4, 40);
        if (hen.hops > 0) hen.crouchAt = now + 60;
      }
    }

    // Food beats everything else
    if (hen.mode !== "eat") {
      var food = nearestPellet();
      if (food) { hen.mode = "seek"; hen.target = food; }
      else if (hen.mode === "seek") { hen.mode = "walk"; hen.until = now + rand(1500, 3000); }
    }

    var speed = 0;
    if (hen.mode === "seek") {
      var dx = hen.target.x - beakX();
      if (Math.abs(dx) < 4) {
        hen.mode = "eat";
        hen.eatAt = now;
      } else {
        hen.dir = dx > 0 ? 1 : -1;
        speed = Math.min(120, 40 + Math.abs(dx) * 1.2); // sprints from afar, slows to arrive
      }
    } else if (hen.mode === "eat") {
      // Three quick pecks; the pellet goes on the second
      var e = now - hen.eatAt;
      if (e > 200 && pellets.indexOf(hen.target) !== -1) {
        pellets.splice(pellets.indexOf(hen.target), 1);
        for (var k = 0; k < 4; k++) {
          bits.push({ x: hen.target.x, y: floorY - 2 * P, vx: rand(-50, 50), vy: rand(-180, -70), life: 0.5, kind: "crumb" });
        }
        if (!pellets.length) {
          bits.push({ x: hen.x + SW / 2 - 5, y: floorY - SH - 14, vx: 0, vy: -18, life: 1.2, kind: "heart" });
          hen.happy = true;
        }
      }
      if (e > 420) {
        hen.mode = "walk";
        hen.until = now + rand(1500, 3500);
        if (hen.happy) { hen.happy = false; hop(now, 2); }
      }
    } else if (hen.mode === "walk" || hen.mode === "dash") {
      speed = hen.mode === "dash" ? 115 : 24;
      if (now >= hen.until) { if (hen.mode === "dash") hen.mode = "look"; chooseIdle(now); }
    } else if (now >= hen.until) {
      chooseIdle(now);
    }
    hen.x += hen.dir * speed * dt;
    var roams = hen.mode === "walk" || hen.mode === "dash";
    if (hen.x <= 0) { hen.x = 0; if (roams) hen.dir = 1; }
    if (hen.x >= W - SW) { hen.x = W - SW; if (roams) hen.dir = -1; }
    hen.speed = speed;
    // The cycle advances with the distance covered, so planted feet never skate
    var g = gait(speed);
    hen.phase = (hen.phase + (speed * dt) / ((2 * g.s * P) / g.duty)) % 1;
    // Running sheds the odd feather
    if (speed > 70 && Math.random() < dt * 3) {
      bits.push({ x: hen.x + SW / 2 - hen.dir * 12, y: floorY - SH + 12, vx: -hen.dir * rand(20, 60), vy: rand(-70, -30), life: rand(0.9, 1.4), kind: "feather", seed: Math.random() * 6 });
    }
    if (speed > 70 && hen.hop === 0 && now - hen.dustAt > 110) {
      hen.dustAt = now;
      dust(hen.x + SW / 2 - hen.dir * 10, 1, 25);
    }
  };

  // Gait by speed: a short, careful stride for strolling, long bounding
  // strides for running, blended in between
  var gait = function (speed) {
    var k = Math.max(0, Math.min(1, (speed - 24) / 76));
    return { k: k, s: 1.4 + 2 * k, duty: 0.62 - 0.24 * k, lift: 1 + 1.5 * k };
  };

  var pose = function (now) {
    var moving = hen.speed > 0;
    var stand = [{ x: -1, y: 0, down: true }, { x: 1, y: 0, down: true }];
    var o = { bob: 0, crouch: 0, hop: Math.round(hen.hop / P), tilt: 0, hx: 0, hy: 0, tail: 0, wing: 0, feet: stand, blink: false };
    if (moving) {
      var g = gait(hen.speed), ph = hen.phase;
      o.feet = [footAt(ph, g), footAt((ph + 0.5) % 1, g)];
      var u = (ph * 2) % 1; // 0 as each foot lands
      // Running: body up between strides, leaning in, neck out, wing beating,
      // tail bouncing a beat behind. Walking: a dip as each foot lands and a
      // head that thrusts forward with it.
      o.bob = Math.round(g.k * 2 * Math.sin(Math.PI * u)) - (g.k < 0.4 && u < 0.18 ? 1 : 0);
      o.tilt = 0.07 * g.k;
      o.hx = g.k > 0.4 ? 2 : u < 0.35 ? 1 : 0;
      o.hy = g.k > 0.4 ? 1 : 0;
      o.tail = Math.round(-g.k * 1.4 * Math.sin(Math.PI * 2 * u - 1.2));
      if (g.k > 0.4) o.wing = Math.max(0, Math.sin(Math.PI * 2 * ph * 2));
    }
    if (hen.mode === "peck" || hen.mode === "eat") {
      var period = hen.mode === "eat" ? 140 : 320;
      var t = ((now - (hen.mode === "eat" ? hen.eatAt : hen.peckAt)) % period) / 120;
      var dip = t < 1 ? Math.sin(Math.PI * t) : 0;
      o.hy = Math.round(dip * 7);
      o.hx = Math.round(dip * 2);
      o.tilt = dip * 0.15;
    }
    if (hen.mode === "look") {
      if (now > hen.look.next) {
        var spots = [[0, 0], [1, -1], [0, -1], [-1, 0], [1, 0]];
        var sp = spots[Math.floor(Math.random() * spots.length)];
        hen.look = { hx: sp[0], hy: sp[1], next: now + rand(220, 600) };
      }
      o.hx = hen.look.hx; o.hy = hen.look.hy;
    }
    // Crouch before a hop, squash after landing, stretch on the way up
    var sinceCrouch = now - hen.crouchAt, sinceLand = now - hen.landAt;
    if (hen.hop === 0 && sinceCrouch >= 0 && sinceCrouch < 90) o.crouch = 2;
    if (sinceLand < 120) o.crouch = sinceLand < 60 ? 2 : 1;
    if (hen.hop > 0) {
      o.tilt = hen.hopV > 0 ? -0.08 : 0.04;
      o.hy = hen.hopV > 0 ? -1 : 0;
      // Feet tucked on the way up, reaching for the ground on the way down; wings beating
      o.feet = hen.hopV > 0
        ? [{ x: 1, y: -2, down: false }, { x: -1, y: -1, down: false }]
        : [{ x: 0, y: 0, down: false }, { x: 1, y: -1, down: false }];
      o.wing = Math.abs(Math.sin(now / 45));
    }
    o.blink = !moving && (now % 2600) < 120;
    return o;
  };

  var render = function (now) {
    sctx.clearRect(0, 0, W, H);
    // The floor: a dashed pixel line, full width
    sctx.fillStyle = "#262a26";
    for (var fx = 0; fx < W; fx += 4 * P) sctx.fillRect(fx, floorY, 2 * P, P);
    pellets.forEach(function (p) {
      sctx.fillStyle = "#f5b83d";
      sctx.fillRect(Math.round(p.x / P) * P - P, Math.round(p.y / P) * P, 2 * P, 2 * P);
    });
    bits.forEach(function (b) {
      var bx = Math.round(b.x / P) * P, by = Math.round(b.y / P) * P;
      if (b.kind === "heart") {
        sctx.globalAlpha = Math.min(1, b.life * 2);
        sctx.fillStyle = "#e5484d";
        for (var r = 0; r < 4; r++) for (var c = 0; c < 5; c++) {
          if (HEART[r][c] === "R") sctx.fillRect(bx + c * P, by + r * P, P, P);
        }
        sctx.globalAlpha = 1;
      } else if (b.kind === "dust") {
        sctx.globalAlpha = Math.min(1, b.life * 3) * 0.7;
        sctx.fillStyle = "#4a504a";
        sctx.fillRect(bx, by, P, P);
        sctx.globalAlpha = 1;
      } else if (b.kind === "feather") {
        // Flutters: flips between lying flat and standing on end as it drifts
        sctx.globalAlpha = Math.min(1, b.life * 2);
        sctx.fillStyle = FEATHER;
        var flat = Math.sin(now / 90 + b.seed) > 0;
        sctx.fillRect(bx, by, flat ? 2 * P : P, flat ? P : 2 * P);
        sctx.globalAlpha = 1;
      } else {
        sctx.fillStyle = "#c9932c";
        sctx.fillRect(bx, by, P, P);
      }
    });
    drawChicken(sctx, hen.x, hen.dir, pose(now));
  };

  // --- Feeding --------------------------------------------------------------
  var hint = document.createElement("span");
  hint.className = "footer-hint";
  var touch = window.matchMedia && window.matchMedia("(pointer: coarse)").matches;
  hint.textContent = " · " + (touch ? "Tap" : "Click") + " anywhere down here to feed the chicken";
  var copyright = footer.querySelector(":scope > p");

  if (!reduce) {
    footer.classList.add("is-feedable");
    if (copyright) copyright.appendChild(hint);
    footer.addEventListener("click", function (event) {
      if (event.target.closest("a, button")) return;
      var r = footer.getBoundingClientRect();
      var x = event.clientX - r.left;
      var y = Math.min(event.clientY - r.top, floorY - 60);
      for (var k = 0; k < 5; k++) {
        pellets.push({ x: Math.max(4, Math.min(W - 4, x + rand(-16, 16))), y: y + rand(-6, 6), vy: rand(-180, -40), landed: false });
      }
      if (x > hen.x - 6 && x < hen.x + SW + 6 && event.clientY - r.top > floorY - SH - 10) hop(performance.now(), 1);
      hint.classList.add("is-done");
    });
  }

  // --- Loop: only while the footer is on screen ---------------------------
  var running = false, last = 0, raf = 0, revealStart = 0, windAt = 0;
  var tick = function (now) {
    var dt = Math.min(0.05, (now - (last || now)) / 1000);
    last = now;
    if (reveal < 1) {
      if (!revealStart) revealStart = now;
      // Chunky steps, so the edge builds up a few pixels at a time
      reveal = Math.min(1, Math.ceil(((now - revealStart) / 900) * 8) / 8);
      drawDither(now);
    } else if (now - windAt > 120) {
      windAt = now; // the grass sways a few frames a second, like the rest of it
      drawDither(now);
    }
    step(now, dt);
    render(now);
    if (running) raf = requestAnimationFrame(tick);
  };
  var start = function () {
    if (running) return;
    running = true;
    last = 0;
    raf = requestAnimationFrame(tick);
  };
  var stop = function () {
    running = false;
    cancelAnimationFrame(raf);
  };

  if (reduce) {
    render(0);
  } else if ("IntersectionObserver" in window) {
    new IntersectionObserver(function (entries) {
      entries[0].isIntersecting ? start() : stop();
    }, { rootMargin: "80px 0px" }).observe(footer);
  } else {
    start();
  }

  // Switching themes changes the sky's height and whether the moon is out
  new MutationObserver(function () {
    size();
    if (!running) render(performance.now());
  }).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

  var resizeTimer;
  window.addEventListener("resize", function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () {
      size();
      hen.x = Math.min(hen.x, W - SW);
      if (!running) render(performance.now());
    }, 100);
  });
})();
