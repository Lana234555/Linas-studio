// Tests for the admin API Worker (own invite-only login): node --test worker/test/
import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto as C } from "node:crypto";
import worker from "../src/index.js";

const ORIGIN = "https://linasmusicgroup.org";
const MAIN = "lana@example.com", MAIN_PASS = "correct horse battery staple";
const enc = new TextEncoder();

async function hashed(pass) {
  const salt = C.getRandomValues(new Uint8Array(16));
  const base = await C.subtle.importKey("raw", enc.encode(pass), "PBKDF2", false, ["deriveBits"]);
  const bits = await C.subtle.deriveBits({ name: "PBKDF2", salt, iterations: 20000, hash: "SHA-256" }, base, 256);
  return { salt: Buffer.from(salt).toString("base64"), hash: Buffer.from(bits).toString("base64"), iter: 20000 };
}
const kv = new Map();
const env = {
  ALLOWED_ORIGIN: ORIGIN, SESSION_SECRET: "s".repeat(48), GITHUB_TOKEN: "github_pat_SERVER", ADMIN_USERS: "[]",
  LOGIN_LIMIT: { get: async (k) => kv.get(k) ?? null, put: async (k, v) => kv.set(k, v), delete: async (k) => kv.delete(k) },
};
const mainRecord = { email: MAIN, name: "Лана", role: "admin", status: "active", main: true, ...(await hashed(MAIN_PASS)) };
function reset() {
  kv.clear();
  kv.set("users:v1", JSON.stringify([mainRecord]));
}
const users = () => JSON.parse(kv.get("users:v1"));

const ghCalls = [], mails = [], purges = [];
globalThis.fetch = async (url, init = {}) => {
  url = String(url);
  if (url === "https://api.resend.com/emails") { mails.push(JSON.parse(init.body)); return new Response("{}", { status: 200 }); }
  if (url.startsWith("https://api.cloudflare.com/")) { purges.push({ url, init }); return new Response(JSON.stringify({ success: true }), { headers: { "content-type": "application/json" } }); }
  if (url.startsWith("https://api.github.com/")) { ghCalls.push({ url, init }); return new Response(JSON.stringify({ ok: 1 }), { headers: { "content-type": "application/json" } }); }
  throw new Error("unexpected fetch " + url);
};
let ipN = 0;
async function call(path, { method = "GET", cookie, body, origin = ORIGIN, ip } = {}) {
  const headers = { "cf-connecting-ip": ip || "10.0.0." + (++ipN % 250) };
  if (cookie) headers.cookie = cookie;
  if (origin) headers.origin = origin;
  const res = await worker.fetch(new Request("https://linasmusicgroup.org/api/" + path, { method, headers, body: body ? JSON.stringify(body) : undefined }), env);
  return { status: res.status, json: await res.json().catch(() => null), setCookie: res.headers.get("set-cookie") };
}
async function login(email = MAIN, password = MAIN_PASS) {
  const r = await call("login", { method: "POST", body: { email, password } });
  assert.equal(r.status, 200, "login " + email);
  return r.setCookie.split(";")[0];
}
async function invite(ck, email, role = "editor", name = "") {
  const r = await call("users", { method: "POST", cookie: ck, body: { action: "invite", email, role, name } });
  assert.equal(r.status, 201, JSON.stringify(r.json));
  return new URL(r.json.link).hash.replace("#invite=", "");
}
async function accept(token, password, name) {
  return call("invite", { method: "POST", body: { token, password, name } });
}

test("not signed in: /me answers JSON without details, everything else → 401", async () => {
  reset();
  const me = await call("me");
  assert.equal(me.status, 200);
  assert.deepEqual(me.json, { session: false, login: "password" });
  assert.equal((await call("users")).status, 401);
  assert.equal((await call("github/repos/Lana234555/linas-studio/commits")).status, 401);
});

test("unknown e-mail and wrong password get the same answer; 5 failures lock the e-mail", async () => {
  reset();
  const a = await call("login", { method: "POST", body: { email: "stranger@example.com", password: "whatever password" } });
  const b = await call("login", { method: "POST", body: { email: MAIN, password: "wrong password!!" } });
  assert.equal(a.status, 401); assert.equal(b.status, 401);
  assert.deepEqual(a.json, b.json);
  for (let i = 0; i < 4; i++) await call("login", { method: "POST", body: { email: MAIN, password: "nope" } });
  assert.equal((await call("login", { method: "POST", body: { email: MAIN, password: MAIN_PASS } })).status, 429);
});

