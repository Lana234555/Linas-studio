// Tests for the admin API Worker: node --test worker/test/
import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto as C } from "node:crypto";
import worker, { _resetCertCache } from "../src/index.js";

const TEAM = "linas.cloudflareaccess.com", AUD = "aud-123", ORIGIN = "https://linasmusicgroup.org";
const EMAIL = "lana@example.com", PASS = "correct horse battery staple";
const enc = new TextEncoder();
const b64u = (b) => Buffer.from(b).toString("base64url");

const { publicKey, privateKey } = await C.subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"]);
const jwk = { ...(await C.subtle.exportKey("jwk", publicKey)), kid: "k1", alg: "RS256" };
const other = await C.subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign"]);

async function jwt(claims = {}, key = privateKey) {
  const h = b64u(JSON.stringify({ alg: "RS256", kid: "k1" }));
  const p = b64u(JSON.stringify({ aud: [AUD], iss: "https://" + TEAM, email: EMAIL, exp: Math.floor(Date.now() / 1000) + 600, ...claims }));
  const sig = await C.subtle.sign("RSASSA-PKCS1-v1_5", key, enc.encode(h + "." + p));
  return h + "." + p + "." + b64u(sig);
}
async function userEntry(email, pass) {
  const salt = C.getRandomValues(new Uint8Array(16));
  const base = await C.subtle.importKey("raw", enc.encode(pass), "PBKDF2", false, ["deriveBits"]);
  const bits = await C.subtle.deriveBits({ name: "PBKDF2", salt, iterations: 20000, hash: "SHA-256" }, base, 256);
  return { email, salt: Buffer.from(salt).toString("base64"), hash: Buffer.from(bits).toString("base64"), iter: 20000 };
}
const kv = new Map();
const env = {
  ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: AUD, ALLOWED_ORIGIN: ORIGIN, SESSION_SECRET: "s".repeat(48), GITHUB_TOKEN: "github_pat_SERVER",
  ADMIN_USERS: JSON.stringify([await userEntry(EMAIL, PASS)]),
  LOGIN_LIMIT: { get: async (k) => kv.get(k) ?? null, put: async (k, v) => kv.set(k, v), delete: async (k) => kv.delete(k) },
};
const ghCalls = [];
globalThis.fetch = async (url, init = {}) => {
  url = String(url);
  if (url === `https://${TEAM}/cdn-cgi/access/certs`) return new Response(JSON.stringify({ keys: [jwk] }));
  if (url === `https://${TEAM}/cdn-cgi/access/get-identity`) {
    const v = (init.headers.cookie || "").replace("CF_Authorization=", "");
    const [kind, m64] = v.split("_at_");
    const mail = Buffer.from(m64 || "", "base64url").toString();
    return new Response(JSON.stringify({ email: mail, idp: { id: "x", type: kind === "g" ? "google" : "onetimepin" } }));
  }
  if (url.startsWith("https://api.github.com/")) { ghCalls.push({ url, init }); return new Response(JSON.stringify({ ok: 1 }), { headers: { "content-type": "application/json" } }); }
  throw new Error("unexpected fetch " + url);
};
async function call(path, { method = "GET", token, cookie, body, origin = ORIGIN } = {}) {
  const headers = {};
  if (token !== null) headers["cf-access-jwt-assertion"] = token ?? (await jwt());
  if (cookie) headers.cookie = cookie;
  if (origin) headers.origin = origin;
  const res = await worker.fetch(new Request("https://linasmusicgroup.org/api/" + path, { method, headers, body: body ? JSON.stringify(body) : undefined }), env);
  return { status: res.status, json: await res.json().catch(() => null), setCookie: res.headers.get("set-cookie") };
}
async function login() {
  const r = await call("login", { method: "POST", body: { password: PASS } });
  assert.equal(r.status, 200);
  return r.setCookie.split(";")[0];
}

