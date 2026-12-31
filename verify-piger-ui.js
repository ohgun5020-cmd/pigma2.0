"use strict";
// Offline end-to-end checks for the manifest UI, its real controllers and the actual runtime.
// The in-memory host supplies scene objects and local browser fixtures supply account state.
const assert = require("node:assert/strict");
const { test, before, after } = require("node:test");
const fs = require("node:fs");
const { inflateRawSync, crc32 } = require("node:zlib");
const { host, uiSource } = require("./verify-piger-runtime.js");

const pw = require(process.env.PW_CORE || "playwright-core");

async function connect(browser, { lang = "ko", role = "pro", dark = false, quotaLeft, hostOptions, legacy = false, duringLogin, viewService } = {}) {
  const b = host(hostOptions);
  const [width, height] = b.sizes[0];
  assert.deepEqual([width, height], [270, 560]);
  const page = await browser.newPage({
    viewport: { width, height },
    offline: true,
    locale: lang,
    acceptDownloads: true,
  });
  const errors = b.errors,
    downloads = [],
    calls = [],
    sent = [],
    failed = [];
  page.setDefaultTimeout(5500);
  let active = true;
  page.on("pageerror", (err) => errors.push(err.message));
  page.on("download", (file) => downloads.push(file));
  page.on("console", (msg) => {
    if (
      msg.type() === "error" &&
      !/(Failed to load resource|ERR_INTERNET_DISCONNECTED|net::ERR)/i.test(msg.text())
    )
      failed.push(msg.text().slice(0, 195));
  });
  b.storage.set("piger:web-auth:v1", {
    serverUrl: "https://pigerplugin.com",
    // A paused guest request exercises an expired session, not a fresh install.
    accessToken: role === "guest" && !duringLogin ? "" : "offline-test-no-real-credentials",
  });
  const adminAddress = uiSource.match(/const OWNER_ADMIN_EMAIL = "([^"]+)"/)[1];
  const testDomain = "https://piger.test.invalid";
  let first = true,
    queue = Promise.resolve();
  const deliver = (m) => {
    // The original B regression suite also covers opening a newer UI with an
    // older host. Only the new layout handshake is absent in that fixture.
    if (legacy && m.type === "piger-customer-state") return queue;
    queue = queue
      .then(async () => {
        if (active && !page.isClosed())
          await page.evaluate((msg) => window.frames[0].postMessage({ pluginMessage: msg }, "*"), m);
      })
      .catch((e) => {
        if (active) errors.push("Host posting: " + e.message.slice(0, 96));
      });
    return queue;
  };
  await page.exposeFunction("__pigerSendTest", async (m) => {
    if (first) {
      first = false;
      b.flags.deliver = deliver;
      for (const p of b.posts) deliver(p);
    }
    if (!active) return;
    sent.push(m);
    try {
      const sizes = b.sizes.length;
      await b.send(m);
      if (active && !page.isClosed() && b.sizes.length > sizes && !legacy) {
        const [width, height] = b.sizes.at(-1);
        await page.setViewportSize({ width, height });
      }
    } catch (e) {
      errors.push(m.type + " " + e.message);
    }
  });
  if (viewService) await page.exposeFunction("__viewFixture", viewService);
  await page.addInitScript(
    ({ role, adminAddress, dark, quotaLeft, pauseLogin }) => {
      if (window === parent) return;
      window.__localRequests = [];
      // Test-only route probe, before any document capture handlers. When not
      // measuring all tool routes every native click runs normally.
      window.addEventListener("click", event => {
        if (!window.__routeProbe) return;
        const target = event.target.closest("button.ai-correction-action[id]");
        if (!target) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        window.__routeProbe.push(target.id);
      }, true);
      window.__role = role;
      window.fetch = async (url, options = {}) => {
        const route = String(url)
          .split("?")[0]
          .replace(/^https?:\/\/[^/]+/, "");
        window.__localRequests.push(route);
        const plan = window.__role;
        const limit = plan === "free" ? 5 : 50;
        const used =
          quotaLeft !== undefined ? limit - quotaLeft : plan === "admin" ? 87 : plan === "free" ? 1 : 8;
        const usage = {
          used,
          usedCount: used,
          count: used,
          limit,
          remaining: limit - used,
          unlimited: plan === "admin",
          plan,
          period: plan === "free" ? "lifetime" : "month",
        };
        const user = {
          plan,
          email: plan === "admin" ? adminAddress : "tester@example.com",
          // Production sessions supply a creation date and email without an id.
          createdAt: "2026-07-01T10:00:00.000Z",
          psdUsage: usage,
        };
        const isSession = route === "/api/plugin/session";
        if (isSession && pauseLogin) {
          pauseLogin = false;
          await new Promise(resolve => { window.__continueLogin = resolve; });
        }
        if (window.__viewFixture && isSession && plan === "admin") {
          user.isAdmin = true;
          user.pluginView = await window.__viewFixture(null);
        }
        if (window.__viewFixture && route === "/api/plugin/view") {
          const payload = await window.__viewFixture({
            method: options.method, authorized: options.headers?.Authorization?.startsWith("Bearer "),
            keepalive: options.keepalive, body: JSON.parse(options.body)
          });
          return Response.json(payload, { status: payload.ok ? 200 : 503 });
        }
        const isUsage = route.startsWith("/api/plugin/psd-usage");
        if (isUsage && plan === "guest") return Response.json({ authenticated: false }, { status: 401 });
        const json = isSession
          ? {
              authenticated: plan !== "guest",
              user,
              psdUsage: usage,
              entitlement: { tier: plan === "admin" ? 3 : plan === "pro" ? 2 : plan === "basic" ? 1 : 0 },
            }
          : isUsage
            ? { ok: true, usage }
            : { ok: false };
        return new Response(JSON.stringify(json), {
          status: isSession || isUsage ? 200 : 503,
          headers: { "Content-Type": "application/json" },
        });
      };
      if (dark)
        document.addEventListener(
          "DOMContentLoaded",
          () => document.documentElement.classList.add("figma-dark"),
          { once: true },
        );
    },
    { role, adminAddress, dark, quotaLeft, pauseLogin: !!duringLogin },
  );
  const parentDoc =
    '<!doctype html><title>Offline PIGER</title><body style="margin:0"><script>window.addEventListener("message",event=>{if(event.data?.pluginMessage)window.__pigerSendTest(event.data.pluginMessage)})</script><iframe title="PIGER" name="plugin" style="border:0;display:block;width:100vw;height:100vh" src="/ui.html"></iframe></body>';
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.origin === testDomain) {
      if (url.pathname === "/")
        return route.fulfill({ contentType: "text/html; charset=utf-8", body: parentDoc });
      if (url.pathname === "/ui.html")
        return route.fulfill({ contentType: "text/html; charset=utf-8", body: uiSource });
      // The published iframe receives only manifest.ui. A request for a sibling
      // script must fail the offline suite, even if the source checkout has it.
    }
    calls.push(url.origin + url.pathname);
    return route.abort();
  });
  await page.goto(testDomain + "/", { waitUntil: "load" });
  const frame = page.frame({ name: "plugin" });
  const $ = (selector) => frame.locator(selector).first();
  const wait = (n = 100) => page.waitForTimeout(n);
  const click = async (selector) => {
    await $(selector).click({ timeout: 2300 });
    await wait(90);
  };
  const tab = async (id) => {
    await click("#tab" + id);
  };
  const clean = async () => {
    active = false;
    b.dispose();
    await page.close();
  };
  const choose = async (entries) => {
    b.page.selection = entries;
    b.fire("selectionchange");
    await wait(430);
  };
  await $("main.app[data-pb-ready]").waitFor({ state: "attached", timeout: 3400 });
  if (duringLogin) {
    await frame.waitForFunction(() => !!window.__continueLogin);
    try {
      await duringLogin({ frame, $, page });
    } finally {
      await frame.evaluate(() => window.__continueLogin());
    }
  }
  if (role !== "guest")
    await frame.waitForFunction((role) => document.documentElement.dataset.pigerWebPlan === role, role);
  await frame.waitForFunction((lang) => document.documentElement.lang === lang, lang);
  await wait(300);
  return {
    b,
    page,
    frame,
    $,
    click,
    wait,
    tab,
    choose,
    deliver,
    errors,
    downloads,
    calls,
    sent,
    clean,
    failed,
  };
}

