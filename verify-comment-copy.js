"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const test = require("node:test");
const clipKey = "piger:comment-clipboard:v3";
const connectUrl = "https://pigerplugin.com/api/plugin/figma/authorize?request=" + "a".repeat(43);
const testTicket = "b".repeat(43);
const runtime = fs.readFileSync(path.join(__dirname, "copy-frame-comments.js"), "utf8").trim();
const source = "https://www.figma.com/design/source/test?node-id=1-2";
const target = "https://www.figma.com/file/target/test?node-id=3%3A4";
const token = "synthetic-for-offline-tests";
const frame = (id, x, y, width, height, children = []) => ({
  id, type: "FRAME", name: "Frame " + id, absoluteBoundingBox: { x, y, width, height }, children
});
const anchor = (node_id, x, y) => ({ node_id, node_offset: { x, y } });
const root = (id, meta) => ({
  id, order_id: +id, user: { handle: "김민" }, message: "첫 줄\n두 번째 줄", client_meta: meta,
  created_at: "2026-01-01T00:00:00Z"
});
const reply = (id, text, time) => ({
  id, user: { handle: "Yu" }, parent_id: "10", message: text, created_at: time
});
const success = data => ({ status: 200, ok: true, json: async () => data });

function fixture(storage = new Map()) {
  const events = [], requests = [], posts = [];
  const from = frame("1:2", -100, 10, 200, 100, [frame("1:3", -75, 35, 60, 60)]);
  const to = frame("3:4", 800, -150, 100, 200);
  const page = { id: "0:1", type: "CANVAS", name: "Page 1", children: [from, to] };
  const file = { id: "0:0", type: "DOCUMENT", children: [page] };
  const state = {
    from, to, page, file, events, requests, posts, extraPages: [],
    comments: [
      reply("12", "나중", "2026-01-02T11:00:00Z"),
      root("10", anchor("1:2", 28, 15)),
      reply("11", "먼저", "2026-01-02T10:00:00Z"),
      root("13", { ...anchor("1:3", 5, 5), region_width: 20, region_height: 6, comment_pin_corner: "top-left" }),
      root("14", anchor("3:4", 1, 2)),
      { ...root("15", anchor("1:2", 9, 2)), resolved_at: "2026-01-03" },
      root("16", anchor("0:1", 400, 400))
    ],
    nodes: { "3:4": to },
    storage, oauth: [], listeners: {}, figma: {
      currentUser: { id: "test-user", sessionId: 101 },
      on: (type, handler) => { state.listeners[type] = handler; },
      openExternal: () => {},
      root: { children: [page] },
      clientStorage: {
        async getAsync(k) { return storage.get(k); },
        async setAsync(k, v) { storage.set(k, v); },
        async deleteAsync(k) { storage.delete(k); }
      },
      fileKey: "target", currentPage: { selection: [to] },
      ui: { onmessage: m => m.type, postMessage: m => events.push(JSON.parse(JSON.stringify(m))) }
    }
  };
  const fetch = async (url, options = {}) => {
    const req = new URL(url);
    const key = req.pathname.split("/")[3];
    const post = options.body && JSON.parse(options.body);
    if (req.origin === "https://pigerplugin.com") {
      state.oauth.push({ url, method: options.method });
      assert.equal(options.body, undefined);
      assert.equal(options.headers["X-Piger-Plugin"], "comment-copy");
      if (state.authIntercept) return state.authIntercept(req);
      if (req.pathname === "/api/plugin/figma/start") return success({ url: connectUrl, ticket: testTicket, display: "234567" });
      if (req.pathname === "/api/plugin/figma/result" || req.pathname === "/api/plugin/figma/restore") {
        assert.equal(options.headers.Authorization, "Bearer " + (req.pathname.endsWith("/restore") ? "encrypted" : testTicket));
        return success({ expiresAt: Date.now() + 3600000, sealed: "encrypted", owner: "test-user", token });
      }
      return { status: 404 };
    }
    requests.push({ url, options, post, key });
    if (state.intercept) {
      const result = await state.intercept({ url, options, post, key });
      if (result) return result;
    }
    assert.equal(req.origin, "https://api.figma.com");
    assert.equal(options.headers.Authorization, "Bearer " + token);
    if (post) assert.equal(options.headers["Content-Type"], "application/json");
    if (post) {
      const item = { id: String(500 + posts.length), ...post, parent_id: post.comment_id };
      posts.push(item);
      return success(item);
    }
    if (req.pathname.endsWith("/comments")) {
      return success({ comments: key === "source" ? state.comments.concat(posts) : posts });
    }
    if (req.pathname.endsWith("/nodes")) {
      const nodes = {};
      for (const id of req.searchParams.get("ids").split(",")) {
        const node = key === "source" && id === from.id ? from : state.nodes[id];
        nodes[id] = node ? { document: node } : null;
      }
      return success({ name: key, nodes });
    }
    const document = req.searchParams.has("depth") ? { children: [page, ...state.extraPages] } : file;
    return success({ name: key, document });
  };
  vm.runInNewContext(runtime, { figma: state.figma, fetch, setTimeout: fn => fn() });
  state.do = async (command, data) => {
    await state.figma.ui.onmessage({ type: "comment-copy", request: 1, command, ...data });
    return events.at(-1);
  };
  state.load = async options => {
    if (!storage.size) await state.do("connect");
    return state.do("preview", { source, target, ...options });
  };
  state.copy = (revision, ids, extra) => state.do("copy", { revision, ids, replies: true, ...extra });
  return state;
}

