// Admin in protected mode, end to end: real admin page + real admin API Worker (worker/src/index.js).
// Cloudflare Access is simulated by adding its signed JWT header; GitHub is mocked.
// Run: node tests/admin-protected.test.mjs .
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { webcrypto as C } from "node:crypto";
import worker from "../worker/src/index.js";

const root = path.resolve(process.argv[2] || ".");
const PORT = 8097, ORIGIN = "http://localhost:" + PORT, TEAM = "t.cloudflareaccess.com", AUD = "aud";
const EMAIL = "lana@example.com", PASS = "correct horse battery staple";
const enc = new TextEncoder(), b64u = (b) => Buffer.from(b).toString("base64url");
const { publicKey, privateKey } = await C.subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"]);
const jwk = { ...(await C.subtle.exportKey("jwk", publicKey)), kid: "k" };
async function accessJwt(email) {
  const h = b64u(JSON.stringify({ alg: "RS256", kid: "k" })), p = b64u(JSON.stringify({ aud: [AUD], iss: "https://" + TEAM, email, exp: Math.floor(Date.now() / 1000) + 600 }));
  return h + "." + p + "." + b64u(await C.subtle.sign("RSASSA-PKCS1-v1_5", privateKey, enc.encode(h + "." + p)));
}
const salt = C.getRandomValues(new Uint8Array(16));
const bits = await C.subtle.deriveBits({ name: "PBKDF2", salt, iterations: 20000, hash: "SHA-256" }, await C.subtle.importKey("raw", enc.encode(PASS), "PBKDF2", false, ["deriveBits"]), 256);
const kv = new Map();
const env = {
  ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: AUD, ALLOWED_ORIGIN: ORIGIN, SESSION_SECRET: "x".repeat(48), GITHUB_TOKEN: "github_pat_SERVER_ONLY",
  ADMIN_USERS: JSON.stringify([{ email: EMAIL, salt: Buffer.from(salt).toString("base64"), hash: Buffer.from(bits).toString("base64"), iter: 20000 }]),
  LOGIN_LIMIT: { get: async (k) => kv.get(k) ?? null, put: async (k, v) => kv.set(k, v), delete: async (k) => kv.delete(k) },
};
const ghSeen = [];
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, init = {}) => {
  url = String(url);
  if (url.endsWith("/cdn-cgi/access/certs")) return new Response(JSON.stringify({ keys: [jwk] }));
  if (url.endsWith("/cdn-cgi/access/get-identity")) {
    const mail = Buffer.from(String(init.headers.cookie).split("=")[1], "base64url").toString();
    return new Response(JSON.stringify({ email: mail, idp: { type: "google" } }));
  }
  if (url.startsWith("https://api.github.com/")) {
    ghSeen.push(init.headers.authorization);
    if (url.includes("/contents/content.js")) return Response.json({ sha: "c1", content: fs.readFileSync(path.join(root, "content.js")).toString("base64") });
    if (url.includes("/commits")) return Response.json([]);
    return Response.json({ tree: [] });
  }
  return realFetch(url, init);
};
let accessEmail = EMAIL; // who Cloudflare Access let through
let viaGoogle = false; // which Access login method they used
const srv = http.createServer(async (req, res) => {
  const u = req.url.split("?")[0];
  if (u.startsWith("/api/")) {
    const body = await new Promise((r) => { let b = ""; req.on("data", (c) => (b += c)); req.on("end", () => r(b)); });
    const headers = { ...req.headers, "cf-access-jwt-assertion": await accessJwt(accessEmail) };
    if (viaGoogle) headers.cookie = [headers.cookie, "CF_Authorization=" + Buffer.from(accessEmail).toString("base64url")].filter(Boolean).join("; ");
    const out = await worker.fetch(new Request(ORIGIN + req.url, { method: req.method, headers, body: ["GET", "HEAD"].includes(req.method) ? undefined : body }), env);
    res.writeHead(out.status, Object.fromEntries(out.headers));
    return res.end(Buffer.from(await out.arrayBuffer()));
  }
  let p = decodeURIComponent(u); if (p.endsWith("/")) p += "index.html";
  const f = path.join(root, p);
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "content-type": { ".js": "text/javascript", ".css": "text/css", ".html": "text/html", ".json": "application/json" }[path.extname(f)] || "application/octet-stream" });
  fs.createReadStream(f).pipe(res);
}).listen(PORT);

