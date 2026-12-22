// Only replace labels that have a fixed meaning. Counts, selections, job results,
// warnings, prices, error text and permission states belong to the existing controllers.
const dialogLabels = {
  layerNameReplaceModalTitle: "findReplace",
  layerNameReplaceModalDescription: "findHint",
  layerNameModeReplaceButton: "replace",
  layerNameModeAffixButton: "affix",
  layerNameScopeLabel: "scope",
  layerNameCaseLabelText: "case",
  layerNameCheckedOnlyLabelText: "checkedOnly",
  layerNameReplaceCancel: "cancel",
  splitLongFrameModeTitle: "splitTitle",
  splitLongFrameModeDescription: "splitHint",
  aiTypoAuditModalTitle: "typoTitle",
  aiTypoAuditModalDescription: "typoHint",
  aiTranslateModalTitle: "translateTitle",
  aiTranslateModalDescription: "translateHint",
  aiTranslateModalCancel: "cancel",
  aiTextHighlightModalTitle: "highlightTitle",
  aiTextHighlightModalDescription: "highlightHint",
  aiTextHighlightModalCancel: "cancel",
  aiSkewTransformModalTitle: "skewTitle",
  aiSkewTransformCancel: "cancel",
  aiSkewTransformReset: "resetValue",
  aiApiKeyModalTitle: "apiNeed",
  aiApiKeyModalDescription: "apiHint",
  aiApiKeyModalCancel: "later",
  aiApiKeyModalSettings: "apiAction",
  imageSharpenPresetTitle: "sharpTitle",
  imageAutoTonePresetTitle: "toneTitle",
  psdLongExportTitle: "longTitle",
  originalImageDownloadTitle: "originalTitle",
};
const modalFields = [
  ["#splitLongFrameSystemModeButton strong", "splitAuto"],
  ["#splitLongFrameSystemModeButton span", "splitAutoHint"],
  ["#splitLongFrameUserModeButton strong", "splitManual"],
  ["#splitLongFrameUserModeButton span", "splitManualHint"],
  ["#aiTypoAuditSpeedButton strong", "fast"],
  ["#aiTypoAuditSpeedButton span", "fastHint"],
  ["#aiTypoAuditQualityButton strong", "detail"],
  ["#aiTypoAuditQualityButton span", "detailHint"],
  [".text-highlight-modal-preview-label", "highlightPreview"],
  [".image-sharpen-preset-modal-copy .modal-description", "sharpHint"],
  ['[data-sharpen-mode="wide-unsharp"] strong', "edge"],
  ['[data-sharpen-mode="wide-unsharp"] span', "edgeHint"],
  ['[data-sharpen-mode="texture-sharpen"] strong', "texture"],
  ['[data-sharpen-mode="texture-sharpen"] span', "textureHint"],
  [".image-sharpen-level-label", "level"],
  [".image-sharpen-preset-footer [data-cancel]", "cancel"],
  [".image-sharpen-preset-footer [data-apply]", "applyNow"],
  [".psd-long-export-desc", "longHint"],
  [".psd-long-export-note", "longNote"],
  [".psd-long-export-target span", "target"],
  [".psd-long-export-actions .button-secondary", "cancel"],
  [".psd-long-export-actions .button-primary", "longGo"],
];
const advGroups = [
  ["psdVersionMaxCompatibility", "psdEngine", "engine"],
  ["textExportEditable", "textMode", "editableMode"],
  ["textExportRasterize", null, "raster"],
  ["imageExportSmartObject", "imageMode", "smartMode"],
  ["imageExportBitmap", null, "raster"],
  ["packagePsdOnly", "format", null],
  ["hiddenIgnore", "hiddenMode", "exclude"],
  ["hiddenPreserve", null, "hiddenKeep"],
];

function localText(node, key) {
  if (!node || !key || node.childElementCount) return;
  attr(node, "data-pb-copy", key);
  put(node, copy(key));
}
function reflectSkew() {
  for (const input of all("#aiSkewTransformModal input[type=range]")) {
    const fraction = (Number(input.value) - Number(input.min)) / (Number(input.max) - Number(input.min));
    if (Number.isFinite(fraction)) input.style.setProperty("--pb-range", Math.round(100 * fraction) + "%");
  }
}
const tilt = $("aiSkewTransformModal");
if (tilt)
  for (const name of ["click", "input", "change"])
    tilt.addEventListener(name, () => requestAnimationFrame(reflectSkew));
