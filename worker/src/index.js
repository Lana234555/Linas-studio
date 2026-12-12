// Lina's Studio admin API (Cloudflare Worker).
//
// Who may get in (both are required for every request):
//   1. Cloudflare Access in front of /admin/* and /api/*: a one-time code sent to the e-mail.
//      Access adds a signed JWT (Cf-Access-Jwt-Assertion) that this Worker verifies itself.
//      So every e-mail the Worker sees is proven to belong to the person.
//   2. The admin password of that e-mail (PBKDF2 hash, never public).
//
// Registration: a person with a proven e-mail (step 1) who is not an admin yet can send a request
// (name + password). It waits as "pending" until an owner approves it in the admin «Команда» tab.
// Main admins from the ADMIN_USERS secret can't be changed from the admin; registered people live in KV.
//
// Sign in with Google: when Cloudflare Access has Google as a login method, a person who came in through
// Google needs no extra password (Google already protects the account, often with its own 2-step check).
// A person who came in with the e-mail code must also enter their password, as before.
// After both, the browser gets a short-lived HttpOnly session cookie. The GitHub key and, later,
// the keys of the CRM, calendar, booking and social systems live only here, as Worker secrets.
//
// Secrets / vars (see worker/README.md):
//   ACCESS_TEAM_DOMAIN  e.g. "linas.cloudflareaccess.com"
//   ACCESS_AUD          the "Application Audience (AUD) tag" of the Access application
//   ADMIN_USERS         JSON: [{"email":"…","salt":"<b64>","hash":"<b64>","iter":20000}]  (tools/make-user.mjs)
//   SESSION_SECRET      long random string (signs session cookies)
//   GITHUB_TOKEN        fine-grained token: only repo linas-studio, Contents read/write
//   ALLOWED_ORIGIN      "https://linasmusicgroup.org"
//   LOGIN_LIMIT         KV namespace: failed-login counters + registered people (key "users:v1")

const OWNER = "Lana234555";
const REPO = "linas-studio";
const SESSION_HOURS = 8;
const MAX_FAILS = 5;
const LOCK_MINUTES = 15;
const MIN_PASSWORD = 12;
const MAX_PENDING = 20; // stop a flood of requests; the owner can reject old ones
// admin = edits + publishes + manages the team; editor = edits + publishes
const ROLES = ["admin", "editor"];
// Access login methods that are strong enough on their own (no extra password)
const PASSWORDLESS_IDPS = ["google", "google-apps"];

// The only GitHub calls the admin needs. Everything else (settings, hooks, collaborators, other repos) is refused.
const GITHUB_ALLOW = [
  ["GET", /^contents\/[\w./-]+$/],
  ["GET", /^commits$/],
  ["GET", /^git\/ref\/heads\/main$/],
  ["GET", /^git\/commits\/[0-9a-f]{40}$/],
  ["GET", /^git\/trees\/[\w.-]+$/],
  ["GET", /^git\/blobs\/[0-9a-f]{40}$/],
  ["POST", /^git\/blobs$/],
  ["POST", /^git\/trees$/],
  ["POST", /^git\/commits$/],
  ["PATCH", /^git\/refs\/heads\/main$/],
];

const enc = new TextEncoder();
const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64u = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

function json(body, status = 200, extra = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff", ...extra },
  });
}
function timingSafeEqual(a, b) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i];
  return d === 0;
}
function log(event, data) {
  console.log(JSON.stringify({ t: new Date().toISOString(), event, ...data }));
}

