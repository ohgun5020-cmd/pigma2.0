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
      pending = { ids: [String(message.id || "")], count: 1, seq: Number(message.seq) || 0 };
      if (!running) return renderLatest();
      return;
    }
    if (message && message.type === "request-piger-customer-preview") {
      if (!Array.isArray(message.ids) || !message.ids.length || message.ids.length > 3) return;
      pending = {
        ids: message.ids.slice(), count: message.count, seq: Number(message.seq) || 0,
        customer: true, expanded: message.expanded === true
      };
      if (!running) return renderLatest();
      return;
    }
    return originalOnMessage.call(this, message, properties);
  };

  function current(request, index) {
    const selected = figma.currentPage.selection;
    if (selected.length !== request.count || selected.length < request.ids.length) return null;
    const explicitlySelected = selected.slice(0, 3);
    if (!request.ids.every(function (id) { return explicitlySelected.some(function (s) { return s.id === id; }); }))
      return null;
    const node = explicitlySelected.find(function (s) { return s.id === request.ids[index]; });
    if (!node || node.removed || node.visible === false ||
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
        for (let i = 0; i < request.ids.length && !pending; i++) {
          try {
            const node = current(request, i);
            if (!node) continue;
            const size = request.expanded ? (request.ids.length === 1 ? 416 : 260) : 112;
            const bytes = await node.exportAsync({
              format: "PNG",
              constraint: { type: node.height > node.width ? "HEIGHT" : "WIDTH", value: size },
              useAbsoluteBounds: true
            });
            const limit = request.expanded ? 1024 * 1024 : 256 * 1024;
            if (!pending && current(request, i) && bytes && bytes.length && bytes.length < limit) {
              figma.ui.postMessage({
                type: request.customer ? "piger-customer-preview" : "piger-selection-preview",
                id: request.ids[i], seq: request.seq, bytes
              });
            }
          } catch (_) {
            // A locked, removed or unexportable selection keeps its type icon.
          }
        }
      }
    } finally {
      running = false;
    }
  }
})();
