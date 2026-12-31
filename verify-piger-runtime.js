"use strict";
// Minimal in-memory Figma host for exercising the real manifest entry point offline.
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const assert = require("node:assert/strict");
const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, "manifest.json"), "utf8"));
const uiSource = fs.readFileSync(path.join(__dirname, manifest.ui), "utf8");
const runtimeSource = fs.readFileSync(path.join(__dirname, manifest.main), "utf8");
const { crc32, deflateSync } = require("node:zlib");
function fixturePNG(width = 1, height = 1, rgba) {
  // Real-size local pixels, opaque green unless a fixture supplies RGBA.
  const chunk = (name, data) => {
    const out = Buffer.alloc(data.length + 12);
    out.writeUInt32BE(data.length);
    out.write(name, 4);
    data.copy(out, 8);
    out.writeUInt32BE(crc32(out.subarray(4, -4)), out.length - 4);
    return out;
  };
  const info = Buffer.alloc(13);
  info.writeUInt32BE(width);
  info.writeUInt32BE(height, 4);
  info[8] = 8;
  info[9] = 6;
  const bytes = Buffer.alloc((width * 4 + 1) * height);
  for (let row = 0; row < height; row++)
    for (let col = 0; col < width; col++) {
      bytes.writeUInt32BE(rgba ? rgba(col, row) : 0x38f879ff, (width * 4 + 1) * row + col * 4 + 1);
    }
  return new Uint8Array(
    Buffer.concat([
      Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
      chunk("IHDR", info),
      chunk("IDAT", deflateSync(bytes)),
      chunk("IEND", Buffer.alloc(0)),
    ]),
  );
}
function host({ command = "", initialize } = {}) {
  const posts = [],
    requests = [],
    exports = [],
    errors = [],
    listeners = {},
    sizes = [],
    nodes = new Map(),
    storage = new Map(),
    timers = new Set();
  const notifies = [],
    created = [],
    flags = {},
    links = [];
  let serial = 0;
  function node(type, name, width = 96, height = 120, id = "1:" + ++serial) {
    const pluginData = new Map();
    let relaunch = {};
    const n = {
      id,
      name,
      type,
      x: 0,
      y: 0,
      width,
      height,
      removed: false,
      visible: true,
      locked: false,
      opacity: 1,
      rotation: 0,
      blendMode: "NORMAL",
      isMask: false,
      effects: [],
      clipsContent: type === "FRAME",
      exportSettings: [],
      fills: [{ type: "SOLID", color: { r: 0.21, g: 0.93, b: 0.43 }, opacity: 1, visible: true }],
      strokes: [],
      strokeWeight: 0,
      cornerRadius: 0,
      relativeTransform: [
        [1, 0, 0],
        [0, 1, 0],
      ],
      absoluteTransform: [
        [1, 0, 0],
        [0, 1, 0],
      ],
      get absoluteBoundingBox() {
        return { x: this.x, y: this.y, width: this.width, height: this.height };
      },
      get absoluteRenderBounds() {
        return this.absoluteBoundingBox;
      },
      getPluginData(key) {
        return pluginData.get(key) || "";
      },
      getSharedPluginData() {
        return "";
      },
      setPluginData(key, value) {
        if (value) pluginData.set(key, value);
        else pluginData.delete(key);
      },
      getRelaunchData() {
        return { ...relaunch };
      },
      setRelaunchData(value) {
        relaunch = { ...value };
      },
      setSharedPluginData() {},
      resize(w, h) {
        this.width = w;
        this.height = h;
      },
      resizeWithoutConstraints(w, h) {
        this.resize(w, h);
      },
      async exportAsync(options) {
        exports.push({ id: this.id, options });
        return options?.format === "SVG_STRING" ? "<svg/>" : fixturePNG(this.width, this.height);
      },
      findAll(fn) {
        const arr = [];
        for (const n of this.children || []) {
          if (fn(n)) arr.push(n);
          arr.push(...n.findAll(fn));
        }
        return arr;
      },
      findOne(fn) {
        return this.findAll(fn)[0] || null;
      },
      async loadAsync() {},
      remove() {
        this.removed = true;
        if (this.parent?.children) this.parent.children = this.parent.children.filter((c) => c !== this);
      },
      appendChild(child) {
        if (child.parent) child.parent.children = child.parent.children.filter((c) => c !== child);
        child.parent = this;
        this.children.push(child);
      },
      insertChild(index, child) {
        this.appendChild(child);
        this.children.pop();
        this.children.splice(index, 0, child);
      },
      clone() {
        const c = node(type, name, width, height);
        this.parent?.appendChild(c);
        return c;
      },
    };
    if (["DOCUMENT", "PAGE", "FRAME", "GROUP", "COMPONENT"].includes(type)) n.children = [];
    nodes.set(id, n);
    return n;
  }
  const root = node("DOCUMENT", "Offline test", 0, 0, "0:0"),
    page = node("PAGE", "Canvas", 0, 0, "0:1");
  root.appendChild(page);
  const poster = node("FRAME", "01 / Poster", 96, 120, "42:51");
  page.appendChild(poster);
  poster.appendChild(node("RECTANGLE", "Green", 48, 50));
  page.selection = [poster];
  page.on = (...args) => api.on(...args);
  function make(type) {
    const n = node(type, "Local " + type);
    created.push(n);
    (type === "PAGE" ? root : api.currentPage).appendChild(n);
    return n;
  }
  const api = {
    command,
    root,
    currentPage: page,
    fileKey: "offlineTestCanvas",
    editorType: "figma",
    mixed: Symbol("mixed"),
    currentUser: { id: "user-fixture", name: "Local test" },
    viewport: { center: { x: 400, y: 300 }, zoom: 1, scrollAndZoomIntoView() {} },
    ui: {
      onmessage: null,
      postMessage(message) {
        const snapshot = structuredClone(message);
        posts.push(snapshot);
        flags.deliver?.(snapshot);
      },
      resize(w, h) {
        sizes.push([w, h]);
      },
      show() {},
      hide() {},
    },
    showUI(html, opt) {
      assert.equal(html, uiSource);
      sizes.push([opt.width, opt.height]);
    },
    notify(text) {
      notifies.push(String(text));
      return { cancel() {} };
    },
    closePlugin() {
      flags.closed = true;
    },
    on(kind, fn) {
      (listeners[kind] ||= []).push(fn);
    },
    off(kind, fn) {
      listeners[kind] = (listeners[kind] || []).filter((f) => f !== fn);
    },
    getNodeById: (id) => nodes.get(id) || null,
    getNodeByIdAsync: async (id) => nodes.get(id) || null,
    loadAllPagesAsync: async () => {},
    setCurrentPageAsync: async (p) => {
      api.currentPage = p;
    },
    async listAvailableFontsAsync() {
      return [];
    },
    async loadFontAsync() {},
    openExternal(url) {
      links.push(url);
    },
    commitUndo() {},
    createFrame: () => make("FRAME"),
    createPage: () => make("PAGE"),
    createRectangle: () => make("RECTANGLE"),
    createText: () => make("TEXT"),
    group(children, parent) {
      const group = node("GROUP", "Local group");
      parent.appendChild(group);
      for (const child of [...children]) group.appendChild(child);
      created.push(group);
      return group;
    },
    createNodeFromSvg(svg) {
      assert.match(svg, /<svg\b/);
      const n = make("FRAME");
      n.name = "SVG";
      return n;
    },
    createImage: () => ({
      hash: "test",
      async getBytesAsync() {
        return fixturePNG();
      },
      async getSizeAsync() {
        return { width: 1, height: 1 };
      },
    }),
    getImageByHash: () => null,
    clientStorage: {
      async getAsync(k) {
        return storage.get(k);
      },
      async setAsync(k, v) {
        storage.set(k, v);
      },
      async deleteAsync(k) {
        storage.delete(k);
      },
    },
  };
  const fire = (event, values) => {
    for (const fn of listeners[event] || []) fn(values);
  };
  const send = (m) => {
    requests.push(m.type);
    return api.ui.onmessage(m, { origin: "offline" });
  };
  const localLog = {
    log() {},
    info() {},
    warn() {},
    error(...args) {
      errors.push(args.map(String).join(" ").slice(0, 400));
    },
  };
  const sandbox = {
    figma: api,
    __html__: uiSource,
    console: localLog,
    Uint8Array,
    Uint8ClampedArray,
    ArrayBuffer,
    DataView,
    TextEncoder,
    TextDecoder,
    setTimeout(fn, ms, ...args) {
      let t = setTimeout(() => {
        timers.delete(t);
        fn(...args);
      }, ms);
      timers.add(t);
      return t;
    },
    clearTimeout(t) {
      timers.delete(t);
      clearTimeout(t);
    },
    fetch: async () => {
      throw new Error("Offline host");
    },
    URL,
    URLSearchParams,
    atob,
    btoa,
  };
  if (initialize) initialize({ api, poster, page, node, storage });
  vm.runInNewContext(runtimeSource, sandbox, { filename: manifest.main, timeout: 10000 });
  return {
    api,
    flags,
    posts,
    sizes,
    errors,
    notifies,
    created,
    links,
    node,
    poster,
    storage,
    page,
    requests,
    exports,
    fire,
    send,
    dispose() {
      for (const t of timers) clearTimeout(t);
      timers.clear();
    },
  };
}
module.exports = { host, uiSource, manifest, fixturePNG };

