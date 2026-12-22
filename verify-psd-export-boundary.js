#!/usr/bin/env node

const fs = require("fs");
const path = require("path");
const assert = require("node:assert/strict");
const vm = require("node:vm");

const root = __dirname;
const contractPath = path.join(root, "psd-export-boundary.contract.json");

function fail(message) {
  console.error(message);
  process.exit(1);
}

if (!fs.existsSync(contractPath)) {
  fail(`Missing PSD export boundary contract: ${contractPath}`);
}

const contract = JSON.parse(fs.readFileSync(contractPath, "utf8"));

function readRequiredFile(relativePath) {
  const absolutePath = path.join(root, relativePath);
  if (!fs.existsSync(absolutePath)) {
    fail(`Missing required file: ${relativePath}`);
  }
  return fs.readFileSync(absolutePath, "utf8");
}

function assertIncludes(content, fileLabel, expectedValues, valueLabel) {
  const missing = expectedValues.filter(value => !content.includes(value));
  if (missing.length === 0) {
    return;
  }

  const details = missing.map(value => `- Missing ${valueLabel}: ${value}`).join("\n");
  fail(`PSD export boundary verification failed for ${fileLabel}\n${details}`);
}

const sourceContent = readRequiredFile(contract.sourceFile);
const bundleContent = readRequiredFile(contract.bundleFile);
const buildScriptContent = readRequiredFile(contract.buildScript);

assertIncludes(sourceContent, contract.sourceFile, contract.requiredMarkers, "marker");
assertIncludes(bundleContent, contract.bundleFile, contract.requiredMarkers, "marker");
assertIncludes(
  sourceContent,
  contract.sourceFile,
  contract.requiredFunctions.map(name => `function ${name}(`),
  "function"
);
assertIncludes(
  bundleContent,
  contract.bundleFile,
  contract.requiredFunctions.map(name => `function ${name}(`),
  "function"
);
assertIncludes(sourceContent, contract.sourceFile, contract.requiredSnippets || [], "snippet");
assertIncludes(bundleContent, contract.bundleFile, contract.requiredSnippets || [], "snippet");
assertIncludes(buildScriptContent, contract.buildScript, [contract.sourceFile], "patch reference");
assertIncludes(buildScriptContent, contract.buildScript, ["verify-psd-export-boundary.js"], "verifier hook");

function readUiSection(source, startMarker, endMarker) {
  const start = source.indexOf(startMarker);
  const end = source.indexOf(endMarker, start + startMarker.length);
  assert(start >= 0 && end > start, `Missing PSD export code at ${startMarker}`);
  return source.slice(start, end);
}

async function verifyOriginalSmartObjectPngReuse() {
  const ui = readRequiredFile("ui.html");
  const sections = [
    readUiSection(ui, "function mh(", "function QS("),
    readUiSection(ui, "async function pigerBuildLayeredSmartObjectFile(", "async function pigerApplyContainerClipToBackground("),
    readUiSection(ui, "function Du(", "function Q1(")
  ];
  let decodeCount = 0;
  let encodeCount = 0;
  let layerId = 0;
  let failNextEncode = false;
  const noop = () => {};
  const { start, cancel, build } = vm.runInNewContext(
    ['let yn = null;', ...sections, '({ start: mh, cancel: Xi, build: pigerBuildRasterSmartObjectLayer })'].join("\n"),
    {
      Uint8Array, ArrayBuffer, Blob,
      nn: () => ({ exportPackageMode: "psd-only" }),
      pigerExportRasterFormat: () => null,
      Wo: () => ({}), Vo: noop, br: noop,
      tn: () => `layer-id-${++layerId}`, qo: name => name, wr: mode => mode,
      qi: -1, Zo: () => ({}), Wn: noop, Qt: noop,
      async createImageBitmap(blob) {
        decodeCount += 1;
        return { width: 2400, height: 1600, bytes: new Uint8Array(await blob.arrayBuffer()), close: noop };
      },
      it(width, height) {
        const canvas = { width, height };
        canvas.getContext = () => ({ drawImage: image => { canvas.bytes = image.bytes; } });
        return canvas;
      },
      async l1(canvas) {
        encodeCount += 1;
        if (failNextEncode) {
          failNextEncode = false;
          throw new Error("test PNG encode failure");
        }
        return canvas.bytes;
      }
    }
  );

  const node = {
    name: "Product", opacity: 1, visible: true, blendMode: "normal", x: 20, y: 40,
    smartObjectSourceImageHash: "image-1", smartObjectSourceMimeType: "image/jpeg",
    smartObjectSourceBytes: new Uint8Array([1, 2, 3])
  };
  start("bundle.zip", 2);
  const first = await build(node, { width: 800, height: 500 }, true);
  const second = await build({
    ...node, name: "Product mobile", x: 40, y: 80, smartObjectSourceBytes: node.smartObjectSourceBytes.slice()
  }, { width: 320, height: 400 }, true);

  assert.equal(decodeCount, 1);
  assert.equal(encodeCount, 1);
  assert.equal(first.linkedFiles[0].data, second.linkedFiles[0].data);
  assert.notEqual(first.linkedFiles[0].id, second.linkedFiles[0].id);
  assert.notEqual(first.linkedFiles[0].name, second.linkedFiles[0].name);
  assert.notEqual(first.layer.placedLayer.placed, second.layer.placedLayer.placed);
  assert.equal(second.layer.placedLayer.id, second.linkedFiles[0].id);
  assert.equal(second.layer.placedLayer.width, 2400);
  assert.equal(second.layer.placedLayer.height, 1600);
  assert.deepEqual(Array.from(second.layer.placedLayer.transform), [40, 80, 360, 80, 360, 480, 40, 480]);

  const different = { ...node, smartObjectSourceImageHash: "image-2", smartObjectSourceBytes: new Uint8Array([4, 5]) };
  failNextEncode = true;
  await assert.rejects(build(different, { width: 800, height: 500 }, true), /test PNG encode failure/);
  const retried = await build(different, { width: 800, height: 500 }, true);
  assert.deepEqual(Array.from(retried.linkedFiles[0].data), [4, 5]);
  assert.equal(encodeCount, 3);

  const legacy = { ...node, smartObjectSourceImageHash: undefined };
  await build(legacy, { width: 800, height: 500 }, true);
  assert.equal(encodeCount, 4, "An original with no image hash should still be converted");

  cancel(true);
  start("another.psd", 1);
  await build(node, { width: 800, height: 500 }, true);
  assert.equal(encodeCount, 5, "A new PSD export should use a new cache");
  cancel(true);
}

verifyOriginalSmartObjectPngReuse().then(
  () => console.log("PSD export boundary and original Smart Object PNG reuse verified."),
  error => fail(error.stack || error.message)
);
