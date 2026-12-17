// Admin in protected mode, end to end: real admin page + real admin API Worker (worker/src/index.js).
// Own invite-only login (no Cloudflare Access screen); GitHub is mocked.
// Run: node tests/admin-protected.test.mjs .      (SHOTS_DIR=/some/dir to save screenshots)
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { webcrypto as C } from "node:crypto";
import worker from "../worker/src/index.js";

const root = path.resolve(process.argv[2] || ".");
const PORT = 8097, ORIGIN = "http://localhost:" + PORT;
const EMAIL = "lana@example.com", PASS = "correct horse battery staple";
const enc = new TextEncoder();
const salt = C.getRandomValues(new Uint8Array(16));
const bits = await C.subtle.deriveBits({ name: "PBKDF2", salt, iterations: 20000, hash: "SHA-256" }, await C.subtle.importKey("raw", enc.encode(PASS), "PBKDF2", false, ["deriveBits"]), 256);
const kv = new Map([["users:v1", JSON.stringify([{ email: EMAIL, name: "Лана", role: "admin", status: "active", main: true, salt: Buffer.from(salt).toString("base64"), hash: Buffer.from(bits).toString("base64"), iter: 20000 }])]]);
const env = {
  ALLOWED_ORIGIN: ORIGIN, SESSION_SECRET: "x".repeat(48), GITHUB_TOKEN: "github_pat_SERVER_ONLY", ADMIN_USERS: "[]",
  LOGIN_LIMIT: { get: async (k) => kv.get(k) ?? null, put: async (k, v) => kv.set(k, v), delete: async (k) => kv.delete(k) },
};
const ghSeen = [], mails = [];
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, init = {}) => {
  url = String(url);
  if (url === "https://api.resend.com/emails") { mails.push(JSON.parse(init.body)); return new Response("{}"); }
  if (url.startsWith("https://api.github.com/")) {
    ghSeen.push(init.headers.authorization);
    if (url.includes("/contents/content.js")) return Response.json({ sha: "c1", content: fs.readFileSync(path.join(root, "content.js")).toString("base64") });
    if (url.includes("/commits")) return Response.json([]);
    return Response.json({ tree: [] });
  }
  return realFetch(url, init);
};
const srv = http.createServer(async (req, res) => {
  const u = req.url.split("?")[0];
  if (u.startsWith("/api/")) {
    const body = await new Promise((r) => { let b = ""; req.on("data", (c) => (b += c)); req.on("end", () => r(b)); });
    const out = await worker.fetch(new Request(ORIGIN + req.url, { method: req.method, headers: req.headers, body: ["GET", "HEAD"].includes(req.method) ? undefined : body }), env);
    const hs = Object.fromEntries(out.headers);
    if (out.headers.getSetCookie().length) hs["set-cookie"] = out.headers.getSetCookie();
    res.writeHead(out.status, hs);
    return res.end(Buffer.from(await out.arrayBuffer()));
  }
  let p = decodeURIComponent(u); if (p.endsWith("/")) p += "index.html";
  const f = path.join(root, p);
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "content-type": { ".js": "text/javascript", ".css": "text/css", ".html": "text/html", ".json": "application/json", ".png": "image/png" }[path.extname(f)] || "application/octet-stream" });
  fs.createReadStream(f).pipe(res);
}).listen(PORT);

const SHOTS = process.env.SHOTS_DIR;
const b = await chromium.launch();
const errs = [], csp = [];
async function newPage(w = 1280, hgt = 860) {
  const ctx = await b.newContext({ deviceScaleFactor: SHOTS ? 2 : 1, viewport: { width: w, height: hgt } });
  await ctx.route(/^https:\/\/(?!fonts)/, (r) => r.abort());
  await ctx.grantPermissions(["clipboard-read", "clipboard-write"], { origin: ORIGIN });
  const pg = await ctx.newPage();
  pg.on("pageerror", (e) => errs.push(e.message));
  pg.on("console", (m) => { if (/Content Security Policy/i.test(m.text())) csp.push(m.text().slice(0, 160)); });
  return { ctx, pg };
}
const shot = async (pg, name) => { if (!SHOTS) return; await pg.waitForTimeout(600); await pg.screenshot({ path: path.join(SHOTS, name + ".png") }); };
async function signIn(pg, email, pass) {
  await pg.waitForSelector("#loginForm", { state: "visible" });
  await pg.fill("#emailInput", email); await pg.fill("#passInput", pass); await pg.click("#loginBtn");
}
const out = {};

