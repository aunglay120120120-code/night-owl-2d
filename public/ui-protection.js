/* Discourage ordinary UI copying and saving; this is not DRM. Admin is intentionally excluded. */
(() => {
  "use strict";
  const path = location.pathname.replace(/\/+$/, "") || "/";
  if (!["/", "/index.html", "/history", "/history.html", "/gift", "/gift.html"].includes(path)) return;
  const editable = el => !!(el && typeof el.closest === "function" &&
    el.closest("input, textarea, select, [contenteditable='true']"));
  const block = e => { if (!editable(e.target)) e.preventDefault(); };
  for (const name of ["copy", "cut", "contextmenu", "selectstart", "dragstart"]) {
    document.addEventListener(name, block, true);
  }
  document.addEventListener("keydown", e => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
    const key = String(e.key || "").toLowerCase();
    if (key === "s" || (!editable(e.target) && ["a", "c", "x"].includes(key))) {
      e.preventDefault();
    }
  }, true);
})();
