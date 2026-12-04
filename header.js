// Header and hero behavior from the Figma design:
// dark-mode toggle, Menu dropdown,
// and the 16-week GitHub contribution grid.
(function () {
  var GITHUB_USER = "nicolasrocha6";

  // Dark mode: remembers the choice, otherwise follows the system setting.
  var root = document.documentElement;
  var toggle = document.querySelector("[data-theme-toggle]");
  var saved = null;
  try { saved = localStorage.getItem("theme"); } catch (e) {}
  var prefersDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
  var setTheme = function (theme) {
    root.setAttribute("data-theme", theme);
    if (toggle) toggle.setAttribute("aria-pressed", String(theme === "dark"));
  };
  setTheme(saved || (prefersDark ? "dark" : "light"));
  if (toggle) {
    toggle.addEventListener("click", function () {
      var next = root.getAttribute("data-theme") === "dark" ? "light" : "dark";
      setTheme(next);
      try { localStorage.setItem("theme", next); } catch (e) {}
    });
  }

  // 100vw includes the scrollbar, so full-width strips use
  // calc(100vw - var(--scrollbar)) to never make the page scroll sideways.
  var setScrollbar = function () {
    root.style.setProperty("--scrollbar", window.innerWidth - root.clientWidth + "px");
  };
  setScrollbar();
  window.addEventListener("resize", setScrollbar);
  window.addEventListener("load", setScrollbar);

  // Menu dropdown
  var menuButton = document.querySelector("[data-menu-button]");
  var menuPanel = menuButton && document.getElementById(menuButton.getAttribute("aria-controls"));
  if (menuButton && menuPanel) {
    // The animation is all CSS, keyed off .menu.is-open; each link gets its
    // place in the stack (--i) so they spring out and tuck back in turn.
    var menu = menuButton.closest(".menu") || menuButton.parentNode;
    var links = Array.prototype.slice.call(menuPanel.querySelectorAll("a"));
    links.forEach(function (link, i) {
      link.style.setProperty("--i", i);
      link.style.setProperty("--n", links.length);
    });
    menuPanel.hidden = false;
    menuPanel.inert = true;

    // Rolling label: "Menu" rolls up and "Close" rolls in from below, letter by
    // letter, like the digits on a counter. Built here so the HTML stays plain.
    var labelText = Array.prototype.find.call(menuButton.childNodes, function (n) {
      return n.nodeType === 3 && n.textContent.trim();
    });
    if (labelText) {
      var word = function (text, cls) {
        var w = document.createElement("span");
        w.className = "menu-word " + cls;
        text.split("").forEach(function (ch, i) {
          var c = document.createElement("span");
          c.textContent = ch;
          c.style.setProperty("--i", i);
          w.appendChild(c);
        });
        return w;
      };
      var label = document.createElement("span");
      label.className = "menu-label";
      label.setAttribute("aria-hidden", "true");
      label.appendChild(word(labelText.textContent.trim(), "menu-word--closed"));
      label.appendChild(word("Close", "menu-word--open"));
      menuButton.setAttribute("aria-label", labelText.textContent.trim());
      menuButton.replaceChild(label, labelText);
    }
    var isOpen = function () { return menu.classList.contains("is-open"); };
    var setOpen = function (open) {
      menu.classList.toggle("is-open", open);
      menuButton.setAttribute("aria-expanded", String(open));
      menuPanel.inert = !open;
    };
    menuButton.addEventListener("click", function (event) {
      event.stopPropagation();
      setOpen(!isOpen());
    });
    menuPanel.addEventListener("click", function (event) {
      if (event.target.closest("a")) setOpen(false);
    });
    document.addEventListener("click", function (event) {
      if (isOpen() && !menuPanel.contains(event.target)) setOpen(false);
    });
    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && isOpen()) {
        setOpen(false);
        menuButton.focus();
      }
    });
  }

  // GitHub grid: one column per week (Sunday to Saturday), 16 weeks, ending today.
  // Counts come from a public contributions API; if it is unreachable,
  // the grid still shows, with every day empty.
  var grid = document.querySelector("[data-github-grid]");
  if (grid) {
    var pad = function (n) { return (n < 10 ? "0" : "") + n; };
    var isoDate = function (d) {
      return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
    };

    var today = new Date();
    today.setHours(0, 0, 0, 0);
    var start = new Date(today);
    start.setDate(start.getDate() - start.getDay() - 15 * 7);

    var cells = {};
    for (var d = new Date(start); d <= today; d.setDate(d.getDate() + 1)) {
      var cell = document.createElement("span");
      cell.className = "github-cell";
      cell.title = isoDate(d) + " · 0 contributions";
      grid.appendChild(cell);
      cells[isoDate(d)] = cell;
    }

    if (window.fetch) {
      fetch("https://github-contributions-api.jogruber.de/v4/" + GITHUB_USER + "?y=last")
        .then(function (res) { return res.ok ? res.json() : null; })
        .then(function (data) {
          if (!data || !data.contributions) return;
          var total = 0;
          data.contributions.forEach(function (day) {
            var target = cells[day.date];
            if (!target || !day.count) return;
            total += day.count;
            target.setAttribute("data-level", String(day.level || 1));
            target.title = day.date + " · " + day.count + " contribution" + (day.count === 1 ? "" : "s");
          });
          grid.setAttribute("aria-label", total + " GitHub contributions over the last 16 weeks");
        })
        .catch(function () {});
    }
  }
})();
