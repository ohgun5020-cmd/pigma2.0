;(() => {
  const originalOnMessage = figma.ui.onmessage;
  const api = "https://api.figma.com/v1/files/";
  const bridge = "https://pigerplugin.com/api/plugin/figma";
  const authKey = "piger:comment-oauth:v2";
  const clipKey = "piger:comment-clipboard:v3";
  let selectionListener = null;
  if (typeof figma.on === "function") {
    figma.on("selectionchange", () => {
      // Selection changes are hints only. Posting always requires a button click.
      if (selectionListener && auth && !active) selectionListener("target", destination());
    });
  }
  let auth = null;
  let clipboard = null;
  let pending = null;
  let active = null;
  let preview = null;
  let revision = 0;

  // The UI can choose IDs from a preview. Only this closure owns the destination,
  // the original text, and the credentials used for the actual POST requests.
  figma.ui.onmessage = async message => {
    const isCopyMessage = message && message.type === "comment-copy";
    if (!isCopyMessage) {
      return originalOnMessage(message);
    }
    const send = (event, payload) => figma.ui.postMessage({
      type: "comment-copy-event", request: message.request, event, payload
    });
    if (message.command === "reset" || message.command === "disconnect") {
      if (message.command === "reset") selectionListener = null;
      if (active && active.ticket) cancelLogin(active);
      if (active) active.stopped = true;
      if (!active || !active.pasting) active = null;
      if (message.command === "disconnect") {
        const removed = await forget();
        if (removed) await clearClip();
        send("disconnected");
      }
      preview = null;
      return;
    }
    if (message.command === "stop") {
      if (active) active.stopped = true;
      if (active && active.ticket) cancelLogin(active);
      return;
    }
    // A foreground action takes priority over an in-progress refresh from another tab.
    if (active && active.sync && message.command !== "sync-clip") active = null;
    if (message.command === "sync-clip") {
      if (!auth || active) return;
      const sync = { sync: true, send };
      active = sync;
      const cached = clipboard;
      try {
        await checkConnection(sync);
        await readClip(sync);
        check(sync);
        if (cached !== clipboard) send("synced", state());
      } catch (error) {
        if (active === sync && error.copyCode !== "stopped") {
          if (error.copyCode === "signin" && auth) await forget();
          send("error", Object.assign(state(), { code: error.copyCode || "network" }));
        }
      } finally {
        if (active === sync) active = null;
      }
      return;
    }
    if (active) return send("error", { code: "busy" });
    const job = { stopped: false, send };
    active = job;
    try {
      if (message.command === "init") {
        selectionListener = send;
        if (auth && auth.saved && auth.sealed !== await read(authKey)) dropConnection();
        check(job);
        if (auth && auth.expiresAt <= Date.now()) await forget();
        if (!auth) {
          const sealed = await read(authKey);
          if (sealed) {
            const result = await oauth("/restore", "POST", sealed);
            check(job);
            if (result.ok) {
              const data = await result.json();
              check(job);
              auth = accountFrom(data, sealed);
              auth.saved = true;
            } else if (result.status === 401) await forget(sealed);
            else fail("offline");
          }
        }
        if (auth) await readClip(job);
        check(job);
        send("ready", state());
      } else if (message.command === "selection") {
        const selection = figma.currentPage.selection;
        const file = currentKey();
        if (!file || (!message.fileMode && (selection.length !== 1 || !isFrame(selection[0])))) fail("selection");
        const node = message.fileMode ? "" : "?node-id=" + encodeURIComponent(selection[0].id);
        send("selection", { field: message.field, url: "https://www.figma.com/design/" + file + "/" + node });
      } else if (message.command === "connect") {
        preview = null;
        const account = await connect(job);
        check(job);
        auth = account;
        if (account.sealed) {
          try {
            await figma.clientStorage.setAsync(authKey, account.sealed);
            account.saved = true;
          } catch (_) { /* If storage is full, allow a session in this window only. */ }
        }
        await readClip(job);
        check(job);
        send("connected", state());
      } else if (!auth || auth.expiresAt <= Date.now()) {
        fail("signin");
      } else if (message.command === "capture") {
        await capture(job, message);
        send("captured", state());
      } else if (message.command === "paste" || message.command === "resume") {
        job.pasting = true;
        await paste(job, message);
      } else if (message.command === "clear-clip") {
        if (clipboard) await clearClip(clipboard.id);
        send("cleared", state());
      } else if (message.command === "preview") {
        preview = null;
        const source = parseLink(message.source, message.fileMode);
        const target = parseLink(message.target, message.fileMode);
        if (source.key === target.key && source.id === target.id) fail("same");
        const result = await prepare(job, source, target);
        check(job);
        preview = { revision: ++revision, target, rows: result.rows, created: Date.now() };
        send("preview", Object.assign({ revision }, result));
      } else if (message.command === "copy") {
        if (!preview || preview.revision !== message.revision || Date.now() - preview.created > 300000) fail("stale");
        const ids = new Set(message.ids || []);
        const rows = preview.rows.filter(row => ids.has(row.id) && (!row.resolved || message.resolved));
        if (!rows.length || rows.length !== ids.size) fail("empty");
        const plan = preview;
        preview = null;
        await copy(job, plan.target, rows, message.replies !== false, send);
      }
    } catch (error) {
      if (active === job) {
        const code = error.copyCode || "network";
        if (code === "signin" && auth) await forget();
        send("error", Object.assign(state(), { code, progress: job.progress, seconds: error.seconds || 0 }));
      }
    } finally {
      if (active === job) active = null;
    }
  };

  function fail(code, seconds) {
    const error = new Error(code);
    error.copyCode = code;
    error.seconds = seconds;
    throw error;
  }

  function check(job) {
    if (job !== active || job.stopped) fail("stopped");
    if (job.target && !sameSelection(job.target)) fail("changedTarget");
  }

  function currentKey() {
    try { return figma.fileKey || ""; } catch (_) { return ""; }
  }

  // The normal Figma clipboard owns the artwork. Keep just enough geometry
  // to verify the selection and place the pins in the new coordinate system.
  function selectedNode() {
    const selection = figma.currentPage.selection;
    const node = selection.length === 1 && selection[0];
    return node && (node.type === "FRAME" || node.type === "SECTION") && usable(node) ? node : null;
  }

  function sameSelection(target) {
    const node = selectedNode();
    return node && node.id === target.nodeId && figma.currentPage.id === target.pageId &&
      (!currentKey() || currentKey() === target.key);
  }

  function targetIssue(clip, node, key) {
    if (!node) return "selection";
    if (key === clip.sourceKey && node.id === clip.sourceId) return "same";
    const box = node.absoluteBoundingBox;
    if (node.type !== clip.kind || Math.abs(box.width - clip.width) > 1 ||
        Math.abs(box.height - clip.height) > 1) return "wrongTarget";
    if (key === clip.sourceKey) {
      for (let n = node.parent; n && n.type !== "DOCUMENT"; n = n.parent) {
        if (n.id === clip.sourceId) return "overlap";
      }
      if (clip.parentIds.includes(node.id)) return "overlap";
    }
    return "";
  }

  function destination() {
    const node = selectedNode();
    let issue = clipboard ? targetIssue(clipboard.summary, node, currentKey()) : "";
    if (!issue && pending && !sameSelection(pending)) issue = "changedTarget";
    return { id: node ? node.id : "", name: node ? node.name : "", pageId: figma.currentPage.id, issue };
  }

  function state() {
    return {
      canSelect: !!currentKey(), connected: !!auth,
      clip: auth && clipboard ? clipboard.summary : null,
      target: auth ? destination() : null, pending: !!pending
    };
  }

  async function read(name) {
    try { return await figma.clientStorage.getAsync(name); } catch (_) { return null; }
  }

  function dropConnection() {
    auth = clipboard = pending = preview = null;
  }

  async function forget(expected = auth && auth.sealed) {
    dropConnection();
    // A stale window must never delete a newer sign-in from another file.
    if (!expected || expected !== await read(authKey)) return false;
    try { await figma.clientStorage.deleteAsync(authKey); return true; }
    catch (_) { return false; }
  }

  async function checkConnection(job) {
    check(job);
    const current = auth;
    if (!current || current.expiresAt <= Date.now()) fail("signin");
    if (current.saved) {
      const saved = await read(authKey);
      check(job);
      if (current !== auth || saved !== current.sealed) {
        if (current === auth) dropConnection();
        fail("signin");
      }
    }
  }

  function accountFrom(data, sealed) {
    if (!sealed || typeof data.token !== "string" || !data.token || !(data.expiresAt > Date.now())) fail("oauth");
    return { sealed, token: data.token, owner: String(data.owner || ""), expiresAt: data.expiresAt };
  }

  // This server handles only OAuth. Never send it a file ID, comment or pin.
  async function oauth(path, method, ticket) {
    const headers = { "X-Piger-Plugin": "comment-copy" };
    if (ticket) headers.Authorization = "Bearer " + ticket;
    try { return await fetch(bridge + path, { method, headers }); } catch (_) { fail("offline"); }
  }

  function cancelLogin(job) {
    oauth("/cancel", "POST", job.ticket).catch(() => {});
    job.ticket = "";
  }

  async function connect(job) {
    const response = await oauth("/start", "POST");
    if (!response.ok) fail("oauth");
    const session = await response.json();
    if (!/^https:\/\/pigerplugin\.com\/api\/plugin\/figma\/authorize\?request=[A-Za-z0-9_-]{43}$/.test(session.url) ||
        !/^[A-Za-z0-9_-]{43}$/.test(session.ticket) || !/^\d{6}$/.test(session.display)) fail("oauth");
    job.ticket = session.ticket;
    if (job !== active || job.stopped) cancelLogin(job);
    check(job);
    figma.openExternal(session.url);
    job.send("waiting", { display: session.display });
    for (let attempt = 0; attempt < 120; attempt++) {
      await new Promise(resolve => setTimeout(resolve, 1500));
      check(job);
      const poll = await oauth("/result", "GET", session.ticket);
      check(job);
      if (poll.status === 202) continue;
      if (!poll.ok) fail(poll.status === 404 ? "expired" : "oauth");
      const result = await poll.json();
      check(job);
      job.ticket = "";
      return accountFrom(result, result.sealed);
    }
    cancelLogin(job);
    fail("expired");
  }

  function isFrame(node) {
    return node && ["FRAME", "SECTION", "COMPONENT", "INSTANCE"].includes(node.type);
  }

  function parseLink(value, fileMode) {
    const url = String(value || "").trim().split("#")[0];
    const match = /^https:\/\/(?:www\.)?figma\.com\/(?:design|file|proto)\/([A-Za-z0-9_-]+)(?:\/branch\/([A-Za-z0-9_-]+))?(?=\/|\?|$)/i.exec(url);
    if (!match) fail("link");
    const key = match[2] || match[1];
    if (fileMode) return { key, id: "" };
    const node = /[?&]node-id=([^&]+)/i.exec(url);
    if (!node) fail("frameLink");
    let id;
    try { id = decodeURIComponent(node[1]).replace(/-/g, ":"); } catch (_) { fail("frameLink"); }
    if (!/^I?\d+:\d+(?:;\d+:\d+)*$/.test(id)) fail("frameLink");
    return { key, id };
  }

  async function request(job, key, path, post, attempt = 0) {
    await checkConnection(job);
    const headers = { Authorization: "Bearer " + auth.token };
    const options = { method: post ? "POST" : "GET", headers };
    if (post) {
      headers["Content-Type"] = "application/json";
      options.body = JSON.stringify(post);
    }
    let response;
    try { response = await fetch(api + encodeURIComponent(key) + path, options); }
    catch (_) { fail("network"); }
    if (response.status === 429) {
      const headers = response.headers || {};
      const value = typeof headers.get === "function" ? headers.get("Retry-After") : headers["retry-after"] || headers["Retry-After"];
      const seconds = Math.ceil(Number(value)) || 0;
      // Only retry an explicit rejection. A lost POST response may represent
      // a successfully created comment, so never repeat it on a network error.
      if (attempt >= 3 || seconds > 120) fail("rate", seconds);
      for (let remaining = seconds > 0 ? seconds : 2 ** (attempt + 1); remaining > 0; remaining--) {
        check(job);
        job.send("rate-wait", { remaining, progress: job.progress });
        await new Promise(resolve => setTimeout(resolve, 1000));
      }
      return request(job, key, path, post, attempt + 1);
    }
    if (response.status === 401) fail("signin");
    if (response.status === 403) {
      let reason = "";
      try { reason = await response.text(); } catch (_) {}
      if (/scope/i.test(reason)) fail("scope");
      if (/invalid (?:oauth |access |developer )?token|expired|not authenticated|token is invalid|invalid_grant|bad credentials/i.test(reason)) fail("signin");
      if (/\b(organi[sz]ation|admin|policy|restricted|disabled)\b/i.test(reason)) fail("policy");
      fail(post ? "writeAccess" : "access");
    }
    if (response.status === 404) fail("missing");
    if (!response.ok) fail(post ? "post" : "network");
    return response.json();
  }

  async function comments(job, key) {
    const data = await request(job, key, "/comments");
    if (!Array.isArray(data.comments)) fail("network");
    return data.comments;
  }

  function groupThreads(items) {
    const replies = new Map();
    const roots = [];
    for (const item of items) {
      if (!item || !item.id) continue;
      if (item.parent_id) {
        const parent = String(item.parent_id);
        if (!replies.has(parent)) replies.set(parent, []);
        replies.get(parent).push(item);
      } else {
        roots.push(item);
      }
    }
    const byDate = (a, b) => Date.parse(a.created_at) - Date.parse(b.created_at);
    return roots.sort(byDate).map(root => ({
      root, replies: (replies.get(String(root.id)) || []).sort(byDate)
    }));
  }

  function describe(item) {
    return {
      id: String(item.id), author: String(item.user && item.user.handle || "Unknown"),
      number: item.order_id || "", text: String(item.message || "")
    };
  }

  async function clearClip(consumed) {
    clipboard = pending = null;
    // Another file can capture a newer selection while the previous one posts.
    try {
      const saved = await figma.clientStorage.getAsync(clipKey);
      if (saved && (!consumed || saved.id === consumed)) await figma.clientStorage.deleteAsync(clipKey);
      return true;
    } catch (_) { return false; }
  }

  async function readClip(job) {
    const saved = await read(clipKey);
    check(job);
    if (!saved || !saved.id || !(saved.expiresAt > Date.now()) || saved.owner !== auth.owner) {
      clipboard = pending = null;
      if (saved && saved.id && !(saved.expiresAt > Date.now())) await clearClip(saved.id);
      return;
    }
    if (clipboard && clipboard.id === saved.id) return;
    // Only pin positions, layer references and IDs travel between plugin windows.
    // Re-read the selected threads directly from Figma when a new window opens.
    const source = await comments(job, saved.sourceKey);
    check(job);
    const threads = new Map(groupThreads(source).map(t => [String(t.root.id), t]));
    const rows = [];
    for (const pin of saved.rows) {
      const thread = threads.get(pin.id);
      if (!thread || !String(thread.root.message || "").trim()) continue;
      rows.push(Object.assign({}, pin, describe(thread.root), {
        resolved: !!thread.root.resolved_at,
        replies: thread.replies.filter(r => r.message && r.message.trim()).map(describe)
      }));
    }
    const latest = await read(clipKey);
    check(job);
    if (!latest || latest.id !== saved.id || saved.expiresAt <= Date.now()) fail("clipExpired");
    if (!rows.length) {
      await clearClip(saved.id);
      fail("clipExpired");
    }
    const summary = Object.assign({}, saved, { rows, skipped: saved.skipped + saved.rows.length - rows.length });
    delete summary.owner;
    delete summary.id;
    clipboard = { id: saved.id, summary };
    pending = null;
  }

  // In a public plugin the file key may be unavailable. Never post to an
  // unverified file just because a user-supplied link contains a valid key.
  async function verifyFile(job, key, node) {
    if (currentKey()) return;
    const file = await request(job, key, "/nodes?depth=1&ids=" + encodeURIComponent(node.id));
    check(job);
    const match = file.nodes && file.nodes[node.id];
    const remote = match && match.document;
    if (!usable(remote) || remote.type !== node.type || remote.name !== node.name ||
        ["x","y","width","height"].some(p =>
          Math.abs(remote.absoluteBoundingBox[p] - node.absoluteBoundingBox[p]) > 1)) fail("fileMismatch");
  }

  async function capture(job, message) {
    const page = figma.currentPage;
    const node = selectedNode();
    if (!node) fail("selection");
    const key = currentKey() || parseLink(message.fileUrl, true).key;
    await verifyFile(job, key, node);
    const threads = groupThreads(await comments(job, key));
    check(job);
    if (figma.currentPage.id !== page.id || !sameSelection({ key, nodeId: node.id, pageId: page.id })) fail("changedTarget");
    const box = node.absoluteBoundingBox;
    // Index just the comment anchors. No layer contents, paints, fonts, or
    // binary assets are read, even for a section with thousands of children.
    const needed = new Set(threads.map(t => t.root.client_meta && t.root.client_meta.node_id).filter(Boolean));
    const anchors = new Map();
    const path = [];
    function walk(n) {
      if (!needed.size) return;
      if (needed.delete(n.id)) anchors.set(n.id, { node: n, path: path.slice() });
      if (!needed.size || !("children" in n)) return;
      const children = n.children;
      for (let i = 0; i < children.length && needed.size; i++) {
        path.push(i);
        walk(children[i]);
        path.pop();
      }
    }
    walk(node);
    const parents = new Map();
    for (let n = node.parent; n && n.type !== "DOCUMENT"; n = n.parent) parents.set(n.id, n);
    const rows = [];
    let skipped = 0;
    for (const thread of threads) {
      const root = thread.root;
      const meta = root.client_meta;
      if (!meta) { skipped++; continue; }
      const direct = anchors.get(meta.node_id);
      let pin;
      if (direct && !point(meta.node_offset)) { skipped++; continue; }
      if (direct) {
        pin = position(meta, meta.node_id, meta.node_offset);
      } else {
        const parent = parents.get(meta.node_id);
        if (meta.node_id && !parent) continue;
        if (meta.page_id && meta.page_id !== page.id) continue;
        if (!parent && !meta.page_id && figma.root.children.length !== 1) { skipped++; continue; }
        const p = parent ? meta.node_offset : meta;
        if (!point(p)) { skipped++; continue; }
        const offset = parent && parent.type !== "PAGE" ? parent.absoluteBoundingBox : { x: 0, y: 0 };
        if (!offset) { skipped++; continue; }
        const x = p.x + offset.x - box.x;
        const y = p.y + offset.y - box.y;
        if (x < 0 || y < 0 || x > box.width || y > box.height) continue;
        pin = position(meta, node.id, { x, y });
      }
      if (!root.message || !root.message.trim()) { skipped++; continue; }
      rows.push(Object.assign(describe(root), {
        path: direct ? direct.path : [], frame: direct ? direct.node.name : node.name,
        anchor: direct && direct.path.length ? relativeAnchor(direct.node, box) : null,
        resolved: !!root.resolved_at, meta: pin,
        replies: thread.replies.filter(r => r.message && r.message.trim()).map(describe)
      }));
    }
    if (!rows.length) fail("empty");
    const summary = {
      sourceKey: key, sourceId: node.id, pageId: page.id, name: node.name, kind: node.type,
      width: box.width, height: box.height, parentIds: Array.from(parents.keys()), rows, skipped
    };
    check(job);
    summary.expiresAt = Date.now() + 3600000;
    const id = Date.now() + "-" + Math.random().toString(36).slice(2);
    const saved = Object.assign({}, summary, {
      id, owner: auth.owner,
      rows: rows.map(row => ({
        id: row.id, path: row.path, frame: row.frame, anchor: row.anchor, meta: row.meta
      }))
    });
    try { await figma.clientStorage.setAsync(clipKey, saved); }
    catch (_) { fail("storage"); }
    if (active !== job || job.stopped) {
      await clearClip(id);
      fail("stopped");
    }
    clipboard = { id, summary };
    pending = null;
  }

  function relativeAnchor(node, box) {
    const b = node.absoluteBoundingBox;
    return b ? { kind: node.type, x: b.x - box.x, y: b.y - box.y } : null;
  }

  function mapPin(row, dest) {
    let node = dest;
    for (const index of row.path) {
      node = node && "children" in node ? node.children[index] : null;
      if (!node) break;
    }
    const saved = row.anchor;
    let offset = row.meta.node_offset;
    if (row.path.length) {
      // Native paste changes node IDs. Reattach a pin to the same nested
      // frame only if its path and local origin still agree. A restructured
      // subtree can instead use the original location inside the selection.
      const actual = node && relativeAnchor(node, dest.absoluteBoundingBox);
      if (!saved) {
        if (!node || node.name !== row.frame) fail("wrongTarget");
      } else if (!actual || saved.kind !== actual.kind || node.name !== row.frame ||
          Math.abs(saved.x - actual.x) > 1 || Math.abs(saved.y - actual.y) > 1) {
        node = dest;
        offset = { x: saved.x + offset.x, y: saved.y + offset.y };
      }
    }
    return Object.assign({}, row, { meta: position(row.meta, node.id, offset) });
  }

  async function paste(job, message) {
    const key = currentKey() || parseLink(message.fileUrl, true).key;
    const record = await read(clipKey);
    check(job);
    const saved = record && record.id;
    if (!clipboard || saved !== clipboard.id || record.owner !== auth.owner || record.expiresAt <= Date.now()) fail("clipExpired");
    const clip = clipboard.summary;
    const dest = selectedNode();
    const issue = targetIssue(clip, dest, key);
    if (issue) fail(issue);
    const target = { key, nodeId: dest.id, pageId: figma.currentPage.id };
    // Validate the selection shown in the panel again after all async work.
    // A late selectionchange must never redirect a click to another frame.
    if (message.targetId !== dest.id || message.pageId !== target.pageId) fail("changedTarget");
    job.target = target;
    await verifyFile(job, key, dest);
    check(job);
    if (message.command === "resume") {
      if (!pending || pending.clipId !== saved || !sameSelection(pending) || pending.key !== key) fail("changedTarget");
    } else {
      const ids = new Set(message.ids || []);
      const rows = clip.rows.filter(row => ids.has(row.id) && (!row.resolved || message.resolved));
      if (!rows.length || rows.length !== ids.size) fail("empty");
      pending = Object.assign({}, target, { clipId: saved, rows: rows.map(row => mapPin(row, dest)),
        replies: message.replies !== false });
    }
    const progress = {};
    // copy() checks the target file for existing threads before any POST.
    await copy(job, target, pending.rows, pending.replies, (event, data) => {
      if (event === "progress") job.send(event, data);
      else Object.assign(progress, data);
    });
    progress.cleared = await clearClip(pending.clipId);
    job.send("pasted", progress);
  }

  function usable(node) {
    const b = node && node.absoluteBoundingBox;
    return b && Number.isFinite(b.x) && Number.isFinite(b.y) && b.width > 0 && b.height > 0;
  }

  function point(value) {
    return value && Number.isFinite(value.x) && Number.isFinite(value.y);
  }

  function position(meta, id, offset, from, to) {
    const sx = from ? to.width / from.width : 1;
    const sy = from ? to.height / from.height : 1;
    const xy = { x: offset.x * sx, y: offset.y * sy };
    const result = id ? { node_id: id, node_offset: xy } : xy;
    if (meta.region_width > 0 && meta.region_height > 0) {
      result.region_width = meta.region_width * sx;
      result.region_height = meta.region_height * sy;
      result.comment_pin_corner = meta.comment_pin_corner || "bottom-right";
    }
    return result;
  }

  function findPath(node, id, path) {
    if (!node) return null;
    path.push(node);
    if (node.id === id) return path;
    for (const child of node.children || []) {
      if (findPath(child, id, path)) return path;
    }
    path.pop();
    return null;
  }

  function hasCanvasPins(threads) {
    return threads.some(({ root }) => point(root.client_meta) && !root.client_meta.node_id);
  }

  async function singlePage(job, key) {
    // A filtered /files?ids response may omit other pages with overlapping coordinates.
    const file = await request(job, key, "?depth=1");
    const pages = file.document.children;
    return pages.length === 1 ? { name: file.name, page: pages[0] } : null;
  }

  async function frames(job, source, target, threads) {
    // /files?ids includes ancestors. A pin on a section or page must belong
    // to this same ancestry, not merely have matching canvas coordinates.
    const same = source.key === target.key;
    const ids = same ? [source.id, target.id] : [source.id];
    const data = await request(job, source.key, "?ids=" + encodeURIComponent(ids.join(",")));
    const path = findPath(data.document, source.id, []);
    const from = path && path[path.length - 1];
    const destination = same ? data : await request(job, target.key, "/nodes?depth=1&ids=" + encodeURIComponent(target.id));
    const destPath = same && findPath(data.document, target.id, []);
    const targetEntry = !same && destination.nodes && destination.nodes[target.id];
    const to = same ? destPath && destPath[destPath.length - 1] : targetEntry && targetEntry.document;
    if (!isFrame(from) || !isFrame(to) || !usable(from) || !usable(to)) fail("frame");
    if (same && (path.includes(to) || destPath.includes(from))) fail("overlap");
    if (path.some(node => node.rotation) || to.rotation) fail("rotation");
    const anchors = new Map(path.map(node => [node.id, node]));
    const descendants = new Set();
    function index(node) {
      anchors.set(node.id, node);
      descendants.add(node.id);
      for (const child of node.children || []) index(child);
    }
    index(from);
    const box = from.absoluteBoundingBox;
    const page = path.find(node => node.type === "CANVAS");
    const single = hasCanvasPins(threads) && data.document.children.length === 1
      ? await singlePage(job, source.key) : null;
    return {
      source: data.name + " / " + from.name,
      target: destination.name + " / " + to.name,
      locate(meta) {
        const anchor = anchors.get(meta.node_id);
        if (meta.node_id && !anchor) return false;
        const offset = meta.node_id ? meta.node_offset : meta;
        if (!point(offset)) return null;
        if (anchor === from) {
          return { name: to.name, meta: position(meta, to.id, offset, box, to.absoluteBoundingBox) };
        }
        let x = offset.x;
        let y = offset.y;
        if (!anchor) {
          if (!page || (meta.page_id ? meta.page_id !== page.id : !single || single.page.id !== page.id)) return null;
        } else if (anchor.type !== "CANVAS") {
          if (!usable(anchor) || anchor.rotation) return null;
          x += anchor.absoluteBoundingBox.x;
          y += anchor.absoluteBoundingBox.y;
        }
        x -= box.x;
        y -= box.y;
        if (!descendants.has(meta.node_id) && (x < 0 || y < 0 || x > box.width || y > box.height)) return false;
        return { name: to.name, meta: position(meta, to.id, { x, y }, box, to.absoluteBoundingBox) };
      }
    };
  }

  async function duplicate(job, source, target, threads) {
    const ids = Array.from(new Set(threads.map(t => t.root.client_meta && t.root.client_meta.node_id).filter(Boolean)));
    const nodes = new Map();
    let sourceName = source.key;
    let targetName = target.key;
    let canvas = null;
    if (hasCanvasPins(threads)) {
      const a = await singlePage(job, source.key);
      const b = a && await singlePage(job, target.key);
      if (b && a.page.id === b.page.id && a.page.name === b.page.name) {
        canvas = b.page;
        sourceName = a.name;
        targetName = b.name;
      }
    }
    // Batch only the anchors with comments, never fetch two full design files.
    for (let start = 0; start < ids.length; start += 50) {
      const batch = ids.slice(start, start + 50);
      const query = "/nodes?depth=1&ids=" + encodeURIComponent(batch.join(","));
      const a = await request(job, source.key, query);
      const b = await request(job, target.key, query);
      sourceName = a.name;
      targetName = b.name;
      for (const id of batch) {
        const from = a.nodes[id] && a.nodes[id].document;
        const to = b.nodes[id] && b.nodes[id].document;
        if (from && to && from.id === id && to.id === id && from.name === to.name && from.type === to.type) {
          nodes.set(id, { from, to });
        }
      }
    }
    return {
      source: sourceName, target: targetName,
      locate(meta) {
        if (!meta.node_id && point(meta) && canvas && (!meta.page_id || meta.page_id === canvas.id)) {
          return { name: canvas.name, meta: position(meta, "", meta) };
        }
        const pair = nodes.get(meta.node_id);
        if (!pair || !point(meta.node_offset)) return null;
        const from = pair.from;
        const to = pair.to;
        const page = from.type === "CANVAS";
        if (!page && (!usable(from) || !usable(to) || from.rotation || to.rotation)) return null;
        return {
          name: to.name,
          meta: position(meta, to.id, meta.node_offset, page ? null : from.absoluteBoundingBox, to.absoluteBoundingBox)
        };
      }
    };
  }

  async function prepare(job, source, target) {
    const threads = groupThreads(await comments(job, source.key));
    const map = source.id ? await frames(job, source, target, threads) : await duplicate(job, source, target, threads);
    const rows = [];
    let skipped = 0;
    for (const thread of threads) {
      const root = thread.root;
      const match = root.client_meta && map.locate(root.client_meta);
      if (match === false) continue;
      if (!match || !root.message || !root.message.trim()) {
        skipped++;
        continue;
      }
      rows.push(Object.assign(describe(root), {
        resolved: !!root.resolved_at, meta: match.meta, frame: match.name,
        replies: thread.replies.filter(reply => reply.message && reply.message.trim()).map(describe)
      }));
    }
    return { source: map.source, target: map.target, rows, skipped };
  }

  function attributed(item) {
    const label = (item.resolved ? "✓ " : "") + item.author + (item.number ? " · #" + item.number : "");
    return "[" + label + "] " + item.text;
  }

  function matches(a, b) {
    const close = (x, y) => Math.abs(x - y) < 0.05;
    const src = a && (a.node_offset || a);
    const dst = b.node_offset || b;
    return point(src) && a.node_id === b.node_id &&
      close(src.x, dst.x) && close(src.y, dst.y) &&
      close(a.region_width || 0, b.region_width || 0) && close(a.region_height || 0, b.region_height || 0) &&
      (a.comment_pin_corner || "bottom-right") === (b.comment_pin_corner || "bottom-right");
  }

  async function copy(job, target, rows, replies, send) {
    const progress = { roots: 0, replies: 0, skipped: 0, total: 0 };
    job.progress = progress;
    for (const row of rows) progress.total += 1 + (replies ? row.replies.length : 0);
    const report = () => send("progress", progress);
    report();
    const existing = groupThreads(await comments(job, target.key));
    check(job);
    for (const row of rows) {
      const message = attributed(row);
      const index = existing.findIndex(t => t.root.message === message && matches(t.root.client_meta, row.meta));
      const prior = index < 0 ? null : existing.splice(index, 1)[0];
      let rootId;
      if (prior) {
        rootId = prior.root.id;
        progress.skipped++;
      } else {
        const created = await request(job, target.key, "/comments", { message, client_meta: row.meta });
        if (!created || !created.id) fail("post");
        rootId = created.id;
        progress.roots++;
      }
      report();
      if (!replies) continue;
      const seen = prior ? prior.replies.map(item => item.message) : [];
      for (const reply of row.replies) {
        const text = attributed(reply);
        const found = seen.indexOf(text);
        if (found >= 0) {
          seen.splice(found, 1);
          progress.skipped++;
        } else {
          const result = await request(job, target.key, "/comments", { message: text, comment_id: String(rootId) });
          if (!result || !result.id) fail("post");
          progress.replies++;
        }
        report();
      }
    }
    send("done", progress);
  }
})();
