const $ = (id) => document.getElementById(id);
const all = (selector, from = document) => Array.from(from.querySelectorAll(selector));
const doc = document.documentElement;
const app = document.querySelector("main.app");
const main = $("viewMain");
const importer = $("viewImport");
const editor = $("viewAi");
const settings = $("viewSettings");
if (!app || !main || !importer || !editor || !settings || app.dataset.pbReady) return;
function el(tag, className, parent) {
  const n = document.createElement(tag);
  if (className) n.className = className;
  if (parent) parent.append(n);
  return n;
}
function put(n, s) {
  if (n && n.textContent !== String(s)) n.textContent = String(s);
}
function attr(n, name, s) {
  if (n && n.getAttribute(name) !== String(s)) n.setAttribute(name, String(s));
}
function glyph(n, key) {
  const value = "var(--pb-i-" + key + ")";
  if (n.style.getPropertyValue("--pb-icon") !== value) n.style.setProperty("--pb-icon", value);
}
function icon(key, parent) {
  const n = el("span", "pb-icon", parent);
  glyph(n, key);
  n.setAttribute("aria-hidden", "true");
  return n;
}
function line(parent, cls, key, tag = "span") {
  const n = el(tag, cls, parent);
  n.dataset.pbCopy = key || "";
  if (key) put(n, copy(key));
  return n;
}
function control(parent, classes, key, onClick) {
  const button = el("button", classes, parent);
  button.type = "button";
  if (key) line(button, "pb-copy", key);
  button.addEventListener("click", onClick);
  return button;
}
function labelControl(node, key, label = copy(key)) {
  attr(node, "data-pb-label", label);
}
// A startup/selection fallback uses an opaque selection signature as its id.
// Use the real root supplied in that same event for thumbnails. Never accept
// a preview from an unrelated node, or treat pending counters as final values.
let rootInfo = null,
  accurateState = null,
  pendingSync = 0;
let lastBridgeKey = "";
function rememberSelection(message) {
  if (message.type === "ai-design-chat-selection") {
    rootInfo = message.selection || null;
    const key = rootInfo?.selectionSignature;
    if (key !== lastBridgeKey) {
      lastBridgeKey = key;
      clearTimeout(pendingSync);
      if (key && rootInfo.ready)
        pendingSync = setTimeout(() => {
          // Ask the native exporter once per new selection. It keeps its heavy-document guard.
          const status = readPanel();
          if (status.ready && status.pending && !status.busy) {
            parent.postMessage({ pluginMessage: { type: "request-selection-sync" } }, "*");
          }
        }, 125);
    }
    if (
      !rootInfo ||
      !rootInfo.ready ||
      rootInfo.selectionCount !== 1 ||
      rootInfo.roots?.[0]?.id !== accurateState?.selectionId
    )
      accurateState = null;
  } else if (message.type === "selection-state" && message.state) {
    const state = message.state;
    if (!state.ready || !state.analysisPending) accurateState = state.ready ? state : null;
    if (state.selectionCount === 0) {
      rootInfo = null;
      lastBridgeKey = "";
      clearTimeout(pendingSync);
    }
  }
}
function actualSelection(detail) {
  const info = rootInfo;
  const roots = info && info.roots;
  if (!detail.ready || !info || !roots || detail.count !== info.selectionCount) return;
  if (
    detail.count === 1 &&
    roots.length === 1 &&
    roots[0].id &&
    (detail.id === info.selectionSignature || detail.id === roots[0].id)
  ) {
    detail.id = roots[0].id;
    detail.type = roots[0].type || detail.type;
    if (
      detail.pending &&
      accurateState &&
      accurateState.selectionId === detail.id &&
      accurateState.documentWidth === detail.width &&
      accurateState.documentHeight === detail.height
    ) {
      detail.stats = [
        accurateState.exportNodeCount,
        accurateState.editableTextCount,
        accurateState.preservedGroupCount,
      ];
      detail.pending = false;
    }
  } else if (detail.pending && detail.count > 1 && roots.length === detail.count) {
    detail.type = roots.every((r) => r.type === roots[0].type) ? roots[0].type : "MIXED";
  }
}

// Native selection IDs are sometimes absent for a multi-frame export. Keep
// the host's ordered identity available while waiting for quota approval.
document.addEventListener("piger:b-read", ({ detail }) => {
  if (detail && rootInfo?.ready && rootInfo.selectionCount === detail.count && rootInfo.selectionSignature)
    detail.exportSelectionKey = rootInfo.selectionSignature;
});
document.addEventListener("piger:quota-render", schedule);
function readPanel() {
  const detail = {};
  document.dispatchEvent(new CustomEvent("piger:b-read", { detail }));
  // Edit is an independent tab controller in 2.9.6. It keeps the last native tab in memory.
  if (doc.dataset.aiCorrectionTab === "active") detail.tab = "ai";
  actualSelection(detail);
  return detail;
}
function styleTitle(container, key, ico) {
  const title = container.querySelector(":scope > summary");
  if (!title) return;
  const head = el("span", "pb-menu");
  if (ico) icon(ico, head);
  line(head, "pb-menu-title", key);
  icon("ChevronRight", head).classList.add("pb-arrow");
  title.prepend(head);
  title.classList.add("pb-menu-summary");
}
const tabs = [
  ["tabMain", "create", "Frame", "viewMain"],
  ["tabImport", "import", "FileInput", "viewImport"],
  ["tabAi", "edit", "SlidersHorizontal", "viewAi"],
  ["tabSettings", "settings", "Settings", "viewSettings"],
];
for (const [id, key, image, view] of tabs) {
  const tab = $(id);
  glyph(tab, image);
  attr(tab, "aria-controls", view);
  attr($(view), "aria-labelledby", id);
}