function paintDialog(box) {
  if (!box || !box.isConnected || box.hidden) return;
  for (const node of all("[id]", box)) {
    const key = dialogLabels[node.id];
    if (typeof key === "string") localText(node, key);
  }
  for (const [selector, key] of modalFields) localText(box.querySelector(selector), key);
  for (const close of all(".modal-close", box)) attr(close, "aria-label", copy("close"));
  const applyOrdered = (selector, keys) => all(selector, box).forEach((node, i) => localText(node, keys[i]));
  applyOrdered(".skew-transform-label", ["skewH", "skewV", "skewR"]);
  applyOrdered(".image-sharpen-level-button", ["low", "medium", "high"]);
  applyOrdered(".psd-long-export-metric span", [
    "size",
    "sections",
    "height",
    "maximum",
    "nodes",
    "texts",
    "images",
    "effects",
  ]);
  if (box.querySelector("#psdLongExportTitle")) {
    for (const value of all(".psd-long-export-metric strong", box)) {
      if (!value.dataset.pbValue) value.dataset.pbValue = value.textContent;
      const v = value.dataset.pbValue;
      put(value, localeIndex ? v.replace(/개$/, "").replace(/^약\s*/, "≈ ") : v);
    }
  }
  if (box === tilt) reflectSkew();
  if (box.id === "layerNameReplaceModal") {
    const affix = $("layerNameModeAffixButton").dataset.active === "true";
    localText($("layerNameFindLabel"), affix ? "prefix" : "findName");
    localText($("layerNameReplaceLabel"), affix ? "suffix" : "newName");
  }
  if (box.id === "aiTextHighlightModal") {
    const input = $("aiTextHighlightTextHex");
    // The native controller recognizes an empty value as its default color.
    if (input && input.dataset.defaultValue === "true" && input.value === "기본값") input.value = "";
    if (input) attr(input, "placeholder", copy("default"));
  }
  for (const [i, button] of all(".image-auto-tone-preset-button", box).entries()) {
    const key = ["toneNatural", "toneWhite", "toneBright", "toneContrast", "toneVivid"][i];
    if (!key) continue;
    localText(button, key);
    attr(button, "aria-label", copy(key));
    if (localeIndex !== 0) attr(button, "title", copy(key));
  }
}
function compactVersion() {
  const status = $("pigerVersionStatus");
  if (status && /^up to date(?: on stable)?\.?$/i.test(status.textContent.trim()))
    labelControl(status, "online");
  else if (status) status.removeAttribute("data-pb-label");
}
// Keep the original status nodes and data available to the account/quota handlers.
// Only project short text for recognized messages. Unrecognized server messages
// (e.g. custom quota policies, payment or connection errors) pass through.
function present(node, key, n) {
  if (!node) return;
  if (!key) {
    if (node.dataset.pbCaption) {
      if (node.getAttribute("aria-label") === node.dataset.pbCaption) node.removeAttribute("aria-label");
      node.removeAttribute("data-pb-label");
      node.removeAttribute("data-pb-caption");
    }
    return;
  }
  const label = copy(key, n);
  if (!node.hasAttribute("aria-label") || node.getAttribute("aria-label") === node.dataset.pbCaption) {
    attr(node, "aria-label", label);
  }
  attr(node, "data-pb-caption", label);
  labelControl(node, "", label);
}

