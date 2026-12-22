#!/usr/bin/env node

const fs = require("fs");
const path = require("path");
const assert = require("node:assert/strict");
const vm = require("node:vm");

const root = __dirname;
const contractPath = path.join(root, "text-import-guard.contract.json");

function fail(message) {
  console.error(message);
  process.exit(1);
}

if (!fs.existsSync(contractPath)) {
  fail(`Missing text import guard contract: ${contractPath}`);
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
  fail(`Text import guard verification failed for ${fileLabel}\n${details}`);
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
assertIncludes(buildScriptContent, contract.buildScript, ["verify-text-import-guard.js"], "verifier hook");
assertIncludes(bundleContent, contract.bundleFile, [
  "return globalThis.__PIGER_RESOLVE_PSD_IMPORT_FONT__(style,availableFonts)"
], "PSD font resolver hook");

const context = { figma: { ui: { onmessage() {} } } };
vm.runInNewContext(sourceContent, context, { filename: contract.sourceFile });
const resolvePsdImportFont = context.__PIGER_RESOLVE_PSD_IMPORT_FONT__;
const nanum = { family: "나눔고딕", style: "Regular" };
const malgun = { family: "맑은 고딕", style: "Regular" };
const nanumEnglish = { family: "Nanum Gothic", style: "Regular" };
const nanumBold = { family: "나눔고딕", style: "Bold" };
const inter = { family: "Inter", style: "Regular" };

function assertFontMatch(family, style, photoshopName, fonts, expectedFont, exact) {
  const match = resolvePsdImportFont(
    { fontFamily: family, fontStyle: style, photoshopFontName: photoshopName },
    fonts.map(fontName => ({ fontName }))
  );
  assert.equal(match.fontName, expectedFont, `${family} ${style} resolved to ${match.fontName.family} ${match.fontName.style}`);
  assert.equal(match.exact, exact, `${family} ${style} exact match status`);
}

assertFontMatch(nanum.family, "Regular", "NanumGothic", [malgun, nanum], nanum, true);
assertFontMatch(nanum.family, "Regular", "NanumGothic", [nanum, malgun], nanum, true);
assertFontMatch(nanum.family.normalize("NFD"), "Regular", "NanumGothic", [malgun, nanum], nanum, true);
assertFontMatch(nanumEnglish.family, "Regular", "NanumGothic", [malgun, nanum], nanum, true);
assertFontMatch(nanumEnglish.family, "Regular", "NanumGothic", [nanum, nanumEnglish], nanumEnglish, true);
assertFontMatch(nanumEnglish.family, "Bold", "NanumGothicBold", [nanum, malgun, nanumBold], nanumBold, true);
assertFontMatch(nanum.family, "Regular", "NanumGothic", [malgun, inter], malgun, false);
assertFontMatch(malgun.family, "Regular", "MalgunGothic", [nanum, malgun], malgun, true);
assertFontMatch("Inter", "Regular", "Inter-Regular", [malgun, inter], inter, true);

console.log("Text import guard verified.");
