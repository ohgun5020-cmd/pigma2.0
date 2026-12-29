"use strict";

// Exercise the actual packaged main on a local in-memory Figma scene.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { host, manifest, fixturePNG } = require("./verify-piger-runtime.js");
const key = "piger-export-v1";
const prefs = {
  exportPackageMode: "psd-only",
  textExportMode: "editable-text",
  imageExportMode: "smart-object-if-possible",
  hiddenLayerMode: "ignore-hidden",
};
const request = async (b, format = "psd-only") => {
  const settings = {
    ...prefs, exportPackageMode: format,
    psdVersion: "max-compatibility", fileNamePattern: "private-name-{name}", debug: "no"
  };
  await b.send({ type: "request-export", hiddenLayerMode: settings.hiddenLayerMode, settings });
  const { rootCount: count, pigerTicket: ticket } = b.posts.findLast(m => m.type === "export-bundle-started");
  return { type: "piger-export-assembled", ticket, count };
};
function scene(t, opts) {
  const b = host(opts);
  t.after(() => {
    b.dispose();
    assert.deepEqual(b.errors, []);
  });
  return b;
}

test("Portuguese regional settings resolve to pt-BR for the panel and native tool results", async t => {
  for (const detectedLocale of ["pt", "pt-BR", "pt-PT", "PT_br"]) {
    const b = scene(t);
    await b.send({ type: "request-preferences", detectedLocale });
    const current = b.posts.findLast(m => m.type === "preferences").preferences;
    assert.equal(current.locale, "pt-BR");
    assert.equal(current.localeMode, "auto");
    b.poster.locked = true;
    await b.send({ type: "run-unlock-locked-layers" });
    assert.equal(b.notifies.at(-1), "Camadas desbloqueadas: 1");
    assert.equal(b.poster.locked, false);
  }
});

test("manual Portuguese survives reopening and switching back immediately restores native notifications", async t => {
  const first = scene(t);
  await first.send({ type: "request-preferences", detectedLocale: "en" });
  await first.send({ type: "update-preferences", preferences: { locale: "pt-BR", localeMode: "manual" } });
  const b = scene(t, { initialize({ storage }) {
    for (const [k, v] of first.storage) storage.set(k, v);
  } });
  await b.send({ type: "request-preferences", detectedLocale: "ko" });
  const current = b.posts.findLast(m => m.type === "preferences").preferences;
  assert.equal(current.locale, "pt-BR");
  assert.equal(current.localeMode, "manual");
  await b.send({ type: "run-unlock-locked-layers" });
  assert.equal(b.notifies.at(-1), "Nenhuma camada bloqueada.");
  await b.send({ type: "update-preferences", preferences: { locale: "en", localeMode: "manual" } });
  await b.send({ type: "run-unlock-locked-layers" });
  assert.equal(b.notifies.at(-1), "There are no locked layers to unlock.");
});

test("admin layout: queued changes survive an immediate close without touching credentials or the canvas", async t => {
  const key = "piger:admin-customer-view:v1";
  const b = scene(t, { initialize({ storage }) {
    storage.set(key, ["73300baa", "invalid", 42, "73300baa"]);
    storage.set("piger:web-auth:v1", { accessToken: "fixture" });
  } });
  const choose = (scope, customer) => b.send({ type: "piger-admin-view", scope, customer });
  await b.send({ type: "piger-customer-ready" });
  assert.deepEqual(b.posts.at(-1).customerViews, ["73300baa"]);
  const writes = [];
  const original = b.api.clientStorage.setAsync;
  b.api.clientStorage.setAsync = async (k, v) => {
    if (k === key) {
      await new Promise(resolve => setTimeout(resolve, v.length === 2 ? 18 : 1));
      assert.equal(b.flags.closed, undefined);
      writes.push([...v]);
    }
    await original(k, v);
  };
  await choose("email@example.test", true);
  await choose("23cd4567", "yes");
  await Promise.all([choose("23cd4567", true), choose("23cd4567", false), choose("23cd4567", true),
    b.send({ type: "close-plugin" })]);
  assert.deepEqual(writes, [["73300baa", "23cd4567"], ["73300baa"], ["73300baa", "23cd4567"]]);
  assert.equal(b.flags.closed, true);
  assert.deepEqual(b.storage.get("piger:web-auth:v1"), { accessToken: "fixture" });
  assert.equal(b.poster.getPluginData(key), "");
  const next = scene(t, { initialize({ storage }) { storage.set(key, [...b.storage.get(key)]); } });
  await next.send({ type: "piger-customer-ready" });
  assert.deepEqual(next.posts.at(-1).customerViews, ["73300baa", "23cd4567"]);
});

