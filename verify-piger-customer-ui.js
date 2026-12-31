"use strict";

const { test } = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");

const selector = action => '#piger-mini [data-mini-action="' + action + '"]';
const screen = page => '#piger-mini[data-page="' + page + '"]';
async function ready(env, view) {
  await env.$(screen(view)).waitFor({ state: "visible" });
  await env.frame.waitForFunction(() => {
    const root = document.getElementById("piger-mini");
    return document.documentElement.dataset.pgNative || Math.ceil(root.getBoundingClientRect().height) === innerHeight;
  });
}
const navigate = env => async (name, target) => {
  await env.click(selector(name));
  if (target) await ready(env, target);
};
function currentOutput() {
  const detail = {};
  document.dispatchEvent(new CustomEvent("piger:b-read", { detail }));
  return detail.output;
}
async function download(env, kind, action = "export") {
  const [dl] = await Promise.all([
    env.page.waitForEvent("download", { timeout: 12000 }),
    navigate(env)(action, "result"),
  ]);
  assert.equal(path.extname(dl.suggestedFilename()).toLowerCase(), "." + kind);
  assert.equal(await env.$("#downloadLink").getAttribute("download"), dl.suggestedFilename());
  assert.ok((await env.$("#piger-mini").textContent()).includes(dl.suggestedFilename()));
  return fs.readFileSync(await dl.path());
}

// This local meter returns the *post*-consume balance, just like the plugin API.
// A constant balance cannot exercise a customer's last allowed download.
async function useMeter(frame, { remaining, mode = "normal" }) {
  await frame.evaluate(({ remaining, mode }) => {
    const original = window.fetch;
    const reservations = new Map();
    const meter = window.__psdMeter = { remaining, mode, charges: [], releases: [], completed: [] };
    window.fetch = async (url, options = {}) => {
      const response = await original(url, options);
      const endpoint = String(url).split("?")[0];
      if (!endpoint.includes("/api/plugin/psd-usage")) return response;
      const data = await response.json();
      const { amount, idempotencyKey: key } = JSON.parse(options.body || "{}");
      let status = 200;
      if (meter.mode.startsWith("unlimited-") && !endpoint.endsWith("/release")) {
        const usage = { ...data.usage, used: 0, unlimited: true, freeBetaUnlimited: true, limit: null, remaining: null };
        if (endpoint.endsWith("/consume")) {
          meter.deferred = JSON.parse(options.body).deferUnlimited;
          meter.charges.push([key, amount]);
          if (meter.mode === "unlimited-pause") await new Promise(resolve => { window.__resumePsd = resolve; });
          return Response.json({ ok: true, usage, recordOnSuccess: true });
        }
        if (endpoint.endsWith("/complete")) {
          meter.keepalive = options.keepalive;
          meter.completed.push([key, amount]);
          usage.used = new Set(meter.completed.map(([id]) => id)).size;
          if (meter.mode === "unlimited-hold") await new Promise(resolve => { window.__finishStats = resolve; });
          if (meter.mode === "unlimited-retry" && meter.completed.length === 2) throw new TypeError("Lost response");
        }
        return Response.json({ ok: true, usage });
      }
      if (endpoint.endsWith("/consume")) {
        meter.charges.push([key, amount]);
        if (meter.mode === "offline") return new Response('{"ok":false}', { status: 503 });
        if (meter.mode === "malformed") return new Response("{}", { status: 200 });
        if (meter.mode === "deny") meter.remaining = 0;
        if (meter.remaining < amount) {
          status = 403;
          data.ok = false;
          data.code = "psd_quota_exceeded";
        } else if (!reservations.has(key)) {
          meter.remaining -= amount;
          reservations.set(key, amount);
        }
        if (meter.mode === "lost") throw new TypeError("Disconnected after commit");
        if (meter.mode === "pause") await new Promise(resolve => { window.__resumePsd = resolve; });
      } else if (endpoint.endsWith("/release")) {
        meter.releases.push(key);
        if (meter.mode === "lost" && meter.releases.length === 1) return new Response("{}", { status: 503 });
        if (reservations.has(key)) {
          meter.remaining += reservations.get(key);
          reservations.delete(key);
        }
      }
      if (data.usage) Object.assign(data.usage, {
        remaining: meter.remaining, used: data.usage.limit - meter.remaining,
      });
      return new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
    };
  }, { remaining, mode });
  return () => frame.evaluate(() => window.__psdMeter);
}