let browser;
before(async () => {
  browser = await pw.chromium.launch({ headless: true, executablePath: process.env.PIGER_BROWSER || undefined });
});
after(async () => {
  await browser?.close();
});
function check(config, work) {
  return checkLayout({ legacy: !["admin", "guest"].includes(config.role), ...config }, work);
}
async function checkLayout(config, work) {
  const env = await connect(browser, config);
  try {
    await work(env);
    await env.wait(90);
    assert.deepEqual(env.errors, [], "UI and runtime exceptions");
    assert.deepEqual(env.failed, [], "Unexpected console errors");
    assert.deepEqual(env.calls, [], "Unexpected external requests");
    assert.deepEqual(env.b.links, [], "Unexpected links opened");
  } finally {
    await env.clean();
  }
}
function readPsd(bytes, width, height) {
  assert.equal(bytes.subarray(0, 4).toString(), "8BPS");
  assert.equal(bytes.readUInt16BE(4), 1);
  assert.deepEqual([bytes.readUInt32BE(18), bytes.readUInt32BE(14)], [width, height]);
  assert.ok(bytes.length > 40);
}
// Inspect the additional info in PSD v1 layer records only. A document-wide
// Txt2 resource is allowed outside this section, including on imported PSDs.
function editableLayerCount(bytes) {
  const size = (at) => bytes.readUInt32BE(at);
  let offset = 26;
  for (let i = 0; i < 2; i++) offset += 4 + size(offset); // color mode, image resources
  assert.ok(size(offset) && size(offset + 4), "missing PSD layer info");
  const layers = Math.abs(bytes.readInt16BE(offset + 8));
  offset += 10;
  let count = 0;
  for (let i = 0; i < layers; i++) {
    const channels = bytes.readUInt16BE(offset + 16);
    offset += 18 + 6 * channels + 12; // rectangle, channels, blend and flags
    const end = offset + 4 + size(offset);
    offset += 4;
    for (let j = 0; j < 2; j++) offset += 4 + size(offset); // mask, blend ranges
    offset += Math.ceil((bytes[offset] + 1) / 4) * 4; // Pascal name
    while (offset + 12 <= end) {
      assert.equal(bytes.toString("ascii", offset, offset + 4), "8BIM");
      const key = bytes.toString("ascii", offset + 4, offset + 8);
      const length = size(offset + 8);
      assert.notEqual(key, "Txt2", "Photoshop rejects document text data on individual layers");
      if (key === "TySh") {
        assert.ok(bytes.subarray(offset + 12, offset + 12 + length).includes("EngineData"));
        count++;
      }
      offset += 12 + length + (length % 2);
    }
    assert.equal(offset, end);
  }
  return count;
}
// Verify every member against the directory and CRC before inspecting its bytes.
function readArchive(bytes) {
  const end = bytes.lastIndexOf(Buffer.from("504b0506", "hex"));
  assert.ok(end >= 0);
  let off = bytes.readUInt32LE(end + 16);
  const files = new Map();
  for (let i = 0; i < bytes.readUInt16LE(end + 10); i++) {
    assert.equal(bytes.readUInt32LE(off), 0x02014b50);
    const method = bytes.readUInt16LE(off + 10);
    const size = bytes.readUInt32LE(off + 20);
    const nameLen = bytes.readUInt16LE(off + 28);
    const name = bytes.toString("utf8", off + 46, off + 46 + nameLen);
    const header = bytes.readUInt32LE(off + 42);
    assert.equal(bytes.readUInt32LE(header), 0x04034b50);
    const start = header + 30 + bytes.readUInt16LE(header + 26) + bytes.readUInt16LE(header + 28);
    const data = bytes.subarray(start, start + size);
    assert.ok(method === 0 || method === 8);
    const unpacked = method === 8 ? inflateRawSync(data) : data;
    assert.equal(unpacked.length, bytes.readUInt32LE(off + 24));
    assert.equal(crc32(unpacked), bytes.readUInt32LE(off + 16));
    assert.ok(!files.has(name));
    files.set(name, unpacked);
    off += 46 + nameLen + bytes.readUInt16LE(off + 30) + bytes.readUInt16LE(off + 32);
  }
  assert.equal(off, end);
  return files;
}
async function save(env, kind, link = "#exportButton") {
  const { page, click, $, frame } = env;
  const [download] = await Promise.all([page.waitForEvent("download", { timeout: 12000 }), click(link)]);
  assert.ok(
    download
      .suggestedFilename()
      .toLowerCase()
      .endsWith("." + kind),
  );
  await $(".pb-finished .pb-output").waitFor();
  assert.equal(await $(".pb-output-name").textContent(), download.suggestedFilename());
  assert.equal(await $("#downloadLink").getAttribute("download"), download.suggestedFilename());
  assert.equal(await $(".pb-statline").isVisible(), false);
  const receipt = await $("#downloadCopy").evaluate((n) => [
    n.clientWidth,
    n.clientHeight,
    n.dataset.pbLabel,
  ]);
  assert.ok(receipt[0] > 170 && receipt[1] < 60 && receipt[2], JSON.stringify(receipt));
  if (await frame.evaluate(() => document.documentElement.lang !== "ko"))
    assert.doesNotMatch(receipt[2], /[가-힣]/);
  const action = await $("#downloadLink").boundingBox();
  assert.ok(action.y >= 0 && action.y + action.height < 520);
  return fs.readFileSync(await download.path());
}
async function fileInput(env, files, expected) {
  await env.$("#importPsdInput").setInputFiles(files);
  await env.frame.waitForFunction((expected) => {
    const a = window.__PIGER_IMPORT_DISPATCHER__.state.analysis;
    return (
      !a.pendingValidation &&
      a.status === expected &&
      document.getElementById("importActionButton").disabled === (expected !== "ready")
    );
  }, expected);
  await env.wait(110);
}

test("create and save a PSD, then reimport the layered document", () =>
  check({ role: "free", lang: "es", dark: true }, async (env) => {
    const { b, frame, $, tab, click, choose, wait } = env;
    await $("#viewMain img.pb-thumbnail-image").waitFor();
    assert.equal(await $(".pb-name").textContent(), "01 / Poster");
    assert.deepEqual(await frame.locator(".pb-figure").allTextContents(), ["2", "0", "1"]);
    assert.equal(await $(".pb-bundle-note").isVisible(), false);
    const psd = await save(env, "psd");
    assert.equal(await $(".pb-review").isVisible(), false);
    readPsd(psd, 96, 120);
    assert.deepEqual(await save(env, "psd", "#downloadLink"), psd);
    assert.equal(b.requests.filter((t) => t === "request-export").length, 1);
    await click(".pb-result-back");
    assert.ok(await $("#exportButton").isEnabled());
    await tab("Import");
    await fileInput(
      env,
      { name: "Loop_01.psd", mimeType: "image/vnd.adobe.photoshop", buffer: psd },
      "ready",
    );
    await click("#importActionButton");
    await frame.waitForFunction(
      () => document.querySelector(".pb-import-run > .pb-footnote").dataset.pbCopy === "imported",
    );
    assert.ok(b.posts.some((m) => m.type === "import-finished"));
    assert.ok(
      b.created.some((n) => n.type === "FRAME" && n.name === "Loop_01" && n.width === 96 && n.height === 120),
    );
    assert.ok(
      b.created.some(
        (n) => n.name === "Green" && n.width === 48 && n.height === 50 && n.type === "RECTANGLE",
      ),
    );
    await tab("Main");
    await choose([]);
    assert.ok(await $("#exportButton").isDisabled());
    assert.ok(await $("#viewMain .pb-empty").isVisible());
    await choose([b.poster]);
    await wait(130);
    assert.ok(await $("#exportButton").isEnabled());
  }));