test("30 failures from one IP lock that IP for any e-mail", async () => {
  reset();
  for (let i = 0; i < 30; i++) await call("login", { method: "POST", ip: "9.9.9.9", body: { email: "x" + i + "@example.com", password: "guess guess" } });
  assert.equal((await call("login", { method: "POST", ip: "9.9.9.9", body: { email: MAIN, password: MAIN_PASS } })).status, 429);
  assert.equal((await call("login", { method: "POST", ip: "8.8.8.8", body: { email: MAIN, password: MAIN_PASS } })).status, 200);
});

test("login from another site is refused (CSRF)", async () => {
  reset();
  assert.equal((await call("login", { method: "POST", origin: "https://evil.example", body: { email: MAIN, password: MAIN_PASS } })).status, 403);
});

test("correct password → HttpOnly Secure SameSite=Strict cookie; GitHub works with the server key", async () => {
  reset();
  const r = await call("login", { method: "POST", body: { email: " LANA@example.com ", password: MAIN_PASS } });
  assert.equal(r.status, 200);
  assert.match(r.setCookie, /HttpOnly/); assert.match(r.setCookie, /Secure/); assert.match(r.setCookie, /SameSite=Strict/);
  assert.match(r.setCookie, /Path=\/api;/); assert.match(r.setCookie, /Path=\/crm;/); // one login for admin and CRM
  const ck = r.setCookie.split(";")[0];
  assert.deepEqual((await call("me", { cookie: ck })).json, { session: true, email: MAIN, status: "active", role: "admin", main: true, name: "Лана" });
  ghCalls.length = 0;
  assert.equal((await call("github/repos/Lana234555/linas-studio/contents/content.js?ref=main", { cookie: ck })).status, 200);
  assert.equal(ghCalls[0].init.headers.authorization, "Bearer github_pat_SERVER");
});

test("tampered cookie fails", async () => {
  reset();
  const ck = await login();
  const s = ck.split("=")[1].split(".")[1];
  const evil = Buffer.from(JSON.stringify({ e: "other@example.com", v: 0, exp: Date.now() + 1e9 })).toString("base64url");
  assert.equal((await call("users", { cookie: "lina_sess=" + evil + "." + s })).status, 401);
  assert.equal((await call("users", { cookie: "lina_sess=garbage.garbage" })).status, 401);
});

test("GitHub proxy allows only the admin's own calls", async () => {
  reset();
  const ck = await login();
  const st = async (path, method = "GET") => (await call("github/" + path, { cookie: ck, method, body: method === "GET" ? undefined : {} })).status;
  assert.equal(await st("repos/Lana234555/other-repo/contents/x"), 403);
  assert.equal(await st("repos/Lana234555/linas-studio/hooks"), 403);
  assert.equal(await st("repos/Lana234555/linas-studio/contents/../../other/contents/x"), 403);
  assert.equal(await st("repos/Lana234555/linas-studio", "DELETE"), 403);
  assert.equal(await st("repos/Lana234555/linas-studio/git/refs/heads/main", "PATCH"), 200);
});

test("logout clears the cookie", async () => {
  assert.match((await call("logout", { method: "POST" })).setCookie, /Max-Age=0/);
});

test("invite: only an admin creates it; the link sets a password and signs the person in", async () => {
  reset();
  const ck = await login();
  // an invited person can't log in before accepting
  const token = await invite(ck, "Olena@Example.com", "editor", "Олена");
  assert.equal((await call("login", { method: "POST", body: { email: "olena@example.com", password: "anything at all" } })).status, 401);
  const info = await call("invite?t=" + token);
  assert.deepEqual(info.json, { email: "olena@example.com", name: "Олена", role: "editor", reset: false });
  assert.equal((await accept(token, "short")).status, 400);
  const a = await accept(token, "olena long password");
  assert.equal(a.status, 200);
  const ock = a.setCookie.split(";")[0];
  assert.equal((await call("me", { cookie: ock })).json.role, "editor");
  // the link works once
  assert.equal((await call("invite?t=" + token)).status, 404);
  assert.equal((await accept(token, "another long password")).status, 404);
  // editor can't manage the team
  assert.equal((await call("users", { cookie: ock })).status, 403);
  assert.equal((await call("users", { method: "POST", cookie: ock, body: { action: "invite", email: "x@example.com" } })).status, 403);
  // next time: e-mail + password
  await login("olena@example.com", "olena long password");
  // nothing secret leaks to the team list
  const list = await call("users", { cookie: ck });
  assert.ok(!JSON.stringify(list.json).includes(users()[1].hash));
  assert.ok(!JSON.stringify(list.json).includes('"h"'));
});