module.exports = function register({
  check, activate, languages, modes, userTools, adminOnly, paidTools, switchAccount,
  readArchive, readPsd, fileInput,
}) {
  test("mini: create a real PSD, save it again, reimport and place it", () =>
    check({ role: "free" }, async env => {
      const { $, frame, b, sent } = env;
      await ready(env, "home");
      assert.deepEqual(b.sizes.at(-1), [270, 212]);
      assert.equal(await $(".topbar").isVisible(), false);
      assert.equal(await $("#pigerCustomerPreview").isVisible(), false);
      const go = navigate(env);
      await go("expanded", "expanded");
      await $("#piger-mini .pg-hero img").waitFor();
      await env.wait(120);
      assert.ok(b.exports.some(e => e.options.constraint?.value === 416));
      await go("summary", "summary");
      await go("options", "options");
      await go("format:1");
      await go("back", "summary");
      assert.equal((await frame.evaluate(currentOutput)).exportPackageMode, "psd-only");
      await go("back", "expanded");
      await go("shrink", "home");
      const psd = await download(env, "psd");
      readPsd(psd, 96, 120);
      await $("#piger-mini .pg-reminder").waitFor();
      assert.ok(b.poster.getRelaunchData()["piger-repeat-psd"]);
      assert.deepEqual(await download(env, "psd", "save"), psd);
      assert.equal(b.requests.filter(m => m === "request-export").length, 1);
      await go("back", "home");
      await go("import", "import");
      await fileInput(env, { name: "poster.psd", mimeType: "image/vnd.adobe.photoshop", buffer: psd }, "ready");
      await go("layer:importLayersFlatten");
      assert.ok(await $("#importLayersFlatten").isChecked());
      await go("layer:importLayersKeep");
      await go("place", "importResult");
      assert.equal(sent.findLast(m => m.type === "request-import").payload.mode, "keep-layers");
      assert.ok(b.created.some(n => n.type === "FRAME"));
      await go("home", "home");
      await env.choose([]);
      assert.ok(await $(selector("export")).isVisible());
      assert.ok(await $(selector("export")).isDisabled());
      assert.equal(await $(".pg-selection .pg-name").textContent(), "프레임을 선택하세요");
      await go("import", "import");
      await fileInput(env, { name: "not-a-psd.psd", mimeType: "application/octet-stream",
        buffer: Buffer.from("not an actual document") }, "blocked");
      assert.ok(await $(selector("place")).isDisabled());
      assert.ok(await $(".pg-warning").isVisible());
    }));

  test("mini: long multilingual frame names fit with reachable controls and a full tooltip", async () => {
    const name = "긴-프레임-이름-客戶-デザイン-Escritorio-" + "version-final-editable-".repeat(4);
    await check({ role: "free", hostOptions: { initialize({ poster }) { poster.name = name; } } }, async env => {
      const go = navigate(env);
      async function verifyRow(view, row, label) {
        await ready(env, view);
        await env.$(row + " " + label).waitFor();
        assert.equal(await env.$(row + " " + label).getAttribute("title"), name);
        const bounds = await env.$(row).evaluate((el, selector) => {
          const title = el.querySelector(selector);
          return {
            viewport: document.getElementById("piger-mini").scrollWidth,
            overflow: el.scrollWidth - el.clientWidth,
            ellipsis: getComputedStyle(title).textOverflow === "ellipsis" && title.scrollWidth > title.clientWidth,
            height: innerHeight,
          };
        }, label);
        assert.equal(bounds.viewport, 270);
        assert.equal(bounds.overflow, 0);
        assert.ok(bounds.ellipsis);
        if (view === "home") assert.equal(bounds.height, 212);
      }
      await verifyRow("home", ".pg-selection", ".pg-name");
      await go("expanded", "expanded");
      await verifyRow("expanded", ".pg-selection", ".pg-name");
      await go("shrink", "home");
      await download(env, "psd");
      await verifyRow("result", ".pg-reminder", ".pg-file");
    });
  });

  test("mini: batch PNG and JPG archives, frame options and hidden-layer warnings", () =>
    check({ role: "pro", lang: "es", dark: true }, async env => {
      const { b, $, frame, sent } = env;
      const go = navigate(env);
      const other = b.node("FRAME", "02 / Story", 64, 72);
      b.page.appendChild(other);
      other.appendChild(b.node("RECTANGLE", "Picture", 12, 14));
      const hidden = b.node("RECTANGLE", "Hidden", 3, 6);
      hidden.visible = false;
      other.appendChild(hidden);
      await env.choose([b.poster, other]);
      await frame.waitForFunction(() => document.querySelectorAll("#piger-mini .pg-thumb img").length === 2);
      for (const [i, format] of [[1, "png"], [2, "jpg"]]) {
        await go("options", "options");
        await go("format:" + i);
        if (i === 1) {
          await go("layers");
          for (const input of await frame.locator(".pg-switch").all()) await input.click();
        }
        await go("apply", "home");
        await $(".pg-warning").waitFor();
        assert.match(await $(".pg-warning").textContent(), /1/);
        await go("layerOptions", "options");
        assert.equal(await frame.locator(".pg-switch").count(), 3);
        await go("back", "home");
        const zip = readArchive(await download(env, "zip"));
        assert.equal(zip.size, 4);
        assert.equal([...zip].filter(([name]) => name.endsWith(".psd")).length, 2);
        for (const [name, bytes] of zip) {
          if (name.endsWith(".psd")) {
            const first = name.includes("Poster");
            readPsd(bytes, first ? 96 : 64, first ? 120 : 72);
          } else {
            assert.equal(path.extname(name), "." + format);
            assert.equal(bytes.subarray(0, 2).toString("hex"), i === 1 ? "8950" : "ffd8");
          }
        }
        const output = sent.findLast(m => m.type === "request-export").settings;
        assert.equal(output.hiddenLayerMode, "preserve-hidden");
        assert.equal(output.textExportMode, "rasterize-text");
        assert.equal(output.imageExportMode, "bitmap-only");
        assert.equal(output.exportPackageMode, "psd-with-" + format);
        for (const root of [other, b.poster]) {
          assert.ok(root.getRelaunchData()["piger-repeat-zip-es"]);
          assert.equal(JSON.parse(root.getPluginData("piger-export-v1")).exportPackageMode, "psd-with-" + format);
        }
        await go("home", "home");
      }
      await go("options", "options");
      await go("advanced", "advanced");
      assert.ok(await $(".pb-settings-apply").isVisible());
      await go("back", "options");
      await go("back", "home");
    }));

  test("mini: a relaunched frame opens the right view without an automatic export or preference change", async () => {
    const settings = {
      exportPackageMode: "psd-with-jpg", textExportMode: "rasterize-text",
      imageExportMode: "bitmap-only", hiddenLayerMode: "ignore-hidden"
    };
    for (const command of ["piger-repeat-zip-ja", "piger-export-options-ja"]) {
      const hostOptions = { command, initialize({ poster }) {
        poster.setPluginData("piger-export-v1", JSON.stringify(settings));
        poster.setRelaunchData({ [command]: "" });
      }};
      await check({ role: "pro", lang: "ja", hostOptions }, async env => {
        const go = navigate(env);
        const edit = command.includes("options");
        await ready(env, edit ? "options" : "home");
        await env.wait(350);
        assert.deepEqual(await env.frame.evaluate(currentOutput), settings);
        assert.ok(!env.sent.some(m => m.type === "request-export"));
        assert.ok(!env.sent.some(m => m.type === "update-preferences" && m.preferences.exportSettings));
        if (edit) {
          await go("format:0");
          await go("apply", "home");
          assert.equal(JSON.parse(env.b.poster.getPluginData("piger-export-v1")).exportPackageMode, "psd-with-jpg");
        }
        await download(env, edit ? "psd" : "zip");
        const expected = edit ? "piger-repeat-psd-ja" : "piger-repeat-zip-ja";
        assert.ok(env.b.poster.getRelaunchData()[expected]);
        await go(edit ? "canvas" : "reselect");
        assert.equal(env.b.flags.closed, true);
      });
    }
  });

  test("mini: an old frame's hidden and raster settings don't transfer to a new selection", () =>
    check({ role: "pro", lang: "ko", hostOptions: {
      command: "piger-repeat-zip",
      initialize({ poster }) {
        poster.setPluginData("piger-export-v1", JSON.stringify({
          exportPackageMode: "psd-with-png", hiddenLayerMode: "preserve-hidden",
          textExportMode: "rasterize-text", imageExportMode: "bitmap-only"
        }));
        poster.setRelaunchData({ "piger-repeat-zip": "Saved" });
      }
    } }, async env => {
      await ready(env, "home");
      assert.equal((await env.frame.evaluate(currentOutput)).exportPackageMode, "psd-with-png");
      const other = env.b.node("FRAME", "Not previously exported");
      env.b.page.appendChild(other);
      await env.choose([other]);
      const actual = await env.frame.evaluate(currentOutput);
      assert.equal(actual.exportPackageMode, "psd-only");
      assert.equal(actual.hiddenLayerMode, "ignore-hidden");
      assert.equal(actual.textExportMode, "editable-text");
      assert.equal(actual.imageExportMode, "smart-object-if-possible");
      assert.equal(other.getPluginData("piger-export-v1"), "");
      assert.ok(!env.b.requests.includes("request-export"));
    }));

  const legacyKey = "piger:admin-customer-view:v1", retryKey = "piger:pending-admin-view:v1";
  const enterCustomer = async env => {
    await env.tab("Settings");
    if (!await env.$("#settingsPlanStatusPanel").evaluate(e => e.open))
      await env.click("#settingsPlanStatusPanel > summary");
    await env.click("#pigerCustomerPreview");
    await ready(env, "home");
  };
  const returnToAdmin = async env => {
    await navigate(env)("return");
    await env.$(".topbar").waitFor({ state: "visible" });
    await env.frame.waitForFunction(() => innerHeight === 560);
  };
  function device(viewService, old = [], pending = []) {
    return { role: "admin", viewService, hostOptions: { initialize({ storage }) {
      if (old.length) storage.set(legacyKey, structuredClone(old));
      if (pending.length) storage.set(retryKey, structuredClone(pending));
    } } };
  }

  test("mini: account view migrates once, follows two isolated devices both ways and never grants access", async () => {
    let profile = { mode: null, revision: 0 }, saved;
    const writes = [];
    const viewService = request => {
      if (!request) return profile;
      writes.push(request);
      profile = { mode: request.body.mode, revision: profile.revision + 1 };
      return { ok: true, saved: true, view: profile };
    };
    await check({ role: "admin" }, async env => {
      await enterCustomer(env);
      saved = [...env.b.storage.get(legacyKey)];
    });
    await check(device(viewService), async env => {
      assert.ok(await env.$(".topbar").isVisible());
      assert.equal(writes.length, 0, "an unconfigured device must not seed admin by default");
    });
    await check(device(viewService, saved), async env => {
      await ready(env, "home");
      assert.match(await env.$(".pg-admin").getAttribute("title"), /계정에 저장됨/);
      assert.deepEqual(writes, [{ method: "POST", authorized: true, keepalive: true,
        body: { mode: "customer", ifRevision: 0 } }]);
      assert.deepEqual([...env.b.storage.get(legacyKey)], []);
      assert.deepEqual([...env.b.storage.get(retryKey)], []);
    });
    await check({ ...device(viewService), lang: "en", dark: true, duringLogin: async ({ $ }) => {
      await $(".pg-restore .pg-spinner").waitFor();
      assert.ok(!await $(".topbar").isVisible());
    } }, async env => {
      await ready(env, "home");
      assert.match(await env.$(".pg-admin").getAttribute("title"), /Saved to account/);
      assert.equal(writes.length, 1);
      assert.equal(env.b.storage.has(legacyKey), false);
      await returnToAdmin(env);
      assert.equal(profile.mode, "admin");
      assert.deepEqual(writes.at(-1).body, { mode: "admin" });
    });
    await check({ ...device(viewService, saved), lang: "ja" }, async env => {
      assert.ok(await env.$(".topbar").isVisible());
      assert.deepEqual([...env.b.storage.get(legacyKey)], []);
      assert.equal(writes.length, 2);
      await enterCustomer(env);
      assert.equal(profile.mode, "customer");
      assert.deepEqual(writes.at(-1).body, { mode: "customer" });
      await switchAccount(env, "free");
      await ready(env, "home");
      assert.ok(!await env.$(".pg-admin").isVisible());
      assert.ok(!await env.$("#pigerCustomerPreview").isVisible());
      assert.equal(await env.frame.evaluate(() => window.__PIGER_SAVE_PLUGIN_VIEW__), null);
      await switchAccount(env, "admin");
      await ready(env, "home");
      assert.ok(await env.$(".pg-admin").isVisible());
      assert.equal(writes.length, 3);
      assert.ok(!env.sent.some(m => m.type === "request-export"));
    });
  });

  test("mini: account view retries a failed save only while the account revision still matches", async () => {
    let profile = { mode: "admin", revision: 8 }, pending;
    const writes = [];
    const viewService = request => {
      if (!request) return profile;
      writes.push(request.body);
      if (writes.length === 1) return { ok: false };
      profile = { mode: request.body.mode, revision: profile.revision + 1 };
      return { ok: true, saved: true, view: profile };
    };
    await check(device(viewService), async env => {
      await enterCustomer(env);
      pending = structuredClone(env.b.storage.get(retryKey));
      assert.deepEqual(pending, [{ scope: pending[0].scope, customer: true, revision: 8 }]);
      assert.match(env.b.notifies.at(-1), /다음에 열 때/);
      assert.doesNotMatch(await env.$(".pg-admin").getAttribute("title"), /계정에 저장됨/);
    });
    await check({ ...device(viewService, [], pending), lang: "es" }, async env => {
      await ready(env, "home");
      assert.deepEqual(writes.at(-1), { mode: "customer", ifRevision: 8 });
      assert.deepEqual([...env.b.storage.get(retryKey)], []);
      assert.equal(profile.revision, 9);
    });
    profile = { mode: "admin", revision: 10 };
    await check({ ...device(viewService, [], pending), lang: "zh-CN" }, async env => {
      assert.ok(await env.$(".topbar").isVisible());
      assert.equal(writes.length, 2);
      assert.deepEqual([...env.b.storage.get(retryKey)], []);
    });
    // The other device changes the selection between login and the retry.
    const conflict = request => request
      ? { ok: true, saved: false, view: profile } : { mode: "admin", revision: 8 };
    await check(device(conflict, [], pending), async env => {
      assert.ok(await env.$(".topbar").isVisible());
      assert.deepEqual([...env.b.storage.get(retryKey)], []);
    });
  });

  test("mini: account view rapid changes are serialized and only the final choice clears the retry", async () => {
    let release;
    const writes = [];
    const viewService = async request => {
      if (!request) return { mode: "admin", revision: 1 };
      writes.push(request.body);
      if (writes.length === 1) await new Promise(done => { release = done; });
      return { ok: true, saved: true, view: { mode: request.body.mode, revision: 1 + writes.length } };
    };
    await check(device(viewService), async env => {
      await enterCustomer(env);
      await returnToAdmin(env);
      assert.deepEqual(writes, [{ mode: "customer" }]);
      assert.equal(env.b.storage.get(retryKey)[0].customer, false);
      release();
      await env.frame.waitForFunction(() => document.getElementById("pigerCustomerPreview").title.includes("계정에 저장됨"));
      await env.wait(60);
      assert.deepEqual(writes, [{ mode: "customer" }, { mode: "admin" }]);
      assert.deepEqual([...env.b.storage.get(retryKey)], []);
      assert.ok(await env.$(".topbar").isVisible());
    });
  });

  test("mini: admin view follows this account on reopen and both return controls reset it", async () => {
    const key = "piger:admin-customer-view:v1";
    let saved = [];
    const hostOptions = { initialize({ storage }) { storage.set(key, [...saved]); } };
    const admin = { role: "admin", hostOptions };
    const choose = async env => {
      assert.ok(await env.$(".topbar").isVisible());
      await env.tab("Settings");
      await env.click("#settingsPlanStatusPanel > summary");
      await env.click("#pigerCustomerPreview");
      await ready(env, "home");
      saved = [...env.b.storage.get(key)];
      assert.equal(saved.length, 1);
      assert.match(saved[0], /^[0-9a-f]{8}$/);
    };
    await check(admin, async env => {
      await choose(env);
      await navigate(env)("edit", "edit");
      await navigate(env)("close");
      assert.equal(env.b.flags.closed, true);
    });
    const duringLogin = async ({ $, page, frame }) => {
      await $(".pg-restore .pg-spinner").waitFor({ state: "visible" });
      await frame.waitForFunction(() => innerHeight === 212);
      assert.ok(!await $(".topbar").isVisible());
      assert.ok(!await $(selector("return")).isVisible());
      assert.ok(!await $(selector("export")).isVisible());
      assert.deepEqual(page.viewportSize(), { width: 270, height: 212 });
    };
    await check({ ...admin, dark: true, lang: "en", duringLogin }, async env => {
      const go = navigate(env);
      await ready(env, "home");
      assert.ok(!await env.$(".pg-restore").isVisible());
      assert.deepEqual(env.b.sizes.at(-1), [270, 212]);
      assert.equal(await env.$("#pg-tab-home").getAttribute("aria-selected"), "true");
      assert.ok(await env.$(selector("return")).isVisible());
      assert.equal(await env.frame.evaluate(() => window.__PIGER_WEB_PLAN__.isAdmin), true);
      await env.deliver({ type: "piger-web-auth-state", state: { accessToken: "" } });
      await env.$("#piger-mini").waitFor({ state: "hidden" });
      assert.ok(!await env.$("#pigerCustomerPreview").isVisible());
      await switchAccount(env, "free");
      await ready(env, "home");
      assert.ok(!await env.$(selector("return")).isVisible());
      await go("settings", "settings");
      assert.ok(!await env.$(selector("return")).isVisible());
      await switchAccount(env, "admin");
      await ready(env, "home");
      assert.ok(await env.$(selector("return")).isVisible());
      assert.ok(!env.sent.some(m => m.type === "piger-admin-view" || m.type === "request-export"));
      await go("return");
      await env.$(".topbar").waitFor({ state: "visible" });
      await env.frame.waitForFunction(() => innerHeight === 560);
      assert.equal(env.sent.filter(m => m.type === "piger-admin-view" && m.customer === false).length, 1);
      saved = [...env.b.storage.get(key)];
      assert.deepEqual(saved, []);
      assert.ok(await env.$(".topbar").isVisible());
    });
    await check(admin, choose);
    await check({ ...admin, lang: "ja" }, async env => {
      const go = navigate(env);
      await ready(env, "home");
      await go("settings", "settings");
      await go("return");
      await env.$(".topbar").waitFor({ state: "visible" });
      await env.frame.waitForFunction(() => innerHeight === 560);
      assert.equal(env.sent.filter(m => m.type === "piger-admin-view" && m.customer === false).length, 1);
      saved = [...env.b.storage.get(key)];
      assert.deepEqual(saved, []);
    });
    await check(admin, async env => {
      assert.ok(await env.$(".topbar").isVisible());
      assert.ok(!await env.$("#piger-mini").isVisible());
      assert.deepEqual(env.b.sizes.at(-1), [270, 560]);
    });
  });

  test("mini: a saved layout never bypasses an expired login or applies to a different account", async () => {
    const key = "piger:admin-customer-view:v1";
    const hostOptions = { initialize({ storage }) { storage.set(key, ["0000000a"]); } };
    const duringLogin = async ({ $, frame }) => {
      await $(".pg-restore .pg-spinner").waitFor({ state: "visible" });
      await frame.waitForFunction(() => innerHeight === 212);
    };
    for (const role of ["guest", "admin"]) {
      await check({ role, hostOptions, duringLogin }, async env => {
        if (role === "guest") {
          await env.$("#pigerLoginFirstModal").waitFor();
          assert.ok(await env.$("#exportButton").isDisabled());
          assert.ok(!await env.$("#pigerCustomerPreview").isVisible());
        }
        await env.frame.waitForFunction(() => innerHeight === 560);
        assert.ok(!await env.$("#piger-mini").isVisible());
        assert.ok(await env.$(".topbar").isVisible());
        assert.ok(!env.sent.some(m => m.type === "piger-admin-view" || m.type === "request-export"));
        assert.deepEqual(env.b.storage.get(key), ["0000000a"]);
        if (role === "guest") {
          assert.deepEqual(await env.frame.evaluate(() => window.__localRequests.filter(p => p.includes("psd-usage"))), []);
          await switchAccount(env, "admin");
          await env.frame.waitForFunction(() => !document.getElementById("exportButton").disabled);
          assert.ok(!await env.$("#piger-mini").isVisible());
          assert.ok(!await env.$("#pigerLoginFirstModal").isVisible());
        }
      });
    }
  });

  test("mini: restored admin preview honors a frame's Properties command without exporting", async () => {
    const key = "piger:admin-customer-view:v1";
    let saved;
    await check({ role: "admin" }, async env => {
      await env.tab("Settings");
      await env.click("#settingsPlanStatusPanel > summary");
      await env.click("#pigerCustomerPreview");
      await ready(env, "home");
      saved = [...env.b.storage.get(key)];
    });
    const options = {
      exportPackageMode: "psd-with-jpg", textExportMode: "rasterize-text",
      imageExportMode: "bitmap-only", hiddenLayerMode: "ignore-hidden"
    };
    const hostOptions = { command: "piger-export-options", initialize({ storage, poster }) {
      storage.set(key, saved);
      poster.setPluginData("piger-export-v1", JSON.stringify(options));
      poster.setRelaunchData({ "piger-export-options": "" });
    } };
    await check({ role: "admin", hostOptions }, async env => {
      await ready(env, "options");
      assert.deepEqual(await env.frame.evaluate(currentOutput), options);
      assert.ok(!env.sent.some(m => m.type === "request-export" || m.type === "piger-admin-view"));
      assert.deepEqual([...env.b.storage.get(key)], saved);
    });
  });

  test("mini: admin B preview returns without losing privilege state, customers see no admin commands", () =>
    check({ role: "admin", lang: "ko", dark: true }, async env => {
      const { $, b, frame, tab, click } = env;
      const go = navigate(env);
      assert.ok(await $(".topbar").isVisible());
      await tab("Settings");
      await click("#settingsPlanStatusPanel > summary");
      await click("#pigerCustomerPreview");
      await ready(env, "home");
      assert.equal(await frame.evaluate(() => window.__PIGER_WEB_PLAN__.isAdmin), true);
      await go("edit", "edit");
      await go("all", "all");
      await go("search", "search");
      assert.equal(await frame.locator(".pg-tool-run").count(), userTools.length);
      for (const id of adminOnly) assert.equal(await frame.locator('[data-command="' + id + '"]').count(), 0);
      await go("back", "all");
      await go("groups", "edit");
      await go("home", "home");
      await go("settings", "settings");
      await go("return");
      assert.ok(await $(".topbar").isVisible());
      assert.ok(await $("#pigerCustomerPreview").isVisible());
      assert.deepEqual(b.sizes.at(-1), [270, 560]);
      await switchAccount(env, "free");
      await ready(env, "home");
      assert.ok(!await $("#pigerCustomerPreview").isVisible());
      await go("edit", "edit");
      await go("all", "all");
      await go("search", "search");
      for (const role of ["free", "basic", "pro"]) {
        if (role !== "free") await switchAccount(env, role);
        const ids = await frame.locator(".pg-tool-run").evaluateAll(buttons => buttons.map(b => b.dataset.command));
        assert.deepEqual(ids, userTools);
        const blocked = await frame.locator(".pg-tool-run[data-locked]").evaluateAll(nodes => nodes.map(n => n.dataset.command));
        const expected = role === "free" ? paidTools : role === "basic"
          ? paidTools.filter(id => id !== "aiColorExtractButton") : [];
        assert.deepEqual(blocked, expected);
        if (role !== "pro") {
          await go("tool:typo", "locked");
          assert.ok(!b.requests.includes("run-ai-typo-audit"));
          await go("back", "search");
        }
      }
      await switchAccount(env, "admin");
      assert.ok(await $(".topbar").isVisible());
      assert.deepEqual(b.sizes.at(-1), [270, 560]);
    }));

  test("mini quota: login supplies the balance and unlimited statistics never block this or the next PSD", () =>
    check({ role: "free", lang: "ko" }, async env => {
      const { b, frame } = env;
      await ready(env, "home");
      const reads = await frame.evaluate(() => window.__localRequests.filter(p => p === "/api/plugin/psd-usage"));
      assert.deepEqual(reads, [], "session already had a balance");
      const meter = await useMeter(frame, { remaining: 5, mode: "unlimited-hold" });
      readPsd(await download(env, "psd"), 96, 120);
      await frame.waitForFunction(() => !!window.__finishStats, null, { timeout: 3500 });
      const first = await meter();
      assert.equal(first.charges.length, 1);
      assert.deepEqual(first.completed, first.charges);
      assert.equal(first.deferred, true);
      assert.equal(first.keepalive, true);
      await navigate(env)("back", "home");
      await frame.evaluate(() => { window.__psdMeter.mode = "unlimited-retry"; });
      readPsd(await download(env, "psd"), 96, 120);
      await frame.waitForFunction(() => window.__psdMeter.completed.length === 3, null, { timeout: 3500 });
      await frame.evaluate(() => window.__finishStats());
      await env.wait(100);
      const done = await meter();
      assert.deepEqual(done.releases, []);
      assert.equal(done.charges.length, 2);
      assert.notEqual(done.charges[0][0], done.charges[1][0]);
      assert.deepEqual(done.completed, [done.charges[0], done.charges[1], done.charges[1]]);
      assert.equal(b.requests.filter(m => m === "request-export").length, 2);
      assert.equal(await frame.evaluate(() => window.__PIGER_WEB_ACCOUNT__.user.psdUsage.used), 2);
    }));

  test("mini quota: changing the selection before an unlimited approval neither records nor refunds", () =>
    check({ role: "free" }, async env => {
      const { b, frame } = env;
      await ready(env, "home");
      const meter = await useMeter(frame, { remaining: 5, mode: "unlimited-pause" });
      await navigate(env)("export");
      await frame.waitForFunction(() => !!window.__resumePsd, null, { timeout: 3500 });
      assert.ok(!b.requests.includes("request-export"));
      const other = b.node("FRAME", "Different artboard", 85, 83);
      b.page.appendChild(other);
      await env.choose([other]);
      await frame.evaluate(() => window.__resumePsd());
      await env.wait(200);
      const done = await meter();
      assert.equal(done.charges.length, 1);
      assert.deepEqual(done.releases, []);
      assert.deepEqual(done.completed, []);
      assert.ok(!b.requests.includes("request-export"));
    }));

  test("mini quota: final credit produces a valid PSD in all six languages and blocks the next export", async () => {
    const names = ["2026 Frame", "12 PSD", "al exportar 25 elementos", "86 件を書き出し", "导出 32 个", "Exportar 12 quadros"];
    for (const [index, lang] of languages.entries()) {
      await check({ role: "free", lang, dark: index % 2 === 0, quotaLeft: 1 }, async env => {
        const { b, frame, $, choose } = env;
        const meter = await useMeter(frame, { remaining: 1 });
        b.poster.name = names[index];
        await choose([b.poster]);
        await ready(env, "home");
        const run = $(selector("export"));
        assert.ok(await run.isEnabled());
        await run.focus();
        await run.hover();
        await env.wait(140);
        assert.deepEqual((await meter()).charges, []);
        const source = await download(env, "psd");
        readPsd(source, 96, 120);
        await navigate(env)("back", "home");
        await $(".pg-quota-message").waitFor({ timeout: 3000 });
        assert.ok(await run.isDisabled(), lang);
        assert.deepEqual((await meter()).charges.map(row => row[1]), [1]);
        assert.deepEqual((await meter()).releases, []);
        assert.equal(b.requests.filter(type => type === "request-export").length, 1);
      });
    }
  });

  test("mini quota: three available exports survive tab changes, the fourth stays blocked", () =>
    check({ role: "free", lang: "ko", quotaLeft: 3 }, async env => {
      const { $, frame, b } = env;
      const go = navigate(env);
      const meter = await useMeter(frame, { remaining: 3 });
      for (let i = 1; i <= 3; i++) {
        await go("edit", "edit");
        await go("home", "home");
        readPsd(await download(env, "psd"), 96, 120);
        await go("back", "home");
        assert.equal((await meter()).remaining, 3 - i);
      }
      assert.equal(await $(selector("export")).isDisabled(), true);
      assert.equal(b.requests.filter(type => type === "request-export").length, 3);
      const result = await meter();
      assert.equal(new Set(result.charges.map(row => row[0])).size, 3);
      assert.deepEqual(result.releases, []);
    }));

  test("mini export: cancel the initial image scan and reuse a shared original on the next job", () =>
    check({ role: "free", lang: "ko", quotaLeft: 2 }, async env => {
      const { b, frame, $, sent } = env, go = navigate(env);
      const meter = await useMeter(frame, { remaining: 2 });
      const second = b.node("FRAME", "Second", 96, 120);
      b.page.appendChild(second);
      for (const root of [b.poster, second]) {
        for (let i = 0; i < 8; i++) {
          const layer = b.node("RECTANGLE", "Photo " + i, 20, 16);
          layer.fills = [{ type: "IMAGE", imageHash: "reused", scaleMode: "FILL",
            visible: true, opacity: 1, blendMode: "NORMAL" }];
          root.appendChild(layer);
        }
      }
      await env.choose([b.poster, second]);
      let reads = 0, release;
      const slow = new Promise(resolve => { release = resolve; });
      const original = require("./verify-piger-runtime.js").fixturePNG(110, 85);
      b.api.getImageByHash = () => ({
        async getBytesAsync() {
          if (++reads === 1) await slow;
          return original.slice();
        },
        async getSizeAsync() { return { width: 110, height: 85 }; },
      });
      try {
        await go("export");
        await $(".pg-progress[data-phase=pgAnalyzing]").waitFor();
        assert.equal(reads, 1);
        await go("export");
        await frame.waitForFunction(() => window.__psdMeter.releases.length === 1);
        assert.equal((await meter()).remaining, 2);
        assert.equal(env.downloads.length, 0);
        assert.ok(!b.posts.some(m => m.type === "export-bundle-started"));
        const files = readArchive(await download(env, "zip"));
        for (const bytes of files.values()) readPsd(bytes, 96, 120);
        assert.equal(files.size, 2);
        assert.equal(reads, 2, "one read for the abandoned scan and one for all 16 subsequent layers");
      } finally { release(); }
      await env.wait(150);
      assert.equal(b.posts.filter(m => m.type === "export-bundle-started").length, 1);
      assert.equal(sent.filter(m => m.type === "piger-export-assembled").length, 1);
      assert.equal(env.downloads.length, 1);
      assert.equal((await meter()).remaining, 0);
    }));

  test("mini stages: prefetch once per root, stop during save preparation and retry the entire ZIP", () =>
    check({ role: "free", lang: "ko", quotaLeft: 3 }, async env => {
      const { b, frame, $, sent } = env;
      const meter = await useMeter(frame, { remaining: 3, mode: "pause" });
      const roots = [b.poster];
      for (let i = 2; i <= 3; i++) {
        const other = b.node("FRAME", "Poster-" + i, 96, 120);
        for (let j = 0; j < 9; j++) other.appendChild(b.node("RECTANGLE", "Block-" + j, 24, 18));
        b.page.appendChild(other);
        roots.push(other);
      }
      await env.choose(roots);
      await frame.evaluate(() => {
        window.__stages = [];
        window.__cancelFirstSave = true;
        document.addEventListener("piger:export-stage", e => {
          const { phase, rootIndex } = e.detail;
          const tag = phase + (rootIndex || "");
          if (tag !== window.__stages.at(-1)) window.__stages.push(tag);
          if (phase === "pgSaving" && window.__cancelFirstSave) {
            window.__cancelFirstSave = false;
            document.querySelector("#piger-mini [data-mini-action=export]").click();
          }
        });
      });
      await navigate(env)("export");
      await $(".pg-progress[data-phase=pgServer]").waitFor();
      assert.equal(await $(".pg-progress-label").textContent(), "서버 확인");
      await frame.evaluate(() => { window.__psdMeter.mode = "normal"; window.__resumePsd(); });
      await frame.waitForFunction(() => window.__psdMeter.releases.length === 1);
      assert.equal((await meter()).remaining, 3);
      assert.equal(env.downloads.length, 0);
      assert.equal(sent.filter(m => m.type === "piger-export-assembled").length, 0);
      assert.equal(sent.filter(m => m.type === "request-next-export-root").length, 2);
      assert.deepEqual(await frame.evaluate(() => window.__stages.filter(t => t !== "pgAnalyzing")), [
        "pgAnalyzing1", "pgWriting1", "pgAnalyzing2", "pgWriting2", "pgAnalyzing3", "pgWriting3", "pgSaving",
      ]);
      const files = readArchive(await download(env, "zip"));
      assert.equal(files.size, 3);
      for (const bytes of files.values()) readPsd(bytes, 96, 120);
      assert.equal(sent.filter(m => m.type === "request-next-export-root").length, 4);
      assert.equal(sent.filter(m => m.type === "piger-export-assembled").length, 1);
      assert.deepEqual(b.posts.filter(m => m.type === "export-root-ready").map(m => m.allowNextRoot),
        [true, true, false, true, true, false]);
      assert.equal((await meter()).remaining, 0);
      assert.ok((await $("#piger-mini").innerText()).includes("저장 준비 완료"));
    }));

  test("mini quota: a two-frame ZIP can spend exactly two remaining credits", () =>
    check({ role: "free", lang: "es", quotaLeft: 2 }, async env => {
      const { b, frame } = env;
      const meter = await useMeter(frame, { remaining: 2 });
      const other = b.node("FRAME", "34 Frames", 78, 54);
      b.page.appendChild(other);
      other.appendChild(b.node("RECTANGLE", "Block", 24, 18));
      await env.choose([b.poster, other]);
      const files = readArchive(await download(env, "zip"));
      assert.equal(files.size, 2);
      for (const [name, bytes] of files) {
        const first = name.includes("Poster");
        readPsd(bytes, first ? 96 : 78, first ? 120 : 54);
      }
      assert.deepEqual((await meter()).charges.map(row => row[1]), [2]);
      assert.equal((await meter()).remaining, 0);
      assert.deepEqual((await meter()).releases, []);
    }));

  test("mini quota: server errors and malformed approvals show retry, real denials stay blocked", () =>
    check({ role: "free", quotaLeft: 2 }, async env => {
      const { $, b, frame } = env;
      const meter = await useMeter(frame, { remaining: 2, mode: "offline" });
      for (const mode of ["offline", "malformed", "deny"]) {
        await frame.evaluate(mode => { window.__psdMeter.mode = mode; }, mode);
        await navigate(env)("export");
        await $(".pg-quota-message").waitFor({ timeout: 2500 });
        const denied = mode === "deny";
        assert.equal(await $(selector("export")).isDisabled(), denied);
        assert.match(await $(".pg-quota-message").textContent(), denied ? /남은 횟수/ : /다시 시도/);
        assert.ok(!b.requests.includes("request-export"));
        assert.equal(env.downloads.length, 0);
      }
      assert.equal((await meter()).charges.length, 3);
    }));

  test("mini quota: recover a lost approval with one release key and retry after switching tabs", () =>
    check({ role: "free", quotaLeft: 1, lang: "ko" }, async env => {
      const { $, b, frame } = env;
      const go = navigate(env);
      const meter = await useMeter(frame, { remaining: 1, mode: "lost" });
      await ready(env, "home");
      await go("export");
      await frame.waitForFunction(() => window.__psdMeter.releases.length === 2);
      await $(".pg-quota-message").waitFor({ timeout: 3000 });
      assert.match(await $(".pg-quota-message").textContent(), /다시 시도/);
      const failed = await meter();
      assert.deepEqual(failed.releases, [failed.charges[0][0], failed.charges[0][0]]);
      assert.equal(failed.remaining, 1);
      assert.ok(!b.requests.includes("request-export"));
      await go("edit", "edit");
      await go("home", "home");
      await frame.evaluate(() => { window.__psdMeter.mode = "normal"; });
      readPsd(await download(env, "psd"), 96, 120);
      const done = await meter();
      assert.equal(done.remaining, 0);
      assert.equal(done.charges.length, 2);
      assert.notEqual(done.charges[0][0], done.charges[1][0]);
      assert.equal(b.requests.filter(type => type === "request-export").length, 1);
    }));

  test("mini quota: double activation and a selection change while awaiting approval do not spend an extra credit", () =>
    check({ role: "free", lang: "en", quotaLeft: 1 }, async env => {
      const { b, frame, $ } = env;
      const meter = await useMeter(frame, { remaining: 1, mode: "pause" });
      const other = b.node("FRAME", b.poster.name, 78, 54);
      other.appendChild(b.node("RECTANGLE", "Block", 21, 17));
      b.page.appendChild(other);
      await ready(env, "home");
      await frame.waitForFunction(() => document.querySelector("#piger-mini .pg-save-file:enabled") !== null);
      await $(selector("export")).evaluate(n => {
        if (n.disabled || !n.isConnected) throw new Error("Export was not yet actionable");
        n.click();
        n.click();
      });
      await frame.waitForFunction(() => !!window.__resumePsd, null, { timeout: 3500 });
      assert.equal((await meter()).charges.length, 1);
      const spinner = $("#piger-mini .pg-save-file .pg-spinner");
      await spinner.waitFor({ state: "visible" });
      const progress = $("#piger-mini progress");
      assert.equal(await progress.isVisible(), true);
      assert.equal(await progress.getAttribute("value"), null, "no invented progress before approval");
      assert.equal(await $(selector("export")).isDisabled(), true);
      assert.ok(!b.requests.includes("request-export"));
      const clock = await spinner.evaluate(async node => {
        const anim = node.getAnimations()[0];
        await anim.ready;
        const now = anim.currentTime;
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        return [anim.playState, anim.currentTime > now];
      });
      assert.deepEqual(clock, ["running", true]);
      await env.choose([other]);
      await frame.evaluate(() => { window.__psdMeter.mode = "normal"; window.__resumePsd(); });
      await frame.waitForFunction(() => window.__psdMeter.releases.length === 1, null, { timeout: 4000 });
      assert.ok(!b.requests.includes("request-export"));
      const released = await meter();
      assert.equal(released.releases[0], released.charges[0][0]);
      assert.equal(released.remaining, 1);
      readPsd(await download(env, "psd"), 78, 54);
      assert.equal((await meter()).charges.length, 2);
      assert.equal((await meter()).remaining, 0);
    }));

  test("mini: account quota, cancellation and retry still go through the original export gate", () =>
    check({ role: "free", lang: "en", quotaLeft: 1 }, async env => {
      const { b, $, choose, frame } = env;
      const go = navigate(env);
      const meter = await useMeter(frame, { remaining: 1 });
      const extra = b.node("FRAME", "Second frame");
      b.page.appendChild(extra);
      await choose([b.poster, extra]);
      assert.ok(await $(selector("export")).isDisabled());
      assert.ok(!b.requests.includes("request-export"));
      await choose([b.poster]);
      const original = b.poster.exportAsync;
      let release;
      const hold = new Promise(resolve => { release = resolve; });
      for (const node of [b.poster, ...b.poster.children]) {
        node.exportAsync = async function (opts) {
          await hold;
          return original.call(this, opts);
        };
      }
      try {
        await go("export");
        await $(".pg-progress").waitFor();
        assert.equal(await $(selector("export")).textContent(), "Stop");
        await go("export");
        assert.ok(b.requests.includes("request-export-cancel"));
      } finally { release(); }
      await frame.waitForFunction(() => !document.querySelector(".pg-progress"));
      assert.equal(env.downloads.length, 0);
      assert.deepEqual(b.poster.getRelaunchData(), {});
      await frame.waitForFunction(() => window.__psdMeter.releases.length === 1, null, { timeout: 4000 });
      const restored = await meter();
      assert.equal(restored.remaining, 1);
      assert.equal(restored.releases[0], restored.charges[0][0]);
      readPsd(await download(env, "psd"), 96, 120);
      assert.equal((await meter()).remaining, 0);
    }));

  test("mini: native pin storage, accent and IME search, real tool dialogs and selection checks", async () => {
    let stored;
    await check({ role: "pro", lang: "es" }, async env => {
      const { $, b, frame, choose } = env;
      const go = navigate(env);
      await go("edit", "edit");
      await go("all", "all");
      await go("search", "search");
      const input = $(".pg-query");
      await input.fill("ortografia");
      assert.ok(await $(selector("tool:typo")).isVisible());
      await input.fill("댓글");
      assert.equal(await frame.locator(".pg-tool-run").count(), 1);
      await input.evaluate(n => {
        window.__activeQuery = n;
        n.dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true, data: "댓글" }));
      });
      await choose([b.poster.children[0]]);
      assert.ok(await input.evaluate(n => n === window.__activeQuery), "Keep IME attached on selection updates");
      await input.dispatchEvent("keydown", { key: "Enter", isComposing: true });
      assert.ok(await input.evaluate(n => document.activeElement === n));
      await input.evaluate(n => {
        n.dispatchEvent(new CompositionEvent("compositionend", { bubbles: true, data: "댓글" }));
        delete window.__activeQuery;
      });
      await choose([b.poster]);
      await go("pin:comment");
      assert.equal(await input.inputValue(), "댓글");
      await input.fill("SELECT-TEXT");
      await input.press("Enter");
      assert.ok(await $(selector("tool:selectText")).evaluate(n => document.activeElement === n));
      await go("pin:selectText");
      await go("favorites", "favorites");
      assert.equal(await frame.locator(".pg-saved .pg-tool-run").count(), 2);
      assert.deepEqual(b.sizes.at(-1), [270, 227]);
      await go("tool:comment");
      await $("#commentCopyModal").waitFor();
      assert.deepEqual(b.sizes.at(-1), [270, 560]);
      await frame.evaluate(() => document.querySelector("#commentCopyModal .modal-close, #commentCopyModal [id*=Close]").click());
      await ready(env, "favorites");
      const record = env.sent.findLast(m => m.type === "update-ai-correction-shortcuts");
      assert.deepEqual(record.pinnedIds, ["aiCopyFrameCommentsButton", "aiSelectAllTextButton"]);
      stored = [...b.storage].filter(([name]) => name.includes("shortcuts"));
      assert.ok(stored.length, "Native storage received pins");
      await go("back", "search");
      await go("clear");
      await go("tool:unlock", "guard");
      await choose([b.poster.children[0]]);
      await go("confirm", "changed");
      assert.ok(!b.requests.includes("run-unlock-locked-layers"));
      await go("back", "search");
      await go("tool:unlock", "guard");
      await go("confirm", "search");
      assert.equal(b.requests.filter(r => r === "run-unlock-locked-layers").length, 1);
    });
    await check({ role: "pro", lang: "zh-CN", hostOptions: {
      initialize({ storage }) { for (const [k, v] of stored) storage.set(k, v); }
    } }, async env => {
      const go = navigate(env);
      await go("edit", "edit");
      await go("all", "all");
      await go("favorites", "favorites");
      assert.equal(await env.frame.locator(".pg-saved .pg-tool-run").count(), 2);
      await go("pin:comment");
      await go("pin:selectText");
      assert.equal(await env.frame.locator(".pg-saved .pg-tool-run").count(), 0);
      assert.deepEqual(env.sent.findLast(m => m.type === "update-ai-correction-shortcuts").pinnedIds, []);
    });
  });

  test("mini: free and Basic gates, native palette and offline video format conversion", async () => {
    await check({ role: "free" }, async env => {
      const { frame, page, b, $, wait } = env;
      const go = navigate(env);
      await go("edit", "edit");
      await go("category-3", "category-3");
      assert.equal(await $(selector("tool:palette") + " .pg-pro").textContent(), "Basic");
      await go("tool:palette", "locked");
      assert.match(await $("#piger-mini").innerText(), /Basic/);
      assert.ok(!b.requests.includes("request-ai-color-extract-source"));
      await go("back", "category-3");
      await switchAccount(env, "basic");
      await go("tool:palette");
      await wait(500);
      const group = b.created.find(n => n.type === "GROUP");
      assert.ok(group && group.children.length > 0 && group.children.every(n => n.type === "RECTANGLE"));
      await go("back", "edit");
      await go("category-4", "category-4");
      // Locally generated test pattern. No camera, file system or network input.
      const bytes = await frame.evaluate(async () => {
        const canvas = document.createElement("canvas");
        canvas.width = 64;
        canvas.height = 48;
        const ctx = canvas.getContext("2d");
        const stream = canvas.captureStream(12);
        const rec = new MediaRecorder(stream, { mimeType: "video/webm;codecs=vp8" });
        const chunks = [];
        rec.ondataavailable = e => chunks.push(e.data);
        const stop = new Promise(resolve => { rec.onstop = resolve; });
        rec.start();
        for (let i = 0; i < 9; i++) {
          ctx.fillStyle = i % 2 ? "#2f4abd" : "#33ed77";
          ctx.fillRect(0, 0, 64, 48);
          await new Promise(resolve => setTimeout(resolve, 100));
        }
        rec.stop();
        await stop;
        stream.getTracks().forEach(track => track.stop());
        return Array.from(new Uint8Array(await new Blob(chunks).arrayBuffer()));
      });
      for (const format of ["gif", "apng"]) {
        const [choice] = await Promise.all([page.waitForEvent("filechooser"), go("tool:" + format)]);
        assert.equal(await choice.element().getAttribute("id"), "aiVideoToGifInput");
        const pending = page.waitForEvent("download", { timeout: 16000 });
        await choice.setFiles({ name: "piger-check.webm", mimeType: "video/webm", buffer: Buffer.from(bytes) });
        const converted = await pending;
        const data = fs.readFileSync(await converted.path());
        if (format === "gif") {
          assert.match(data.subarray(0, 6).toString(), /^GIF8[79]a$/);
          assert.equal(data.readUInt16LE(6), 64);
          assert.equal(data.readUInt16LE(8), 48);
        } else {
          assert.equal(data.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
          const control = data.indexOf("acTL");
          assert.ok(control > 0 && data.readUInt32BE(control + 4) > 1);
        }
        await wait(1450);
      }
    });
  });

  test("mini pin order: drag across rows, cancel, reorder quick pins and reopen with native storage", async () => {
    let saved;
    const start = ["comment", "rename", "unlock", "split", "guide", "detach"];
    const keys = nodes => nodes.map(n => n.dataset.tool);
    const shelf = ".pg-pin-shelf .pg-tile";
    const quick = ".pg-shortcuts .pg-run";
    const rows = ".pg-saved .pg-tool-run";
    await check({ role: "pro", lang: "ko" }, async env => {
      const { page, frame, $, sent, b } = env, go = navigate(env);
      const ids = selector => frame.locator(selector).evaluateAll(keys);
      const updates = () => sent.filter(m => m.type === "update-ai-correction-shortcuts");
      async function drag(selector, from, to, cancel) {
        const list = frame.locator(selector);
        const a = await list.nth(from).boundingBox(), z = await list.nth(to).boundingBox();
        await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
        await page.mouse.down();
        await page.mouse.move(z.x + z.width / 2, z.y + z.height / 2, { steps: 7 });
        assert.equal(await $("#piger-mini[data-reordering]").count(), 1);
        assert.equal(await $(".pg-hover-card").count(), 0);
        if (cancel === "escape") await page.keyboard.press("Escape");
        if (cancel === "outside") await page.mouse.move(3, 8);
        await page.mouse.up();
        await env.wait(90);
        assert.equal(await $("#piger-mini[data-reordering]").count(), 0);
        assert.equal(await $("[data-moving]").count(), 0);
      }
      await go("edit", "edit");
      await go("addPins");
      for (const k of start.slice().reverse()) await go("pin:" + k);
      await go("pickPins", "edit");
      assert.deepEqual(await ids(shelf), start);
      const count = updates().length;
      await drag(shelf, 0, 4, "escape");
      await drag(shelf, 3, 0, "outside");
      assert.equal(updates().length, count);
      assert.deepEqual(await ids(shelf), start);
      await drag(shelf, 4, 0);
      assert.deepEqual(await ids(shelf), ["guide", "comment", "rename", "unlock", "split", "detach"]);
      await drag(shelf, 1, 5);
      assert.deepEqual(await ids(shelf), ["guide", "rename", "unlock", "split", "detach", "comment"]);
      await go("all", "all");
      await drag(quick, 2, 0);
      assert.deepEqual(await ids(quick), ["unlock", "guide", "rename"]);
      await go("favorites", "favorites");
      assert.deepEqual(await ids(rows), ["unlock", "guide", "rename", "split", "detach", "comment"]);
      await drag(rows, 1, 3);
      await go("pgMoveUp:detach");
      assert.deepEqual(await ids(rows), ["unlock", "rename", "split", "detach", "guide", "comment"]);
      assert.equal(updates().length, count + 5);
      assert.ok(!b.requests.some(n => n.startsWith("run-")));
      saved = [...b.storage].filter(([key]) => key.includes("shortcuts"));
      assert.deepEqual(Array.from(saved[0][1]), updates().at(-1).pinnedIds);
    });
    await check({ role: "pro", lang: "es", dark: true, hostOptions: {
      initialize({ storage }) { for (const [k, v] of saved) storage.set(k, v); },
    } }, async env => {
      const go = navigate(env);
      await go("edit", "edit");
      assert.deepEqual(await env.frame.locator(shelf).evaluateAll(keys),
        ["unlock", "rename", "split", "detach", "guide", "comment"]);
      await go("quick:unlock", "guard");
    });
  });

  test("mini commands: PSD comes first, pin clicks work and number keys never run tools", () =>
    check({ role: "pro", dark: true, lang: "ko" }, async env => {
      const { frame, $, page, sent, b } = env;
      const go = navigate(env);
      const pinChanges = () => sent.filter(m => m.type === "update-ai-correction-shortcuts").map(m => m.pinnedIds);
      const quick = () => frame.locator("#piger-mini .pg-run").evaluateAll(ns => ns.map(n => n.dataset.tool));
      await ready(env, "home");
      const tabs = frame.locator("#piger-mini [role=tab]");
      assert.deepEqual(await tabs.allTextContents(), ["PSD 변환", "편집하기"]);
      assert.equal(await tabs.first().getAttribute("aria-selected"), "true");
      assert.deepEqual(await quick(), []);
      await tabs.first().press("ArrowRight");
      await ready(env, "edit");
      assert.equal(await tabs.last().getAttribute("aria-selected"), "true");
      await tabs.last().press("ArrowLeft");
      await ready(env, "home");
      await go("edit", "edit");
      assert.equal(await $(selector("foldPins")).getAttribute("aria-expanded"), "true");
      assert.equal(await frame.locator(".pg-directory .pg-row").count(), 5);
      assert.ok(await $(selector("addPins")).isVisible());
      await go("all", "all");
      assert.deepEqual(await quick(), []);
      for (const id of ["palette", "originalSize", "clearTypo"]) {
        assert.equal(await $(selector("tool:" + id)).isVisible(), true);
      }
      for (const key of ["1", "2", "3"]) await page.keyboard.press(key);
      assert.equal(await $("#piger-mini").getAttribute("data-page"), "all");
      assert.ok(!b.requests.some(n => n.startsWith("run-")));
      assert.deepEqual(pinChanges(), []);
      await go("pickPins");
      await go("pin:split");
      await go("pickPins");
      assert.deepEqual(pinChanges(), [["aiSplitLongFrameButton"]]);
      assert.deepEqual(await quick(), ["split"]);
      await go("pickPins");
      await go("pin:unlock");
      await go("pin:rename");
      await go("pickPins");
      assert.deepEqual(await quick(), ["rename", "unlock", "split"]);
      await $(".pg-run").focus();
      for (const key of ["1", "2", "3"]) await page.keyboard.press(key);
      assert.equal(await $("#piger-mini").getAttribute("data-page"), "all");
      assert.equal(await frame.locator(".pg-run [aria-keyshortcuts],.pg-run[aria-keyshortcuts],.pg-run .pg-key").count(), 0);
      await go("quick:unlock", "guard");
      assert.deepEqual(b.sizes.at(-1), [270, 212]);
      assert.equal(await $(".pg-confirmation .pg-reminder").textContent(), "01 / Poster");
      await page.keyboard.press("Escape");
      await ready(env, "all");
      await go("pickPins");
      await go("pin:split");
      await go("pickPins");
      assert.deepEqual(pinChanges().at(-1), ["aiUnlockLockedLayersButton", "aiFindReplaceLayerNamesButton"]);
      assert.deepEqual(await quick(), ["rename", "unlock"]);
      await page.keyboard.press("/");
      await ready(env, "search");
      const search = $(".pg-query");
      assert.equal(await search.evaluate(n => n === document.activeElement), true);
      const bounds = await frame.evaluate(() => {
        const group = document.querySelector(".pg-found");
        const rows = group.querySelectorAll(".pg-tool-line");
        return rows[1].getBoundingClientRect().bottom <= group.getBoundingClientRect().bottom + .1;
      });
      assert.ok(bounds, "both initial rows fit above the footer");
      await search.fill("이름");
      await $(selector("tool:rename")).hover();
      await $(".pg-hover-card[data-clip=rename]").waitFor({ state: "visible" });
      await search.press("Escape");
      assert.equal(await search.inputValue(), "");
      assert.equal(await $(".pg-hover-card").count(), 0);
      await search.press("Escape");
      await ready(env, "all");
      await page.mouse.move(0, 0);
      await $(".pg-run").focus();
      await page.keyboard.press("1");
      assert.equal(await $("#layerNameReplaceModal").isVisible(), false);
      await go("quick:rename");
      await $("#layerNameReplaceModal").waitFor({ state: "visible" });
      await frame.waitForFunction(() => document.activeElement.id === "layerNameFindInput");
      await page.keyboard.type("123/");
      assert.equal(await $("#layerNameFindInput").inputValue(), "123/");
      assert.ok(!b.requests.some(n => n.startsWith("run-")));
    }));

  test("mini motion: favorites, grouped tools, search and pinned buttons support real mouse hovers", () =>
    check({ role: "pro", lang: "ko" }, async env => {
      const { $, page, frame, b } = env;
      const go = navigate(env);
      const hover = async (action, key) => {
        await $(selector(action)).hover();
        const card = $(".pg-hover-card[data-clip=" + key + "]");
        await card.waitFor({ state: "visible" });
        const box = await card.boundingBox(), rect = await $(selector(action)).boundingBox();
        assert.ok(box.y >= 0 && box.y + box.height <= page.viewportSize().height);
        assert.ok(box.y + box.height <= rect.y || rect.y + rect.height <= box.y);
        assert.equal(await frame.locator(".pg-hover-card").count(), 1);
        await page.mouse.move(1, 1);
        await card.waitFor({ state: "detached" });
      };
      await go("edit", "edit");
      await go("addPins");
      for (const k of ["unlock", "rename", "comment", "split"]) await go("pin:" + k);
      await go("pickPins");
      const pins = frame.locator(".pg-pin-shelf .pg-tile");
      assert.deepEqual(await pins.evaluateAll(nodes => nodes.map(n => n.dataset.tool)), ["split", "comment", "rename", "unlock"]);
      assert.equal(await frame.locator(".pg-fav-key,.pg-pin-shelf [aria-keyshortcuts]").count(), 0);
      await hover("quick:comment", "comment");
      await go("foldPins");
      assert.equal(await $(selector("foldPins")).getAttribute("aria-expanded"), "false");
      assert.equal(await pins.count(), 0);
      await env.choose([b.poster]);
      assert.equal(await $(selector("foldPins")).getAttribute("aria-expanded"), "false");
      await go("home", "home");
      await go("edit", "edit");
      assert.equal(await $(selector("foldPins")).getAttribute("aria-expanded"), "true");
      assert.equal(await pins.count(), 4);
      await go("all", "all");
      assert.equal(await frame.locator(".pg-run").count(), 3);
      await hover("quick:comment", "comment");
      await go("favorites", "favorites");
      assert.equal(await frame.locator(".pg-saved .pg-tool-run").count(), 4);
      await hover("tool:unlock", "unlock");
      await go("search", "search");
      await hover("tool:unlock", "unlock");
      await go("edit", "edit");
      await go("category-0", "category-0");
      await hover("tool:comment", "comment");
      assert.ok(!b.requests.some(n => n.startsWith("run-")));
    }));

  test("mini motion: the admin's native command and its shortcut preview without executing", () =>
    check({ role: "admin", lang: "ko" }, async env => {
      const { $, tab, click, page, frame, b } = env;
      await tab("Ai");
      await click('[data-pb-group="0"] summary');
      const preview = $(".pg-native-clip[data-clip=unlock]");
      await $("#aiUnlockLockedLayersButton").hover();
      await preview.waitFor({ state: "visible" });
      await frame.waitForFunction(() => !!document.querySelector(".pg-native-clip .pg-stage[data-step='1']"));
      await page.mouse.move(1, 1);
      await preview.waitFor({ state: "detached" });
      await click('[data-pb-group="0"] .ai-correction-action-pin');
      await $("button[data-shortcut-for=aiUnlockLockedLayersButton]").hover();
      await preview.waitFor({ state: "visible" });
      await tab("Settings");
      await preview.waitFor({ state: "detached" });
      assert.ok(!b.requests.some(n => n.startsWith("run-")));
    }));

  test("mini motion: all language-neutral four-step clips in both themes, rapid exit and reduced motion", async () => {
    for (const dark of [false, true]) {
      await check({ role: "pro", lang: "ko", dark }, async env => {
        const { frame, $, page, b } = env;
        await ready(env, "home");
        await navigate(env)("edit", "edit");
        await navigate(env)("all", "all");
        await frame.evaluate(() => {
          window.__routeProbe = [];
          // Reproduce the Figma Desktop iframe mismatch. Real pointer events
          // arrive, but JS :hover checks on the button are unreliable.
          const match = Element.prototype.matches;
          Element.prototype.matches = function (selector) {
            if (selector.includes(":hover") && this.dataset.tool) return false;
            return match.call(this, selector);
          };
        });
        const tiles = await frame.locator("#piger-mini .pg-tile").evaluateAll(nodes => nodes.map(b => {
          const r = b.getBoundingClientRect();
          return { key: b.dataset.tool, x: r.left + r.width / 2, y: r.top + r.height / 2 };
        }));
        assert.equal(new Set(tiles.map(t => t.key)).size, userTools.length);
        // Advance only the local browser clock. Actual pointer hit testing and the
        // production event listeners, DOM and four animation poses remain live.
        const start = Date.now();
        await page.clock.install({ time: new Date(start) });
        await page.clock.pauseAt(new Date(start + 3000));
        const state = () => frame.evaluate(() => {
          const root = document.getElementById("piger-mini");
          const card = root.querySelector(".pg-hover-card");
          if (!card) return null;
          const stage = card.querySelector(".pg-stage");
          const neon = "rgb(44, 255, 116)";
          const parts = [...stage.querySelectorAll("span")];
          const green = parts.filter(n => n.style.backgroundColor === neon || n.style.color === neon);
          // APNG has a hollow neon ring. Its transparent center must stay clear.
          const rings = parts.filter(n => n.style.boxShadow.includes(neon));
          return {
            key: card.dataset.clip, phase: Number(stage.dataset.step), text: stage.textContent,
            count: root.querySelectorAll("[data-previewing]").length,
            overflow: root.querySelectorAll(".pg-full-name").length,
            green: green.length, rings: rings.length, outlines: green.filter(n => n.style.boxShadow !== "none").length,
            parts: stage.childElementCount,
          };
        });
        for (const { key, x, y } of tiles) {
          await page.mouse.move(x, y);
          let accent = 0;
          for (const [phase, elapsed] of [170, 260, 420, 420].entries()) {
            await page.clock.fastForward(elapsed);
            const view = await state();
            assert.ok(view, key + " preview missing");
            assert.equal(view.key, key);
            assert.equal(view.phase, phase, key + " step");
            assert.equal(view.text, "");
            assert.equal(view.count, 1);
            assert.equal(view.overflow, 0);
            assert.ok(view.parts > 0);
            assert.equal(view.outlines, 0, key + " neon outline");
            if (key === "apng") assert.equal(view.rings, 1);
            accent += view.green + view.rings;
          }
          assert.ok(accent > 0, key + " has a neon action");
          await page.clock.fastForward(795);
          assert.equal((await state()).phase, 0, key + " replays while the pointer stays");
        }
        await page.mouse.move(1, 1);
        await page.clock.fastForward(450);
        assert.equal(await state(), null);
        await page.mouse.move(tiles[0].x, tiles[0].y);
        await page.clock.fastForward(110);
        await page.mouse.move(1, 1);
        await page.clock.fastForward(500);
        assert.equal(await state(), null);
        await page.emulateMedia({ reducedMotion: "reduce" });
        const comment = tiles.find(t => t.key === "comment");
        const full = await $(selector("tool:comment")).getAttribute("aria-label");
        await $(selector("tool:comment")).evaluate(n => { n.querySelector(".pg-label").textContent = "W".repeat(55); });
        await page.mouse.move(comment.x, comment.y);
        await page.clock.fastForward(400);
        assert.equal((await state()).phase, 3);
        assert.equal(await $(".pg-full-name").textContent(), full);
        await page.mouse.move(0, 0);
        await page.clock.fastForward(160);
        assert.equal(await $(".pg-full-name").count(), 0);
        assert.equal(await state(), null);
        await page.clock.resume();
        assert.deepEqual(await frame.evaluate(() => window.__routeProbe), []);
        assert.ok(!b.requests.some(n => n.startsWith("run-")));
      });
    }
  });

  test("mini matrix: six languages, two themes, all tool routes and visible typography", async () => {
    const issues = [];
    let screens = 0, actions = 0, searches = 0, hints = 0;
    const descriptions = fs.readFileSync(path.join(__dirname, "piger-ui", "strings.js"), "utf8")
      .split(/\r?\n/).filter(line => line.startsWith("hint_")).map(line => line.split("|"));
    assert.equal(descriptions.length, userTools.length);
    const words = fs.readFileSync(path.join(__dirname, "piger-ui", "strings.js"), "utf8")
      .split(/\r?\n/).filter(s => /^(tile|row|find)_/.test(s)).map(s => s.split("|"));
    assert.equal(words.length, 3 * userTools.length);
    const outputPath = process.env.PIGER_MINI_QA;
    if (outputPath) fs.mkdirSync(outputPath, { recursive: true });
    const captures = [];
    // Optional visual fixture from the approved design source. It never ships
    // in the plugin, and the regular test suite needs no image dependency.
    let hostOptions;
    if (process.env.PIGER_QA_POSTER) {
      const sharp = require("sharp");
      const samples = new Map();
      for (const size of [112, 416])
        samples.set(size, await sharp(process.env.PIGER_QA_POSTER).resize({ height: size }).png().toBuffer());
      hostOptions = { initialize({ poster }) {
        poster.resize(1080, 1350);
        const fallback = poster.exportAsync;
        poster.exportAsync = async function (options) {
          const sample = samples.get(options.constraint?.value);
          return sample ? new Uint8Array(sample) : fallback.call(this, options);
        };
      } };
    }
    for (const lang of languages) for (const theme of modes) {
      const dark = theme === "dark";
      await check({ role: "pro", lang, dark, hostOptions }, async env => {
        const { frame, page, $, b, wait } = env;
        const go = async (name, view) => {
          await activate(frame, selector(name));
          if (view) await ready(env, view);
        };
        const record = async (label, height) => {
          await ready(env, await $("#piger-mini").getAttribute("data-page"));
          const meta = await frame.evaluate(() => {
            const root = document.getElementById("piger-mini");
            const errors = [];
            const mode = getComputedStyle(root).colorScheme;
            const box = root.getBoundingClientRect();
            if (Math.abs(box.width - 270) > .1 || root.scrollWidth > 270 ||
                Math.ceil(box.height) !== innerHeight || innerWidth !== 270)
              errors.push(["size", box.width, root.scrollWidth, box.height, innerWidth, innerHeight]);
            const nodes = root.querySelectorAll(".pg-title,.pg-small,.pg-label,.pg-name,.pg-tip,.pg-number," +
              ".pg-pro,.pg-file,.pg-group-label,.pg-count,.pg-blank-title,.pg-row,.pg-pin,.pg-icon,button,input," +
              ".pg-balance,.pg-quota-message,.pg-key,.pg-plan-mark,.pg-heading,.pg-pin-help,.pg-run");
            for (const n of nodes) {
              if (!n.getClientRects().length) continue;
              const r = n.getBoundingClientRect();
              const str = n.textContent.trim().slice(0, 42);
              if (r.width && (r.left < -.6 || r.right > 270.6 || n.scrollWidth > n.clientWidth + 1 ||
                  n.scrollHeight > n.clientHeight + 1))
                errors.push(["bounds", n.className, str, n.clientWidth, n.scrollWidth, n.clientHeight, n.scrollHeight]);
              if (n.classList.contains("pg-label") && n.closest(".pg-tool-run,.pg-term,.pg-link,.pg-primary,.pg-all")) {
                const range = document.createRange();
                range.selectNodeContents(n);
                const text = range.getBoundingClientRect();
                const target = n.closest("button").getBoundingClientRect();
                if (text.left < target.left - .5 || text.right > target.right + .5 ||
                  text.height > target.height + .5 || text.height > 22)
                  errors.push(["text", str, text.width, text.height, target.width]);
              }
              if (n.tagName === "BUTTON" && !str && !n.getAttribute("aria-label"))
                errors.push(["button name", n.dataset.miniAction]);
            }
            const tip = root.querySelector(".pg-search-box .pg-tip");
            if (tip && tip.getBoundingClientRect().bottom > tip.parentNode.getBoundingClientRect().bottom)
              errors.push(["search help"]);
            const main = root.querySelector(".pg-primary");
            const charcoal = main?.closest(".pg-convert") && mode === "light" ? "rgb(52, 56, 63)" : "rgb(60, 64, 70)";
            if (main && !main.disabled && getComputedStyle(main.parentNode).backgroundColor !== charcoal)
              errors.push(["charcoal primary"]);
            const tiles = root.querySelectorAll(".pg-tile");
            for (const button of tiles) {
              const st = getComputedStyle(button);
              const grid = button.closest(".pg-tiles");
              const wide = grid && button.matches(":nth-child(n+33)");
              if (st.width !== (wide ? "80px" : "59px") || st.height !== (grid ? "40px" : "46px") || st.borderRadius !== "5px")
                errors.push(["grid cell", button.dataset.command, st.width, st.height, st.borderRadius]);
            }
            return { errors, mode, width: innerWidth, height: innerHeight, page: root.dataset.page };
          });
          if (height && meta.height !== height) meta.errors.push(["height", height, meta.height]);
          if (meta.mode !== theme) meta.errors.push(["mode", meta.mode, theme]);
          if (meta.errors.length) issues.push({ lang, theme, label, errors: meta.errors });
          screens++;
          if (outputPath) {
            const file = lang.toLowerCase() + "-" + theme + "-" + label + ".png";
            // Capture actual iframe pixels. Sample nodes exist in this test host only.
            await page.screenshot({ path: path.join(outputPath, file) });
            captures.push({ lang, theme, label, file, ...meta });
          }
        };
        await ready(env, "home");
        await page.mouse.move(1, 1);
        await $("#piger-mini .pg-convert .pg-primary").waitFor();
        assert.deepEqual(await frame.locator(".pg-work-tab").evaluateAll(ns =>
          ns.map(n => [n.dataset.miniAction, n.getAttribute("aria-selected")])), [["home", "true"], ["edit", "false"]]);
        assert.equal(await frame.locator("#piger-mini .pg-run").count(), 0);
        await record("01-home", 212);
        await go("expanded", "expanded");
        await wait(100);
        await record("02-preview");
        await go("summary", "summary");
        await record("03-selection");
        await go("options", "options");
        await record("04-options");
        await go("format:1");
        await go("layers");
        await record("05-layers");
        await go("back", "summary");
        await go("back", "expanded");
        await go("shrink", "home");
        await go("import", "import");
        await record("06-import");
        await go("back", "home");
        await go("settings", "settings");
        await record("07-settings");
        await go("theme", "theme");
        await record("08-theme");
        await go("back", "settings");
        await go("language", "language");
        await record("09-language");
        await go("back", "settings");
        await go("back", "home");
        await go("edit", "edit");
        assert.equal(await $(selector("foldPins")).getAttribute("aria-expanded"), "true");
        await record("10-edit", 387);
        await go("all", "all");
        const keys = await frame.locator("#piger-mini .pg-tile").evaluateAll(ns => ns.map(n => n.dataset.tool));
        assert.equal(keys.length, userTools.length);
        assert.equal(await frame.locator("#piger-mini .pg-run").count(), 0);
        await record("11-tools", 560);
        await page.keyboard.press("Tab");
        const phrases = Object.fromEntries(descriptions.map(([key, ...values]) =>
          [key.slice(5), values[languages.indexOf(lang)]]));
        const hintPass = await frame.evaluate(phrases => {
          const root = document.getElementById("piger-mini");
          let count = 0;
          const errors = [];
          for (const tile of root.querySelectorAll(".pg-tile")) {
            const key = tile.dataset.tool;
            tile.focus({ preventScroll: true });
            const card = root.querySelector(".pg-hover-card");
            const hint = card?.querySelector(".pg-film-hint");
            if (!hint || !phrases[key] || card.dataset.clip !== key || hint.textContent !== phrases[key] ||
                tile.getAttribute("aria-description") !== phrases[key]) {
              errors.push([key, "missing or wrong hint"]);
              continue;
            }
            const film = card.querySelector(".pg-film");
            const bounds = card.getBoundingClientRect(), edge = film.getBoundingClientRect().left;
            if (film.textContent || bounds.bottom > tile.getBoundingClientRect().top)
              errors.push([key, "film or overlap"]);
            for (const line of [hint, card.querySelector(".pg-film-name")]) {
              const range = document.createRange();
              range.selectNodeContents(line);
              const r = range.getBoundingClientRect();
              if (r.left < bounds.left || r.right > edge - 2 || r.top < bounds.top || r.bottom > bounds.bottom ||
                  line.scrollWidth > line.clientWidth + 1 || range.getClientRects().length !== 1)
                errors.push([key, line.textContent, line.clientWidth, line.scrollWidth, r.right, edge]);
            }
            count++;
          }
          document.activeElement?.blur();
          return { errors, count };
        }, phrases);
        hints += hintPass.count;
        if (hintPass.errors.length) issues.push({ lang, theme, label: "hints", errors: hintPass.errors });
        await go("groups", "edit");
        const groups = [8, 8, 8, 9, 2];
        let total = 0;
        for (let i = 0; i < groups.length; i++) {
          await go("category-" + i, "category-" + i);
          const ids = await frame.locator(".pg-tool-run").evaluateAll(ns => ns.map(n => n.dataset.command));
          assert.deepEqual(ids, userTools.slice(total, total + groups[i]));
          total += ids.length;
          await record("1" + (i + 2) + "-category-" + i, 86 + groups[i] * 38);
          await go("back", "edit");
        }
        await go("favorites", "favorites");
        await record("17-empty");
        await go("search", "search");
        await record("18-search", 269);
        const results = frame.locator(".pg-found .pg-tool-run");
        assert.equal(await results.count(), userTools.length);
        const counts = [9, 10, 10, 2, 8, 1, 3, 5];
        for (let i = 0; i < counts.length; i++) {
          if (i > 0) await go("clear");
          await go("term:" + i);
          assert.equal(await results.count(), counts[i]);
        }
        await go("clear");
        await go("term:5");
        await go("pin:comment");
        await record("19-keyword", 269);
        const search = $(".pg-query");
        await search.fill("select text");
        await go("pin:selectText");
        await search.fill("zzzz-no-such-tool");
        await record("20-no-match", 269);
        await go("clear");
        await go("favorites", "favorites");
        await record("21-favorites", 227);
        await go("back", "edit");
        assert.equal(await frame.locator(".pg-pin-shelf .pg-tile").count(), 2);
        await go("all", "all");
        await go("search", "search");
        // Check the localized tile, quick row and alternate term for every tool.
        const vocabulary = Object.fromEntries(words.map(([key, ...values]) => [key, values[languages.indexOf(lang)]]));
        const scan = await frame.evaluate(({ vocabulary, keys }) => {
          const root = document.getElementById("piger-mini");
          const field = root.querySelector(".pg-query");
          const errors = [];
          let searches = 0;
          for (const group of ["tile_", "row_", "find_"]) for (const key of keys) {
            const text = vocabulary[group + key];
            if (!text) { errors.push([key, group, "missing"]); continue; }
            field.value = text;
            field.dispatchEvent(new Event("input", { bubbles: true }));
            const first = root.querySelector(".pg-tool-run");
            const label = first?.querySelector(".pg-label");
            if (first?.dataset.tool !== key || label.scrollWidth > label.clientWidth + 1)
              errors.push([key, text, first?.dataset.tool, label?.scrollWidth, label?.clientWidth]);
            searches++;
          }
          field.value = "";
          field.dispatchEvent(new Event("input", { bubbles: true }));
          return { errors, searches };
        }, { vocabulary, keys });
        assert.deepEqual(scan.errors, [], lang + "/" + theme);
        searches += scan.searches;
        const routes = await frame.evaluate(async () => {
          const root = document.getElementById("piger-mini");
          const all = () => [...root.querySelectorAll(".pg-tool-run")];
          const expected = all().map(b => ({ command: b.dataset.command, text: b.querySelector(".pg-label").textContent }));
          const seen = [], bad = [];
          const tick = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
          // Stop precisely at each native command boundary. The matrix verifies
          // routing, not AI billing, destructive edits or third-party services.
          window.__routeProbe = seen;
          try {
            for (const item of expected) {
              const field = root.querySelector(".pg-query");
              field.value = item.text;
              field.dispatchEvent(new Event("input", { bubbles: true }));
              const first = all()[0];
              if (!first || first.dataset.command !== item.command || first.disabled) {
                bad.push(item);
                continue;
              }
              first.click();
              await tick();
              if (root.dataset.page === "guard") {
                root.querySelector('[data-mini-action="confirm"]').click();
                await tick();
              }
            }
          } finally { delete window.__routeProbe; }
          return { seen, bad };
        });
        assert.deepEqual(routes.bad, [], lang + "/" + theme);
        assert.deepEqual(routes.seen, userTools);
        assert.ok(!b.requests.some(n => n.startsWith("run-")));
        actions += routes.seen.length;
        await go("clear");
        await go("back", "all");
        await go("groups", "edit");
        await go("home", "home");
        await env.choose([]);
        await record("22-no-selection");
        await env.choose([b.poster]);
        const psd = await download(env, "psd");
        await wait(100);
        await record("23-result");
        await go("back", "home");
        await go("import", "import");
        await fileInput(env, { name: "Poster.psd", mimeType: "image/vnd.adobe.photoshop", buffer: psd }, "ready");
        await record("24-place");
      });
    }
    if (outputPath) fs.writeFileSync(path.join(outputPath, "checks.json"),
      JSON.stringify({ screens, actions, searches, hints, issues, captures }, null, 2));
    const runs = languages.length * modes.length;
    assert.equal(screens, 24 * runs);
    assert.equal(actions, userTools.length * runs);
    assert.equal(searches, 3 * userTools.length * runs);
    assert.equal(hints, userTools.length * runs, JSON.stringify(issues.slice(0, 3)));
    assert.deepEqual(issues.slice(0, 8), [], JSON.stringify(issues.slice(0, 5)));
  });
};