test("two frames use a count, preserve native switches, and generate valid PNG and JPG bundles", () =>
  check({ role: "free", lang: "en" }, async (env) => {
    const { b, $, frame, click, choose, sent } = env;
    const story = b.node("FRAME", "02 / Story", 90, 160);
    b.page.appendChild(story);
    await choose([b.poster, story]);
    assert.match(await $(".pb-name").textContent(), /2 frames/i);
    assert.equal(await $("#viewMain img.pb-thumbnail-image").isVisible(), false);
    await click(".selection-overview-fold summary");
    assert.deepEqual(await frame.locator(".pb-root-name").allTextContents(), ["01 / Poster", "02 / Story"]);
    await click(".selection-overview-fold summary");
    const confirmed = b.posts.filter((m) => m.type === "selection-state" && m.state.selectionCount === 2).at(-1);
    assert.ok(confirmed);
    await env.deliver({ ...confirmed, state: { ...confirmed.state, analysisPending: true } });
    await env.wait();
    assert.equal(await $(".pb-bundle-note").textContent(), "PSD × 2 → ZIP × 1");
    await env.deliver(confirmed);
    await env.wait();
    const separate = readArchive(await save(env, "zip"));
    assert.equal(separate.size, 2);
    readPsd(separate.get("01   Poster.psd"), 96, 120);
    readPsd(separate.get("02   Story.psd"), 90, 160);
    await click(".pb-result-back");
    await click(".pb-seg:nth-child(2)");
    await click(".pb-toggle:nth-child(2)");
    await click(".pb-toggle:nth-child(3)");
    assert.equal(await $(".pb-bundle-note").textContent(), "PSD × 2 + PNG × 2 → ZIP × 1");
    const entries = readArchive(await save(env, "zip"));
    const options = sent.filter((m) => m.type === "request-export").at(-1).settings;
    assert.equal(options.imageExportMode, "bitmap-only");
    assert.equal(options.hiddenLayerMode, "preserve-hidden");
    assert.equal(options.exportPackageMode, "psd-with-png");
    assert.equal(entries.size, 4);
    for (const [name, width, height] of [
      ["01   Poster", 96, 120],
      ["02   Story", 90, 160],
    ]) {
      readPsd(entries.get(name + ".psd"), width, height);
      const png = entries.get(name + ".png");
      assert.equal(png.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
      assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [width, height]);
    }
    await choose([b.poster]);
    assert.ok(await $("#exportButton").isVisible());
    await click(".pb-seg:nth-child(3)");
    assert.equal(await $(".pb-bundle-note").textContent(), "PSD × 1 + JPG × 1 → ZIP × 1");
    const jpg = readArchive(await save(env, "zip"));
    assert.equal(jpg.size, 2);
    readPsd(jpg.get("01   Poster.psd"), 96, 120);
    assert.equal(jpg.get("01   Poster.jpg").readUInt16BE(0), 0xffd8);
    assert.equal(jpg.get("01   Poster.jpg").subarray(-2).toString("hex"), "ffd9");
    assert.equal(
      sent.filter((m) => m.type === "request-export").at(-1).settings.exportPackageMode,
      "psd-with-jpg",
    );
  }));
function makeType(b, name, missing) {
  const n = b.node("TEXT", name, 63, 18);
  const fontName = { family: missing ? "Local Fixture Font" : "Arial", style: "Bold" };
  const st = {
    fontName,
    fontSize: 12,
    letterSpacing: { unit: "PIXELS", value: 0 },
    lineHeight: { unit: "PIXELS", value: 18 },
    textDecoration: "NONE",
    textCase: "ORIGINAL",
  };
  const words = "Sample";
  Object.assign(n, st, {
    characters: words,
    hasMissingFont: missing,
    textAutoResize: "WIDTH_AND_HEIGHT",
    textAlignHorizontal: "LEFT",
    textAlignVertical: "TOP",
    textTruncation: "DISABLED",
    maxLines: null,
    paragraphIndent: 0,
    paragraphSpacing: 0,
    getStyledTextSegments() {
      return [{ ...st, start: 0, end: words.length, characters: words, fills: this.fills }];
    },
    getRangeAllFontNames() {
      return [fontName];
    },
    getRangeFontName() {
      return fontName;
    },
    getRangeFontSize() {
      return 12;
    },
    clone() {
      return makeType(b, name, missing);
    },
  });
  return n;
}
async function detail(env) {
  return env.frame.evaluate(() => {
    const d = {};
    document.dispatchEvent(new CustomEvent("piger:b-read", { detail: d }));
    return d.handoff;
  });
}

test("export presets use real settings without changing hidden layers, names or compatibility", () =>
  check({ role: "free", lang: "es", dark: true }, async (env) => {
    const { $, frame, click, wait, b, choose, sent } = env;
    await click(".pb-toggle:nth-child(3)");
    await click(".main-export-defaults summary");
    await $("#fileNamePatternInput").fill("Team-{index}.psd");
    await $("#fileNamePatternInput").blur();
    await wait();
    const values = () =>
      frame.evaluate(() =>
        ["packageMode", "textExportMode", "imageExportMode"].map(
          (name) => document.querySelector('input[name="' + name + '"]:checked').value,
        ),
      );
    for (const [key, pack, text, image] of [
      ["motion", "psd-only", "rasterize-text", "bitmap-only"],
      ["photoshop", "psd-only", "editable-text", "smart-object-if-possible"],
      ["handoff", "psd-with-png", "editable-text", "smart-object-if-possible"],
    ]) {
      await click('[data-preset="' + key + '"]');
      assert.deepEqual(await values(), [pack, text, image]);
      assert.equal(await $(".pb-preset[aria-pressed=true]").getAttribute("data-preset"), key);
      assert.equal(await $("#fileNamePatternInput").inputValue(), "Team-{index}.psd");
      assert.ok(await $("#hiddenPreserve").isChecked());
      assert.ok(await $("#psdVersionMaxCompatibility").isChecked());
    }
    await click(".pb-settings-apply");
    assert.equal(await $(".pb-bundle-note").textContent(), "PSD × 1 + PNG × 1 → ZIP × 1");
    const entries = readArchive(await save(env, "zip"));
    assert.equal(entries.size, 2);
    const options = sent.filter((m) => m.type === "request-export").at(-1).settings;
    assert.equal(options.exportPackageMode, "psd-with-png");
    assert.equal(options.hiddenLayerMode, "preserve-hidden");
    assert.equal(options.fileNamePattern, "Team-{index}.psd");
    assert.equal(options.textExportMode, "editable-text");
    assert.equal(options.imageExportMode, "smart-object-if-possible");
    await click(".pb-result-back");
    await click(".pb-seg:nth-child(3)");
    assert.equal(await frame.locator(".pb-preset[aria-pressed=true]").count(), 0);
    const tall = b.node("FRAME", "Article", 96, 5100);
    b.page.appendChild(tall);
    await choose([tall]);
    assert.equal(await $(".pb-bundle-note").isVisible(), false);
    await choose([]);
    assert.equal(await $(".pb-bundle-note").isVisible(), false);
  }));

