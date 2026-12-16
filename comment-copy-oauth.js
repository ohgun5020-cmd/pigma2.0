"use strict";

// Loopback-only development server. Never bundle this file or the app key.
const http = require("node:http");
const crypto = require("node:crypto");
const host = "localhost:3847";
const redirect = "http://" + host + "/callback";
const random = () => crypto.randomBytes(32).toString("base64url");

function createServer(clientId, secret, exchange = fetch) {
  if (!clientId || !secret) throw new Error("Set FIGMA_CLIENT_ID and FIGMA_CLIENT_SECRET in the server environment.");
  const sessions = new Map();
  const clips = new Map();
  const maxBytes = 8 * 1024 * 1024;
  // Only an authenticated, encrypted envelope is persisted in plugin storage.
  // Changing the app secret invalidates all prior envelopes. Never retain refresh tokens.
  const key = crypto.hkdfSync("sha256", secret, clientId, "piger-comments/session/v1", 32);
  function seal(account) {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
    const body = Buffer.concat([cipher.update(JSON.stringify(account)), cipher.final()]);
    return Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64url");
  }
  function unseal(value) {
    const bytes = Buffer.from(value, "base64url");
    const decipher = crypto.createDecipheriv("aes-256-gcm", key, bytes.subarray(0, 12));
    decipher.setAuthTag(bytes.subarray(12, 28));
    const body = Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]);
    return JSON.parse(body.toString("utf8"));
  }
  const server = http.createServer(async (req, res) => {
    const send = (status, value) => {
      res.setHeader("Content-Type", typeof value === "string" ? "text/plain; charset=utf-8" : "application/json");
      res.writeHead(status);
      res.end(typeof value === "string" ? value : JSON.stringify(value));
    };
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("X-Content-Type-Options", "nosniff");
    if (req.headers.host !== host) return send(403, {});
    const origin = req.headers.origin;
    if (origin && !["null", "https://www.figma.com", "https://figma.com"].includes(origin)) return send(403, {});
    res.setHeader("Access-Control-Allow-Origin", origin || "null");
    res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type, X-Piger-Plugin");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    if (req.method === "OPTIONS") return send(204, "");
    if (!/^\/(?:health|start|callback|result|cancel|restore|clip|discard|v1\/files\/[\w-]+(?:\/(?:nodes|comments))?)(?:\?|$)/.test(req.url)) return send(404, {});
    const url = new URL(req.url, "http://" + host);
    const ticket = (req.headers.authorization || "").match(/^Bearer ([\w-]+)$/)?.[1];
    if (url.pathname === "/health") return send(200, { service: "piger-comment-copy" });
    // The editor only holds an encrypted handle. Only this helper can attach
    // the corresponding OAuth token, and only to these specific Figma routes.
    if (url.pathname.startsWith("/v1/files/")) {
      if (req.headers["x-piger-plugin"] !== "comment-copy" || !ticket) return send(401, {});
      let account;
      try { account = unseal(ticket); } catch (_) { return send(401, {}); }
      if (!(account.expiresAt > Date.now())) return send(401, {});
      const post = req.method === "POST";
      const comments = url.pathname.split("/")[4] === "comments";
      if (post ? !comments : req.method !== "GET") return send(405, {});
      if (comments && url.search) return send(400, {});
      for (const [name, value] of url.searchParams) {
        if (name === "depth" && value === "1") continue;
        if (name !== "ids" || !/^[I0-9:;,]+$/.test(value)) return send(400, {});
      }
      const headers = { Authorization: "Bearer " + account.access_token };
      const options = { method: req.method, headers, redirect: "error", signal: AbortSignal.timeout(45000) };
      if (post) {
        try {
          const chunks = [];
          let bytes = 0;
          for await (const chunk of req) {
            bytes += chunk.length;
            if (bytes > 1024 * 1024) return send(413, {});
            chunks.push(chunk);
          }
          const data = JSON.parse(Buffer.concat(chunks).toString("utf8"));
          if (typeof data.message !== "string" || !(data.comment_id || data.client_meta)) return send(400, {});
          headers["Content-Type"] = "application/json";
          options.body = JSON.stringify({ message: data.message, comment_id: data.comment_id, client_meta: data.client_meta });
        } catch (_) { return send(400, {}); }
      }
      try {
        const response = await exchange("https://api.figma.com" + url.pathname + url.search, options);
        if (response.status === 429) {
          const retry = Number(response.headers.get("retry-after"));
          if (retry > 0) res.setHeader("Retry-After", String(retry));
          res.setHeader("Access-Control-Expose-Headers", "Retry-After");
          return send(429, {});
        }
        if (response.status === 403) {
          const reason = await response.text();
          if (/scope/i.test(reason)) return send(403, { reason: "scope" });
          if (/invalid (?:oauth |access |developer )?token|expired|not authenticated|token is invalid|invalid_grant|bad credentials/i.test(reason)) return send(401, {});
          if (/\b(organi[sz]ation|admin|policy|restricted|disabled)\b/i.test(reason)) return send(403, { reason: "policy" });
          return send(403, { reason: post ? "writeAccess" : "access" });
        }
        if (!response.ok) return send(response.status, {});
        const bytes = Buffer.from(await response.arrayBuffer());
        res.writeHead(200, { "Content-Type": "application/json" });
        return res.end(bytes);
      } catch (_) { return send(502, {}); }
    }
    // A one-use, RAM-only clipboard for comment threads and pin locations.
    // The plugin stores just the random handle between files.
    if (url.pathname === "/clip" && req.method === "POST" && req.headers["x-piger-plugin"] === "comment-copy") {
      if (Number(req.headers["content-length"]) > maxBytes) return send(413, {});
      try {
        const chunks = [];
        let bytes = 0;
        for await (const chunk of req) {
          bytes += chunk.length;
          if (bytes > maxBytes) return send(413, {});
          chunks.push(chunk);
        }
        const data = JSON.parse(Buffer.concat(chunks).toString("utf8"));
        if (data.layers !== undefined || !data.summary || !Array.isArray(data.summary.rows)) return send(400, {});
        if (clips.size >= 4) return send(507, {});
        const id = random();
        const expiresAt = Date.now() + 3600000;
        const timer = setTimeout(() => clips.delete(id), 3600000).unref();
        clips.set(id, { summary: JSON.stringify({ ...data.summary, expiresAt }), timer });
        return send(200, { id, expiresAt });
      } catch (_) { return send(400, {}); }
    }
    if (url.pathname === "/discard" && req.method === "POST" && ticket) {
      clearTimeout(clips.get(ticket)?.timer);
      clips.delete(ticket);
      return send(204, "");
    }
    if (url.pathname === "/clip" && req.method === "GET") {
      const clip = clips.get(ticket);
      if (!clip) return send(404, {});
      res.writeHead(200, { "Content-Type": "application/json" });
      return res.end(clip.summary);
    }
    if (url.pathname === "/restore" && req.method === "POST" && ticket) {
      try {
        const account = unseal(ticket);
        if (account.expiresAt > Date.now()) return send(200, { expiresAt: account.expiresAt });
      } catch (_) {}
      return send(401, {});
    }
    if (url.pathname === "/start" && req.method === "POST" && req.headers["x-piger-plugin"] === "comment-copy") {
      if (sessions.size >= 20) return send(429, {});
      const ticket = random();
      const state = random();
      const verifier = random();
      const params = new URLSearchParams({
        client_id: clientId, redirect_uri: redirect, response_type: "code", state,
        scope: "file_content:read,file_comments:read,file_comments:write",
        code_challenge: crypto.createHash("sha256").update(verifier).digest("base64url"),
        code_challenge_method: "S256"
      });
      sessions.set(ticket, { state, verifier });
      setTimeout(() => sessions.delete(ticket), 180000).unref();
      return send(200, { ticket, url: "https://www.figma.com/oauth?" + params });
    }
    if (url.pathname === "/callback" && req.method === "GET") {
      const state = url.searchParams.get("state");
      const session = state && Array.from(sessions.values()).find(s => s.state === state);
      if (!session) return send(400, "요청이 만료되었습니다. PIGER에서 다시 연결해 주세요.");
      session.state = null;
      const code = url.searchParams.get("code");
      if (code) {
        try {
          const response = await exchange("https://api.figma.com/v1/oauth/token", {
            method: "POST",
            headers: {
              Authorization: "Basic " + Buffer.from(clientId + ":" + secret).toString("base64"),
              "Content-Type": "application/x-www-form-urlencoded"
            },
            body: new URLSearchParams({
              redirect_uri: redirect, code, grant_type: "authorization_code", code_verifier: session.verifier
            }),
            signal: AbortSignal.timeout(20000)
          });
          if (response.ok) {
            const data = await response.json();
            if (data.access_token) {
              session.account = {
                access_token: data.access_token,
                expiresAt: Date.now() + (Number(data.expires_in) || 3600) * 1000
              };
            }
          }
        } catch (_) {}
      }
      session.verifier = null;
      session.done = true;
      if (!session.account) return send(400, "Figma 연결을 완료하지 못했습니다. PIGER에서 다시 연결해 주세요.");
      return send(200, "Figma 계정이 연결되었습니다. 이 창을 닫고 PIGER로 돌아가세요.");
    }
    if (url.pathname === "/cancel" && req.method === "POST" && ticket) {
      sessions.delete(ticket);
      return send(204, "");
    }
    if (url.pathname === "/result" && req.method === "GET") {
      const session = sessions.get(ticket);
      if (!session) return send(404, {});
      if (!session.done) return send(202, {});
      sessions.delete(ticket);
      return session.account ? send(200, { expiresAt: session.account.expiresAt, sealed: seal(session.account) }) : send(403, {});
    }
    return send(404, {});
  });
  server.on("close", () => { sessions.clear(); clips.clear(); });
  return server;
}

module.exports = createServer;
if (require.main === module) {
  createServer(process.env.FIGMA_CLIENT_ID, process.env.FIGMA_CLIENT_SECRET).listen(3847, "127.0.0.1", () => {
    console.log("PIGER local OAuth callback " + redirect);
  });
}
