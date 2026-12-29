// The host owns the frame references. The iframe can acknowledge a completed
// bundle but cannot choose which scene nodes receive relaunch commands.
var pigerCustomerBridge = (function () {
  const originalOnMessage = figma.ui.onmessage;
  const dataKey = "piger-export-v1";
  const repeat = "piger-repeat-psd";
  const archive = "piger-repeat-zip";
  const options = "piger-export-options";
  // Figma renders manifest strings outside the iframe. Pick one pair in
  // the export language and replace only PIGER's previous commands.
  const locales = ["ko", "en", "es", "ja", "zh-CN", "pt-BR"];
  const hints = [
    ["숨김 레이어 포함", "숨김 레이어 제외", "편집 가능 텍스트", "텍스트 이미지화"],
    ["Include hidden", "Skip hidden", "Editable text", "Rasterize text"],
    ["Con capas ocultas", "Sin capas ocultas", "Texto editable", "Texto rasterizado"],
    ["非表示を含む", "非表示を除外", "編集可能テキスト", "テキストを画像化"],
    ["包含隐藏图层", "排除隐藏图层", "可编辑文本", "文本栅格化"],
    ["Com camadas ocultas", "Sem camadas ocultas", "Texto editável", "Texto rasterizado"]
  ];
  const suffixes = locales.map(function (locale) { return locale === "ko" ? "" : "-" + locale.toLowerCase(); });
  const commands = [];
  for (const suffix of suffixes) commands.push(repeat + suffix, archive + suffix, options + suffix);
  const formats = { "psd-only": "PSD", "psd-with-png": "PSD + PNG", "psd-with-jpg": "PSD + JPG" };
  let serial = 0, pending = null, recent = null;
  let launch = null;

  // Local storage only supports migration from 2.9.13, older servers and retries.
  const viewKey = "piger:admin-customer-view:v1";
  const validScope = value => typeof value === "string" && /^[0-9a-f]{8}$/.test(value);
  let viewWrites = Promise.resolve();
  async function readViews() {
    try {
      const saved = await figma.clientStorage.getAsync(viewKey);
      return Array.isArray(saved) ? Array.from(new Set(saved.filter(validScope))) : [];
    } catch (_) {
      return [];
    }
  }
  const retryKey = "piger:pending-admin-view:v1";
  const validRevision = n => Number.isSafeInteger(n) && n >= 0;
  async function readPending() {
    const entries = new Map();
    try {
      const pending = await figma.clientStorage.getAsync(retryKey);
      if (Array.isArray(pending)) for (const entry of pending) {
        if (entry && validScope(entry.scope) && typeof entry.customer === "boolean" && validRevision(entry.revision))
          entries.set(entry.scope, { scope: entry.scope, customer: entry.customer, revision: entry.revision });
      }
    } catch (_) { /* Server preferences remain available. */ }
    return entries;
  }

  // Read the old local choice and any unconfirmed write in parallel with sign-in.
  const initialViews = readViews();
  const pendingViews = readPending();
  async function sendInitialState() {
    const customerViews = await initialViews;
    const pending = await pendingViews;
    const selection = figma.currentPage.selection;
    const valid = launch && selection.length === 1 && selection[0].id === launch.id;
    figma.ui.postMessage({ type: "piger-customer-state", launch: valid ? launch : null,
      customerViews: customerViews.slice(), pendingViews: Array.from(pending.values()) });
    launch = null;
  }

  function saveView(message) {
    if (!validScope(message.scope) || typeof message.customer !== "boolean") return;
    const write = async function () {
      const scopes = await initialViews;
      const index = scopes.indexOf(message.scope);
      try {
        if (message.type === "piger-view-pending") {
          const entries = await pendingViews;
          const { scope, customer, revision } = message;
          if (revision === null) entries.delete(scope);
          else if (validRevision(revision)) entries.set(scope, { scope, customer, revision });
          else return;
          await figma.clientStorage.setAsync(retryKey, Array.from(entries.values()));
        } else {
          if (message.customer && index < 0) scopes.push(message.scope);
          if (!message.customer && index >= 0) scopes.splice(index, 1);
          await figma.clientStorage.setAsync(viewKey, scopes.slice());
        }
      } catch (_) {
        const warnings = [
          "이 기기에 화면 선택을 저장하지 못했어요.", "Could not save this view on this device.",
          "No se pudo guardar esta vista en el dispositivo.", "この端末に表示設定を保存できませんでした。",
          "无法在此设备上保存视图设置。", "Não foi possível salvar esta visualização no dispositivo."
        ];
        figma.notify(warnings[Math.max(0, locales.indexOf(message.locale))], { error: true });
      }
    };
    viewWrites = viewWrites.then(write, write);
    return viewWrites;
  }

  // Never persist file names, account information, credentials or experimental flags.
  function clean(value) {
    if (!value || !Object.prototype.hasOwnProperty.call(formats, value.exportPackageMode)) return null;
    if (["editable-text", "rasterize-text"].indexOf(value.textExportMode) < 0 ||
        ["smart-object-if-possible", "bitmap-only"].indexOf(value.imageExportMode) < 0 ||
        ["preserve-hidden", "ignore-hidden"].indexOf(value.hiddenLayerMode) < 0) return null;
    return {
      exportPackageMode: value.exportPackageMode,
      textExportMode: value.textExportMode,
      imageExportMode: value.imageExportMode,
      hiddenLayerMode: value.hiddenLayerMode
    };
  }

  function begin(session) {
    pending = null;
    recent = null;
    const settings = clean(session.settings);
    if (!settings) return 0;
    const frames = session.nodes.filter(function (node) { return node && node.type === "FRAME"; });
    if (!frames.length) return 0;
    const ticket = ++serial;
    session.pigerTicket = ticket;
    pending = { ticket, frames, settings, page: figma.currentPage.id, count: session.rootCount, built: false };
    return ticket;
  }

  function built(session) {
    if (pending && pending.ticket === session.pigerTicket && session.nextIndex === pending.count)
      pending.built = true;
  }

  function attach(frame, settings, locale) {
    if (frame.removed || frame.type !== "FRAME" || typeof frame.setRelaunchData !== "function") return false;
    const old = frame.getPluginData(dataKey);
    const json = JSON.stringify(settings);
    const previous = frame.getRelaunchData();
    const next = Object.assign({}, previous);
    for (const command of commands) delete next[command];
    const index = Math.max(0, locales.indexOf(locale));
    const suffix = suffixes[index];
    const words = hints[index];
    const key = (settings.exportPackageMode === "psd-only" ? repeat : archive) + suffix;
    const hint = [
      "PIGER", formats[settings.exportPackageMode],
      words[settings.hiddenLayerMode === "preserve-hidden" ? 0 : 1],
      words[settings.textExportMode === "editable-text" ? 2 : 3]
    ].join(" · ");
    next[key] = hint;
    next[options + suffix] = "";
    const refresh = commands.some(function (id) { return previous[id] !== next[id]; });
    if (old !== json) frame.setPluginData(dataKey, json);
    try {
      if (refresh) frame.setRelaunchData(next);
    } catch (err) {
      if (old !== json) frame.setPluginData(dataKey, old);
      throw err;
    }
    return true;
  }

  function confirm(message) {
    const item = pending;
    if (!item || !item.built || item.ticket !== message.ticket || item.count !== message.count) return;
    pending = null;
    let saved = 0;
    for (const frame of item.frames) {
      try {
        if (attach(frame, item.settings, message.locale)) saved++;
      } catch (_) {
        // A removed or read-only frame must never invalidate a completed PSD.
      }
    }
    if (item.count === 1 && saved === 1) recent = { ticket: item.ticket, node: item.frames[0], page: item.page };
    // The preflight may have changed the selection. Report the name of the
    // actual exported frame just for this receipt, without persisting it.
    figma.ui.postMessage({
      type: "piger-relaunch-saved", ticket: item.ticket, saved, total: item.frames.length,
      frameName: recent ? recent.node.name : null
    });
  }

  function reselect(ticket) {
    // The caller cannot provide a node id or switch pages. Re-select only on
    // the explicit frame button, never as a side effect of background export.
    if (!recent || ticket !== recent.ticket) return;
    try {
      const node = recent.node;
      if (!node.removed && recent.page === figma.currentPage.id) {
        let owner = node.parent;
        while (owner && owner.type !== "PAGE") owner = owner.parent;
        if (owner && owner.id === recent.page) {
          figma.currentPage.selection = [node];
          figma.closePlugin();
          return;
        }
      }
    } catch (_) { /* A moved or deleted frame can no longer be selected. */ }
    figma.ui.postMessage({ type: "piger-relaunch-unavailable", ticket });
  }

  function initialLaunch() {
    const command = figma.command;
    if (commands.indexOf(command) < 0) return null;
    const selected = figma.currentPage.selection;
    if (selected.length !== 1 || selected[0].type !== "FRAME") return null;
    const node = selected[0];
    try {
      const settings = clean(JSON.parse(node.getPluginData(dataKey)));
      if (!settings || !Object.prototype.hasOwnProperty.call(node.getRelaunchData(), command)) return null;
      return { id: node.id, options: command.indexOf(options) === 0, settings };
    } catch (_) {
      return null;
    }
  }

  // Count only explicitly hidden roots (a hidden parent counts once). Never
  // trigger a full-page search or walk a large instance tree for a badge.
  function inspect(message) {
    const selected = figma.currentPage.selection;
    if (!Array.isArray(message.ids) || !selected.length || selected.length !== message.ids.length ||
        selected.length > 100 || !selected.every(function (s, i) { return s.id === message.ids[i]; })) return;
    let remaining = 4000;
    let hidden = 0;
    let text = 0;
    const stack = selected.slice();
    const seen = new Set();
    while (stack.length) {
      const node = stack.pop();
      if (seen.has(node.id)) continue;
      seen.add(node.id);
      if (--remaining < 0) return;
      if (node.visible === false) {
        hidden++;
        continue;
      }
      if (node.type === "TEXT") text++;
      if ("children" in node) {
        const children = node.children;
        if (children.length + stack.length > remaining) return;
        for (const child of children) stack.push(child);
      }
    }
    figma.ui.postMessage({ type: "piger-customer-inspection", seq: message.seq, hidden, text, layers: seen.size });
  }

  launch = initialLaunch();
  figma.ui.onmessage = function (message, properties) {
    if (message && message.type === "piger-customer-ready") return sendInitialState();
    if (message && (message.type === "piger-admin-view" || message.type === "piger-view-pending")) return saveView(message);
    if (message && message.type === "piger-view-deferred") {
      const warnings = [
        "계정에 저장하지 못했어요. 다음에 열 때 다시 시도합니다.",
        "Couldn’t sync this view. We’ll retry next time you open PIGER.",
        "No se pudo sincronizar la vista. Se reintentará al abrir PIGER.",
        "表示設定を同期できませんでした。次回起動時に再試行します。",
        "视图未同步，下次打开时会重试。",
        "Falha ao sincronizar. Tentaremos de novo ao abrir o PIGER."
      ];
      figma.notify(warnings[Math.max(0, locales.indexOf(message.locale))], { error: true });
      return;
    }
    if (message && message.type === "close-plugin")
      return viewWrites.then(() => originalOnMessage.call(this, message, properties));
    if (message && message.type === "piger-customer-resize") {
      const h = Number(message.height);
      if (Number.isFinite(h)) figma.ui.resize(270, Math.max(150, Math.min(760, Math.ceil(h))));
      return;
    }
    if (message && message.type === "piger-export-assembled") {
      confirm(message);
      return;
    }
    if (message && message.type === "piger-customer-reselect") {
      reselect(message.ticket);
      return;
    }
    if (message && message.type === "request-piger-customer-inspection") {
      try { inspect(message); } catch (_) { /* Inaccessible instances keep the default labels. */ }
      return;
    }
    if (message && (message.type === "request-export" || message.type === "request-export-cancel"))
      pending = null;
    return originalOnMessage.call(this, message, properties);
  };
  return { begin, built };
})();