// Keep the host's title bar, shortcuts, export listeners and native radio groups.
const mainStack = main.querySelector(".stack");
const overview = main.querySelector(".selection-overview-fold");
const selectionPanel = overview.closest(".panel");
const exportOptions = main.querySelector(".main-export-defaults");
const runPanel = $("exportButton").closest(".panel");
selectionPanel.classList.add("pb-selection");
runPanel.classList.add("pb-run");
const mainAction = $("exportButton");
const mainLabel = $("exportButtonLabel");
const selectionCard = el("div", "pb-selection-card");
const selectionThumb = el("span", "pb-thumbnail", selectionCard);
const selectionGlyph = icon("Frame", selectionThumb);
const selectionImg = el("img", "pb-thumbnail-image", selectionThumb);
selectionImg.alt = "";
selectionImg.hidden = true;
const selectionText = el("span", "pb-file-copy", selectionCard);
const selectionName = line(selectionText, "pb-name");
const selectionMeta = line(selectionText, "pb-description");
const selectionCheck = icon("CircleCheck", selectionCard);
selectionCheck.classList.add("pb-check");
const empty = el("div", "pb-empty");
icon("SquareDashedMousePointer", el("span", "pb-round", empty));
line(empty, "pb-empty-heading", "empty");
line(empty, "pb-empty-note", "emptyHint");
const selectedSummary = overview.querySelector("summary");
selectedSummary.prepend(selectionCard);
selectionPanel.prepend(empty);
const backToMain = el("span", "pb-selection-back");
icon("ChevronLeft", backToMain);
line(backToMain, "pb-menu-title", "selection");
selectedSummary.prepend(backToMain);
const selectedRoots = el("div", "pb-root-list");
const selectedFilesHint = line(null, "pb-zip-note", "readyZip", "p");
const chooseAgain = line(null, "pb-unsupported", "notReady", "p");
chooseAgain.hidden = true;
const peekBody = overview.querySelector(".meta-fold-body");
peekBody.append(selectedRoots, selectedFilesHint);
selectionPanel.append(chooseAgain);
let overviewKey = "";
function drawOverview(s) {
  const expanded = overview.open && !!s.count;
  mainStack.classList.toggle("pb-details", expanded);
  if (!expanded) return;
  const kind = String(s.type || "")
    .toUpperCase()
    .replace(/\s*[X×]\s*\d+$/, "")
    .trim();
  const label = pbCopy.has("kind" + kind)
    ? copy("kind" + kind)
    : kind === "MIXED"
      ? copy("mixedKind")
      : $("selectionTypeValue").textContent.trim();
  const dims =
    s.count === 1 && s.width && s.height
      ? Math.round(s.width) + " × " + Math.round(s.height)
      : copy("varied");
  const measures = [s.count, label, dims, ...s.stats.map((n) => (s.pending ? "–" : Number(n || 0)))];
  const names = ["count", "kind", "sizeLabel", "layers", "editable", "groups"];
  all(".stat", peekBody).forEach((node, i) => {
    const label = node.querySelector("span"),
      value = node.querySelector("strong");
    if (label) localText(label, names[i]);
    if (value) labelControl(value, "", String(measures[i]));
  });
  const roots = rootInfo?.roots;
  const showRows = s.count > 1 && roots?.length === s.count;
  selectedRoots.hidden = !showRows;
  selectedFilesHint.hidden = s.count < 2;
  const revision = [rootInfo?.selectionSignature, s.count, localeIndex].join("|");
  if (!showRows || overviewKey === revision) return;
  selectedRoots.replaceChildren();
  overviewKey = revision;
  line(selectedRoots, "pb-kicker", "selectMore", "h3");
  for (const r of roots.slice(0, 30)) {
    const row = el("div", "pb-root", selectedRoots);
    const pic =
      { FRAME: "Frame", TEXT: "Type", GROUP: "Layers", COMPONENT: "Component", INSTANCE: "Component" }[
        r.type
      ] || "Layers";
    icon(pic, row);
    const displayName = String(r.name || "");
    put(line(row, "pb-root-name"), displayName);
    attr(row, "title", displayName);
  }
  if (roots.length > 30) put(line(selectedRoots, "pb-kicker"), "+" + (roots.length - 30));
}
overview.addEventListener("toggle", () => {
  drawOverview(readPanel());
  main.scrollTop = 0;
});
const stats = el("div", "pb-statline", selectionPanel);
const statValues = ["layers", "editable", "groups"].map((key) => {
  const cell = el("span", "pb-stat", stats);
  const value = line(cell, "pb-figure", "", "strong");
  line(cell, "pb-caption", key);
  return value;
});
const mainPrefs = el("section", "pb-prefs");
line(mainPrefs, "pb-kicker", "format", "h3");
const packageChoices = el("div", "pb-segment", mainPrefs);
packageChoices.setAttribute("role", "radiogroup");
const packageButtons = [
  ["packagePsdOnly", "PSD"],
  ["packageBundle", "PSD + PNG"],
  ["packagePsdJpg", "PSD + JPG"],
].map(([id, title]) => {
  const b = control(packageChoices, "pb-seg", "", () => {
    $(id).click();
    schedule();
  });
  b.setAttribute("role", "radio");
  put(b, title);
  return [b, $(id)];
});
packageChoices.addEventListener("keydown", (event) => {
  const enabled = packageButtons.map(([control]) => control).filter((button) => !button.disabled);
  const index = enabled.indexOf(event.target);
  if (index < 0 || event.altKey || event.metaKey || event.ctrlKey) return;
  const next = {
    ArrowRight: index + 1,
    ArrowDown: index + 1,
    ArrowLeft: index - 1,
    ArrowUp: index - 1,
    Home: 0,
    End: enabled.length - 1,
  }[event.key];
  if (next === undefined) return;
  event.preventDefault();
  const button = enabled[(next + enabled.length) % enabled.length];
  button.focus();
  button.click();
});
const toggles = el("div", "pb-toggles", mainPrefs);
const flags = [
  ["textEdit", "textExportEditable", "textExportRasterize"],
  ["smart", "imageExportSmartObject", "imageExportBitmap"],
  ["includeHidden", "hiddenPreserve", "hiddenIgnore"],
].map(([key, yes, no]) => {
  const a = $(yes),
    b = $(no);
  const wrap = control(toggles, "pb-toggle", key, () => {
    if (a.disabled || b.disabled) return;
    (a.checked ? b : a).click();
    schedule();
  });
  wrap.setAttribute("role", "switch");
  el("span", "pb-switch", wrap).setAttribute("aria-hidden", "true");
  return [wrap, a, b];
});
mainStack.insertBefore(mainPrefs, exportOptions);
styleTitle(exportOptions, "advanced", "Tune");
// Derive the active preset from the native settings. A manual change can
// leave all three unselected. The privacy setting is independent of presets.
const presets = el("div", "pb-presets");
presets.setAttribute("role", "group");
exportOptions.querySelector(".setting-list").before(presets);
const presetChoices = [
  ["photoshop", "packagePsdOnly", "textExportEditable", "imageExportSmartObject"],
  ["motion", "packagePsdOnly", "textExportRasterize", "imageExportBitmap"],
  ["handoff", "packageBundle", "textExportEditable", "imageExportSmartObject"],
].map(([key, ...ids]) => {
  const native = ids.map($);
  const button = control(presets, "pb-preset", key, () => {
    if (native.some((input) => input.disabled) || native.every((input) => input.checked)) return;
    document.dispatchEvent(new CustomEvent("piger:b-preset", { detail: key }));
    schedule();
  });
  button.dataset.preset = key;
  return { key, button, native };
});
const saveOptions = control(exportOptions, "button-primary pb-settings-apply", "apply", () => {
  exportOptions.open = false;
  exportOptions.querySelector("summary").focus();
});
exportOptions.addEventListener("toggle", () => {
  mainStack.classList.toggle("pb-subpage", exportOptions.open);
  main.scrollTop = 0;
});
const bundleNote = line(null, "pb-bundle-note");
bundleNote.hidden = true;
bundleNote.setAttribute("role", "status");
mainAction.parentElement.before(bundleNote);
function showPackage(s, archive) {
  // Per-layer analysis can still be pending after the full root list arrives.
  // A single frame over 4500px may be split on confirmation by the exporter.
  const rootsKnown =
    rootInfo?.ready && rootInfo.selectionCount === s.count && rootInfo.roots?.length === s.count;
  const batch = s.count > 1 && (!s.pending || rootsKnown);
  const single = s.count === 1 && !s.pending && s.height > 0 && s.height <= 4500;
  const visible = archive && s.ready && !s.busy && s.tone !== "error" && (batch || single);
  bundleNote.hidden = !visible;
  const raster = $("packageBundle").checked ? "PNG" : $("packagePsdJpg").checked ? "JPG" : "";
  const preview = raster ? " + " + raster + " × " + s.count : "";
  put(bundleNote, visible ? "PSD × " + s.count + preview + " → ZIP × 1" : "");
}
const progress = el("div", "pb-progress", runPanel);
progress.hidden = true;
const progressTitle = line(progress, "pb-progress-title", "building");
const progressTop = el("div", "pb-progress-copy", progress);
const progressName = line(progressTop, "pb-progress-name");
const progressFraction = line(progressTop, "");
const progressMeter = el("progress", "", progress);
progressMeter.max = 100;
let job = null;
function exportCaption(state) {
  if (state.cancelRequested) return copy("stopping");
  if (!state.busy && state.quota?.checking) return copy("pgServer");
  return copy(job?.phase || "pgAnalyzing");
}
// The producer's last message can precede the actual PSD write. Use
// the consumer's ordered events, not arrival time on the message bus.
document.addEventListener("piger:export-stage", event => {
  job = event.detail?.phase ? event.detail : null;
  schedule();
});

