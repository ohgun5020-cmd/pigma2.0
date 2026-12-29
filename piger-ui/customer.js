// Route customers through the small window. Auth, entitlements, document
// changes and billing stay in the native 2.9.6 controllers.
function createCustomerPanel() {
  const state = { page: "home", preview: false, layers: false, draft: null, repeat: "", source: null, saved: null };
  const nativePages = new Set(["advanced", "receipt", "importDetail", "account", "plan"]);
  const editPage = /^(edit|all|search|favorites|category-[0-4]|guard|locked|changed|unavailable)$/;
  const accountPage = /^(settings|account|plan|theme|language)$/;
  const importPage = /^(import|importDetail|importResult)$/;
  const history = [];
  let active = false, ready = false, launch = null, signature = "", currentAccount = "";
  let scopedOutput = null;
  let checkingSession = false, restoring = false;
  let lastSize = 560, lastResult = "", lastImport = "";
  let titlebar, body;
  const viewport = el("div", "pg-viewport");
  const wrap = el("section", "", viewport);
  wrap.id = "piger-mini";
  viewport.hidden = true;
  app.querySelector(".topbar").after(viewport);
  const send = pluginMessage => parent.postMessage({ pluginMessage }, "*");
  const admin = () => doc.dataset.pigerWebAdmin === "true" && window.__PIGER_WEB_PLAN__?.isAdmin === true;
  const account = () => window.__PIGER_WEB_ACCOUNT__?.user;
  // The live login and session payloads supply email + createdAt, but no user ID.
  // This local lookup key never grants access. Only admin() can enable preview.
  const customerViews = new Set();
  function viewScope(user) {
    const identity = String(user?.email || user?.id || "").trim().toLowerCase();
    if (!identity) return "";
    const value = identity + "|" + (user.createdAt || user.id || "");
    let hash = 2166136261;
    for (let i = 0; i < value.length; i++) hash = Math.imul(hash ^ value.charCodeAt(i), 16777619);
    return (hash >>> 0).toString(16).padStart(8, "0");
  }
  function chooseView(customer) {
    const scope = viewScope(account());
    if (!admin() || !ready || !scope) return false;
    if (customer) customerViews.add(scope);
    else customerViews.delete(scope);
    send({ type: "piger-admin-view", scope, customer, locale: pbLocales[localeIndex] });
    return true;
  }
  const inNative = () => nativePages.has(state.page);
  const shownDialog = () => all(".modal-backdrop:not([hidden])").some(node =>
    node.getAttribute("aria-hidden") !== "true" && getComputedStyle(node).display !== "none");
  const preview = control(null, "pg-preview-entry", "", () => {
    if (!chooseView(true)) return;
    routeSettings(null);
    switchTab("home");
    schedule();
  });
  preview.id = "pigerCustomerPreview";
  icon("LayerGroup", preview);
  line(preview, "pg-preview-title", "miniPreview");
  icon("ChevronRight", preview);
  preview.hidden = true;
  $("pigerWebRefreshButton").closest(".piger-web-actions-row").before(preview);

  function label(parent, cls, value) {
    const n = el("span", cls, parent);
    put(n, value);
    return n;
  }
  function button(parent, cls, action, title, picture, hint) {
    const control = el("button", cls, parent);
    control.type = "button";
    control.dataset.miniAction = action;
    if (picture) icon(picture, control);
    if (title) label(control, "pg-label", title);
    if (hint) {
      attr(control, "title", hint);
      attr(control, "aria-label", hint);
    }
    return control;
  }
  function row(parent, action, title, meta, picture, checked) {
    const line = action ? button(parent, "pg-row", action, title, picture) : el("div", "pg-row", parent);
    if (!action) label(line, "pg-label", title);
    const end = el("span", "pg-muted", line);
    if (meta !== undefined && meta !== null && meta !== "") label(end, "pg-small", meta);
    if (checked !== undefined) {
      attr(line, "aria-pressed", checked);
      line.classList.toggle("is-on", checked);
      if (checked) icon("MiniCheck", end);
    } else if (action) icon("MiniChevronRight", end);
    return line;
  }
  function header(key, shortcuts = [], compact = false) {
    if (key) {
      button(titlebar, "pg-icon pg-back", "back", "", "MiniArrowLeft", copy("back"));
      const title = label(titlebar, "pg-title", copy(key));
      title.setAttribute("role", "heading");
      title.setAttribute("aria-level", "1");
    } else {
      titlebar.classList.add("is-home");
      const logo = icon("MiniLogo", titlebar);
      logo.classList.add("pg-brand");
      if (state.preview && !compact) button(titlebar, "pg-admin", "return", copy("admin"), "MiniFrame", copy("miniReturn"));
    }
    const shortcutMap = {
      search: ["Search", "search"], favorites: ["Pin", "miniFavorite"],
      advanced: ["MiniSlidersHorizontal", "advanced"], account: ["MiniCircleUserRound", "miniAccountMore"],
      importDetail: ["MiniSlidersHorizontal", "miniAdvanced"],
    };
    for (const action of shortcuts) {
      const [image, name] = shortcutMap[action];
      button(titlebar, "pg-icon", action, "", image, copy(name));
    }
    const close = button(titlebar, "pg-icon", "close", "", "MiniX", copy("close"));
    close.disabled = !!readPanel().busy;
    attr(wrap, "aria-label", "PIGER" + (key ? " · " + copy(key) : ""));
    return titlebar;
  }
  function workspace(editing, locked = false) {
    const top = header();
    top.classList.add("pg-work-head");
    button(top, "pg-icon", "import", "", "MiniFileInput", copy("fileTitle"));
    button(top, "pg-icon", "settings", "", "MiniSettings", copy("settings"));
    top.append(top.querySelector('[data-mini-action="close"]'));
    const tabs = el("div", "pg-work-tabs");
    top.after(tabs);
    attr(tabs, "role", "tablist");
    attr(tabs, "aria-label", copy("pgTabGroup"));
    for (const [key, title, image] of [["home", "pgPsdTab", "MiniFile"], ["edit", "pgEditTab", "MiniSlidersHorizontal"]]) {
      const selected = (key === "edit") === editing;
      const tab = button(tabs, "pg-work-tab", key, copy(title), image);
      tab.id = "pg-tab-" + key;
      attr(tab, "role", "tab");
      attr(tab, "aria-controls", "pg-work-panel");
      attr(tab, "aria-selected", selected);
      tab.tabIndex = selected ? 0 : -1;
    }
    body.id = "pg-work-panel";
    attr(body, "role", "tabpanel");
    attr(body, "aria-labelledby", "pg-tab-" + (editing ? "edit" : "home"));
    if (locked) for (const b of [...all("button", top), ...all("button", tabs)]) b.disabled = true;
  }
  function section(parent, name) {
    const group = el("div", "pg-section", parent);
    if (name) label(group, "pg-group-label", name);
    return group;
  }
  function divider(parent) { el("div", "pg-rule", parent); }
  function footer(parent, action, text, picture) {
    return button(el("div", "pg-action", parent), "pg-primary", action, text, picture);
  }
  function note(parent, value, extra = "") {
    const box = el("div", "pg-warning " + extra, parent);
    attr(box, "role", "status");
    icon("MiniTriangleAlert", box);
    label(box, "pg-label", value);
    return box;
  }
  const ui = {
    button, label, row, section, divider, header, workspace, footer, note, wrap,
    top: () => titlebar, togglePins: () => handle("pickPins"), openOptions: () => handle("options"),
  };
  const tools = createCustomerTools(ui);
  const media = createCustomerMedia(send, paintPreview);
  const views = createCustomerViews(ui, media);

  function paintPreview() {
    if (active && (state.page === "home" || state.page === "expanded"))
      media.draw(wrap.querySelector(".pg-thumb,.pg-hero"), readPanel());
  }
  function resize() {
    if (!active) return;
    // The name-replacement dialog manages its own wide result list.
    if (innerWidth > 300 && shownDialog()) {
      lastSize = 0;
      return;
    }
    const height = shownDialog() || inNative() ? 560 :
      Math.min(760, Math.max(150, Math.ceil(wrap.getBoundingClientRect().height)));
    if (height === lastSize || !wrap.isConnected) return;
    lastSize = height;
    send({ type: "piger-customer-resize", height });
  }

  function switchTab(page) {
    const desired = editPage.test(page) ? "ai" : importPage.test(page) ? "import" :
      accountPage.test(page) ? "settings" : "main";
    const id = { ai: "tabAi", main: "tabMain", import: "tabImport", settings: "tabSettings" }[desired];
    if (readPanel().tab !== desired) $(id).click();
  }
  function pageKey(s) {
    return JSON.stringify([s.id, s.count, s.name, rootInfo?.selectionSignature]);
  }
  function navigate(page, remember = true) {
    const prev = state.page;
    if (prev === page) return;
    if (page === "home") history.length = 0;
    else if (page === "edit") history.splice(0, history.length, { page: "home", scroll: 0, action: "edit" });
    else if (remember) {
      // Never build a loop when toggling back and forth between search and pins.
      const i = history.findIndex(h => h.page === page);
      if (i >= 0) history.splice(i);
      else history.push({ page: prev, scroll: wrap.querySelector(".pg-found")?.scrollTop || 0,
        action: document.activeElement?.dataset?.miniAction });
    }
    const s = readPanel();
    if (prev === "advanced") {
      exportOptions.open = false;
      state.draft = { ...s.output };
    }
    if (prev === "plan" || prev === "account") {
      for (const panel of panelList) panel.open = false;
      routeSettings(null);
    }
    if (prev === "result" && page !== "receipt") leaveResult();
    tools.leave(page);
    if (page === "edit" && !editPage.test(prev) ||
        page === "search" && !["guard", "locked", "changed", "unavailable", "favorites"].includes(prev)) tools.clear();
    if (page === "options" && prev !== "advanced") {
      state.draft = { ...s.output };
      state.layers = false;
    }
    state.page = page;
    switchTab(page);
    if (page === "plan") {
      const plan = $("settingsPlanStatusPanel");
      if (!plan.hidden && !plan.hasAttribute("inert")) {
        plan.open = true;
        routeSettings(plan);
      }
    }
    if (page === "advanced") exportOptions.open = true;
    if (page === "receipt") review.open = true;
    if (page === "importDetail") importOptions.open = true;
    viewport.scrollTop = 0;
    signature = "";
    schedule();
  }
  function back() {
    const target = history.pop();
    navigate(target?.page || "home", false);
    if (target) requestAnimationFrame(() => {
      const list = wrap.querySelector(".pg-found");
      if (list) list.scrollTop = target.scroll;
      if (target.action)
        all("button", wrap).find(b => b.dataset.miniAction === target.action)?.focus({ preventScroll: true });
    });
  }
  function applyOutput(output) {
    scopedOutput = null;
    document.dispatchEvent(new CustomEvent("piger:apply-output", { detail: output }));
  }

  // Destructive one-click commands gain a selection check. Hidden-layer
  // removal already has its own native preview and confirmation.
  const guard = new Set(["unlock", "detach", "autolayout", "guide", "pixel", "buttonSize",
    "radius", "colors", "textStyle", "fix", "lineHeight", "clearTypo", "crop", "originalSize", "merge"]);
  function runTool(key, confirmed = false) {
    const t = tools.entry(key);
    state.tool = key;
    if (!t || tools.disabled(t) && !tools.locked(t)) return navigate("unavailable");
    if (tools.locked(t)) {
      state.requiredTier = tools.tier(t);
      return navigate("locked");
    }
    if (!confirmed && guard.has(key) && readPanel().count) {
      state.guardedFor = pageKey(readPanel());
      return navigate("guard");
    }
    if (confirmed) {
      if (state.guardedFor !== pageKey(readPanel())) {
        navigate("changed", false);
        return;
      }
      back();
    }
    // Do not post tool commands directly. Dispatch through the native control,
    // which also owns plan checks, preflights, cancellation and dialogs.
    const opened = t.group.open;
    t.group.open = true;
    t.btn.click();
    if (!opened) t.group.open = false;
    schedule();
  }

  function handle(action) {
    const [name, arg] = action.split(":");
    const s = readPanel();
    if (s.busy && name !== "export") return;
    switch (name) {
      case "canvas":
      case "close": send({ type: "close-plugin" }); return;
      case "reselect": send({ type: "piger-customer-reselect", ticket: state.ticket }); return;
      case "return":
        if (!chooseView(false)) return;
        switchTab("settings");
        $("settingsPlanStatusPanel").open = true;
        routeSettings($("settingsPlanStatusPanel"));
        schedule();
        return;
      case "back":
      case "shrink": back(); return;
      case "layerOptions":
        navigate("options");
        state.layers = true;
        return;
      case "export":
        if (mainAction.disabled || s.cancelRequested || (s.busy && state.page !== "home" && state.page !== "expanded")) return;
        if (!s.busy) {
          state.source = { name: selectionName.textContent, single: s.count === 1 };
          state.saved = null;
        }
        mainAction.click();
        break;
      case "save":
        if (issuedUrl && lastDownload.getAttribute("aria-disabled") !== "true") lastDownload.click();
        break;
      case "format":
        state.draft.exportPackageMode = views.modes[Number(arg)];
        signature = "";
        break;
      case "layers":
        state.layers = !state.layers;
        signature = "";
        break;
      case "apply":
        applyOutput(state.draft);
        back();
        return;
      case "advanced":
        applyOutput(state.draft);
        navigate("advanced");
        return;
      case "pick":
        if (!nativeFile.disabled) nativeFile.click();
        return;
      case "layer":
        if (arg === "importLayersKeep" || arg === "importLayersFlatten") $(arg).click();
        break;
      case "place":
        if (!importButton.disabled) {
          lastImport = "";
          importButton.click();
        }
        break;
      case "theme":
        if (!arg) return navigate(name);
        themeOptions.find(item => item[0] === arg)?.[1].click();
        break;
      case "language":
        if (!arg) return navigate(name);
        if (arg === "auto" || pbLocales.includes(arg)) {
          languageSelect.value = arg;
          languageSelect.dispatchEvent(new Event("change", { bubbles: true }));
        }
        break;
      case "quick":
      case "tool": runTool(arg); return;
      case "confirm": runTool(state.tool, true); return;
      case "groups": navigate("edit"); return;
      case "foldPins":
        tools.foldPins();
        signature = "";
        break;
      case "addPins":
      case "pickPins":
        if (state.page !== "edit" && state.page !== "all") return;
        tools.toggleEdit();
        signature = "";
        break;
      case "pin": tools.toggle(arg); break;
      case "term": tools.setTerm(Number(arg)); return;
      case "clear": tools.setTerm(-1); return;
      default: navigate(name); return;
    }
    schedule();
  }
  wrap.addEventListener("click", event => {
    const b = event.target.closest("button[data-mini-action]");
    if (b && !b.disabled && active) handle(b.dataset.miniAction);
  });
  window.addEventListener("keydown", event => {
    if (!active || event.defaultPrevented || event.isComposing || event.keyCode === 229 ||
        tools.inComposition() || shownDialog() || readPanel().busy) return;
    if (event.target.matches?.(".pg-work-tab") && ["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) {
      event.preventDefault();
      const first = event.key === "Home" || (event.key !== "End" && state.page !== "home" && state.page !== "expanded");
      const key = first ? "home" : "edit";
      navigate(key);
      requestAnimationFrame(() => wrap.querySelector("#pg-tab-" + key)?.focus({ preventScroll: true }));
      return;
    }
    if (tools.keyboard(event, state.page)) {
      event.preventDefault();
      return;
    }
    if (event.key === "Escape" && state.page !== "home" && !readPanel().busy) {
      event.preventDefault();
      back();
    }
    if ((event.key === "f" && (event.metaKey || event.ctrlKey) || event.key === "/") &&
      (["home", "edit", "all", "search", "favorites"].includes(state.page) || state.page.startsWith("category-")) &&
      !event.target.closest?.("input,textarea,[contenteditable]")) {
      event.preventDefault();
      if (state.page === "search") wrap.querySelector(".pg-query")?.focus();
      else navigate("search");
    }
  });
  nativeFile.addEventListener("change", () => {
    lastImport = "";
    signature = "";
    schedule();
  });
  filePreview.addEventListener("load", schedule);
  selectionImg.addEventListener("load", paintPreview);
  wrap.addEventListener("dragover", event => {
    if (state.page === "import" && event.dataTransfer?.types.includes("Files")) event.preventDefault();
  });
  wrap.addEventListener("drop", event => {
    if (state.page !== "import" || !event.dataTransfer?.files.length) return;
    event.preventDefault();
    event.stopPropagation();
    if (nativeFile.disabled || readPanel().busy) return;
    nativeFile.files = event.dataTransfer.files;
    nativeFile.dispatchEvent(new Event("change", { bubbles: true }));
  });

  function changeMode(show, userId) {
    signature = "";
    media.reset();
    history.length = 0;
    tools.resetAccount();
    active = show;
    currentAccount = userId;
    state.page = "home";
    state.repeat = "";
    state.saved = state.source = null;
    state.tool = state.guardedFor = "";
    state.draft = null;
    lastResult = issuedUrl;
    lastImport = completedFile;
    viewport.hidden = !active;
    if (active) {
      attr(doc, "data-piger-customer", "true");
      window.__PIGER_AI_CORRECTION_REFRESH_SHORTCUTS__?.();
      if (!readPanel().busy) switchTab("home");
    } else {
      doc.removeAttribute("data-piger-customer");
      doc.removeAttribute("data-pg-native");
      wrap.replaceChildren();
      if (lastSize !== 560) send({ type: "piger-customer-resize", height: 560 });
      lastSize = 560;
    }
  }

  function update(s) {
    const user = account();
    // While the saved session resolves, show a neutral mini window. Do not
    // populate the tools, quota or admin controls until the account is known.
    if (checkingSession && (user || !window.__PIGER_WEB_SESSION_PENDING__?.())) checkingSession = false;
    if (ready && checkingSession && customerViews.size) {
      if (!restoring) {
        restoring = true;
        viewport.hidden = false;
        attr(doc, "data-piger-customer", "true");
        const status = el("div", "pg-restore", wrap);
        attr(status, "role", "status");
        icon("MiniLogo", status);
        const caption = el("div", "pg-progress-label", status);
        attr(el("span", "pg-spinner", caption), "aria-hidden", "true");
        line(caption, "", "pgWait");
        lastSize = 212;
        send({ type: "piger-customer-resize", height: lastSize });
      }
      return;
    }
    const userId = user ? String(user.id || user.email || "signed-in") : "";
    state.preview = ready && admin() && customerViews.has(viewScope(user));
    const show = ready && !!user && (!admin() || state.preview);
    const hideEntry = !(ready && admin() && !state.preview);
    if (preview.hidden !== hideEntry) preview.hidden = hideEntry;
    if (restoring || active !== show || currentAccount !== userId) {
      restoring = false;
      changeMode(show, userId);
      s = readPanel();
    }
    if (launch && user && s.preferencesReceived && s.ready && !s.busy && (!s.pending || launch.id === s.id)) {
      const pending = launch;
      launch = null;
      if (s.count === 1 && pending.id === s.id) {
        switchTab("home");
        scopedOutput = { id: pending.id, previous: s.output, restored: pending.settings };
        document.dispatchEvent(new CustomEvent("piger:restore-output", { detail: pending.settings }));
        state.repeat = pending.id;
        if (pending.options) {
          if (active) navigate("options");
          else exportOptions.open = true;
        }
        s = readPanel();
      }
    }
    // A frame opened from Properties must not silently change a different
    // selection's output. Preserve explicit changes made in either layout.
    if (scopedOutput && !s.busy && s.tab === "main" &&
        (s.count !== 1 || (!s.pending && s.id !== scopedOutput.id))) {
      const { previous, restored } = scopedOutput;
      scopedOutput = null;
      if (Object.keys(restored).every(key => restored[key] === s.output[key])) {
        document.dispatchEvent(new CustomEvent("piger:restore-output", { detail: previous }));
        s = readPanel();
        if (state.page === "options") state.draft = { ...s.output };
      }
    }
    if (!active) return;
    if (state.repeat && (s.count !== 1 || (!s.pending && state.repeat !== s.id))) state.repeat = "";
    if (state.page === "expanded" || state.page === "summary") {
      if (!s.count && !s.busy) navigate("home");
    }
    if (issuedUrl && issuedUrl !== lastResult && s.tab === "main" && !s.busy) {
      lastResult = issuedUrl;
      history.length = 0;
      navigate("result", false);
    }
    if (completedFile && completedFile !== lastImport && s.tab === "import" && !s.busy) {
      lastImport = completedFile;
      history.length = 0;
      navigate("importResult", false);
    }
    if (state.page === "receipt" && !mainStack.classList.contains("pb-finished")) navigate("home");
    if (state.page === "advanced" && !exportOptions.open) back();
    if (state.page === "plan" && !$("settingsPlanStatusPanel").open) back();
    if (s.tab === "ai" && !editPage.test(state.page) && !s.busy) navigate("edit");
    media.sync(s, state.page);

    const native = inNative();
    if (native) attr(doc, "data-pg-native", state.page);
    else doc.removeAttribute("data-pg-native");
    const edit = editPage.test(state.page);
    const usage = window.__PIGER_WEB_PLAN__?.psdUsage;
    // Typing in an IME requires the same input element until composition ends.
    // Canvas and quota updates do not change the search or category screens.
    const browsing = /^(edit|all|search|favorites|category-[0-4])$/.test(state.page);
    // Preserve the running CSS animation across selection-stat refreshes and
    // progress ticks. Read the latest selection again at the approval gate.
    const exporting = (state.page === "home" || state.page === "expanded") && (s.quota?.checking || s.busy);
    const revision = exporting
      ? JSON.stringify(["exporting", state.page, localeIndex, s.theme, state.preview, s.id, s.count,
        s.busy, s.cancelRequested, s.busy && mainAction.disabled, job?.phase, !!job?.total])
      : browsing
      ? JSON.stringify([state.page, localeIndex, s.theme, s.busy, tools.stateKey()])
      : JSON.stringify([
      state.page, localeIndex, s.theme, s.tab, s.busy, s.cancelRequested, s.output, state.preview,
      edit ? tools.stateKey() : null, s.quota, state.tool, s.id, s.name, s.ready, s.count, s.pending, s.stats,
      s.width, s.height, s.status, s.tone, media.info(), state.saved, state.repeat, job?.current, job?.total,
      mainAction.disabled, mainLabel.textContent, mainLabel.dataset.pbLabel, mainAction.getAttribute("aria-busy"),
      bundleNote.hidden, planLabel.textContent, usage?.remaining, usage?.unlimited, issuedUrl, lastDownload.download,
      importButton.disabled, importNote.dataset.pbCopy, fileError, completedFile, filePreview.hidden,
      pickName.dataset.pbLabel, fileDesc.textContent, $("importLayersKeep").checked, $("importLayersKeep").disabled,
    ]);
    if (state.page === "search" && tools.inComposition()) return;
    if (signature !== revision) {
      tools.reset();
      const sameView = wrap.dataset.page === state.page;
      const focus = wrap.contains(document.activeElement) ? document.activeElement : null;
      const oldScroll = sameView ? wrap.querySelector(".pg-found,.pg-shortcuts,.pg-pin-shelf")?.scrollTop : 0;
      const cursor = focus?.selectionStart;
      signature = revision;
      attr(wrap, "data-page", state.page);
      wrap.replaceChildren();
      titlebar = el("header", "pg-header", wrap);
      if (native) {
        header(({ account: "miniAccountMore", plan: "plan", advanced: "advanced",
          receipt: "miniReview", importDetail: "miniImportOptions" })[state.page]);
      } else {
        body = el("div", "pg-content", wrap);
        if (edit && !["locked", "guard", "changed", "unavailable"].includes(state.page)) {
          tools.show(state.page, body);
        } else views.show(body, s, state);
      }
      if (state.page === "search" && (!sameView || focus?.classList.contains("pg-query"))) {
        const field = wrap.querySelector(".pg-query");
        field.focus({ preventScroll: true });
        if (cursor != null) field.setSelectionRange(cursor, cursor);
      } else if (sameView && focus?.dataset.miniAction) {
        all("button", wrap).find(b => b.dataset.miniAction === focus.dataset.miniAction)?.focus({ preventScroll: true });
      }
      if (oldScroll) {
        const list = wrap.querySelector(".pg-found,.pg-shortcuts,.pg-pin-shelf");
        if (list) list.scrollTop = oldScroll;
      }
    }
    if (exporting && s.busy) {
      const meter = wrap.querySelector(".pg-progress progress");
      const count = wrap.querySelector(".pg-progress-count");
      if (meter && job?.total > 0) {
        meter.max = job.total;
        meter.value = Math.min(job.total, Math.max(0, job.current || 0));
      }
      if (count) put(count, progressFraction.textContent);
    }
    resize();
  }

  function receive(message) {
    if (message.type === "piger-web-auth-state") checkingSession = !active && !account() && !!message.state?.accessToken;
    if (message.type === "piger-customer-state" && !ready) {
      if (Array.isArray(message.customerViews)) {
        for (const scope of message.customerViews) customerViews.add(scope);
      }
      ready = true;
      launch = message.launch;
    }
    if (message.type === "export-bundle-started") {
      state.unavailable = false;
      state.saved = null;
      state.ticket = message.pigerTicket;
    }
    if (message.type === "piger-relaunch-saved" && state.ticket === message.ticket) {
      state.saved = message;
      state.source = typeof message.frameName === "string" ? { name: message.frameName, single: true } : null;
    }
    if (message.type === "piger-relaunch-unavailable" && state.ticket === message.ticket) {
      state.unavailable = true;
      signature = "";
    }
    if (active && (message.type === "piger-customer-preview" || message.type === "piger-customer-inspection"))
      media.accept(message);
  }

  const modalObserver = new MutationObserver(() => { if (active) schedule(); });
  function watch(box) {
    modalObserver.observe(box, { attributes: true, attributeFilter: ["hidden", "aria-hidden", "class"] });
  }
  all(".modal-backdrop").forEach(watch);
  const additions = new MutationObserver(entries => {
    for (const change of entries) for (const node of change.addedNodes) {
      if (node.nodeType !== 1 || !node.matches(".modal-backdrop")) continue;
      watch(node);
      if (active) schedule();
    }
    if (active && entries.some(m => [...m.removedNodes].some(n => n.classList?.contains("modal-backdrop"))))
      schedule();
  });
  additions.observe(app, { childList: true });
  additions.observe(document.body, { childList: true });
  new MutationObserver(schedule).observe($("pigerWebRefreshButton"), { attributeFilter: ["disabled"] });
  new ResizeObserver(resize).observe(wrap);
  for (const d of [exportOptions, ...panelList]) d.addEventListener("toggle", schedule);
  return { update, receive, paintPreview, start: () => send({ type: "piger-customer-ready" }) };
}
const customerPanel = createCustomerPanel();