const settingNames = {
  pigerWebEmailInput: "email",
  pigerWebPasswordInput: "password",
  pigerWebLoginState: "account",
  pigerWebPlanState: "planTitle",
  pigerWebUsageState: "linkState",
  pigerWebRefreshButton: "manage",
  settingsAiOptionToggle: "aiTools",
  settingsAiApiKeyInput: "providerKey",
  settingsAiGeminiApiKeyInput: "geminiKey",
  settingsAiApplyButton: "api",
  settingsAiOpenAiModelInput: "modelOpenAI",
  settingsAiGeminiModelInput: "modelGemini",
  settingsAiOpenAiImageModelInput: "imgOpenAI",
  settingsAiGeminiImageModelInput: "imgGemini",
  settingsAiModelApplyButton: "models",
};
const settingsActions = {
  pigerWebOpenConnectButton: "logGoogle",
  pigerWebRefreshButton: "refresh",
  pigerWebClearButton: "signOut",
  settingsAiOptionLabel: "enableAi",
  pigerNoticeRefreshButton: "refresh",
  pigerNoticeAdminNewButton: "newNotice",
  pigerNoticeAdminDeleteButton: "deleteNotice",
  pigerNoticeAdminLoadButton: "fetchNotices",
  pigerNoticeAdminSaveButton: "saveNotices",
};
const noticeNames = {
  VersionLatest: "latest",
  VersionMinimum: "minimum",
  VersionChannel: "channel",
  VersionUrl: "community",
  VersionMessage: "versionMessage",
  AdminDate: "published",
  AdminType: "noticeType",
  AdminSeverity: "severity",
  AdminTitle: "noticeName",
  AdminBody: "noticeBody",
  AdminBullets: "bullet",
  AdminVisible: "noticeVisible",
};
function localizeSettings() {
  for (const [id, key] of Object.entries(settingNames)) {
    const row = $(id)?.closest(".setting-row");
    if (row) localText(row.querySelector(".setting-label"), key);
  }
  for (const [id, key] of Object.entries(settingsActions)) localText($(id), key);
  for (const [key, name] of Object.entries(noticeNames)) {
    const label = $("pigerNotice" + key + "Input")?.closest("label");
    if (!label) continue;
    let text = label.querySelector(":scope > span");
    if (!text) {
      const node = Array.from(label.childNodes).find(
        (n) => n.nodeType === Node.TEXT_NODE && n.nodeValue.trim(),
      );
      if (!node) continue;
      text = line(null, "pb-admin-label");
      node.replaceWith(text);
    }
    localText(text, name);
  }
  localText($("pigerLoginFirstModalTitle"), "loginNeed");
  localText($("pigerLoginFirstModalDescription"), "loginHint");
  localText($("pigerLoginFirstModalSignIn"), "login");
  localText(settings.querySelector("#settingsAiAdvancedSettings > summary span:first-child"), "aiAdvanced");
  localText(settings.querySelector("#settingsAiAdvancedSettings > summary .setting-hint"), "aiHints");
  localText(settings.querySelector("#pigerNoticeAdminPanel > summary span:first-child"), "editNotice");
  localText(settings.querySelector("#settingsNoticePanel > .panel-text"), "noticeCopy");
  const email = $("pigerWebEmailInput"),
    pass = $("pigerWebPasswordInput");
  if (email) attr(email, "placeholder", copy("email"));
  if (pass) attr(pass, "placeholder", copy("password"));
  accountLabels();
}
function accountLabels() {
  const raw = (id) => $(id)?.textContent.trim() || "";
  const accountCopy = raw("pigerWebAccountSummary");
  const summary = /^로그인 완료|^Signed in\. Password/i.test(accountCopy)
    ? "memberHint"
    : /^(관리자 계정으로 연결|Connected as an admin)/i.test(accountCopy)
      ? "adminHint"
      : /^(Use email here|이메일은|이메일 로그인은)/i.test(accountCopy)
        ? "guestHint"
        : "";
  present($("pigerWebAccountSummary"), summary);
  const status = raw("pigerWebStatusHint");
  present(
    $("pigerWebStatusHint"),
    /(로 연결됨\. 요금제 확인 끝|connected\. Plan check complete|^관리자로 연결됨|^Connected as admin)/i.test(
      status,
    )
      ? "connected"
      : /^Email sign-in happens in the plugin/.test(status)
        ? "guestHint"
        : "",
  );
  present(
    $("pigerWebQuotaPolicyHint"),
    raw("pigerWebQuotaPolicyHint") ===
      "무료 계정은 계정당 총 5회까지 PSD를 만들 수 있습니다. 유료 월간은 월 단위, 유료 연간은 연 단위로 PSD 파일 개수만큼 차감됩니다."
      ? "quotaNote"
      : "",
  );
  const remaining = raw("pigerWebUsageState");
  const count = remaining.match(/^(?:PSD\s*)?([\d,.]+)(?:\s*PSD\s*left|회 남음)$/i);
  present(
    $("pigerWebUsageState"),
    count
      ? "leftPsd"
      : /^(?:PSD 무제한|Unlimited PSD)$/i.test(remaining)
        ? "unlimitedPsd"
        : /^(Check after sign-in|로그인 후 확인)$/i.test(remaining)
          ? "afterLogin"
          : "",
    count?.[1],
  );
  present(
    $("pigerWebLoginState"),
    /^(연결 대기|Waiting to connect)$/i.test(raw("pigerWebLoginState")) ? "connecting" : "",
  );
  const planName = raw("pigerWebPlanState");
  present(
    $("pigerWebPlanState"),
    /^(미확인|Unchecked)$/i.test(planName) ? "unchecked" : /^(관리자|Admin)$/i.test(planName) ? "admin" : "",
  );
  const pay = raw("pigerWebBillingLink");
  present(
    $("pigerWebBillingLink"),
    /^(결제 관리 열기|Manage billing)/i.test(pay)
      ? "managePay"
      : /^(요금제 보기|View plans)/i.test(pay)
        ? "pricing"
        : /^(결제 페이지 열기|Open billing page|Abrir página de pago)/i.test(pay)
          ? "payment"
          : "",
  );
  present($("pigerWebLoginButton"), $("pigerWebLoginButton")?.disabled ? "" : "login");
  const apply = $("settingsAiApplyButton"),
    models = $("settingsAiModelApplyButton");
  present(apply, apply?.getAttribute("aria-busy") === "true" ? "" : "saveAI");
  present(models, models?.getAttribute("aria-busy") === "true" ? "" : "saveModel");
  const changed =
    /^(변경 사항이 있습니다|You have unsaved|Tienes cambios sin guardar|未保存の変更|有未保存)/.test(
      raw("settingsAiApplyStatus"),
    );
  present($("settingsAiApplyStatus"), changed ? "saveAiHint" : "");
  present(
    $("pigerNoticeAdminStatus"),
    /^Admin only$/i.test(raw("pigerNoticeAdminStatus")) ? "adminOnly" : "",
  );
}
const accountObserver = new MutationObserver(accountLabels);
for (const id of [
  "settingsAiApplyButton",
  "settingsAiModelApplyButton",
  "settingsAiApplyStatus",
  "pigerWebUsageState",
  "pigerWebPlanState",
  "pigerWebLoginState",
  "pigerWebAccountSummary",
  "pigerWebQuotaPolicyHint",
  "pigerWebStatusHint",
  "pigerWebBillingLink",
  "pigerWebLoginButton",
  "pigerNoticeAdminStatus",
]) {
  const node = $(id);
  if (node)
    accountObserver.observe(node, {
      childList: true,
      characterData: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["disabled", "aria-busy"],
    });
}