// The native download URL and click handler remain the only way to save a result.
const downloadSection = $("downloadSection");
const lastDownload = $("downloadLink");
const back = control(null, "pb-result-back", null, leaveResult);
icon("ChevronLeft", back);
line(back, "pb-menu-title", "returnExport");
selectionPanel.prepend(back);
const result = el("div", "pb-output");
const resultTitle = el("div", "pb-output-title", result);
icon("CircleCheck", resultTitle);
const resultName = line(resultTitle, "pb-output-copy");
const resultFile = el("div", "pb-output-file", result);
const resultIcon = icon("FileImage", resultFile);
const resultText = line(resultFile, "pb-output-name");
const resultHint = line(null, "pb-output-note", "savedHelp");
downloadSection.prepend(result);
lastDownload.before(resultHint);
// Keep exceptions below the existing download link, with no additional modal.
const review = el("details", "pb-review", downloadSection);
review.hidden = true;
const reviewHead = el("summary", "pb-review-toggle", review);
const reviewCount = line(reviewHead, "pb-review-count");
icon("ChevronDown", reviewHead);
line(review, "pb-review-hint", "rasterHint", "p");
const reviewPaths = el("ul", "pb-review-list", review);
const reviewMore = line(review, "pb-review-more");
function prepareReview(details) {
  review.open = false;
  review.hidden = !details?.rasterized;
  reviewPaths.replaceChildren();
  if (review.hidden) return;
  for (const name of details.paths) {
    const item = line(reviewPaths, "pb-review-name", "", "li");
    item.dir = "auto";
    put(item, name);
  }
}
function localizeReview(details) {
  if (!details?.rasterized) return;
  const count = copy("rasterCount", details.rasterized);
  put(reviewCount, count);
  attr(reviewHead, "aria-label", count + " · " + copy("viewChanged"));
  attr(reviewHead, "title", copy("viewChanged"));
  const rest = details.rasterized - details.paths.length;
  reviewMore.hidden = rest < 1;
  if (rest > 0) put(reviewMore, copy("moreChanged", rest));
}
const downloadAriaLabel = lastDownload.getAttribute("aria-label");
const receipt = $("downloadCopy");
let receiptData = null;
// Capture counts at completion, before users change the format or locale.
// A ZIP receipt gives the root count and, if present, the fallback count.
// A PSD receipt gives the layer count and optional editable text count.
function summarizeDownload(state, format) {
  const details = state.handoff;
  if (details) {
    const zip = format === "ZIP";
    const editable = details.editable || (details.rasterized ? "0" : null);
    return {
      format,
      pack: details.pack,
      total: zip ? details.roots : details.layers,
      extra: zip ? details.fallback || null : editable,
      alternate: !!details.fallback,
      details,
    };
  }
  const counts = String(state.receipt || "").match(/\d+(?:[.,]\d{3})*/g);
  if (!counts) return null;
  const [total, extra] = counts;
  const pack = $("packageBundle").checked ? "PSD + PNG" : $("packagePsdJpg").checked ? "PSD + JPG" : "PSD";
  return { format, pack, total, extra, alternate: state.alternatePsd };
}
function localizeReceipt() {
  if (!receiptData) return;
  const { format, pack, total, extra, alternate } = receiptData;
  localizeReview(receiptData.details);
  const info =
    format === "ZIP"
      ? [pack, copy("exported", total), extra && copy("fallbackPsd", extra)]
      : [
          copy("layers") + " " + total,
          extra && copy("editable") + " " + extra,
          alternate && copy("fallbackPsd", 1),
        ];
  const label = info.filter(Boolean).join("  ·  ");
  labelControl(receipt, "", label);
  attr(receipt, "aria-label", label);
}
let issuedUrl = "",
  issuedFor = "";
function leaveResult() {
  mainStack.classList.remove("pb-finished");
  lastDownload.removeAttribute("data-pb-label");
  if (downloadAriaLabel === null) lastDownload.removeAttribute("aria-label");
  else attr(lastDownload, "aria-label", downloadAriaLabel);
  main.scrollTop = 0;
}
function renderResult(state) {
  const url = lastDownload.getAttribute("href");
  const valid =
    !downloadSection.hidden &&
    !lastDownload.classList.contains("disabled") &&
    lastDownload.getAttribute("aria-disabled") !== "true" &&
    url?.startsWith("blob:");
  const filename = lastDownload.download || lastDownload.textContent.trim();
  const format = /\.zip$/i.test(filename) ? "ZIP" : "PSD";
  const signature = [state.id, state.name, state.count, state.width, state.height].join("|");
  if (!valid && issuedUrl) {
    issuedUrl = "";
    receiptData = null;
    prepareReview(null);
    receipt.removeAttribute("data-pb-label");
    receipt.removeAttribute("aria-label");
  }
  if (valid && url !== issuedUrl && !state.busy && state.tab === "main") {
    issuedUrl = url;
    issuedFor = signature;
    receiptData = summarizeDownload(state, format);
    prepareReview(receiptData?.details);
    overview.open = false;
    mainStack.classList.add("pb-finished");
    main.scrollTop = 0;
  }
  if (valid) localizeReceipt();
  if (!mainStack.classList.contains("pb-finished")) return;
  if (!valid || state.busy || state.tab !== "main" || signature !== issuedFor || overview.open) {
    leaveResult();
    return;
  }
  put(resultName, copy("fileReady", format));
  put(resultText, filename);
  glyph(resultIcon, format === "ZIP" ? "FileArchive" : "FileImage");
  attr(resultText, "title", filename);
  labelControl(lastDownload, "", copy("saveFile", format));
  attr(lastDownload, "aria-label", copy("saveFile", format) + " · " + filename);
}

