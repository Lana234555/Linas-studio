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
test("e-mail that passed Access but is not an admin → 403", async () => {
  assert.equal((await call("me", { token: await jwt({ email: "stranger@example.com" }) })).status, 403);
});
test("GitHub needs the password session", async () => {
  assert.equal((await call("github/repos/Lana234555/linas-studio/contents/content.js")).status, 401);
  const me = await call("me");
  assert.deepEqual(me.json, { email: EMAIL, session: false });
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