test("account view: only a pending choice, its opaque scope and its revision can survive close", async t => {
  const key = "piger:pending-admin-view:v1";
  const entry = { scope: "1111aaaa", revision: 7, customer: true };
  const b = scene(t, { initialize({ storage }) {
    storage.set(key, [{ ...entry, token: "fixture" }, { ...entry, revision: -1 },
      { ...entry, scope: "not an id" }, { ...entry, customer: "yes" }, null]);
  } });
  await b.send({ type: "piger-customer-ready" });
  assert.deepEqual(structuredClone(b.posts.at(-1).pendingViews), [entry]);
  const choose = data => b.send({ type: "piger-view-pending", ...data });
  await choose({ ...entry, revision: 1.5 });
  await choose({ ...entry, scope: "broken" });
  const pending = { ...entry, scope: "2222aaaa", revision: 0 };
  await Promise.all([choose({ ...pending, accessToken: "fixture" }), choose({ ...entry, revision: null }),
    b.send({ type: "close-plugin" })]);
  assert.equal(b.flags.closed, true);
  assert.deepEqual(structuredClone(b.storage.get(key)), [pending]);
  assert.equal(b.poster.getPluginData(key), "");
});

test("admin layout: storage errors leave login and close available, failed writes can be retried", async t => {
  const key = "piger:admin-customer-view:v1";
  const b = scene(t, { initialize({ api }) {
    const { getAsync, setAsync } = api.clientStorage;
    api.clientStorage.getAsync = async k => {
      if (k === key) throw new Error("unavailable");
      return getAsync(k);
    };
    let first = true;
    api.clientStorage.setAsync = async (k, v) => {
      if (k === key && first) { first = false; throw new Error("unavailable"); }
      return setAsync(k, v);
    };
  } });
  await b.send({ type: "piger-customer-ready" });
  assert.deepEqual(b.posts.at(-1).customerViews, []);
  const save = { type: "piger-admin-view", scope: "12345678", customer: true, locale: "en" };
  await b.send(save);
  assert.match(b.notifies.at(-1), /could not save/i);
  await b.send(save);
  await b.send({ type: "close-plugin" });
  assert.equal(b.flags.closed, true);
  assert.deepEqual([...b.storage.get(key)], [save.scope]);
});

test("small shapes overlap safely, retry rejected SVG and keep their original order", async t => {
  const b = scene(t);
  const shapes = [];
  let active = 0, peak = 0, rejected = 0, retries = 0;
  const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
  for (let i = 0; i < 16; i++) {
    const n = b.node("RECTANGLE", "Layer " + i, 12, 8);
    n.exportAsync = async options => {
      const svg = options.format === "SVG_STRING";
      peak = Math.max(peak, ++active);
      try {
        await delay(i % 2 ? 1 : 5);
        if (svg && i === 2) {
          if (rejected++ === 0) throw new Error("Simulated SVG throttle");
          retries++;
          assert.equal(active, 1, "a retry must run after the parallel jobs");
        }
        return svg ? '<svg width="12" height="8"><rect width="12" height="8"/></svg>' : fixturePNG(12, 8);
      } finally { active--; }
    };
    b.poster.appendChild(n);
    shapes.push(n);
  }
  const result = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Missing batch")), 3000);
    b.flags.deliver = m => {
      if (m.type !== "export-root-ready" && m.type !== "export-error") return;
      clearTimeout(timer);
      if (m.type === "export-error") reject(new Error(m.message));
      else resolve(m);
    };
  });
  await request(b);
  const { payload, allowNextRoot } = await result;
  assert.equal(peak, 4);
  assert.equal(retries, 1);
  assert.equal(allowNextRoot, false);
  const ids = shapes.map(n => n.id);
  const nodes = payload.nodes[0].children.filter(n => ids.includes(n.id));
  // PSD stores the topmost sibling first, the reverse of Figma's insertion order.
  assert.deepEqual(nodes.map(n => n.id), ids.slice().reverse());
  assert.ok(nodes.every(n => n.kind === "vector" && n.svgString));
  assert.equal(payload.warnings.filter(w => w.includes("SVG/vector")).length, 0);
  const updates = b.posts.filter(m => m.type === "export-progress");
  assert.ok(updates.length);
  assert.equal(updates.at(-1).current, updates.at(-1).total);
});

