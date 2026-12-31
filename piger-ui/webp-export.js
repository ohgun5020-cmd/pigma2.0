// The design stays in Figma. The iframe receives a PNG for a single root,
// keeps the alpha channel and encodes exactly the pixels shown in the preview.
async function webpSource(bytes, signal) {
  const png = new Blob([Array.isArray(bytes) ? new Uint8Array(bytes) : bytes], { type: "image/png" });
  const image = await createImageBitmap(png);
  try {
    signal.throwIfAborted();
    if (Math.max(image.width, image.height) > 16383 || image.width * image.height > 32 * 1024 * 1024)
      throw new Error("webpTooLarge");
    const canvas = document.createElement("canvas");
    canvas.width = image.width;
    canvas.height = image.height;
    canvas.getContext("2d", { alpha: true }).drawImage(image, 0, 0);
    return { png, canvas };
  } finally {
    image.close();
  }
}

async function encodeWebp(canvas, quality, limit, signal) {
  async function encode(q) {
    signal.throwIfAborted();
    const file = await new Promise(resolve => canvas.toBlob(resolve, "image/webp", q / 100));
    signal.throwIfAborted();
    // Unsupported browsers can silently return a perfectly valid PNG here.
    if (!file || file.type !== "image/webp") throw new Error("webpUnsupported");
    const header = new Uint8Array(await file.slice(0, 12).arrayBuffer());
    if (String.fromCharCode(...header.slice(0, 4), ...header.slice(8)) !== "RIFFWEBP")
      throw new Error("webpUnsupported");
    return { file, quality: q };
  }
  if (!limit) return encode(quality);

  // Target KB applies independently to each file. Never change pixel size to
  // meet it. Keep the best fitting encode we actually measured.
  // Chromium may switch to lossless encoding at 100. For flat graphics
  // that output can be smaller than the lossy file at 99.
  let smallest = await encode(100);
  if (smallest.file.size <= limit) return smallest;
  let low = 1, high = 99, best = null;
  while (low <= high) {
    const mid = Math.floor((low + high) / 2);
    const result = await encode(mid);
    if (result.file.size < smallest.file.size) smallest = result;
    if (result.file.size <= limit) {
      best = result;
      low = mid + 1;
    } else high = mid - 1;
  }
  return best || smallest;
}

