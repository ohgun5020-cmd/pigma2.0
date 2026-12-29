// Use pointer capture inside the plugin iframe. An ordinary press still runs
// the command. A drag only commits when it ends inside the original surface.
function createPinOrdering(wrap, motion) {
  let drag = null, scrolling = 0, blockClick = false;
  const itemsOf = item => Array.from(item.parentElement.children).filter(n => n.dataset.sortId);
  function move(items, from, to) {
    if (from === to || !items.every(n => n.isConnected)) return;
    document.dispatchEvent(new CustomEvent("piger:reorder-pins", {
      detail: { ids: items.map(n => n.dataset.sortId), from, to },
    }));
    schedule();
  }
  function attach(item, tool, index, length) {
    if (length < 2) return;
    item.dataset.sortId = tool.id;
    const target = item.querySelector(".pg-tool-run") || item;
    attr(target, "aria-description", copy("hint_" + tool.key) + " · " + copy("pgReorder"));
    if (target === item) return;
    const grip = el("span", "pg-grip");
    attr(grip, "aria-hidden", "true");
    item.prepend(grip);
    const pin = item.querySelector(".pg-pin");
    for (const delta of [-1, 1]) {
      const key = delta < 0 ? "pgMoveUp" : "pgMoveDown";
      const button = el("button", "pg-move");
      button.type = "button";
      button.dataset.miniAction = key + ":" + tool.key;
      button.title = copy(key);
      attr(button, "aria-label", copy(key) + " · " + copy(tool.key));
      icon("MiniChevronDown", button);
      button.disabled = index + delta < 0 || index + delta >= length;
      button.addEventListener("click", event => {
        event.stopPropagation();
        move(itemsOf(item), index, index + delta);
      });
      item.insertBefore(button, pin);
    }
  }
  function paint(d) {
    const dy = d.view.scrollTop - d.scroll;
    const { left, top, right, bottom } = d.area;
    const inside = d.x >= left && d.x <= right && d.y >= top && d.y <= bottom;
    d.speed = inside ? Math.sign(d.y - (top + bottom) / 2) *
      Math.max(0, 22 - Math.min(d.y - top, bottom - d.y)) * 0.42 : 0;
    const source = d.rects[d.from];
    let distance = Infinity;
    d.to = d.from;
    if (inside) d.rects.forEach((r, i) => {
      const ds = (d.x - r.left - r.width / 2) ** 2 + (d.y + dy - r.top - r.height / 2) ** 2;
      if (ds < distance) { distance = ds; d.to = i; }
    });
    d.items.forEach((n, i) => {
      if (i === d.from) {
        const x = Math.min(right - source.right, Math.max(left - source.left, d.x - d.startX));
        const y = Math.min(bottom - source.bottom, Math.max(top - source.top, d.y - d.startY));
        n.style.translate = x + "px " + (y + dy) + "px";
        return;
      }
      const slot = i < d.from && i >= d.to ? i + 1 : i > d.from && i <= d.to ? i - 1 : i;
      const a = d.rects[i], b = d.rects[slot];
      n.style.translate = (b.left - a.left) + "px " + (b.top - a.top) + "px";
    });
    if (d.speed && !scrolling && d.view.scrollHeight > d.view.clientHeight) {
      scrolling = requestAnimationFrame(() => {
        scrolling = 0;
        if (d !== drag) return;
        const previous = d.view.scrollTop;
        d.view.scrollTop += d.speed;
        if (previous !== d.view.scrollTop) paint(d);
      });
    }
  }
  function finish(commit) {
    const d = drag;
    if (!d) return false;
    drag = null;
    cancelAnimationFrame(scrolling);
    scrolling = 0;
    if (d.button.hasPointerCapture(d.id)) d.button.releasePointerCapture(d.id);
    if (d.active) {
      wrap.removeAttribute("data-reordering");
      d.item.removeAttribute("data-moving");
      for (const n of d.items) n.style.removeProperty("translate");
      if (commit) move(d.items, d.from, d.to);
    }
    return true;
  }
  const cancel = () => finish(false);
  wrap.addEventListener("pointerdown", event => {
    if (event.button !== 0 || !event.isPrimary) return;
    cancel();
    blockClick = false;
    const item = event.target.closest("[data-sort-id]");
    if (!item || event.target.closest(".pg-pin,.pg-move")) return;
    const view = item.closest(".pg-pin-shelf,.pg-saved,.pg-shortcuts");
    if (!view) return;
    const items = itemsOf(item);
    const button = event.target.closest("button") || item;
    drag = { item, button, view, items, from: items.indexOf(item), id: event.pointerId,
      startX: event.clientX, startY: event.clientY };
    button.setPointerCapture(event.pointerId);
  }, true);
  wrap.addEventListener("pointermove", event => {
    const d = drag;
    if (!d || event.pointerId !== d.id) return;
    d.x = event.clientX;
    d.y = event.clientY;
    if (!d.active) {
      if (Math.hypot(d.x - d.startX, d.y - d.startY) < 5) return;
      d.active = blockClick = true;
      motion.reset();
      wrap.setAttribute("data-reordering", "");
      d.item.setAttribute("data-moving", "");
      d.rects = d.items.map(n => n.getBoundingClientRect());
      d.area = d.view.getBoundingClientRect();
      d.scroll = d.view.scrollTop;
    }
    event.preventDefault();
    paint(d);
  });
  wrap.addEventListener("pointerup", event => {
    if (!drag || drag.id !== event.pointerId) return;
    if (drag.active) {
      drag.x = event.clientX;
      drag.y = event.clientY;
      paint(drag);
    }
    finish(true);
  });
  for (const type of ["pointercancel", "lostpointercapture"]) {
    wrap.addEventListener(type, event => { if (drag?.id === event.pointerId) cancel(); });
  }
  window.addEventListener("blur", cancel);
  wrap.addEventListener("click", event => {
    if (!blockClick || event.detail === 0) return;
    blockClick = false;
    event.preventDefault();
    event.stopImmediatePropagation();
  }, true);
  return { attach, cancel };
}