test("invite validation: bad e-mail, duplicate, bad role, wrong token, expired", async () => {
  reset();
  const ck = await login();
  const st = async (body) => (await call("users", { method: "POST", cookie: ck, body: { action: "invite", ...body } })).status;
  assert.equal(await st({ email: "not-an-email" }), 400);
  assert.equal(await st({ email: MAIN }), 409);
  assert.equal(await st({ email: "a@example.com", role: "god" }), 400);
  const token = await invite(ck, "a@example.com");
  assert.equal(await st({ email: "a@example.com" }), 409);
  assert.equal((await call("invite?t=wrong-token")).status, 404);
  const list = users();
  list[1].invite.exp = Date.now() - 1000;
  kv.set("users:v1", JSON.stringify(list));
  assert.equal((await call("invite?t=" + token)).status, 410);
  assert.equal((await accept(token, "a long enough password")).status, 410);
});

test("remove: the person is out at once (open session too) and can't come back by any e-mail without a new invite", async () => {
  reset();
  const ck = await login();
  const token = await invite(ck, "ex@example.com");
  const ock = (await accept(token, "ex worker password")).setCookie.split(";")[0];
  assert.equal((await call("me", { cookie: ock })).json.session, true);
  assert.equal((await call("users", { method: "POST", cookie: ck, body: { action: "remove", email: "ex@example.com" } })).status, 200);
  assert.equal((await call("me", { cookie: ock })).json.session, false);
  assert.equal((await call("github/repos/Lana234555/linas-studio/commits", { cookie: ock })).status, 401);
  assert.equal((await call("login", { method: "POST", body: { email: "ex@example.com", password: "ex worker password" } })).status, 401);
  // the old invite link is dead too
  assert.equal((await accept(token, "ex worker password")).status, 404);
});

test("reinvite: new link for a pending invite (old link dies); password reset logs the person out everywhere", async () => {
  reset();
  const ck = await login();
  const t1 = await invite(ck, "b@example.com");
  const r = await call("users", { method: "POST", cookie: ck, body: { action: "reinvite", email: "b@example.com" } });
  const t2 = new URL(r.json.link).hash.replace("#invite=", "");
  assert.equal((await call("invite?t=" + t1)).status, 404);
  const bck = (await accept(t2, "b first password!")).setCookie.split(";")[0];
  // reset password
  const rr = await call("users", { method: "POST", cookie: ck, body: { action: "reinvite", email: "b@example.com" } });
  assert.equal(rr.json.reset, true);
  assert.equal((await call("me", { cookie: bck })).json.session, false);
  assert.equal((await call("login", { method: "POST", body: { email: "b@example.com", password: "b first password!" } })).status, 401);
  const t3 = new URL(rr.json.link).hash.replace("#invite=", "");
  assert.equal((await call("invite?t=" + t3)).json.reset, true);
  assert.equal((await accept(t3, "b second password")).status, 200);
  await login("b@example.com", "b second password");
});

test("role change takes effect at once; can't change yourself or the main admin", async () => {
  reset();
  const ck = await login();
  const ock = (await accept(await invite(ck, "c@example.com"), "c long password!")).setCookie.split(";")[0];
  assert.equal((await call("users", { cookie: ock })).status, 403);
  assert.equal((await call("users", { method: "POST", cookie: ck, body: { action: "role", email: "c@example.com", role: "admin" } })).status, 200);
  assert.equal((await call("users", { cookie: ock })).status, 200);
  assert.equal((await call("users", { method: "POST", cookie: ock, body: { action: "remove", email: MAIN } })).status, 400);
  assert.equal((await call("users", { method: "POST", cookie: ck, body: { action: "remove", email: MAIN } })).status, 400);
});

