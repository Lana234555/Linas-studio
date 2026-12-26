// Publish test harness (see README in tests/): real admin page + real admin API worker + in-memory fake GitHub whose HEAD is written to SITE dir.
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
export const { chromium } = require("playwright");
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import crypto, { webcrypto as C } from "node:crypto";

const REPO = path.resolve(new URL("../..", import.meta.url).pathname);
export const SITE = process.env.SITE_DIR || "/tmp/lina-publish-site";
if (!process.env.KEEP_SITE) {
  fs.rmSync(SITE, { recursive: true, force: true });
  fs.cpSync(REPO, SITE, { recursive: true, filter: (s) => !s.includes("/.git") && !s.includes("node_modules") });
}
const worker = (await import(REPO + "/worker/src/index.js")).default;

export const PORT = 8111, ORIGIN = "http://localhost:" + PORT;
export const EMAIL = "lana@example.com", PASS = "correct horse battery staple";
const enc = new TextEncoder();
const salt = C.getRandomValues(new Uint8Array(16));
const bits = await C.subtle.deriveBits({ name: "PBKDF2", salt, iterations: 20000, hash: "SHA-256" }, await C.subtle.importKey("raw", enc.encode(PASS), "PBKDF2", false, ["deriveBits"]), 256);
const kv = new Map([["users:v1", JSON.stringify([{ email: EMAIL, name: "Лана", role: "admin", status: "active", main: true, salt: Buffer.from(salt).toString("base64"), hash: Buffer.from(bits).toString("base64"), iter: 20000 }])]]);
export const env = {
  ALLOWED_ORIGIN: ORIGIN, SESSION_SECRET: "x".repeat(48), GITHUB_TOKEN: "github_pat_SERVER_ONLY", ADMIN_USERS: "[]",
  LOGIN_LIMIT: { get: async (k) => kv.get(k) ?? null, put: async (k, v) => kv.set(k, v), delete: async (k) => kv.delete(k) },
};

