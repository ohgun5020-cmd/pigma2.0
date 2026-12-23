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
    const info = media.info();
    const mode = modes.indexOf(s.output.exportPackageMode);
    const multiple = s.count > 1;
    const zip = mode > 0 || multiple;
    const rerun = state.repeat === s.id && s.count === 1;
    const serial = zip ? outputSummary(mode, s.count) :
      s.width && s.height ? Math.round(s.width) + " × " + Math.round(s.height) + " px" : copy("checking");
    header();
    body.classList.add("pg-main");
    if (!s.count && !s.busy) {
      message(body, copy("miniSelect"), copy("miniSelectHint"), "MiniFrame");
      const links = el("div", "pg-links-empty", body);
      footer(links, "import", copy("fileTitle"), "MiniFolderOpen");
      button(links, "pg-icon", "settings", "", "MiniSettings", copy("settings"));
      return;
    }
    if (expanded) {
      body.classList.add("pg-expanded");
      const hero = button(body, "pg-hero", "summary", "", "", copy("miniSummary") + " · " + selectedName());
      hero.disabled = s.busy;
      media.draw(hero, s);
    }
    const card = button(body, "pg-selection", expanded ? "shrink" : "expanded", "", "",
      selectedName() + " · " + copy(expanded ? "miniShrink" : "miniExpand"));
    attr(card, "aria-expanded", expanded);
    const details = el("span", "pg-identify", card);
    if (!expanded) media.draw(el("span", "pg-thumb", details), s);
    const meta = el("span", "pg-meta", details);
    const name = label(meta, "pg-name", selectedName() || copy("checking"));
    attr(name, "title", name.textContent);
    label(meta, "pg-small", serial);
    icon(expanded ? "MiniMinimize2" : "MiniMaximize2", el("span", "pg-icon", card));
    card.disabled = !s.ready || s.busy;
    if (s.busy) {
      const status = el("div", "pg-progress", body);
      label(status, "pg-small", copy(s.cancelRequested ? "stopping" : "building"));
      if (job?.total) {
        label(status, "pg-small", progressFraction.textContent);
        const meter = el("progress", "", status);
        meter.max = job.total;
        meter.value = Math.min(job.total, Math.max(0, job.current || 0));
      }
    } else if (s.tone === "error" && s.status) note(body, s.status, "pg-error");
    else if (!s.ready) note(body, s.status || copy("notReady"));
    else {
      const warnings = [];
      if (s.output.hiddenLayerMode === "preserve-hidden" && info?.hidden !== 0)
        warnings.push(info ? copy("miniHiddenCount", info.hidden) : copy("miniIncludes"));
      if (s.output.textExportMode === "rasterize-text") warnings.push(copy("miniRaster"));
      if (warnings.length)
        button(body, "pg-warning", "layerOptions", warnings.join(" · "), "MiniTriangleAlert");
    }

    const action = el("div", "pg-action", body);
    let title = copy(zip ? (rerun ? "miniRepeatZip" : "makeZip") : (rerun ? "miniRepeat" : "makePsd"));
    if (zip && !bundleNote.hidden) title += " · " + copy("files", s.count * (mode > 0 ? 2 : 1));
    if (s.busy) title = copy(s.cancelRequested ? "stopping" : "stop");
    else if (mainAction.disabled || mainAction.getAttribute("aria-busy") === "true")
      title = mainLabel.dataset.pbLabel || mainLabel.textContent.trim() || copy("checking");
    const run = button(action, "pg-primary", "export", title, s.busy ? "MiniX" : zip ? "MiniFileArchive" : "MiniDownload");
    run.disabled = mainAction.disabled || !!s.cancelRequested;
    if (!s.busy) button(action, "pg-split", "options", "", "MiniChevronDown", copy("miniExport"));
    const links = el("div", "pg-links", body);
    button(links, "pg-link", "import", copy("fileTitle"), "MiniFileInput");
    button(links, "pg-link", "edit", copy("miniEdit"), "MiniSlidersHorizontal");
    button(links, "pg-icon", "settings", "", "MiniSettings", copy("settings"));
    for (const b of all("button", links)) b.disabled = s.busy;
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
    header("miniDone");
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
    message(body, copy("miniReady", fileName), summary.join(" · ") || receipt.dataset.pbLabel || "", "MiniCheck");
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
    footer(body, linked ? "canvas" : "home", copy(linked ? "miniBack" : "miniOK"));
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
