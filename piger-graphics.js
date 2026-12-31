// Local Edit tools. Only generated copies are changed. Read the resulting
// Figma nodes back before selecting them, including the actual stroke weights.
function makePigerGraphics(api) {
  const TAG = "pigerGraphics";
  const allowed = ["TEXT", "RECTANGLE", "ELLIPSE", "POLYGON", "STAR", "VECTOR", "FRAME"];
  const validColor = value => typeof value === "string" && /^#[\da-f]{6}$/i.test(value);
  const near = (a, b) => Math.abs(a - b) < 0.02;
  function check(value, reason) {
    if (!value) throw new Error(reason || "graphicVerify");
  }
  function paint(hex) {
    const c = part => parseInt(hex.slice(part, part + 2), 16) / 255;
    return [{ type: "SOLID", color: { r: c(1), g: c(3), b: c(5) } }];
  }
  function color(paints) {
    if (!Array.isArray(paints) || paints.length !== 1 || paints[0].type !== "SOLID" ||
        paints[0].visible === false || (paints[0].opacity != null && paints[0].opacity !== 1)) return "";
    return "#" + ["r", "g", "b"].map(k => ("0" + Math.round(paints[0].color[k] * 255).toString(16)).slice(-2)).join("");
  }
  function mark(node, name, role) {
    node.name = name;
    node.setPluginData(TAG, role);
    return node;
  }
  function role(node) {
    return node && node.getPluginData(TAG);
  }
  function sourceOf(item) {
    const card = role(item) === "borders" ? item : null;
    return card ? card.children.find(n => role(n) === "face") : item;
  }
  function compatible(node) {
    if (!node || node.removed || !allowed.includes(node.type) || node.isMask ||
        node.width < 0.01 || node.height < 0.01 || !node.absoluteBoundingBox) return false;
    for (let p = node; p && p.type !== "PAGE"; p = p.parent)
      if (p.type === "INSTANCE" || p.locked || p.visible === false) return false;
    return true;
  }
  function readBands(root) {
    const total = { in: 0, out: 0 };
    const bands = [];
    for (const layer of root.children) {
      const match = /^edge-([0-4])$/.exec(role(layer));
      if (!match) continue;
      const side = layer.strokeAlign === "OUTSIDE" ? "out" : layer.strokeAlign === "INSIDE" ? "in" : "";
      const index = Number(match[1]);
      check(side && !bands[index] && typeof layer.strokeWeight === "number");
      bands[index] = { side, hex: color(layer.strokes), width: layer.strokeWeight };
    }
    for (const band of bands) {
      check(band && band.hex && band.width > total[band.side]);
      const weight = band.width;
      band.width = Math.round((weight - total[band.side]) * 100) / 100;
      total[band.side] = weight;
    }
    return bands;
  }
  function readTable(root) {
    const rows = root.children;
    if (role(root) === "desktop") {
      return rows.map(row => row.children.map(cell => cell.characters));
    }
    check(role(root) === "mobile" && rows.length);
    const head = [root.getPluginData("pigerFirstColumn")];
    const values = [head];
    for (const card of rows) {
      const cells = card.children;
      check(cells.length > 1 && cells[0].children && cells[0].children.length === 1 &&
        cells[0].children[0].type === "TEXT");
      const row = [cells[0].children[0].characters];
      for (let i = 1; i < cells.length; ++i) {
        const pair = cells[i].children;
        check(pair && pair.length === 2);
        if (values.length === 1) head.push(pair[0].characters);
        check(head[i] === pair[0].characters);
        row.push(pair[1].characters);
      }
      values.push(row);
    }
    return values;
  }
  function inspect(kind, selection) {
    if (kind === "borders") {
      const item = selection.length === 1 && selection[0];
      const face = sourceOf(item);
      if (!compatible(face)) return { error: "borderPick" };
      const result = {
        name: item.name, sourceId: face.id, shape: face.type, w: face.width, h: face.height,
        fill: color(face.fills), fontSize: face.type === "TEXT" && typeof face.fontSize === "number" ? face.fontSize : 0
      };
      if (role(item) === "borders") {
        try { result.bands = readBands(item); } catch (_) { /* Manually changed stack. Keep the editable face. */ }
      }
      return result;
    }
    const tables = selection.filter(n => role(n) === "desktop" || role(n) === "mobile");
    if (!tables.length || tables.length !== selection.length || tables.length > 2) return {};
    const result = {};
    try {
      for (const table of tables) {
        const rows = readTable(table);
        validateRows(rows);
        if (result.rows && JSON.stringify(rows) !== JSON.stringify(result.rows)) return { conflict: true };
        result.rows = rows;
        result[role(table)] = Math.round(table.width);
        const row = table.children[0];
        const heading = role(table) === "mobile" ? row.children[0] : row;
        result.dark = color(heading.fills) === "#baf6db";
      }
      return result;
    } catch (_) { return { conflict: true }; }
  }

  function place(roots, anchor) {
    // Page-level results must not change a source auto-layout or replace a
    // user's earlier work. Skip over occupied columns on the current page.
    const gap = 48;
    const width = roots.reduce((sum, n) => sum + n.width, 0) + gap * (roots.length - 1);
    const height = Math.max.apply(null, roots.map(n => n.height));
    let x = Math.round(anchor ? anchor.x + anchor.width + gap : api.viewport.center.x - width / 2);
    const y = Math.round(anchor ? anchor.y : api.viewport.center.y - Math.min(height, 600) / 2);
    const boxes = [];
    for (const n of api.currentPage.children) {
      if (roots.includes(n) || n.visible === false) continue;
      const b = n.absoluteBoundingBox;
      if (b && b.y < y + height + gap && b.y + b.height > y - gap) boxes.push(b);
    }
    boxes.sort((a, b) => a.x - b.x);
    for (const b of boxes) {
      if (x + width + gap > b.x && x < b.x + b.width + gap) x = Math.ceil(b.x + b.width + gap);
    }
    for (const n of roots) {
      n.x = x;
      n.y = y;
      x += n.width + gap;
    }
  }
  // Clone the editable source once. A frame's contour uses only its corners,
  // so it never duplicates the subtree into each individual stroke.
  function createBorders(source, spec, make) {
    const bands = spec.bands;
    check(compatible(source) && source.id === spec.sourceId, "pgChanged");
    check(Array.isArray(bands) && bands.length >= 1 && bands.length <= 5, "borderValue");
    const totals = { out: 0, in: 0 };
    const edges = bands.map((b, index) => {
      check(b && validColor(b.hex) && (b.side === "in" || b.side === "out") &&
        Number.isFinite(b.width) && b.width >= 0.1 && b.width <= 100 &&
        near(b.width, Math.round(b.width * 10) / 10), "borderValue");
      totals[b.side] += b.width;
      return { index, side: b.side, hex: b.hex.toLowerCase(), weight: totals[b.side] };
    });
    check(!spec.fill || (validColor(spec.fill) && color(source.fills)), "borderValue");
    const root = mark(make(api.createFrame()), "PIGER-Multi-Border", "borders");
    root.clipsContent = false;
    root.fills = [];
    const face = make(source.clone());
    root.appendChild(face);
    mark(face, "01-Original", "face");
    face.locked = false;
    face.strokes = [];
    if (spec.fill) face.fills = paint(spec.fill);
    const margin = totals.out;
    const t = source.absoluteTransform;
    const xx = t[0][0] * source.width, xy = t[0][1] * source.height;
    const yx = t[1][0] * source.width, yy = t[1][1] * source.height;
    const transform = [
      [t[0][0], t[0][1], margin - Math.min(0, xx) - Math.min(0, xy)],
      [t[1][0], t[1][1], margin - Math.min(0, yx) - Math.min(0, yy)]
    ];
    root.resizeWithoutConstraints(Math.abs(xx) + Math.abs(xy) + margin * 2,
      Math.abs(yx) + Math.abs(yy) + margin * 2);
    face.relativeTransform = transform;
    function add(edge) {
      const frame = face.type === "FRAME";
      const layer = make(frame ? api.createRectangle() : face.clone());
      root.appendChild(layer);
      if (frame) {
        layer.resize(face.width, face.height);
        if (typeof face.cornerRadius === "number") layer.cornerRadius = face.cornerRadius;
        else for (const key of ["topLeftRadius", "topRightRadius", "bottomLeftRadius", "bottomRightRadius"])
          layer[key] = face[key];
        layer.cornerSmoothing = face.cornerSmoothing;
      }
      mark(layer, "Stroke-" + (edge.index + 1) + "-" + edge.side + "-" + bands[edge.index].width + "px", "edge-" + edge.index);
      layer.fills = [];
      layer.effects = [];
      layer.opacity = 1;
      layer.blendMode = "NORMAL";
      layer.strokes = paint(edge.hex);
      layer.dashPattern = [];
      layer.strokeWeight = edge.weight;
      layer.strokeAlign = edge.side === "out" ? "OUTSIDE" : "INSIDE";
      layer.strokeJoin = "ROUND";
      layer.relativeTransform = transform;
      layer.exportSettings = [];
      return layer;
    }
    // A thinner band covers only the near part of the preceding wider band.
    const outside = edges.filter(e => e.side === "out").reverse();
    for (const edge of outside) add(edge);
    root.appendChild(face);
    for (const edge of edges.filter(e => e.side === "in").reverse()) add(edge);
    const actual = readBands(root);
    check(actual.length === bands.length && actual.every((b, i) => b.side === bands[i].side &&
      b.hex === edges[i].hex && near(b.width, bands[i].width)));
    check(face.type === source.type && (source.type !== "TEXT" || face.characters === source.characters));
    for (const n of root.children) {
      check(near(n.width, face.width) && near(n.height, face.height));
      check(n.relativeTransform.every((v, i) => v.every((x, j) => near(x, transform[i][j]))));
    }
    return root;
  }

  function validateRows(rows) {
    check(Array.isArray(rows) && rows.length >= 2 && rows.length <= 51 &&
      Array.isArray(rows[0]) && rows[0].length >= 2 && rows[0].length <= 8, "tableInvalid");
    let chars = 0;
    for (const row of rows) {
      check(Array.isArray(row) && row.length === rows[0].length &&
        row.every(value => typeof value === "string" && value.length <= 2000) &&
        row.some(value => value.trim()), "tableInvalid");
      for (const value of row) chars += value.length;
    }
    check(rows[0].every(v => v.trim()) && chars <= 50000, "tableInvalid");
  }
  async function tableFonts() {
    const normal = { family: "Inter", style: "Regular" };
    const strong = { family: "Inter", style: "Semi Bold" };
    try { await api.loadFontAsync(normal); } catch (_) { throw new Error("graphicFont"); }
    try { await api.loadFontAsync(strong); } catch (_) { return [normal, normal]; }
    return [normal, strong];
  }
  function validateTable(spec) {
    validateRows(spec.rows);
    check(["desktop", "mobile", "both"].includes(spec.mode) && typeof spec.dark === "boolean", "tableInvalid");
    check(spec.mode === "mobile" || (Number.isInteger(spec.desktop) &&
      spec.desktop >= Math.max(320, spec.rows[0].length * 80) && spec.desktop <= 4096), "tableSize");
    check(spec.mode === "desktop" || (Number.isInteger(spec.mobile) &&
      spec.mobile >= 240 && spec.mobile <= 1200), "tableSize");
  }
  function createTable(spec, mode, fonts, make) {
    const mobile = mode === "mobile";
    const width = spec[mode], values = spec.rows;
    const ink = spec.dark ? "#f3f5fa" : "#1b2431", muted = spec.dark ? "#b7c2d3" : "#536277";
    const paper = spec.dark ? "#1b2331" : "#ffffff", line = spec.dark ? "#384355" : "#dce2eb";
    const bar = spec.dark ? "#baf6db" : "#172c3a", title = spec.dark ? "#102c28" : "#ffffff";
    const tint = spec.dark ? "#212b3a" : "#f4f7fa";
    function frame(parent, name, direction, padX, padY, gap, bg) {
      const f = make(api.createFrame());
      f.name = name;
      f.fills = bg ? paint(bg) : [];
      f.clipsContent = false;
      f.resize(width, 40);
      f.layoutMode = direction;
      f.paddingLeft = f.paddingRight = padX;
      f.paddingTop = f.paddingBottom = padY;
      f.itemSpacing = gap;
      if (parent) parent.appendChild(f);
      f.layoutSizingHorizontal = parent ? "FILL" : "FIXED";
      f.layoutSizingVertical = "HUG";
      return f;
    }
    function label(parent, name, value, size, fg, bold, fixed) {
      const n = make(api.createText());
      n.fontName = fonts[bold ? 1 : 0];
      n.fontSize = size;
      n.lineHeight = { unit: "PIXELS", value: Math.ceil(size * 1.5) };
      n.fills = paint(fg);
      n.characters = value;
      n.name = name;
      parent.appendChild(n);
      n.textAutoResize = "HEIGHT";
      if (fixed) n.resize(fixed, n.height || 1);
      n.layoutSizingHorizontal = fixed ? "FIXED" : "FILL";
      return n;
    }
    function outline(node) {
      node.strokes = paint(line);
      node.strokeWeight = 1;
      node.strokeAlign = "INSIDE";
      node.cornerRadius = 12;
      node.clipsContent = true;
    }
    const root = frame(null, "PIGER-Table-" + (mobile ? "Mobile" : "PC"), "VERTICAL", 0, 0,
      mobile ? 14 : 1, mobile ? "" : line);
    root.setPluginData(TAG, mode);
    if (mobile) {
      // The first column becomes the card title. Retain its label for a
      // lossless round trip without persisting a copy of the sheet.
      root.setPluginData("pigerFirstColumn", values[0][0]);
      for (let i = 1; i < values.length; ++i) {
        const card = frame(root, "Card-" + i, "VERTICAL", 0, 0, 0, paper);
        outline(card);
        const heading = frame(card, "Heading", "VERTICAL", 16, 13, 0, bar);
        label(heading, "Title", values[i][0], 17, title, true);
        for (let j = 1; j < values[i].length; ++j) {
          const row = frame(card, "Field-" + j, "HORIZONTAL", 16, 11, 12, j % 2 ? paper : tint);
          label(row, "Label", values[0][j], 13, muted, true, Math.min(116, Math.round(width * 0.28)));
          label(row, "Value", values[i][j], 14, ink, false);
        }
      }
    } else {
      outline(root);
      for (let i = 0; i < values.length; ++i) {
        const row = frame(root, i ? "Row-" + i : "Header", "HORIZONTAL", 16, 14, 16,
          !i ? bar : i % 2 ? paper : tint);
        // Equal columns grow and shrink together. Each row hugs its tallest
        // text node, so editing or resizing after the plugin closes reflows it.
        for (let j = 0; j < values[i].length; ++j)
          label(row, "Column-" + (j + 1), values[i][j], 14, i ? ink : title, !i || !j);
      }
    }
    check(near(root.width, width) && root.layoutSizingVertical === "HUG" &&
      root.children.every(row => row.layoutSizingHorizontal === "FILL" && row.layoutSizingVertical === "HUG"));
    check(JSON.stringify(readTable(root)) === JSON.stringify(values));
    return root;
  }
  async function build(kind, spec, current) {
    const page = api.currentPage;
    const selected = page.selection;
    const anchor = selected.length ? selected[0].absoluteBoundingBox : null;
    const made = [], roots = [];
    const make = node => { made.push(node); return node; };
    try {
      if (kind === "borders") {
        const source = selected.length === 1 && sourceOf(selected[0]);
        check(compatible(source) && source.id === spec.sourceId && current(), "pgChanged");
        roots.push(createBorders(source, spec, make));
      } else {
        validateTable(spec);
        const fonts = await tableFonts();
        check(current() && page.id === api.currentPage.id, "pgChanged");
        if (spec.mode !== "mobile") roots.push(createTable(spec, "desktop", fonts, make));
        if (spec.mode !== "desktop") roots.push(createTable(spec, "mobile", fonts, make));
      }
      place(roots, anchor);
      page.selection = roots;
    } catch (error) {
      // Nothing outside this transaction is ever removed.
      for (let i = made.length - 1; i >= 0; --i) {
        try { if (!made[i].removed) made[i].remove(); } catch (_) {}
      }
      throw error;
    }
    try { api.viewport.scrollAndZoomIntoView(roots); } catch (_) {}
    api.commitUndo();
    return roots;
  }
  return { inspect, build, readBands, readTable, sourceOf };
}