const b = await chromium.launch(); const ctx = await b.newContext({ deviceScaleFactor: process.env.SHOTS_DIR ? 2 : 1 }); const pg = await ctx.newPage();
const errs = [], csp = [];
pg.on("pageerror", (e) => errs.push(e.message));
pg.on("console", (m) => { if (/Content Security Policy/i.test(m.text())) csp.push(m.text().slice(0, 160)); });
await ctx.route(/^https:\/\/(?!fonts)/, (r) => r.abort());
const out = {};
await pg.goto(ORIGIN + "/admin/");
await pg.waitForSelector("#loginForm");
out.emailPrefilledReadonly = await pg.evaluate(() => [document.getElementById("emailInput").value, document.getElementById("emailInput").readOnly]);
out.setupHidden = await pg.isHidden("#setupBox");
await pg.fill("#passInput", "wrong password!!"); await pg.click("#loginBtn"); await pg.waitForTimeout(600);
out.wrongPassword = await pg.textContent("#loginError");
await pg.fill("#passInput", PASS); await pg.click("#loginBtn");
await pg.waitForSelector(".tab", { state: "visible", timeout: 8000 });
for (const t of await pg.$$eval(".tab", (ts) => ts.map((x) => x.dataset.tab))) { await pg.click(`.tab[data-tab="${t}"]`); await pg.waitForTimeout(150); }
out.tabsOk = true;
out.cookieHttpOnly = (await ctx.cookies()).find((c) => c.name === "lina_sess")?.httpOnly;
out.tokenInBrowser = await pg.evaluate(() => JSON.stringify(localStorage).includes("github_pat") || JSON.stringify(sessionStorage).includes("github_pat") || document.cookie.includes("lina_sess"));
out.githubCalledWithServerKeyOnly = ghSeen.length > 0 && ghSeen.every((a) => a === "Bearer github_pat_SERVER_ONLY");
await pg.reload(); await pg.waitForSelector(".tab", { state: "visible", timeout: 8000 });
out.reloadKeepsSession = true;
await pg.click("#logoutBtn"); await pg.waitForSelector("#loginForm", { state: "visible" });
out.logoutShowsLogin = true;
// ── registration: a new e-mail passes the code, sends a request, the owner approves it ──
const SHOTS = process.env.SHOTS_DIR;
const shot = async (name) => { if (!SHOTS) return; await pg.waitForTimeout(700); await pg.screenshot({ path: path.join(SHOTS, name + ".png"), fullPage: false }); };
const NEW = "olena@example.com", NEW_PASS = "olena long password 1";
accessEmail = NEW; await pg.reload(); await pg.waitForSelector("#regBox", { state: "visible" });
out.regShown = await pg.isHidden("#loginForm") && (await pg.textContent("#regEmail")) === NEW;
await shot("reg-1-form");
await pg.fill("#regName", "Олена"); await pg.fill("#regPass", NEW_PASS); await pg.fill("#regPass2", "different password!");
await pg.click("#regBtn"); out.regMismatch = await pg.textContent("#regError");
await pg.fill("#regPass2", NEW_PASS); await pg.click("#regBtn");
await pg.waitForSelector("#regWait", { state: "visible" });
await shot("reg-2-sent");
await pg.reload(); await pg.waitForSelector("#regWait", { state: "visible" });
out.pendingAfterReload = await pg.textContent("#regWaitTitle");
accessEmail = EMAIL; await pg.reload(); await pg.waitForSelector("#loginForm", { state: "visible" });
await pg.fill("#passInput", PASS); await pg.click("#loginBtn");
await pg.waitForSelector("#teamTab", { state: "visible", timeout: 8000 });
await pg.waitForFunction(() => document.getElementById("teamCount").textContent === "1");
out.ownerSeesBadge = true;
await pg.click("#teamTab"); await pg.waitForSelector(".team-card.pending");
await shot("reg-3-team-request");
await pg.click(".team-card.pending .btn-teal"); await pg.waitForFunction(() => !document.querySelector(".team-card.pending"));
out.approvedInTeam = await pg.$$eval(".team-card .trow-role", (xs) => xs.map((x) => x.textContent));
out.badgeGone = await pg.isHidden("#teamCount");
await pg.evaluate(() => document.querySelectorAll(".group")[1].scrollIntoView({ block: "start" }));
await shot("reg-4-team-approved");
await pg.click("#logoutBtn"); await pg.waitForSelector("#loginForm", { state: "visible" });
accessEmail = NEW; await pg.reload(); await pg.waitForSelector("#loginForm", { state: "visible" });
await pg.fill("#passInput", NEW_PASS); await pg.click("#loginBtn");
await pg.waitForSelector(".tab", { state: "visible", timeout: 8000 });
out.newEditorIn = true;
out.editorNoTeamTab = await pg.isHidden("#teamTab");
// ── the same through Google: no password at all ──
await pg.click("#logoutBtn"); await pg.waitForSelector("#loginForm", { state: "visible" });
const GMAIL = "irina@studio-company.pl";
accessEmail = GMAIL; viaGoogle = true; await pg.reload(); await pg.waitForSelector("#regBox", { state: "visible" });
out.googleNoPasswordFields = await pg.isVisible("#regGoogle") && await pg.isHidden("#regPassBox");
await shot("reg-6-google-form");
await pg.fill("#regName", "Ірина"); await pg.click("#regBtn"); await pg.waitForSelector("#regWait", { state: "visible" });
accessEmail = EMAIL; viaGoogle = false; await pg.reload(); await pg.waitForSelector("#loginForm", { state: "visible" });
await pg.fill("#passInput", PASS); await pg.click("#loginBtn"); await pg.waitForSelector("#teamTab", { state: "visible", timeout: 8000 });
await pg.click("#teamTab"); await pg.waitForSelector(".team-card.pending");
out.googleRequestShown = /через Google/.test(await pg.textContent(".team-card.pending"));
await pg.click(".team-card.pending .btn-teal"); await pg.waitForFunction(() => !document.querySelector(".team-card.pending"));
await pg.click("#logoutBtn"); await pg.waitForSelector("#loginForm", { state: "visible" });
accessEmail = GMAIL; viaGoogle = true; await pg.reload();
await pg.waitForSelector(".tab", { state: "visible", timeout: 8000 });
out.googleInWithoutPassword = true;
await pg.click("#logoutBtn"); viaGoogle = false;
await pg.setViewportSize({ width: 390, height: 844 });
accessEmail = "stranger@example.com"; await pg.reload(); await pg.waitForSelector("#regBox", { state: "visible" });
await shot("reg-5-mobile");
// ── main admin lives in KV (ADMIN_USERS empty): transfer the main role, then leave ──
await pg.setViewportSize({ width: 1280, height: 720 });
env.ADMIN_USERS = "[]";
const MAIN = "lana.main@gmail.com", NEXT = "next.admin@studio-company.pl";
kv.set("users:v1", JSON.stringify([
  { email: MAIN, name: "Лана", role: "admin", status: "active", main: true, via: "google" },
  { email: NEXT, name: "Марта", role: "editor", status: "active", via: "google" },
]));
accessEmail = MAIN; viaGoogle = true; await pg.reload();
await pg.waitForSelector("#teamTab", { state: "visible", timeout: 8000 });
await pg.click("#teamTab"); await pg.waitForSelector(".team-card .btn-gold");
await shot("main-1-team");
await pg.click(".team-card .btn-gold"); await pg.waitForSelector(".transfer-row");
await pg.click(".transfer-row"); await shot("main-2-transfer-pick");
await pg.click(".transfer-box .btn-teal"); await pg.waitForSelector(".del-box .btn-teal");
await pg.click(".del-box .btn-teal");
await pg.waitForSelector("text=Вийти з команди");
const stored = JSON.parse(kv.get("users:v1"));
out.transferred = stored.find((u) => u.email === NEXT).main === true && stored.find((u) => u.email === NEXT).role === "admin" && !stored.find((u) => u.email === MAIN).main;
await shot("main-3-after-transfer");
await pg.click("text=Вийти з команди"); await pg.click(".del-box .btn-danger");
await pg.waitForSelector("#regBox", { state: "visible", timeout: 8000 });
out.leftTeam = !JSON.parse(kv.get("users:v1")).some((u) => u.email === MAIN);
accessEmail = NEXT; await pg.reload(); await pg.waitForSelector("#teamTab", { state: "visible", timeout: 8000 });
await pg.click("#teamTab"); await pg.waitForSelector(".team-card");
out.newMainCannotLeave = !(await pg.$("text=Вийти з команди")) && !!(await pg.$(".team-card .btn-gold"));
viaGoogle = false;
out.pageErrors = errs; out.cspViolations = csp;
console.log(JSON.stringify(out, null, 1));
await b.close(); srv.close();
const pass = out.emailPrefilledReadonly[1] && out.setupHidden && /Невірний/.test(out.wrongPassword) && out.cookieHttpOnly && !out.tokenInBrowser && out.githubCalledWithServerKeyOnly
  && out.regShown && /не збігаються/.test(out.regMismatch) && /чекаємо/.test(out.pendingAfterReload) && out.approvedInTeam.includes(NEW) && out.badgeGone && out.editorNoTeamTab && out.transferred && out.leftTeam && out.newMainCannotLeave && out.googleNoPasswordFields && out.googleRequestShown && out.googleInWithoutPassword
  && !errs.length && !csp.length;
console.log(pass ? "PASS" : "FAIL"); process.exit(pass ? 0 : 1);