// ── Cloudflare Access JWT ──
let certCache = { at: 0, keys: [] };
async function accessKeys(env) {
  if (Date.now() - certCache.at < 3600e3 && certCache.keys.length) return certCache.keys;
  const r = await fetch(`https://${env.ACCESS_TEAM_DOMAIN}/cdn-cgi/access/certs`);
  if (!r.ok) throw new Error("certs " + r.status);
  const { keys } = await r.json();
  certCache = { at: Date.now(), keys };
  return keys;
}
export function _resetCertCache() {
  certCache = { at: 0, keys: [] };
}
async function verifyAccess(request, env) {
  const token = request.headers.get("cf-access-jwt-assertion");
  if (!token || !env.ACCESS_TEAM_DOMAIN || !env.ACCESS_AUD) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  let header, payload;
  try {
    header = JSON.parse(new TextDecoder().decode(unb64u(parts[0])));
    payload = JSON.parse(new TextDecoder().decode(unb64u(parts[1])));
  } catch (e) {
    return null;
  }
  if (header.alg !== "RS256") return null;
  const jwk = (await accessKeys(env)).find((k) => k.kid === header.kid);
  if (!jwk) return null;
  const key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
  const ok = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, unb64u(parts[2]), enc.encode(parts[0] + "." + parts[1]));
  if (!ok) return null;
  const now = Math.floor(Date.now() / 1000);
  const aud = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
  if (!aud.includes(env.ACCESS_AUD)) return null;
  if (payload.iss !== `https://${env.ACCESS_TEAM_DOMAIN}`) return null;
  if (!payload.exp || payload.exp < now || (payload.nbf && payload.nbf > now + 60)) return null;
  if (!payload.email) return null;
  return String(payload.email).toLowerCase();
}

// ── Users and passwords ──
// Owners from the secret: role "owner", always active, can't be edited from the admin.
function secretUsers(env) {
  try {
    return JSON.parse(env.ADMIN_USERS || "[]").map((u) => ({ ...u, email: String(u.email).toLowerCase(), role: "admin", status: "active", fixed: true }));
  } catch (e) {
    return [];
  }
}
const USERS_KEY = "users:v1";
async function storedUsers(env) {
  if (!env.LOGIN_LIMIT) return [];
  try {
    return JSON.parse((await env.LOGIN_LIMIT.get(USERS_KEY)) || "[]");
  } catch (e) {
    return [];
  }
}
async function saveUsers(env, list) {
  await env.LOGIN_LIMIT.put(USERS_KEY, JSON.stringify(list));
}
async function findUser(env, email) {
  return secretUsers(env).find((u) => u.email === email) || (await storedUsers(env)).find((u) => u.email === email) || null;
}
const isActive = (u) => !!u && u.status === "active";
const normRole = (r) => (r === "owner" ? "admin" : r);
// The main admin: the record marked main, else the first active admin (so a seed without the flag works).
function mainEmail(list) {
  const admins = list.filter((u) => u.status === "active" && normRole(u.role) === "admin");
  const m = admins.find((u) => u.main) || admins[0];
  return m ? m.email : null;
}
const publicUser = (u, main) => ({ email: u.email, name: u.name || "", role: normRole(u.role), status: u.status, fixed: !!u.fixed, main: !!u.fixed || u.email === main, via: u.via || "code", hasPassword: !!u.hash, createdAt: u.createdAt || null, decidedAt: u.decidedAt || null, decidedBy: u.decidedBy || null });

// Which login method did Cloudflare Access use? Asked from Cloudflare itself (get-identity) with the
// person's own Access cookie; answer used only if it is about the same verified e-mail.
async function accessVia(request, env, email) {
  const m = (request.headers.get("cookie") || "").match(/(?:^|;\s*)CF_Authorization=([\w.-]+)/);
  if (!m || !env.ACCESS_TEAM_DOMAIN) return "code";
  try {
    const r = await fetch(`https://${env.ACCESS_TEAM_DOMAIN}/cdn-cgi/access/get-identity`, { headers: { cookie: "CF_Authorization=" + m[1] } });
    if (!r.ok) return "code";
    const id = await r.json();
    if (String(id.email || "").toLowerCase() !== email) return "code";
    return PASSWORDLESS_IDPS.includes(String((id.idp && id.idp.type) || "").toLowerCase()) ? "google" : "code";
  } catch (e) {
    return "code";
  }
}
async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16)), iter = 20000;
  const base = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt, iterations: iter, hash: "SHA-256" }, base, 256);
  const b64 = (u) => btoa(String.fromCharCode(...new Uint8Array(u)));
  return { salt: b64(salt), hash: b64(bits), iter };
}
async function checkPassword(user, password) {
  const base = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt: unb64(user.salt), iterations: user.iter || 20000, hash: "SHA-256" }, base, 256);
  return timingSafeEqual(new Uint8Array(bits), unb64(user.hash));
}
async function readBody(request) {
  try {
    const b = await request.json();
    return b && typeof b === "object" ? b : {};
  } catch (e) {
    return {};
  }
}