let thumbnailTimer = 0;
let selectionSignature = "";
let previewSeq = 0;
let imageUrl = "";
function clearSelectionThumbnail() {
  clearTimeout(thumbnailTimer);
  previewSeq++;
  if (imageUrl) URL.revokeObjectURL(imageUrl);
  imageUrl = "";
  selectionImg.removeAttribute("src");
  selectionImg.hidden = true;
  selectionGlyph.hidden = false;
}
function loadSelectionThumb(state) {
  if (state.tab !== "main" || state.busy) return;
  const sig = JSON.stringify([state.id, state.count, state.name, state.width, state.height, state.ready]);
  if (sig === selectionSignature) return;
  selectionSignature = sig;
  clearSelectionThumbnail();
  if (!state.ready || state.count !== 1 || !state.id) return;
  const seq = previewSeq;
  thumbnailTimer = setTimeout(() => {
    const now = readPanel();
    if (now.tab !== "main" || now.busy || now.id !== state.id || now.count !== 1) {
      if (seq === previewSeq) selectionSignature = "";
      return;
    }
    parent.postMessage(
      { pluginMessage: { type: "request-piger-selection-preview", seq, id: state.id } },
      "*",
    );
  }, 185);
}
function acceptPreview(m) {
  const s = readPanel();
  if (
    m.seq !== previewSeq ||
    !m.id ||
    m.id !== s.id ||
    s.count !== 1 ||
    !m.bytes ||
    !m.bytes.length ||
    m.bytes.length > 262144
  )
    return;
  if (imageUrl) URL.revokeObjectURL(imageUrl);
  imageUrl = URL.createObjectURL(new Blob([new Uint8Array(m.bytes)], { type: "image/png" }));
  selectionImg.onload = () => {
    if (previewSeq !== m.seq) return;
    selectionImg.hidden = false;
    selectionGlyph.hidden = true;
  };
  selectionImg.src = imageUrl;
  customerPanel.paintPreview();
}
function renderMain(s) {
  const has = s.count > 0;
  empty.hidden = has;
  overview.hidden = !has;
  if (!has && overview.open) overview.open = false;
  chooseAgain.hidden = !has || !!s.ready;
  drawOverview(s);
  stats.hidden = !has;
  const multi = s.count > 1;
  const kind = String(s.type || "")
    .toUpperCase()
    .replace(/\s*[X×]\s*\d+$/, "")
    .trim();
  const countKey = { FRAME: "frameCount", TEXT: "textCount", GROUP: "groupCount" }[kind] || "itemCount";
  glyph(
    selectionGlyph,
    { TEXT: "Type", GROUP: "Layers", FRAME: "Frame", COMPONENT: "Component", INSTANCE: "Component" }[kind] ||
      "Layers",
  );
  selectionThumb.classList.toggle("pb-multiple", multi);
  selectionCheck.hidden = !s.ready;
  const title = multi ? copy(countKey, s.count) : s.name || $("selectionName").textContent.trim();
  put(selectionName, title);
  attr(selectionName, "title", title);
  const type = /^(FRAME|TEXT|GROUP|COMPONENT|INSTANCE|RECTANGLE)$/.test(kind)
    ? copy("kind" + kind)
    : $("selectionTypeValue").textContent.trim();
  const dim = s.width && s.height ? Math.round(s.width) + " × " + Math.round(s.height) + " px" : "";
  put(selectionMeta, multi ? copy("multi") : [dim, type].filter(Boolean).join(" · "));
  attr(selectedSummary, "aria-label", copy(overview.open ? "back" : "selection") + " · " + title);
  statValues.forEach((n, i) =>
    put(n, s.pending ? "–" : new Intl.NumberFormat(pbLocales[localeIndex]).format(Number(s.stats[i]) || 0)),
  );
  attr(packageChoices, "aria-label", copy("format"));
  for (const [b, input] of packageButtons) {
    attr(b, "aria-checked", input.checked);
    attr(b, "tabindex", input.checked ? 0 : -1);
    b.disabled = input.disabled || s.busy;
  }
  for (const [b, on, off] of flags) {
    attr(b, "aria-checked", on.checked);
    b.disabled = on.disabled || off.disabled || s.busy;
  }
  attr(presets, "aria-label", copy("presets"));
  for (const { key, button, native } of presetChoices) {
    button.disabled = s.busy || native.some((input) => input.disabled);
    attr(button, "aria-pressed", native.every((input) => input.checked));
    attr(button, "title", copy(key + "Hint"));
    attr(button, "aria-label", copy(key) + " · " + copy(key + "Hint"));
  }
  saveOptions.disabled = !!s.busy;
  runPanel.classList.toggle("pb-running", !!s.busy);
  runPanel.classList.toggle("pb-failed", s.tone === "error");
  mainStack.classList.toggle("pb-running", !!s.busy);
  const checkingQuota = !s.busy && !!s.quota?.checking;
  progress.hidden = !s.busy && !checkingQuota;
  if (!s.busy) job = null;
  if (checkingQuota || s.busy) {
    const caption = exportCaption(s);
    const total = Number(job?.total) || 0;
    const done = Math.max(0, Math.min(Number(job?.current) || 0, total));
    const frame = job?.rootCount > 1 && job.rootIndex ? job.rootIndex + "/" + job.rootCount : "";
    const layers = total ? (frame ? done + "/" + total : done + " / " + total) : "";
    put(progressTitle, caption);
    put(progressName, job?.layerName || job?.rootName || title);
    put(progressFraction, [frame, layers].filter(Boolean).join(" · "));
    attr(progressMeter, "aria-label", caption);
    if (total) progressMeter.value = (done / total) * 100;
    else progressMeter.removeAttribute("value");
  }
  const archive = !$("packagePsdOnly").checked || multi;
  showPackage(s, archive);
  glyph(mainAction, archive ? "FileArchive" : "Download");
  // During preflight, login or quota checks the billing controller owns this label.
  if (s.busy) labelControl(mainLabel, s.cancelRequested ? "stopping" : "stop");
  else if (!mainAction.disabled && s.ready && mainAction.getAttribute("aria-busy") !== "true") {
    labelControl(mainLabel, archive ? "makeZip" : "makePsd");
  } else if (
    !has &&
    mainAction.disabled &&
    /선택|select|elegir|elige|選択|选择/i.test(mainLabel.textContent)
  ) {
    labelControl(mainLabel, "pickLayer");
  } else mainLabel.removeAttribute("data-pb-label");
  loadSelectionThumb(s);
  renderResult(s);
}