test("only confirmed text fallbacks reach the receipt and a new export clears them", () =>
  check({ role: "pro", lang: "ko" }, async (env) => {
    const { b, click, choose, $, frame } = env;
    b.api.listAvailableFontsAsync = async () => [{ fontName: { family: "Arial", style: "Bold" } }];
    const info = b.node("GROUP", "Info", 88, 100);
    info.fills = [];
    info.appendChild(makeType(b, "Title", false));
    info.appendChild(makeType(b, "Caption <b>1</b>", true));
    b.poster.appendChild(info);
    await choose([b.poster]);
    const bytes = await save(env, "psd");
    const count = editableLayerCount(bytes);
    const meta = await detail(env);
    assert.equal(count, 1);
    assert.equal(meta.editable, count);
    assert.equal(meta.rasterized, 1);
    assert.equal(meta.fallback, 0);
    assert.equal(await $(".pb-review-toggle").isVisible(), true);
    assert.equal(await $(".pb-review-list").isVisible(), false);
    await click(".pb-review-toggle");
    assert.match(await $(".pb-review-name").textContent(), /01 \/ Poster\s+›\s+Info\s+›\s+Caption <b>1<\/b>/);
    assert.equal(await frame.locator(".pb-review-list b").count(), 0);
    assert.ok((await $("#downloadLink").boundingBox()).y < (await $(".pb-review-toggle").boundingBox()).y);
    await click(".pb-result-back");
    const story = b.node("FRAME", "02 / Story", 90, 160);
    b.page.appendChild(story);
    story.appendChild(makeType(b, "Other", true));
    await choose([b.poster, story]);
    const files = readArchive(await save(env, "zip"));
    assert.equal(files.size, 2);
    const multi = await detail(env);
    assert.equal(multi.roots, 2);
    assert.equal(multi.editable, 1);
    assert.equal([...files.values()].reduce((sum, file) => sum + editableLayerCount(file), 0), multi.editable);
    assert.equal(multi.rasterized, 2);
    assert.equal(multi.paths.length, 2);
    assert.ok(multi.paths.some((p) => p.includes("02 / Story") && p.endsWith("Other")));
    assert.equal(await $(".pb-review-list").isVisible(), false);
    await click(".pb-result-back");
    await click(".pb-toggle:first-child");
    await save(env, "zip");
    assert.equal((await detail(env)).rasterized, 0);
    assert.equal(await $(".pb-review").isVisible(), false);
    assert.equal(await frame.locator(".pb-review-name").count(), 0);
  }));

test("file validation rejects mixed formats and bad PSDs, keeps PDF flat, and sends SVG imports", () =>
  check({ role: "free", lang: "es" }, async (env) => {
    const { b, tab, $, click, frame, wait } = env;
    await tab("Import");
    const bad = { name: "Bad.psd", mimeType: "image/vnd.adobe.photoshop", buffer: Buffer.from("invalid") };
    const svg = {
      name: "Un nombre muy largo para comprobar el recorte en el panel de la aplicación.svg",
      mimeType: "image/svg+xml",
      buffer: Buffer.from(
        '<svg width="32" height="40" viewBox="0 0 32 40" xmlns="http://www.w3.org/2000/svg"><rect fill="#00D348" width="32" height="40"/></svg>',
      ),
    };
    await fileInput(env, bad, "blocked");
    assert.equal(await $(".pb-note-toggle .pb-footnote").getAttribute("data-pb-copy"), "invalidPsd");
    await click(".pb-note-toggle");
    assert.doesNotMatch(await $(".pb-report-title").innerText(), /[가-힣]/);
    await click(".pb-report-summary");
    assert.ok(await $("#importDispatcherStatus").isVisible());
    await fileInput(env, [bad, svg], "blocked");
    assert.equal(await $(".pb-note-toggle .pb-footnote").getAttribute("data-pb-copy"), "mixed");
    await fileInput(
      env,
      { name: "Pages.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4\n%%EOF") },
      "ready",
    );
    assert.ok(await $("#importLayersKeep").isDisabled());
    assert.ok(await $("#importLayersFlatten").isChecked());
    assert.equal(await $("#pdfImportModeModal").isVisible(), false);
    await fileInput(env, svg, "ready");
    assert.equal(await $("#importFilePickerName").getAttribute("title"), svg.name);
    assert.ok(await $("#importLayersKeep").isEnabled());
    await click(".pb-layer:has(#importLayersKeep)");
    await $("#viewImport .pb-thumbnail-image").waitFor();
    assert.deepEqual((await frame.evaluate(measurePanel)).overflow, []);
    await click("#importActionButton");
    await wait(420);
    assert.ok(b.requests.includes("request-svg-import"));
    assert.ok(b.created.some((n) => n.name === svg.name.slice(0, -4)));
  }));

test("cancel a slow export and retry after a long error without losing the action button", () =>
  check({ role: "free", lang: "en" }, async (env) => {
    const { b, wait, frame, $, click, deliver } = env;
    const normal = b.poster.exportAsync;
    let release;
    const hold = new Promise((resolve) => {
      release = resolve;
    });
    for (const node of [b.poster, ...b.poster.children]) {
      node.exportAsync = async function (options) {
        await hold;
        return normal.call(this, options);
      };
    }
    try {
      await click("#exportButton");
      await $(".pb-running .pb-progress").waitFor();
      assert.equal(await $("#exportButtonLabel").getAttribute("data-pb-label"), "Stop");
      await click("#exportButton");
      assert.ok(b.requests.includes("request-export-cancel"));
    } finally {
      release();
    }
    await frame.waitForFunction(() => !document.querySelector(".pb-running"));
    assert.ok(b.posts.some((m) => m.type === "export-error"));
    assert.equal(env.downloads.length, 0);
    await deliver({
      type: "export-error",
      message: "The selected frame could not be converted. Check the layer and try again. ".repeat(8),
    });
    await $(".pb-failed #statusCopy").waitFor();
    await wait();
    const { action, overflow } = await frame.evaluate(measurePanel);
    assert.ok(action.length === 3 && action[1] <= action[2]);
    assert.deepEqual(overflow, []);
    readPsd(await save(env, "psd"), 96, 120);
  }));
test("keyboard navigation uses the same export settings as advanced controls", () =>
  check({ role: "free", lang: "en" }, async (env) => {
    const { frame, click, $, wait } = env;
    const group = frame.locator(".pb-segment [role=radio]");
    assert.equal(await group.nth(0).getAttribute("tabindex"), "0");
    await group.nth(0).press("ArrowLeft");
    await wait();
    assert.ok(await $("#packagePsdJpg").isChecked());
    assert.equal(await group.nth(2).getAttribute("aria-checked"), "true");
    await group.nth(2).press("Home");
    await wait();
    assert.ok(await $("#packagePsdOnly").isChecked());
    await group.nth(0).press("ArrowRight");
    await wait();
    assert.ok(await $("#packageBundle").isChecked());
    await click(".main-export-defaults summary");
    await click(".choice:has(#packagePsdOnly)");
    await click(".pb-settings-apply");
    assert.equal(await group.nth(0).getAttribute("tabindex"), "0");
    assert.equal(await group.nth(1).getAttribute("aria-checked"), "false");
    assert.ok(await $("#exportButton").isVisible());
  }));