function webpNames(items) {
  const taken = new Set();
  return items.map(({ name }, i) => {
    let base = name.normalize("NFC").trim().replace(/\.(?:webp|png|jpe?g|gif|avif|svg)$/i, "")
      .replace(/[<>:"/\\|?*\s\u0000-\u001f\u202a-\u202e\u2066-\u2069]+/g, "-")
      .replace(/-+/g, "-").slice(0, 68).replace(/[\ud800-\udbff]$/, "").replace(/^[.-]+|[.-]+$/g, "");
    if (!base) base = "image-" + (i + 1);
    if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i.test(base)) base = "_" + base;
    let stem = base, n = 2;
    while (taken.has(stem.toLowerCase())) stem = base + "-" + n++;
    taken.add(stem.toLowerCase());
    return stem + ".webp";
  });
}

function installWebpExport() {
  const original = $("aiOriginalImageDownloadButton");
  const button = control(null, "button-secondary ai-correction-action", "", open);
  button.id = "aiWebpExportButton";
  button.dataset.aiAction = "webp-export";
  el("span", "ai-correction-action-icon", button);
  const title = line(button, "ai-correction-action-title", "webp");
  (original.closest(".ai-correction-action-shell") || original).after(button);

  const dialog = el("dialog", "", document.body);
  dialog.id = "piger-webp";
  dialog.setAttribute("aria-labelledby", "pw-title");
  dialog.setAttribute("translate", "no");
  dialog.innerHTML = `
    <header>
      <strong id="pw-title" data-copy="webp"></strong>
      <button id="pw-refresh" data-hint="webpRefresh" type="button">↻</button>
      <button id="pw-close" data-hint="close" type="button"></button>
    </header>
    <div class="pw-file">
      <span id="pw-name" dir="auto"></span>
      <div id="pw-pages" hidden>
        <button id="pw-prev" data-hint="webpPrev" type="button"></button>
        <span id="pw-index"></span>
        <button id="pw-next" data-hint="webpNext" type="button"></button>
      </div>
    </div>
    <div id="pw-stage">
      <img id="pw-png" alt="PNG" draggable="false" hidden>
      <img id="pw-webp" alt="WebP" draggable="false" hidden>
      <div id="pw-split" hidden><span>‹ ›</span></div>
      <input id="pw-compare" data-hint="webpCompare" type="range" min="0" max="100" value="50" hidden>
      <div id="pw-empty"></div>
    </div>
    <div class="pw-metrics">
      <div><span>PNG</span><b id="pw-before"></b></div>
      <strong id="pw-delta"></strong>
      <div><span>WebP</span><b id="pw-after"></b></div>
    </div>
    <fieldset>
      <div class="pw-row">
        <label for="pw-size" data-copy="webpSize"></label>
        <span id="pw-dim"></span>
        <div class="pw-field" id="pw-pixels" hidden>
          <input id="pw-width" data-hint="webpWidth" type="number" min="1" max="16383" step="1" required>
          <span>px</span>
        </div>
        <select id="pw-size">
          <option value="0.5">0.5×</option><option value="1" selected>1×</option>
          <option value="2">2×</option><option value="3">3×</option>
          <option value="width" data-copy="webpWidth"></option>
        </select>
      </div>
      <div class="pw-row">
        <label for="pw-limit" data-copy="webpTarget"></label>
        <div class="pw-field">
          <input id="pw-limit" type="number" inputmode="numeric" min="1" step="1">
          <span>KB</span>
        </div>
      </div>
      <div class="pw-row">
        <label for="pw-quality" data-copy="webpQuality"></label>
        <span id="pw-auto" data-copy="webpAuto" hidden></span>
        <input id="pw-quality" type="range" min="1" max="100" value="80">
        <output id="pw-value" for="pw-quality">80</output>
      </div>
    </fieldset>
    <div id="pw-status" role="status"></div>
    <button id="pw-save" type="button" disabled><span></span></button>`;
  const get = id => $("pw-" + id);
  const saveButton = get("save");
  const scale = get("size"), width = get("width"), limit = get("limit"), quality = get("quality");
  const pngImage = get("png"), webpImage = get("webp"), compare = get("compare");
  const fields = dialog.querySelector("fieldset");
  icon("X", get("close"));
  icon("ChevronLeft", get("prev"));
  icon("ChevronRight", get("next"));
  const saveIcon = icon("MiniDownload", saveButton);
  saveButton.prepend(saveIcon);
  let session = 0, sequence = 0, pending, operation, timer;
  let items = [], names = [], index = 0, manual = 80;
  let source, result, saving = false;

  function localize() {
    put(title, copy("webp"));
    attr(button, "aria-label", copy("webp"));
    attr(button, "aria-description", copy("hint_webp"));
    for (const node of all("[data-copy]", dialog)) put(node, copy(node.dataset.copy));
    for (const node of all("[data-hint]", dialog)) {
      attr(node, "aria-label", copy(node.dataset.hint));
      attr(node, "title", copy(node.dataset.hint));
    }
    attr(limit, "placeholder", copy("webpNone"));
    controls();
  }

  function controls() {
    const batch = items.length > 1;
    fields.disabled = saving || !items.length;
    get("pages").hidden = !batch;
    get("prev").disabled = saving || !index;
    get("next").disabled = saving || index + 1 >= items.length;
    get("refresh").disabled = saving;
    put(get("index"), (index + 1) + " / " + items.length);
    const name = names[index] || "";
    put(get("name"), name);
    attr(get("name"), "title", name);
    saveButton.disabled = !saving && (!result || exceeds(result));
    glyph(saveIcon, saving ? "X" : batch ? "MiniFileArchive" : "MiniDownload");
    put(saveButton.lastElementChild, copy(saving ? "stop" : batch ? "webpZip" : "webp", items.length));
  }

  function send(action, args) {
    parent.postMessage({ pluginMessage: {
      type: "request-piger-webp", action, session, seq: ++sequence, ...args
    } }, "*");
  }
  function ask(action, args) {
    return new Promise((resolve, reject) => {
      send(action, args);
      const timeout = setTimeout(() => {
        pending = null;
        reject(new Error("webpUnavailable"));
      }, 90000);
      pending = { resolve, reject, timeout };
    });
  }
  function cancel() {
    clearTimeout(timer);
    operation?.abort();
    if (pending) {
      clearTimeout(pending.timeout);
      pending.reject(operation.signal.reason);
      pending = null;
    }
    saving = false;
  }
  function begin() {
    cancel();
    operation = new AbortController();
    return operation.signal;
  }
  window.addEventListener("message", event => {
    const m = event.data?.pluginMessage;
    if (m?.type !== "piger-webp" || !dialog.open || m.session !== session) return;
    if (m.changed) {
      loadSelection(saving);
    } else if (pending && m.seq === sequence) {
      clearTimeout(pending.timeout);
      if (m.error) pending.reject(new Error(m.error));
      else pending.resolve(m);
      pending = null;
    }
  });

  function setImage(image, blob) {
    if (image.hasAttribute("src")) URL.revokeObjectURL(image.src);
    if (blob) image.src = URL.createObjectURL(blob);
    else image.removeAttribute("src");
    image.hidden = !blob;
  }
  function clear() {
    if (source) source.canvas.width = 0;
    source = result = null;
    setImage(pngImage);
    setImage(webpImage);
    compare.hidden = get("split").hidden = true;
    for (const id of ["before", "after", "dim", "delta"]) put(get(id), "");
    get("before").removeAttribute("title");
    get("after").removeAttribute("title");
  }
  function status(message = "", error = false) {
    const empty = get("empty");
    empty.hidden = !!source;
    put(empty, source ? "" : message);
    put(get("status"), source ? message : "");
    get("status").classList.toggle("pw-error", error);
  }
  function failure(error, signal, prefix = "") {
    if (signal.aborted) return;
    const key = pbCopy.has(error.message) ? error.message : "webpUnavailable";
    status(prefix + copy(key), true);
  }
  function open() {
    if (dialog.open || button.disabled || readPanel().busy) return;
    dialog.showModal();
    schedule();
    loadSelection();
  }
  function close() {
    cancel();
    send("close");
    clear();
    items = names = [];
    if (dialog.open) dialog.close();
    schedule();
  }
  async function loadSelection(changed = false) {
    const signal = begin();
    clear();
    session++;
    items = names = [];
    index = 0;
    controls();
    status(copy("checking"));
    try {
      const selection = await ask("open");
      if (signal.aborted) return;
      items = selection.items;
      names = webpNames(items);
      controls();
      if (!items.length) return status(copy("webpPick"));
      compare.value = 50;
      moveSplit();
      preview(0, changed);
    } catch (err) {
      failure(err, signal);
    }
  }
  function moveSplit() {
    get("stage").style.setProperty("--cut", compare.value + "%");
  }
  function sizeText(bytes) {
    if (bytes < 1000) return bytes + " B";
    const mb = bytes >= 1000000;
    const size = bytes / (mb ? 1000000 : 1000);
    return size.toLocaleString(pbLocales[localeIndex], { maximumFractionDigits: mb ? 2 : 1 }) + (mb ? " MB" : " KB");
  }
  function targetBytes() {
    // Use decimal KB as in the web export preview. A 50 KB asset must
    // also fit a publishing form enforcing a 50,000-byte limit.
    return Number(limit.value) * 1000;
  }
  function exceeds(encoded) {
    return !!limit.value && encoded.file.size > targetBytes();
  }
  function showResult() {
    const { canvas, png } = source;
    put(get("dim"), canvas.width + " × " + canvas.height);
    put(get("before"), sizeText(png.size));
    put(get("after"), sizeText(result.file.size));
    attr(get("before"), "title", png.size.toLocaleString(pbLocales[localeIndex]) + " B");
    attr(get("after"), "title", result.file.size.toLocaleString(pbLocales[localeIndex]) + " B");
    const delta = Math.round((result.file.size / png.size - 1) * 100);
    put(get("delta"), (delta > 0 ? "+" : "") + delta + "%");
    get("delta").classList.toggle("pw-larger", delta > 0);
    quality.value = result.quality;
    put(get("value"), result.quality);
    setImage(webpImage, result.file);
    compare.hidden = get("split").hidden = false;
  }

  async function render(i, signal) {
    const size = scale.value === "width" ? { width: width.valueAsNumber } : { scale: Number(scale.value) };
    const response = await ask("render", { index: i, ...size });
    signal.throwIfAborted();
    return webpSource(response.bytes, signal);
  }
  function encode(input, signal) {
    return encodeWebp(input.canvas, manual, targetBytes(), signal);
  }
  // Quality changes only re-encode the current canvas. A new size or frame
  // replaces the canvas; outdated host replies and encodes cannot enable Save.
  function preview(delay = 0, changed = false) {
    const signal = begin();
    result = null;
    controls();
    const custom = scale.value === "width";
    get("pixels").hidden = !custom;
    get("dim").hidden = custom;
    width.disabled = !custom;
    const auto = !!limit.value;
    get("auto").hidden = !auto;
    quality.disabled = auto;
    if (!auto) quality.value = manual;
    put(get("value"), auto ? "…" : manual);
    if (!limit.validity.valid || (custom && !width.validity.valid))
      return status(copy(custom && width.valueAsNumber > 16383 ? "webpTooLarge" : "webpValue"), true);
    status(copy("webpBusy"));
    timer = setTimeout(async () => {
      try {
        if (!source) {
          const input = await render(index, signal);
          signal.throwIfAborted();
          source = input;
          setImage(pngImage, source.png);
        }
        const output = await encode(source, signal);
        signal.throwIfAborted();
        result = output;
        showResult();
        if (exceeds(result)) status(copy("webpOver"), true);
        else status(changed ? copy("pgChanged") : custom ? get("dim").textContent + " px" : copy("webpCompare"));
      } catch (err) {
        failure(err, signal);
      } finally {
        if (!signal.aborted) controls();
      }
    }, delay);
  }

  async function assemble(signal) {
    if (items.length === 1) return result.file;
    if (items.length > 65535 || !window.__PIGER_BUILD_IMAGE_ZIP__) throw new Error("webpBatchError");
    const files = [];
    let total = 0;
    for (let i = 0; i < items.length; i++) {
      status((i + 1) + " / " + items.length + " · " + names[i]);
      let input;
      try {
        let encoded = result;
        if (i !== index) {
          input = await render(i, signal);
          encoded = await encode(input, signal);
        }
        signal.throwIfAborted();
        if (exceeds(encoded)) throw new Error("webpOver");
        total += encoded.file.size;
        if (total > 256 * 1024 * 1024) throw new Error("webpBatchError");
        const bytes = new Uint8Array(await encoded.file.arrayBuffer());
        signal.throwIfAborted();
        files.push({ fileName: names[i], bytes });
      } catch (error) {
        signal.throwIfAborted();
        error.item = i;
        throw error;
      } finally {
        if (input) input.canvas.width = 0;
      }
    }
    return window.__PIGER_BUILD_IMAGE_ZIP__(files);
  }

  async function save() {
    if (saving) {
      cancel();
      controls();
      status();
      return;
    }
    if (!result || exceeds(result)) return;
    const signal = begin();
    saving = true;
    controls();
    status(copy("pgSaving"));
    try {
      const file = await assemble(signal);
      signal.throwIfAborted();
      // Check the selection again even if we used the cached single preview.
      const reply = await ask("confirm");
      signal.throwIfAborted();
      if (!reply.confirmed) throw new Error("pgChanged");
      const link = el("a", "", document.body);
      const url = URL.createObjectURL(file);
      link.href = url;
      link.download = items.length > 1 ? "PIGER-WebP-" + items.length + ".zip" : names[0];
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
      status(copy("webpSent"));
    } catch (error) {
      failure(error, signal, error.item == null ? "" : (error.item + 1) + " / " + items.length + " · ");
    } finally {
      if (!signal.aborted) {
        saving = false;
        controls();
      }
    }
  }

  function browse(offset) {
    clear();
    index += offset;
    preview();
  }
  get("prev").onclick = () => browse(-1);
  get("next").onclick = () => browse(1);
  get("refresh").onclick = () => loadSelection();
  get("close").onclick = close;
  dialog.oncancel = event => { event.preventDefault(); close(); };
  compare.oninput = moveSplit;
  saveButton.onclick = save;
  scale.onchange = () => {
    if (scale.value === "width" && !width.value)
      width.value = Math.max(1, Math.round(items[index].width));
    clear();
    preview();
    if (scale.value === "width") width.select();
  };
  width.oninput = () => { clear(); preview(240); };
  quality.oninput = () => { manual = quality.valueAsNumber; preview(100); };
  limit.oninput = () => preview(240);
  window.addEventListener("pagehide", () => { if (dialog.open) close(); });
  window.addEventListener("piger:web-account-changed", () => {
    if (dialog.open && !window.__PIGER_WEB_ACCOUNT__?.user) close();
  });
  return { localize, isOpen: () => dialog.open };
}