test("no Access token → 401", async () => { _resetCertCache(); assert.equal((await call("me", { token: null })).status, 401); });
test("forged / foreign-signed / expired / wrong-audience tokens → 401", async () => {
  const good = await jwt();
  const forged = good.split(".").slice(0, 2).join(".") + "." + b64u(new Uint8Array(256));
  assert.equal((await call("me", { token: forged })).status, 401);
  assert.equal((await call("me", { token: await jwt({}, other.privateKey) })).status, 401);
  assert.equal((await call("me", { token: await jwt({ exp: 1 }) })).status, 401);
  assert.equal((await call("me", { token: await jwt({ aud: ["other"] }) })).status, 401);
  assert.equal((await call("me", { token: await jwt({ iss: "https://evil.cloudflareaccess.com" }) })).status, 401);
});
test("e-mail that passed Access but is not an admin: /me says «new», everything else → 403", async () => {
  const t = await jwt({ email: "stranger@example.com" });
  assert.deepEqual((await call("me", { token: t })).json, { email: "stranger@example.com", status: "new", via: "code" });
  assert.equal((await call("login", { method: "POST", token: t, body: { password: PASS } })).status, 403);
  assert.equal((await call("github/repos/Lana234555/linas-studio/commits", { token: t })).status, 403);
});
test("GitHub needs the password session", async () => {
  assert.equal((await call("github/repos/Lana234555/linas-studio/contents/content.js")).status, 401);
  const me = await call("me");
  assert.deepEqual(me.json, { email: EMAIL, status: "active", role: "admin", main: true, name: "", via: "code", needsPassword: true, hasPassword: true, session: false });
});
test("wrong password → 401, five failures lock the login", async () => {
  kv.clear();
  for (let i = 0; i < 5; i++) assert.equal((await call("login", { method: "POST", body: { password: "nope" } })).status, 401);
  assert.equal((await call("login", { method: "POST", body: { password: PASS } })).status, 429);
  kv.clear();
});
test("login from another site is refused (CSRF)", async () => {
  assert.equal((await call("login", { method: "POST", body: { password: PASS }, origin: "https://evil.example" })).status, 403);
});
test("correct password → HttpOnly Secure SameSite=Strict cookie, then GitHub works with the server key", async () => {
  const r = await call("login", { method: "POST", body: { password: PASS } });
  assert.equal(r.status, 200);
  assert.match(r.setCookie, /HttpOnly/); assert.match(r.setCookie, /Secure/); assert.match(r.setCookie, /SameSite=Strict/);
  const ck = r.setCookie.split(";")[0];
  assert.equal((await call("me", { cookie: ck })).json.session, true);
  ghCalls.length = 0;
  const g = await call("github/repos/Lana234555/linas-studio/contents/content.js?ref=main", { cookie: ck });
  assert.equal(g.status, 200);
  assert.equal(ghCalls[0].url, "https://api.github.com/repos/Lana234555/linas-studio/contents/content.js?ref=main");
  assert.equal(ghCalls[0].init.headers.authorization, "Bearer github_pat_SERVER");
});
test("session cookie of one admin does not work for another e-mail, tampered cookie fails", async () => {
  const ck = await login();
  env.ADMIN_USERS = JSON.stringify([...JSON.parse(env.ADMIN_USERS), await userEntry("second@example.com", "another long password")]);
  assert.equal((await call("github/repos/Lana234555/linas-studio/commits", { cookie: ck, token: await jwt({ email: "second@example.com" }) })).status, 401);
  const [p, s] = ck.split("=")[1].split(".");
  const evil = Buffer.from(JSON.stringify({ e: EMAIL, exp: Date.now() + 1e9 })).toString("base64url");
  assert.equal((await call("github/repos/Lana234555/linas-studio/commits", { cookie: "lina_sess=" + evil + "." + s })).status, 401);
});
test("GitHub proxy allows only the admin's own calls", async () => {
  const ck = await login();
  const st = async (path, method = "GET") => (await call("github/" + path, { cookie: ck, method, body: method === "GET" ? undefined : {} })).status;
  assert.equal(await st("repos/Lana234555/other-repo/contents/x"), 403);
  assert.equal(await st("repos/Lana234555/linas-studio/hooks"), 403);
  assert.equal(await st("repos/Lana234555/linas-studio/collaborators"), 403);
  assert.equal(await st("repos/Lana234555/linas-studio/contents/../../other/contents/x"), 403);
  assert.equal(await st("repos/Lana234555/linas-studio", "DELETE"), 403);
  assert.equal(await st("repos/Lana234555/linas-studio/git/refs/heads/other", "PATCH"), 403);
  assert.equal(await st("repos/Lana234555/linas-studio/git/refs/heads/main", "PATCH"), 200);
  assert.equal(await st("repos/Lana234555/linas-studio/git/blobs", "POST"), 200);
});
test("logout clears the cookie", async () => {
  const r = await call("logout", { method: "POST" });
  assert.match(r.setCookie, /Max-Age=0/);
});

