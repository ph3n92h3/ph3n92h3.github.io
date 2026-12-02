(() => {
  "use strict";

  function mount(selector, init) {
    let current = null;
    let cleanup;
    function update() {
      const root = document.querySelector(selector);
      if (root === current) return;
      cleanup?.();
      current = root;
      cleanup = root ? init(root) : undefined;
    }

    if (typeof document$ !== "undefined") document$.subscribe(update);
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", update, { once: true });
    else update();
  }

  function updateOverview(track, scroller) {
    const height = Math.max(1, scroller.scrollHeight);
    track.style.setProperty("--text-tool-view-top", `${100 * scroller.scrollTop / height}%`);
    track.style.setProperty("--text-tool-view-height", `${100 * scroller.clientHeight / height}%`);
  }

  window.textTools = { mount, updateOverview };
})();
