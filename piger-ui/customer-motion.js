// Local, text-free previews. Each tool has four 144 × 80 poses. A 0 reuses
// the row at the same index in pose 0. Color pairs are [dark, light].
// Row format: track, parent, x, y, width, height, radius, fill, opacity,
// icon resource, inset stroke, clip, rotation, blur. Parent -1 is the stage.
function createToolMotion(wrap) {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let owner, card, timers = [], animations = [], showTimer, tipTimer, tip, lastLeave = -Infinity;
  function clearTip() {
    clearTimeout(tipTimer);
    tip?.remove();
    tip = null;
  }
  function stop() {
    clearTimeout(showTimer);
    timers.forEach(clearTimeout);
    timers = [];
    animations.forEach(a => a.cancel());
    animations = [];
    owner?.removeAttribute("data-previewing");
    card?.remove();
    card = owner = null;
  }
  function reset() {
    clearTip();
    stop();
    lastLeave = -Infinity;
  }
  function fallback(b) {
    clearTip();
    const label = b.querySelector(".pg-label");
    if (!label || label.scrollWidth <= label.clientWidth) return;
    // The visible string can be an abbreviated form. Always describe the command in full.
    const full = copy(b.dataset.tool);
    tipTimer = setTimeout(() => {
      if (!b.isConnected || !b.matches(":hover,:focus-visible")) return;
      tip = el("span", "pg-full-name", wrap);
      attr(tip, "role", "tooltip");
      put(tip, full);
      const box = b.getBoundingClientRect(), bounds = wrap.getBoundingClientRect();
      const top = box.top - bounds.top - tip.offsetHeight - 5;
      tip.style.top = (top >= 3 ? top : box.bottom - bounds.top + 5) + "px";
      const start = (box.left + box.right - tip.offsetWidth) / 2 - bounds.left;
      tip.style.left = Math.max(6, Math.min(bounds.width - tip.offsetWidth - 6, start)) + "px";
    }, 180);
  }

  function render(host, key) {
    const poses = pgToolMotion[key];
    const dark = getComputedStyle(wrap).colorScheme === "dark";
    const tone = value => Array.isArray(value) ? value[dark ? 0 : 1] : value;
    const px = n => n + "px";
    const stage = el("span", "pg-stage", host);
    stage.style.transform = "scale(" + host.clientWidth / 144 + ")";
    let previous = new Map();
    function paint(index, tween) {
      if (!stage.isConnected) return;
      const frag = document.createDocumentFragment(), parts = [], next = new Map();
      for (const [i, record] of poses[index].entries()) {
        const [track, parent, x, y, w, h, radius, ink, opacity = 1, resource, border, clip, angle, blur] =
          record || poses[0][i];
        const container = parent < 0 ? frag : parts[parent];
        const node = resource ? icon(resource, container) : el("span", "", container);
        const stroke = tone(border);
        const style = {
          left: px(x), top: px(y), width: px(w), height: px(h), opacity,
          borderRadius: String(radius || 0).split(" ").map(px).join(" "),
          transform: angle ? "rotate(" + angle + "deg)" : "none",
          filter: blur ? "blur(" + px(blur) + ")" : "none",
          boxShadow: stroke ? "inset 0 0 0 " + stroke.split(" ")[1] + "px " + stroke.split(" ")[0] : "none",
        };
        if (resource) style.color = tone(ink);
        else style.backgroundColor = tone(ink) || "transparent";
        if (clip) node.style.overflow = "hidden";
        Object.assign(node.style, style);
        const old = previous.get(track);
        if (tween && node.animate) {
          const from = {}, to = {};
          if (old) {
            for (const prop of Object.keys(style)) {
              if (old[prop] !== undefined && old[prop] !== style[prop]) {
                from[prop] = old[prop];
                to[prop] = style[prop];
              }
            }
          } else {
            from.opacity = 0;
            to.opacity = opacity;
          }
          if (Object.keys(to).length)
            animations.push(node.animate([from, to], { duration: 230, easing: "ease-out" }));
        }
        parts.push(node);
        next.set(track, style);
      }
      stage.replaceChildren(frag);
      stage.dataset.step = index;
      previous = next;
    }
    if (reduced.matches) return paint(3, false);
    paint(0, false);
    // Figma's automatic variants wait 240ms, then 190ms after each 230ms transition.
    for (let i = 1; i <= 3; i++) timers.push(setTimeout(() => paint(i, true), 240 + (i - 1) * 420));
  }
  function show(b, instant) {
    const key = b.dataset.tool;
    if (!pgToolMotion[key]) return;
    clearTimeout(showTimer);
    fallback(b);
    if (owner === b) return;
    const home = wrap.dataset.page === "home";
    const grid = wrap.dataset.page === "edit";
    if (!home && !grid && !b.closest(".pg-search-page.one-hit")) return;
    // Reuse the shorter delay when the pointer crosses a gutter, but never
    // leave a second highlighted tile or an abandoned animation on screen.
    const delay = instant ? 0 : owner || performance.now() - lastLeave < 180 ? 80 : 350;
    stop();
    const display = () => {
      if (!b.isConnected || (!instant && !b.matches(":hover"))) return;
      stop();
      owner = b;
      b.dataset.previewing = "true";
      card = el("span", "pg-hover-card", wrap);
      card.dataset.clip = key;
      attr(card, "aria-hidden", "true");
      render(el("span", "pg-film", card), key);
      if (home) put(el("span", "pg-film-label", card), copy("tile_" + key));
      else if (grid) {
        const info = el("span", "pg-film-tool", card);
        icon(key === "tone" ? "Sun" : editNames[b.dataset.command][1], info);
        put(el("span", "", info), copy("row_" + key));
      }
    };
    if (delay) showTimer = setTimeout(display, delay);
    else display();
  }
  function leave(b) {
    clearTip();
    clearTimeout(showTimer);
    if (owner === b) {
      lastLeave = performance.now();
      stop();
    }
  }
  function attach(b, tool, pinOnly = false) {
    b.dataset.tool = tool.key;
    b.dataset.command = tool.id;
    const enter = instant => pinOnly ? fallback(b) : show(b, instant);
    b.addEventListener("pointerenter", e => { if (e.pointerType !== "touch") enter(false); });
    b.addEventListener("pointerleave", () => leave(b));
    b.addEventListener("focus", () => { if (b.matches(":focus-visible")) enter(true); });
    b.addEventListener("blur", () => leave(b));
  }
  reduced.addEventListener("change", () => {
    const active = owner;
    reset();
    if (active?.isConnected) show(active, true);
  });
  window.addEventListener("blur", reset);
  wrap.addEventListener("scroll", reset, true);
  return { attach, reset, dismiss() {
    const hadTip = !!tip;
    reset();
    return hadTip;
  } };
}