// ── Failed-login limit ──
async function isLocked(env, email) {
  if (!env.LOGIN_LIMIT) return false;
  const n = Number(await env.LOGIN_LIMIT.get("fail:" + email)) || 0;
  return n >= MAX_FAILS;
}
async function noteFail(env, email) {
  if (!env.LOGIN_LIMIT) return;
  const n = (Number(await env.LOGIN_LIMIT.get("fail:" + email)) || 0) + 1;
  await env.LOGIN_LIMIT.put("fail:" + email, String(n), { expirationTtl: LOCK_MINUTES * 60 });
}
async function clearFails(env, email) {
  if (env.LOGIN_LIMIT) await env.LOGIN_LIMIT.delete("fail:" + email);
}

// ── Session cookie: base64url(payload).base64url(HMAC) ──
async function hmacKey(env) {
  return crypto.subtle.importKey("raw", enc.encode(env.SESSION_SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}
async function makeSession(env, email) {
  const payload = b64u(enc.encode(JSON.stringify({ e: email, exp: Date.now() + SESSION_HOURS * 3600e3 })));
  const sig = b64u(await crypto.subtle.sign("HMAC", await hmacKey(env), enc.encode(payload)));
  return payload + "." + sig;
}
async function readSession(request, env) {
  const m = (request.headers.get("cookie") || "").match(/(?:^|;\s*)lina_sess=([\w-]+\.[\w-]+)/);
  if (!m || !env.SESSION_SECRET) return null;
  const [payload, sig] = m[1].split(".");
  const ok = await crypto.subtle.verify("HMAC", await hmacKey(env), unb64u(sig), enc.encode(payload));
  if (!ok) return null;
  const s = JSON.parse(new TextDecoder().decode(unb64u(payload)));
  return s.exp > Date.now() ? s : null;
}
const cookie = (value, maxAge) => `lina_sess=${value}; Path=/api; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`;

// ── GitHub proxy ──
async function githubProxy(request, env, sub, email) {
  const path = sub.replace(/^repos\/[^/]+\/[^/]+\/?/, "");
  if (!new RegExp(`^repos/${OWNER}/${REPO}(/|$)`, "i").test(sub)) return json({ message: "forbidden repo" }, 403);
  if (path.includes("..")) return json({ message: "forbidden path" }, 403);
  const allowed = GITHUB_ALLOW.some(([m, re]) => m === request.method && re.test(path));
  if (!allowed) return json({ message: "forbidden path" }, 403);
  const url = new URL(request.url);
  const target = `https://api.github.com/repos/${OWNER}/${REPO}/${path}${url.search}`;
  const init = {
    method: request.method,
    headers: {
      authorization: "Bearer " + env.GITHUB_TOKEN,
      accept: "application/vnd.github+json",
      "x-github-api-version": "2022-11-28",
      "user-agent": "lina-studio-admin",
    },
  };
  if (request.method !== "GET") {
    init.headers["content-type"] = "application/json";
    init.body = await request.text();
  }
  const r = await fetch(target, init);
  if (request.method !== "GET") log("github", { email, method: request.method, path, status: r.status });
  return new Response(r.body, { status: r.status, headers: { "content-type": r.headers.get("content-type") || "application/json", "cache-control": "no-store" } });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith("/api/")) return json({ message: "not found" }, 404);
    const route = url.pathname.slice(5);

    // CSRF: state-changing calls must come from the admin page itself
    if (request.method !== "GET" && request.method !== "HEAD") {
      if (request.headers.get("origin") !== env.ALLOWED_ORIGIN) return json({ message: "bad origin" }, 403);
    }

    const email = await verifyAccess(request, env).catch(() => null);
    if (!email) return json({ message: "access required" }, 401);
    const user = await findUser(env, email);

    const via = route === "me" || route === "register" || route === "login" ? await accessVia(request, env, email) : null;
    if (route === "me" && request.method === "GET") {
      if (!user) return json({ email, status: "new", via });
      const s = isActive(user) ? await readSession(request, env) : null;
      const isMain = !!user.fixed || (!secretUsers(env).length && user.status === "active" && mainEmail(await storedUsers(env)) === email);
      return json({ email, status: user.status, role: normRole(user.role), main: isMain, name: user.name || "", via, needsPassword: via !== "google", hasPassword: !!user.hash, session: !!(s && s.e === email) });
    }

    // Registration request: only for a proven e-mail that has no account yet
    if (route === "register" && request.method === "POST") {
      if (user) return json({ message: "already registered", status: user.status }, 409);
      if (!env.LOGIN_LIMIT) return json({ message: "registration is off" }, 503);
      const body = await readBody(request);
      const name = String(body.name || "").replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, 60);
      const password = String(body.password || "");
      if (!name) return json({ message: "name required" }, 400);
      // through Google the password is optional (only needed to sign in with the e-mail code later)
      if ((via !== "google" || password) && (password.length < MIN_PASSWORD || password.length > 200)) return json({ message: "password too short", min: MIN_PASSWORD }, 400);
      const list = await storedUsers(env);
      if (list.filter((u) => u.status === "pending").length >= MAX_PENDING) return json({ message: "too many requests" }, 429);
      list.push({ email, name, role: "editor", status: "pending", via, createdAt: new Date().toISOString(), ...(password ? await hashPassword(password) : {}) });
      await saveUsers(env, list);
      log("register", { email });
      return json({ ok: true, status: "pending" }, 201);
    }

    if (!user) {
      log("unknown_user", { email });
      return json({ message: "not an admin" }, 403);
    }
    if (!isActive(user)) return json({ message: user.status === "pending" ? "waiting for approval" : "access denied", status: user.status }, 403);

    if (route === "login" && request.method === "POST") {
      if (await isLocked(env, email)) {
        log("login_locked", { email });
        return json({ message: "locked", minutes: LOCK_MINUTES }, 429);
      }
      const body = await readBody(request);
      if (via === "google") {
        log("login_ok", { email, via });
        return json({ ok: true, email, via }, 200, { "set-cookie": cookie(await makeSession(env, email), SESSION_HOURS * 3600) });
      }
      if (!user.hash) return json({ message: "use google", via }, 409);
      if (!body.password || !(await checkPassword(user, String(body.password)))) {
        await noteFail(env, email);
        log("login_fail", { email });
        return json({ message: "wrong password" }, 401);
      }
      await clearFails(env, email);
      log("login_ok", { email });
      return json({ ok: true, email }, 200, { "set-cookie": cookie(await makeSession(env, email), SESSION_HOURS * 3600) });
    }
    if (route === "logout" && request.method === "POST") {
      log("logout", { email });
      return json({ ok: true }, 200, { "set-cookie": cookie("", 0) });
    }

    // Everything below needs the password session too
    const s = await readSession(request, env);
    if (!s || s.e !== email) return json({ message: "login required" }, 401);

    // Team: admins see everyone and approve / reject / change role / remove; the main admin can transfer
    // the main role to someone else and then leave. There is always at least one admin.
    if (route === "users") {
      const stored = await storedUsers(env);
      const fixedMain = secretUsers(env)[0];
      const main = fixedMain ? fixedMain.email : mainEmail(stored);
      const body = request.method === "POST" ? await readBody(request) : {};
      // Leaving the team yourself: allowed for everyone except the main admin (transfer first)
      if (request.method === "POST" && body.action === "leave") {
        if (String(body.email || "").toLowerCase() !== email) return json({ message: "only yourself" }, 400);
        if (user.fixed) return json({ message: "main admin is set in server settings (ADMIN_USERS)" }, 400);
        if (email === main) return json({ message: "transfer main admin first" }, 409);
        const rest = stored.filter((u) => u.email !== email);
        await saveUsers(env, rest);
        log("team_leave", { email });
        return json({ ok: true, left: true }, 200, { "set-cookie": cookie("", 0) });
      }
      if (normRole(user.role) !== "admin") return json({ message: "admins only" }, 403);
      if (request.method === "GET") {
        const all = [...secretUsers(env), ...stored.filter((u) => !secretUsers(env).some((o) => o.email === u.email))];
        return json({ users: all.map((u) => publicUser(u, main)), me: email });
      }
      if (request.method === "POST") {
        const target = String(body.email || "").toLowerCase();
        const action = String(body.action || "");
        if (secretUsers(env).some((u) => u.email === target)) return json({ message: "main admin from server settings can't be changed here" }, 400);
        const list = stored;
        const i = list.findIndex((u) => u.email === target);
        if (i < 0) return json({ message: "not found" }, 404);
        const stamp = { decidedAt: new Date().toISOString(), decidedBy: email };
        if (target === email) return json({ message: "can't change yourself" }, 400);
        if (action === "transfer") {
          // Only the main admin hands over the main role; the receiver becomes admin, the giver stays admin
          if (email !== main) return json({ message: "only the main admin can transfer" }, 403);
          if (fixedMain) return json({ message: "main admin is set in server settings (ADMIN_USERS)" }, 400);
          if (list[i].status !== "active") return json({ message: "not active" }, 400);
          list.forEach((u) => delete u.main);
          list[i] = { ...list[i], role: "admin", main: true, ...stamp };
          const me = list.findIndex((u) => u.email === email);
          if (me >= 0) list[me] = { ...list[me], role: "admin" };
          await saveUsers(env, list);
          log("team_transfer", { from: email, to: target });
          return json({ ok: true, user: publicUser(list[i], target) });
        }
        if (target === main) return json({ message: "the main admin can't be changed; they can transfer the role" }, 400);
        const role = body.role === undefined ? normRole(list[i].role) : String(body.role);
        if (!ROLES.includes(role)) return json({ message: "bad role" }, 400);
        if (action === "approve") list[i] = { ...list[i], status: "active", role: normRole(role), ...stamp };
        else if (action === "reject") list[i] = { ...list[i], status: "rejected", ...stamp };
        else if (action === "role") {
          if (list[i].status !== "active") return json({ message: "not active" }, 400);
          list[i] = { ...list[i], role };
        } else if (action === "remove") list.splice(i, 1);
        else return json({ message: "bad action" }, 400);
        // never leave the team without an admin
        if (!mainEmail(list) && !secretUsers(env).length) return json({ message: "at least one admin must stay" }, 409);
        await saveUsers(env, list);
        log("team_" + action, { by: email, email: target, role });
        return json({ ok: true, user: list[i] && list[i].email === target ? publicUser(list[i], fixedMain ? fixedMain.email : mainEmail(list)) : null });
      }
      return json({ message: "not found" }, 404);
    }

    if (route.startsWith("github/")) return githubProxy(request, env, route.slice(7), email);
    // Future: route.startsWith("crm/"), "calendar/", "booking/", "social/" — same checks, keys in env secrets.
    return json({ message: "not found" }, 404);
  },
};
