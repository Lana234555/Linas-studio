// Lina's Studio admin API (Cloudflare Worker) with its own invite-only login page.
//
// Who may get in:
//   Only people an admin has INVITED in the «Команда» tab. The admin gets a one-time invite link
//   (valid 7 days) and sends it to the person (Telegram, WhatsApp…). The person opens it, sees their
//   e-mail, sets a password (min 12 characters) and is in. After that: e-mail + password on our page.
//   Any other e-mail can't register, can't get anything, and gets the same "wrong e-mail or password"
//   answer as a wrong password (no hint which e-mails exist).
//   «Прибрати» deletes the person: the session check below runs on EVERY request, so they are out at once.
//   Coming back needs a new invite from an admin.
//
// Protection: PBKDF2 password hashes in KV (never public), 5 wrong passwords → e-mail locked 15 min,
// 30 failures from one IP → IP locked 15 min, HttpOnly session cookie (8 h) bound to the user's
// session version (password reset / removal kills old sessions), Origin check on every change (CSRF).
// The GitHub key and, later, CRM/calendar/booking/social keys live only here, as Worker secrets.
//
// Secrets / vars (see worker/README.md):
//   ADMIN_USERS         optional emergency main admin: [{"email":"…","salt":"<b64>","hash":"<b64>","iter":20000}]
//   SESSION_SECRET      long random string (signs session cookies)
//   GITHUB_TOKEN        fine-grained token: only repo linas-studio, Contents read/write
//   ALLOWED_ORIGIN      "https://linasmusicgroup.org"
//   LOGIN_LIMIT         KV namespace: failed-login counters + team (key "users:v1")

