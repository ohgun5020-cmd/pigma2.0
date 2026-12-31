"use strict";

// Exercise the shipped HTML and manifest runtime in the same offline host as
// the PSD suite. Only scene rasterization and the signed-in account are mocked.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { fixturePNG } = require("./verify-piger-runtime.js");

function sample(width, height) {
  return fixturePNG(width, height, (x, y) => {
    const rgb = Math.imul(0x9e3779b1, x + y * width) & 0xffffff00;
    return (rgb | (x % 4) * 85) >>> 0;
  });
}
function raster(node, pixels = sample) {
  const renders = [];
  node.exportAsync = async function (options) {
    const size = options.constraint;
    if (size.type === "SCALE" || size.type === "WIDTH") {
      renders.push(options);
      const scale = size.type === "SCALE" ? size.value : size.value / this.width;
      return pixels(Math.round(this.width * scale), Math.round(this.height * scale));
    }
    return fixturePNG(10, 10);
  };
  return renders;
}
async function decoded(frame, file) {
  assert.equal(file.toString("ascii", 0, 4), "RIFF");
  assert.equal(file.toString("ascii", 8, 12), "WEBP");
  assert.equal(file.readUInt32LE(4), file.length - 8);
  return frame.evaluate(async bytes => {
    const bitmap = await createImageBitmap(new Blob([bytes], { type: "image/webp" }));
    const { width, height } = bitmap;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(bitmap, 0, 0);
    bitmap.close();
    const data = ctx.getImageData(0, 0, width, height).data;
    let alpha = true;
    for (let i = 0; i < width * height; i++)
      if (data[4*i+3] !== (i % width % 4) * 85) alpha = false;
    return { width, height, alpha };
  }, new Uint8Array(file));
}
async function download(env) {
  const [file] = await Promise.all([env.page.waitForEvent("download"), env.click("#pw-save")]);
  return { name: file.suggestedFilename(), bytes: fs.readFileSync(await file.path()) };
}
const mini = action => '#piger-mini [data-mini-action="' + action + '"]';
async function launch(env, mode = "mini") {
  if (mode === "admin") {
    await env.tab("Ai");
    await env.$(".pb-query").fill("WebP");
    await env.click("#aiWebpExportButton");
  } else {
    await env.click(mini("edit"));
    await env.click(mini("category-3"));
    assert.equal(await env.$(mini("pin:webp")).isEnabled(), true);
    await env.click(mini("tool:webp"));
  }
  await env.$("#piger-webp[open]").waitFor();
}
async function ready(env) {
  await env.$("#pw-save:enabled").waitFor();
  await env.frame.waitForFunction(() => {
    const img = document.getElementById("pw-webp");
    return img.complete && img.naturalWidth > 0;
  });
}

