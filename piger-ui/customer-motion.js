// Local, text-free previews. Each tool has four 144 × 80 poses. A 0 reuses
// the row at the same index in pose 0. Color pairs are [dark, light].
// Row format: track, parent, x, y, width, height, radius, fill, opacity,
// icon resource, inset stroke, clip, rotation, blur. Parent -1 is the stage.
function createToolMotion(wrap, native = false) {
  const commands = new WeakMap();
  let point;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let owner, pending, card, animations = [], showTimer, frameTimer, tipTimer, tip, lastLeave = -Infinity;
  function clearTip() {
    clearTimeout(tipTimer);
    tip?.remove();
    tip = null;
  }
  function stop() {
    clearTimeout(showTimer);
    clearTimeout(frameTimer);
    pending = null;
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
      if (!b.isConnected || (owner !== b && pending !== b)) return;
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
    // Keep just one scheduled frame and one set of transitions while hovered.
    // A held pointer can see the action again without leaving the button.
    function step(index) {
      if (!stage.isConnected || !owner?.isConnected || !owner.getClientRects().length) return stop();
      animations.forEach(a => a.cancel());
      animations = [];
      paint(index, index !== 0);
      const dwell = [240, 420, 420, 790][index];
      frameTimer = setTimeout(() => step((index + 1) % 4), dwell);
    }
    step(0);
  }

  function position(b, grid) {
    if (grid) {
      card.classList.toggle("pg-quick-preview", b.classList.contains("pg-run"));
      return;
    }
    const bounds = b.getBoundingClientRect();
    const area = native ? { top: 0, left: 0, width: innerWidth, height: innerHeight } : wrap.getBoundingClientRect();
    const y = bounds.bottom - area.top + 5;
    const above = bounds.top - area.top - card.offsetHeight - 5;
    const x = (bounds.left + bounds.right - card.offsetWidth) / 2 - area.left;
    card.style.left = Math.max(5, Math.min(area.width - card.offsetWidth - 5, x)) + "px";
    card.style.top = Math.max(3, y + card.offsetHeight + 3 <= area.height ? y : above) + "px";
  }

  function show(b, instant) {
    if (wrap.hasAttribute("data-reordering")) return;
    const tool = commands.get(b);
    if (!tool || owner === b || (pending === b && !instant)) return;
    const grid = !native && ["edit", "all"].includes(wrap.dataset.page);
    const delay = instant ? 0 : owner || performance.now() - lastLeave < 180 ? 65 : 150;
    clearTip();
    stop();
    pending = b;
    if (!native) fallback(b);
    const display = () => {
      // Figma Desktop can deliver pointerenter while JS matches(':hover')
      // stays false. The enter/leave pair owns this timer, even over an icon.
      if (pending !== b || !b.isConnected || !b.getClientRects().length) return;
      pending = null;
      owner = b;
      const key = tool.key;
      b.dataset.previewing = "true";
      card = el("span", native ? "pg-hover-card pg-native-clip" : "pg-hover-card",
        native ? document.body : wrap);
      card.dataset.clip = key;
      attr(card, "aria-hidden", "true");
      const film = el("span", "pg-film", card);
      if (!native) {
        const info = el("span", "pg-film-tool", card);
        icon(key === "tone" ? "Sun" : tool.pic, info);
        put(el("span", "pg-film-name", info), copy("row_" + key));
        put(el("span", "pg-film-hint", info), copy("hint_" + key));
      }
      position(b, grid);
      render(film, key);
    };
    if (delay) showTimer = setTimeout(display, delay);
    else display();
  }
  function leave(b) {
    if (owner !== b && pending !== b) return;
    if (owner === b) lastLeave = performance.now();
    clearTip();
    stop();
  }
  function attach(b, tool) {
    if (!native) {
      b.dataset.tool = tool.key;
      b.dataset.command = tool.id;
    }
    if (!pgToolMotion[tool.key] || commands.has(b)) return;
    commands.set(b, tool);
    const rememberPoint = e => { point = [e.clientX, e.clientY]; };
    const enter = e => {
      if (e.pointerType === "touch") return;
      rememberPoint(e);
      show(b, false);
    };
    const exit = () => leave(b);
    b.addEventListener("pointerenter", enter);
    b.addEventListener("pointermove", rememberPoint);
    b.addEventListener("pointerleave", exit);
    b.addEventListener("pointercancel", exit);
    b.addEventListener("mouseenter", e => {
      if (!e.sourceCapabilities?.firesTouchEvents) enter(e);
    });
    b.addEventListener("mouseleave", exit);
    b.addEventListener("focus", () => { if (b.matches(":focus-visible")) show(b, true); });
    b.addEventListener("blur", exit);
    b.addEventListener("click", exit);
  }
  reduced.addEventListener("change", () => {
    const active = owner;
    reset();
    if (active?.isConnected) show(active, true);
  });
  window.addEventListener("blur", reset);
  document.addEventListener("visibilitychange", reset);
  wrap.addEventListener("scroll", () => {
    const target = owner || pending;
    if (target && point && target.contains(document.elementFromPoint(...point))) {
      if (card) position(target, !native && ["edit", "all"].includes(wrap.dataset.page));
    } else reset();
  }, true);
  return { attach, reset, dismiss() {
    const hadTip = !!tip;
    reset();
    return hadTip;
  } };
}