const OWNER = "Lana234555";
const REPO = "linas-studio";
const SESSION_HOURS = 8;
const MAX_FAILS = 5;
const LOCK_MINUTES = 15;
const MIN_PASSWORD = 12;
const MAX_INVITES = 30; // open invites at the same time
const INVITE_DAYS = 7;
const MAX_IP_FAILS = 30;
// admin = edits + publishes + manages the team; editor = edits + publishes
const ROLES = ["admin", "editor"];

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
const publicUser = (u, main) => ({ email: u.email, name: u.name || "", role: normRole(u.role), status: u.status, fixed: !!u.fixed, main: !!u.fixed || u.email === main, hasPassword: !!u.hash, invited: !!u.invite, inviteExp: u.invite ? u.invite.exp : null, createdAt: u.createdAt || null, decidedAt: u.decidedAt || null, decidedBy: u.decidedBy || null });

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
async function makeSession(env, user) {
  const payload = b64u(enc.encode(JSON.stringify({ e: user.email, v: user.sv || 0, exp: Date.now() + SESSION_HOURS * 3600e3 })));
  const sig = b64u(await crypto.subtle.sign("HMAC", await hmacKey(env), enc.encode(payload)));
  return payload + "." + sig;
}
async function readSession(request, env) {
  const m = (request.headers.get("cookie") || "").match(/(?:^|;\s*)lina_sess=([\w-]+\.[\w-]+)/);
  if (!m || !env.SESSION_SECRET) return null;
  const [payload, sig] = m[1].split(".");
  let ok = false, s = null;
  try {
    ok = await crypto.subtle.verify("HMAC", await hmacKey(env), unb64u(sig), enc.encode(payload));
    if (ok) s = JSON.parse(new TextDecoder().decode(unb64u(payload)));
  } catch (e) {
    return null;
  }
  return s && s.exp > Date.now() ? s : null;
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


// ── Invites: random token in the link, only its SHA-256 is stored ──
async function sha256hex(text) {
  const d = await crypto.subtle.digest("SHA-256", enc.encode(text));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
async function newInvite() {
  const token = b64u(crypto.getRandomValues(new Uint8Array(32)));
  return { token, invite: { h: await sha256hex(token), exp: Date.now() + INVITE_DAYS * 86400e3 } };
}
async function findInvite(env, token) {
  if (!token || typeof token !== "string" || token.length > 100) return null;
  const h = await sha256hex(token);
  const list = await storedUsers(env);
  const i = list.findIndex((u) => u.invite && u.invite.h === h);
  if (i < 0) return null;
  return { list, i, user: list[i], expired: list[i].invite.exp < Date.now() };
}
const inviteLink = (env, token) => (env.ALLOWED_ORIGIN || "") + "/admin/#invite=" + token;
const cleanName = (v) => String(v || "").replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, 60);
const validEmail = (v) => /^[^\s@<>"]{1,64}@[^\s@<>"]{1,190}\.[a-z]{2,}$/i.test(v);

// ── Per-IP failure limit (password guessing over many e-mails) ──
const ipOf = (request) => request.headers.get("cf-connecting-ip") || "?";
async function ipLocked(env, ip) {
  return env.LOGIN_LIMIT ? (Number(await env.LOGIN_LIMIT.get("ipfail:" + ip)) || 0) >= MAX_IP_FAILS : false;
}
async function ipFail(env, ip) {
  if (!env.LOGIN_LIMIT) return;
  const n = (Number(await env.LOGIN_LIMIT.get("ipfail:" + ip)) || 0) + 1;
  await env.LOGIN_LIMIT.put("ipfail:" + ip, String(n), { expirationTtl: LOCK_MINUTES * 60 });
}
// Same work for unknown e-mails as for real ones, so timing doesn't tell which e-mails exist
let dummyUser = null;
async function dummyCheck(password) {
  if (!dummyUser) dummyUser = await hashPassword("not-a-real-password-" + Math.random());
  await checkPassword(dummyUser, password);
}

// Who is signed in: a valid session cookie of a person who is STILL active with the same session version
async function currentUser(request, env) {
  const s = await readSession(request, env);
  if (!s) return null;
  const user = await findUser(env, String(s.e || ""));
  if (!isActive(user) || !user.hash || (user.sv || 0) !== (s.v || 0)) return null;
  return user;
}
const isMainOf = (env, user, stored) => !!user.fixed || (!secretUsers(env).length && mainEmail(stored) === user.email);

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith("/api/")) return json({ message: "not found" }, 404);
    const route = url.pathname.slice(5);
    const ip = ipOf(request);

    // CSRF: state-changing calls must come from the admin page itself
    if (request.method !== "GET" && request.method !== "HEAD") {
      if (request.headers.get("origin") !== env.ALLOWED_ORIGIN) return json({ message: "bad origin" }, 403);
    }

    // ── Public: who am I (the admin uses a JSON answer here to switch to this login) ──
    if (route === "me" && request.method === "GET") {
      const user = await currentUser(request, env);
      if (!user) return json({ session: false, login: "password" });
      const stored = await storedUsers(env);
      return json({ session: true, email: user.email, status: "active", role: normRole(user.role), main: isMainOf(env, user, stored), name: user.name || "" });
    }

    // ── Public: e-mail + password ──
    if (route === "login" && request.method === "POST") {
      const body = await readBody(request);
      const email = String(body.email || "").trim().toLowerCase().slice(0, 254);
      const password = String(body.password || "").slice(0, 200);
      if (!email || !password) return json({ message: "email and password required" }, 400);
      if ((await ipLocked(env, ip)) || (await isLocked(env, email))) {
        log("login_locked", { email, ip });
        return json({ message: "locked", minutes: LOCK_MINUTES }, 429);
      }
      const user = await findUser(env, email);
      const ok = isActive(user) && user.hash ? await checkPassword(user, password) : (await dummyCheck(password), false);
      if (!ok) {
        await noteFail(env, email);
        await ipFail(env, ip);
        log("login_fail", { email, ip, known: !!user });
        return json({ message: "wrong email or password" }, 401);
      }
      await clearFails(env, email);
      log("login_ok", { email, ip });
      return json({ ok: true, email }, 200, { "set-cookie": cookie(await makeSession(env, user), SESSION_HOURS * 3600) });
    }
    if (route === "logout" && request.method === "POST") {
      return json({ ok: true }, 200, { "set-cookie": cookie("", 0) });
    }

    // ── Public: invite link. GET shows whose invite it is, POST sets the password and signs in ──
    if (route === "invite") {
      if (!env.LOGIN_LIMIT) return json({ message: "off" }, 503);
      if (await ipLocked(env, ip)) return json({ message: "locked", minutes: LOCK_MINUTES }, 429);
      const body = request.method === "POST" ? await readBody(request) : {};
      const token = request.method === "POST" ? body.token : url.searchParams.get("t");
      const found = await findInvite(env, token);
      if (!found) {
        await ipFail(env, ip);
        return json({ message: "invite not found" }, 404);
      }
      if (found.expired) return json({ message: "invite expired" }, 410);
      const u = found.user;
      if (request.method === "GET") return json({ email: u.email, name: u.name || "", role: normRole(u.role), reset: u.status === "active" });
      if (request.method !== "POST") return json({ message: "not found" }, 404);
      const password = String(body.password || "");
      if (password.length < MIN_PASSWORD || password.length > 200) return json({ message: "password too short", min: MIN_PASSWORD }, 400);
      const name = cleanName(body.name) || u.name || "";
      const list = found.list;
      const next = { ...u, name, status: "active", sv: (u.sv || 0) + 1, joinedAt: u.joinedAt || new Date().toISOString(), ...(await hashPassword(password)) };
      delete next.invite;
      list[found.i] = next;
      await saveUsers(env, list);
      await clearFails(env, next.email);
      log("invite_accepted", { email: next.email, ip });
      return json({ ok: true, email: next.email }, 200, { "set-cookie": cookie(await makeSession(env, next), SESSION_HOURS * 3600) });
    }

    // ── Everything below needs a signed-in, still active team member ──
    const user = await currentUser(request, env);
    if (!user) return json({ message: "login required" }, 401, { "set-cookie": cookie("", 0) });
    const email = user.email;

    // Team: admins invite people, change roles, remove; the main admin can transfer the main role and then leave.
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
        await saveUsers(env, stored.filter((u) => u.email !== email));
        log("team_leave", { email });
        return json({ ok: true, left: true }, 200, { "set-cookie": cookie("", 0) });
      }
      if (normRole(user.role) !== "admin") return json({ message: "admins only" }, 403);
      if (request.method === "GET") {
        const all = [...secretUsers(env), ...stored.filter((u) => !secretUsers(env).some((o) => o.email === u.email))];
        return json({ users: all.map((u) => publicUser(u, main)), me: email });
      }
      if (request.method !== "POST") return json({ message: "not found" }, 404);
      const action = String(body.action || "");
      const target = String(body.email || "").trim().toLowerCase();
      const list = stored;
      const stamp = { decidedAt: new Date().toISOString(), decidedBy: email };

      // New invite: the only way into the admin
      if (action === "invite") {
        if (!validEmail(target)) return json({ message: "bad email" }, 400);
        const role = String(body.role || "editor");
        if (!ROLES.includes(role)) return json({ message: "bad role" }, 400);
        if (secretUsers(env).some((u) => u.email === target) || list.some((u) => u.email === target)) return json({ message: "already in the team or invited" }, 409);
        if (list.filter((u) => u.status === "invited").length >= MAX_INVITES) return json({ message: "too many open invites" }, 429);
        const { token, invite } = await newInvite();
        list.push({ email: target, name: cleanName(body.name), role, status: "invited", invite, createdAt: new Date().toISOString(), invitedBy: email });
        await saveUsers(env, list);
        log("team_invite", { by: email, email: target, role });
        return json({ ok: true, link: inviteLink(env, token), expires: invite.exp }, 201);
      }

      if (secretUsers(env).some((u) => u.email === target)) return json({ message: "main admin from server settings can't be changed here" }, 400);
      const i = list.findIndex((u) => u.email === target);
      if (i < 0) return json({ message: "not found" }, 404);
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

      if (action === "reinvite") {
        // New link for an invite that expired or got lost, or a password reset for a team member.
        // A reset logs the person out everywhere at once; the old password stops working.
        const { token, invite } = await newInvite();
        const reset = list[i].status === "active";
        const next = { ...list[i], invite, ...stamp };
        if (reset) {
          next.sv = (next.sv || 0) + 1;
          delete next.salt; delete next.hash; delete next.iter;
        } else next.status = "invited";
        list[i] = next;
        await saveUsers(env, list);
        log("team_reinvite", { by: email, email: target, reset });
        return json({ ok: true, link: inviteLink(env, token), expires: invite.exp, reset });
      }
      if (action === "role") {
        const role = String(body.role || "");
        if (!ROLES.includes(role)) return json({ message: "bad role" }, 400);
        list[i] = { ...list[i], role };
      } else if (action === "remove") list.splice(i, 1);
      else return json({ message: "bad action" }, 400);
      // never leave the team without an admin
      if (!mainEmail(list) && !secretUsers(env).length) return json({ message: "at least one admin must stay" }, 409);
      await saveUsers(env, list);
      log("team_" + action, { by: email, email: target });
      return json({ ok: true });
    }

    if (route.startsWith("github/")) return githubProxy(request, env, route.slice(7), email);
    // Future: route.startsWith("crm/"), "calendar/", "booking/", "social/" — same checks, keys in env secrets.
    return json({ message: "not found" }, 404);
  },
};