// Snapshot the pre-redesign 2.9.6 tool IDs. Never grant access to make a test pass.
const userTools = [
  "aiUnlockLockedLayersButton",
  "aiDetachLinkedComponentsButton",
  "aiAutoLayoutOffButton",
  "aiDeleteHiddenLayersButton",
  "aiClearFrameGuidesButton",
  "aiFindReplaceLayerNamesButton",
  "aiCopyFrameCommentsButton",
  "aiSplitLongFrameButton",
  "aiPixelPerfectButton",
  "aiButtonTextAutoSizeButton",
  "aiSkewTransformButton",
  "aiCornerRadiusButton",
  "aiMultiBorderButton",
  "aiResponsiveTableButton",
  "aiGroupSimilarColorsButton",
  "aiTextStyleNormalizeButton",
  "aiSelectAllTextButton",
  "aiTypoAuditButton",
  "aiTypoFixButton",
  "aiTranslateButton",
  "aiImageTextFeasibilityButton",
  "aiTextHighlightButton",
  "aiTextLineHeightButton",
  "aiTypoClearButton",
  "aiImageBoundsFitButton",
  "aiImageOriginalSizeFitButton",
  "aiOriginalImageDownloadButton",
  "aiWebpExportButton",
  "aiImageSharpenButton",
  "aiImageAutoToneButton",
  "aiColorExtractButton",
  "aiImageReferenceSearchButton",
  "aiImageMergeButton",
  "aiVideoToGifButton",
  "aiVideoToApngButton",
];
const adminOnly = ["aiImageGptRerenderButton", "aiImageExtendButton", "aiCopyPrototypeLinkButton"];
const paidTools = [
  "aiTypoAuditButton",
  "aiTypoFixButton",
  "aiTranslateButton",
  "aiImageTextFeasibilityButton",
  "aiColorExtractButton",
  "aiImageReferenceSearchButton",
];
async function switchAccount(env, role) {
  await env.frame.evaluate((role) => {
    window.__role = role;
  }, role);
  await env.deliver({ type: "piger-web-auth-state", state: { accessToken: "fixture-" + role } });
  await env.frame.waitForFunction((role) => document.documentElement.dataset.pigerWebPlan === role, role);
  await env.wait(210);
}
async function checkTools(env, role) {
  const admin = role === "admin";
  const { tab, frame: page } = env;
  const visibility = async () => {
    await tab("Ai");
    const result = await page.evaluate(async () => {
      let delay = () => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)));
      let rows = [],
        hidden = [],
        locked = [],
        groups = [];
      for (let g of document.querySelectorAll("#viewAi .ai-correction-group")) {
        let was = g.open;
        g.open = true;
        await delay();
        let visible = g.getClientRects().length && !g.closest("[hidden],[aria-hidden=true],[inert]");
        if (visible) groups.push(g.id || g.querySelector("button[id]")?.id || "group");
        for (let b of g.querySelectorAll("button[id]")) {
          let ok =
            visible &&
            b.getClientRects().length &&
            getComputedStyle(b).visibility !== "hidden" &&
            !b.closest("[hidden],[inert],[aria-hidden=true]");
          (ok ? rows : hidden).push(b.id);
          if (ok && b.dataset.planLocked === "true") locked.push(b.id);
        }
        g.open = was;
      }
      return { groups, rows, hidden, locked, role: document.documentElement.dataset.pigerWebAdmin };
    });
    await tab("Settings");
    result.settings = await page.evaluate(() =>
      [...document.querySelectorAll("#viewSettings .stack>details")]
        .filter(
          (e) =>
            !e.hidden && !e.closest("[inert],[aria-hidden=true]") && getComputedStyle(e).display !== "none",
        )
        .map((e) => e.id)
        .sort(),
    );
    result.extra = await page.evaluate(() =>
      [
        "settingsScreenDebugRow",
        "pigerNoticeAdminPanel",
        "settingsResponsiveMemoryPanel",
        "developerExperimentPanel",
        "aiCorrectionDebugPanels",
        "assetAuditPanel",
        "activityLogPanel",
      ].filter((k) => {
        let e = document.getElementById(k);
        return (
          e && !e.closest("[hidden],[inert],[aria-hidden=true]") && getComputedStyle(e).display !== "none"
        );
      }),
    );
    return result;
  };

  const snapshot = await visibility();
  const locked =
    role === "free"
      ? paidTools
      : role === "basic"
        ? paidTools.filter((id) => id !== "aiColorExtractButton")
        : [];
  assert.deepEqual(snapshot.rows.sort(), [...userTools, ...(admin ? adminOnly : [])].sort(), role);
  assert.deepEqual(snapshot.locked, locked, role);
  assert.equal(snapshot.role, String(admin));
  assert.deepEqual(snapshot.settings, [
    ...(admin ? ["settingsAiApiPanel"] : []),
    "settingsNoticePanel",
    "settingsPlanStatusPanel",
    "settingsScreenPanel",
  ]);
  assert.deepEqual(snapshot.extra, admin ? ["settingsScreenDebugRow", "pigerNoticeAdminPanel"] : []);
}
test("guest login gate stays in place", () =>
  check({ role: "guest", lang: "en" }, async (env) => {
    await env.$("#pigerLoginFirstModal").waitFor();
    assert.ok(await env.$("#exportButton").isDisabled());
    assert.ok(!env.b.requests.includes("request-export"));
    assert.deepEqual((await env.frame.evaluate(measurePanel)).textIssues, []);
  }));
test("account changes, pins and tool search retain the exact 2.9.6 visibility and plan locks", () =>
  check({ role: "free", lang: "en" }, async (env) => {
    const { frame, tab, $, click, wait } = env;
    await checkTools(env, "free");
    for (const role of ["basic", "pro", "admin"]) {
      await switchAccount(env, role);
      await checkTools(env, role);
    }
    await tab("Ai");
    await click('[data-pb-group="5"] summary');
    await click('.ai-correction-group [data-pin-action-id="aiImageExtendButton"]');
    const quick = $('.ai-correction-shortcut-shell [data-pin-action-id="aiImageExtendButton"]');
    await quick.waitFor();
    await switchAccount(env, "free");
    assert.equal(await quick.isVisible(), false);
    await $(".pb-query").fill("Extend image");
    await wait();
    assert.ok(await $("#viewAi .pb-empty").isVisible());
    assert.equal(await $("#aiImageExtendButton").isVisible(), false);
    await $(".pb-query").fill("Enfocar");
    await $("#aiImageSharpenButton").waitFor();
    assert.equal(await $("#aiImagePromptEditButton").isVisible(), false);
    await $(".pb-query").press("Escape");
    assert.equal(await $(".pb-query").inputValue(), "");
    await checkTools(env, "free");
    await tab("Settings");
    await click('.pb-theme-label[data-pb-copy="dark"]');
    assert.equal(await frame.evaluate(() => document.documentElement.dataset.screenTheme), "black");
    await click('.pb-theme-label[data-pb-copy="system"]');
    assert.equal(await frame.evaluate(() => document.documentElement.dataset.screenTheme), undefined);
    assert.equal(await $(".pb-theme-system").getAttribute("aria-pressed"), "true");
    assert.equal(await frame.evaluate(() => getComputedStyle(document.documentElement).colorScheme), "light");
    await frame.evaluate(() => document.documentElement.classList.add("figma-dark"));
    assert.equal(await frame.evaluate(() => getComputedStyle(document.documentElement).colorScheme), "dark");
  }));