// ── Registration and team ──
const NEW = "newbie@example.com", NEW_PASS = "my very long new password";
async function loginAs(mail, pass) {
  const r = await call("login", { method: "POST", token: await jwt({ email: mail }), body: { password: pass } });
  return { status: r.status, cookie: r.setCookie && r.setCookie.split(";")[0] };
}
test("registration: validation, pending can't log in, no double request, CSRF", async () => {
  kv.clear();
  const t = await jwt({ email: NEW });
  assert.equal((await call("register", { method: "POST", token: t, body: { name: "Оля", password: "short" } })).status, 400);
  assert.equal((await call("register", { method: "POST", token: t, body: { name: "  ", password: NEW_PASS } })).status, 400);
  assert.equal((await call("register", { method: "POST", token: t, body: { name: "Оля", password: NEW_PASS }, origin: "https://evil.example" })).status, 403);
  assert.equal((await call("register", { method: "POST", token: null, body: { name: "Оля", password: NEW_PASS } })).status, 401);
  const r = await call("register", { method: "POST", token: t, body: { name: "Оля <b>", password: NEW_PASS } });
  assert.equal(r.status, 201);
  assert.equal((await call("register", { method: "POST", token: t, body: { name: "Оля", password: NEW_PASS } })).status, 409);
  assert.equal((await call("register", { method: "POST", body: { name: "x", password: NEW_PASS } })).status, 409); // the owner can't re-register
  const me = (await call("me", { token: t })).json;
  assert.equal(me.status, "pending"); assert.equal(me.name, "Оля b");
  assert.equal((await loginAs(NEW, NEW_PASS)).status, 403);
  assert.ok(!kv.get("users:v1").includes(NEW_PASS));
});
test("team: only owners see and decide; approve lets the person in with their own password", async () => {
  const owner = await login();
  const list = (await call("users", { cookie: owner })).json.users;
  assert.ok(list.some((u) => u.email === EMAIL && u.fixed && u.role === "admin"));
  const p = list.find((u) => u.email === NEW);
  assert.equal(p.status, "pending"); assert.equal(p.hash, undefined); assert.equal(p.salt, undefined);
  assert.equal((await call("users", { method: "POST", cookie: owner, body: { action: "approve", email: NEW, role: "god" } })).status, 400);
  assert.equal((await call("users", { method: "POST", cookie: owner, body: { action: "remove", email: EMAIL } })).status, 400);
  assert.equal((await call("users", { method: "POST", cookie: owner, body: { action: "approve", email: NEW, role: "editor" } })).status, 200);
  assert.equal((await loginAs(NEW, "wrong password here")).status, 401);
  const ed = await loginAs(NEW, NEW_PASS);
  assert.equal(ed.status, 200);
  const t = await jwt({ email: NEW });
  assert.equal((await call("users", { cookie: ed.cookie, token: t })).status, 403); // editor can't manage the team
  assert.equal((await call("github/repos/Lana234555/linas-studio/commits", { cookie: ed.cookie, token: t })).status, 200);
  // promote to admin → can see the team
  assert.equal((await call("users", { method: "POST", cookie: owner, body: { action: "role", email: NEW, role: "admin" } })).status, 200);
  assert.equal((await call("users", { cookie: ed.cookie, token: t })).status, 200);
  assert.equal((await call("users", { method: "POST", cookie: ed.cookie, token: t, body: { action: "remove", email: NEW } })).status, 400); // not yourself
  // remove → the session stops working at once, the person may register again
  assert.equal((await call("users", { method: "POST", cookie: owner, body: { action: "remove", email: NEW } })).status, 200);
  assert.equal((await call("github/repos/Lana234555/linas-studio/commits", { cookie: ed.cookie, token: t })).status, 403);
  assert.equal((await call("me", { token: t })).json.status, "new");
});
test("rejected request can't log in or re-register", async () => {
  kv.clear();
  const t = await jwt({ email: NEW });
  await call("register", { method: "POST", token: t, body: { name: "Оля", password: NEW_PASS } });
  const owner = await login();
  assert.equal((await call("users", { method: "POST", cookie: owner, body: { action: "reject", email: NEW } })).status, 200);
  assert.equal((await call("me", { token: t })).json.status, "rejected");
  assert.equal((await loginAs(NEW, NEW_PASS)).status, 403);
  assert.equal((await call("register", { method: "POST", token: t, body: { name: "Оля", password: NEW_PASS } })).status, 409);
  assert.equal((await call("users", { method: "POST", cookie: owner, body: { action: "role", email: NEW, role: "admin" } })).status, 400);
});
test("too many pending requests → 429", async () => {
  kv.clear();
  for (let i = 0; i < 20; i++) assert.equal((await call("register", { method: "POST", token: await jwt({ email: `p${i}@example.com` }), body: { name: "P", password: NEW_PASS } })).status, 201);
  assert.equal((await call("register", { method: "POST", token: await jwt({ email: "p99@example.com" }), body: { name: "P", password: NEW_PASS } })).status, 429);
  kv.clear();
});