const importStack = importer.querySelector(".stack");
const importOptions = $("importOptions");
const nativeFile = $("importPsdInput");
const fileLabel = nativeFile.closest("label");
const picker = fileLabel.querySelector(".import-file-picker");
const pickName = $("importFilePickerName");
const pickAction = $("importFilePickerButton");
const fileImage = el("span", "pb-thumbnail");
const fileGlyph = icon("FolderOpen", fileImage);
const filePreview = el("img", "pb-thumbnail-image", fileImage);
filePreview.hidden = true;
filePreview.alt = "";
const fileCopy = el("span", "pb-file-copy");
fileCopy.append(pickName);
const fileDesc = line(fileCopy, "pb-description");
picker.prepend(fileImage, fileCopy);
const fileSection = fileLabel.closest(".panel");
fileSection.classList.add("pb-file");
const extensions = line(fileSection, "pb-extensions");
put(extensions, "PSD  /  AI  /  EPS  /  PDF  /  PPTX  /  SVG");
const importButton = $("importActionButton");
const importRun = el("div", "pb-import-run");
importRun.append(importButton.closest(".action-row"));
const importStatus = $("importDispatcherStatus");
const importInfo = el("details", "pb-import-info", importRun);
const importSummary = el("summary", "pb-note-toggle", importInfo);
const importNote = line(importSummary, "pb-footnote", "checkCanvas");
icon("ChevronDown", importSummary);
// Keep the original report available, including file-specific warnings and debug text.
const fileReport = el("div", "pb-file-report", importInfo);
const fileReportTitle = line(fileReport, "pb-report-title");
const fileReportNames = line(fileReport, "pb-report-names");
const rawReport = el("details", "pb-report-source", importInfo);
line(rawReport, "pb-report-summary", "sourceReport", "summary");
if (importStatus) rawReport.append(importStatus);
const importMessage = line(importInfo, "pb-file-message");
importMessage.hidden = true;
const noteLine = line(importRun, "pb-footnote", "checkCanvas");
noteLine.setAttribute("aria-live", "polite");
let completedFile = "",
  fileError = "";
function importEvent(message) {
  if (message.type === "import-started") {
    fileError = "";
    completedFile = "";
  }
  if (message.type === "import-error") fileError = message.message || copy("importFailure");
  if (message.type === "import-finished") {
    completedFile = message.rootName || "import";
    fileError = "";
    if (!nativeFile.files?.length) window.__PIGER_IMPORT_DISPATCHER__?.refreshSelection?.();
  }
}
nativeFile.addEventListener("change", () => {
  completedFile = "";
  fileError = "";
  importInfo.open = false;
  rawReport.open = false;
});
importStack.append(importRun);
glyph(importButton, "Import");
const layerRows = [
  ["importLayersKeep", "keep", "keepHelp", "Layers"],
  ["importLayersFlatten", "flat", "flatHelp", "Image"],
];
for (const [id, name, hint, symbol] of layerRows) {
  const parent = $(id).closest("label");
  parent.classList.add("pb-layer");
  icon(symbol, parent);
  const copyBox = el("span", "pb-file-copy", parent);
  line(copyBox, "pb-layer-title", name);
  line(copyBox, "pb-description", hint);
  icon("Check", el("span", "pb-pickmark", parent));
}
const places = [
  ["importPlaceCurrentPage", "current"],
  ["importPlaceNewPage", "newPage"],
];
for (const [id, text] of places) line($(id).closest("label"), "pb-copy", text);
const optBlocks = all(".option-block", importOptions);
optBlocks[0].classList.add("pb-layer-opts");
optBlocks[1].classList.add("pb-placement");
importOptions.open = true;
let lastFile,
  fileUrl = "",
  fileTicket = 0;
