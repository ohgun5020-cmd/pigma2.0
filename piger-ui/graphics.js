// Spreadsheet input is text only. Excel and Sheets copy tab-separated rows;
// also accept quoted CSV, escaped quotes, line breaks and semicolon CSV.
function readPigerSheet(text) {
  text = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  if (text.length > 55000) return null;
  // Detect the separator outside quoted header cells, including multiline
  // headers. Prefer the sheet's tabs over punctuation inside unquoted cells.
  let inQuote = false, split = "";
  for (let i = 0; i < text.length; ++i) {
    const c = text[i];
    if (c === '"') inQuote = !inQuote;
    if (inQuote) continue;
    if (c === "\t") { split = c; break; }
    if (c === "\n" && split) break;
    if (c === "," || c === ";" && !split) split = c;
  }
  const sep = split || ",";
  const rows = [];
  let row = [], field = "", quoted = false, ended = false;
  for (let i = 0; i <= text.length; ++i) {
    const c = i === text.length ? "\n" : text[i];
    if (quoted) {
      if (c !== '"') field += c;
      else if (text[i + 1] === '"') { field += '"'; i++; }
      else { quoted = false; ended = true; }
    } else if (c === sep || c === "\n") {
      row.push(field);
      if (row.length > 8 || field.length > 2000) return null;
      field = "";
      ended = false;
      if (c === "\n") {
        if (row.some(v => v.trim())) rows.push(row);
        if (rows.length > 51) return null;
        row = [];
      }
    } else if (ended) {
      if (c !== " ") return null;
    } else if (c === '"' && !field) quoted = true;
    else field += c;
  }
  if (quoted || rows.length < 2 || rows[0].length < 2 || rows[0].some(v => !v.trim()) ||
      rows.some(row => row.length !== rows[0].length) || rows.flat().join("").length > 50000) return null;
  return rows;
}
function writePigerSheet(rows) {
  return rows.map(row => row.map(text => /[\n"\t]/.test(text) ? '"' + text.replaceAll('"', '""') + '"' : text)
    .join("\t")).join("\n");
}

// The preview is deliberately read-only: use the alpha of the selected layer
// to estimate distances in the small canvas. No temporary Figma layers.
function drawPigerEdges(canvas, image, item, edges, fill, original) {
  const w = canvas.width, h = canvas.height;
  const g = canvas.getContext("2d", { willReadFrequently: true });
  const pads = { in: 0, out: 0 };
  const bands = edges.map(edge => {
    const width = pads[edge.side] += Number(edge.width) || 0;
    const rgb = edge.hex.slice(1).match(/../g).map(v => parseInt(v, 16));
    return { side: edge.side, width, rgb };
  });
  const sample = !image;
  const iw = sample ? 380 : image.width / item.scale;
  const ih = sample ? 156 : image.height / item.scale;
  const scale = Math.min((w - 36) / (iw + 2 * pads.out), (h - 32) / (ih + 2 * pads.out));
  const x = (w - iw * scale) / 2, y = (h - ih * scale) / 2;
  g.clearRect(0, 0, w, h);
  if (sample) {
    g.fillStyle = "#fff243";
    g.font = "900 " + 116 * scale + "px Arial, sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("SALE!", w / 2, h / 2 + 4 * scale, iw * scale);
  } else {
    g.drawImage(image, x, y, iw * scale, ih * scale);
  }
  if (original) return;
  if (fill) {
    g.globalCompositeOperation = "source-in";
    g.fillStyle = fill;
    g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = "source-over";
  }
  const pixels = g.getImageData(0, 0, w, h);
  const data = pixels.data, d = new Float32Array(w * h), inside = new Uint8Array(w * h);
  for (let i = 0; i < d.length; ++i) inside[i] = data[4 * i + 3] >= 90;
  // Two chamfer passes, seeding the half-pixel contour on each side.
  for (let i = 0; i < d.length; ++i) {
    const a = inside[i];
    d[i] = i < w || i >= d.length - w || i % w === 0 || i % w === w - 1 ? 1e6 : Math.min(
      a !== inside[i - 1] || a !== inside[i - w] || a !== inside[i + 1] || a !== inside[i + w] ? .5 : 1e6,
      d[i - 1] + 1, d[i - w] + 1, d[i - w - 1] + 1.414, d[i - w + 1] + 1.414);
  }
  for (let i = d.length - w - 2; i > w; --i) {
    if (i % w === 0 || i % w === w - 1) continue;
    d[i] = Math.min(d[i], d[i + 1] + 1, d[i + w] + 1, d[i + w - 1] + 1.414, d[i + w + 1] + 1.414);
    const side = inside[i] ? "in" : "out";
    if (pads[side] * scale < d[i]) continue;
    for (const band of bands) if (band.side === side && band.width * scale >= d[i]) {
      data.set(band.rgb, i * 4);
      data[i * 4 + 3] = 255;
      break;
    }
  }
  g.putImageData(pixels, 0, 0);
}

function installGraphicsTools() {
  const buttons = {};
  let anchor = $("aiCornerRadiusButton");
  for (const [key, id, action] of [
    ["borders", "aiMultiBorderButton", "multi-border"],
    ["responsiveTable", "aiResponsiveTableButton", "responsive-table"]
  ]) {
    const button = control(null, "button-secondary ai-correction-action", "", () => open(key));
    button.id = id;
    button.dataset.aiAction = action;
    el("span", "ai-correction-action-icon", button);
    line(button, "ai-correction-action-title", key);
    (anchor.closest(".ai-correction-action-shell") || anchor).after(button);
    buttons[key] = anchor = button;
  }
  const dialog = el("dialog", "", document.body);
  dialog.id = "piger-graphics";
  attr(dialog, "aria-labelledby", "gx-title");
  dialog.innerHTML = `
    <header><strong id="gx-title"></strong>
      <button id="gx-refresh" data-label="refresh">↻</button><button id="gx-close" data-label="close"></button>
    </header>
    <fieldset id="gx-body">
      <section id="gx-borders">
        <div class="gx-line"><span id="gx-name"></span><button id="gx-original"></button></div>
        <div class="gx-image"><canvas id="gx-preview" width="492" height="272"></canvas></div>
        <div class="gx-line gx-options">
          <label id="gx-fill-row"><input type="color" id="gx-fill"><span data-text="borderFill"></span></label>
          <button id="gx-default" data-text="default"></button>
          <button id="gx-add">＋ <span data-text="borderAdd"></span></button>
        </div>
        <div id="gx-edges"></div>
        <output class="gx-line" id="gx-sum"></output>
      </section>
      <section id="gx-table">
        <div class="gx-line gx-modes" id="gx-mode">
          <button data-mode="desktop" data-text="tablePC"></button>
          <button data-mode="mobile" data-text="tableMO"></button>
          <button data-mode="both" data-text="tableBoth"></button>
        </div>
        <div class="gx-line gx-preview-label">
          <span data-text="tablePreview"></span>
          <button id="gx-switch"></button>
          <div class="gx-line gx-modes" id="gx-theme">
            <button data-theme="light" data-text="light"></button>
            <button data-theme="dark" data-text="dark"></button>
          </div>
        </div>
        <div id="gx-paper" tabindex="0" data-label="tablePreview"></div>
        <label for="gx-data" data-text="tablePaste"></label>
        <textarea id="gx-data" spellcheck="false" wrap="off" rows="4"></textarea>
        <div class="gx-line gx-summary">
          <output id="gx-count"></output>
          <button id="gx-row">＋ <span data-text="tableAdd"></span></button>
        </div>
        <div class="gx-line gx-sizes">
          <span data-text="tableWidth"></span>
          <label>PC<input id="gx-desktop" data-label="tablePC" type="number" min="320" max="4096" required></label>
          <label>MO<input id="gx-mobile" data-label="tableMO" type="number" min="240" max="1200" required></label>
        </div>
      </section>
    </fieldset>
    <footer>
      <div id="gx-status" role="status" aria-live="polite"></div>
      <button id="gx-create"></button>
    </footer>`;
  const get = key => $("gx-" + key);
  icon("X", get("close"));
  let kind = "", session = 0, lang = -1, info = {}, image = null;
  let loading = false, saving = false, error = "", made = false, dirty = false;
  let bands = [], original = false, fill = "", rows, mode, visible, dark;
  const baseBands = () => [
    { hex: "#191436", width: 8, side: "out" },
    { hex: "#ffffff", width: 14, side: "out" },
    { hex: "#ff4f39", width: 7, side: "out" }
  ];
  const sample = () => [
    [copy("tableModel"), copy("tableColor"), copy("tableFeature")],
    ["Orbit Mini", copy("tableBlue"), copy("tableTravel")],
    ["Orbit Duo", copy("tableSand"), copy("tableHome")]
  ];
  function label(node, name) {
    attr(node, "aria-label", name);
    attr(node, "title", name);
  }
  function localize() {
    if (lang === localeIndex) return;
    lang = localeIndex;
    for (const [key, button] of Object.entries(buttons)) {
      put(button.querySelector(".ai-correction-action-title"), copy(key));
      attr(button, "aria-label", copy(key));
      attr(button, "aria-description", copy("hint_" + key));
    }
    for (const n of all("[data-text]", dialog)) put(n, copy(n.dataset.text));
    for (const n of all("[data-label]", dialog)) label(n, copy(n.dataset.label));
    if (dialog.open) {
      if (kind === "borders") edgeList();
      render();
    }
  }
  function edgeList() {
    const host = get("edges");
    host.replaceChildren();
    bands.forEach((band, index) => {
      const row = el("div", "gx-line gx-edge", host);
      const name = key => copy(key, index + 1);
      const chip = el("input", "gx-chip", row);
      chip.type = "color";
      chip.value = band.hex;
      label(chip, name("borderColor"));
      const hex = el("input", "gx-hex", row);
      hex.value = band.hex.toUpperCase();
      hex.maxLength = 7;
      hex.pattern = "#?[A-Fa-f0-9]{6}";
      hex.required = true;
      hex.spellcheck = false;
      label(hex, name("borderColor") + " (HEX)");
      const width = el("input", "gx-weight", row);
      Object.assign(width, { type: "number", min: .1, max: 100, step: .1, required: true, value: band.width });
      label(width, name("borderWidth"));
      const side = el("select", "gx-side", row);
      label(side, name("borderSide"));
      for (const pos of ["out", "in"]) {
        const option = el("option", "", side);
        option.value = pos;
        put(option, copy(pos === "in" ? "borderIn" : "borderOut"));
      }
      side.value = band.side;
      const up = control(row, "gx-up", "", () => {
        if (!index) return;
        [bands[index - 1], bands[index]] = [band, bands[index - 1]];
        edgeList();
        change();
        host.children[index - 1].querySelector(index === 1 ? ".gx-chip" : ".gx-up").focus();
      });
      put(up, "↑");
      up.disabled = !index;
      label(up, name("borderUp"));
      const remove = control(row, "gx-remove", "", () => {
        bands.splice(index, 1);
        edgeList();
        change();
      });
      icon("X", remove);
      remove.disabled = bands.length === 1;
      label(remove, name("borderRemove"));
      chip.oninput = () => {
        band.hex = chip.value;
        hex.value = chip.value.toUpperCase();
        change();
      };
      hex.oninput = () => {
        if (hex.validity.valid) chip.value = band.hex = "#" + hex.value.replace("#", "").toLowerCase();
        change();
      };
      width.oninput = () => { band.width = width.valueAsNumber; change(); };
      side.onchange = () => { band.side = side.value; change(); };
    });
  }
  function resetEdges() {
    fill = "";
    get("fill").value = info.fill || "#ffffff";
    get("fill-row").hidden = !info.fill;
    original = false;
    // Use the actual font size for short labels in a tall text box. Choose
    // a contrasting first stroke so counters remain readable.
    const size = info.fontSize || Math.min(info.w, info.h);
    const scale = size ? Math.min(1, size / (info.shape === "TEXT" ? 220 : 150)) : 1;
    bands = baseBands().map(b => ({ ...b, width: Math.max(.5, Math.round(10 * b.width * scale) / 10) }));
    if (info.fill) {
      const [r, g, b] = info.fill.slice(1).match(/../g).map(t => parseInt(t, 16));
      if (r * .2126 + g * .7152 + b * .0722 < 130)
        [bands[0].hex, bands[1].hex] = [bands[1].hex, bands[0].hex];
    }
  }
  function borderView() {
    put(get("name"), image ? info.name : copy("borderSample"));
    attr(get("name"), "title", info.name || copy("borderSample"));
    put(get("original"), copy(original ? "borderHide" : "borderShow"));
    attr(get("original"), "aria-pressed", original);
    get("add").disabled = bands.length >= 5;
    const valid = !get("edges").querySelector(":invalid") &&
      bands.every(b => Number.isFinite(b.width) && b.width >= .1 && b.width <= 100);
    const total = side => bands.reduce((n, b) => n + (b.side === side ? b.width : 0), 0);
    const summary = ["out", "in"].map(side =>
      copy(side === "out" ? "borderOut" : "borderIn") + " " +
        total(side).toLocaleString(pbLocales[lang], { maximumFractionDigits: 1 }) + " px");
    put(get("sum"), valid ? summary.join("   ·   ") : "");
    if (valid) drawPigerEdges(get("preview"), image, info, bands, fill, original);
    return info.error || (!valid ? "borderValue" : "");
  }
  function tableView() {
    rows = readPigerSheet(get("data").value);
    for (const b of all("[data-mode]", dialog)) attr(b, "aria-pressed", b.dataset.mode === mode);
    for (const b of all("[data-theme]", dialog)) attr(b, "aria-pressed", b.dataset.theme === (dark ? "dark" : "light"));
    get("switch").hidden = mode !== "both";
    put(get("switch"), copy(visible === "desktop" ? "tablePC" : "tableMO") + " ⇄");
    get("mobile").parentElement.hidden = mode === "desktop";
    get("desktop").parentElement.hidden = mode === "mobile";
    get("row").disabled = !rows || rows.length >= 51;
    put(get("count"), rows ? copy("tableRows", rows.length - 1) + " · " + copy("tableCols", rows[0].length) : "");
    const paper = get("paper");
    paper.dataset.palette = dark ? "dark" : "light";
    paper.replaceChildren();
    if (!rows) return "tableInvalid";
    get("desktop").min = Math.max(320, rows[0].length * 80);
    const [head, ...body] = rows;
    const mobile = visible === "mobile";
    const width = get(visible).valueAsNumber;
    const ratio = Number.isFinite(width) ? width / (mobile ? 375 : 960) : 1;
    const sheet = el("div", mobile ? "gx-cards" : "gx-grid", paper);
    sheet.style.width = Math.max(mobile ? 135 : 190, Math.min(520, ratio * (mobile ? 186 : 232))) + "px";
    if (mobile) {
      for (const row of body) {
        const card = el("div", "gx-card", sheet);
        put(el("b", "", card), row[0]);
        for (let i = 1; i < head.length; ++i) {
          const pair = el("div", "", card);
          put(el("span", "", pair), head[i]);
          put(el("span", "", pair), row[i]);
        }
      }
    } else {
      for (const row of rows) {
        const line = el("div", "", sheet);
        for (const value of row) put(el("span", "", line), value);
      }
    }
    if (mode !== "mobile" && !get("desktop").validity.valid ||
        mode !== "desktop" && !get("mobile").validity.valid) return "tableSize";
    return "";
  }
  function render() {
    const border = kind === "borders";
    put(get("title"), copy(kind));
    get("borders").hidden = !border;
    get("table").hidden = border;
    get("body").disabled = loading || saving || made;
    get("refresh").disabled = saving || loading || made;
    get("close").disabled = saving;
    const issue = border ? borderView() : tableView();
    const problem = issue || error;
    const progress = loading ? "checking" : saving ? "graphicBusy" : made ? "graphicMade" : "";
    const hint = progress || problem;
    const status = get("status");
    put(status, hint ? copy(hint) : "");
    status.classList.toggle("gx-error", !!problem && !progress);
    const button = get("create");
    button.disabled = loading || saving || (!made && !!problem);
    put(button, copy(made ? "close" : border ? "borderCreate" :
      mode === "both" ? "tablePair" : mode === "mobile" ? "tableCards" : "tableMake"));
  }
  function change() {
    dirty = true;
    original = false;
    if (error !== "pgChanged" && error !== "tableConflict") error = "";
    render();
  }
  function post(action, spec) {
    parent.postMessage({ pluginMessage: { type: "request-piger-graphics", session, action, kind, spec } }, "*");
  }
  function refresh(keepInput = false) {
    loading = true;
    error = "";
    image?.close();
    image = null;
    info = {};
    if (!keepInput) dirty = false;
    session++;
    post("open");
    render();
  }
  function open(key) {
    if (dialog.open || buttons[key].disabled || readPanel().busy) return;
    kind = key;
    made = false;
    mode = "both";
    visible = "desktop";
    dark = false;
    get("desktop").value = "960";
    get("mobile").value = "375";
    get("data").value = writePigerSheet(sample());
    resetEdges();
    edgeList();
    dialog.showModal();
    schedule();
    refresh();
  }
  function close() {
    if (saving || !dialog.open) return;
    post("close");
    session++;
    image?.close();
    image = null;
    info = {};
    rows = null;
    get("data").value = "";
    get("paper").replaceChildren();
    dialog.close();
    schedule();
  }
  window.addEventListener("message", async event => {
    const message = event.data?.pluginMessage;
    if (!dialog.open || message?.type !== "piger-graphics" || message.session !== session) return;
    if (message.created) {
      saving = false;
      made = true;
      render();
      get("create").focus();
      return;
    }
    if (made) return;
    if (message.changed) return refresh(true);
    if (message.error) {
      loading = saving = false;
      error = message.error;
      render();
      return;
    }
    if (!message.info) return;
    info = message.info;
    if (kind === "borders") {
      if (!dirty) {
        resetEdges();
        if (info.bands?.length) bands = info.bands;
        edgeList();
      } else {
        fill = "";
        get("fill-row").hidden = !info.fill;
        get("fill").value = info.fill || "#ffffff";
      }
      if (info.png) {
        try {
          const bmp = await createImageBitmap(new Blob([info.png], { type: "image/png" }));
          if (!dialog.open || session !== message.session) return bmp.close();
          image = bmp;
        } catch (_) { /* Display the local sample instead. */ }
      }
    } else if (!dirty) {
      if (info.conflict) error = "tableConflict";
      if (info.rows) {
        dark = info.dark;
        get("data").value = writePigerSheet(info.rows);
        if (info.desktop) get("desktop").value = info.desktop;
        if (info.mobile) get("mobile").value = info.mobile;
      }
    }
    loading = false;
    render();
  });
  get("create").onclick = () => {
    if (made) return close();
    if (get("create").disabled || loading || saving) return;
    saving = true;
    post("create", kind === "borders" ? { sourceId: info.sourceId, fill, bands } :
      { rows, mode, dark, desktop: get("desktop").valueAsNumber, mobile: get("mobile").valueAsNumber });
    render();
  };
  get("close").onclick = close;
  get("refresh").onclick = () => refresh(dirty);
  dialog.oncancel = e => { e.preventDefault(); close(); };
  window.addEventListener("piger:web-account-changed", () => {
    if (dialog.open && !window.__PIGER_WEB_ACCOUNT__?.user) close();
  });
  get("default").onclick = () => { resetEdges(); edgeList(); change(); };
  get("original").onclick = () => { original = !original; render(); };
  get("fill").oninput = () => { fill = get("fill").value; change(); };
  get("add").onclick = () => {
    if (bands.length >= 5) return;
    bands.push({ hex: bands.length % 2 ? "#4831b7" : "#ffffff", side: "out", width: 4 });
    edgeList();
    change();
    get("edges").lastElementChild.querySelector(".gx-weight").select();
  };
  for (const b of all("[data-mode]", dialog)) b.onclick = () => {
    mode = b.dataset.mode;
    if (mode !== "both") visible = mode;
    change();
  };
  for (const b of all("[data-theme]", dialog)) b.onclick = () => {
    dark = b.dataset.theme === "dark";
    change();
  };
  get("switch").onclick = () => {
    visible = visible === "desktop" ? "mobile" : "desktop";
    render();
  };
  get("row").onclick = () => {
    if (!rows || rows.length >= 51) return;
    rows.push(rows[0].map((_, i) => i ? "" : copy("tableItem") + " " + rows.length));
    const input = get("data");
    input.value = writePigerSheet(rows);
    input.focus();
    input.setSelectionRange(input.value.lastIndexOf("\n") + 1, input.value.length - rows[0].length + 1);
    input.scrollTop = input.scrollHeight;
    change();
  };
  for (const id of ["mobile", "desktop"]) get(id).oninput = change;
  get("data").oninput = () => {
    if (error === "tableConflict") error = "";
    change();
  };
  get("data").onfocus = () => {
    if (!dirty && !info.rows) get("data").select();
  };
  return { localize, isOpen: () => dialog.open };
}
