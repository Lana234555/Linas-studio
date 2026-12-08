// Lina's Studio admin API (Cloudflare Worker).
//
// Who may get in (both are required for every request):
//   1. Cloudflare Access in front of /admin/* and /api/*: a one-time code sent to an allowed e-mail.
//      Access adds a signed JWT (Cf-Access-Jwt-Assertion) that this Worker verifies itself.
//   2. The admin password of that e-mail (PBKDF2 hash in the ADMIN_USERS secret, never public).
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
//   LOGIN_LIMIT         KV namespace for failed-login counters

const OWNER = "Lana234555";
const REPO = "linas-studio";
const SESSION_HOURS = 8;
const MAX_FAILS = 5;
const LOCK_MINUTES = 15;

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
function users(env) {
  try {
    return JSON.parse(env.ADMIN_USERS || "[]");
  } catch (e) {
    return [];
  }
}
function findUser(env, email) {
  return users(env).find((u) => String(u.email).toLowerCase() === email) || null;
}
async function checkPassword(user, password) {
  const base = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt: unb64(user.salt), iterations: user.iter || 20000, hash: "SHA-256" }, base, 256);
  return timingSafeEqual(new Uint8Array(bits), unb64(user.hash));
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
    const user = findUser(env, email);
    if (!user) {
      log("unknown_user", { email });
      return json({ message: "not an admin" }, 403);
    }

    if (route === "me" && request.method === "GET") {
      const s = await readSession(request, env);
      return json({ email, session: !!(s && s.e === email) });
    }
    if (route === "login" && request.method === "POST") {
      if (await isLocked(env, email)) {
        log("login_locked", { email });
        return json({ message: "locked", minutes: LOCK_MINUTES }, 429);
      }
      let body = {};
      try {
        body = await request.json();
      } catch (e) {}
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

    if (route.startsWith("github/")) return githubProxy(request, env, route.slice(7), email);
    // Future: route.startsWith("crm/"), "calendar/", "booking/", "social/" — same checks, keys in env secrets.
    return json({ message: "not found" }, 404);
  },
};