// ── fake GitHub (git data API) ──
const sha = () => crypto.randomBytes(20).toString("hex");
const blobs = new Map(), trees = new Map(), commits = new Map();
function walk(dir, base = "") {
  const out = {};
  for (const n of fs.readdirSync(dir)) {
    const p = path.join(dir, n), rel = base ? base + "/" + n : n;
    if (fs.statSync(p).isDirectory()) Object.assign(out, walk(p, rel)); else { const s = sha(); blobs.set(s, fs.readFileSync(p)); out[rel] = s; }
  }
  return out;
}
const t0 = sha(); trees.set(t0, walk(SITE));
let head = sha(); commits.set(head, { tree: t0, message: "initial", date: new Date(Date.now() - 86400e3).toISOString(), parents: [] });
export const gh = { log: [], commits: [] };
function writeHead(prevFiles, files) {
  for (const p of Object.keys(prevFiles)) if (!files[p]) fs.rmSync(path.join(SITE, p), { force: true });
  for (const [p, s] of Object.entries(files)) if (prevFiles[p] !== s) { fs.mkdirSync(path.dirname(path.join(SITE, p)), { recursive: true }); fs.writeFileSync(path.join(SITE, p), blobs.get(s)); }
}
async function fakeGitHub(url, init) {
  const u = new URL(url); const p = u.pathname.replace(/^\/repos\/[^/]+\/[^/]+\//, ""); const m = init.method || "GET";
  const body = init.body ? JSON.parse(init.body) : null;
  gh.log.push(m + " " + p);
  const files = trees.get(commits.get(head).tree);
  if (m === "GET" && p.startsWith("contents/")) {
    const f = decodeURIComponent(p.slice(9)); const ref = u.searchParams.get("ref") || "main";
    const fl = ref === "main" ? files : trees.get(commits.get(ref)?.tree) || files;
    if (!fl[f]) return Response.json({ message: "Not Found" }, { status: 404 });
    return Response.json({ sha: fl[f], content: blobs.get(fl[f]).toString("base64") });
  }
  if (m === "GET" && p === "commits") {
    const list = []; let c = head;
    while (c) { const o = commits.get(c); list.push({ sha: c, commit: { message: o.message, author: { name: "Лана", date: o.date }, committer: { date: o.date } } }); c = o.parents[0]; }
    if (!list.length) list.push({ sha: head, commit: { message: "initial", author: { name: "x", date: commits.get(head).date }, committer: { date: commits.get(head).date } } });
    return Response.json(list);
  }
  if (m === "GET" && p === "git/ref/heads/main") return Response.json({ object: { sha: head } });
  if (m === "GET" && p.startsWith("git/commits/")) { const c = commits.get(p.slice(12)); return Response.json({ sha: p.slice(12), tree: { sha: c.tree } }); }
  if (m === "GET" && p.startsWith("git/trees/")) { const id = p.slice(10); const tr = trees.get(id) || trees.get(commits.get(id === "main" ? head : id)?.tree); return Response.json({ tree: Object.entries(tr).map(([path, sha]) => ({ path, sha, type: "blob", mode: "100644" })) }); }
  if (m === "GET" && p.startsWith("git/blobs/")) { const b = blobs.get(p.slice(10)); return Response.json({ sha: p.slice(10), content: b.toString("base64"), encoding: "base64" }); }
  if (m === "POST" && p === "git/blobs") { const s = sha(); blobs.set(s, Buffer.from(body.content, body.encoding === "base64" ? "base64" : "utf8")); return Response.json({ sha: s }, { status: 201 }); }
  if (m === "POST" && p === "git/trees") {
    const t = { ...trees.get(body.base_tree) };
    for (const e of body.tree) { if (e.sha === null) delete t[e.path]; else t[e.path] = e.sha; }
    const s = sha(); trees.set(s, t); return Response.json({ sha: s }, { status: 201 });
  }
  if (m === "POST" && p === "git/commits") { const s = sha(); commits.set(s, { tree: body.tree, message: body.message, parents: body.parents, date: new Date().toISOString() }); return Response.json({ sha: s }, { status: 201 }); }
  if (m === "PATCH" && p === "git/refs/heads/main") {
    const prev = trees.get(commits.get(head).tree); head = body.sha; const now = trees.get(commits.get(head).tree);
    const changed = Object.keys({ ...prev, ...now }).filter((k) => prev[k] !== now[k]);
    gh.commits.push({ message: commits.get(head).message, changed });
    writeHead(prev, now); return Response.json({ object: { sha: head } });
  }
  return Response.json({ message: "unhandled " + m + " " + p }, { status: 500 });
}
export const mails = [];
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, init = {}) => {
  url = String(url);
  if (url === "https://api.resend.com/emails") { mails.push(JSON.parse(init.body)); return new Response("{}"); }
  if (url.startsWith("https://api.github.com/")) return fakeGitHub(url, init);
  return realFetch(url, init);
};
const TYPES = { ".js": "text/javascript", ".css": "text/css", ".html": "text/html", ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".ico": "image/x-icon", ".svg": "image/svg+xml", ".mp4": "video/mp4" };
export const srv = http.createServer(async (req, res) => {
  const u = req.url.split("?")[0];
  if (u.startsWith("/api/")) {
    const body = await new Promise((r) => { let b = ""; req.on("data", (c) => (b += c)); req.on("end", () => r(b)); });
    const out = await worker.fetch(new Request(ORIGIN + req.url, { method: req.method, headers: req.headers, body: ["GET", "HEAD"].includes(req.method) ? undefined : body }), env);
    res.writeHead(out.status, Object.fromEntries(out.headers));
    return res.end(Buffer.from(await out.arrayBuffer()));
  }
  let p = decodeURIComponent(u); if (p.endsWith("/")) p += "index.html";
  const f = path.join(SITE, p);
  if (!f.startsWith(SITE) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "content-type": TYPES[path.extname(f).toLowerCase()] || "application/octet-stream", "cache-control": "no-store" });
  fs.createReadStream(f).pipe(res);
}).listen(PORT);

export async function login(b, w = 1366, hh = 900) {
  const ctx = await b.newContext({ viewport: { width: w, height: hh } });
  await ctx.route(/^https:\/\/(?!fonts)/, (r) => r.abort());
  const pg = await ctx.newPage();
  pg.errs = [];
  pg.on("pageerror", (e) => pg.errs.push(e.message));
  pg.on("dialog", (d) => d.accept());
  await pg.goto(ORIGIN + "/admin/");
  await pg.waitForSelector("#loginForm", { state: "visible" });
  await pg.fill("#emailInput", EMAIL); await pg.fill("#passInput", PASS); await pg.click("#loginBtn");
  await pg.waitForSelector(".tab", { state: "visible", timeout: 10000 });
  await pg.waitForTimeout(500);
  return { ctx, pg };
}
