"use strict";
const assert = require("node:assert/strict");
const { test } = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { host, manifest, uiSource } = require("./verify-piger-runtime.js");

const read = name => fs.readFileSync(path.join(__dirname, name), "utf8").replaceAll("\r\n", "\n");
const cases = [
  ["모델", "여러 줄\n셀 안의 문장"],
  ["Model", 'Space, quotes "here" and a tab\tend'],
  ["Producto", "Tamaño • 30 × 40 cm"],
  ["製品", "ペアでステレオ再生"],
  ["产品", "双声道扬声器"],
  ["Produto", "Conexão estéreo"],
];
const bands = [
  { side: "out", hex: "#121e48", width: 3 },
  { side: "in", hex: "#1e8058", width: 2 },
  { side: "out", hex: "#ffffff", width: 5 },
  { side: "in", hex: "#8653bb", width: 4 },
  { side: "out", hex: "#df372d", width: 7 },
];
function fixture(t, config = {}) {
  const b = host(config);
  t.after(b.dispose);
  let session = 0, kind;
  const call = async (action, spec) => {
    await b.send({ type: "request-piger-graphics", session, kind, action, spec });
    return b.posts.filter(q => q.type === "piger-graphics" && q.session === session).at(-1);
  };
  b.open = key => { kind = key; session++; return call("open"); };
  b.apply = spec => call("create", spec);
  return b;
}

test("graphics: shipped bundles include the exact modules and spreadsheet data round trips", () => {
  const main = read(manifest.main);
  for (const name of ["piger-graphics.js", "piger-webp-export.js"])
    assert.ok(main.includes(read(name).trim()), "rebuild " + name);
  const source = read("piger-ui/graphics.js");
  assert.ok(uiSource.replaceAll("\r\n", "\n").includes(source.trim()));
  const { parse, write } = vm.runInNewContext(source +
    "\n;({parse:readPigerSheet,write:writePigerSheet})", {}, { timeout: 1000 });
  assert.deepEqual(structuredClone(parse(write(cases))), cases);
  const headers = [["Heading\nwith newline", "Quoted\tfield"], ["", "x"]];
  assert.deepEqual(structuredClone(parse(write(headers))), headers);
  assert.deepEqual(structuredClone(parse('\uFEFFid,description\r\n1,"x,y"\r\n2,"a""b"\r\n')),
    [["id", "description"], ["1", "x,y"], ["2", 'a"b']]);
  assert.deepEqual(structuredClone(parse("a;b\nx;0,2")), [["a","b"],["x","0,2"]]);
  for (const invalid of ["", "a\tb", "a\nb", "a\tb\n1", "a\t\n1\tb", 'a,b\n1,"abc',
    "a,b\n" + "s".repeat(2001) + ",1", "a,b\n" + "1,2\n".repeat(51),
    "a,b,c,d,e,f,g,h,i\n1,2,3,4,5,6,7,8,9"]) assert.equal(parse(invalid), null);
});

test("graphics: read back side-specific band deltas, colors, order, rotation and source preservation", async t => {
  const b = fixture(t);
  for (const type of ["RECTANGLE", "ELLIPSE", "STAR", "POLYGON", "VECTOR", "TEXT", "FRAME"]) {
    const src = b.node(type, "Artwork-" + type, 180, 115);
    b.page.appendChild(src);
    src.absoluteTransform = [[0, -1, 53], [1, 0, -45]];
    if (type === "TEXT") {
      src.characters = "Sale! 할인";
      const clone = src.clone.bind(src);
      src.clone = () => Object.assign(clone(), { characters: src.characters });
    }
    const before = JSON.stringify([src.name, src.strokes, src.fills, src.absoluteTransform]);
    b.page.selection = [src];
    const { info } = await b.open("borders");
    const result = await b.apply({ sourceId: info.sourceId, bands, fill: "#144FBE" });
    assert.equal(result.created, 1, JSON.stringify(result));
    const root = b.page.selection[0];
    assert.deepEqual([root.width, root.height], [145, 210]);
    assert.deepEqual(root.children.map(n => n.getPluginData("pigerGraphics")),
      ["edge-4", "edge-2", "edge-0", "face", "edge-3", "edge-1"]);
    assert.deepEqual(root.children.map(n => n.strokeWeight), [15, 8, 3, 0, 6, 2]);
    assert.equal(root.children[0].strokeAlign, "OUTSIDE");
    assert.equal(root.children[4].strokeAlign, "INSIDE");
    const reopen = (await b.open("borders")).info;
    assert.deepEqual(reopen.bands, bands);
    assert.equal(reopen.fill, "#144fbe");
    assert.equal(JSON.stringify([src.name, src.strokes, src.fills, src.absoluteTransform]), before);
    assert.equal(src.parent, b.page);
    root.children[0].strokeWeight = 17;
    const altered = (await b.open("borders")).info;
    assert.equal(altered.bands[4].width, 9, "reconstruct from edited cumulative weight");
  }
});