module.exports = function ({ check, languages, modes, readArchive }) {
  test("WebP: localized Edit dialog fits 270 × 560 in all six languages and both themes", async () => {
    const titles = ["WebP 저장", "Save WebP", "Guardar WebP", "WebP で保存", "保存为 WebP", "Salvar WebP"];
    const folder = process.env.PIGER_WEBP_QA;
    if (folder) fs.mkdirSync(folder, { recursive: true });
    for (const [i, lang] of languages.entries()) for (const mode of modes) for (const role of ["pro", "admin"]) {
      const dark = mode === "dark";
      await check({ lang, dark, role }, async env => {
        const { b, frame, $, page } = env;
        const extra = b.node("FRAME", "Logo", 150, 120);
        b.poster.name = "Very long name ".repeat(8);
        raster(b.poster);
        await env.choose([b.poster, extra]);
        await launch(env, role === "admin" ? "admin" : "mini");
        await ready(env);
        assert.equal(await $("#pw-title").textContent(), titles[i]);
        assert.equal(await $("#aiWebpExportButton").getAttribute("aria-label"), titles[i]);
        assert.match(await $("#pw-save").textContent(), /ZIP.*2/);
        const inspect = async stage => {
          const errors = await frame.evaluate(() => {
            const dialog = document.getElementById("piger-webp");
            const bad = [];
            if (innerWidth !== 270 || innerHeight !== 560 || dialog.scrollHeight > innerHeight + 1)
              bad.push([innerWidth, innerHeight, dialog.scrollHeight]);
            for (const el of dialog.querySelectorAll("button,input,label,select,.pw-row,.pw-metrics,#pw-status,#pw-auto,#pw-dim")) {
              if (!el.getClientRects().length) continue;
              const r = el.getBoundingClientRect();
              if (r.x < 0 || r.right > innerWidth || r.bottom > innerHeight || el.scrollWidth > el.clientWidth + 1)
                bad.push([el.id || el.className, r.x, r.right, r.bottom, el.scrollWidth, el.clientWidth]);
            }
            return bad;
          });
          const id = [lang, mode, role, stage].join("-");
          if (folder) await page.screenshot({ path: path.join(folder, id + ".png") });
          assert.deepEqual(errors, [], id);
        };
        await inspect("scale");
        await $("#pw-size").selectOption("width");
        await $("#pw-width").fill("80");
        await $("#pw-limit").fill("50");
        await ready(env);
        assert.equal(await $("#pw-status").textContent(), "80 × 100 px");
        await inspect("width");
      });
    }
  });

  test("WebP: real transparent downloads, quality, KB limit, exact width and no PSD charge", () =>
    check({ role: "free", lang: "ko", quotaLeft: 0 }, async env => {
      const { b, frame, $, click, page } = env;
      b.poster.name = "한글 / key visual.PNG";
      const renders = raster(b.poster);
      await launch(env);
      await ready(env);
      assert.deepEqual(b.sizes.at(-1), [270, 560]);
      assert.equal(await $("#pw-quality").inputValue(), "80");
      assert.equal(await $("#pw-dim").textContent(), "96 × 120");
      assert.match(await $("#pw-before").textContent(), / KB$/);
      const file = await download(env);
      assert.equal(file.name, "한글-key-visual.webp");
      assert.deepEqual(await decoded(frame, file.bytes), { width: 96, height: 120, alpha: true });
      const preview = await frame.evaluate(async () => {
        const url = document.getElementById("pw-webp").src;
        const request = new XMLHttpRequest();
        return new Promise(resolve => {
          request.open("GET", url);
          request.responseType = "arraybuffer";
          request.onload = () => resolve(new Uint8Array(request.response));
          request.send();
        });
      });
      assert.deepEqual(Buffer.from(preview), file.bytes);
      await $("#pw-compare").press("Home");
      assert.equal(await $("#pw-stage").evaluate(n => n.style.getPropertyValue("--cut")), "0%");
      await $("#pw-quality").press("End");
      await ready(env);
      assert.equal(await $("#pw-value").textContent(), "100");
      const maximum = await download(env);
      await $("#pw-limit").fill(String(Math.ceil(maximum.bytes.length / 1000)));
      await ready(env);
      assert.equal(await $("#pw-value").textContent(), "100", "a fitting maximum-quality file is retained");
      await $("#pw-limit").fill("1");
      await $("#pw-status.pw-error").waitFor();
      assert.ok(await $("#pw-save").isDisabled());
      await $("#pw-limit").fill("5");
      await ready(env);
      const limited = await download(env);
      assert.ok(limited.bytes.length <= 5000);
      assert.deepEqual(await decoded(frame, limited.bytes), { width: 96, height: 120, alpha: true });
      assert.ok(await $("#pw-quality").isDisabled());
      assert.equal(renders.length, 1, "quality changes reuse the PNG, not a second Figma export");
      assert.equal(renders[0].format, "PNG");
      assert.equal(renders[0].constraint.type, "SCALE");
      assert.equal(renders[0].constraint.value, 1);
      assert.equal(renders[0].useAbsoluteBounds, true);
      await $("#pw-limit").fill("");
      await $("#pw-size").selectOption("width");
      await $("#pw-width").fill("64");
      await ready(env);
      assert.equal(await $("#pw-quality").inputValue(), "100");
      assert.deepEqual(await decoded(frame, (await download(env)).bytes), { width: 64, height: 80, alpha: true });
      assert.equal(renders.at(-1).constraint.type, "WIDTH");
      await $("#pw-width").fill("0");
      await $("#pw-status.pw-error, #pw-empty:visible").first().waitFor();
      assert.ok(await $("#pw-save").isDisabled());
      await $("#pw-size").selectOption("2");
      await ready(env);
      assert.equal(await $("#pw-dim").textContent(), "192 × 240");
      await page.keyboard.press("Escape");
      await $("#piger-webp").waitFor({ state: "hidden" });
      await frame.waitForFunction(() => innerHeight === 428);
      assert.ok(await $(mini("tool:webp")).isVisible());
      assert.ok(!b.requests.includes("request-export"));
      assert.deepEqual(await frame.evaluate(() => window.__localRequests.filter(s =>
        s.includes("/psd-usage/consume") || s.includes("/psd-usage/complete"))), []);
      assert.deepEqual(b.poster.exportSettings, []);
      assert.deepEqual(b.created, []);
      await click(mini("pin:webp"));
      await click(mini("back"));
      await click(mini("quick:webp"));
      await ready(env);
    }));

  test("WebP: admin search, multi-select navigation, ZIP member names, CRC and per-file limits", () =>
    check({ role: "admin", lang: "en" }, async env => {
      const { b, $, click, frame } = env;
      b.poster.name = "Main / Visual.png";
      const roots = [b.poster, b.node("RECTANGLE", "main:visual", 64, 96),
        b.node("FRAME", "CON", 76, 108), b.node("FRAME", "한글".repeat(60), 80, 100)];
      const renders = roots.map(n => raster(n));
      await env.choose(roots);
      await launch(env, "admin");
      await ready(env);
      assert.equal(await $("#pw-index").textContent(), "1 / 4");
      await click("#pw-next");
      await ready(env);
      assert.equal(await $("#pw-index").textContent(), "2 / 4");
      assert.equal(await $("#pw-name").textContent(), "main-visual-2.webp");
      await $("#pw-size").selectOption("0.5");
      await $("#pw-limit").fill("3");
      await ready(env);
      const zip = await download(env);
      assert.equal(zip.name, "PIGER-WebP-4.zip");
      const files = readArchive(zip.bytes);
      assert.deepEqual([...files.keys()], ["Main-Visual.webp", "main-visual-2.webp", "_CON.webp", "한글".repeat(34) + ".webp"]);
      for (const [i, bytes] of [...files.values()].entries()) {
        assert.ok(bytes.length <= 3000);
        assert.deepEqual(await decoded(frame, bytes),
          { width: roots[i].width / 2, height: roots[i].height / 2, alpha: true });
        assert.equal(renders[i].at(-1).useAbsoluteBounds, i !== 1);
      }
      assert.equal(env.downloads.length, 1);
      await click("#pw-close");
      assert.ok(await $("#aiWebpExportButton").isVisible());
    }));

  test("WebP: empty, oversized, unsupported and stale selections cannot produce bogus downloads", () =>
    check({ role: "pro", lang: "en" }, async env => {
      const { b, $, click, frame, choose } = env;
      await choose([]);
      await launch(env);
      assert.match(await $("#pw-empty").textContent(), /Select a frame/);
      assert.ok(await $("#pw-save").isDisabled());
      // Return a tiny PNG for unrelated native preview requests only.
      const wide = b.node("FRAME", "Oversize", 20000, 600);
      const wideCalls = raster(wide, () => fixturePNG());
      await choose([wide]);
      assert.match(await $("#pw-empty").textContent(), /too large/);
      assert.equal(wideCalls.length, 0);
      await frame.evaluate(() => {
        const original = HTMLCanvasElement.prototype.toBlob;
        window.restoreEncode = () => { HTMLCanvasElement.prototype.toBlob = original; };
        HTMLCanvasElement.prototype.toBlob = function (callback) { original.call(this, callback, "image/png"); };
      });
      await choose([b.poster]);
      await $("#pw-status.pw-error").waitFor();
      assert.match(await $("#pw-status").textContent(), /unavailable/);
      assert.ok(await $("#pw-save").isDisabled());
      await frame.evaluate(() => window.restoreEncode());
      await click("#pw-refresh");
      await ready(env);
      let finish;
      const delayed = b.node("FRAME", "Stale", 111, 114);
      delayed.exportAsync = () => new Promise(resolve => { finish = () => resolve(fixturePNG(111, 114)); });
      await choose([delayed]);
      assert.equal(typeof finish, "function");
      assert.ok(await $("#pw-save").isDisabled());
      await choose([b.poster]);
      finish();
      await ready(env);
      assert.equal(await $("#pw-name").textContent(), "01-Poster.webp");
      assert.equal(await $("#pw-dim").textContent(), "96 × 120");
      b.page.selection = [wide]; // A change observed at confirm before its event arrives.
      await click("#pw-save");
      await $("#pw-empty:visible").waitFor();
      assert.equal(env.downloads.length, 0);
      assert.ok(await $("#pw-save").isDisabled());
    }));

  test("WebP: stop and selection changes discard late encodes, no partial ZIP on failure", () =>
    check({ role: "pro", lang: "en" }, async env => {
      const { b, $, click, choose, wait } = env;
      const extra = b.node("FRAME", "Slow", 150, 120);
      let finish;
      extra.exportAsync = () => new Promise(resolve => { finish = () => resolve(fixturePNG(150, 120)); });
      await choose([b.poster, extra]);
      await launch(env);
      await ready(env);
      await click("#pw-save");
      assert.equal(await $("#pw-save").textContent(), "Stop");
      assert.ok(await $("#pw-next").isDisabled());
      await click("#pw-save");
      finish();
      await wait(150);
      assert.equal(env.downloads.length, 0);
      await click("#pw-save");
      await choose([b.poster]);
      finish();
      await ready(env);
      assert.equal(await $("#pw-name").textContent(), "01-Poster.webp");
      assert.equal(env.downloads.length, 0);
      raster(extra);
      await choose([b.poster, extra]);
      await $("#pw-limit").fill("1");
      await ready(env);
      await click("#pw-save");
      await $("#pw-status.pw-error").waitFor();
      assert.match(await $("#pw-status").textContent(), /2 \/ 2/);
      assert.equal(env.downloads.length, 0);
      await $("#pw-limit").fill("");
      await ready(env);
      assert.equal((await download(env)).name, "PIGER-WebP-2.zip");
    }));
};
