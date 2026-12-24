// The compact card reuses the normal 112px thumbnail for a single selection.
// Only the explicit expand gesture requests a larger, local PNG.
function createCustomerMedia(send, update) {
  const urls = new Map();
  let timer, seq = 0, selection = "", mode = "", ids = [], inspection = null;
  function release() {
    clearTimeout(timer);
    for (const url of urls.values()) URL.revokeObjectURL(url);
    urls.clear();
    seq++;
  }
  function reset() {
    release();
    selection = mode = "";
    inspection = null;
    ids = [];
  }
  function sync(s, page) {
    const roots = rootInfo?.ready && rootInfo.selectionCount === s.count ? rootInfo.roots || [] : [];
    const selected = s.count === 1 && s.id ? [s.id] : roots.map(r => r.id);
    // Package changes refresh the exporter's stats. They don't change the
    // selection, so keep its count and thumbnails across those refreshes.
    // The multi-frame summary alternates between a label and the first
    // frame's dimensions. The root signature already includes names and bounds.
    const batch = s.count > 1 && selected.length === s.count && rootInfo?.selectionSignature;
    const key = JSON.stringify([s.count, s.ready, rootInfo?.selectionSignature, selected.slice(0, 100),
      batch ? null : [s.name, s.width, s.height]]);
    const expanded = page === "expanded";
    const nextMode = expanded ? "large" : "small";
    if (key === selection && mode === nextMode) return;
    if (selection !== key) inspection = null;
    release();
    mode = nextMode;
    selection = key;
    ids = selected.slice(0, 3);
    if (s.busy || !s.ready || !ids.length) {
      mode = "";
      return;
    }
    const id = seq;
    timer = setTimeout(() => {
      if (id !== seq || readPanel().busy) return;
      if (selected.length === s.count && selected.length <= 100 && !inspection)
        send({ type: "request-piger-customer-inspection", ids: selected, seq: id });
      if (s.count > 1 || expanded)
        send({ type: "request-piger-customer-preview", ids, count: s.count, seq: id, expanded });
    }, expanded ? 20 : 205);
  }
  function accept(message) {
    if (message.seq !== seq) return;
    if (message.type === "piger-customer-inspection") {
      inspection = { hidden: message.hidden, text: message.text, layers: message.layers };
      schedule();
    }
    if (message.type !== "piger-customer-preview" || !ids.includes(message.id) ||
        !message.bytes?.length || message.bytes.length > 1024 * 1024) return;
    if (urls.has(message.id)) URL.revokeObjectURL(urls.get(message.id));
    urls.set(message.id, URL.createObjectURL(new Blob([new Uint8Array(message.bytes)], { type: "image/png" })));
    update();
  }
  function draw(box, s) {
    if (!box) return;
    const images = ids.map(id => urls.get(id) || (s.count === 1 && id === s.id ? imageUrl : "")).filter(Boolean);
    box.classList.toggle("is-many", images.length > 1);
    box.replaceChildren();
    if (!images.length) {
      const kind = { FRAME: "MiniFrame", TEXT: "MiniType", COMPONENT: "Component", INSTANCE: "Component" };
      icon(s.count > 1 ? "MiniLayers" : kind[s.type] || "MiniImage", box);
      return;
    }
    images.forEach((url, i) => {
      const img = el("img", "pg-image", box);
      img.alt = "";
      img.draggable = false;
      img.src = url;
      const offset = i - (images.length - 1) / 2;
      img.style.setProperty("--pg-x", offset * (mode === "large" ? 42 : 11) + "px");
      img.style.setProperty("--pg-rot", offset * 8 + "deg");
      img.style.zIndex = images.length - i;
    });
  }
  window.addEventListener("pagehide", reset);
  return { sync, reset, accept, draw, info: () => inspection };
}