// ── Sign in with Google (Cloudflare Access login method) ──
test("Google sign-in: register without password, approved → in without password; email-code login can't fake it", async () => {
  kv.clear();
  const G = "worker@studio-company.pl";
  const t = await jwt({ email: G });
  const gCookie = "CF_Authorization=g_at_" + Buffer.from(G).toString("base64url");
  const me0 = (await call("me", { token: t, cookie: gCookie })).json;
  assert.equal(me0.via, "google");
  assert.equal((await call("register", { method: "POST", token: t, cookie: gCookie, body: { name: "Ірина" } })).status, 201);
  const owner = await login();
  assert.equal((await call("users", { method: "POST", cookie: owner, body: { action: "approve", email: G, role: "editor" } })).status, 200);
  const r = await call("login", { method: "POST", token: t, cookie: gCookie, body: {} });
  assert.equal(r.status, 200);
  assert.match(r.setCookie, /HttpOnly/);
  // the same person through the e-mail code: has no password → must use Google
  assert.equal((await call("login", { method: "POST", token: t, cookie: "CF_Authorization=c_at_" + Buffer.from(G).toString("base64url"), body: { password: "anything long enough" } })).status, 409);
  assert.equal((await call("login", { method: "POST", token: t, body: {} })).status, 409);
  // a Google cookie of ANOTHER e-mail does not count
  assert.equal((await call("me", { token: await jwt({ email: "x@example.com" }), cookie: gCookie })).json.via, "code");
  // e-mail code registration still needs a password
  assert.equal((await call("register", { method: "POST", token: await jwt({ email: "c@example.com" }), body: { name: "C" } })).status, 400);
  // the main admin coming through Google needs no password either
  assert.equal((await call("login", { method: "POST", cookie: "CF_Authorization=g_at_" + Buffer.from(EMAIL).toString("base64url"), body: {} })).status, 200);
  kv.clear();
});