function clearImportUrl() {
  if (fileUrl) URL.revokeObjectURL(fileUrl);
  fileUrl = "";
  filePreview.removeAttribute("src");
  filePreview.hidden = true;
  fileGlyph.hidden = false;
}
// Only read the bounded Photoshop resource section. A document without a
// composite JPEG preview uses a file glyph, never placeholder artwork.
async function photoshopPreview(file) {
  const head = new DataView(await file.slice(0, 30).arrayBuffer());
  if (head.byteLength < 30 || head.getUint32(0) !== 0x38425053) return null;
  const start = 30 + head.getUint32(26);
  if (start + 4 >= file.size) return null;
  const chunk = new DataView(await file.slice(start, start + 2 * 1024 * 1024).arrayBuffer());
  const end = Math.min(chunk.getUint32(0) + 4, chunk.byteLength);
  for (let off = 4; off + 12 <= end; ) {
    if (chunk.getUint32(off) !== 0x3842494d) return null;
    const id = chunk.getUint16(off + 4);
    const sizeAt = off + 6 + ((2 + chunk.getUint8(off + 6)) & ~1);
    if (sizeAt + 4 > end) return null;
    const size = chunk.getUint32(sizeAt);
    const data = sizeAt + 4;
    if (data + size > end) return null;
    if (
      (id === 1036 || id === 1033) &&
      size > 30 &&
      chunk.getUint32(data) === 1 &&
      chunk.getUint16(data + 28) === 0xffd8
    ) {
      return file.slice(start + data + 28, start + data + size, "image/jpeg");
    }
    off = data + size + (size % 2);
  }
  return null;
}
async function renderFilePreview(file, ext) {
  const ticket = ++fileTicket;
  clearImportUrl();
  if (!file) return;
  try {
    let image = null;
    if (ext === "PSD") image = await photoshopPreview(file);
    else if (ext === "SVG" && file.size <= 1024 * 1024) image = file.slice(0, file.size, "image/svg+xml");
    if (!image || ticket !== fileTicket) return;
    fileUrl = URL.createObjectURL(image);
    filePreview.onload = () => {
      if (ticket !== fileTicket) return;
      filePreview.hidden = false;
      fileGlyph.hidden = true;
    };
    filePreview.src = fileUrl;
  } catch (_) {
    /* the original importer reports file errors */
  }
}
function sizeText(size) {
  if (size < 1024) return size + " B";
  const mb = size >= 1024 * 1024;
  return (
    new Intl.NumberFormat(pbLocales[localeIndex], { maximumFractionDigits: 1 }).format(
      size / (mb ? 1048576 : 1024),
    ) + (mb ? " MB" : " KB")
  );
}
function renderImport(state) {
  const files = Array.from(nativeFile.files || []);
  const first = files[0],
    many = files.length > 1;
  const kinds = new Set(files.map((file) => file.name.split(".").pop().toUpperCase()));
  const ext = kinds.size === 1 ? Array.from(kinds)[0] : "";
  const flatOnly = /^(PDF|PPTX)$/.test(ext);
  if (lastFile !== first || (!first && fileUrl)) {
    lastFile = first;
    renderFilePreview(many ? null : first, ext);
  }
  glyph(fileGlyph, !first ? "FolderOpen" : many ? "Files" : "FileImage");
  picker.classList.toggle("pb-no-file", !first);
  labelControl(pickName, "", !first ? copy("fileTitle") : many ? copy("files", files.length) : first.name);
  attr(pickName, "title", files.map((x) => x.name).join("\n") || copy("selectFile"));
  labelControl(pickAction, first ? "change" : "selectFile");
  put(
    fileDesc,
    first ? [ext, sizeText(files.reduce((n, f) => n + f.size, 0))].filter(Boolean).join(" · ") : "",
  );
  const multipleKinds = kinds.size > 1;
  const analysis = window.__PIGER_IMPORT_DISPATCHER__?.state?.analysis;
  const blocked = !!first && ["blocked", "stub"].includes(analysis?.status);
  const checking = !!analysis?.pendingValidation;
  const progressActive = !!(analysis?.mode === "processing" || (state.busy && state.tab === "import"));
  const invalidPsd = ext === "PSD" && /signature/i.test(analysis?.summary || "");
  const rejected = multipleKinds
    ? "mixed"
    : invalidPsd
      ? "invalidPsd"
      : analysis?.status === "stub"
        ? "unsupported"
        : "invalidFile";
  const submitted = analysis?.status === "ready" && /전달했|보냈|요청했/.test(analysis.summary || "");
  const kind = fileError
    ? "importFailure"
    : blocked
      ? rejected
      : checking
        ? "checking"
        : progressActive
          ? "importing"
          : completedFile
            ? "imported"
            : submitted
              ? "sentToCanvas"
              : flatOnly
                ? "flatOnly"
                : "checkCanvas";
  const debug = window.__PIGER_AI_CORRECTION_DEBUG_MODE__ === true;
  const expandable = !!(fileError || (importStatus && !importStatus.hidden && (first || debug)));
  importInfo.hidden = !expandable;
  rawReport.hidden = !importStatus || importStatus.hidden;
  fileReport.hidden = debug || !first || !!fileError || !expandable;
  if (!fileReport.hidden) {
    const summary = invalidPsd
      ? copy("badHeader")
      : kind === "checkCanvas"
        ? copy("fileReadyForImport", ext)
        : copy(kind);
    put(fileReportTitle, summary);
    const names = files.slice(0, 10).map((file) => file.name + "  ·  " + sizeText(file.size));
    if (files.length > 10) names.push("+" + (files.length - 10));
    put(fileReportNames, names.join("\n"));
  }
  noteLine.hidden = expandable;
  for (const node of [noteLine, importNote]) {
    node.dataset.pbCopy = kind;
    put(node, copy(kind));
    node.classList.toggle("pb-warning", blocked || !!fileError);
  }
  attr(importSummary, "title", copy("importDetails"));
  importMessage.hidden = !fileError;
  put(importMessage, fileError);
  if (debug && expandable && !importInfo.open && !importInfo.dataset.pbDebug) {
    importInfo.dataset.pbDebug = "1";
    importInfo.open = true;
    rawReport.open = true;
  }
  if (!debug && importInfo.dataset.pbDebug) {
    delete importInfo.dataset.pbDebug;
    rawReport.open = false;
  }
  labelControl(optBlocks[0].querySelector(".option-title"), "optLayer");
  labelControl(optBlocks[1].querySelector(".option-title"), "placement");
  labelControl(
    importButton,
    progressActive ? "importing" : checking ? "checking" : many && !blocked ? "stitch" : "toFigma",
  );
}
window.addEventListener("pagehide", () => {
  clearImportUrl();
  clearSelectionThumbnail();
});

