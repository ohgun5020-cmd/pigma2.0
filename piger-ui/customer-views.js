// Compact screens render state from the live exporter, account and import
// dispatcher. The original buttons remain responsible for all side effects.
function createCustomerViews(ui, media) {
  const { button, label, row, section, divider, header, footer, note, wrap } = ui;
  const modes = ["psd-only", "psd-with-png", "psd-with-jpg"];
  const switchFields = [
    ["textExportMode", "editable-text", "rasterize-text", "textEdit"],
    ["imageExportMode", "smart-object-if-possible", "bitmap-only", "smart"],
    ["hiddenLayerMode", "preserve-hidden", "ignore-hidden", "includeHidden"],
  ];
  const modeName = index => ["PSD", "PSD + PNG", "PSD + JPG"][index] || "PSD";
  function outputSummary(mode, n) {
    return modeName(mode).split(" + ").map(f => f + " " + copy("miniCount", n)).join(" · ");
  }
  function selectedName() {
    return selectionName.textContent.trim();
  }
  function symbol(parent, picture) {
    icon(picture, el("span", "pg-symbol", parent));
  }
  function message(body, title, text, picture, action, caption) {
    const empty = el("div", "pg-unselected", body);
    symbol(empty, picture);
    label(empty, "pg-name", title);
    if (text) label(empty, "pg-small", text);
    if (action) footer(body, action, caption);
    return empty;
  }
  function mainView(body, s, state) {
    const expanded = state.page === "expanded";
    const mode = modes.indexOf(s.output.exportPackageMode);
    const zip = mode > 0 || s.count > 1;
    const rerun = state.repeat === s.id && s.count === 1;
    const quota = s.quota || {};
    // The native selection refresh can reset aria-busy before the server
    // responds. Keep the visual and keyboard lock tied to the reservation.
    const checking = !s.busy && quota.checking;
    const pending = !s.busy && (checking || quota.state === "pending" || mainAction.getAttribute("aria-busy") === "true");
    const locked = quota.state === "empty" || quota.state === "insufficient";
    const problem = ({
      auth: "pgNoAccess", server: "pgQuotaError", missing: "pgQuotaError",
      unknown: "pgQuotaError", timeout: "pgTimeout", changed: "pgChanged",
    })[quota.state];
    const name = s.count ? selectedName() || s.name || copy("checking") : copy("miniSelect");
    const serial = !s.count ? copy("pgPickCanvas") : zip ? outputSummary(mode, s.count) + " · ZIP" :
      s.width && s.height ? Math.round(s.width) + " × " + Math.round(s.height) + " px" : copy("checking");
    ui.workspace(false, s.busy || checking);
    body.classList.add("pg-main", "pg-convert");
    if (expanded) {
      body.classList.add("pg-expanded");
      const hero = button(body, "pg-hero", "summary", "", "", copy("miniSummary") + " · " + name);
      hero.disabled = s.busy || pending;
      media.draw(hero, s);
    }
    const card = button(body, "pg-selection", expanded ? "shrink" : "expanded", "", "",
      s.count ? name + " · " + copy(expanded ? "miniShrink" : "miniExpand") : name);
    attr(card, "aria-expanded", expanded);
    const details = el("span", "pg-identify", card);
    const thumb = el("span", "pg-thumb", details);
    if (s.count) media.draw(thumb, s);
    else icon("MiniFrame", thumb);
    const meta = el("span", "pg-meta", details);
    attr(label(meta, "pg-name", name), "title", name);
    attr(label(meta, "pg-small", serial), "title", serial);
    if (s.count) icon(expanded ? "MiniMinimize2" : "MiniMaximize2", el("span", "pg-icon", card));
    card.disabled = !s.ready || s.busy || pending;

    const bar = el("div", "pg-export-info", body);
    attr(bar, "role", "status");
    const left = copy("pgLeft", quota.remaining);
    if (s.busy || checking) {
      const status = exportCaption(s);
      bar.dataset.phase = checking ? "pgServer" : job?.phase || "pgAnalyzing";
      bar.classList.add("pg-progress");
      const caption = label(bar, "pg-small pg-progress-label", status);
      if (!checking) {
        const spinner = el("span", "pg-spinner", caption);
        attr(spinner, "aria-hidden", "true");
        caption.prepend(spinner);
      }
      if (s.busy) label(bar, "pg-small pg-progress-count", progressFraction.textContent);
      const meter = el("progress", "", bar);
      attr(meter, "aria-label", status);
    } else if (pending || locked || problem) {
      const msg = pending ? copy("pgQuotaCheck") : problem ? copy(problem) :
        quota.state === "insufficient" ? copy("pgNeed", s.count) + " · " + left : copy("pgNoCredit");
      const line = locked ? button(bar, "pg-quota-message", "plan", msg) : label(bar, "pg-quota-message", msg);
      if (!pending) line.classList.add("is-warning");
      if (locked) attr(line, "title", copy("plan"));
    } else {
      const options = button(bar, "pg-options-link", "options", copy("pgExportOptions"),
        "MiniSlidersHorizontal", copy("miniExport"));
      icon("MiniChevronRight", options);
      const balance = label(bar, "pg-balance", quota.unlimited ? copy("pgUnlimited") :
        Number.isFinite(quota.remaining) ? left : modeName(mode));
      attr(balance, "title", balance.textContent);
    }
    if (!s.busy && !pending && !locked && !problem && s.count) {
      const info = media.info();
      const warnings = [];
      if (s.output.hiddenLayerMode === "preserve-hidden" && info?.hidden > 0)
        warnings.push(copy("miniHiddenCount", info.hidden));
      if (s.output.textExportMode === "rasterize-text") warnings.push(copy("miniRaster"));
      if (s.tone === "error" && s.status) note(body, s.status, "pg-error");
      else if (!s.ready) note(body, s.status || copy("notReady"));
      else if (warnings.length) button(body, "pg-warning", "layerOptions", warnings.join(" · "), "MiniTriangleAlert");
    }

    const action = el("div", "pg-action", body);
    let title = copy(zip ? (rerun ? "miniRepeatZip" : "makeZip") : (rerun ? "miniRepeat" : "pgExportPsd"));
    if (s.busy) title = copy(s.cancelRequested ? "stopping" : "stop");
    else if (pending) title = copy("pgWait");
    else if (locked) title = copy(quota.state === "empty" ? "pgLimit" : "pgShort");
    else if (problem && s.ready) title = copy("pgRetry");
    const run = button(action, "pg-primary pg-save-file", "export", title,
      s.busy ? "MiniX" : pending ? "" : zip ? "MiniFileArchive" : "MiniDownload");
    if (pending) {
      const spinner = el("span", "pg-spinner", run);
      attr(spinner, "aria-hidden", "true");
      run.prepend(spinner);
    }
    run.disabled = mainAction.disabled || !!s.cancelRequested || !s.busy && (!s.ready || !s.count || pending || locked);
    attr(run, "aria-busy", pending);
    attr(run, "title", !s.count ? copy("miniSelect") : title);
    if (!s.busy && !pending && !locked)
      run.addEventListener("contextmenu", e => { e.preventDefault(); ui.openOptions(); });
  }

  function summary(body, s) {
    header("miniSummary");
    const info = media.info();
    const rows = section(body, selectedName());
    const count = n => n == null ? "–" : copy("miniCount", n);
    for (const [key, n] of [
      ["miniTotal", info?.layers ?? (s.pending ? null : s.stats[0])],
      ["miniText", info?.text ?? (s.pending ? null : s.stats[1])],
      ["miniHidden", info?.hidden],
    ]) row(rows, "", copy(key), count(n));
    divider(body);
    row(body, "options", copy("miniExport"), modeName(modes.indexOf(s.output.exportPackageMode)), "MiniSlidersHorizontal");
    footer(body, "back", copy("miniOK"));
  }

  function options(body, state) {
    header("miniExport", ["advanced"]);
    const formats = section(body, copy("miniFormat"));
    modes.forEach((mode, index) => {
      const choice = row(formats, "format:" + index, modeName(index), "", index ? "MiniFileArchive" : "MiniFile",
        state.draft.exportPackageMode === mode);
      choice.disabled = packageButtons[index][1].disabled;
    });
    divider(body);
    const fold = el("div", "pg-fold", body);
    const toggle = button(fold, "pg-fold-title", "layers", copy("miniLayers"), "MiniChevronRight");
    attr(toggle, "aria-expanded", state.layers);
    if (state.layers) switchFields.forEach(([key, value, other, title], i) => {
      const check = el("label", "pg-check", fold);
      label(check, "", copy(title));
      const input = el("input", "pg-switch", check);
      input.type = "checkbox";
      input.setAttribute("role", "switch");
      input.checked = state.draft[key] === value;
      input.disabled = flags[i][1].disabled || flags[i][2].disabled;
      input.addEventListener("change", () => { state.draft[key] = input.checked ? value : other; });
    });
    footer(body, "apply", copy("apply"), "MiniCheck");
  }

  function importView(body, s) {
    const files = Array.from(nativeFile.files || []);
    const key = importNote.dataset.pbCopy;
    const busy = s.busy || key === "importing" || key === "checking";
    header(files.length ? "miniImportOptions" : "fileTitle", files.length ? ["importDetail"] : []);
    if (!files.length) {
      const choose = button(body, "pg-upload", "pick", "", "MiniFolderOpen");
      label(choose, "pg-name", copy("miniChoose"));
      label(choose, "pg-small", copy("miniDrop"));
      label(choose, "pg-small", extensions.textContent);
      choose.disabled = busy;
      if (fileError || importNote.classList.contains("pb-warning")) note(body, fileError || importNote.textContent);
      return;
    }
    const choose = button(body, "pg-row pg-chosen-file", "pick", "", "", copy("change"));
    choose.disabled = busy;
    if (filePreview.src && !filePreview.hidden) {
      const image = el("img", "", choose);
      image.alt = "";
      image.src = filePreview.src;
    } else icon("MiniFile", choose);
    const meta = el("span", "pg-meta", choose);
    const name = label(meta, "pg-name", pickName.dataset.pbLabel || files[0].name);
    attr(name, "title", files.map(f => f.name).join("\n"));
    label(meta, "pg-small", fileDesc.textContent);
    icon("MiniChevronRight", choose);
    divider(body);
    const list = section(body, copy("miniPlace"));
    const flatOnly = /\.(pdf|pptx)$/i.test(files[0].name);
    layerRows.forEach(([id, title, hint, ico], i) => {
      const radio = $(id);
      const choice = row(list, "layer:" + id, copy(title), "", "Mini" + ico, flatOnly ? !!i : radio.checked);
      choice.disabled = busy || radio.disabled || (flatOnly && !i);
      attr(choice, "title", copy(hint));
    });
    if (fileError || importNote.classList.contains("pb-warning")) note(body, fileError || importNote.textContent);
    else if (busy || flatOnly || key === "sentToCanvas") label(body, "pg-small", importNote.textContent);
    const run = footer(body, "place", importButton.dataset.pbLabel || copy("toFigma"), "MiniFileInput");
    run.disabled = !!importButton.disabled || busy;
  }

  function settingsView(body, s, state) {
    header("settings", ["account"]);
    const list = section(body, copy("miniPrefs"));
    row(list, "options", copy("miniExport"), "", "MiniSlidersHorizontal");
    row(list, "theme", copy("miniTheme"), copy(({ white: "light", black: "dark" })[s.theme] || "system"), "MiniSunMoon");
    row(list, "language", copy("lang"), languageSelect.selectedOptions[0]?.textContent || s.locale, "Globe");
    if (state.preview) row(list, "return", copy("miniReturn"), "", "MiniFrame");
    divider(body);
    const user = section(body, copy("miniAccount"));
    const usage = window.__PIGER_WEB_PLAN__?.psdUsage;
    const quota = usage?.unlimited ? copy("unlimitedPsd") :
      usage?.remaining == null ? "" : copy("leftPsd", Math.max(usage.remaining, 0));
    row(user, "plan", planLabel.textContent || copy("plan"), quota, "MiniCircleUserRound");
  }
  function theme(body, s) {
    header("miniTheme");
    const active = ({ white: "light", black: "dark" })[s.theme] || "system";
    const list = section(body, copy("miniThemeChoose"));
    for (const [key, target, pic] of themeOptions)
      row(list, "theme:" + key, copy(key), "", "Mini" + pic, key === active);
  }
  function language(body) {
    header("lang");
    const list = section(body);
    for (const o of languageSelect.options) {
      if (o.value === "auto" || pbLocales.includes(o.value))
        row(list, "language:" + o.value, o.textContent, "", "Globe", o.selected);
    }
  }

  function resultView(body, s, state) {
    header(state.page === "importResult" ? "miniDone" : "pgSaveReady");
    if (state.page === "importResult") {
      message(body, copy("imported"), completedFile, "MiniCheck", "home", copy("miniOK"));
      return;
    }
    const details = receiptData?.details;
    const summary = [];
    if (details) {
      for (const item of details.pack.split(" + "))
        summary.push(item + " " + copy("miniCount", details.roots));
      if (details.editable) summary.push(copy("editable") + " " + copy("miniCount", details.editable));
      if (s.output.textExportMode === "rasterize-text") summary.push(copy("miniRaster"));
    }
    const fileName = lastDownload.download || lastDownload.textContent.trim();
    body.classList.add("pg-finished");
    const ready = el("div", "pg-receipt-summary", body);
    symbol(ready, "MiniCheck");
    const detailsBox = el("div", "pg-meta", ready);
    const file = label(detailsBox, "pg-name", fileName);
    attr(file, "title", copy("miniReady", fileName));
    label(detailsBox, "pg-small", summary.join(" · ") || receipt.dataset.pbLabel || copy("miniDone"));
    if (details?.fallback) note(body, copy("fallbackPsd", details.fallback));
    if (state.saved && state.saved.saved < state.saved.total) note(body, copy("miniSavedFail"));
    const linked = state.saved?.saved > 0 && state.source?.single;
    if (state.unavailable) note(body, copy("miniChanged"));
    if (linked) {
      const item = button(body, "pg-reminder", "reselect");
      item.disabled = !!state.unavailable;
      label(item, "pg-small", copy("miniAgain"));
      const title = label(item, "pg-file", state.source.name);
      attr(title, "title", state.source.name);
    }
    if (details?.rasterized || details?.fallback)
      row(body, "receipt", copy("miniReview"), details.rasterized ? String(details.rasterized) : "", "MiniFile");
    footer(body, linked ? "canvas" : "home", copy(linked ? "miniBack" : "miniOK"), "MiniCheck");
    const save = button(body, "pg-link pg-save", "save", copy("miniSave"), "MiniDownload");
    save.disabled = !issuedUrl || lastDownload.getAttribute("aria-disabled") === "true";
  }

  function show(body, s, state) {
    const page = state.page;
    switch (page) {
      case "home":
      case "expanded": return mainView(body, s, state);
      case "summary": return summary(body, s);
      case "options": return options(body, state);
      case "import": return importView(body, s);
      case "settings": return settingsView(body, s, state);
      case "theme": return theme(body, s);
      case "language": return language(body);
      case "importResult":
      case "result": return resultView(body, s, state);
      case "locked":
      case "unavailable":
      case "changed":
        header("miniDone");
        message(body, copy(state.tool || "miniEdit"),
          copy(page === "locked" ? (state.requiredTier === "Basic" ? "miniBasic" : "miniLocked") :
            page === "changed" ? "miniChanged" : "miniUnavailable"),
          page === "locked" ? "MiniLockKeyhole" : "MiniTriangleAlert", "back", copy("miniOK"));
        return;
      case "guard": {
        header("miniEdit");
        body.classList.add("pg-confirmation");
        const info = el("div", "pg-change", body);
        label(info, "pg-name", copy(state.tool));
        label(info, "pg-small", copy("miniGuardHint"));
        const name = selectedName() || copy("miniSelect");
        const selection = el("div", "pg-reminder", body);
        icon("MiniLayers", selection);
        attr(label(selection, "pg-label", name), "title", name);
        const actions = el("div", "pg-confirm-actions", body);
        button(actions, "pg-link", "back", copy("miniCancel"));
        footer(actions, "confirm", copy("apply"), "MiniCheck");
        return;
      }
      default: return false;
    }
  }
  return { show, modes };
}