function localizeDialogs() {
  localizeSettings();
  for (const [id, heading, option] of advGroups) {
    const input = $(id);
    if (!input) continue;
    if (heading) localText(input.closest(".setting-row").querySelector(".setting-label"), heading);
    if (option) localText(input.closest("label").querySelector(".choice-value"), option);
  }
  const fileRow = $("fileNamePatternInput").closest(".setting-row");
  localText(fileRow.querySelector(".setting-label"), "fileRule");
  localText(fileRow.querySelector(".setting-note"), "tokens");
  localText(document.querySelector("#psdUsageBar .psd-usage-title"), "used");
  compactVersion();
  for (const box of all(".modal-backdrop:not([hidden])")) paintDialog(box);
}
// Some dialogs are mounted on demand outside .app. Limit observation to their
// own subtree so the rest of the editor is never scanned on pointer movement.
const watchedDialogs = new WeakSet();
function watchDialog(box) {
  if (watchedDialogs.has(box)) return;
  watchedDialogs.add(box);
  let waiting = false;
  const update = () => {
    if (waiting || box.hidden) return;
    waiting = true;
    requestAnimationFrame(() => {
      waiting = false;
      paintDialog(box);
    });
  };
  new MutationObserver(update).observe(box, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ["hidden", "data-active", "data-default-value"],
  });
  update();
}
for (const box of all(".modal-backdrop")) watchDialog(box);
const dynamicDialogs = new MutationObserver((entries) => {
  for (const entry of entries)
    for (const node of entry.addedNodes) {
      if (node.nodeType !== 1) continue;
      if (node.classList.contains("modal-backdrop")) watchDialog(node);
      else for (const box of all(".modal-backdrop", node)) watchDialog(box);
    }
});
dynamicDialogs.observe(document.body, { childList: true });
dynamicDialogs.observe(app, { childList: true });
if ($("pigerVersionStatus"))
  new MutationObserver(compactVersion).observe($("pigerVersionStatus"), {
    childList: true,
    characterData: true,
    subtree: true,
  });
mountPanel();