test("main admin transfers the role, then leaves; the main admin can't leave before that", async () => {
  reset();
  const ck = await login();
  const dck = (await accept(await invite(ck, "d@example.com", "editor"), "d long password!")).setCookie.split(";")[0];
  assert.equal((await call("users", { method: "POST", cookie: ck, body: { action: "leave", email: MAIN } })).status, 409);
  assert.equal((await call("users", { method: "POST", cookie: dck, body: { action: "transfer", email: MAIN } })).status, 403);
  assert.equal((await call("users", { method: "POST", cookie: ck, body: { action: "transfer", email: "d@example.com" } })).status, 200);
  assert.equal((await call("me", { cookie: dck })).json.main, true);
  assert.equal((await call("me", { cookie: dck })).json.role, "admin");
  const l = await call("users", { method: "POST", cookie: ck, body: { action: "leave", email: MAIN } });
  assert.equal(l.status, 200);
  assert.equal((await call("me", { cookie: ck })).json.session, false);
  assert.equal((await call("login", { method: "POST", body: { email: MAIN, password: MAIN_PASS } })).status, 401);
});

test("emergency main admin from ADMIN_USERS still works", async () => {
  kv.clear();
  env.ADMIN_USERS = JSON.stringify([{ email: "boss@example.com", ...(await hashed("boss long password")) }]);
  try {
    const ck = await login("boss@example.com", "boss long password");
    assert.equal((await call("me", { cookie: ck })).json.main, true);
    await invite(ck, "e@example.com");
  } finally {
    env.ADMIN_USERS = "[]";
  }
});

test("2-step: with RESEND_API_KEY a correct password sends a code; only the code gives the session", async () => {
  reset();
  env.RESEND_API_KEY = "re_test"; env.MAIL_FROM = "Lina's Studio <admin@linasmusicgroup.org>";
  try {
    mails.length = 0;
    // wrong password: no e-mail at all; unknown e-mail: no e-mail at all
    await call("login", { method: "POST", body: { email: MAIN, password: "wrong wrong wrong" } });
    await call("login", { method: "POST", body: { email: "stranger@example.com", password: "whatever password" } });
    assert.equal(mails.length, 0);
    const r = await call("login", { method: "POST", body: { email: MAIN, password: MAIN_PASS } });
    assert.equal(r.status, 200); assert.equal(r.json.needCode, true); assert.equal(r.setCookie, null);
    assert.equal(mails.length, 1); assert.deepEqual(mails[0].to, [MAIN]);
    const code = mails[0].subject.match(/\d{6}/)[0];
    assert.ok(!kv.get("otp:" + MAIN).includes(code), "code is stored only as a hash");
    const bad = await call("login/code", { method: "POST", body: { email: MAIN, code: code === "000000" ? "111111" : "000000" } });
    assert.equal(bad.status, 401);
    const ok = await call("login/code", { method: "POST", body: { email: MAIN, code } });
    assert.equal(ok.status, 200);
    assert.equal((await call("me", { cookie: ok.setCookie.split(";")[0] })).json.session, true);
    // a used code doesn't work again
    assert.equal((await call("login/code", { method: "POST", body: { email: MAIN, code } })).status, 410);
    // resend works only after a correct password
    assert.equal((await call("login/code", { method: "POST", body: { email: "stranger@example.com", resend: true } })).status, 410);
    // 5 wrong codes → must start again with the password
    await call("login", { method: "POST", body: { email: MAIN, password: MAIN_PASS } });
    let last;
    for (let i = 0; i < 5; i++) last = await call("login/code", { method: "POST", body: { email: MAIN, code: "12345" + i } });
    assert.equal(last.status, 410);
  } finally {
    delete env.RESEND_API_KEY; delete env.MAIL_FROM;
  }
});

test("cache purge: off without settings, signed-in only, once per 20 s, purges the whole zone", async () => {
  reset();
  assert.equal((await call("purge", { method: "POST" })).status, 401);
  const ck = await login();
  assert.equal((await call("purge", { method: "POST", cookie: ck })).status, 503);
  env.CF_ZONE_ID = "zone123"; env.CF_PURGE_TOKEN = "cf_TOKEN";
  try {
    const r = await call("purge", { method: "POST", cookie: ck });
    assert.equal(r.status, 200); assert.equal(r.json.ok, true);
    assert.equal(purges.length, 1);
    assert.equal(purges[0].url, "https://api.cloudflare.com/client/v4/zones/zone123/purge_cache");
    assert.equal(purges[0].init.headers.authorization, "Bearer cf_TOKEN");
    assert.deepEqual(JSON.parse(purges[0].init.body), { purge_everything: true });
    const again = await call("purge", { method: "POST", cookie: ck });
    assert.equal(again.json.skipped, true); assert.equal(purges.length, 1);
    assert.equal((await call("purge", { method: "POST", cookie: ck, origin: "https://evil.example" })).status, 403);
  } finally { delete env.CF_ZONE_ID; delete env.CF_PURGE_TOKEN; }
});
