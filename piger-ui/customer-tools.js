// Keys are the same stable identifiers used by editNames and the native
// command buttons. Customer tools are explicitly scoped to the five groups.
const miniAliases = {
  unlock: "unlock lock locks locked unlock layers layer unl unlo 잠금 잠긴 해제 desbloquear bloqueo rokku kaijo jiesuo shuo",
  detach: "detach instance instances component components detach instances det comp detach component 분리 컴포넌트 desvincular instancias insutansu fenli shili",
  autolayout: "auto layout autolayout auto layout remove auto layout auto lay auto l 오토 레이아웃 오토레이아웃 quitar automatico reiauto buju",
  deleteHidden: "hidden hide delete remove delete hidden layers hid del 숨김 삭제 숨겨진 borrar ocultas hihyouji sakujo yincang shanchu",
  guide: "guide guides clear clear frame guides gui 가이드 지우기 borrar guias gaido cankaoxian",
  rename: "rename name find replace rename layers ren nam 이름 바꾸기 찾기 renombrar reemplazar chikan namae mingcheng tihuan",
  comment: "comment comments copy paste copy paste copy comments com comm pas 복사 붙여넣기 댓글 copiar pegar comentario kopi komento fuzhi zhantie",
  split: "split divide long split long frames spl 나누기 분할 dividir largos bunkatsu chaifen",
  pixel: "pixel pixels align to pixels align pixels pix 픽셀 정수 pixeles pikuseru xiangsu",
  buttonSize: "button fit size resize fit button to text but btn 버튼 맞춤 boton tamano botan saizu anniu",
  skew: "skew tilt rotate angle adjust skew ske 기울기 각도 inclinacion katamuki qingxie",
  radius: "radius round corner corners corner radius cor rad 모서리 둥글기 esquinas redondear marumi kado yuanjiao",
  borders: "multi stroke strokes multiple outlines border borders ring inner outer 다중테두리 외곽선 윤곽선 획 스트로크 trazos bordes contornos 線 縁取り 描边 边框 bordas traços",
  responsiveTable: "responsive table grid mobile card cards paste csv tsv spreadsheet excel 표 반응형 텍스트 엑셀 카드 모바일 시트 tabla adaptable tarjetas 表 テーブル カード 表格 卡片 tabela responsiva cartões",
  colors: "colors group similar group similar colors col pal 비슷한 묶기 agrupar colores iro yanse hebing",
  textStyle: "style styles font typography clean up text styles sty 스타일 estilos sutairu yangshi",
  selectText: "select all text select all text sel all texts 선택 전체 seleccionar sentaku xuanze",
  typo: "spell spelling check spell check check spelling spe spelling check 검수 맞춤법 ortografia revisar goji kensa jiancha",
  fix: "fix fix typos correct autocorrect auto fix typo fix 수정 자동수정 corregir shuusei syuusei xiuzheng",
  translate: "translate translation language translate text tra trans 번역 traducir honyaku fanyi",
  ocr: "ocr extract scan read extract image text image text txt 추출 문자 extraer moji chuushutsu tiqu wenzi",
  highlight: "highlight marker highlight text high 하이라이트 강조 resaltar kyouchou gaoliang",
  lineHeight: "line height spacing line height adjust line height hei lh 행간 interlineado gyoukan hanggao",
  clearTypo: "clear note notes clear typo notes annotation typo note 주석 삭제 notas borrar chuushaku sakujo biaozhu shanchu",
  crop: "crop fit visible fit visible image cro picture 보이는 영역 hyouji quyu",
  originalSize: "size original restore restore image size res original size 크기 원본 restaurar tamano saizu daxiao",
  original: "save export download original originals save originals sav save original 저장 원본 guardar originales hozon baocun yuantu",
  webp: "webp web export save compress compression optimize download image zip kb 웹피 웹용 웹 이미지 저장 내보내기 압축 용량 투명 guardar exportar comprimir 書き出し 圧縮 导出 压缩 salvar exportar compactar",
  sharpen: "sharp sharpen clarity sha shar 선명도 선명 enfocar shaapu ruihua",
  tone: "tone auto auto color balance auto tone 색감 자동보정 automatico jidou tiaose",
  palette: "colors picker palette pick extract extract colors col pal 추출 팔레트 extraer colores iro tiqu",
  reference: "ref find search reference references find references image search 참고 검색 referencias buscar sankou kensaku cankao cha zhao",
  merge: "merge combine merge images mer 합치기 병합 combinar tougou hebing",
  gif: "gif video to gif mp4 convert movie 변환 움짤 convertir henkan zhuan",
  apng: "apng png video to apng mp4 convert movie 변환 convertir henkan zhuan",
};
const miniTerms = [
  ["unlock", "detach", "autolayout", "deleteHidden", "guide", "rename", "comment", "split", "selectText"],
  ["buttonSize", "textStyle", "selectText", "typo", "fix", "translate", "ocr", "highlight", "lineHeight", "clearTypo"],
  ["ocr", "crop", "originalSize", "original", "webp", "sharpen", "tone", "palette", "reference", "merge"],
  ["gif", "apng"],
  ["pixel", "buttonSize", "skew", "radius", "borders", "responsiveTable", "colors", "textStyle"],
  ["comment"],
  ["typo", "fix", "clearTypo"],
  ["colors", "highlight", "tone", "palette", "borders"],
];
const miniPro = new Set(["typo", "fix", "translate", "ocr", "reference"]);

