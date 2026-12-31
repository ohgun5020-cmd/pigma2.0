"use strict";

// The manifest loads one local HTML file. Keep the source modules readable and
// package their SVGs as unmodified, offline image resources with no CDN requests.
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const dir = path.join(__dirname, "piger-ui");
const ui = path.join(__dirname, "ui.html");
const read = (name) => fs.readFileSync(path.join(dir, name), "utf8").replace(/\r\n/g, "\n").trim();
const iconLicense = read("LICENSE-lucide.txt");
if (iconLicense.includes("*/")) throw new Error("Invalid icon license comment");
const css = "/*\n" + iconLicense + "\n*/\n" +
  ["panel.css", "dialogs.css", "customer.css", "customer-commands.css", "webp-export.css", "graphics.css"].map(read).join("\n");
const handoff = ["variable-type.js", "handoff.js", "export-flow.js"].map(read).join("\n");
const scenes = JSON.parse(read("customer-motion.json"));
const js = "const pgToolMotion = " + JSON.stringify(scenes) + ";\n" + [
  "strings.js", "panel.js", "customer-media.js", "customer-motion.js", "customer-order.js", "customer-tools.js", "customer-views.js",
  "account-view.js", "customer.js", "webp-export.js", "graphics.js", "dialogs.js"
].map(read).join("\n");
// Parse in the same function scope used by the UI. Stop before writing an invalid bundle.
new vm.Script("(() => {\n" + js + "\n});", { filename: "piger-b-panel.js" });
new vm.Script(handoff, { filename: "piger-ui/handoff.js" });
const { labels, locales } = vm.runInNewContext(read("strings.js") + "\n;({labels:pbLines, locales:pbLocales})", {}, { timeout: 1000 });
if (new Set(locales).size !== locales.length) throw new Error("Duplicate PIGER locale");
const ids = new Set();
for (const row of labels.split("\n")) {
  const [id, ...values] = row.split("|");
  if (
    !id ||
    ids.has(id) ||
    values.length !== locales.length ||
    values.some((value) => !value.trim() || value.includes("{n}") !== values[0].includes("{n}"))
  ) {
    throw new Error("Invalid PIGER translations for " + id);
  }
  ids.add(id);
}
const iconDir = path.join(dir, "icons");
const icons = fs
  .readdirSync(iconDir)
  .filter((n) => n.endsWith(".svg"))
  .sort();
const iconNames = new Set(icons.map((file) => file.slice(0, -4)));
const tools = vm.runInNewContext(read("strings.js") + "\neditNames", {}, { timeout: 1000 });
const toolsInUI = Object.values(tools).filter(([, , group]) => group < 5);
if (toolsInUI.length !== 35 || Object.keys(scenes).length !== toolsInUI.length)
  throw new Error("Expected 35 PIGER customer tools");
for (const [key, icon] of toolsInUI) {
  const poses = scenes[key];
  if (!iconNames.has(icon) || !poses || poses.length !== 4 ||
      ["tile_", "row_", "find_"].some(prefix => !ids.has(prefix + key)))
    throw new Error("Missing tool data for " + key);
  for (const frame of poses) frame.forEach((v, i) => {
    const row = v || poses[0][i];
    if (!row || row[1] >= i || row[1] < -1 || row[9] && !iconNames.has(row[9]) ||
        row.slice(2, 6).some(x => !Number.isFinite(x)))
      throw new Error("Invalid motion track for " + key);
  });
}
for (const [, key] of css.matchAll(/var\(--pb-i-(\w+)\)/g)) {
  if (!iconNames.has(key)) throw new Error("Missing PIGER icon " + key);
}
const resources = icons
  .map((file) => {
    const bytes = fs.readFileSync(path.join(iconDir, file));
    if (!bytes.length || !/^[A-Za-z][A-Za-z0-9]*\.svg$/.test(file)) throw new Error(file);
    return (
      "  --pb-i-" + file.slice(0, -4) + ':url("data:image/svg+xml;base64,' + bytes.toString("base64") + '");'
    );
  })
  .join("\n");
if (!icons.length || /<\/script/i.test(js + handoff) || /<\/style/i.test(css))
  throw new Error("Invalid UI source");

const original = fs.readFileSync(ui, "utf8");
let result = original;
function insert(id, before, body, inScript = false) {
  const marker = (name) => (inScript ? "/* " + name + " */" : "<!-- " + name + " -->");
  const begin = marker("PIGER_B_" + id + "_BEGIN");
  const end = marker("PIGER_B_" + id + "_END");
  const block = [begin, body, end].join("\n");
  const start = result.indexOf(begin);
  if (start >= 0) {
    const last = result.indexOf(end, start);
    if (last < 0 || start !== result.lastIndexOf(begin)) throw new Error("Broken section " + id);
    result = result.slice(0, start) + block + result.slice(last + end.length);
  } else {
    const off = result.lastIndexOf(before);
    if (off < 0) throw new Error("Missing UI mount " + before);
    result = result.slice(0, off) + block + "\n" + result.slice(off);
  }
}

// Figma's Community UI is delivered from __html__. Keep the original script
// order, including the two boot fallbacks, without relying on sibling URLs.
for (const name of ["ai-design-chat-ui.js", "ai-color-extract-ui.js"]) {
  const source = fs.readFileSync(path.join(__dirname, name), "utf8").replace(/\r\n/g, "\n").trim();
  if (!source || /<\/script/i.test(source)) throw new Error("Invalid inline UI module " + name);
  new vm.Script(source, { filename: name });
  const marker = name.replace(/\.js$/, "").replace(/-/g, "_").toUpperCase();
  const external = '<script src="' + name + '"></script>';
  const first = !result.includes("<!-- PIGER_B_" + marker + "_BEGIN -->");
  if (result.split(external).length !== (first ? 2 : 1)) throw new Error("Unexpected UI mount for " + name);
  insert(marker, external, '<script data-piger-module="' + name + '">\n' + source + "\n</script>");
  if (first) result = result.replace("\n" + external, "");
}
if (/<script\b[^>]*\bsrc\s*=/i.test(result)) throw new Error("Unexpected external script in plugin UI");

