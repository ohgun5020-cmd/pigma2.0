"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { fixturePNG } = require("./verify-piger-runtime.js");
const mini = action => '#piger-mini [data-mini-action="' + action + '"]';
const names = [
  ["다중 테두리", "반응형 표"], ["Multiple strokes", "Responsive table"], ["Bordes múltiples", "Tabla adaptable"],
  ["多重線", "レスポンシブ表"], ["多重描边", "响应式表格"], ["Bordas múltiplas", "Tabela responsiva"]
];
function fakeArt(layer) {
  // Transparent margins and diagonal edges expose fill and outline mistakes.
  layer.exportAsync = async ({ constraint }) => {
    const scale = constraint?.type === "SCALE" ? Math.min(2, constraint.value) : 1;
    const w = Math.round(layer.width * scale), h = Math.round(layer.height * scale);
    return fixturePNG(w, h, (x, y) => (Math.abs(x - w / 2) / w + Math.abs(y - h / 2) / h < .47 ? 0xfff243ff : 0));
  };
}
async function launch(env, admin, edge, langIndex) {
  const key = edge ? "borders" : "responsiveTable";
  const name = names[langIndex][edge ? 0 : 1];
  const id = edge ? "#aiMultiBorderButton" : "#aiResponsiveTableButton";
  if (admin) {
    await env.$(".pb-query").fill(name);
    await env.click(id);
  } else {
    assert.ok(await env.$(mini("pin:" + key)).isEnabled());
    await env.click(mini("tool:" + key));
  }
  await env.$("#piger-graphics[open] #gx-body:enabled").waitFor();
  assert.equal(await env.$("#gx-title").textContent(), name);
  assert.equal(await env.$(id).getAttribute("aria-label"), name);
}
async function panel(env, admin) {
  if (admin) await env.tab("Ai");
  else {
    await env.click(mini("edit"));
    await env.click(mini("category-1"));
  }
}
async function checkScreen(env, name, folder, issues) {
  const result = await env.frame.evaluate(() => {
    const dialog = document.getElementById("piger-graphics");
    const bad = [];
    if (innerWidth !== 270 || innerHeight !== 560 || dialog.scrollHeight > innerHeight + 1 ||
      dialog.scrollWidth > innerWidth + 1) bad.push([innerWidth, innerHeight, dialog.scrollHeight, dialog.scrollWidth]);
    for (const n of dialog.querySelectorAll("button,select,label,input,.gx-line,#gx-title,#gx-status,#gx-sum")) {
      if (!n.getClientRects().length) continue;
      const b = n.getBoundingClientRect();
      if (b.x < 0 || b.y < 0 || b.right > innerWidth || b.bottom > innerHeight ||
        n.scrollWidth > n.clientWidth + 1 || n.scrollHeight > n.clientHeight + 1)
        bad.push([n.id || n.className || n.textContent, n.scrollWidth, n.clientWidth, n.scrollHeight, n.clientHeight, b.bottom]);
      if (n.matches("button,select,input") && !n.getAttribute("aria-label") &&
        !n.textContent.trim() && !n.labels?.length) bad.push(["no accessible name", n.id || n.className]);
    }
    return bad;
  });
  if (folder) await env.page.screenshot({ path: path.join(folder, name + ".png") });
  if (result.length) issues.push([name, result.slice(0, 5)]);
}

