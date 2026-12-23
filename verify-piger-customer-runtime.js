"use strict";

// Exercise the actual packaged main on a local in-memory Figma scene.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { host, manifest } = require("./verify-piger-runtime.js");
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

test("all five manifest languages replace only their own relaunch commands on export", async t => {
  const b = scene(t);
  const labels = new Map(manifest.relaunchButtons.map(entry => [entry.command, entry.name]));
  assert.equal(labels.size, 15);
  const keep = { "another-button": "test" };
  b.poster.setRelaunchData(keep);
  for (const [locale, suffix] of [["ko", ""], ["en", "-en"], ["es", "-es"], ["ja", "-ja"], ["zh-CN", "-zh-cn"]]) {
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
