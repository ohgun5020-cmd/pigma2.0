// Inside the live exporter's closure. Track the source of a raster layer by
// object identity only. No file contents, text runs or canvases go into the UI.
const pigerHandoff = (() => {
  const sources = new WeakMap();
  const limit = 30;
  let completed = null;
  let ticket = 0;
  function begin(message) {
    ticket = message.pigerTicket || 0;
  }

  function shortName(value) {
    const name = typeof value === "string" ? value.trim() : "";
    return name.length > 100 ? name.slice(0, 99) + "…" : name;
  }
  function trace(source, layer, parents) {
    if (source.kind !== "text" && !(source.kind === "bitmap" && source.sourceType === "TEXT")) return;
    if (!layer || layer.text || layer.placedLayer || !layer.canvas || layer.children) return;
    const name = shortName(source.name);
    const path = parents.slice(-4).map(shortName).filter(Boolean);
    sources.set(layer, name ? path.concat(name) : []);
  }

  // Called after a successful write, on its final tree. A failed first attempt
  // and any layers discarded while assembling artboards do not contribute.
  function inspect(root, layers, textMode) {
    const result = { editable: 0, rasterized: 0, paths: [] };
    const includeChanges = textMode === "editable-text";
    const rootName = shortName(root);
    function visit(rows) {
      for (const layer of rows || []) {
        if (!layer) continue;
        if (layer.text) result.editable++;
        else if (includeChanges && sources.has(layer)) {
          result.rasterized++;
          const parts = sources.get(layer);
          if (parts.length && result.paths.length < limit) {
            const names = rootName && parts[0] !== rootName ? [rootName, ...parts] : parts;
            result.paths.push(names.join("  ›  "));
          }
        }
        if (layer.children) visit(layer.children);
      }
    }
    visit(layers);
    return result;
  }

  // Publish the same set of files that reached the native download link.
  // Never derive the number of rasterized layers from the fallback PSD count.
  function finish(url, files, rasterFormat) {
    completed = null;
    if (!url || !files.length || files.some((file) => !file.handoff)) return;
    const details = {
      roots: files.length,
      pack: rasterFormat ? "PSD + " + rasterFormat.toUpperCase() : "PSD",
      layers: 0,
      editable: 0,
      rasterized: 0,
      fallback: 0,
      paths: [],
    };
    for (const file of files) {
      details.layers += file.exportNodeCount || 0;
      details.editable += file.handoff.editable;
      details.rasterized += file.handoff.rasterized;
      if (file.usedFallback) details.fallback++;
      details.paths.push(...file.handoff.paths.slice(0, limit - details.paths.length));
    }
    completed = { url, details, ticket };
    if (ticket) qn({ type: "piger-export-assembled", ticket, count: files.length, locale: D.locale });
    ticket = 0;
  }
  function current(url) {
    if (!url) completed = null;
    return completed && url === completed.url ? completed.details : null;
  }
  return { trace, inspect, begin, finish, current };
})();

// The first preferences reply can arrive before DOMContentLoaded. Observe it
// here, where the exporter itself subscribes, before the customer UI mounts.
let pigerPreferencesReceived = false;
window.addEventListener("message", event => {
  if (event.data?.pluginMessage?.type === "preferences") pigerPreferencesReceived = true;
});

// Share the native controls' validation and persistence. No file name or
// developer flags can be supplied from a saved frame or the small window.
document.addEventListener("piger:b-read", ({ detail }) => {
  if (!detail || typeof detail !== "object") return;
  const { exportPackageMode, textExportMode, imageExportMode, hiddenLayerMode } = D.exportSettings;
  detail.output = { exportPackageMode, textExportMode, imageExportMode, hiddenLayerMode };
  detail.status = D.statusMessage;
  detail.exportUrl = D.downloadUrl || "";
  detail.exportSelectionKey = D.selection.selectionSignature || D.selection.selectionId;
  detail.preferencesReceived = pigerPreferencesReceived;
});
// A quota check may outlive the prior selection. Restore the native action
// from current exporter state, including localized labels and Stop.
document.addEventListener("piger:refresh-export-action", () => Ho());
document.addEventListener("piger:restore-output", ({ detail }) => {
  if (!detail || D.busy || D.activeTab !== "main") return;
  const { exportPackageMode, textExportMode, imageExportMode, hiddenLayerMode } = Qp(detail);
  // Loading a frame should not save a new default just by opening the plugin.
  D.exportSettings = { ...D.exportSettings, exportPackageMode, textExportMode, imageExportMode, hiddenLayerMode };
  Le();
});
document.addEventListener("piger:apply-output", ({ detail }) => {
  if (!detail || D.busy || D.activeTab !== "main") return;
  const { exportPackageMode, textExportMode, imageExportMode, hiddenLayerMode } = Qp(detail);
  rn({ exportPackageMode, textExportMode, imageExportMode, hiddenLayerMode }, false);
});

// Apply just the three ordinary output controls in one preference update.
// Hidden layers, file names, PSD version and experiment flags stay untouched.
document.addEventListener("piger:b-preset", function (event) {
  if (D.busy || D.activeTab !== "main") return;
  const key = event.detail;
  if (key !== "photoshop" && key !== "motion" && key !== "handoff") return;
  rn(
    {
      exportPackageMode: key === "handoff" ? "psd-with-png" : "psd-only",
      textExportMode: key === "motion" ? "rasterize-text" : "editable-text",
      imageExportMode: key === "motion" ? "bitmap-only" : "smart-object-if-possible",
    },
    false,
  );
});