// ── Main admin: own login page, wrong password, then in ──
const A = await newPage();
await A.pg.goto(ORIGIN + "/admin/");
await A.pg.waitForSelector("#loginForm", { state: "visible" });
out.emailEditable = await A.pg.evaluate(() => !document.getElementById("emailInput").readOnly);
out.setupHidden = await A.pg.isHidden("#setupBox");
out.inviteOnlyHint = /запрошенням/.test(await A.pg.textContent("#regHint"));
await shot(A.pg, "login-1-page");
await signIn(A.pg, "stranger@example.com", "some long password"); await A.pg.waitForSelector("#loginError", { state: "visible" });
out.strangerRefused = await A.pg.textContent("#loginError");
await shot(A.pg, "login-2-stranger");
await signIn(A.pg, EMAIL, PASS);
await A.pg.waitForSelector("#teamTab", { state: "visible", timeout: 8000 });
for (const t of await A.pg.$$eval(".tab:not([hidden])", (ts) => ts.map((x) => x.dataset.tab))) { await A.pg.click(`.tab[data-tab="${t}"]`); await A.pg.waitForTimeout(120); }
out.tabsOk = true;
out.cookieHttpOnly = (await A.ctx.cookies()).find((c) => c.name === "lina_sess")?.httpOnly;
out.githubServerKeyOnly = ghSeen.length > 0 && ghSeen.every((a) => a === "Bearer github_pat_SERVER_ONLY");
await A.pg.reload(); await A.pg.waitForSelector(".tab", { state: "visible", timeout: 8000 });
out.reloadKeepsSession = true;

// ── Invite a person ──
await A.pg.click("#teamTab"); await A.pg.waitForSelector(".team-invite");
await shot(A.pg, "team-1-invite-form");
await A.pg.fill("#invEmail", "Olena@Example.com"); await A.pg.fill("#invName", "Олена");
await A.pg.click(".team-invite .btn-teal");
await A.pg.waitForSelector(".invite-link");
const link = await A.pg.inputValue(".invite-link");
out.linkLooksRight = link.startsWith(ORIGIN + "/admin/#invite=");
await A.pg.click(".invite-box .btn-teal");
out.copied = (await A.pg.evaluate(() => navigator.clipboard.readText())) === link;
await shot(A.pg, "team-2-invite-link");
await A.pg.click(".invite-box .btn-ghost");
out.invitedListed = /olena@example.com/.test(await A.pg.textContent(".team-card.invited"));
await A.pg.evaluate(() => document.querySelector(".team-card.invited").scrollIntoView({ block: "center" }));
await shot(A.pg, "team-3-invited");

// ── The invited person opens the link on a phone, sets a password, is in ──
const P = await newPage(390, 844);
await P.pg.route("**/api/me", async (r) => { await new Promise((ok) => setTimeout(ok, 800)); r.continue().catch(() => {}); }); // slow network
await P.pg.goto(link, { waitUntil: "domcontentloaded" });
out.noFlashBeforeLogin = await P.pg.evaluate(() => getComputedStyle(document.querySelector(".topbar")).display === "none");
await P.pg.waitForSelector("#inviteBox", { state: "visible" });
out.inviteShowsEmail = await P.pg.inputValue("#inviteUser");
await P.pg.fill("#invitePass", "abc");
const eyeBox = await P.pg.locator("#inviteBox .pw-wrap:has(#invitePass) .pw-eye").boundingBox();
await P.pg.mouse.move(eyeBox.x + eyeBox.width / 2, eyeBox.y + eyeBox.height / 2);
await P.pg.mouse.down();
const whileHeld = await P.pg.getAttribute("#invitePass", "type");
await shot(P.pg, "invite-eye-held");
await P.pg.mouse.up();
out.eyeOnNewPassword = [whileHeld, await P.pg.getAttribute("#invitePass", "type")]; // held → text, released → password
await shot(P.pg, "invite-1-phone");
await P.pg.fill("#invitePass", "olena long password"); await P.pg.fill("#invitePass2", "different password!"); await P.pg.click("#inviteBtn");
out.mismatch = await P.pg.textContent("#inviteError");
await P.pg.fill("#invitePass2", "olena long password"); await P.pg.click("#inviteBtn");
await P.pg.waitForSelector(".tab", { state: "visible", timeout: 8000 });
out.invitedIn = true;
out.editorNoTeamTab = await P.pg.isHidden("#teamTab");
out.hashCleared = !(await P.pg.evaluate(() => location.hash));
// the link works only once
const P2 = await newPage(390, 844);
await P2.pg.goto(link); await P2.pg.waitForSelector("#loginError", { state: "visible" });
out.linkOnce = await P2.pg.textContent("#loginError");
// next time: e-mail + password
await signIn(P2.pg, "olena@example.com", "olena long password");
await P2.pg.waitForSelector(".tab", { state: "visible", timeout: 8000 });
out.loginWithPassword = true;