test("rapid pin moves persist the last order and cannot echo an older read", async t => {
  const b = scene(t), key = "piger:ai-correction-action-shortcuts:v1";
  const set = b.api.clientStorage.setAsync.bind(b.api.clientStorage);
  let active = 0, peak = 0;
  b.api.clientStorage.setAsync = async (k, v) => {
    if (k !== key) return set(k, v);
    peak = Math.max(peak, ++active);
    await new Promise(resolve => setTimeout(resolve, v[0] === "a" ? 32 : 1));
    await set(k, v);
    active--;
  };
  const orders = [["a", "b", "c"], ["c", "a", "b"], ["b", "c", "a"]];
  await Promise.all(orders.map(pinnedIds => b.send({ type: "update-ai-correction-shortcuts", pinnedIds })));
  assert.equal(peak, 1);
  assert.deepEqual([...b.storage.get(key)], orders.at(-1));
  const posts = b.posts.filter(m => m.type === "ai-correction-shortcuts-state");
  assert.deepEqual(posts.map(m => m.pinnedIds), [orders.at(-1)]);
});

test("export skips unselected trees and never removes user layers with temporary names", async t => {
  const b = scene(t);
  const unrelated = b.node("FRAME", "Other project");
  b.page.appendChild(unrelated);
  const keep = b.node("FRAME", "__piger-mask-preview__");
  unrelated.appendChild(keep);
  let reads = 0;
  const children = unrelated.children;
  Object.defineProperty(unrelated, "children", {
    configurable: true,
    get() { reads++; return children; },
  });
  await request(b);
  assert.equal(reads, 0);
  assert.equal(keep.removed, false);
  assert.equal(keep.parent, unrelated);
});

function typeSample(b, label, style, size, value, unit = "PERCENT") {
  const node = b.node("TEXT", label, 63, 18);
  const fontName = { family: "Pretendard", style };
  const seg = {
    fontName, fontSize: size, letterSpacing: { unit, value },
    lineHeight: { unit: "PIXELS", value: 18 }, textDecoration: "NONE", textCase: "ORIGINAL",
  };
  return Object.assign(node, seg, {
    characters: label, hasMissingFont: false, textAutoResize: "WIDTH_AND_HEIGHT",
    textAlignHorizontal: "LEFT", textAlignVertical: "TOP", textTruncation: "DISABLED",
    maxLines: null, paragraphIndent: 0, paragraphSpacing: 0,
    getStyledTextSegments() {
      return [{ ...seg, start: 0, end: label.length, characters: label, fills: this.fills }];
    },
    getRangeAllFontNames: () => [fontName],
    getRangeFontName: () => fontName,
    getRangeFontSize: () => size,
    clone: () => typeSample(b, label, style, size, value, unit),
  });
}

test("PSD keeps fractional SVG geometry and exact type weight, size and tracking", async t => {
  const b = scene(t);
  const samples = [
    typeSample(b, "제목", "SemiBold", 100, -4),
    typeSample(b, "영문", "Bold", 100, -4, "PIXELS"),
    typeSample(b, "작은 글씨", "ExtraLight", 0.95625, -1),
    typeSample(b, "설명", "Medium", 12.5, 0.25, "PIXELS"),
  ];
  b.api.listAvailableFontsAsync = async () => samples.map(({ fontName }) => ({ fontName }));
  for (const sample of samples) b.poster.appendChild(sample);
  const layer = b.node("ELLIPSE", "Subpixel", 15.25, 13.375);
  layer.absoluteTransform = [[1, 0, 11.375], [0, 1, 22.75]];
  layer.x = 11.375;
  layer.y = 22.75;
  layer.exportAsync = async options => options.format === "SVG_STRING"
    ? '<svg viewBox="0 0 16 14"><ellipse cx="7.625" cy="6.6875" rx="7.625" ry="6.6875"/></svg>'
    : fixturePNG(16, 14);
  b.poster.appendChild(layer);
  const done = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Export did not finish")), 6000);
    b.flags.deliver = m => {
      if (m.type === "export-root-ready" || m.type === "export-error") {
        clearTimeout(timer);
        if (m.type === "export-error") reject(new Error(m.message));
        else resolve(m.payload);
      }
    };
  });
  await request(b);
  const payload = await done;
  const children = payload.nodes[0].children;
  const child = node => children.find(n => n.id === node.id);
  assert.equal(payload.editableTextCount, samples.length);
  const weights = [600, 700, 200, 500];
  const tracking = [-40, -40, -10, 20];
  for (const [i, sample] of samples.entries()) {
    const text = child(sample).text;
    for (const s of [text.baseStyle, text.styleRuns[0].style]) {
      assert.equal(s.photoshopFontName, "Pretendard-" + sample.fontName.style);
      assert.equal(s.fontWeight, weights[i]);
      assert.equal(s.fontSize, sample.fontSize);
      assert.equal(s.tracking, tracking[i]);
    }
  }
  assert.deepEqual(child(layer).svgViewport, { x: 11.375, y: 22.75, width: 16, height: 14 });
  assert.deepEqual([child(layer).x, child(layer).y, child(layer).width, child(layer).height], [11, 23, 15, 13]);
});