// Exclude legitimate timer-driven usage updates. Watch the original sources of
// self-triggering animation frames: name formatting, pin copies and localized labels.
test("idle tooltips, pinned copies and the download name stay settled after locale changes", () =>
  check({ role: "free", lang: "en" }, async (env) => {
    const { frame, click, tab, wait } = env;
    await tab("Ai");
    await click('[data-pb-group="0"] summary');
    await click('[data-pb-group="0"] .ai-correction-action-pin');
    await wait(1400);
    for (const locale of ["en", "es", "ja", "zh-CN", "pt-BR", "ko"]) {
      await tab("Settings");
      await switchLocale(frame, locale);
      await tab("Ai");
      await wait(570);
      const changes = await frame.evaluate(async () => {
        const updates = {};
        const observer = new MutationObserver((records) => {
          for (const record of records) {
            const key =
              (record.target.id || record.target.className) + "." + (record.attributeName || record.type);
            updates[key] = (updates[key] || 0) + 1;
          }
        });
        observer.observe(document.getElementById("viewAi"), {
          subtree: true,
          childList: true,
          attributes: true,
          attributeFilter: ["aria-label", "aria-pressed", "data-tooltip", "hidden"],
        });
        observer.observe(document.getElementById("downloadLink"), {
          attributes: true,
          attributeFilter: ["class"],
          childList: true,
        });
        await new Promise((resolve) => setTimeout(resolve, 360));
        observer.disconnect();
        return updates;
      });
      assert.deepEqual(changes, {}, locale + " idle mutations: " + JSON.stringify(changes));
    }
  }));
test("a one-export balance keeps two selected frames blocked", () =>
  check({ role: "free", lang: "ko", quotaLeft: 1 }, async (env) => {
    const { b, $, choose } = env;
    assert.equal(await $("#psdUsageCycleLabel").textContent(), "1회 남음");
    assert.equal(await $("#psdUsageRemainingCount").textContent(), "4회/5회");
    assert.ok(await $("#exportButton").isEnabled());
    const two = b.node("FRAME", "Two", 78, 54);
    b.page.appendChild(two);
    await choose([b.poster, two]);
    assert.ok(await $("#exportButton").isDisabled());
    assert.equal(await $("#psdUsageCycleLabel").textContent(), "2회 필요");
    assert.equal(await $("#exportButtonLabel").getAttribute("data-pb-label"), null);
    assert.ok(!b.requests.includes("request-export"));
    await choose([b.poster]);
    assert.ok(await $("#exportButton").isEnabled());
  }));

/* Screen geometry checks ignore offscreen vertical rows that can be scrolled into view.
   Controls may wrap. Only long document names and user-authored text may truncate. */
function measurePanel() {
  const modal = [...document.querySelectorAll(".modal-backdrop:not([hidden]) .modal-card")].find(
    (n) => n.offsetWidth,
  );
  const view = [...document.querySelectorAll(".view.is-active")].find((n) => n.offsetWidth);
  const region = modal || view;
  const overflow = [],
    textIssues = [],
    inactive = [],
    selected = [];
  const visible = (n) =>
    n.getClientRects().length &&
    !!n.clientWidth &&
    n.offsetHeight > 0 &&
    getComputedStyle(n).visibility !== "hidden" &&
    !n.closest("[hidden],[inert]");
  const description = (n) => n.id || n.className || n.tagName;
  const roots = modal
    ? [modal]
    : [view, document.querySelector(".topbar"), document.getElementById("psdUsageBar")].filter(Boolean);
  for (const root of roots) {
    if (!root || !visible(root)) continue;
    const frame = root.getBoundingClientRect();
    if (root.scrollWidth > root.clientWidth + 1)
      overflow.push([description(root), root.scrollWidth - root.clientWidth]);
    const elements = root.querySelectorAll(
      "h1,h2,h3,p,button,summary,input:not([type=file],[type=radio],[type=checkbox],[type=hidden]),select,textarea,a,label,.pb-caption,.pb-copy,.pb-icon,.pb-description,.pb-layer-title,.ai-correction-action-title,.choice-value,.pb-menu-title,.pb-figure,.psd-usage-remaining,.psd-usage-title,.pb-footnote,.setting-label,.setting-hint,.pb-theme-label,.ai-correction-group-title,.ai-correction-action-pin,.pb-plan-name,.pb-kicker",
    );
    for (const el of elements) {
      if (
        !visible(el) ||
        el.clientWidth < 4 ||
        el.classList.contains("modal-close") ||
        el.classList.contains("layer-name-replace-visually-hidden")
      )
        continue;
      const r = el.getBoundingClientRect(),
        cs = getComputedStyle(el);
      if (r.left < Math.max(0, frame.left) - 1 || r.right > Math.min(innerWidth, frame.right) + 1)
        overflow.push([description(el), Math.round(r.left), Math.round(r.right)]);
      if (el.matches("input,textarea,select,button[aria-busy=true],.pb-name,.pb-progress-name")) continue;
      const label = (el.dataset.pbLabel || el.textContent || "").trim().replace(/\s+/g, " ").slice(0, 38);
      if (
        el.scrollWidth > el.clientWidth + 2 ||
        (el.scrollHeight > el.clientHeight + 3 && cs.overflowY === "hidden")
      ) {
        textIssues.push([
          description(el),
          label,
          el.scrollWidth - el.clientWidth,
          el.scrollHeight - el.clientHeight,
        ]);
      }
    }
  }
  for (const el of document.querySelectorAll(".tab[aria-selected=true]")) selected.push(el.id);
  for (const el of document.querySelectorAll("[hidden]"))
    if (el.offsetWidth && el.offsetHeight && el.getClientRects().length) inactive.push(description(el));
  const go = view?.querySelector("#importActionButton,#exportButton");
  for (const n of document.querySelectorAll(".pb-icon,.ai-correction-action,.tab[data-pb-label]")) {
    if (!visible(n)) continue;
    const ref = n.style.getPropertyValue("--pb-icon").match(/--pb-i-\w+/)?.[0];
    if (ref && !getComputedStyle(n).getPropertyValue(ref)) textIssues.push(["Missing icon", ref]);
  }
  const single = go?.getBoundingClientRect();
  const action =
    single && single.height > 0
      ? [Math.round(single.y), Math.round(single.bottom), Math.round(view.getBoundingClientRect().bottom)]
      : [];
  return {
    tab: modal?.getAttribute("aria-labelledby") || modal?.parentElement?.id || view?.id,
    lang: document.documentElement.lang,
    mode: document.documentElement.dataset.screenTheme,
    active: selected,
    action,
    scroll: region ? region.scrollHeight - region.clientHeight : 0,
    overflow,
    textIssues,
    inactive,
  };
}
const activate = async (frame, selector) => {
  const result = await frame.evaluate((selector) => {
    const n = document.querySelector(selector);
    if (!n || n.disabled || !n.offsetWidth || n.closest("[hidden], [inert]")) return false;
    n.click();
    return true;
  }, selector);
  assert.ok(result, "Expected enabled control " + selector);
  await frame.waitForTimeout(55);
};
const switchLocale = async (frame, lang) => {
  await frame.locator("#uiLanguageSelect").selectOption(lang);
  await frame.waitForFunction(
    (lang) =>
      document.documentElement.lang === lang && document.querySelector(".app").dataset.pbLang === lang,
    lang,
    { timeout: 2500 },
  );
  await frame.waitForTimeout(110);
};
const modes = ["light", "dark"],
  languages = ["ko", "en", "es", "ja", "zh-CN", "pt-BR"];
