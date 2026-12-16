"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const test = require("node:test");
const crypto = require("node:crypto");
const createServer = require("./comment-copy-oauth");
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

function fixture(storage = new Map(), clips = new Map()) {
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
    storage, clips, listeners: {}, figma: {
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
    if (req.origin === "http://localhost:3847" && !req.pathname.startsWith("/v1/files/")) {
      const ticket = (options.headers.Authorization || "").replace(/^Bearer /, "");
      if (req.pathname === "/start") return success({ url: "https://www.figma.com/oauth?client_id=test", ticket: "test" });
      if (req.pathname === "/result" || req.pathname === "/restore") {
        return success({ expiresAt: Date.now() + 3600000, sealed: "encrypted" });
      }
      if (req.pathname === "/clip" && post) {
        const id = "test-clip-" + (clips.size + 1);
        post.summary.expiresAt = Date.now() + 3600000;
        clips.set(id, post);
        return success({ id, expiresAt: post.summary.expiresAt });
      }
      if (req.pathname === "/clip" && clips.has(ticket)) return success(clips.get(ticket).summary);
      if (req.pathname === "/discard") {
        clips.delete(ticket);
        return { ok: true, status: 204 };
      }
      return { status: 404 };
    }
    requests.push({ url, options, post, key });
    if (state.intercept) {
      const result = await state.intercept({ url, options, post, key });
      if (result) return result;
    }
    if (req.origin !== "http://localhost:3847") throw Error("Unexpected host");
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
  assert.ok(manifest.networkAccess.devAllowedDomains.includes("http://localhost:3847"));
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
  assert.ok(f.requests.every(r => r.options.headers.Authorization === "Bearer encrypted"));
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
  assert.equal(second.payload.code, "offline");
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

test("OAuth handoff validates state, exchanges with PKCE and gives the plugin a single-use result", async () => {
  let exchange;
  let upstream;
  const server = createServer("test-id", "test-secret", async (url, options) => {
    exchange = { url, options };
    if (upstream) return upstream;
    return success({ access_token: token });
  });
  const call = (url, headers = {}, method = "GET") => new Promise(resolve => {
    const req = { method, headers: { host: "localhost:3847", ...headers }, url };
    server.emit("request", req, {
      setHeader() {},
      writeHead(status) { this.status = status; },
      end(body) { resolve({ status: this.status, body }); }
    });
  });
  assert.equal((await call("/start", { origin: "https://example.com" }, "POST")).status, 403);
  assert.equal((await call("/start", {}, "POST")).status, 404);
  const start = await call("/start", { "x-piger-plugin": "comment-copy" }, "POST");
  const { url, ticket } = JSON.parse(start.body);
  const params = new URL(url).searchParams;
  const state = params.get("state");
  const poll = () => call("/result", { authorization: "Bearer " + ticket });
  assert.ok(state && state !== ticket && !url.includes(ticket));
  assert.ok(!start.body.includes("test-secret"));
  assert.equal((await call("/callback?code=synthetic&state=wrong")).status, 400);
  assert.equal((await poll()).status, 202);
  const callback = "/callback?code=synthetic&state=" + state;
  const result = await call(callback);
  assert.equal(result.status, 200);
  assert.ok(!result.body.includes(token));
  assert.equal(exchange.url, "https://api.figma.com/v1/oauth/token");
  const verifier = exchange.options.body.get("code_verifier");
  assert.equal(crypto.createHash("sha256").update(verifier).digest("base64url"), params.get("code_challenge"));
  assert.equal((await call(callback)).status, 400);
  const account = JSON.parse((await poll()).body);
  assert.equal(account.access_token, undefined);
  assert.ok(!account.sealed.includes(token));
  const restored = await call("/restore", { authorization: "Bearer " + account.sealed }, "POST");
  assert.equal(JSON.parse(restored.body).access_token, undefined);
  assert.equal(JSON.parse(restored.body).expiresAt, account.expiresAt);
  assert.equal((await call("/restore", { authorization: "Bearer fake" }, "POST")).status, 401);
  assert.equal((await poll()).status, 404);
  const headers = { authorization: "Bearer " + account.sealed, "x-piger-plugin": "comment-copy" };
  const path = "/v1/files/test/comments";
  upstream = Response.json({ comments: [] });
  assert.equal((await call(path, headers)).status, 200);
  assert.equal(exchange.url, "https://api.figma.com" + path);
  assert.equal(exchange.options.headers.Authorization, "Bearer " + token);
  assert.equal((await call(path)).status, 401);
  assert.equal((await call(path, headers, "DELETE")).status, 405);
  assert.equal((await call("/v1/files/../me", headers)).status, 404);
  assert.equal((await call("/v1/files/test/nodes?id=123", headers)).status, 400);
  upstream = Response.json({ err: "Invalid token" }, { status: 403 });
  assert.equal((await call(path, headers)).status, 401);
  upstream = Response.json({ err: "Invalid scope" }, { status: 403 });
  assert.equal(JSON.parse((await call(path, headers)).body).reason, "scope");
  upstream = Response.json({ err: "Organization policy" }, { status: 403 });
  assert.equal(JSON.parse((await call(path, headers)).body).reason, "policy");
  upstream = Response.json({ err: "No access" }, { status: 403 });
  assert.equal(JSON.parse((await call(path, headers)).body).reason, "access");
});

test("OAuth account connection keeps the bearer credential outside UI messages", async () => {
  const f = fixture();
  let opened;
  f.figma.openExternal = url => { opened = url; };
  assert.equal((await f.do("init")).payload.connected, false);
  assert.equal((await f.do("connect")).event, "connected");
  assert.equal(opened, "https://www.figma.com/oauth?client_id=test");
  assert.equal((await f.load()).event, "preview");
  assert.equal(f.requests.at(-1).options.headers.Authorization, "Bearer encrypted");
  assert.ok(!JSON.stringify(f.events).includes(token));
  assert.deepEqual([...f.storage.values()], ["encrypted"]);
  const reopened = fixture(f.storage);
  assert.equal((await reopened.do("init")).payload.connected, true);
  await reopened.do("disconnect");
  assert.equal(f.storage.size, 0);
});

function selectionFixture(storage, clips) {
  const f = fixture(storage, clips);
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
  assert.deepEqual(Object.keys([...f.clips.values()][0]), ["summary"]);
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
  assert.equal(f.clips.size, 0);
  assert.deepEqual([...f.storage.values()], ["encrypted"]);
});

test("a different file can paste into its native copy even if IDs coincide; source notices auto-clear", async () => {
  const a = selectionFixture();
  await a.do("connect");
  await a.do("capture");
  const b = selectionFixture(a.storage, a.clips);
  b.figma.fileKey = "target";
  b.dest.id = a.from.id;
  b.select();
  const state = (await b.do("init")).payload;
  assert.ok(state.connected && state.clip && !state.target.issue);
  const result = await b.click(["13"]);
  assert.equal(result.event, "pasted");
  assert.equal(b.posts.length, 1);
  assert.equal(b.posts[0].client_meta.node_id, b.nested.id);
  assert.ok(b.requests.every(r => r.key === "target" && r.url.endsWith("/comments")));
  assert.equal(result.payload.cleared, true);
  assert.equal(b.clips.size, 0);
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
  assert.equal(f.clips.size, 1);
});

test("switching selections while fetching the target comments prevents a late POST", async () => {
  const f = selectionFixture();
  await f.do("connect");
  await f.do("capture");
  f.select();
  f.intercept = ({post}) => { if (!post) f.select(null); };
  assert.equal((await f.click(["10"])).payload.code, "changedTarget");
  assert.equal(f.posts.length, 0);
  assert.equal(f.clips.size, 1);
});

test("capture keeps a previous clipboard when the new selection has no comments", async () => {
  const f = selectionFixture();
  await f.do("connect");
  await f.do("capture");
  f.comments.length = 0;
  assert.equal((await f.do("capture")).payload.code, "empty");
  assert.equal(f.clips.size, 1);
  f.select();
  assert.equal((await f.click(["10"], { replies: false })).event, "pasted");
  assert.equal(f.posts.length, 1);
});

test("the helper caches only comment metadata and rejects old layer and image operations", async t => {
  const server = createServer("test", "secret");
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  t.after(() => { server.close(); server.closeAllConnections(); });
  const request = (url, method = "GET", id = "", body) => new Promise((resolve, reject) => {
    const req = require("node:http").request({
      host: "127.0.0.1", port: server.address().port, path: url, method,
      headers: { host: "localhost:3847", "X-Piger-Plugin": "comment-copy", Authorization: "Bearer " + id }
    }, res => {
      const chunks = [];
      res.on("data", chunk => chunks.push(chunk));
      res.on("end", () => resolve({ status: res.statusCode, body: Buffer.concat(chunks) }));
    });
    req.on("error", reject);
    req.end(body);
  });
  const metadata = { summary: { rows: [{ id: "10", text: "hello" }] } };
  const result = await request("/clip", "POST", "", JSON.stringify(metadata));
  assert.equal(result.status, 200);
  const { id } = JSON.parse(result.body);
  const read = await request("/clip", "GET", id);
  assert.deepEqual(JSON.parse(read.body).rows, metadata.summary.rows);
  assert.equal((await request("/clip", "GET", "wrong")).status, 404);
  assert.equal((await request("/layers", "GET", id)).status, 404);
  assert.equal((await request("/image/0", "POST", id, Buffer.from([1]))).status, 404);
  assert.equal((await request("/clip", "POST", "", JSON.stringify({ ...metadata, layers: {} }))).status, 400);
  assert.equal((await request("/discard", "POST", id)).status, 204);
  assert.equal((await request("/clip", "GET", id)).status, 404);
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
  assert.equal(f.clips.size, 1);
  f.intercept = null;
  f.select({ ...f.dest, id: "7:20" });
  assert.equal(f.events.at(-1).payload.issue, "changedTarget");
  f.select();
  const args = { targetId: f.dest.id, pageId: f.page2.id };
  assert.equal((await f.do("resume", args)).event, "pasted");
  assert.equal(f.posts.length, 3);
  assert.equal(f.page2.children[0], f.dest);
  assert.equal(f.clips.size, 0);
});

test("clearing a stale panel does not erase a newer comment clipboard in another tab", async () => {
  const a = selectionFixture();
  await a.do("connect");
  await a.do("capture");
  const b = selectionFixture(a.storage, a.clips);
  await b.do("init");
  b.from.name = "Latest";
  await b.do("capture");
  await a.do("clear-clip");
  assert.equal(b.clips.size, 1);
  assert.equal((await a.do("sync-clip")).payload.clip.name, "Latest");
});

test("a newer selection copied in a second window survives completion of the first paste", async () => {
  const a = selectionFixture();
  await a.do("connect");
  await a.do("capture");
  const b = selectionFixture(a.storage, a.clips);
  await b.do("init");
  a.select();
  b.from.name = "New selection";
  a.intercept = async ({ post }) => {
    if (post) await b.do("capture");
  };
  assert.equal((await a.click(["13"])).event, "pasted");
  assert.equal(a.clips.size, 1);
  assert.equal((await a.do("init")).payload.clip.name, "New selection");
});