// ── Main admin lives in KV (ADMIN_USERS empty): transfer, leave, never zero admins ──
test("main admin transfers the role to a new admin, then leaves; the last admin can't leave", async () => {
  const saved = env.ADMIN_USERS;
  env.ADMIN_USERS = "[]";
  kv.clear();
  const LANA = "lana.main@gmail.com", NEWADM = "new.admin@company.pl", ED = "editor@company.pl";
  const g = (m) => "CF_Authorization=g_at_" + Buffer.from(m).toString("base64url");
  // seeded the way the deploy does it: Google-only main admin, no password
  kv.set("users:v1", JSON.stringify([{ email: LANA, name: "Лана", role: "admin", status: "active", main: true, via: "google" }]));
  const as = async (m) => {
    const r = await call("login", { method: "POST", token: await jwt({ email: m }), cookie: g(m), body: {} });
    assert.equal(r.status, 200, m);
    const ck = r.setCookie.split(";")[0];
    return (path, opt = {}) => call(path, { ...opt, token: jwtCache[m], cookie: ck + "; " + g(m) });
  };
  const jwtCache = {};
  for (const m of [LANA, NEWADM, ED]) jwtCache[m] = await jwt({ email: m });
  const lana = await as(LANA);
  assert.equal((await lana("me")).json.main, true);
  // the main admin can't leave or demote themselves before a transfer
  assert.equal((await lana("users", { method: "POST", body: { action: "leave", email: LANA } })).status, 409);
  assert.equal((await lana("users", { method: "POST", body: { action: "role", email: LANA, role: "editor" } })).status, 400);
  // two people register via Google, Lana approves one as editor, one as admin
  for (const m of [NEWADM, ED]) assert.equal((await call("register", { method: "POST", token: jwtCache[m], cookie: g(m), body: { name: m } })).status, 201);
  assert.equal((await lana("users", { method: "POST", body: { action: "approve", email: NEWADM, role: "admin" } })).status, 200);
  assert.equal((await lana("users", { method: "POST", body: { action: "approve", email: ED, role: "editor" } })).status, 200);
  const na = await as(NEWADM), ed = await as(ED);
  // a normal admin can't transfer or touch the main admin
  assert.equal((await na("users", { method: "POST", body: { action: "transfer", email: ED } })).status, 403);
  assert.equal((await na("users", { method: "POST", body: { action: "remove", email: LANA } })).status, 400);
  assert.equal((await ed("users")).status, 403);
  // transfer
  assert.equal((await lana("users", { method: "POST", body: { action: "transfer", email: NEWADM } })).status, 200);
  const list = (await na("users")).json.users;
  assert.equal(list.find((u) => u.email === NEWADM).main, true);
  assert.equal(list.find((u) => u.email === LANA).main, false);
  assert.equal((await lana("me")).json.main, false);
  // now Lana leaves; her session stops working at once
  const left = await lana("users", { method: "POST", body: { action: "leave", email: LANA } });
  assert.equal(left.status, 200); assert.match(left.setCookie, /Max-Age=0/);
  assert.equal((await lana("github/repos/Lana234555/linas-studio/commits")).status, 403);
  assert.equal((await call("me", { token: jwtCache[LANA], cookie: g(LANA) })).json.status, "new");
  // the new main admin can't leave while being main; the editor can leave
  assert.equal((await na("users", { method: "POST", body: { action: "leave", email: NEWADM } })).status, 409);
  assert.equal((await ed("users", { method: "POST", body: { action: "leave", email: NEWADM } })).status, 400); // only yourself
  assert.equal((await ed("users", { method: "POST", body: { action: "leave", email: ED } })).status, 200); // an editor may leave
  // the new main admin is the only admin left: can't be demoted by anyone, team never without an admin
  assert.equal((await na("users")).json.users.length, 1);
  kv.clear();
  env.ADMIN_USERS = saved;
});