test("the customer language picker keeps native names and switches to Brazilian Portuguese and back", () =>
  checkLayout({ role: "free", lang: "en" }, async ({ frame, click, wait, b }) => {
    const item = action => '#piger-mini [data-mini-action="' + action + '"]';
    await click(item("settings"));
    await click(item("language"));
    for (const [value, lang, label] of [["pt-BR", "pt-BR", "Idioma"], ["en", "en", "Language"], ["pt-BR", "pt-BR", "Idioma"], ["auto", "en", "Language"]]) {
      await click(item("language:" + value));
      await frame.waitForFunction(lang => document.documentElement.lang === lang, lang);
      await wait(220);
      const screen = await frame.locator("#piger-mini").innerText();
      assert.ok(screen.includes(label) && screen.includes("Português (Brasil)") && screen.includes("English"));
      const prefs = b.posts.findLast(m => m.type === "preferences").preferences;
      assert.equal(prefs.locale, lang);
      assert.equal(prefs.localeMode, value === "auto" ? "auto" : "manual");
    }
  }));

test("Portuguese tabs, tool descriptions and late pin controls have one localized accessible name", () =>
  checkLayout({ role: "admin", lang: "pt-BR" }, async ({ frame, tab, wait }) => {
    for (const lang of ["pt-BR", "en", "pt-BR"]) {
      await tab("Settings");
      await switchLocale(frame, lang);
      const pt = lang === "pt-BR";
      const byName = (role, name) => frame.getByRole(role, { name, exact: true }).count();
      assert.equal(await byName("combobox", pt ? "Idioma" : "Language"), 1);
      if (pt) {
        for (const name of ["Criar", "Importar", "Editar", "Ajustes"]) {
          assert.equal(await byName("tab", name), 1, name);
        }
        await tab("Main");
        assert.equal(await byName("button", "Criar PSD"), 1);
      }
      await tab("Ai");
      await frame.evaluate(() => document.querySelectorAll("details[data-pb-group]").forEach(d => d.open = true));
      await wait(420);
      const tool = id => frame.locator("#" + id).getAttribute("aria-label");
      assert.match(await tool("aiUnlockLockedLayersButton"), pt ? /^Desbloquear camadas\. Encontre / : /^Unlock Locked Layers\. Find /);
      for (const [id, format] of [["aiVideoToGifButton", "GIF"], ["aiVideoToApngButton", "APNG"]]) {
        const label = await tool(id);
        assert.ok(label.includes(format) && label.includes(pt ? "Selecione um vídeo" : "Select a local video"), label);
      }
      const pins = await frame.locator("[data-pb-group] .ai-correction-action-pin")
        .evaluateAll(nodes => nodes.map(n => [n.getAttribute("aria-label"), n.dataset.tooltip]));
      assert.ok(pins.length >= userTools.length);
      for (const [label, tooltip] of pins) {
        assert.match(label, pt ? /^(Fixar nas ações rápidas|Desafixar) · / : /^(Pin to quick actions|Unpin) · /);
        assert.equal(label, tooltip);
      }
    }
  }));

const policyLabels = {
  ko: ["이용약관", "개인정보 처리방침", "환불 정책"],
  en: ["Terms", "Privacy", "Refunds"],
  es: ["Condiciones", "Privacidad", "Reembolsos"],
  ja: ["利用規約", "プライバシー", "返金ポリシー"],
  "zh-CN": ["服务条款", "隐私政策", "退款政策"],
  "pt-BR": ["Termos", "Privacidade", "Reembolsos"],
};
async function checkPolicyLinks({ frame, page, b, wait }, lang) {
  const nav = frame.locator("#viewSettings .settings-about-links");
  await nav.waitFor({ state: "visible" });
  const slugs = ["terms", "privacy", "refund-policy"];
  const hrefs = slugs.map(slug => "https://pigerplugin.com/" + lang.toLowerCase() + "/" + slug);
  assert.deepEqual(await nav.locator("a").evaluateAll(nodes => nodes.map(n => n.href)), hrefs);
  assert.equal(await nav.getByRole("link").count(), 3);
  await nav.scrollIntoViewIfNeeded();
  const bounds = await nav.locator("a").evaluateAll(nodes => nodes.map(n => {
    const r = n.getBoundingClientRect();
    return [Math.round(r.top), r.left >= 0 && r.right <= innerWidth && r.height >= 18 && r.width > 0];
  }));
  assert.ok(bounds.every(([y, fits]) => fits && y === bounds[0][0]), lang + " " + JSON.stringify(bounds));
  const pages = page.context().pages().length;
  for (const [i, name] of policyLabels[lang].entries()) {
    const link = nav.getByRole("link", { name, exact: true });
    assert.equal(await link.count(), 1);
    assert.equal(await link.getAttribute("data-pb-label"), name);
    if (i === 1) await link.press("Enter");
    else await link.click();
    await wait(85);
    // A successful click must reach figma.openExternal exactly once with no account parameters.
    assert.deepEqual(b.links.splice(0), [hrefs[i]]);
    assert.equal(page.context().pages().length, pages);
  }
}
test("policy links follow all six languages in customer Account & help, including auto", () =>
  checkLayout({ role: "free", lang: "en" }, async (env) => {
    const pick = action => env.click('#piger-mini [data-mini-action="' + action + '"]');
    await pick("settings");
    for (const choice of [...languages, "auto"]) {
      await pick("language");
      await pick("language:" + choice);
      const active = choice === "auto" ? "en" : choice;
      await env.frame.waitForFunction(lang => document.documentElement.lang === lang, active);
      await pick("back");
      await pick("account");
      await checkPolicyLinks(env, active);
      await pick("back");
    }
  }));

test("policy links switch in place in admin settings, including auto", () =>
  checkLayout({ role: "admin", lang: "ja", dark: true }, async (env) => {
    await env.tab("Settings");
    for (const lang of languages) {
      await switchLocale(env.frame, lang);
      await checkPolicyLinks(env, lang);
    }
    await env.frame.locator("#uiLanguageSelect").selectOption("auto");
    await env.frame.waitForFunction(() => document.documentElement.lang === "ja");
    await checkPolicyLinks(env, "ja");
  }));

test("Portuguese-only messages restore their source when the admin changes language", () =>
  checkLayout({ role: "admin", lang: "en" }, async ({ frame, tab }) => {
    await tab("Settings");
    const status = frame.locator("#pigerVersionStatus");
    const link = frame.locator("#viewSettings a[href$='/privacy']").first();
    for (const lang of ["pt-BR", "en", "pt-BR", "ko"]) {
      await switchLocale(frame, lang);
      assert.equal(await status.textContent(), lang === "pt-BR" ? "Versão atualizada." : "Up to date on stable.");
      assert.equal(await link.textContent(), lang === "pt-BR" ? "Política de privacidade" : "Privacy Policy");
      const privacy = { "pt-BR": "Privacidade", en: "Privacy", ko: "개인정보 처리방침" }[lang];
      const terms = { "pt-BR": "Termos", en: "Terms", ko: "이용약관" }[lang];
      for (const name of [privacy, terms]) {
        const row = frame.locator("#viewSettings").getByRole("link", { name, exact: true });
        assert.equal(await row.count(), 1);
      }
    }
  }));

