/* ── Site name: change it here and nowhere else. ─────────────────────── */
var SITE_NAME = "MolValkor Forge";

(function () {
  document.querySelectorAll("[data-site-name]").forEach(function (el) {
    el.textContent = SITE_NAME;
  });
  if (document.title.indexOf(SITE_NAME) === -1) document.title = SITE_NAME + " · " + document.title;
  var y = document.querySelector("[data-year]");
  if (y) y.textContent = "2026";
})();

/* ── Horizontal tabs with hash routing (#home, #projects, #trackers, #games). ── */
(function () {
  var pages = Array.prototype.slice.call(document.querySelectorAll("[data-page]"));
  var tabs = Array.prototype.slice.call(document.querySelectorAll("[data-tab]"));
  if (!pages.length) return;
  document.documentElement.classList.add("js");
  var names = pages.map(function (p) { return p.getAttribute("data-page"); });
  var first = true;
  function show() {
    var id = (location.hash || "").replace(/^#/, "");
    var name = names.indexOf(id) >= 0 ? id : "home";
    pages.forEach(function (p) { p.hidden = p.getAttribute("data-page") !== name; });
    tabs.forEach(function (t) {
      if (t.getAttribute("data-tab") === name) t.setAttribute("aria-current", "page");
      else t.removeAttribute("aria-current");
    });
    if (!first) { window.scrollTo(0, 0); var m = document.getElementById("main"); if (m) m.focus({ preventScroll: true }); }
    first = false;
  }
  window.addEventListener("hashchange", show);
  show();
  if (location.hash) window.scrollTo(0, 0);
})();
