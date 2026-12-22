// Small, local UI thumbnail. Never request an AI capture or send pixels to a server.
(function () {
  const root = typeof globalThis === "object" ? globalThis : this;
  if (!root || root.__PIGER_SELECTION_PREVIEW__) return;
  const originalOnMessage = figma.ui.onmessage;
  if (typeof originalOnMessage !== "function") return;
  root.__PIGER_SELECTION_PREVIEW__ = true;
  let pending = null;
  let running = false;

  figma.ui.onmessage = function (message, properties) {
    if (message && message.type === "request-piger-selection-preview") {
      pending = { id: String(message.id || ""), seq: Number(message.seq) || 0 };
      if (!running) return renderLatest();
      return;
    }
    return originalOnMessage.call(this, message, properties);
  };

  function current(id) {
    const selected = figma.currentPage.selection;
    if (selected.length !== 1) return null;
    const node = selected[0];
    if (!node || node.id !== id || node.removed || node.visible === false ||
        typeof node.exportAsync !== "function" || node.type === "SLICE") return null;
    if (!Number.isFinite(node.width) || !Number.isFinite(node.height) ||
        Math.min(node.width, node.height) < 1 || Math.max(node.width, node.height) > 16000 ||
        Math.max(node.width, node.height) / Math.min(node.width, node.height) > 12) return null;
    return node;
  }

  async function renderLatest() {
    running = true;
    try {
      while (pending) {
        const request = pending;
        pending = null;
        try {
          const node = current(request.id);
          if (!node) continue;
          const bytes = await node.exportAsync({
            format: "PNG",
            constraint: { type: node.height > node.width ? "HEIGHT" : "WIDTH", value: 112 },
            useAbsoluteBounds: true
          });
          if (!pending && current(request.id) && bytes && bytes.length && bytes.length < 256 * 1024) {
            figma.ui.postMessage({
              type: "piger-selection-preview", id: request.id, seq: request.seq, bytes
            });
          }
        } catch (_) {
          // A locked, removed or unexportable selection keeps its type icon.
        }
      }
    } finally {
      running = false;
    }
  }
})();