module.exports = function ({ check, languages, modes }) {
  test("graphics: six locales, both palettes and customer/admin panels, controls, effect and output", async () => {
    const base = process.env.PIGER_GRAPHICS_DIR;
    const folder = base && path.join(base, "graphics");
    if (folder) fs.mkdirSync(folder, { recursive: true });
    const issues = [];
    for (const [i, lang] of languages.entries()) for (const theme of modes) for (const admin of [false, true]) {
      const role = admin ? "admin" : "pro";
      const name = [lang, theme, role].join("-");
      await check({ role, lang, dark: theme === "dark" }, async env => {
        const { b, $, click, frame } = env;
        const screen = phase => checkScreen(env, name + "-" + phase, folder, issues);
        const art = b.node("VECTOR", "01-Long-title-" + lang.repeat(50), 240, 156);
        b.page.appendChild(art);
        fakeArt(art);
        await env.choose([art]);
        await panel(env, admin);
        const count = b.page.children.length;
        await launch(env, admin, true, i);
        await screen("01-borders");
        assert.equal(await $("#gx-edges").locator(".gx-edge").count(), 3);
        await click("#gx-original");
        assert.equal(await $("#gx-original").getAttribute("aria-pressed"), "true");
        await click("#gx-add");
        await click("#gx-add");
        assert.ok(await $("#gx-add").isDisabled());
        await $(".gx-hex").fill("#04A579");
        await $(".gx-weight").fill("3.5");
        await $(".gx-side").selectOption("in");
        await screen("02-five");
        assert.equal(b.page.children.length, count);
        await click("#gx-create");
        assert.equal(b.page.selection[0].children.length, 6);
        assert.equal(b.page.selection[0].children.at(-1).strokeWeight, 3.5);
        assert.equal(b.page.selection[0].children.at(-1).strokeAlign, "INSIDE");
        assert.equal(art.strokes.length, 0);
        await click("#gx-close");
        await launch(env, admin, false, i);
        assert.ok(await $("#gx-create").isEnabled());
        await screen("03-table");
        const source = await $("#gx-data").inputValue();
        const rows = source.split("\n").map(row => row.split("\t"));
        assert.equal(rows.length, 3);
        await click("#gx-switch");
        await click('#gx-theme [data-theme="dark"]');
        await screen("04-mobile");
        await click("#gx-create");
        assert.equal(b.page.selection.length, 2);
        const [pc, mobile] = b.page.selection;
        assert.equal(pc.width, 960);
        assert.equal(mobile.width, 375);
        assert.deepEqual(pc.children.map(row => row.children.map(t => t.characters)), rows);
        assert.deepEqual(mobile.children.map(card => [card.children[0].children[0].characters,
          ...card.children.slice(1).map(field => field.children[1].characters)]), rows.slice(1));
        await click("#gx-close");
        await launch(env, admin, false, i);
        assert.equal(await $("#gx-data").inputValue(), source);
        await click("#gx-row");
        assert.equal(await frame.locator(".gx-grid > div").count(), 4);
        await click("#gx-close");
      });
    }
    if (folder) fs.writeFileSync(path.join(folder, "issues.json"), JSON.stringify(issues, null, 2));
    assert.deepEqual(issues.slice(0, 5), []);
  });

  test("graphics: empty selection, invalid numbers and spreadsheet, quoted cells, one output and safe retry", () =>
    check({ lang: "en", dark: true, role: "free", quotaLeft: 0 }, async env => {
      const { b, $, click, frame } = env;
      await env.choose([]);
      await panel(env, false);
      await launch(env, false, true, 1);
      assert.equal(await $("#gx-create").isEnabled(), false);
      const shape = b.node("RECTANGLE", "Badge", 300, 180);
      b.page.appendChild(shape);
      await env.choose([shape]);
      await $("#gx-create:enabled").waitFor();
      await $(".gx-weight").fill("0");
      assert.equal(await $("#gx-create").isEnabled(), false);
      await $(".gx-weight").fill("1.5");
      await $(".gx-hex").fill("#zz3");
      assert.equal(await $("#gx-create").isEnabled(), false);
      await $(".gx-hex").fill("78c044");
      await click("#gx-edges .gx-edge:nth-child(2) .gx-up");
      assert.equal(await $(".gx-weight").inputValue(), "14");
      await click(".gx-remove");
      assert.equal(await $(".gx-weight").inputValue(), "1.5");
      await click("#gx-close");
      await env.choose([]);
      await launch(env, false, false, 1);
      await $("#gx-data").fill("A\tB\n1");
      assert.equal(await $("#gx-create").isEnabled(), false);
      const input = 'Product,Feature\n"01, Name","Second\nline"\n=1+2,"<img src=x>"';
      await $("#gx-data").fill(input);
      assert.equal(await frame.locator("#gx-paper img").count(), 0);
      assert.equal(await $(".gx-grid").locator("div:nth-child(2) span:nth-child(2)").textContent(), "Second\nline");
      await $("#gx-desktop").fill("110");
      assert.equal(await $("#gx-create").isEnabled(), false);
      await click('#gx-mode [data-mode="mobile"]');
      await $("#gx-mobile").fill("319");
      assert.equal(await $("#gx-create").isEnabled(), true);
      await click("#gx-create");
      assert.equal(b.page.selection.length, 1);
      const mobile = b.page.selection[0];
      assert.equal(mobile.width, 319);
      assert.equal(mobile.children[1].children[0].children[0].characters, "=1+2");
      assert.equal(mobile.children[0].children[1].children[1].characters, "Second\nline");
      await click("#gx-close");
      await launch(env, false, false, 1);
      assert.equal(await $("#gx-mobile").inputValue(), "319");
      await click('#gx-mode [data-mode="desktop"]');
      await click("#gx-create");
      assert.equal(b.page.selection.length, 1);
      assert.equal(b.page.selection[0].children[1].children[0].characters, "01, Name");
      assert.equal(b.page.selection[0].children[2].children[1].characters, "<img src=x>");
      // Startup reads request-ai-llm-run-log. Only run-* starts a tool.
      assert.deepEqual(b.requests.filter(t => /^(request-export|run-)/.test(t)), []);
      assert.deepEqual(await frame.evaluate(() => window.__localRequests.filter(s =>
        /\/psd-usage\/(consume|complete)/.test(s))), []);
    }));
};