test("the generated plugin contains the source, accepts other messages, and requests only the declared API", async () => {
  const manifest = require("./manifest.json");
  const bundle = fs.readFileSync(path.join(__dirname, manifest.main), "utf8");
  assert.ok(bundle.replace(/\r\n/g, "\n").includes(runtime.replace(/\r\n/g, "\n")));
  assert.doesNotMatch(runtime, /getImageByHash|createImage|loadFontAsync|createFrame|createSection|\.clone\(|getStyledTextSegments|\/layers\b|\/image\//);
  assert.ok(!runtime.includes("X-Figma-Token"));
  assert.ok(!fs.readFileSync(path.join(__dirname, "ui.html"), "utf8").includes("ccToken"));
  assert.ok(manifest.networkAccess.allowedDomains.includes("https://api.figma.com"));
  assert.ok(manifest.networkAccess.allowedDomains.includes("https://pigerplugin.com"));
  assert.doesNotMatch(runtime, /localhost|127\.0\.0\.1|client_secret/);
  assert.ok(!runtime.includes("access_token"));
  const f = fixture();
  assert.equal(await f.figma.ui.onmessage({ type: "other" }), "other");
  const result = await f.do("selection", { field: "ccTarget" });
  assert.match(result.payload.url, /target\/\?node-id=3%3A4$/);
  f.figma.currentPage.selection = [];
  assert.equal((await f.do("selection")).payload.code, "selection");
  assert.equal(f.requests.length, 0);
});

test("invalid links, identical frames and missing credentials fail before network access", async () => {
  const f = fixture();
  assert.equal((await f.do("preview", { source, target, token })).payload.code, "signin");
  for (const [options, code] of [
    [{ source: source.replace("figma.com", "figma.com.example.org") }, "link"],
    [{ target: source }, "same"], [{ target: source.split("?")[0] }, "frameLink"],
    [{ target: source, fileMode: true }, "same"]
  ]) assert.equal((await f.load(options)).payload.code, code);
  assert.equal(f.requests.length, 0);
});

test("read-only preview maps nested regions and filters foreign pins, then posts only selected threads", async () => {
  const f = fixture();
  const { rows, revision } = (await f.load()).payload;
  assert.deepEqual(rows.map(row => row.id), ["10", "13", "15"]);
  assert.deepEqual(rows[0].meta, anchor("3:4", 14, 30));
  assert.deepEqual(rows[1].meta, {
    ...anchor("3:4", 15, 60), region_width: 10, region_height: 12, comment_pin_corner: "top-left"
  });
  assert.ok(rows[2].resolved);
  assert.ok(f.requests.every(r => r.options.method === "GET"));
  assert.equal((await f.copy(revision, ["15"])).payload.code, "empty");
  assert.equal((await f.copy(revision, ["wrong"])).payload.code, "empty");
  assert.equal((await f.copy(revision + 1, ["10"])).payload.code, "stale");
  assert.equal(f.posts.length, 0);
  const done = await f.copy(revision, ["10"], { target: "injected", message: "ignored" });
  assert.deepEqual(done.payload, { roots: 1, replies: 2, skipped: 0, total: 3 });
  assert.deepEqual(f.posts.map(item => item.message), ["[김민 · #10] 첫 줄\n두 번째 줄", "[Yu] 먼저", "[Yu] 나중"]);
  assert.ok(f.posts.slice(1).every(item => item.comment_id === "500" && !item.client_meta));
  assert.ok(f.requests.filter(r => r.post).every(r => r.key === "target" && r.options.method === "POST"));
  assert.ok(f.requests.every(r => r.options.headers.Authorization === "Bearer " + token));
  assert.ok(!JSON.stringify(f.events).includes(token));
  assert.equal((await f.copy(revision, ["10"])).payload.code, "stale");
  await f.do("disconnect");
  assert.equal((await f.do("preview", { source, target })).payload.code, "signin");
});

test("copy to a branch without replies and explicitly include resolved threads", async () => {
  const f = fixture();
  const { revision } = (await f.load({ target: target.replace("/target/", "/parent/branch/newBranch/") })).payload;
  const result = await f.copy(revision, ["10", "15"], { replies: false, resolved: true });
  assert.equal(result.payload.roots, 2);
  assert.equal(f.posts.length, 2);
  assert.match(f.posts[1].message, /^\[✓ 김민/);
  assert.ok(f.requests.filter(r => r.post).every(r => r.key === "newBranch"));
});

test("same-file selection, canvas pins, and ambiguous pages", async () => {
  const f = fixture();
  f.comments = [root("1", { x: -80, y: 12 }), root("2", anchor("0:1", -50, 12))];
  const same = { target: target.replace("/target/", "/source/") };
  const first = await f.load(same);
  assert.deepEqual(first.payload.rows.map(row => row.meta), [anchor("3:4", 10, 4), anchor("3:4", 25, 4)]);
  f.extraPages = [{ id: "0:9", type: "CANVAS" }];
  const second = await f.load(same);
  assert.deepEqual(second.payload.rows.map(row => row.id), ["2"]);
  assert.equal(second.payload.skipped, 1);
  assert.equal((await f.load({ target: source.replace("1-2", "1-3") })).payload.code, "overlap");
});

test("duplicate-file mode requires matching names, types and IDs; preserves single-page regions", async () => {
  const f = fixture();
  f.nodes["1:2"] = { ...f.from, name: "Different frame" };
  f.nodes["1:3"] = f.from.children[0];
  f.comments = [f.comments[1], f.comments[3], root("88", { x: 6, y: 12, region_width: 15, region_height: 8 })];
  const mode = { source: source.split("?")[0], target: target.split("?")[0], fileMode: true };
  const r = await f.load(mode);
  assert.deepEqual(r.payload.rows.map(row => row.id), ["13", "88"]);
  assert.equal(r.payload.skipped, 1);
  assert.deepEqual(r.payload.rows[0].meta, f.comments[1].client_meta);
  assert.deepEqual(r.payload.rows[1].meta, { ...f.comments[2].client_meta, comment_pin_corner: "bottom-right" });
  await f.copy(r.payload.revision, ["13", "88"]);
  const again = await f.load(mode);
  assert.equal((await f.copy(again.payload.revision, ["13", "88"])).payload.skipped, 2);
  assert.equal(f.posts.length, 2);
});

test("stop on partial failure and resume only missing replies, preserving identical replies", async () => {
  const f = fixture();
  f.comments.push(reply("17", "먼저", "2026-01-03T11:00:00Z"));
  f.intercept = ({ post }) => post && f.posts.length === 2
    ? { status: 429, headers: { "retry-after": "180" } } : null;
  const first = await f.copy((await f.load()).payload.revision, ["10"]);
  assert.equal(first.payload.code, "rate");
  assert.equal(first.payload.seconds, 180);
  assert.equal(first.payload.progress.replies, 1);
  assert.equal(f.posts.length, 2);
  f.intercept = null;
  const second = await f.copy((await f.load()).payload.revision, ["10"]);
  assert.deepEqual(second.payload, { roots: 0, replies: 2, skipped: 2, total: 4 });
  assert.equal(f.posts.length, 4);
  assert.ok(f.posts.slice(1).every(p => p.comment_id === "500"));
});

test("retry a short rate limit once the wait expires, never retry an ambiguous network failure", async () => {
  const f = fixture();
  let attempts = 0;
  f.intercept = ({ post }) => {
    if (post && ++attempts === 1) return { status: 429, headers: { "Retry-After": "2" } };
  };
  const first = await f.copy((await f.load()).payload.revision, ["10"], { replies: false });
  assert.equal(first.payload.roots, 1);
  assert.equal(attempts, 2);
  assert.deepEqual(f.events.filter(e => e.event === "rate-wait").map(e => e.payload.remaining), [2, 1]);
  attempts = 0;
  f.intercept = ({ post }) => {
    if (post) {
      attempts++;
      throw Error("Dropped connection");
    }
  };
  const second = await f.copy((await f.load()).payload.revision, ["13"]);
  assert.equal(second.payload.code, "network");
  assert.equal(attempts, 1);
});

test("cancellation prevents later POSTs, and authorization failure clears credentials", async () => {
  const f = fixture();
  f.intercept = async ({ post }) => { if (post) await f.do("stop"); };
  const stopped = await f.copy((await f.load()).payload.revision, ["10", "13"]);
  assert.equal(stopped.payload.code, "stopped");
  assert.equal(f.posts.length, 1);
  f.intercept = () => ({ status: 403 });
  assert.equal((await f.load()).payload.code, "access");
  f.intercept = () => ({ status: 401 });
  assert.equal((await f.load()).payload.code, "signin");
  assert.equal((await f.do("preview", { source, target })).payload.code, "signin");
});

test("a foreign confirmation page cannot be opened by the OAuth client", async () => {
  const f = fixture();
  let opened = false;
  f.figma.openExternal = () => { opened = true; };
  f.authIntercept = () => success({ url: connectUrl.replace("pigerplugin.com","pigerplugin.com.evil.example"),
    ticket: testTicket, display: "123456" });
  assert.equal((await f.do("connect")).payload.code, "oauth");
  assert.equal(opened, false);
  assert.equal(f.storage.size, 0);
});

test("Figma errors distinguish a denied file, a restricted organization, missing scopes and expired access", async () => {
  for (const [message, reason] of [["file not found", "access"], ["organization restricted", "policy"],
      ["invalid scope", "scope"], ["invalid oauth token", "signin"]]) {
    const f = fixture();
    f.intercept = () => ({ status: 403, text: async () => message });
    assert.equal((await f.load()).payload.code, reason);
    assert.equal(f.storage.size, reason === "signin" ? 0 : 1);
  }
});

test("OAuth account connection keeps the bearer credential outside UI messages", async () => {
  const f = fixture();
  let opened;
  f.figma.openExternal = url => { opened = url; };
  assert.equal((await f.do("init")).payload.connected, false);
  assert.equal((await f.do("connect")).event, "connected");
  assert.equal(opened, connectUrl);
  assert.equal(f.events.find(e => e.event === "waiting").payload.display, "234567");
  assert.ok(!JSON.stringify(f.events).includes(testTicket));
  assert.equal((await f.load()).event, "preview");
  assert.equal(f.requests.at(-1).options.headers.Authorization, "Bearer " + token);
  assert.ok(!JSON.stringify(f.events).includes(token));
  assert.deepEqual([...f.storage.values()], ["encrypted"]);
  const reopened = fixture(f.storage);
  assert.equal((await reopened.do("init")).payload.connected, true);
  await reopened.do("disconnect");
  assert.equal(f.storage.size, 0);
});

function selectionFixture(storage) {
  const f = fixture(storage);
  const src = f.from;
  const page2 = { id: "8:1", type: "PAGE", children: [], selection: [] };
  const nested = frame("7:9", 1025, 2025, 60, 60);
  const dest = frame("7:8", 1000, 2000, 200, 100, [nested]);
  dest.type = src.type = "SECTION";
  dest.name = src.name = "Selected section";
  nested.name = src.children[0].name;
  f.page.type = "PAGE";
  src.parent = f.page;
  dest.parent = page2;
  f.page.selection = [src];
  page2.selection = page2.children = [dest];
  // Getters fail on accidental design reads, even if the plugin swallows errors.
  const forbidden = [];
  const trap = name => () => { forbidden.push(name); throw Error("unexpected " + name); };
  for (const node of [src, src.children[0], dest, nested]) {
    for (const key of ["fills", "characters", "fontName", "vectorPaths"]) {
      Object.defineProperty(node, key, { get: trap(key) });
    }
    node.clone = trap("clone");
  }
  Object.assign(f.figma, {
    fileKey: "source", currentPage: f.page, root: { children: [f.page, page2] },
    getImageByHash: trap("image"), createFrame: trap("createFrame"),
    loadFontAsync: trap("font"), createSection: trap("createSection")
  });
  const select = (node = dest) => {
    f.figma.currentPage = page2;
    page2.selection = node ? [node] : [];
    f.listeners.selectionchange();
  };
  const click = (ids, extra) => f.do("paste", { targetId: dest.id, pageId: page2.id, ids, ...extra });
  return Object.assign(f, { page2, dest, nested, select, click, forbidden });
}

test("capture reads comments and locations only, then targets an existing selection on another page", async () => {
  const f = selectionFixture();
  await f.do("init");
  await f.do("connect");
  const captured = await f.do("capture");
  assert.equal(captured.event, "captured");
  assert.equal(captured.payload.target.issue, "same");
  assert.deepEqual(captured.payload.clip.rows.map(r => r.id), ["10","13","15"]);
  assert.deepEqual(captured.payload.clip.rows[1].anchor, { kind: "FRAME", x: 25, y: 25 });
  assert.deepEqual(Object.keys(f.storage.get(clipKey).rows[0]).sort(), ["anchor","frame","id","meta","path"]);
  assert.ok(!JSON.stringify([...f.storage.values()]).includes(token));
  assert.doesNotMatch(JSON.stringify(f.storage.get(clipKey)), /김민|첫 줄|먼저|replies|author/);
  assert.equal(f.posts.length, 0);
  f.select();
  assert.equal(f.events.at(-1).event, "target");
  assert.equal(f.events.at(-1).payload.id, f.dest.id);
  assert.equal(f.posts.length, 0);
  const result = await f.click(["10","13"]);
  assert.equal(result.event, "pasted");
  assert.equal(f.posts.length, 4);
  assert.deepEqual(f.posts[0].client_meta, anchor(f.dest.id, 28, 15));
  assert.equal(f.posts[2].comment_id, f.posts[0].id);
  assert.deepEqual(f.posts[3].client_meta, {
    ...anchor(f.nested.id, 5, 5), region_width: 20, region_height: 6, comment_pin_corner: "top-left"
  });
  assert.equal(f.page2.children.length, 1);
  assert.equal(f.page2.children[0], f.dest);
  assert.deepEqual(f.forbidden, []);
  assert.equal(f.storage.has(clipKey), false);
  assert.deepEqual([...f.storage.values()], ["encrypted"]);
});

test("a different file can paste into its native copy even if IDs coincide; source notices auto-clear", async () => {
  const a = selectionFixture();
  await a.do("connect");
  await a.do("capture");
  const b = selectionFixture(a.storage);
  b.figma.fileKey = "target";
  b.dest.id = a.from.id;
  b.select();
  const state = (await b.do("init")).payload;
  assert.ok(state.connected && state.clip && !state.target.issue);
  const result = await b.click(["13"]);
  assert.equal(result.event, "pasted");
  assert.equal(b.posts.length, 1);
  assert.equal(b.posts[0].client_meta.node_id, b.nested.id);
  assert.equal(b.requests[0].key, "source");
  assert.ok(b.requests.slice(1).every(r => r.key === "target" && r.url.endsWith("/comments")));
  assert.ok(b.oauth.every(r => r.url.endsWith("/restore")));
  assert.equal(result.payload.cleared, true);
  assert.equal(b.storage.has(clipKey), false);
  assert.equal((await a.do("sync-clip")).payload.clip, null);
  assert.deepEqual([...a.forbidden, ...b.forbidden], []);
});

test("a changed nested path falls back to the same relative position without binding to the wrong layer", async () => {
  const f = selectionFixture();
  await f.do("connect");
  await f.do("capture");
  f.dest.children.unshift(frame("5:1", 1050, 2050, 60, 60));
  f.select();
  const result = await f.click(["13"]);
  assert.equal(result.event, "pasted");
  assert.deepEqual(f.posts[0].client_meta, {
    ...anchor(f.dest.id, 30, 30), region_width: 20, region_height: 6, comment_pin_corner: "top-left"
  });
});

test("no writes on the source, empty or multiple selections, another shape or a stale button", async () => {
  const f = selectionFixture();
  await f.do("connect");
  await f.do("capture");
  assert.equal((await f.click(["10"])).payload.code, "same");
  f.select(null);
  assert.equal((await f.click(["10"])).payload.code, "selection");
  f.page2.selection = [f.dest, f.nested];
  assert.equal((await f.click(["10"])).payload.code, "selection");
  f.select(f.nested);
  assert.equal((await f.click(["10"])).payload.code, "wrongTarget");
  f.select();
  f.dest.absoluteBoundingBox.height += 100;
  assert.equal((await f.click(["10"])).payload.code, "wrongTarget");
  f.dest.absoluteBoundingBox.height -= 100;
  assert.equal((await f.click(["10"], { targetId: "99:1" })).payload.code, "changedTarget");
  assert.equal((await f.click([])).payload.code, "empty");
  assert.equal((await f.click(["15"])).payload.code, "empty");
  assert.equal(f.posts.length, 0);
  assert.equal(f.storage.has(clipKey), true);
});

test("switching selections while fetching the target comments prevents a late POST", async () => {
  const f = selectionFixture();
  await f.do("connect");
  await f.do("capture");
  f.select();
  f.intercept = ({post}) => { if (!post) f.select(null); };
  assert.equal((await f.click(["10"])).payload.code, "changedTarget");
  assert.equal(f.posts.length, 0);
  assert.equal(f.storage.has(clipKey), true);
});

test("disconnecting in one file stops pending writes in another window", async () => {
  const a = selectionFixture();
  await a.do("connect");
  await a.do("capture");
  const b = selectionFixture(a.storage);
  b.figma.fileKey = "target";
  b.select();
  await b.do("init");
  b.intercept = async ({ post }) => { if (!post) await a.do("disconnect"); };
  const result = await b.click(["10"]);
  assert.equal(result.payload.code, "signin");
  assert.equal(result.payload.connected, false);
  assert.equal(b.posts.length, 0);
  assert.equal(b.storage.size, 0);
});

test("a stale session never erases newer account credentials", async () => {
  const a = selectionFixture();
  await a.do("connect");
  const connection = [...a.storage.keys()][0];
  a.storage.set(connection, "new-account");
  assert.equal((await a.do("capture")).payload.code, "signin");
  assert.equal(a.storage.get(connection), "new-account");
  assert.equal(a.requests.length, 0);
});

test("capture keeps a previous clipboard when the new selection has no comments", async () => {
  const f = selectionFixture();
  await f.do("connect");
  await f.do("capture");
  f.comments.length = 0;
  assert.equal((await f.do("capture")).payload.code, "empty");
  assert.equal(f.storage.has(clipKey), true);
  f.select();
  assert.equal((await f.click(["10"], { replies: false })).event, "pasted");
  assert.equal(f.posts.length, 1);
});

function communityWindow(name, storage) {
  const f = selectionFixture(storage);
  Object.defineProperty(f.figma, "fileKey", { get() { throw Error("private API unavailable"); } });
  f.figma.root.name = name;
  return f;
}

test("public plugin verifies a native copy once and remembers this file across pages", async () => {
  const f = communityWindow("source");
  assert.equal((await f.do("connect")).payload.canSelect, false);
  assert.equal((await f.do("capture")).payload.code, "needCopy");
  assert.equal(f.requests.length, 0);
  const fileHint = { key: "source", origin: "paste", stamp: "083" };
  const captured = await f.do("capture", { fileHint });
  assert.equal(captured.event, "captured");
  assert.equal(captured.payload.canSelect, true);
  assert.equal(captured.payload.target.issue, "same");
  await f.do("reset");
  f.select();
  assert.equal((await f.do("init")).payload.canSelect, true);
  assert.equal((await f.click(["10"])).event, "pasted");
  assert.equal(f.posts.length, 3);
  assert.equal(f.requests.filter(r => r.url.includes("/nodes?")).length, 1);
  assert.ok(!f.storage.has(clipKey));
  assert.deepEqual([...f.storage.values()], ["encrypted"]);
  assert.deepEqual(f.forbidden, []);
  await f.do("disconnect");
  assert.equal((await f.do("connect")).payload.canSelect, false);
});

test("a public destination never trusts the original clipboard and only posts after a separate click", async () => {
  const a = communityWindow("source");
  await a.do("connect");
  const fileHint = { key: "source", origin: "auto", stamp: "984" };
  assert.equal((await a.do("capture", { fileHint })).event, "captured");
  const b = communityWindow("target", a.storage);
  b.select();
  b.nodes[b.dest.id] = b.dest;
  assert.equal((await b.do("init")).payload.canSelect, false);
  assert.equal((await b.click(["10"], { fileHint })).payload.code, "needCopy");
  assert.equal((await b.do("identify", { fileHint })).payload.code, "copyTarget");
  assert.equal((await b.do("identify", { fileHint: { ...fileHint, origin: "paste" } })).payload.code, "copyTarget");
  assert.equal((await b.do("identify", { fileHint: { ...fileHint, origin: "paste", stamp: "985" } })).payload.code, "fileMismatch");
  assert.equal(b.posts.length, 0);
  const verified = await b.do("identify", { fileHint: { key: "target", origin: "paste", stamp: "986" } });
  assert.equal(verified.event, "identified");
  assert.equal(verified.payload.target.fileName, "target");
  assert.equal(b.posts.length, 0);
  assert.equal((await b.click(["13"])).event, "pasted");
  assert.equal(b.posts.length, 1);
  assert.equal(b.posts[0].client_meta.node_id, b.nested.id);
  assert.ok(b.requests.every(r => !r.post || r.key === "target"));
  assert.ok(!b.storage.has(clipKey));
});

test("invalid, missing and stale selection hints cannot bind or post in the public plugin", async () => {
  const f = communityWindow("source");
  await f.do("connect");
  for (const key of ["", "bad/other", "../", "a?key", "x".repeat(129), 1]) {
    assert.equal((await f.do("capture", { fileHint: { key } })).payload.code, "needCopy");
  }
  assert.equal(f.requests.length, 0);
  const fileHint = { key: "source", origin: "context" };
  const msg = { fileHint, targetId: f.from.id, pageId: f.page.id };
  assert.equal((await f.do("capture", { ...msg, targetId: "5:3" })).payload.code, "changedTarget");
  f.intercept = () => success({ name: "source", nodes: { [f.from.id]: { document: { ...f.from, name: "Other" } } } });
  assert.equal((await f.do("capture", msg)).payload.code, "fileMismatch");
  f.intercept = () => { f.select(); };
  assert.equal((await f.do("capture", msg)).payload.code, "changedTarget");
  assert.equal((await f.do("init")).payload.canSelect, false);
  assert.ok(!f.storage.has(clipKey));
  assert.equal(f.posts.length, 0);
});

function recoverSelection(f, key = "source") {
  return f.do("recover", { fileHint: { key, origin: "paste", stamp: "300" },
    targetId: f.dest.id, pageId: f.page2.id });
}

test("a fresh target can find the original from a native copy without a saved PIGER clipboard", async () => {
  const f = communityWindow("target");
  f.select();
  f.nodes[f.dest.id] = f.dest;
  await f.do("connect");
  const result = await recoverSelection(f);
  assert.equal(result.event, "recovered");
  assert.equal(result.payload.canSelect, false);
  assert.equal(result.payload.clip.recovered, true);
  assert.equal(result.payload.clip.sourceName, "source / Page 1");
  assert.deepEqual(result.payload.clip.rows.map(r => r.id), ["10","13","15"]);
  assert.equal(result.payload.clip.rows[0].replies.length, 2);
  assert.equal(result.payload.clip.rows[1].anchor.x, 25);
  assert.equal(f.posts.length, 0);
  assert.ok(f.requests.every(r => r.key === "source" && !r.post));
  assert.doesNotMatch(JSON.stringify(f.storage.get(clipKey)), /김민|첫 줄|먼저|replies|author/);
  assert.equal((await f.click(["10"])).payload.code, "needCopy");
  assert.equal((await f.do("identify", {fileHint:{ key: "source", origin: "paste", stamp: "300" }})).payload.code, "copyTarget");
  assert.equal((await f.do("identify", {fileHint:{ key: "target", origin: "paste", stamp: "301" }})).event, "identified");
  assert.equal(f.posts.length, 0);
  assert.equal((await f.click(["10","13"])).event, "pasted");
  assert.equal(f.posts.length, 4);
  assert.ok(f.requests.every(r => !r.post || r.key === "target"));
  assert.deepEqual(f.posts[0].client_meta, anchor(f.dest.id, 28, 15));
  assert.equal(f.posts[3].client_meta.node_id, f.nested.id);
  assert.equal(f.posts[1].comment_id, f.posts[0].id);
  assert.equal(f.storage.has(clipKey), false);
  assert.deepEqual(f.forbidden, []);
});

test("the recovery lookup never guesses between similar sections and never uses the destination as the source", async () => {
  const f = selectionFixture();
  f.figma.fileKey = "target";
  f.select();
  await f.do("connect");
  assert.equal((await recoverSelection(f, "target")).payload.code, "sourceNotFound");
  assert.equal((await recoverSelection(f, "../")).payload.code, "needSource");
  assert.equal((await f.do("recover", { fileHint:{key:"source",origin:"context"},
    targetId:f.dest.id,pageId:f.page2.id })).payload.code, "needSource");
  assert.equal(f.requests.length, 0);
  f.extraPages.push({ id: "2:0", type: "CANVAS", children: [{ ...f.from, id: "2:9" }] });
  assert.equal((await recoverSelection(f)).payload.code, "ambiguousSource");
  f.dest.name = "Different";
  assert.equal((await recoverSelection(f)).payload.code, "sourceNotFound");
  f.dest.name = f.from.name;
  f.dest.absoluteBoundingBox.height += 2;
  assert.equal((await recoverSelection(f)).payload.code, "sourceNotFound");
  assert.ok(f.requests.every(r => r.url.endsWith("?depth=2")));
  assert.equal(f.storage.has(clipKey), false);
  assert.equal(f.posts.length, 0);
});

test("a frame in another section is recovered with page and parent offsets, but unrelated pins are skipped", async () => {
  const f = selectionFixture();
  f.figma.fileKey = "target";
  f.from.type = f.dest.type = "FRAME";
  const parent = { ...frame("22:2", -200, 0, 600, 900, [f.from]), type: "SECTION" };
  f.page.type = "CANVAS";
  f.page.children = [parent];
  f.comments.push(root("17", anchor(parent.id, 102, 15)), root("18", anchor(f.page.id, -90, 20)));
  f.comments.push(root("19", {x:-90,y:20,page_id:"9:99"}));
  f.select();
  await f.do("connect");
  const result = await recoverSelection(f);
  assert.equal(result.event, "recovered");
  assert.match(f.requests[0].url, /\?depth=3$/);
  const rows = result.payload.clip.rows;
  assert.deepEqual(rows.find(r => r.id === "17").meta.node_offset, {x:2,y:5});
  assert.deepEqual(rows.find(r => r.id === "18").meta.node_offset, {x:10,y:10});
  assert.ok(!rows.some(r => r.id === "19"));
  assert.equal(f.posts.length, 0);
});

test("a change of selection, a stale file version or a failed storage write cannot report a successful recovery", async () => {
  const f = communityWindow("target");
  f.select();
  await f.do("connect");
  f.intercept = () => { f.select(null); };
  assert.equal((await recoverSelection(f)).payload.code, "changedTarget");
  f.select();
  f.intercept = ({url}) => success({ name: "source", document: f.file, version: url.includes("depth") ? "A" : "B" });
  assert.equal((await recoverSelection(f)).payload.code, "sourceNotFound");
  f.intercept = null;
  f.figma.clientStorage.setAsync = async () => {};
  assert.equal((await recoverSelection(f)).payload.code, "storage");
  assert.equal(f.storage.has(clipKey), false);
  assert.equal(f.posts.length, 0);
});

test("recover rechecks a late copy without reading clipboard metadata and distinguishes storage errors", async () => {
  const a = selectionFixture();
  await a.do("connect");
  const b = communityWindow("target", a.storage);
  b.select();
  assert.equal((await b.do("init")).payload.clip, null);
  await a.do("capture");
  const result = await b.do("recover");
  assert.equal(result.event, "recovered");
  assert.equal(result.payload.clip.name, a.from.name);
  assert.equal(result.payload.clip.recovered, undefined);
  assert.equal(b.requests.length, 1);
  assert.equal(b.requests[0].key, "source");
  const c = communityWindow("target", a.storage);
  const read = c.figma.clientStorage.getAsync;
  c.figma.clientStorage.getAsync = async key => {
    if (key === clipKey) throw Error("I/O error");
    return read(key);
  };
  const failed = await c.do("init");
  assert.equal(failed.payload.code, "readStorage");
  assert.equal(failed.payload.connected, true);
  assert.ok(a.storage.has(clipKey));
  assert.equal(b.posts.length + c.posts.length, 0);
});

function commentPanel() {
  const html = fs.readFileSync(path.join(__dirname, "ui.html"), "utf8");
  const start = html.indexOf('const modal = get("commentCopyModal")');
  const end = html.indexOf("</script>", start);
  assert.ok(start > 0 && end > start);
  return html.slice(start, end);
}

test("the two primary actions never use the OS clipboard, recover, or require a separate identify click", () => {
  const panel = commentPanel();
  // The Community package must handle missing file keys without requesting private APIs.
  const manifest = require("./manifest.json");
  assert.equal(manifest.enablePrivatePluginApi, false);
  assert.deepEqual(manifest.permissions, ["currentuser"]);
  assert.doesNotMatch(panel, /navigator\.clipboard|ccConfirmPaste|ccRecover|execCommand|figmeta|locate\("identify"\)/);
  assert.match(panel, /get\("ccCopyKey"\)\.textContent = modifier \+ "L"/);
  assert.match(panel, /selectionLinkField\.placeholder = .*modifier \+ "V"/);
  assert.match(panel, /run\("capture", "loading", selectionArgs\(\)\)/);
  assert.match(panel, /run\(pending \? "resume" : "paste"/);
  assert.match(panel, /setInterval\(syncClip,/);
  assert.match(panel, /clearInterval\(syncTimer\)/);
  assert.match(panel, /document\.hidden/);
  assert.match(panel, /post\("sync-clip", \{ clipId \}\)/);
});

test("an already open B picks up the exact A copy and posts only after paste, without duplicate reads", async () => {
  const a = selectionFixture();
  a.figma.root.name = "File A";
  await a.do("connect");
  const b = selectionFixture(a.storage);
  b.figma.fileKey = "target";
  b.figma.root.name = "File B";
  b.select(null);
  assert.equal((await b.do("init")).payload.clipId, "");
  const copied = await a.do("capture", { targetId: a.from.id, pageId: a.page.id });
  assert.equal(copied.event, "captured");
  assert.equal(copied.payload.clip.sourceName, "File A / Page 1");
  const sync = await b.do("sync-clip", { clipId: "" });
  assert.equal(sync.event, "synced");
  const { clipId, clip } = sync.payload;
  assert.ok(clipId && clipId === copied.payload.clipId);
  assert.equal(clip.name, a.from.name);
  assert.equal(sync.payload.target.issue, "selection");
  b.select();
  assert.equal(b.events.at(-1).payload.fileName, "File B");
  const count = b.events.length;
  await b.do("sync-clip", { clipId });
  await b.do("sync-clip", { clipId });
  assert.equal(b.events.length, count);
  assert.equal(b.requests.length, 1);
  assert.equal(a.posts.length + b.posts.length, 0);
  const pasted = await b.click(["10", "13"], { clipId });
  assert.equal(pasted.event, "pasted");
  assert.deepEqual([pasted.payload.roots, pasted.payload.replies], [2, 2]);
  assert.equal(b.posts[0].client_meta.node_id, b.dest.id);
  assert.equal((await a.do("sync-clip", { clipId })).payload.clip, null);
  assert.equal(a.posts.length, 0);
});

test("when the host supplies editor URLs, one click per file works without exposing file keys through private API", async () => {
  const a = communityWindow("source");
  await a.do("connect");
  const b = communityWindow("target", a.storage);
  b.select();
  b.nodes[b.dest.id] = b.dest;
  await b.do("init");
  const capture = await a.do("capture", { fileHint: { key:"source", origin:"context" },
    targetId:a.from.id, pageId:a.page.id });
  assert.equal(capture.event, "captured");
  const sync = await b.do("sync-clip", { clipId:"" });
  assert.equal(sync.event, "synced");
  assert.equal(b.posts.length, 0);
  const result = await b.click(["13"], { clipId:sync.payload.clipId, fileHint:{ key:"target", origin:"context" } });
  assert.equal(result.event, "pasted");
  assert.equal(b.posts.length, 1);
  assert.ok(b.requests.every(r => !r.post || r.key === "target"));
  assert.deepEqual(b.posts[0].client_meta.node_offset, { x:5, y:5 });
  assert.deepEqual([...a.forbidden, ...b.forbidden], []);
});

test("a stale button cannot post a replacement copy, including overlapping comment IDs", async () => {
  const a = selectionFixture();
  await a.do("connect");
  const old = (await a.do("capture")).payload.clipId;
  const b = selectionFixture(a.storage);
  b.figma.fileKey = "target";
  b.select();
  await b.do("init");
  a.from.name = "New copy";
  const latest = (await a.do("capture")).payload.clipId;
  assert.notEqual(old, latest);
  await b.do("sync-clip", { clipId: old });
  assert.equal((await b.click(["10"], { clipId: old })).payload.code, "clipExpired");
  assert.equal((await b.do("clear-clip", { clipId: old })).payload.code, "clipExpired");
  assert.equal(a.storage.get(clipKey).id, latest);
  assert.equal(b.posts.length, 0);
  assert.equal((await b.do("sync-clip", { clipId: "" })).payload.clipId, latest);
});

test("inline checks reject stale context, foreign design metadata and a changed selection before posting", async () => {
  const a = selectionFixture();
  await a.do("connect");
  const { clipId } = (await a.do("capture")).payload;
  const b = communityWindow("target", a.storage);
  b.select();
  b.nodes[b.dest.id] = b.dest;
  await b.do("init");
  for (const origin of ["selection","paste","auto","other"]) {
    const fileHint = { key:"target", origin, nodeId:b.dest.id };
    assert.equal((await b.click(["10"], { clipId, fileHint })).payload.code, "needCopy");
  }
  const fileHint = { key: "target", origin: "context" };
  const args = { clipId, fileHint };
  b.figma.root.name = "Different file";
  assert.equal((await b.click(["10"], args)).payload.code, "fileMismatch");
  b.figma.root.name = "target";
  b.intercept = ({url}) => { if (url.includes("/nodes?")) b.select(null); };
  assert.equal((await b.click(["10"], args)).payload.code, "changedTarget");
  assert.equal(a.storage.get(clipKey).id, clipId);
  assert.equal(b.posts.length, 0);
});

test("if a new copy replaces the source during on-click URL verification, no comment is posted", async () => {
  const a = selectionFixture();
  await a.do("connect");
  const { clipId } = (await a.do("capture")).payload;
  const b = communityWindow("target", a.storage);
  b.select();
  b.nodes[b.dest.id] = b.dest;
  await b.do("init");
  b.intercept = async ({url}) => { if (url.includes("/nodes?")) await a.do("capture"); };
  const result = await b.click(["13"], { clipId, fileHint: { key:"target", origin:"context" } });
  assert.equal(result.payload.code, "clipExpired");
  assert.equal(b.posts.length, 0);
  assert.notEqual(a.storage.get(clipKey).id, clipId);
});

test("an unavailable host ID only allows explicit file binding, never a write on entering the link", async () => {
  const a = communityWindow("source");
  await a.do("connect");
  const bind = f => f.do("bind-file", { fileHint:{key:f.figma.root.name,origin:"selection",nodeId:f.figma.currentPage.selection[0].id},
    pageId:f.figma.currentPage.id, targetId:f.figma.currentPage.selection[0].id });
  assert.equal((await a.do("bind-file", {fileHint:{key:"source", origin:"context"}})).payload.code, "fileMismatch");
  assert.equal((await bind(a)).event, "identified");
  assert.equal(a.storage.has(clipKey), false);
  const {clipId} = (await a.do("capture")).payload;
  const b = communityWindow("target", a.storage);
  b.select();
  b.nodes[b.dest.id] = b.dest;
  await b.do("init");
  assert.equal((await bind(b)).event, "identified");
  assert.equal(a.posts.length + b.posts.length, 0);
  await b.do("reset");
  assert.equal((await b.do("init")).payload.canSelect, true);
  assert.equal((await b.click(["13"], {clipId})).event, "pasted");
});

test("an explicitly pasted selection link exposes only a file key and one validated node ID", () => {
  const html = fs.readFileSync(path.join(__dirname, "ui.html"), "utf8");
  const start = html.indexOf("function selectionLink(text)", html.indexOf('const modal = get("commentCopyModal")'));
  const end = html.indexOf("function selectionArgs()", start);
  assert.ok(start > 0 && end > start);
  const parse = vm.runInNewContext("(() => {" + html.slice(start, end) + "return selectionLink; })()", { URL });
  const value = parse("https://www.figma.com/design/main/branch/work/My-file?node-id=1-2&t=never-share-me");
  assert.deepEqual(JSON.parse(JSON.stringify(value)), { key:"work", nodeId:"1:2", origin:"selection" });
  assert.equal(parse(target).nodeId, "3:4");
  for (const invalid of [source.replace("www.figma.com", "figma.com.invalid"),source.replace("https:", "http:"),
      source.replace("1-2","2-3,1-2"), source + "&node-id=6-7", source.replace("1-2","invalid"),
      "https://figma.com/design/key/File", "text " + source, source + "a".repeat(4100)]) {
    assert.equal(parse(invalid), null);
  }
});

test("a selection shortcut still verifies the live file and target and cannot post by itself", async () => {
  const a = communityWindow("source");
  await a.do("connect");
  const fileHint = { key:"source", origin:"selection", nodeId:a.from.id };
  for (const [nodeId,code] of [["2:3","fileMismatch"], ["","needCopy"], ["../../","needCopy"], [123,"needCopy"]]) {
    assert.equal((await a.do("capture", {fileHint:{...fileHint,nodeId}})).payload.code, code);
  }
  assert.equal(a.requests.length,0);
  assert.equal((await a.do("capture", {fileHint})).payload.clip.rows.length, 3);
  assert.equal(a.posts.length,0);
  const b = communityWindow("target",a.storage);
  b.nodes[b.dest.id] = b.dest;
  b.select();
  await b.do("init");
  assert.equal((await b.do("identify",{fileHint})).payload.code,"fileMismatch");
  const targetHint = {key:"target",origin:"selection",nodeId:b.dest.id};
  const verified = await b.do("identify",{fileHint:targetHint});
  assert.equal(verified.event,"identified");
  assert.equal(verified.payload.target.fileName,"target");
  assert.equal(b.posts.length,0);
  assert.equal((await b.click(["13"])).event,"pasted");
  assert.equal(b.posts.length,1);
  assert.ok(b.requests.every(r=>!r.post||r.key==="target"));
});

test("an explicit selection can disambiguate the original without a name search or a design write", async () => {
  const b = communityWindow("target");
  b.select();
  await b.do("connect");
  b.extraPages.push({id:"22:1",type:"CANVAS",children:[{...b.from,id:"22:2"}]});
  const fileHint = {key:"source",nodeId:b.from.id,origin:"selection"};
  const recovered = await b.do("recover",{fileHint,targetId:b.dest.id,pageId:b.page2.id});
  assert.equal(recovered.event,"recovered");
  assert.equal(recovered.payload.clip.sourceId,b.from.id);
  assert.equal(recovered.payload.clip.rows.length,3);
  assert.equal(recovered.payload.canSelect,false);
  assert.equal(b.posts.length,0);
  assert.equal(b.requests.length,2);
  assert.ok(b.requests[0].url.endsWith("?ids=1%3A2"));
  assert.deepEqual(b.forbidden,[]);
});

test("editor context uses a valid Figma origin and a branch key if applicable", () => {
  const panel = commentPanel();
  const document = { referrer: "" };
  const start = panel.indexOf("function contextKey()");
  const end = panel.indexOf("function fileAvailable()", start);
  const read = vm.runInNewContext("(() => {" + panel.slice(start, end) + "return contextKey;})()", { document, contextRejected:false });
  for (const referrer of ["","https://www.figma.com/", "https://figma.com.invalid/design/source",
      "https://figma.com/design/key/branch/bad+value", "https://unrelated.example/design/target", "http://figma.com/design/foo"]) {
    document.referrer = referrer;
    assert.equal(read(), "");
  }
  document.referrer = "https://www.figma.com/design/main/branch/feat_2/Test";
  assert.equal(read(), "feat_2");
  document.referrer = "https://figma.com/file/demo/Test";
  assert.equal(read(), "demo");
});

test("expired pins disappear and deleted threads are never recreated in a second file", async () => {
  const a = selectionFixture();
  await a.do("connect");
  await a.do("capture");
  const b = selectionFixture(a.storage);
  b.comments = b.comments.filter(c => c.id !== "10");
  const clip = (await b.do("init")).payload.clip;
  assert.deepEqual(clip.rows.map(row => row.id), ["13", "15"]);
  b.storage.get(clipKey).expiresAt = Date.now() - 100;
  assert.equal((await b.do("init")).payload.clip, null);
  assert.ok(!a.storage.has(clipKey));
});

test("interrupted posting resumes on the same native section, skipping previously posted items", async () => {
  const f = selectionFixture();
  await f.do("init");
  await f.do("connect");
  await f.do("capture");
  f.select();
  f.intercept = ({ post }) => post && f.posts.length === 1 ? { status: 500 } : null;
  const result = await f.click(["10"]);
  assert.equal(result.payload.pending, true);
  assert.equal(f.storage.has(clipKey), true);
  f.intercept = null;
  f.select({ ...f.dest, id: "7:20" });
  assert.equal(f.events.at(-1).payload.issue, "changedTarget");
  f.select();
  const args = { targetId: f.dest.id, pageId: f.page2.id };
  assert.equal((await f.do("resume", args)).event, "pasted");
  assert.equal(f.posts.length, 3);
  assert.equal(f.page2.children[0], f.dest);
  assert.equal(f.storage.has(clipKey), false);
});

test("clearing a stale panel does not erase a newer comment clipboard in another tab", async () => {
  const a = selectionFixture();
  await a.do("connect");
  await a.do("capture");
  const b = selectionFixture(a.storage);
  await b.do("init");
  b.from.name = "Latest";
  await b.do("capture");
  await a.do("clear-clip");
  assert.equal(b.storage.has(clipKey), true);
  assert.equal((await a.do("sync-clip")).payload.clip.name, "Latest");
});

test("a newer selection copied in a second window survives completion of the first paste", async () => {
  const a = selectionFixture();
  await a.do("connect");
  await a.do("capture");
  const b = selectionFixture(a.storage);
  await b.do("init");
  a.select();
  b.from.name = "New selection";
  a.intercept = async ({ post }) => {
    if (post) await b.do("capture");
  };
  assert.equal((await a.click(["13"])).event, "pasted");
  assert.equal(a.storage.has(clipKey), true);
  assert.equal((await a.do("init")).payload.clip.name, "New selection");
});

const linksKey = "piger:comment-linked-files:v1";

function publicEditor(name, storage, sessionId = 101) {
  const f = communityWindow(name, storage);
  f.figma.currentUser = {
    id: "test-user", sessionId,
    get name() { throw Error("Profile names should not be accessed"); },
    get photoUrl() { throw Error("Profile pictures should not be accessed"); }
  };
  if (name === "target") {
    f.select();
    f.nodes[f.dest.id] = f.dest;
  }
  f.bind = (remember = true, linkId) => {
    const page = f.figma.currentPage, targetId = page.selection[0].id;
    const fileHint = linkId ? undefined : { key:name, origin:"selection", nodeId:targetId };
    return f.do("bind-file", { remember, fileHint, linkId, targetId, pageId:page.id });
  };
  return f;
}

test("a public account denied access during review can connect later without changing plugin configuration", async () => {
  const f = publicEditor("source");
  f.authIntercept = url => url.pathname.endsWith("/start")
    ? success({ url:connectUrl, ticket:testTicket, display:"123456" }) : {status:403, ok:false};
  const denied = await f.do("connect");
  assert.equal(denied.payload.code,"unapproved");
  assert.equal(denied.payload.connected,false);
  assert.equal(f.storage.size,0);
  assert.equal(f.requests.length,0);
  f.authIntercept = null;
  assert.equal((await f.do("connect")).event,"connected");
  assert.equal((await f.bind()).event,"identified");
  assert.equal((await f.do("capture")).event,"captured");
  assert.equal(f.posts.length,0);
});

test("two public windows restore links across plugin launches and post only to the independently checked B", async () => {
  const a = publicEditor("source");
  assert.ok(require("./manifest.json").permissions.includes("currentuser"));
  await a.do("connect");
  const b = publicEditor("target",a.storage,202);
  await b.do("init");
  const sourceLink = (await a.bind()).payload.fileLink;
  const targetLink = (await b.bind()).payload.fileLink;
  assert.ok(sourceLink.id && targetLink.id);
  assert.equal(a.storage.get(linksKey).length,2);
  assert.doesNotMatch(JSON.stringify(a.storage.get(linksKey)),/https|token|encrypted|김민|첫 줄|선택한|replies|client_meta|author/);
  const aa = publicEditor("source",a.storage);
  const bb = publicEditor("target",a.storage,202);
  assert.equal((await aa.do("init")).payload.fileLink.automatic,true);
  assert.equal((await bb.do("init")).payload.fileLink.automatic,true);
  assert.equal(aa.requests.length + bb.requests.length,0);
  const result = await aa.do("capture", {linkId:sourceLink.id, targetId:aa.from.id, pageId:aa.page.id});
  assert.equal(result.event,"captured");
  const sync = await bb.do("sync-clip",{clipId:""});
  assert.equal(sync.payload.fileLink.id,targetLink.id);
  assert.equal(aa.posts.length+bb.posts.length,0);
  const paste = await bb.click(["13"],{linkId:targetLink.id,clipId:sync.payload.clipId});
  assert.equal(paste.event,"pasted");
  assert.equal(bb.posts.length,1);
  assert.ok(bb.requests.some(r=>r.key==="target" && r.url.includes("/nodes?")));
  assert.ok(bb.requests.every(r=>!r.post||r.key==="target"));
  assert.equal(a.storage.get(linksKey).length,2);
  assert.equal(a.storage.has(clipKey),false);
  assert.deepEqual([...aa.forbidden,...bb.forbidden],[]);
});

test("a different tab or unavailable session requires an explicit recent-file choice", async () => {
  const a = publicEditor("source");
  await a.do("connect");
  const id = (await a.bind()).payload.fileLink.id;
  for (const session of [null,202]) {
    const reopened = publicEditor("source",a.storage,session);
    const info = (await reopened.do("init")).payload.fileLink;
    assert.equal(info.id,id);
    assert.equal(info.automatic,false);
    assert.equal((await reopened.do("capture",{linkId:id})).payload.code,"linkExpired");
    assert.equal(reopened.requests.length,0);
    await reopened.do("init");
    assert.equal((await reopened.bind(false,id)).event,"identified");
    assert.equal(reopened.requests.length,1);
    assert.equal(reopened.posts.length,0);
  }
});

test("a saved link is ignored after expiry, a page change or an ambiguous file match", async () => {
  const a = publicEditor("source");
  await a.do("connect");
  const id = (await a.bind()).payload.fileLink.id;
  const [entry] = a.storage.get(linksKey);
  for (const list of [
    [{...entry,until:Date.now()-50}], [{...entry,pages:"different"}],
    [entry,{...entry,key:"duplicate",id:"same-name"}], [{...entry,owner:"other"}]
  ]) {
    a.storage.set(linksKey,list);
    const b = publicEditor("source",a.storage);
    assert.equal((await b.do("init")).payload.fileLink.id,"");
    if (list[0].until <= Date.now()) assert.equal(a.storage.has(linksKey),false);
    assert.equal((await b.do("capture",{linkId:id})).payload.code,"linkExpired");
    assert.equal(b.requests.length,0);
  }
});

test("a cached target never posts when live geometry or local credentials change", async () => {
  const a = publicEditor("source");
  await a.do("connect");
  await a.bind();
  const {clipId} = (await a.do("capture")).payload;
  const b = publicEditor("target",a.storage);
  await b.do("init");
  const {id} = (await b.bind()).payload.fileLink;
  const bb = publicEditor("target",a.storage);
  await bb.do("init");
  bb.nodes[bb.dest.id] = {...bb.dest, absoluteBoundingBox: {...bb.dest.absoluteBoundingBox,x:-99}};
  const result = await bb.click(["13"],{clipId, linkId:id});
  assert.equal(result.payload.code,"fileMismatch");
  assert.equal(result.payload.fileLink.id,"");
  assert.equal(bb.posts.length,0);
  assert.equal(a.storage.get(clipKey).id,clipId);
  await bb.do("init");
  await b.do("forget-file");
  assert.equal((await bb.click(["13"],{clipId, linkId:id})).payload.code,"linkExpired");
  assert.equal(bb.posts.length,0);
});

test("file linking supports opt-out, forgetting one file and disconnecting", async () => {
  const a = publicEditor("source");
  await a.do("connect");
  assert.equal((await a.bind(false)).payload.canSelect,true);
  assert.equal(a.storage.has(linksKey),false);
  await a.do("forget-file");
  await a.bind();
  const b = publicEditor("target",a.storage);
  await b.do("init");
  await b.bind();
  const forgotten = await b.do("forget-file");
  assert.equal(forgotten.payload.canSelect,false);
  assert.equal(forgotten.payload.fileLink.id,"");
  assert.deepEqual(Array.from(a.storage.get(linksKey),e=>e.key),["source"]);
  const disconnected = await a.do("disconnect");
  assert.equal(disconnected.payload.connected,false);
  assert.equal(a.storage.size,0);
});

test("another signed-in editor cannot load someone else's saved connection, pins or file names", async () => {
  const a = publicEditor("source");
  await a.do("connect");
  await a.bind();
  await a.do("capture");
  const b = publicEditor("target",a.storage);
  b.figma.currentUser.id = "different-user";
  const result = await b.do("init");
  assert.equal(result.payload.code,"accountMismatch");
  assert.equal(result.payload.connected,false);
  assert.equal(result.payload.clip,null);
  assert.equal(result.payload.fileLink,null);
  assert.equal(b.requests.length,0);
  assert.equal((await b.do("connect")).payload.code,"accountMismatch");
  assert.equal(a.storage.get("piger:comment-oauth:v2"),"encrypted");
  assert.equal(a.storage.has(clipKey),true);
});

test("an unavailable editor login cannot expose a saved account or its copy", async () => {
  const a = publicEditor("source");
  await a.do("connect");
  await a.bind();
  await a.do("capture");
  for (const unavailable of [null, {id: null}, undefined]) {
    const b = publicEditor("target",a.storage);
    Object.defineProperty(b.figma, "currentUser", {get() {
      if (unavailable === undefined) throw Error("permission unavailable");
      return unavailable;
    }});
    const result = await b.do("init");
    assert.equal(result.payload.code,"editorLogin");
    assert.equal(result.payload.connected,false);
    assert.equal(result.payload.clip,null);
    assert.equal(b.requests.length,0);
    assert.equal(a.storage.has(clipKey),true);
  }
});

test("an account switch mid-transfer stops the first POST", async () => {
  const a = publicEditor("source");
  await a.do("connect");
  await a.bind();
  const {clipId} = (await a.do("capture")).payload;
  const b = publicEditor("target",a.storage);
  await b.do("init");
  await b.bind();
  b.intercept = ({url}) => { if (url.endsWith("/comments")) b.figma.currentUser.id="other"; };
  const event = await b.click(["13"],{clipId});
  assert.equal(event.payload.code,"accountMismatch");
  assert.equal(b.posts.length,0);
});
