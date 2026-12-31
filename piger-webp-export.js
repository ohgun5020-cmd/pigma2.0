// Newly pasted image paints can briefly render as fully transparent in
// Desktop even after an image hash has been assigned. Resolve their intrinsic
// size and give Figma a render turn once per image, without reading its bytes.
const pigerReadyImages = new Set();
async function pigerAwaitImageFills(node) {
  const fills = node.fills;
  if (!Array.isArray(fills)) return;
  const pending = [];
  for (const fill of fills) {
    if (fill.type !== "IMAGE" || fill.visible === false || !fill.imageHash ||
        pigerReadyImages.has(fill.imageHash) || pending.includes(fill.imageHash)) continue;
    const image = figma.getImageByHash(fill.imageHash);
    if (!image) throw new Error("webpUnavailable");
    const size = await image.getSizeAsync();
    if (!size || !size.width || !size.height) throw new Error("webpUnavailable");
    pending.push(fill.imageHash);
  }
  if (pending.length) {
    await new Promise(resolve => setTimeout(resolve, 225));
    for (const hash of pending) pigerReadyImages.add(hash);
  }
}

// WebP is encoded in the local UI. Figma renders just one selected root at a
// time. Never mutate node export settings or visit an ID supplied by the UI.
(function () {
  const originalOnMessage = figma.ui.onmessage;
  if (typeof originalOnMessage !== "function") return;
  let session = null;
  let pending = null;
  let rendering = false;

  function reply(request, data) {
    figma.ui.postMessage(Object.assign({
      type: "piger-webp", session: request.session, seq: request.seq
    }, data));
  }

  function invalidate() {
    if (!session) return;
    const old = session;
    session = pending = null;
    reply(old, { changed: true });
  }

  function selected() {
    return figma.currentPage.selection.map(function (node) {
      return { id: node.id, name: node.name, width: node.width, height: node.height };
    });
  }

  function current(job) {
    if (!session || session.session !== job.session) return false;
    if (session.page !== figma.currentPage.id ||
        JSON.stringify(selected()) !== session.signature) {
      invalidate();
      return false;
    }
    return true;
  }

  async function render(job) {
    if (!current(job)) return;
    const node = figma.currentPage.selection[job.index];
    if (!node || node.removed || node.visible === false || typeof node.exportAsync !== "function")
      return reply(job, { error: "webpUnavailable" });

    // Preserve the entire frame including its empty margins. For individual
    // layers use Figma's rendered bounds so strokes and shadows are included.
    const frame = node.type === "FRAME" || node.type === "COMPONENT" || node.type === "INSTANCE";
    const bounds = (!frame && node.absoluteRenderBounds) || node.absoluteBoundingBox || node;
    const scale = job.width ? job.width / bounds.width : job.scale;
    const w = Math.ceil(bounds.width * scale), h = Math.ceil(bounds.height * scale);
    if (!Number.isFinite(w) || !Number.isFinite(h) || w < 1 || h < 1)
      return reply(job, { error: "webpUnavailable" });
    if (w > 16383 || h > 16383 || w * h > 32 * 1024 * 1024)
      return reply(job, { error: "webpTooLarge" });

    await pigerAwaitImageFills(node);
    if (!current(job) || pending) return;
    const bytes = await node.exportAsync({
      format: "PNG", useAbsoluteBounds: frame,
      constraint: job.width ? { type: "WIDTH", value: job.width } : { type: "SCALE", value: job.scale }
    });
    if (!current(job) || pending) return;
    if (!bytes || !bytes.length) return reply(job, { error: "webpUnavailable" });
    reply(job, { bytes });
  }

  // A size change can supersede an in-flight exportAsync. Drop stale pixels
  // and only ask Figma to render the most recent pending request.
  async function drain() {
    rendering = true;
    try {
      while (pending) {
        const job = pending;
        pending = null;
        try {
          await render(job);
        } catch (_) {
          if (session && job.session === session.session && !pending)
            reply(job, { error: "webpUnavailable" });
        }
      }
    } finally {
      rendering = false;
    }
  }

  figma.on("selectionchange", invalidate);
  figma.on("currentpagechange", invalidate);
  figma.ui.onmessage = function (message, properties) {
    if (message && message.type === "request-piger-webp") {
      if (!Number.isSafeInteger(message.session) || !Number.isSafeInteger(message.seq)) return;
      if (message.action === "open") {
        const items = selected();
        pending = null;
        session = { session: message.session, page: figma.currentPage.id, signature: JSON.stringify(items) };
        return reply(message, { items });
      }
      if (!session || message.session !== session.session) return;
      if (message.action === "close") {
        session = pending = null;
        return;
      }
      if (message.action === "confirm" && current(message)) return reply(message, { confirmed: true });
      if (message.action !== "render" || !Number.isInteger(message.index) ||
          !(message.width ? Number.isInteger(message.width) && message.width > 0 && message.width <= 16383 :
            [0.5, 1, 2, 3].indexOf(message.scale) >= 0))
        return reply(message, { error: "webpUnavailable" });
      pending = message;
      if (!rendering) return drain();
      return;
    }
    return originalOnMessage.call(this, message, properties);
  };
})();
