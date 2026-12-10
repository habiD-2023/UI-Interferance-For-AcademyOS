/* AcademyOS theme toggle: independent of script.js so an error there cannot break it.
   Load on every page:  <script src="../js/theme.js" defer></script>  (root pages: js/theme.js) */
(function () {
  "use strict";
  var KEY = "academyos_theme";
  var root = document.documentElement;

  function currentTheme() {
    return root.dataset.theme === "dark" ? "dark" : "light";
  }

  function paintButtons(theme) {
    var buttons = document.querySelectorAll(".theme-toggle");
    for (var i = 0; i < buttons.length; i++) {
      buttons[i].textContent =
        theme === "dark" ? "\u2600\uFE0F" : "\uD83C\uDF19";
      buttons[i].setAttribute(
        "aria-label",
        theme === "dark" ? "Switch to light theme" : "Switch to dark theme",
      );
    }
  }

  function applyTheme(theme) {
    root.dataset.theme = theme;
    paintButtons(theme);
  }

  var saved = "light";
  try {
    saved = localStorage.getItem(KEY) || "light";
  } catch (e) {
    /* ignore */
  }
  applyTheme(saved);

  // One listener on the document: works for any toggle button, whenever it appears.
  document.addEventListener("click", function (e) {
    var button = e.target.closest ? e.target.closest(".theme-toggle") : null;
    if (!button) return;
    var next = currentTheme() === "dark" ? "light" : "dark";
    applyTheme(next);
    try {
      localStorage.setItem(KEY, next);
    } catch (err) {
      /* ignore */
    }
    if (document.querySelector("canvas")) location.reload(); // redraw charts in the new colors
  });
})();