// Reuse the local image exporter's UTF-8, uncompressed ZIP writer. The PSD
// export queue and the original-image download state stay independent.
const imageZip = "function buildZipBlob(sourceFiles) {";
if (result.split(imageZip).length !== 2) throw new Error("Missing or ambiguous image ZIP writer");
insert("IMAGE_ZIP", imageZip, "window.__PIGER_BUILD_IMAGE_ZIP__ = buildZipBlob;", true);

// Bind the acknowledgement to the bundle actually being assembled by the
// serial export queue, never to a later selection event or download history.
const startBundle = 'case"export-bundle-started":Xi(!0);';
const startHandoff = startBundle + "pigerHandoff.begin(e);";
if (result.split(startBundle).length !== 2) throw new Error("Missing or ambiguous export queue");
if (!result.includes(startHandoff)) result = result.replace(startBundle, startHandoff);
// Leave the exporter's single-file queue, fallback handling and ZIP writer in
// place. Install the same hooks on both a clean and a previously built UI.
for (const [old, current] of [
  ["fh=fh.then(()=>KS(t))", "fh=fh.then(()=>pigerDispatchExport(t))"],
  ["await sm(e.fileName,t)", "pigerProgress(\"pgSaving\",e);await sm(e.fileName,t)"],
  ["function Yi(e,t,n,r,i){let a=URL", "function Yi(e,t,n,r,i){if(D.exportCancelRequested)return;let a=URL"],
  ["function lm(e,t){pigerHandoff.finish(", "function lm(e,t){if(D.exportCancelRequested)return pigerCancelSave();pigerHandoff.finish("],
  ['n.builtFiles.length<n.rootCount&&qn({type:"request-next-export-root"})',
    '!e.pigerRequestedNext&&n.builtFiles.length<n.rootCount&&qn({type:"request-next-export-root"})'],
  ["for(let[g,v]of p.entries()){let m=()=>{pigerHandoff.trace",
    "for(let[g,v]of p.entries()){pigerWarmLayerPreviews(p,g);let m=()=>{pigerHandoff.trace"],
]) {
  if (!result.includes(current)) result = result.replace(old, current);
  if (result.split(current).length !== 2) throw new Error("Unexpected export path " + old);
}
// On first launch Edit is an inactive native tab. Let its shortcut controller
// prepare pins for the customer home without making any hidden command visible.
const hiddenPin = "return hiddenAncestor instanceof HTMLElement && hiddenAncestor.id !== shortcutsId;";
const homePin = "if (hiddenAncestor?.id === \"viewAi\" && hiddenAncestor.hidden && " +
  "!hiddenAncestor.matches(\"[inert],[aria-hidden='true']\") && document.documentElement.hasAttribute(\"data-piger-customer\")) return false;";
if (result.split(hiddenPin).length !== 2) throw new Error("Missing native shortcut visibility check");
if (!result.includes(homePin)) result = result.replace(hiddenPin, homePin + "\n                  " + hiddenPin);

// Only the top-level writer owns document text resources. Smart-object
// documents are independent and retain the per-layer representation.
for (const [hook, patched] of [
  ["T.text=pigerAssignEditableTextIndex(g1(v)),", "T.text=pigerAssignEditableTextIndex(g1(v)),T.text.pigerInkCenter=v.text.pigerInkCenter,"],
  ["let u=(0,Lh.writePsdUint8Array)(i,{", "pigerAttachVariableType(i);let u=(0,Lh.writePsdUint8Array)(i,{"],
]) {
  if (result.split(hook).length !== 2) throw new Error("Unexpected PSD text hook " + hook);
  if (!result.includes(patched)) result = result.replace(hook, patched);
}

// The early importer and the late dialog localizer both need the same catalog.
const portuguese = read("pt-br.js");
const phrases = {
  ...JSON.parse(read("pt-br-notifications.json")),
  ...JSON.parse(read("pt-br-phrases.json")),
};
const localeSource = '(() => {\n"use strict";\n' + portuguese +
  '\nwindow.__PIGER_PT_BR__ = createPigerPortuguese(' + JSON.stringify(phrases).replace(/</g, "\\u003c") +
  ');\n})();';
new vm.Script(localeSource, { filename: "piger-ui/pt-br.js" });
insert("PT_BR", "  </head>", '<script id="piger-pt-br">\n' + localeSource + '\n</script>');
insert("HANDOFF", "/* The B layout reads the live selection", handoff, true);
insert("PIN_ORDER", "function togglePinnedId(id) {", read("pin-order.js"), true);
insert(
  "STYLE",
  "  </head>",
  '<style id="piger-b-theme">\n:root {\n' + resources + "\n}\n" + css + "\n</style>",
);
insert(
  "PANEL",
  "  </body>",
  '<script id="piger-b-panel">\nwindow.addEventListener("DOMContentLoaded", () => {\n"use strict";\n' +
    js +
    "\n}, { once:true });\n</script>",
);
if (process.argv.includes("--check")) {
  if (result.replace(/\r\n/g, "\n") !== original.replace(/\r\n/g, "\n"))
    throw new Error("Run node sync-piger-ui.js to package the UI");
} else if (result !== original) {
  fs.writeFileSync(ui, result, "utf8");
}
console.log("PIGER B UI ready (" + icons.length + " bundled SVG resources)");
