"use strict";

// The manifest loads one local HTML file. Keep the source modules readable and
// package their SVGs as unmodified, offline image resources with no CDN requests.
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const dir = path.join(__dirname, "piger-ui");
const ui = path.join(__dirname, "ui.html");
const read = (name) => fs.readFileSync(path.join(dir, name), "utf8").replace(/\r\n/g, "\n").trim();
const css = ["panel.css", "dialogs.css"].map(read).join("\n");
const handoff = read("handoff.js");
const js = ["strings.js", "panel.js", "dialogs.js"].map(read).join("\n");
// Parse in the same function scope used by the UI. Stop before writing an invalid bundle.
new vm.Script("(() => {\n" + js + "\n});", { filename: "piger-b-panel.js" });
new vm.Script(handoff, { filename: "piger-ui/handoff.js" });
const labels = vm.runInNewContext(read("strings.js") + "\npbLines", {}, { timeout: 1000 });
const ids = new Set();
for (const row of labels.split("\n")) {
  const [id, ...values] = row.split("|");
  if (
    !id ||
    ids.has(id) ||
    values.length !== 5 ||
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

insert("HANDOFF", "/* The B layout reads the live selection", handoff, true);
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