test("graphics: read edited tables from either view, detect divergence and keep all input values", async t => {
  const b = fixture(t);
  const rows = [["Item", "Details"], ...cases];
  const opt = { rows, mode: "both", desktop: 880, mobile: 360, dark: true };
  await b.open("responsiveTable");
  assert.equal((await b.apply(opt)).created, 2);
  const [pc, mobile] = b.page.selection;
  assert.deepEqual([pc.width, mobile.width, mobile.x - pc.x - pc.width], [880, 360, 48]);
  for (const node of [pc, mobile]) {
    assert.equal(node.layoutMode, "VERTICAL");
    assert.equal(node.layoutSizingVertical, "HUG");
    assert.ok(node.children.every(row => row.layoutSizingHorizontal === "FILL"));
    assert.ok(node.findAll(child => child.type === "TEXT").every(n => n.textAutoResize === "HEIGHT"));
    b.page.selection = [node];
    assert.deepEqual((await b.open("responsiveTable")).info.rows, rows);
  }
  b.page.selection = [pc, mobile];
  assert.equal((await b.open("responsiveTable")).info.dark, true);
  mobile.children[0].children[1].children[1].characters = "Local change";
  assert.ok((await b.open("responsiveTable")).info.conflict);
  pc.children[1].children[1].characters = "Local change";
  assert.equal((await b.open("responsiveTable")).info.rows[1][1], "Local change");
});

test("graphics: invalid input, selection races and failed writes do not leave partial nodes", async t => {
  const b = fixture(t);
  const original = b.page.children.slice();
  const spec = { rows: [["One","Two"],["1","2"]], mode: "both", desktop: 960, mobile: 375, dark: false };
  const sourceId = b.poster.id;
  await b.open("borders");
  for (const bad of [[], [...bands, bands[0]], [{ ...bands[0], width: -1 }],
    [{ ...bands[0], width: NaN }], [{ ...bands[0], hex: "url(#x)" }]]) {
    const result = await b.apply({ sourceId, bands: bad });
    assert.equal(result.error, "borderValue");
  }
  assert.equal((await b.apply({ sourceId: "42:99", bands })).error, "pgChanged");
  b.poster.locked = true;
  assert.equal((await b.open("borders")).info.error, "borderPick");
  b.poster.locked = false;
  await b.open("responsiveTable");
  assert.equal((await b.apply({ ...spec, rows: [["a", "b"], ["1"]] })).error, "tableInvalid");
  assert.equal((await b.apply({ ...spec, mobile: 239 })).error, "tableSize");
  assert.equal((await b.apply({ ...spec, desktop: 4097 })).error, "tableSize");
  b.api.loadFontAsync = async () => { throw new Error("fixture missing font"); };
  assert.equal((await b.apply(spec)).error, "graphicFont");
  let release;
  b.api.loadFontAsync = () => new Promise(r => { release = r; });
  const pending = b.apply(spec);
  assert.equal((await b.apply(spec)).error, "graphicBusy");
  b.page.selection = [];
  b.api.loadFontAsync = async () => {};
  release();
  assert.equal((await pending).error, "pgChanged");
  await b.open("responsiveTable");
  const text = b.api.createText;
  let count = 0;
  b.api.createText = () => {
    if (++count === 6) throw new Error("fixture write failure halfway through cards");
    return text();
  };
  assert.equal((await b.apply(spec)).error, "graphicError");
  assert.deepEqual(b.page.children, original);
  assert.deepEqual(b.page.selection, []);
  assert.ok(b.created.length && b.created.every(n => n.removed));
  assert.deepEqual(b.errors, []);
});

test("graphics: a newly inserted image is resolved before export, a stale one is never drawn", async t => {
  const b = fixture(t);
  const layer = b.poster;
  layer.fills = [{ type: "IMAGE", imageHash: "abc" }];
  let ready, requests = 0;
  b.api.getImageByHash = h => {
    assert.equal(h, "abc");
    requests++;
    return { getSizeAsync: () => new Promise(resolve => { ready = resolve; }) };
  };
  const ask = (action, seq) => b.send({ type: "request-piger-webp", session: 8, action, seq, index: 0, scale: 1 });
  await ask("open", 1);
  const first = ask("render", 2);
  assert.equal(b.exports.length, 0);
  b.page.selection = [];
  b.fire("selectionchange");
  ready({ width: 81, height: 81 });
  await first;
  assert.equal(b.posts.filter(p => p.type === "piger-webp" && p.bytes).length, 0);
  b.page.selection = [layer];
  await ask("open", 3);
  await ask("render", 4);
  assert.equal(requests, 1, "use an already resolved paint");
  assert.ok(b.posts.find(p => p.type === "piger-webp" && p.seq === 4 && p.bytes));
  layer.fills = [{type:"IMAGE", imageHash:"missing"}];
  b.api.getImageByHash = () => null;
  await ask("render", 5);
  assert.equal(b.posts.find(p => p.type === "piger-webp" && p.seq === 5).error, "webpUnavailable");
});
