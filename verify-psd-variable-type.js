"use strict";

// Test the same encoder that is embedded in the Community UI. The independent
// reader tests and Photoshop checks exercise the binary container separately.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");
const path = require("node:path");
const source = fs.readFileSync(path.join(__dirname, "piger-ui", "variable-type.js"), "utf8");
function encoder(encode = btoa) {
  return vm.runInNewContext(source + "\npigerAttachVariableType", { btoa: encode });
}
function box(name, text, index, size = 16, ink, top = 0) {
  const style = { font: { name, synthetic: 0, type: 0 }, fontSize: size, tracking: -20, autoLeading: true,
    fillColor: { r: 255, g: 255, b: 255, a: 255 } };
  return { text: { index, text, style, styleRuns: [{ style: structuredClone(style), length: text.length }],
    paragraphStyle: { justification: "center" }, paragraphStyleRuns: [{ length: text.length }],
    transform: [1, 0, 0, 1, 10, top], shapeType: "box", boxBounds: [0, 0, 169.5, 135],
    orientation: "horizontal", pigerInkCenter: ink } };
}
test("variable faces preserve design coordinates, story order and the measured ink center", () => {
  const caps = box("Inter-Bold", "POSTER", 0, 100, 173.65, 123);
  const label = box("NotoSansKR-Medium", "변환하기", 1, 12, 182.49, 176.3);
  const second = box("Inter-Bold", "MORE", 2);
  const doc = { children: [label, { children: [caps, second] }] };
  assert.equal(encoder()(doc), true);
  const raw = atob(doc.engineData);
  assert.equal(raw.match(/\/CoolTypeFont/g).length, 2);
  assert.equal(raw.match(/\/4 \[ 917504 45875200 \]/g).length, 1);
  assert.equal(raw.match(/\/1 4 \/2 1 \/4 \[ 32768000 \]/g).length, 1);
  assert.ok(raw.indexOf("\0P\0O\0S\0T\0E\0R\0\r") < raw.indexOf("\0M\0O\0R\0E\0\r"));
  assert.equal(caps.text.style.baselineShift, -14.27);
  assert.equal(label.text.style.baselineShift, -1.79);
  for (const layer of [caps, label, second]) {
    assert.equal(layer.text.style.font.type, 1);
    assert.deepEqual(layer.text.style, layer.text.styleRuns[0].style);
    assert.ok(!Object.hasOwn(layer, "engineData"));
  }
  assert.equal(encoder()(doc), false);
});
test("engine text escapes individual UTF-16BE bytes and counts the final carriage return", () => {
  const s = "한()\\\u2800😺";
  const doc = { children: [box("NotoSansKR-Regular", s, 0)] };
  assert.equal(encoder()(doc), true);
  const payload = atob(doc.engineData).split("/8 << /0 [").at(-1);
  const escaped = [...Buffer.from(s + "\r", "utf16le").swap16()].map(v =>
    ([40, 41, 92].includes(v) ? "\\" : "") + String.fromCharCode(v)).join("");
  assert.ok(payload.includes("(\xfe\xff" + escaped + ")"));
  assert.equal(payload.match(new RegExp("/1 " + (s.length + 1) + " >> \\] >>", "g")).length, 2);
});
test("unsupported layouts keep all legacy TySh records intact and never get partial Txt2", () => {
  for (const update of [
    t => t.index = 0, t => t.index = 2, t => t.shapeType = "point", t => t.text = "A\rB",
    t => t.text = "A\ud812B", t => t.styleRuns[0].style.font.name = "Inter-Unknown",
    t => t.styleRuns[0].style.font.name = "Pretendard-Regular", t => t.boxBounds[2] = 0,
    t => t.styleRuns[0].style.fontSize = NaN, t => t.styleRuns[0].style.underline = true,
    t => t.styleRuns.push(t.styleRuns[0]), t => t.paragraphStyleRuns[0].length++,
    t => t.paragraphStyle.justification = "justify-all", t => t.orientation = "vertical",
  ]) {
    const doc = { children: [box("Inter-Bold", "ONE", 0), box("Inter-Light", "TWO", 1)] };
    update(doc.children[1].text);
    const saved = structuredClone(doc);
    assert.equal(encoder()(doc), false);
    assert.deepEqual(doc, saved);
  }
  const doc = { children: [box("Inter-Medium", "OPEN", 0)] };
  const saved = structuredClone(doc);
  assert.equal(encoder(() => { throw Error("no base64"); })(doc), false);
  assert.deepEqual(doc, saved);
});