test("a ticket names the actual exported roots, is single-use and only persists whitelisted preferences", async t => {
  const b = scene(t);
  b.poster.setRelaunchData({ unrelated: "keep" });
  const done = await request(b);
  assert.ok(done.ticket > 0);
  assert.equal(b.poster.getPluginData(key), "");
  const other = b.node("FRAME", "Later selection");
  b.page.selection = [other];
  await b.send({ ...done, count: 2 });
  await b.send({ ...done, ticket: done.ticket + 1 });
  assert.deepEqual(b.poster.getRelaunchData(), { unrelated: "keep" });
  await b.send(done);
  assert.deepEqual(JSON.parse(b.poster.getPluginData(key)), prefs);
  assert.equal(b.posts.findLast(m => m.type === "piger-relaunch-saved").frameName, b.poster.name);
  assert.equal(other.getPluginData(key), "");
  assert.deepEqual(Object.keys(b.poster.getRelaunchData()).sort(),
    ["piger-export-options", "piger-repeat-psd", "unrelated"]);
  await b.send(done);
  assert.equal(b.posts.filter(p => p.type === "piger-relaunch-saved").length, 1);
  b.page.selection = [b.poster];
  await b.send(await request(b, "psd-with-jpg"));
  assert.equal(JSON.parse(b.poster.getPluginData(key)).exportPackageMode, "psd-with-jpg");
  assert.deepEqual(Object.keys(b.poster.getRelaunchData()).sort(),
    ["piger-export-options", "piger-repeat-zip", "unrelated"]);
  for (const id of ["piger-export-options", "piger-repeat-zip", "piger-repeat-psd"])
    assert.ok(manifest.relaunchButtons.some(entry => entry.command === id));
});

test("a partial bundle, cancellation, stale receipt and removed frame never create a new button", async t => {
  const b = scene(t);
  const other = b.node("FRAME", "Second");
  b.page.appendChild(other);
  b.page.selection = [b.poster, other];
  const ticket = await request(b);
  await b.send(ticket);
  assert.equal(b.poster.getPluginData(key), "");
  await b.send({ type: "request-export-cancel" });
  await b.send(ticket);
  assert.equal(b.poster.getPluginData(key), "");
  const next = await request(b, "psd-with-png");
  await b.send({ type: "request-next-export-root" });
  other.removed = true;
  await b.send(ticket);
  assert.equal(b.poster.getPluginData(key), "");
  await b.send(next);
  assert.equal(JSON.parse(b.poster.getPluginData(key)).exportPackageMode, "psd-with-png");
  assert.equal(other.getPluginData(key), "");
  assert.equal(b.posts.findLast(p => p.type === "piger-relaunch-saved").saved, 1);
});

test("read-only frames, ordinary layers and bad launch data never expose another frame's settings", async t => {
  const b = scene(t);
  b.poster.setRelaunchData = () => { throw new Error("read only"); };
  await b.send(await request(b));
  assert.equal(b.poster.getPluginData(key), "");
  assert.equal(b.posts.findLast(p => p.type === "piger-relaunch-saved").saved, 0);
  b.page.selection = [b.poster.children[0]];
  const plain = await request(b);
  assert.equal(plain.ticket, 0);
  await b.send(plain);
  assert.deepEqual(b.page.selection[0].getRelaunchData(), {});
  for (const bad of ["", "{broken", '{"exportPackageMode":"psd-only"}']) {
    const c = scene(t, {
      command: "piger-export-options",
      initialize({ poster }) {
        poster.setPluginData(key, bad);
        poster.setRelaunchData({ "piger-export-options": "Figma" });
      }
    });
    await c.send({ type: "piger-customer-ready" });
    assert.equal(c.posts.findLast(p => p.type === "piger-customer-state").launch, null);
  }
});