async function panelMatrix(env, screens) {
  const { frame, wait } = env;
  const press = (selector) => activate(frame, selector);
  const record = async (lang, mode, label) => {
    const result = await frame.evaluate(measurePanel);
    screens.push({ label, language: lang, theme: mode, ...result });
  };
  await press("#tabSettings");
  for (const lang of languages) {
    await switchLocale(frame, lang);
    for (const mode of modes) {
      await press(".pb-theme-label[data-pb-copy='" + mode + "']");
      await record(lang, mode, "Settings");
      await press("#settingsPlanStatusPanel summary");
      await record(lang, mode, "Plan");
      await press("#settingsPlanStatusPanel summary");
      await press("#settingsNoticePanel summary");
      await record(lang, mode, "Updates");
      await press("#settingsNoticePanel summary");
      await press("#tabMain");
      await wait(95);
      await record(lang, mode, "Main");
      const color = await frame.evaluate(() => {
        const tab = document.querySelector(".tab[aria-selected=true]"),
          btn = document.querySelector("#exportButton");
        return [
          getComputedStyle(tab).color,
          getComputedStyle(btn).backgroundColor,
          getComputedStyle(btn).color,
        ];
      });
      assert.deepEqual(color, ["rgb(0, 211, 72)", "rgb(56, 248, 121)", "rgb(8, 31, 19)"]);
      await press(".selection-overview-fold summary");
      await record(lang, mode, "Details");
      await press(".selection-overview-fold summary");
      await press(".main-export-defaults summary");
      await record(lang, mode, "Options");
      await press(".pb-settings-apply");
      await press("#tabImport");
      await record(lang, mode, "Import");
      await press("#tabAi");
      await record(lang, mode, "Ai");
      for (let gi = 0; gi <= 6; gi++) {
        const sel = "[data-pb-group='" + gi + "']";
        if (!(await frame.locator(sel).isVisible())) continue;
        await press(sel + " summary");
        await record(lang, mode, "Group" + gi);
        await press(sel + " summary");
      }
      await press("#tabSettings");
    }
  }
}

async function dialogMatrix(env, screens) {
  const { frame, sent, wait } = env;
  const press = (s) => activate(frame, s);
  const record = async (lang, mode, label) => {
    const r = await frame.evaluate(measurePanel);
    const leftover = await frame.evaluate(() => {
      const box = [...document.querySelectorAll(".modal-card,.pb-active-panel")].find((n) => n.offsetWidth);
      if (!box) return [];
      const korean = [];
      for (const node of box.querySelectorAll("*")) {
        if (!node.offsetWidth || node.closest("[hidden],[data-pb-copy],[data-pb-label]")) continue;
        const text = [...node.childNodes]
          .map((n) => (n.nodeType === 3 ? n.textContent.trim() : ""))
          .join(" ");
        if (/[가-힣]/.test(text)) korean.push(text.slice(0, 78));
      }
      return korean;
    });
    screens.push({ language: lang, theme: mode, label, ...r, leftover });
  };
  await press("#tabSettings");
  for (const lang of languages) {
    await switchLocale(frame, lang);
    for (const mode of modes) {
      await press(".pb-theme-label[data-pb-copy='" + mode + "']");
      await record(lang, mode, "Admin");
      await press("#settingsAiApiPanel > summary");
      await record(lang, mode, "Api");
      await press("#settingsAiAdvancedSettings > summary");
      await record(lang, mode, "AdvancedApi");
      await press("#settingsAiAdvancedSettings > summary");
      await press("#settingsAiApiPanel > summary");
      await press("#settingsNoticePanel > summary");
      await press("#pigerNoticeAdminPanel summary");
      await record(lang, mode, "NoticeEdit");
      await press("#pigerNoticeAdminPanel summary");
      await press("#settingsNoticePanel > summary");
      await press("#tabAi");
      for (const [gi, names] of [
        [0, ["FindReplaceLayerNames", "CopyFrameComments", "SplitLongFrame"]],
        [1, ["SkewTransform", "CornerRadius"]],
        [2, ["TypoAudit", "Translate", "TextHighlight"]],
        [3, ["ImageSharpen", "ImageAutoTone"]],
        [5, ["ImageExtend"]],
      ]) {
        const group = "[data-pb-group='" + gi + "']";
        assert.ok(await frame.locator(group).isVisible(), group);
        if (!(await frame.locator(group).evaluate((n) => n.open))) await press(group + " summary");
        for (const label of names) {
          const button = "#ai" + label + "Button";
          assert.ok(
            (await frame.locator(button).isVisible()) && (await frame.locator(button).isEnabled()),
            button,
          );
          const first = sent.length;
          await press(button);
          await wait(70);
          const close = ".modal-backdrop:not([hidden]) .modal-close";
          if (label === "CornerRadius") {
            assert.ok(
              sent
                .slice(first)
                .some((m) => m.type === "apply-corner-radius-adjust" && m.radiusValue === "auto"),
            );
            assert.ok(!(await frame.locator(close).first().isVisible()));
            continue;
          }
          assert.ok(await frame.locator(close).first().isVisible(), label);
          await record(lang, mode, label);
          if (label === "FindReplaceLayerNames") {
            await press("#layerNameModeAffixButton");
            await record(lang, mode, "Affix");
            await press("#layerNameModeReplaceButton");
          }
          await press(close);
        }
        if (await frame.locator(group).evaluate((n) => n.open)) await press(group + " summary");
      }
      await press("#tabSettings");
    }
  }
}

const dialogIds = {
  Admin: "viewSettings",
  Api: "viewSettings",
  AdvancedApi: "viewSettings",
  NoticeEdit: "viewSettings",
  FindReplaceLayerNames: "layerNameReplaceModalTitle",
  Affix: "layerNameReplaceModalTitle",
  CopyFrameComments: "ccTitle",
  SplitLongFrame: "splitLongFrameModeTitle",
  SkewTransform: "aiSkewTransformModalTitle",
  TypoAudit: "aiTypoAuditModalTitle",
  Translate: "aiTranslateModalTitle",
  TextHighlight: "aiTextHighlightModalTitle",
  ImageSharpen: "imageSharpenPresetTitle",
  ImageAutoTone: "imageAutoTonePresetTitle",
  ImageExtend: "aiApiKeyModalTitle",
};
function audit(screens, admin) {
  assert.equal(screens.length, (admin ? 15 : 13) * languages.length * modes.length);
  const issues = [];
  for (const s of screens) {
    const broken =
      s.overflow.length ||
      s.textIssues.length ||
      s.inactive.length ||
      s.lang !== s.language ||
      s.mode !== (s.theme === "light" ? "white" : "black") ||
      s.active.length !== 1 ||
      (s.language !== "ko" && s.leftover?.length) ||
      (s.action.length && (s.action[0] < 0 || s.action[1] > s.action[2] + 1)) ||
      (admin && s.tab !== dialogIds[s.label]) ||
      (s.tab.startsWith("view") && s.active[0] !== s.tab.replace("view", "tab"));
    if (broken) issues.push(s);
  }
  assert.equal(issues.length, 0, JSON.stringify(issues.slice(0, 5)));
}
test("156 panel layouts across six languages and both themes", () =>
  check({ role: "free" }, async (env) => {
    const screens = [];
    await panelMatrix(env, screens);
    audit(screens, false);
  }));
test("180 admin and dialog layouts including the automatic corner radius flow", () =>
  check({ role: "admin" }, async (env) => {
    const screens = [];
    await dialogMatrix(env, screens);
    audit(screens, true);
  }));

require("./verify-piger-customer-ui.js")({
  check: checkLayout, activate, languages, modes, userTools, adminOnly, paidTools, switchAccount,
  readArchive, readPsd, fileInput,
});
require("./verify-piger-webp-ui.js")({ check: checkLayout, languages, modes, readArchive });
require("./verify-piger-graphics-ui.js")({ check: checkLayout, languages, modes });