function createCustomerTools(ui) {
  const { button, label, row, section, header, wrap } = ui;
  const normalize = (v) => String(v || "")
    .normalize("NFKC").toLowerCase().normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "").normalize("NFC")
    .replace(/[\s.,_＋+·/\\:()&'’!?–—‐-]+/g, "");
  const catalog = toolEntries.filter(t => Object.hasOwn(miniAliases, t.key) && editNames[t.id][2] < 5)
    .map(t => {
      const localGroup = editNames[t.id][2];
      const words = [...t.words, t.key, ...miniAliases[t.key].split(" "),
        ...["tile_", "row_", "find_"].flatMap(prefix => pbCopy.get(prefix + t.key))];
      const terms = miniTerms.flatMap((keys, i) => keys.includes(t.key) ? pbCopy.get("miniTerm" + i) : []);
      return { ...t, localGroup, words: [...words, ...terms].map(normalize).filter(Boolean) };
    });
  const byKey = new Map(catalog.map(t => [t.key, t]));
  // The shortcut controller can wrap (or replace) the pin after DOMContentLoaded.
  const pin = t => t.btn.closest(".ai-correction-action-shell")?.querySelector(".ai-correction-action-pin");
  function pinned(t) {
    const control = pin(t);
    return control?.dataset.pinActionId === t.id && control.getAttribute("aria-pressed") === "true";
  }
  const locked = (t) => t.btn.dataset.planLocked === "true";
  const tier = (t) => t.btn.dataset.planRequiredTier === "1" ? "Basic" : "Pro";
  const disabled = (t) => t.btn.disabled || t.btn.getAttribute("aria-busy") === "true";
  function visible() {
    return catalog.filter(t => available(t, true));
  }
  function stateKey() {
    const order = shortcuts ? all("button[data-shortcut-for]", shortcuts).map(b => b.dataset.shortcutFor) : [];
    return order.join("|") + ";" + visible().map(t =>
      [t.id, +pinned(t), +locked(t), tier(t), +disabled(t), +!!pin(t)].join(":")).join(",");
  }
  function entry(key) {
    const tool = byKey.get(key);
    return available(tool, true) ? tool : null;
  }
  function toggle(key) {
    const t = entry(key);
    if (t && pin(t)) pin(t).click();
  }

  let query = "";
  let keyword = -1;
  let input, results, counter;
  function clear() {
    query = "";
    keyword = -1;
  }
  function filter(tools) {
    if (keyword >= 0) return tools.filter(t => miniTerms[keyword].includes(t.key));
    const q = normalize(query);
    if (!q) return tools;
    const words = query.split(/\s+/).map(normalize).filter(Boolean);
    const matches = tools.filter(t => t.words.some(w => w.includes(q)) ||
      (words.length > 1 && words.every(part => t.words.some(w => w.includes(part)))));
    const score = t => [t.key, "tile_" + t.key, "row_" + t.key].some(k => normalize(copy(k)) === q) ? 0 :
      [copy("find_" + t.key), t.key, pbCopy.get(t.key)[1]].some(k => normalize(k) === q) ? 1 :
        t.words.includes(q) ? 2 : t.words.some(w => w.startsWith(q)) ? 3 : 4;
    return matches.sort((a, b) => score(a) - score(b));
  }
  function toolRow(parent, t) {
    const item = el("div", "pg-tool-line", parent);
    const savedList = parent.classList.contains("pg-saved");
    const run = button(item, "pg-tool-run", "tool:" + t.key, copy((savedList ? "row_" : "") + t.key), picture(t));
    describe(run, t);
    if (miniPro.has(t.key) || locked(t)) {
      if (parent === results || savedList) el("span", "pg-paid-dot", run);
      else label(run, "pg-pro", tier(t));
    }
    const saved = pinned(t);
    const action = copy(saved ? "miniUnpin" : "miniPin") + " · " + copy(t.key);
    const add = button(item, "pg-pin", "pin:" + t.key, "", saved ? "MiniPinFilled" : "Pin", action);
    add.disabled = !pin(t);
    attr(add, "aria-pressed", saved);
    return run;
  }
  // Match the prototype's fixed spatial order independently of search rank and pin order.
  const lead = ["unlock", "split", "rename"];
  const motion = createToolMotion(wrap);
  const ordering = createPinOrdering(wrap, motion);
  let favoritesOpen = true;
  let editingPins = false, highlighted = -1, composing = false;
  const picture = t => t.key === "tone" ? "Sun" : t.pic;
  function describe(b, t, saving = false) {
    const level = tier(t) === "Basic" ? "miniBasic" : "miniLocked";
    const text = saving ? copy(pinned(t) ? "miniUnpin" : "miniPin") + " · " + copy(t.key) :
      copy(t.key) + (locked(t) ? " · " + copy(level) : "");
    attr(b, "aria-label", text);
    attr(b, "aria-description", copy("hint_" + t.key));
    b.disabled = saving ? !pin(t) : disabled(t) && !locked(t);
    if (locked(t)) b.dataset.locked = "true";
    if (saving) attr(b, "aria-pressed", pinned(t));
    motion.attach(b, t);
  }
  function launchOrder(list) {
    const keys = new Map(list.map(t => [t.id, t]));
    // New pins start at the front. User reordering preserves that display order.
    if (!shortcuts) return [];
    const recent = all("button[data-shortcut-for]", shortcuts)
      .map(b => keys.get(b.dataset.shortcutFor)).filter(t => t && pinned(t)).reverse();
    return Array.from(new Set(recent));
  }
  function finder(body, view) {
    ui.workspace(true);
    const bar = el("div", "pg-edit-actions", body);
    if (view !== "search") {
      const find = button(bar, "pg-search-button", "search", copy("pgToolSearch"), "Search");
      attr(find, "aria-keyshortcuts", "/ Control+f Meta+f");
      label(find, "pg-key", "/");
    }
    if (view === "groups") return bar;
    const saved = button(bar, "pg-edit-favorites", view === "favorites" ? "back" : "favorites",
      copy("miniFavorite"), "MiniPinFilled");
    attr(saved, "aria-pressed", view === "favorites");
    return bar;
  }

  function shortcutsRow(body, list) {
    const row = el("div", "pg-shortcuts", body);
    attr(row, "aria-label", copy("quick"));
    const entries = launchOrder(list).slice(0, 3);
    if (editingPins || !entries.length) {
      const help = label(row, "pg-pin-help", copy(editingPins ? "pgPinHelp" : "pgChoosePinsHint"));
      attr(help, "role", "status");
      return;
    }
    entries.forEach((t, index) => {
      const launch = button(row, "pg-run", "quick:" + t.key, copy("tile_" + t.key));
      describe(launch, t);
      ordering.attach(launch, t, index, entries.length);
    });
  }
  function viewStrip(body, grouped) {
    const strip = el("div", "pg-strip", body);
    if (editingPins) label(strip, "pg-heading", copy("pgChoosePins"));
    else {
      const here = copy(grouped ? "pgGroups" : "pgSeeAll");
      const there = copy(grouped ? "pgSeeAll" : "pgGroups");
      const change = button(strip, "pg-heading", grouped ? "all" : "groups", here);
      icon("MiniChevronRight", change);
      label(change, "pg-next-view", there);
      attr(change, "aria-label", here + " → " + there);
    }
    const edit = button(strip, "pg-edit-pins", "pickPins", copy(editingPins ? "pgFinish" : "pgPick"),
      editingPins ? "MiniCheck" : "MiniPinFilled");
    attr(edit, "aria-label", copy(editingPins ? "pgFinish" : "pgSelectTools"));
    attr(edit, "aria-pressed", editingPins);
    const plan = label(strip, "pg-plan-mark", copy("pgPaid"));
    plan.setAttribute("aria-label", copy("pgPaid"));
    attr(wrap, "aria-label", "PIGER · " + copy(grouped ? "pgGroups" : "pgAllHeading"));
    attr(wrap, "data-pin-mode", editingPins);
  }
  function tile(grid, t, favorite = false) {
    const action = editingPins ? "pin:" : favorite ? "quick:" : "tool:";
    const b = button(grid, "pg-tile", action + t.key, copy("tile_" + t.key), picture(t));
    describe(b, t, editingPins);
    if (!favorite && (editingPins || pinned(t))) {
      const flag = icon(pinned(t) ? "MiniPinFilled" : "Pin", b);
      flag.classList.add("pg-flag");
    }
    if (miniPro.has(t.key) || locked(t)) el("span", "pg-paid-dot", b);
    return b;
  }
  function directory(body) {
    const list = visible();
    const first = list.filter(t => lead.includes(t.key)).sort((a,b) => lead.indexOf(a.key) - lead.indexOf(b.key));
    const sorted = [...first, ...list.filter(t => !lead.includes(t.key))];
    body.classList.add("pg-toolboard");
    finder(body, "all");
    shortcutsRow(body, sorted);
    viewStrip(body, false);
    const grid = el("div", "pg-tiles", body);
    for (const t of sorted) tile(grid, t);
  }
  function home(body) {
    const tools = visible();
    const pins = tools.filter(pinned);
    const recent = launchOrder(pins);
    body.classList.add("pg-toolboard", "pg-directory");
    finder(body, "groups");
    viewStrip(body, true);
    const bar = el("div", "pg-fav-bar", body);
    const fold = button(bar, "pg-fold-pins", "foldPins", copy("miniFavorite"), "MiniPinFilled");
    attr(fold, "aria-expanded", favoritesOpen);
    attr(fold, "aria-controls", "pg-favorite-tools");
    label(fold, "pg-fav-count", pins.length);
    icon("MiniChevronDown", fold);
    button(bar, "pg-manage-pins", "favorites", copy("pgManagePins"));
    const shelf = el("div", "pg-pin-shelf", body);
    shelf.id = "pg-favorite-tools";
    shelf.hidden = !favoritesOpen;
    if (favoritesOpen && pins.length) {
      const grid = el("div", "pg-tiles", shelf);
      const ordered = Array.from(new Set([...recent, ...pins]));
      ordered.forEach((t, i) => ordering.attach(tile(grid, t, true), t, i, ordered.length));
    } else if (favoritesOpen) {
      button(shelf, "pg-add-favorite", "addPins", copy("pgAddFavorite"), "Pin");
    }
    const list = section(body);
    editGroups.slice(0, 5).forEach(([name, picture], i) => {
      const count = tools.filter(t => t.localGroup === i).length;
      if (count) row(list, "category-" + i, copy(name), count, picture);
    });
  }
  function category(body, n) {
    header(editGroups[n][0], ["search", "favorites"]);
    body.classList.add("pg-category");
    for (const tool of visible()) if (tool.localGroup === n) toolRow(body, tool);
    label(body, "pg-tip", copy("miniPinTip"));
  }
  function empty(parent, title, help, pic) {
    const blank = el("div", "pg-blank", parent);
    icon(pic, blank);
    label(blank, "pg-blank-title", title);
    label(blank, "pg-small", help);
    return blank;
  }
  function favorites(body) {
    body.classList.add("pg-library", "pg-favorite-page");
    finder(body, "favorites");
    const tools = visible().filter(pinned);
    if (tools.length) {
      const intro = el("div", "pg-intro", body);
      label(intro, "pg-small", copy(tools.length > 1 ? "pgReorder" : "miniPinTip"));
      label(intro, "pg-number", tools.length);
    }
    const list = el("div", "pg-found pg-saved", body);
    if (tools.length) {
      const ordered = Array.from(new Set([...launchOrder(tools), ...tools]));
      ordered.forEach((t, i) => ordering.attach(toolRow(list, t).parentElement, t, i, ordered.length));
    } else {
      const blank = empty(list, copy("miniEmpty"), copy("miniPinTip"), "Pin");
      button(blank, "pg-find-more", "all", copy("pgSeeAll"));
    }
  }
  function focusHit(index, scroll = true) {
    const rows = all(".pg-tool-run", results);
    if (!rows.length) return;
    highlighted = (index + rows.length) % rows.length;
    rows.forEach((b, i) => {
      b.parentElement.classList.toggle("is-current", i === highlighted);
      attr(b, "aria-selected", i === highlighted);
    });
    const b = rows[highlighted];
    attr(input, "aria-activedescendant", b.id);
    if (scroll) b.parentElement.scrollIntoView({ block: "nearest" });
  }
  function updateResults() {
    motion.reset();
    const matches = filter(visible());
    const hasQuery = !!normalize(query);
    results.replaceChildren();
    input.removeAttribute("aria-activedescendant");
    const host = results.parentElement;
    host.classList.toggle("has-query", hasQuery);
    host.classList.toggle("one-hit", hasQuery && matches.length === 1);
    for (const t of matches) {
      const item = toolRow(results, t);
      item.id = "pg-hit-" + t.key;
      attr(item, "role", "option");
      item.parentElement.addEventListener("pointerenter", event => {
        if (event.pointerType !== "touch" && !composing) focusHit(matches.indexOf(t), false);
      });
      // Keep enough room for longer full titles. A return glyph replaces the keycap.
      if (hasQuery) {
        const badge = label(item, "pg-enter", localeIndex === 2 ? "Intro" : "Enter");
        badge.setAttribute("aria-hidden", "true");
      }
    }
    if (!matches.length) empty(results, copy("pgTry"), copy("miniTryAgain"), "Search");
    put(counter, copy("pgResults") + "  " + matches.length);
    for (const b of all(".pg-term", wrap)) attr(b, "aria-pressed", +b.dataset.term === keyword);
    results.scrollTop = 0;
    highlighted = -1;
    if (hasQuery) focusHit(0, false);
    for (const hint of all(".pg-enter", results)) {
      const name = hint.parentElement.querySelector(".pg-label");
      if (name.scrollWidth > name.clientWidth) put(hint, "↵");
      if (name.scrollWidth > name.clientWidth) hint.hidden = true;
    }
  }
  function setTerm(i) {
    clear();
    if (i >= 0) {
      keyword = i;
      query = copy("miniTerm" + i);
    }
    input.value = query;
    updateResults();
    input.focus();
    if (i >= 0) input.select();
  }
  function searchView(body) {
    const bar = finder(body, "search");
    bar.classList.add("pg-tool-bar-search");
    attr(wrap, "aria-label", "PIGER · " + copy("pgToolSearch"));
    const field = el("div", "pg-field", bar);
    bar.prepend(field);
    icon("Search", field);
    input = el("input", "pg-query", field);
    input.type = "search";
    input.placeholder = copy("pgToolSearch");
    input.spellcheck = false;
    input.autocomplete = "off";
    attr(input, "aria-label", copy("pgToolSearch"));
    attr(input, "role", "combobox");
    attr(input, "aria-expanded", true);
    attr(input, "aria-controls", "pg-search-hits");
    if (keyword >= 0) query = copy("miniTerm" + keyword);
    input.value = query;
    function applyQuery() {
      query = input.value;
      keyword = -1;
      updateResults();
    }
    input.addEventListener("compositionstart", () => { composing = true; });
    input.addEventListener("compositionend", () => { composing = false; applyQuery(); schedule(); });
    input.addEventListener("input", e => {
      if (!composing && !e.isComposing && input.value !== query) applyQuery();
    });
    input.addEventListener("keydown", event => {
      if (composing || event.isComposing || event.keyCode === 229) return;
      const rows = all(".pg-tool-run", results);
      if (event.key === "Enter") {
        event.preventDefault();
        const hit = rows[highlighted];
        if (event.repeat) return;
        if (!hit) { if (rows.length) focusHit(0); return; }
        // Focus the actual button so a user can resume after a dialog closes.
        hit.focus({ preventScroll: true });
        hit.click();
      } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        const next = highlighted < 0 ? (event.key === "ArrowDown" ? 0 : rows.length - 1) :
          highlighted + (event.key === "ArrowDown" ? 1 : -1);
        focusHit(next);
      } else if (event.key === "Escape" && query) {
        event.preventDefault();
        event.stopPropagation();
        setTerm(-1);
      }
    });
    button(field, "pg-clear", "clear", "", "MiniX", copy("miniClear"));
    body.classList.add("pg-library", "pg-search-page");
    const terms = el("div", "pg-terms", body);
    miniTerms.forEach((keys, i) => {
      button(terms, "pg-term", "term:" + i, copy("miniTerm" + i)).dataset.term = i;
    });
    counter = el("div", "pg-tally", body);
    attr(counter, "role", "status");
    results = el("div", "pg-found", body);
    results.id = "pg-search-hits";
    attr(results, "role", "listbox");
    attr(results, "aria-label", copy("pgResults"));
    const foot = el("div", "pg-search-footer", body);
    button(foot, "pg-search-back", "back", "", "MiniArrowLeft", copy("back"));
    button(foot, "pg-view-grid", "all", copy("pgSeeAll"));
    label(foot, "pg-enter-note", copy("pgEnter"));
    updateResults();
  }
  function toggleEdit() {
    editingPins = !editingPins;
    motion.reset();
  }
  function leave(page) {
    ordering.cancel();
    editingPins = false;
    if (page === "home" || page === "all" || page === "edit") favoritesOpen = true;
    if (page !== "search") composing = false;
    motion.reset();
  }
  function keyboard(event, page) {
    if (composing) return false;
    const { key, target } = event;
    if (key === "Escape") {
      if (ordering.cancel()) return true;
      if (editingPins) {
        ui.togglePins();
        return true;
      }
      if (motion.dismiss()) return true;
    }
    if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey ||
        target.closest?.("input,textarea,select,[contenteditable]")) return false;
    if (page !== "edit" && page !== "all") return false;
    const buttons = all(".pg-tile", wrap);
    if (!buttons.length) return false;
    const index = buttons.indexOf(target);
    const jump = { ArrowUp: -4, ArrowDown: 4, ArrowLeft: -1, ArrowRight: 1 }[key];
    if (jump) {
      let j = index < 0 ? (jump > 0 ? 0 : buttons.length - 1) : (index + jump + buttons.length) % buttons.length;
      for (let n = 0; n < buttons.length && buttons[j].disabled; n++)
        j = (j + Math.sign(jump) + buttons.length) % buttons.length;
      buttons[j].focus({ preventScroll: true });
      buttons[j].scrollIntoView({ block: "nearest" });
      return true;
    }
    return false;
  }
  function show(page, body) {
    if (page === "edit" && !editingPins) home(body);
    else if (page === "all" || page === "edit") directory(body);
    else if (page === "favorites") favorites(body);
    else if (page === "search") searchView(body);
    else if (/^category-[0-4]$/.test(page)) category(body, Number(page.slice(-1)));
  }
  return {
    show, toggle, stateKey, entry, setTerm, clear, locked, tier, disabled, keyboard, leave,
    foldPins() { favoritesOpen = !favoritesOpen; },
    toggleEdit, reset() { ordering.cancel(); motion.reset(); }, inComposition: () => composing,
    resetAccount() { clear(); leave("home"); },
  };
}