// ── Main admin removes her: both of her open sessions stop working at once ──
await A.pg.reload(); await A.pg.waitForSelector("#teamTab", { state: "visible", timeout: 8000 });
await A.pg.click("#teamTab"); await A.pg.waitForSelector(".team-card .trow-role");
await A.pg.evaluate(() => [...document.querySelectorAll(".team-card")].find((c) => c.textContent.includes("olena@example.com")).scrollIntoView({ block: "center" }));
await shot(A.pg, "team-4-in-team");
await A.pg.evaluate(() => [...document.querySelectorAll(".team-card")].find((c) => c.textContent.includes("olena@example.com")).querySelector(".danger-ghost").click());
await A.pg.click(".del-box .btn-danger");
await A.pg.waitForFunction(() => ![...document.querySelectorAll(".team-card")].some((c) => c.textContent.includes("olena@example.com")));
const meAfter = await P2.pg.evaluate(async () => (await (await fetch("/api/me")).json()).session);
out.removedSessionDead = meAfter === false;
await P2.pg.reload(); await P2.pg.waitForSelector("#loginForm", { state: "visible" });
await signIn(P2.pg, "olena@example.com", "olena long password"); await P2.pg.waitForSelector("#loginError", { state: "visible" });
out.removedCantLogin = true;

// ── Password reset link for a team member ──
await A.pg.fill("#invEmail", "ira@example.com"); await A.pg.click(".team-invite .btn-teal");
await A.pg.waitForSelector(".invite-link"); const ira = await A.pg.inputValue(".invite-link"); await A.pg.click(".invite-box .btn-ghost");
const I = await newPage();
await I.pg.goto(ira); await I.pg.waitForSelector("#inviteBox", { state: "visible" });
await I.pg.fill("#inviteName", "Ірина"); await I.pg.fill("#invitePass", "ira long password!"); await I.pg.fill("#invitePass2", "ira long password!"); await I.pg.click("#inviteBtn");
await I.pg.waitForSelector(".tab", { state: "visible", timeout: 8000 });
await A.pg.click("#tabs .tab[data-tab='events']"); await A.pg.click("#teamTab");
await A.pg.waitForFunction(() => [...document.querySelectorAll(".team-card")].some((c) => c.textContent.includes("Ірина")));
await A.pg.evaluate(() => [...document.querySelectorAll(".team-card")].find((c) => c.textContent.includes("ira@example.com")).querySelectorAll(".trow-actions .btn")[1].click());
await A.pg.click(".del-box .btn-danger");
await A.pg.waitForSelector(".invite-link");
out.resetTitle = await A.pg.textContent(".invite-box h3");
const resetLink = await A.pg.inputValue(".invite-link"); await A.pg.click(".invite-box .btn-ghost");
out.resetKillsSession = (await I.pg.evaluate(async () => (await (await fetch("/api/me")).json()).session)) === false;
await I.pg.goto("about:blank"); await I.pg.goto(resetLink); await I.pg.waitForSelector("#inviteBox", { state: "visible" });
out.resetForm = await I.pg.textContent("#inviteTitle");
await shot(I.pg, "invite-2-reset");

await A.pg.click("#logoutBtn"); await A.pg.waitForSelector("#loginForm", { state: "visible" });
out.logoutShowsLogin = true;

// ── 2-step login: password, then the code from the e-mail ──
env.RESEND_API_KEY = "re_test"; env.MAIL_FROM = "Lina's Studio <admin@linasmusicgroup.org>";
const M = await newPage(390, 844);
await M.pg.goto(ORIGIN + "/admin/");
await signIn(M.pg, EMAIL, PASS);
await M.pg.waitForSelector("#codeBox", { state: "visible" });
out.codeAskedFor = await M.pg.textContent("#codeEmail");
const code = mails.at(-1).subject.match(/\d{6}/)[0];
await M.pg.fill("#codeRow .code-box >> nth=0", "1"); await M.pg.fill("#codeRow .code-box >> nth=1", "2");
await shot(M.pg, "login-3-code-phone");
await M.pg.fill("#codeRow .code-box >> nth=0", ""); await M.pg.fill("#codeRow .code-box >> nth=1", "");
await M.pg.locator("#codeRow .code-box").first().focus();
await M.pg.keyboard.type(code.split("").reverse().join("") === code ? "000000" : code.split("").reverse().join(""));
await M.pg.waitForSelector("#codeError", { state: "visible" });
out.wrongCode = await M.pg.textContent("#codeError");
await M.pg.locator("#codeRow .code-box").first().focus();
await M.pg.keyboard.type(code);
await M.pg.click("#codeBtn", { force: true }).catch(() => {}); // people also press «Увійти» after the code auto-submits
await M.pg.keyboard.press("Enter").catch(() => {});
await M.pg.waitForSelector(".tab", { state: "visible", timeout: 8000 });
await M.pg.waitForTimeout(1500);
out.inWithCode = await M.pg.evaluate(() => !document.body.classList.contains("login-mode") && document.getElementById("loginView").hidden);
await shot(M.pg, "after-code");
out.errors = errs; out.csp = csp;
console.log(JSON.stringify(out, null, 1));
await b.close(); srv.close();
const bad = !out.noFlashBeforeLogin || out.eyeOnNewPassword.join() !== "text,password" || !out.inWithCode || !out.linkLooksRight || !out.copied || !out.invitedIn || !out.editorNoTeamTab || !out.removedSessionDead || !out.resetKillsSession || !out.githubServerKeyOnly || errs.length || csp.length;
if (bad) { console.error("FAIL"); process.exit(1); }
console.log("PASS");