if (require.main === module) {
  const { test } = require("node:test");
  const preview = fs.readFileSync(path.join(__dirname, "piger-selection-preview.js"), "utf8");
  const customer = fs.readFileSync(path.join(__dirname, "piger-customer.js"), "utf8");
  const request = (id, seq = 1) => ({ type: "request-piger-selection-preview", id, seq });
  test("manifest loads the real plugin and routes native selection messages", async (t) => {
    const b = host();
    t.after(b.dispose);
    assert.deepEqual(b.sizes[0], [270, 560]);
    assert.ok(
      runtimeSource.replace(/\r\n/g, "\n").includes(preview.replace(/\r\n/g, "\n").trimEnd()) &&
        runtimeSource.replace(/\r\n/g, "\n").trimEnd().endsWith(customer.replace(/\r\n/g, "\n").trimEnd()),
      "Rebuild the main bundle",
    );
    await b.send({ type: "request-selection-sync" });
    const last = () => b.posts.filter((p) => p.type === "selection-state").at(-1).state;
    assert.equal(last().ready, true);
    assert.equal(last().selectionId, b.poster.id);
    assert.deepEqual([last().documentWidth, last().documentHeight, last().exportNodeCount], [96, 120, 2]);
    await b.send(request(b.poster.id, 55));
    assert.equal(b.posts.at(-1).type, "piger-selection-preview");
    assert.equal(b.posts.at(-1).seq, 55);
    assert.equal(b.posts.at(-1).bytes[0], 137);
    assert.deepEqual(structuredClone(b.exports.at(-1).options), {
      format: "PNG",
      constraint: { type: "HEIGHT", value: 112 },
      useAbsoluteBounds: true,
    });
    b.page.selection = [];
    await b.send({ type: "request-selection-sync" });
    assert.equal(last().ready, false);
    assert.equal(last().selectionCount, 0);
    assert.deepEqual(b.errors, []);
    assert.deepEqual(b.links, []);
  });
  function previewHost() {
    const posts = [],
      seen = [];
    const item = {
      id: "40:2",
      type: "FRAME",
      width: 40,
      height: 26,
      exportAsync: async (options) => {
        seen.push(options);
        return fixturePNG();
      },
    };
    const figma = {
      currentPage: { selection: [item] },
      ui: {
        postMessage: (m) => posts.push(m),
        onmessage(m, p) {
          return [this, m, p];
        },
      },
    };
    const sandbox = vm.createContext({ figma });
    vm.runInContext(preview, sandbox);
    const handler = figma.ui.onmessage;
    vm.runInContext(preview, sandbox);
    assert.equal(figma.ui.onmessage, handler);
    return { item, posts, seen, figma, send: (seq) => figma.ui.onmessage(request(item.id, seq)) };
  }
  test("preview passes through native messages and never exports a mismatched or unsafe selection", async () => {
    const { item, figma, send, posts, seen } = previewHost();
    const msg = { type: "request-export" },
      props = { origin: "fixture" };
    const passthrough = figma.ui.onmessage(msg, props);
    assert.equal(passthrough[0], figma.ui);
    assert.equal(passthrough[1], msg);
    assert.equal(passthrough[2], props);
    await figma.ui.onmessage(request("999:1"));
    for (const sel of [
      [],
      [item, item],
      ...[
        { removed: true },
        { visible: false },
        { type: "SLICE" },
        { width: 0 },
        { width: 16001 },
        { width: NaN },
        { height: Infinity },
        { height: 1400 },
        { exportAsync: undefined },
      ].map((opts) => [{ ...item, ...opts }]),
    ]) {
      figma.currentPage.selection = sel;
      await send(4);
    }
    assert.equal(seen.length, 0);
    figma.currentPage.selection = [item];
    for (const data of [new Uint8Array(), new Uint8Array(262144), null]) {
      item.exportAsync = async () => data;
      await send(5);
    }
    item.exportAsync = async () => {
      throw new Error("Node removed");
    };
    await send(6);
    assert.deepEqual(posts, []);
  });
  test("the latest single selection wins while an earlier preview is rendering", async () => {
    const { item, send, posts, seen, figma } = previewHost();
    const normal = item.exportAsync;
    let finish;
    item.exportAsync = () =>
      new Promise((resolve) => {
        finish = resolve;
      });
    const old = send(1);
    item.exportAsync = normal;
    await send(2);
    await send(3);
    finish(fixturePNG());
    await old;
    assert.equal(seen.length, 1);
    assert.deepEqual(structuredClone(seen[0].constraint), { type: "WIDTH", value: 112 });
    assert.deepEqual(
      posts.map((m) => m.seq),
      [3],
    );
    item.exportAsync = () =>
      new Promise((resolve) => {
        finish = resolve;
      });
    const previous = send(4);
    figma.currentPage.selection = [];
    finish(fixturePNG());
    await previous;
    assert.deepEqual(
      posts.map((m) => m.seq),
      [3],
    );
  });
}