test("relaunch requires the original selected frame and never starts an export or consumes usage", async t => {
  for (const command of ["piger-repeat-psd", "piger-export-options"]) {
    const opts = { command, initialize({ poster }) {
      poster.setPluginData(key, JSON.stringify({ ...prefs, email: "ignore" }));
      poster.setRelaunchData({ [command]: "Saved" });
    } };
    const b = scene(t, opts);
    await b.send({ type: "piger-customer-ready" });
    assert.deepEqual(b.posts.findLast(p => p.type === "piger-customer-state").launch, {
      id: b.poster.id, settings: prefs, options: command === "piger-export-options"
    });
    assert.ok(!b.posts.some(p => p.type === "export-bundle-started"));
    const changed = scene(t, opts);
    changed.page.selection = [];
    await changed.send({ type: "piger-customer-ready" });
    assert.equal(changed.posts.findLast(p => p.type === "piger-customer-state").launch, null);
  }
});

test("returning to the canvas targets only the last successful frame on its own page", async t => {
  const b = scene(t);
  const exportInfo = await request(b);
  await b.send(exportInfo);
  const other = b.node("FRAME", "Other frame");
  b.page.appendChild(other);
  b.page.selection = [other];
  const click = { type: "piger-customer-reselect", ticket: exportInfo.ticket };
  await b.send({ ...click, ticket: 61, id: other.id });
  assert.equal(b.page.selection[0], other);
  const secondPage = b.node("PAGE", "Page 2");
  secondPage.appendChild(b.poster);
  await b.send(click);
  assert.equal(b.page.selection[0], other);
  assert.ok(!b.flags.closed);
  assert.equal(b.posts.at(-1).type, "piger-relaunch-unavailable");
  b.page.appendChild(b.poster);
  await b.send(click);
  assert.equal(b.page.selection[0], b.poster);
  assert.equal(b.flags.closed, true);
});

test("all six manifest languages replace only their own relaunch commands on export", async t => {
  const b = scene(t);
  const labels = new Map(manifest.relaunchButtons.map(entry => [entry.command, entry.name]));
  assert.equal(labels.size, 18);
  const keep = { "another-button": "test" };
  b.poster.setRelaunchData(keep);
  for (const [locale, suffix] of [["ko", ""], ["en", "-en"], ["es", "-es"], ["ja", "-ja"], ["zh-CN", "-zh-cn"], ["pt-BR", "-pt-br"]]) {
    for (const [format, type] of [["psd-only", "psd"], ["psd-with-png", "zip"]]) {
      await b.send({ ...await request(b, format), locale });
      const commands = b.poster.getRelaunchData();
      const run = "piger-repeat-" + type + suffix;
      const edit = "piger-export-options" + suffix;
      assert.deepEqual(Object.keys(commands).sort(), [...Object.keys(keep), run, edit].sort());
      assert.ok(labels.get(run).includes(type.toUpperCase()) && labels.get(edit));
      assert.ok(commands[run].includes(type === "psd" ? "PSD" : "PSD + PNG"));
      assert.equal(commands[edit], "");
      assert.equal(commands["another-button"], "test");
    }
  }
});

test("customer window sizes, inspection and large previews are scoped and bounded", async t => {
  const b = scene(t);
  for (const height of [212, 384, 1, 9000, NaN])
    await b.send({ type: "piger-customer-resize", width: 1400, height });
  assert.deepEqual(b.sizes.slice(1), [[270, 212], [270, 384], [270, 150], [270, 760]]);
  const second = b.node("FRAME", "Story");
  second.appendChild(b.node("TEXT", "Visible"));
  b.poster.children[0].visible = false;
  b.page.selection = [b.poster, second];
  const ids = b.page.selection.map(n => n.id);
  const msg = { type: "request-piger-customer-preview", ids, count: 2, seq: 1, expanded: true };
  await b.send({ ...msg, ids: [ids[0], "bad"] });
  assert.equal(b.exports.length, 0);
  await b.send(msg);
  assert.equal(b.exports.length, 2);
  assert.equal(b.exports[0].options.constraint.value, 260);
  await b.send({ ...msg, type: "request-piger-customer-inspection" });
  assert.deepEqual(b.posts.at(-1), { type: "piger-customer-inspection", seq: 1, hidden: 1, text: 1, layers: 4 });
  b.page.selection = [b.poster];
  await b.send({ ...msg, ids: [b.poster.id], count: 1 });
  assert.equal(b.exports.at(-1).options.constraint.value, 416);
  await b.send({ type: "close-plugin" });
  assert.ok(b.flags.closed);
});