// Search filters the existing controls in place. A result still uses the same
// click, quota, admin and pin handlers as the original button.
const actions = editor.querySelector(".ai-correction-actions");
const searchBar = el("div", "pb-search");
icon("Search", searchBar);
const search = el("input", "pb-query", searchBar);
search.type = "search";
search.autocomplete = "off";
search.spellcheck = false;
const reset = control(searchBar, "pb-reset", "", () => {
  search.value = "";
  filterTools();
  search.focus();
});
icon("X", reset);
reset.hidden = true;
actions.prepend(searchBar);
const resultLabel = line(null, "pb-kicker pb-all", "tools", "h3");
const nothing = el("div", "pb-empty");
icon("Search", el("span", "pb-round", nothing));
line(nothing, "pb-empty-heading", "nothing");
control(nothing, "button-secondary", "reset", () => reset.click());
nothing.hidden = true;
const nativeGroups = all(":scope > .ai-correction-group", actions);
const groups = new Map();
const shortcuts = $("aiCorrectionActionShortcuts");
const quickTitle = shortcuts && shortcuts.querySelector(".ai-correction-shortcuts-title");
// Install before collecting the shared edit catalog so the native pin,
// search and shortcut controllers all target the same button.
const webpTool = installWebpExport();
const graphicsTools = installGraphicsTools();
const toolEntries = Object.entries(editNames).flatMap(([id, [key, pic, gi]]) => {
  const btn = $(id);
  if (!btn || !actions.contains(btn)) return [];
  const group = btn.closest(".ai-correction-group");
  if (!group) return [];
  const title = btn.querySelector(".ai-correction-action-title");
  if (!groups.has(group)) {
    const [key, symbol] = editGroups[gi];
    groups.set(group, { gi, key, heading: group.querySelector(".ai-correction-group-title") });
    group.dataset.pbGroup = gi;
    glyph(group.querySelector("summary"), symbol);
  }
  glyph(btn, pic);
  const words = [title && title.textContent, btn.getAttribute("aria-label"), ...pbCopy.get(key)].filter(
    Boolean,
  );
  // The legacy pin controls can wrap the action after panel initialization.
  return [{ id, btn, key, pic, group, words,
    get shell() { return btn.closest(".ai-correction-action-shell") || btn; },
  }];
});
if (shortcuts) shortcuts.after(resultLabel, nothing);
else if (nativeGroups.length) nativeGroups[0].before(resultLabel, nothing);
function available(entry, fromMiniHome = false) {
  if (!entry || !entry.btn.isConnected) return false;
  const blocked = entry.btn.closest("[hidden],[inert],[aria-hidden='true']");
  // The home shortcuts can target a command on the inactive Edit tab.
  // Keep all individual command and group visibility checks intact.
  if (blocked && !(fromMiniHome && blocked === editor && editor.hidden &&
      !editor.matches("[inert],[aria-hidden='true']"))) return false;
  if (entry.btn.hidden || entry.btn.closest("[data-pb-group]") !== entry.group) return false;
  for (const n of [entry.btn, entry.shell, entry.group]) {
    if (n.classList.contains("pb-filtered")) continue;
    const style = getComputedStyle(n);
    if (style.display === "none" || style.visibility === "hidden") return false;
  }
  return true;
}
function searchable(s) {
  return s
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[\u0300-\u036f\s·.-]+/g, "");
}
const beforeSearch = new Map();
function filterTools() {
  if (editor.hidden || !editor.classList.contains("is-active")) return;
  const q = searchable(search.value);
  if (reset.hidden !== !q) reset.hidden = !q;
  actions.classList.toggle("pb-searching", !!q);
  let total = 0;
  const matches = new Set();
  for (const item of toolEntries) {
    const ok = !q || (available(item) && item.words.some((text) => searchable(text).includes(q)));
    item.shell.classList.toggle("pb-filtered", !ok);
    if (ok && q) {
      total++;
      matches.add(item.group);
    }
  }
  for (const [group] of groups) {
    group.classList.toggle("pb-filtered", !!q && !matches.has(group));
    if (q) {
      if (!beforeSearch.has(group)) beforeSearch.set(group, group.open);
      if (matches.has(group) && !group.hidden) group.open = true;
    } else if (beforeSearch.has(group)) {
      if (!group.hidden) group.open = beforeSearch.get(group);
      beforeSearch.delete(group);
    }
  }
  resultLabel.dataset.pbCopy = q ? "found" : "tools";
  put(resultLabel, copy(resultLabel.dataset.pbCopy));
  if (nothing.hidden !== (!q || total > 0)) nothing.hidden = !q || total > 0;
}
search.addEventListener("input", filterTools);
search.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && search.value) {
    e.preventDefault();
    reset.click();
  }
});
function localizePin(pin, key, pinned) {
  const label = copy(pinned ? "unpin" : "pin") + " · " + copy(key);
  attr(pin, "data-pb-pin", "true");
  attr(pin, "aria-label", label);
  attr(pin, "data-tooltip", label);
  glyph(pin, pinned ? "PinOff" : "Pin");
}
const adminMotion = createToolMotion(editor, true);
function renderTools() {
  attr(search, "placeholder", copy("search"));
  attr(search, "aria-label", copy("search"));
  attr(reset, "aria-label", copy("reset"));
  for (const [, state] of groups) labelControl(state.heading, state.key);
  for (const item of toolEntries) {
    const { btn, key, shell } = item;
    adminMotion.attach(btn, item);
    const title = btn.querySelector(".ai-correction-action-title");
    const pin = shell.querySelector(".ai-correction-action-pin");
    if (title) {
      if (btn.getAttribute("aria-busy") === "true" || (btn.disabled && btn.dataset.planLocked !== "true")) {
        title.removeAttribute("data-pb-label");
      } else labelControl(title, key);
    }
    if (pin) {
      const pinned = pin.getAttribute("aria-pressed") === "true";
      localizePin(pin, key, pinned);
    }
  }
  if (quickTitle) labelControl(quickTitle, "quick");
  if (shortcuts) {
    for (const b of all("button[data-shortcut-for]", shortcuts)) {
      const item = toolEntries.find((n) => n.id === b.dataset.shortcutFor);
      const shell = b.closest(".ai-correction-action-shell") || b;
      shell.classList.toggle("pb-suppressed", !available(item));
      const unpin = shell.querySelector(".ai-correction-action-pin");
      if (!item) continue;
      adminMotion.attach(b, item);
      if (unpin) localizePin(unpin, item.key, true);
      glyph(b, item.key === "deleteHidden" ? "LayerFast" : item.pic);
      const title = b.querySelector(".ai-correction-action-title");
      if (title) labelControl(title, item.key);
    }
  }
  filterTools();
}

// Keep every optional settings section in its original gated container.
const screen = $("settingsScreenPanel");
const settingsStack = screen.parentElement;
const themeGrid = screen.querySelector(".theme-choice-grid");
const languageSelect = $("uiLanguageSelect");
const languageRow = languageSelect.closest("label");
const themeRow = themeGrid.closest(".setting-row");
const screenTitle = line(null, "pb-kicker", "appearance", "h3");
screen.querySelector("summary").after(screenTitle);
screen.open = true;
themeRow.classList.add("pb-theme-row");
languageRow.classList.add("pb-language");
themeRow.after(languageRow);
icon("Globe", languageRow);
const languageTitle = languageRow.querySelector(".setting-label");
const system = control(null, "pb-theme-system", "", () => {
  document.dispatchEvent(new CustomEvent("piger:b-system"));
  rememberTheme("system");
  schedule();
});
themeGrid.prepend(system);
const themeOptions = [
  ["system", system, "Monitor"],
  ["light", $("screenThemeWhite").closest("label"), "Sun"],
  ["dark", $("screenThemeBlack").closest("label"), "Moon"],
];
for (const [key, target, img] of themeOptions) {
  target.classList.add("pb-theme");
  icon(img, target);
  line(target, "pb-theme-label", key);
  icon("ThemeCheck", el("span", "pb-theme-indicator", target));
}
function rememberTheme(value) {
  try {
    localStorage.setItem("piger:screen-mode:b", value);
  } catch (_) {}
}
for (const [id, name] of [
  ["screenThemeWhite", "white"],
  ["screenThemeBlack", "black"],
]) {
  $(id).addEventListener("click", () => {
    rememberTheme(name);
    schedule();
  });
}
try {
  const saved = localStorage.getItem("piger:screen-mode:b");
  if (saved === "white" || saved === "black")
    $(saved === "white" ? "screenThemeWhite" : "screenThemeBlack").click();
} catch (_) {}
const sectionLabels = [
  ["settingsPlanStatusPanel", "plan", "User"],
  ["settingsAiApiPanel", "api", "KeyRound"],
  ["settingsResponsiveMemoryPanel", "memory", "Database"],
  ["settingsNoticePanel", "notices", "Megaphone"],
];
const accountHead = line(null, "pb-kicker pb-setting-heading", "account", "h3");
const helpHead = line(null, "pb-kicker pb-setting-heading", "help", "h3");
settingsStack.append(accountHead);
const panelList = sectionLabels
  .map(([id, key, ico]) => {
    const panel = $(id);
    if (!panel || panel.parentElement !== settingsStack) return null;
    if (id === "settingsNoticePanel") settingsStack.append(helpHead);
    styleTitle(panel, key, ico);
    settingsStack.append(panel);
    return panel;
  })
  .filter(Boolean);