(function () {
  const originalOnMessage = figma.ui.onmessage;
  if (typeof originalOnMessage !== "function") return;
  const graphics = makePigerGraphics(figma);
  let active = null, busy = false;
  function signature() {
    return JSON.stringify([figma.currentPage.id, figma.currentPage.selection.map(n =>
      [n.id, n.width, n.height, n.type === "TEXT" ? n.characters : ""])]);
  }
  function reply(request, result) {
    figma.ui.postMessage(Object.assign({ type: "piger-graphics", session: request.session }, result));
  }
  function selectionChanged() {
    if (active && !busy && active.signature !== signature()) {
      const stale = active;
      active = null;
      reply(stale, { changed: true });
    }
  }
  figma.on("selectionchange", selectionChanged);
  figma.on("currentpagechange", selectionChanged);

  async function inspect(request) {
    const job = { session: request.session, kind: request.kind, signature: signature() };
    active = job;
    const selection = figma.currentPage.selection;
    try {
      const info = graphics.inspect(job.kind, selection);
      if (info.shape) {
        const node = graphics.sourceOf(selection[0]);
        const b = node.absoluteRenderBounds || node.absoluteBoundingBox;
        const scale = Math.min(2, 480 / b.width, 280 / b.height);
        if (scale >= 0.01) {
          try {
            await pigerAwaitImageFills(node);
            if (active !== job || signature() !== job.signature) return selectionChanged();
            info.png = await node.exportAsync({ format: "PNG", constraint: { type: "SCALE", value: scale } });
            info.scale = scale;
          } catch (_) { /* Outlined sample remains available. */ }
        }
      }
      if (active === job) reply(job, { info });
    } catch (_) {
      if (active === job) reply(job, { error: "graphicError" });
    }
  }
  async function apply(request) {
    const job = active;
    const current = () => active === job && job.signature === signature();
    if (!job || !current() || job.session !== request.session || job.kind !== request.kind)
      return reply(request, { error: "pgChanged" });
    busy = true;
    try {
      const roots = await graphics.build(job.kind, request.spec, current);
      active = null;
      reply(request, { created: roots.length });
    } catch (err) {
      const known = ["graphicVerify", "graphicFont", "pgChanged", "borderValue", "tableInvalid", "tableSize"];
      reply(request, { error: known.includes(err.message) ? err.message : "graphicError" });
    } finally {
      busy = false;
    }
  }
  figma.ui.onmessage = function (message, properties) {
    if (message && message.type === "request-piger-graphics") {
      if (!Number.isSafeInteger(message.session) || !["borders", "responsiveTable"].includes(message.kind)) return;
      if (message.action === "close") {
        if (active && active.session === message.session) active = null;
        return;
      }
      if (busy) return reply(message, { error: "graphicBusy" });
      if (message.action === "open") return inspect(message);
      if (message.action === "create") return apply(message);
      return;
    }
    return originalOnMessage.call(this, message, properties);
  };
})();