const planLabel = line(null, "pb-plan-name");
$("settingsPlanStatusPanel").querySelector(".pb-arrow").before(planLabel);
const about = settings.querySelector(".settings-about");
const support = about.querySelector(":scope > a");
if (support) {
  support.classList.add("pb-menu", "pb-support");
  attr(support, "title", support.textContent.trim());
  support.replaceChildren();
  icon("CircleHelp", support);
  line(support, "pb-menu-title", "support");
  icon("ArrowUpRight", support).classList.add("pb-arrow");
  settingsStack.append(support);
}
settingsStack.append(about);
const legalNav = about.querySelector(".settings-about-links");
const legalLinks = all("a[data-policy]", legalNav);
function policyUrl(link, locale) {
  // Automatic language mode has already been resolved by the plugin.
  const lang = pbLocales.includes(locale) ? locale : pbLocales[localeIndex];
  return "https://pigerplugin.com/" + lang.toLowerCase() + "/" + link.dataset.policy;
}
for (const link of legalLinks) {
  link.addEventListener("click", (event) => {
    // Read the current selection even if the next panel repaint is still pending.
    event.preventDefault();
    const url = policyUrl(link, readPanel().locale);
    parent.postMessage({ pluginMessage: { type: "piger-web-open-url", url } }, "*");
  });
}
function routeSettings(panel) {
  const show = !!(panel && panel.open && !panel.hidden && !panel.hasAttribute("inert"));
  settingsStack.classList.toggle("pb-subpage", show);
  for (const other of panelList) {
    other.classList.toggle("pb-active-panel", show && other === panel);
    if (show && other !== panel && other.open) other.open = false;
  }
  settings.scrollTop = 0;
}
for (const p of panelList) {
  p.addEventListener("toggle", () => {
    if (p.open) routeSettings(p);
    else if (p.classList.contains("pb-active-panel")) routeSettings(null);
  });
}
function renderSettings(s) {
  const active = { white: "light", black: "dark" }[s.theme] || "system";
  for (const [name, node] of themeOptions) {
    node.classList.toggle("pb-chosen", active === name);
    if (node === system) attr(node, "aria-pressed", active === name);
  }
  labelControl(languageTitle, "lang");
  // The short label is drawn with ::after. Expose it once to screen readers,
  // without also reading the longer translated text behind it.
  attr(legalNav, "data-piger-direct-label", "true");
  attr(legalNav, "aria-label", copy("policies"));
  legalLinks.forEach((link) => {
    const label = copy(link.dataset.policy);
    attr(link, "href", policyUrl(link, s.locale));
    attr(link, "data-piger-direct-label", "true");
    attr(link, "aria-label", label);
    labelControl(link, "", label);
  });
  const admin = $("pigerWebAdminBadge");
  const planState = $("pigerWebPlanState");
  const raw = admin && !admin.hidden ? admin.textContent.trim() : planState.textContent.trim();
  const plan = raw.match(/\b(?:Pro|Basic|Free|Admin)\b/i);
  const owner = doc.dataset.pigerWebAdmin === "true";
  put(planLabel, owner ? ["관리자", "Admin", "Admin", "管理者", "管理员", "Admin"][localeIndex] : plan ? plan[0] : "");
  const opened = panelList.find((p) => p.classList.contains("pb-active-panel"));
  if (opened && (opened.hidden || opened.hasAttribute("inert"))) routeSettings(null);
}
let scheduled = false;
let prevLang = "";
function schedule() {
  if (scheduled) return;
  scheduled = true;
  requestAnimationFrame(() => {
    scheduled = false;
    refreshPanel();
  });
}
function refreshPanel() {
  const state = readPanel();
  if (!state.stats) return;
  const lang = state.locale || doc.lang || "ko";
  if (lang !== prevLang) {
    prevLang = lang;
    localeIndex = Math.max(0, pbLocales.indexOf(lang));
    attr(app, "data-pb-lang", pbLocales[localeIndex]);
    webpTool.localize();
    graphicsTools.localize();
    for (const span of all("[data-pb-copy]", app)) {
      if (span.dataset.pbCopy) put(span, copy(span.dataset.pbCopy));
    }
    for (const [id, key] of tabs) labelControl($(id), key);
    localizeDialogs();
  }
  attr(app, "data-pb-tab", state.tab);
  renderMain(state);
  renderImport(state);
  renderSettings(state);
  if (state.tab === "ai") {
    for (const [id] of tabs) {
      if (id === "tabAi") continue;
      attr($(id), "aria-selected", "false");
      $(id).classList.remove("is-active");
      $(id).tabIndex = -1;
    }
    renderTools();
  }
  customerPanel.update(state);
  if (state.tab !== "ai" || doc.hasAttribute("data-piger-customer")) adminMotion.reset();
}
function mountPanel() {
  const observer = new MutationObserver(schedule);
  for (const node of [
    $("selectionName"),
    $("selectionSummary"),
    $("selectionCountValue"),
    mainLabel,
    importStatus,
    $("statusCopy"),
    $("pigerWebPlanState"),
    $("pigerWebAdminBadge"),
    shortcuts,
  ]) {
    if (node) observer.observe(node, { childList: true, characterData: true, subtree: true });
  }
  // The product's translation/plan handlers can replace a title or pin after a tab change.
  for (const [group] of groups) {
    observer.observe(group, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["hidden", "data-plan-locked", "disabled", "aria-busy", "aria-pressed", "inert"],
    });
  }
  for (const node of [mainAction, importButton, ...panelList]) {
    observer.observe(node, {
      attributes: true,
      attributeFilter: ["hidden", "disabled", "aria-busy", "inert"],
    });
  }
  observer.observe(lastDownload, {
    attributes: true,
    attributeFilter: ["download", "href", "class", "aria-disabled"],
  });
  observer.observe(downloadSection, { attributes: true, attributeFilter: ["hidden"] });
  for (const [id] of tabs) observer.observe($(id), { attributes: true, attributeFilter: ["aria-selected"] });
  observer.observe(doc, {
    attributes: true,
    attributeFilter: [
      "lang",
      "data-screen-theme",
      "data-piger-web-admin",
      "data-piger-web-plan",
      "data-ai-correction-tab",
    ],
  });
  $("tabMain").addEventListener("click", leaveResult);
  app.addEventListener("change", schedule);
  app.addEventListener("input", schedule);
  app.addEventListener("click", schedule);
  window.addEventListener("piger:web-account-changed", schedule);
  window.addEventListener("message", (event) => {
    const message = event.data && event.data.pluginMessage;
    if (!message) return;
    rememberSelection(message);
    importEvent(message);
    customerPanel.receive(message);
    if (message.type === "piger-selection-preview") {
      acceptPreview(message);
      return;
    }
    schedule();
  });
  app.dataset.pbReady = "true";
  attr(doc, "data-piger-ui", "b");
  customerPanel.start();
  refreshPanel();
}
