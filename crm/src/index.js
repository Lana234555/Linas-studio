// Lina's Studio CRM — Cloudflare Worker (API + cron jobs).
import { verifyAccessJwt } from './auth.js';
import { checkBooking, SUBJECTS, KINDS } from '../public/shared/booking.js';
import { computeSlots, hotWindows, seriesOccurrences } from '../public/shared/slots.js';
import { localParts, localToIso, addDays, humanDateTime, calendarLinks } from '../public/shared/time.js';
import { send, bestChannel, channelsStatus, SendError } from './channels.js';
import { telegramWebhook, instagramWebhook, verifyTelegramInitData } from './hooks.js';
import { analyzeConversation, improveText } from './ai.js';
import { syncSheet } from './sheets.js';

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
const fail = (status, error) => json({ error }, status);
const nowIso = () => new Date().toISOString();

// ---------- field allow-lists (only these columns can be written) ----------
const LEAD_FIELDS = ['name', 'phone', 'email', 'contact_pref', 'subject', 'format_pref', 'message', 'source',
  'status', 'assigned_to', 'next_action_at', 'lost_reason', 'client_id'];
const CLIENT_FIELDS = ['name', 'phone', 'email', 'telegram', 'instagram', 'birthday', 'tags', 'language', 'source', 'notes'];
const EVENT_FIELDS = ['title', 'kind', 'starts_at', 'ends_at', 'client_id', 'lead_id', 'teacher_id',
  'hall_id', 'subject', 'format', 'price', 'notes', 'status'];
const HALL_FIELDS = ['name', 'sqm', 'capacity', 'equipment', 'features', 'price_hour', 'color', 'sort', 'active'];
const TEACHER_FIELDS = ['name', 'subjects', 'online', 'offline', 'email', 'phone', 'color', 'photo', 'work_hours', 'sort', 'active'];
const SERIES_FIELDS = ['client_id', 'teacher_id', 'hall_id', 'kind', 'subject', 'format', 'weekday', 'start_time', 'duration',
  'starts_on', 'ends_on', 'price', 'active', 'notes'];
const SETTING_KEYS = ['reminder_hours', 'booking_days_ahead', 'booking_min_lead_minutes', 'series_weeks_ahead',
  'sheet_id', 'sheet_export_tab', 'sheet_import_tab'];
const SERIES_SELECT = `SELECT s.*, c.name AS client_name, t.name AS teacher_name, t.color AS teacher_color, h.name AS hall_name
  FROM series s LEFT JOIN clients c ON c.id = s.client_id LEFT JOIN teachers t ON t.id = s.teacher_id LEFT JOIN halls h ON h.id = s.hall_id`;
const EVENT_SELECT = `SELECT e.*, c.name AS client_name, t.name AS teacher_name, t.color AS teacher_color, h.name AS hall_name
  FROM events e LEFT JOIN clients c ON c.id = e.client_id LEFT JOIN teachers t ON t.id = e.teacher_id
  LEFT JOIN halls h ON h.id = e.hall_id`;
const REMINDER_FIELDS = ['title', 'due_at', 'lead_id', 'client_id', 'event_id', 'assigned_to', 'status'];
const TEMPLATE_FIELDS = ['name', 'channel', 'body', 'active'];
const USER_FIELDS = ['name', 'role', 'active'];

const LEAD_STATUSES = ['new', 'in_progress', 'trial', 'won', 'lost'];

function pick(body, fields) {
  const out = {};
  for (const f of fields) if (body && Object.prototype.hasOwnProperty.call(body, f)) {
    let v = body[f];
    if (typeof v === 'string') v = v.trim().slice(0, 5000);
    if (v === '') v = null;
    out[f] = v;
  }
  return out;
}

function isIso(v) { return typeof v === 'string' && !Number.isNaN(Date.parse(v)); }

async function insert(db, table, data) {
  const cols = Object.keys(data);
  const sql = `INSERT INTO ${table} (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')}) RETURNING *`;
  return db.prepare(sql).bind(...cols.map((c) => data[c])).first();
}

async function update(db, table, id, data, touch = false) {
  const cols = Object.keys(data);
  if (touch) { data.updated_at = nowIso(); cols.push('updated_at'); }
  if (!cols.length) return db.prepare(`SELECT * FROM ${table} WHERE id = ?`).bind(id).first();
  const sql = `UPDATE ${table} SET ${cols.map((c) => `${c} = ?`).join(', ')} WHERE id = ? RETURNING *`;
  return db.prepare(sql).bind(...cols.map((c) => data[c]), id).first();
}

async function log(db, actor, action, entity, entityId, details) {
  await db.prepare('INSERT INTO activity (actor, action, entity, entity_id, details) VALUES (?,?,?,?,?)')
    .bind(actor, action, entity, entityId ?? null, details ? JSON.stringify(details) : null).run();
}

async function readJson(request) {
  try { return await request.json(); } catch { return null; }
}

// ---------- authentication ----------
async function authenticate(request, env) {
  const url = new URL(request.url);
  let email;
  const isLocal = url.hostname === 'localhost' || url.hostname === '127.0.0.1';
  if (env.DEV_AUTH_EMAIL && isLocal) {
    email = env.DEV_AUTH_EMAIL; // local development only
  } else {
    const token = request.headers.get('cf-access-jwt-assertion');
    try {
      const payload = await verifyAccessJwt(token, { teamDomain: env.ACCESS_TEAM_DOMAIN, aud: env.ACCESS_AUD });
      email = payload.email;
    } catch {
      return null;
    }
  }
  email = String(email).toLowerCase();
  let user = await env.DB.prepare('SELECT * FROM users WHERE email = ?').bind(email).first();
  const admins = String(env.ADMIN_EMAILS || '').toLowerCase().split(',').map((s) => s.trim()).filter(Boolean);
  if (!user && (admins.includes(email) || (env.DEV_AUTH_EMAIL && isLocal))) {
    user = await insert(env.DB, 'users', { email, name: email.split('@')[0], role: 'admin' });
  }
  if (!user || !user.active) return { email, denied: true };
  return user;
}

// ---------- template rendering ----------
function fmtDate(iso, tz) {
  const d = new Date(iso);
  return {
    date: new Intl.DateTimeFormat('ru-RU', { timeZone: tz, day: 'numeric', month: 'long' }).format(d),
    time: new Intl.DateTimeFormat('ru-RU', { timeZone: tz, hour: '2-digit', minute: '2-digit' }).format(d),
  };
}
export function renderTemplate(body, vars) {
  return body.replace(/\{(\w+)\}/g, (m, k) => (vars[k] ?? m));
}

// ---------- public lead form (from linasmusicgroup.org) ----------
async function sha256Hex(s) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function corsHeaders(request, env) {
  const origin = request.headers.get('origin');
  const allowed = String(env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim());
  if (origin && allowed.includes(origin)) {
    return { 'access-control-allow-origin': origin, 'access-control-allow-methods': 'POST',
      'access-control-allow-headers': 'content-type', vary: 'origin' };
  }
  return null;
}

async function publicLead(request, env) {
  const cors = corsHeaders(request, env);
  if (request.method === 'OPTIONS') return new Response(null, { status: cors ? 204 : 403, headers: cors || {} });
  if (!cors) return fail(403, 'origin not allowed');
  const withCors = (res) => { for (const [k, v] of Object.entries(cors)) res.headers.set(k, v); return res; };

  const body = await readJson(request);
  if (!body) return withCors(fail(400, 'bad json'));
  if (body.website) return withCors(json({ ok: true })); // honeypot: bots fill hidden field

  const ip = request.headers.get('cf-connecting-ip') || '';
  if (env.TURNSTILE_SECRET) {
    const form = new FormData();
    form.append('secret', env.TURNSTILE_SECRET);
    form.append('response', String(body.turnstileToken || ''));
    if (ip) form.append('remoteip', ip);
    const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: form });
    const out = await r.json().catch(() => ({}));
    if (!out.success) return withCors(fail(403, 'captcha failed'));
  }

  const data = pick(body, ['name', 'phone', 'email', 'contact_pref', 'subject', 'format_pref', 'message']);
  if (!data.name || (!data.phone && !data.email && !data.contact_pref)) {
    return withCors(fail(400, 'name and contact required'));
  }
  for (const k of Object.keys(data)) if (typeof data[k] === 'string') data[k] = data[k].slice(0, 1000);

  const ipHash = ip ? await sha256Hex(ip + (env.ACCESS_AUD || 'salt')) : null;
  if (ipHash) {
    const since = new Date(Date.now() - 3600_000).toISOString();
    const { n } = await env.DB.prepare('SELECT COUNT(*) AS n FROM leads WHERE ip_hash = ? AND created_at > ?')
      .bind(ipHash, since).first();
    if (n >= 5) return withCors(fail(429, 'too many requests'));
  }
  const lead = await insert(env.DB, 'leads', { ...data, source: 'site', ip_hash: ipHash });
  await log(env.DB, 'site', 'lead.create', 'lead', lead.id);
  return withCors(json({ ok: true }, 201));
}

// ---------- bookings ----------
async function bookingContext(db, ev) {
  const [halls, teachers, events] = await Promise.all([
    db.prepare('SELECT * FROM halls WHERE active = 1 ORDER BY sort, id').all(),
    db.prepare('SELECT * FROM teachers WHERE active = 1 ORDER BY sort, id').all(),
    db.prepare("SELECT * FROM events WHERE status != 'cancelled' AND starts_at < ? AND ends_at > ?")
      .bind(ev.ends_at || '', ev.starts_at || '').all(),
  ]);
  return { halls: halls.results, teachers: teachers.results, events: events.results };
}

function normalizeBooking(ev) {
  for (const k of ['teacher_id', 'hall_id', 'client_id', 'lead_id', 'price']) if (ev[k] != null) ev[k] = Number(ev[k]) || null;
  if (ev.kind === 'hall') { ev.teacher_id = null; ev.subject = null; ev.format = 'offline'; }
  if (ev.format === 'online') ev.hall_id = null;
  return ev;
}

async function bookingTitle(db, ev) {
  if (ev.title) return ev.title;
  const client = ev.client_id ? await db.prepare('SELECT name FROM clients WHERE id = ?').bind(ev.client_id).first() : null;
  const what = ev.kind === 'hall' ? KINDS.hall : (ev.kind === 'trial' ? 'Пробний · ' : '') + (SUBJECTS[ev.subject] || '');
  return [what, client?.name].filter(Boolean).join(' · ');
}

// ---------- settings ----------
async function getSettings(db) {
  const rows = (await db.prepare('SELECT key, value FROM settings').all()).results;
  return Object.fromEntries(rows.map((r) => [r.key, r.value]));
}
async function setSetting(db, key, value) {
  await db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value')
    .bind(key, value == null ? null : String(value)).run();
}
const num = (v, d) => (Number.isFinite(Number(v)) && v !== '' && v != null ? Number(v) : d);

const randomToken = () => [...crypto.getRandomValues(new Uint8Array(18))].map((b) => b.toString(16).padStart(2, '0')).join('');
const phoneKey = (p) => String(p || '').replace(/\D/g, '').slice(-9);

async function findClientByPhone(db, phone) {
  const k = phoneKey(phone);
  if (k.length < 7) return null;
  const rows = (await db.prepare("SELECT * FROM clients WHERE phone IS NOT NULL AND phone != ''").all()).results;
  return rows.find((c) => phoneKey(c.phone) === k) || null;
}

async function lastInstagramIn(db, clientId) {
  const r = await db.prepare("SELECT created_at FROM messages WHERE client_id = ? AND channel = 'instagram' AND direction = 'in' ORDER BY id DESC LIMIT 1")
    .bind(clientId).first();
  return r?.created_at || null;
}

/** Variables for message templates about one booking. */
async function eventVars(db, e, env) {
  const tz = env.TIMEZONE || 'Europe/Warsaw';
  const row = await db.prepare(`SELECT e.*, c.name AS client_name, c.language, t.name AS teacher_name, h.name AS hall_name FROM events e
    LEFT JOIN clients c ON c.id = e.client_id LEFT JOIN teachers t ON t.id = e.teacher_id LEFT JOIN halls h ON h.id = e.hall_id WHERE e.id = ?`).bind(e.id).first();
  const { date, time } = humanDateTime(row.starts_at, tz, 'ru');
  // what the client reads (in Russian, like the site): "урок вокала", not the internal title with the client's name
  const SUBJ_CLIENT = { vocal: 'вокала', piano: 'фортепиано', drums: 'барабанов', guitar: 'гитары' };
  const clientTitle = row.kind === 'hall' ? 'аренда зала' : `${row.kind === 'trial' ? 'пробный урок' : 'урок'} ${SUBJ_CLIENT[row.subject] || ''}`.trim();
  const place = row.format === 'online' ? 'онлайн' : `зал ${row.hall_name || ''}`.trim();
  const cal = calendarLinks({ title: `Lina's Music Studio · ${clientTitle}`, starts_at: row.starts_at, ends_at: row.ends_at,
    details: [row.teacher_name, place].filter(Boolean).join(', '), location: row.format === 'online' ? 'Онлайн' : "Lina's Music Studio" });
  return { name: row.client_name || '', title: clientTitle, date, time, teacher: row.teacher_name || '', place,
    subject: SUBJECTS[row.subject] || '', calendar: cal.google, row };
}

/** Put a message for a client into the outbox (sent by the cron job within 5 minutes). */
async function queueForClient(db, env, { clientId, eventId = null, templateKey = null, body, sendAfter = nowIso(), broadcastId = null }) {
  const client = await db.prepare('SELECT * FROM clients WHERE id = ?').bind(clientId).first();
  if (!client) return null;
  const ch = bestChannel(client, env, Date.now(), await lastInstagramIn(db, clientId));
  const r = await db.prepare(`INSERT INTO outbox (channel, to_address, client_id, event_id, template_key, body, send_after, broadcast_id)
    VALUES (?,?,?,?,?,?,?,?) ON CONFLICT (event_id, template_key) DO NOTHING RETURNING *`)
    .bind(ch.channel, ch.to, clientId, eventId, templateKey, body, sendAfter, broadcastId).first();
  return r;
}

async function queueTemplate(db, env, key, e) {
  if (!e.client_id) return null;
  const tpl = await db.prepare('SELECT * FROM templates WHERE key = ? AND active = 1').bind(key).first();
  if (!tpl) return null;
  const vars = await eventVars(db, e, env);
  return queueForClient(db, env, { clientId: e.client_id, eventId: e.id, templateKey: key, body: renderTemplate(tpl.body, vars) });
}

async function staffReminder(db, { title, autoKey, leadId = null, clientId = null, eventId = null, due = nowIso() }) {
  await db.prepare(`INSERT INTO reminders (title, due_at, lead_id, client_id, event_id, auto_key, created_by)
    VALUES (?,?,?,?,?,?, 'system') ON CONFLICT (auto_key) DO NOTHING`).bind(title, due, leadId, clientId, eventId, autoKey).run();
}

/** Send one message to a client right now and save it in the chat. */
async function sendToClient(env, client, channel, text, extra = {}) {
  const db = env.DB;
  let to = null;
  if (channel === 'telegram') to = client.telegram_id;
  if (channel === 'instagram') to = client.instagram_id;
  let status = 'sent';
  let error = null;
  let externalId = null;
  if (channel === 'telegram' || channel === 'instagram') {
    try { externalId = await send(env, channel, to, text); } catch (err) { status = 'failed'; error = err.message; }
  } else {
    status = 'manual'; // sent by hand (phone, WhatsApp…) and only logged here
  }
  const msg = await insert(db, 'messages', { client_id: client.id, direction: 'out', channel, body: text, status,
    external_id: externalId ? `${to}:${externalId}` : null, ai: extra.ai ? 1 : 0, author_email: extra.author || 'system' });
  return { ...msg, error };
}

// ---------- regular students (series) ----------
function normalizeSeries(d) {
  for (const k of ['client_id', 'teacher_id', 'hall_id', 'weekday', 'duration', 'price']) if (d[k] != null) d[k] = Number(d[k]);
  if (d.active != null) d.active = d.active ? 1 : 0;
  if (d.kind === 'hall') { d.teacher_id = null; d.subject = null; d.format = 'offline'; }
  if (d.format === 'online') d.hall_id = null;
  return d;
}
function validateSeries(d) {
  if (!d.client_id) return 'Оберіть учня';
  if (!(Number(d.weekday) >= 0 && Number(d.weekday) <= 6)) return 'Оберіть день тижня';
  if (!/^\d{2}:\d{2}$/.test(d.start_time || '')) return 'Вкажіть час (ГГ:ХХ)';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.starts_on || '')) return 'Вкажіть, з якої дати';
  if (d.ends_on && !/^\d{4}-\d{2}-\d{2}$/.test(d.ends_on)) return 'Неправильна дата завершення';
  if ((d.kind || 'lesson') !== 'hall' && (!d.teacher_id || !d.subject)) return 'Оберіть викладача й предмет';
  return null;
}

async function generateSeries(env, s, now = new Date()) {
  const db = env.DB;
  const tz = env.TIMEZONE || 'Europe/Warsaw';
  const st = await getSettings(db);
  const today = localParts(now, tz).date;
  const occ = seriesOccurrences(s, today, addDays(today, 7 * num(st.series_weeks_ahead, 8)), tz)
    .filter((o) => Date.parse(o.starts_at) > now.getTime());
  const stats = { created: 0, conflicts: 0 };
  const client = await db.prepare('SELECT name FROM clients WHERE id = ?').bind(s.client_id).first();
  for (const o of occ) {
    const exists = await db.prepare('SELECT id FROM events WHERE series_id = ? AND starts_at = ?').bind(s.id, o.starts_at).first();
    if (exists) continue; // already made (or cancelled for this week on purpose)
    const ev = normalizeBooking({ kind: s.kind || 'lesson', teacher_id: s.teacher_id, hall_id: s.hall_id, subject: s.subject,
      format: s.format, starts_at: o.starts_at, ends_at: o.ends_at, client_id: s.client_id, price: s.price });
    const ctx = await bookingContext(db, ev);
    let check = checkBooking(ev, ctx);
    if (!check.ok && ev.format === 'offline' && !check.teacherBusy && check.freeHalls.length) {
      ev.hall_id = check.freeHalls[0]; // usual hall is busy this week → another suitable hall
      check = checkBooking(ev, ctx);
    }
    if (!check.ok) {
      stats.conflicts++;
      await staffReminder(db, { title: `Постійний учень ${client?.name || ''}: ${o.date} ${s.start_time} — ${check.errors.join('. ')}${check.suggestOnline ? ' (можна онлайн)' : ''}`,
        autoKey: `series-${s.id}-${o.starts_at}`, clientId: s.client_id });
      continue;
    }
    ev.title = await bookingTitle(db, ev);
    await insert(db, 'events', { ...ev, series_id: s.id, source: 'series', status: 'scheduled', created_by: 'series', notes: s.notes });
    stats.created++;
  }
  return stats;
}

/** Remove future lessons of a series that were not touched yet (before regenerating after an edit). */
async function clearFutureSeries(db, seriesId, now = new Date()) {
  const ids = (await db.prepare("SELECT id FROM events WHERE series_id = ? AND starts_at > ? AND status IN ('scheduled','pending')")
    .bind(seriesId, now.toISOString()).all()).results.map((r) => r.id);
  for (const id of ids) {
    await db.batch([
      db.prepare('DELETE FROM outbox WHERE event_id = ?').bind(id),
      db.prepare('UPDATE reminders SET event_id = NULL WHERE event_id = ?').bind(id),
      db.prepare('DELETE FROM events WHERE id = ?').bind(id),
    ]);
  }
  return ids.length;
}

// ---------- hot windows ----------
async function getHotWindows(db, now = new Date()) {
  const to = new Date(now.getTime() + 14 * 86400_000).toISOString();
  const [cancelled, halls, teachers, events] = await Promise.all([
    db.prepare("SELECT * FROM events WHERE status = 'cancelled' AND kind IN ('lesson','trial') AND starts_at > ? AND starts_at < ?").bind(now.toISOString(), to).all(),
    db.prepare('SELECT * FROM halls WHERE active = 1').all(),
    db.prepare('SELECT * FROM teachers WHERE active = 1').all(),
    db.prepare("SELECT * FROM events WHERE status != 'cancelled' AND ends_at > ? AND starts_at < ?").bind(now.toISOString(), to).all(),
  ]);
  const hw = hotWindows(cancelled.results, { halls: halls.results, teachers: teachers.results, events: events.results }, now);
  const hallName = Object.fromEntries(halls.results.map((h) => [h.id, h.name]));
  return hw.map((w) => ({ ...w, hall_name: hallName[w.hall_id] || null }));
}

// ---------- broadcasts ----------
async function audienceClients(db, a = {}) {
  let sql = 'SELECT c.* FROM clients c WHERE 1=1';
  const args = [];
  if (a.source) { sql += ' AND c.source = ?'; args.push(a.source); }
  if (a.tag) { sql += " AND (',' || REPLACE(COALESCE(c.tags,''), ', ', ',') || ',') LIKE ?"; args.push(`%,${a.tag},%`); }
  if (a.subject) { sql += " AND EXISTS (SELECT 1 FROM events e WHERE e.client_id = c.id AND e.subject = ? AND e.status != 'cancelled')"; args.push(a.subject); }
  if (a.teacher_id) { sql += " AND EXISTS (SELECT 1 FROM events e WHERE e.client_id = c.id AND e.teacher_id = ? AND e.status != 'cancelled')"; args.push(Number(a.teacher_id)); }
  if (a.active_days) {
    sql += " AND EXISTS (SELECT 1 FROM events e WHERE e.client_id = c.id AND e.status != 'cancelled' AND e.starts_at > ?)";
    args.push(new Date(Date.now() - Number(a.active_days) * 86400_000).toISOString());
  }
  if (a.regular) sql += ' AND EXISTS (SELECT 1 FROM series s WHERE s.client_id = c.id AND s.active = 1)';
  if (Array.isArray(a.client_ids) && a.client_ids.length) {
    sql += ` AND c.id IN (${a.client_ids.map(() => '?').join(',')})`; args.push(...a.client_ids.map(Number));
  }
  return (await db.prepare(`${sql} ORDER BY c.name LIMIT 5000`).bind(...args).all()).results;
}

async function audiencePreview(db, env, audience) {
  const clients = await audienceClients(db, audience);
  const out = { total: clients.length, telegram: 0, instagram: 0, manual: 0, sample: [] };
  for (const c of clients) {
    const ch = bestChannel(c, env, Date.now(), c.instagram_id ? await lastInstagramIn(db, c.id) : null);
    out[ch.channel]++;
    if (out.sample.length < 12) out.sample.push({ id: c.id, name: c.name, channel: ch.channel });
  }
  return out;
}

// ---------- public booking (site, Telegram Mini App, Instagram link) ----------
function publicCors(request, env, url) {
  const origin = request.headers.get('origin');
  if (!origin || origin === url.origin) return {};
  const allowed = String(env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim());
  if (allowed.includes(origin)) {
    return { 'access-control-allow-origin': origin, 'access-control-allow-methods': 'GET, POST',
      'access-control-allow-headers': 'content-type', vary: 'origin' };
  }
  return null;
}

async function verifyTurnstile(env, token, ip) {
  if (!env.TURNSTILE_SECRET) return true;
  const form = new FormData();
  form.append('secret', env.TURNSTILE_SECRET);
  form.append('response', String(token || ''));
  if (ip) form.append('remoteip', ip);
  const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: form });
  const out = await r.json().catch(() => ({}));
  return !!out.success;
}

async function publicBooking(request, env, path) {
  const url = new URL(request.url);
  const cors = publicCors(request, env, url);
  if (request.method === 'OPTIONS') return new Response(null, { status: cors ? 204 : 403, headers: cors || {} });
  if (!cors) return fail(403, 'origin not allowed');
  const withCors = (res) => { for (const [k, v] of Object.entries(cors)) res.headers.set(k, v); return res; };
  const db = env.DB;
  const tz = env.TIMEZONE || 'Europe/Warsaw';
  const st = await getSettings(db);
  const daysAhead = num(st.booking_days_ahead, 21);
  const minLead = num(st.booking_min_lead_minutes, 120);

  if (path === '/api/public/options' && request.method === 'GET') {
    const teachers = (await db.prepare('SELECT id, name, subjects, online, offline, color, photo FROM teachers WHERE active = 1 ORDER BY sort, id').all()).results;
    const today = localParts(new Date(), tz).date;
    return withCors(json({ teachers, subjects: SUBJECTS, today, lastDay: addDays(today, daysAhead), timezone: tz }));
  }

  if (path === '/api/public/slots' && request.method === 'GET') {
    const date = url.searchParams.get('date') || '';
    const today = localParts(new Date(), tz).date;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date < today || date > addDays(today, daysAhead)) return withCors(fail(400, 'Оберіть дату'));
    const from = new Date(Date.parse(`${date}T00:00:00Z`) - 86400_000).toISOString();
    const to = new Date(Date.parse(`${date}T00:00:00Z`) + 2 * 86400_000).toISOString();
    const ctx = await bookingContext(db, { starts_at: from, ends_at: to });
    const slots = computeSlots({ date, teacher_id: url.searchParams.get('teacher_id'), subject: url.searchParams.get('subject'),
      duration: 60, tz, minLeadMinutes: minLead }, ctx);
    // the client only sees time + offline/online, never who else is booked
    return withCors(json(slots.map(({ time, starts_at, ends_at, offline, online }) => ({ time, starts_at, ends_at, offline, online }))));
  }

  if (path === '/api/public/ics' && request.method === 'GET') {
    const t = url.searchParams.get('t') || '';
    const e = t.length >= 20 ? await db.prepare('SELECT id FROM events WHERE public_token = ?').bind(t).first() : null;
    if (!e) return fail(404, 'not found');
    const v = await eventVars(db, e, env);
    const { ics } = calendarLinks({ title: `Lina's Music Studio · ${v.title}`, starts_at: v.row.starts_at, ends_at: v.row.ends_at,
      details: [v.teacher, v.place].filter(Boolean).join(', '), location: v.row.format === 'online' ? 'Онлайн' : "Lina's Music Studio" });
    return new Response(ics, { headers: { 'content-type': 'text/calendar; charset=utf-8', 'content-disposition': 'attachment; filename="lina-studio.ics"' } });
  }

  if (path === '/api/public/book' && request.method === 'POST') {
    if (!(request.headers.get('content-type') || '').includes('application/json')) return withCors(fail(415, 'json only'));
    const body = await readJson(request);
    if (!body) return withCors(fail(400, 'bad json'));
    if (body.website) return withCors(json({ ok: true })); // honeypot
    const ip = request.headers.get('cf-connecting-ip') || '';
    const tgUser = body.tgInitData ? await verifyTelegramInitData(body.tgInitData, env.TELEGRAM_BOT_TOKEN) : null;
    if (!tgUser && !(await verifyTurnstile(env, body.turnstileToken, ip))) return withCors(fail(403, 'Підтвердіть, що ви не робот'));

    const name = String(body.name || '').trim().slice(0, 120);
    const phone = String(body.phone || '').trim().slice(0, 40);
    const instagram = String(body.instagram || '').trim().replace(/^@?/, '@').slice(0, 60);
    if (!name || (!phone && !tgUser)) return withCors(fail(400, 'Вкажіть ім\'я та телефон'));
    const src = ['site', 'telegram', 'instagram'].includes(body.src) ? body.src : 'site';

    const who = tgUser ? `tg:${tgUser.id}` : `ip:${ip ? await sha256Hex(ip + (env.ACCESS_AUD || 'salt')) : 'none'}`;
    const since = new Date(Date.now() - 3600_000).toISOString();
    const { n } = await db.prepare("SELECT COUNT(*) AS n FROM events WHERE created_by = ? AND created_at > ?").bind(`public:${who}`, since).first();
    if (n >= 3) return withCors(fail(429, 'Забагато записів. Напишіть нам, будь ласка.'));

    // The chosen hour must still be offered (teacher hours, lead time, free hall / online)
    const starts_at = String(body.starts_at || '');
    const date = isIso(starts_at) ? localParts(starts_at, tz).date : '';
    const today = localParts(new Date(), tz).date;
    if (!date || date < today || date > addDays(today, daysAhead)) return withCors(fail(400, 'Оберіть дату'));
    const subject = String(body.subject || '');
    const ctx = await bookingContext(db, { starts_at: new Date(Date.parse(starts_at) - 86400_000).toISOString(), ends_at: new Date(Date.parse(starts_at) + 86400_000).toISOString() });
    const slot = computeSlots({ date, teacher_id: body.teacher_id, subject, duration: 60, tz, minLeadMinutes: minLead }, ctx)
      .find((s) => s.starts_at === new Date(starts_at).toISOString());
    const format = body.format === 'online' ? 'online' : 'offline';
    if (!slot || !slot[format]) return withCors(json({ error: 'Цей час щойно зайняли. Оберіть, будь ласка, інший.' }, 409));

    // Client card: by Telegram id, then by phone, else new
    let client = tgUser ? await db.prepare('SELECT * FROM clients WHERE telegram_id = ?').bind(String(tgUser.id)).first() : null;
    if (!client && phone) client = await findClientByPhone(db, phone);
    if (!client) {
      client = await insert(db, 'clients', { name, phone: phone || null, source: src,
        telegram_id: tgUser ? String(tgUser.id) : null, telegram: tgUser?.username ? `@${tgUser.username}` : null,
        instagram: instagram.length > 1 ? instagram : null, language: ['ru', 'uk', 'pl', 'en'].includes(body.lang) ? body.lang : 'ru' });
    } else {
      const fill = {};
      if (!client.phone && phone) fill.phone = phone;
      if (tgUser && !client.telegram_id) { fill.telegram_id = String(tgUser.id); if (tgUser.username && !client.telegram) fill.telegram = `@${tgUser.username}`; }
      if (!client.instagram && instagram.length > 1) fill.instagram = instagram;
      if (Object.keys(fill).length) client = await update(db, 'clients', client.id, fill, true);
    }
    const kind = body.trial ? 'trial' : 'lesson';
    const ev = normalizeBooking({ kind, teacher_id: Number(body.teacher_id), subject, format, hall_id: format === 'offline' ? slot.hall_id : null,
      starts_at: slot.starts_at, ends_at: slot.ends_at, client_id: client.id });
    const check = checkBooking(ev, await bookingContext(db, ev));
    if (!check.ok) return withCors(json({ error: 'Цей час щойно зайняли. Оберіть, будь ласка, інший.' }, 409));
    ev.title = await bookingTitle(db, ev);
    const note = String(body.comment || '').trim().slice(0, 1000);
    const lead = await insert(db, 'leads', { client_id: client.id, name, phone: phone || null, contact_pref: client.telegram || instagram || null,
      subject, format_pref: format, message: `Самозапис: ${ev.title}${note ? `\n${note}` : ''}`, source: src, status: 'trial' });
    const e = await insert(db, 'events', { ...ev, lead_id: lead.id, notes: note || null, status: 'pending', source: `public:${src}`,
      public_token: randomToken(), created_by: `public:${who}` });
    const v = await eventVars(db, e, env);
    await staffReminder(db, { title: `Підтвердити запис: ${client.name}, ${v.date} ${v.time}, ${v.teacher} (${v.place})`,
      autoKey: `confirm-${e.id}`, clientId: client.id, eventId: e.id, leadId: lead.id });
    await db.prepare('UPDATE clients SET last_message_at = ?, unread = unread + 1 WHERE id = ?').bind(nowIso(), client.id).run();
    await insert(db, 'messages', { client_id: client.id, direction: 'note', channel: src,
      body: `📅 Клієнт сам записався: ${ev.title}, ${v.date} о ${v.time}, ${v.place}. Чекає підтвердження.`, author_email: 'system' });
    await queueTemplate(db, env, 'booking_received', e);
    await log(db, `public:${src}`, 'event.public_book', 'event', e.id);
    const cal = calendarLinks({ title: `Lina's Music Studio · ${v.title}`, starts_at: e.starts_at, ends_at: e.ends_at,
      details: [v.teacher, v.place].filter(Boolean).join(', '), location: format === 'online' ? 'Онлайн' : "Lina's Music Studio" });
    return withCors(json({ ok: true, booking: { title: v.title[0].toUpperCase() + v.title.slice(1), starts_at: e.starts_at, ends_at: e.ends_at, format, teacher: v.teacher,
      place: v.place, date: v.date, time: v.time }, calendar: { google: cal.google, ics: `${url.origin}/api/public/ics?t=${e.public_token}` } }, 201));
  }
  return withCors(fail(404, 'not found'));
}

// ---------- API ----------
async function api(request, env, user, path) {
  const db = env.DB;
  const m = request.method;
  const url = new URL(request.url);
  const q = url.searchParams;
  let match;

  if (path === '/api/me' && m === 'GET') return json(user);

  if (path === '/api/dashboard' && m === 'GET') {
    const now = new Date();
    const dayEnd = new Date(now.getTime() + 24 * 3600_000).toISOString();
    const tz = env.TIMEZONE || 'Europe/Warsaw';
    const tomorrow = addDays(localParts(now, tz).date, 1);
    const tFrom = localToIso(tomorrow, '00:00', tz);
    const tTo = localToIso(addDays(tomorrow, 1), '00:00', tz);
    const [newLeads, dueRem, todayEvents, outboxQueued, tomorrowRows, pending, unread, hot, st] = await Promise.all([
      db.prepare("SELECT * FROM leads WHERE status = 'new' ORDER BY created_at DESC LIMIT 50").all(),
      db.prepare("SELECT * FROM reminders WHERE status = 'pending' AND due_at <= ? ORDER BY due_at LIMIT 50")
        .bind(dayEnd).all(),
      db.prepare(`${EVENT_SELECT} WHERE e.status != 'cancelled' AND e.starts_at >= ? AND e.starts_at < ? ORDER BY e.starts_at`)
        .bind(now.toISOString(), dayEnd).all(),
      db.prepare("SELECT COUNT(*) AS n FROM outbox WHERE status = 'queued'").first(),
      db.prepare(`SELECT e.id, e.title, e.starts_at, c.name AS client_name, o.status AS reminder_status, o.channel AS reminder_channel, o.error AS reminder_error
        FROM events e JOIN clients c ON c.id = e.client_id
        LEFT JOIN outbox o ON o.event_id = e.id AND o.template_key = 'lesson_reminder'
        WHERE e.status = 'scheduled' AND e.kind != 'block' AND e.starts_at >= ? AND e.starts_at < ? ORDER BY e.starts_at`).bind(tFrom, tTo).all(),
      db.prepare(`${EVENT_SELECT} WHERE e.status = 'pending' ORDER BY e.starts_at LIMIT 50`).all(),
      db.prepare('SELECT COUNT(*) AS n FROM clients WHERE unread > 0').first(),
      getHotWindows(db, now),
      getSettings(db),
    ]);
    const rows = tomorrowRows.results;
    const remindersTomorrow = { total: rows.length, sent: rows.filter((r) => r.reminder_status === 'sent').length,
      queued: rows.filter((r) => r.reminder_status === 'queued' || !r.reminder_status).length,
      problems: rows.filter((r) => ['failed', 'manual'].includes(r.reminder_status)).length, rows };
    const cronAgeMin = st.cron_last_run ? Math.round((now - Date.parse(st.cron_last_run)) / 60000) : null;
    return json({ newLeads: newLeads.results, reminders: dueRem.results, events: todayEvents.results, outboxQueued: outboxQueued.n,
      remindersTomorrow, pending: pending.results, unreadChats: unread.n, hotWindows: hot, cronAgeMin,
      integrations: channelsStatus(env) });
  }

  // Leads
  if (path === '/api/leads' && m === 'GET') {
    const status = q.get('status');
    const search = q.get('q');
    let sql = 'SELECT * FROM leads WHERE 1=1';
    const args = [];
    if (status) { sql += ' AND status = ?'; args.push(status); }
    if (search) { sql += ' AND (name LIKE ? OR phone LIKE ? OR email LIKE ?)'; const s = `%${search}%`; args.push(s, s, s); }
    sql += ' ORDER BY created_at DESC LIMIT 500';
    return json((await db.prepare(sql).bind(...args).all()).results);
  }
  if (path === '/api/leads' && m === 'POST') {
    const data = pick(await readJson(request), LEAD_FIELDS);
    if (!data.name) return fail(400, 'name required');
    if (data.status && !LEAD_STATUSES.includes(data.status)) return fail(400, 'bad status');
    const lead = await insert(db, 'leads', data);
    await log(db, user.email, 'lead.create', 'lead', lead.id);
    return json(lead, 201);
  }
  if ((match = path.match(/^\/api\/leads\/(\d+)$/))) {
    const id = Number(match[1]);
    if (m === 'GET') {
      const lead = await db.prepare('SELECT * FROM leads WHERE id = ?').bind(id).first();
      if (!lead) return fail(404, 'not found');
      const msgs = await db.prepare('SELECT * FROM messages WHERE lead_id = ? ORDER BY created_at').bind(id).all();
      const rem = await db.prepare('SELECT * FROM reminders WHERE lead_id = ? ORDER BY due_at').bind(id).all();
      return json({ ...lead, messages: msgs.results, reminders: rem.results });
    }
    if (m === 'PATCH') {
      const data = pick(await readJson(request), LEAD_FIELDS);
      if (data.status && !LEAD_STATUSES.includes(data.status)) return fail(400, 'bad status');
      const lead = await update(db, 'leads', id, data, true);
      if (!lead) return fail(404, 'not found');
      await log(db, user.email, 'lead.update', 'lead', id, data);
      return json(lead);
    }
  }
  if ((match = path.match(/^\/api\/leads\/(\d+)\/convert$/)) && m === 'POST') {
    const id = Number(match[1]);
    const lead = await db.prepare('SELECT * FROM leads WHERE id = ?').bind(id).first();
    if (!lead) return fail(404, 'not found');
    if (lead.client_id) return json(await db.prepare('SELECT * FROM clients WHERE id = ?').bind(lead.client_id).first());
    const client = await insert(db, 'clients', { name: lead.name, phone: lead.phone, email: lead.email,
      source: lead.source, notes: lead.message });
    await update(db, 'leads', id, { client_id: client.id }, true);
    await db.prepare('UPDATE messages SET client_id = ? WHERE lead_id = ?').bind(client.id, id).run();
    await log(db, user.email, 'lead.convert', 'lead', id, { client_id: client.id });
    return json(client, 201);
  }

  // Messages / notes / drafts (chat history)
  if ((match = path.match(/^\/api\/(leads|clients)\/(\d+)\/messages$/)) && m === 'POST') {
    const body = await readJson(request);
    const text = String(body?.body || '').trim().slice(0, 4000);
    if (!text) return fail(400, 'Порожнє повідомлення');
    const direction = ['in', 'out', 'note', 'draft'].includes(body.direction) ? body.direction : 'note';
    const channel = String(body.channel || (direction === 'note' ? 'note' : 'manual')).slice(0, 30);
    if (match[1] === 'clients' && direction === 'out') {
      const client = await db.prepare('SELECT * FROM clients WHERE id = ?').bind(Number(match[2])).first();
      if (!client) return fail(404, 'not found');
      if (channel === 'instagram') {
        const last = await lastInstagramIn(db, client.id);
        if (!last || Date.now() - Date.parse(last) > 24 * 3600_000) return fail(409, 'Instagram дозволяє відповісти лише протягом 24 годин після останнього повідомлення клієнта');
      }
      const msg = await sendToClient(env, client, channel, text, { ai: body.ai, author: user.email });
      await db.prepare('UPDATE clients SET unread = 0 WHERE id = ?').bind(client.id).run();
      if (body.draft_id) await db.prepare("DELETE FROM messages WHERE id = ? AND direction = 'draft' AND client_id = ?").bind(Number(body.draft_id), client.id).run();
      return json(msg, msg.status === 'failed' ? 502 : 201);
    }
    const row = { body: text, direction, channel, author_email: user.email, ai: body.ai ? 1 : 0 };
    row[match[1] === 'leads' ? 'lead_id' : 'client_id'] = Number(match[2]);
    return json(await insert(db, 'messages', row), 201);
  }
  if ((match = path.match(/^\/api\/messages\/(\d+)$/))) {
    const id = Number(match[1]);
    const msg = await db.prepare('SELECT * FROM messages WHERE id = ?').bind(id).first();
    if (!msg) return fail(404, 'not found');
    if (msg.direction !== 'draft' && msg.direction !== 'note') return fail(409, 'Надіслані повідомлення не змінюються');
    if (m === 'PATCH') {
      const text = String((await readJson(request))?.body || '').trim().slice(0, 4000);
      if (!text) return fail(400, 'Порожнє повідомлення');
      return json(await update(db, 'messages', id, { body: text }));
    }
    if (m === 'DELETE') { await db.prepare('DELETE FROM messages WHERE id = ?').bind(id).run(); return json({ ok: true }); }
  }
  if ((match = path.match(/^\/api\/clients\/(\d+)\/read$/)) && m === 'POST') {
    await db.prepare('UPDATE clients SET unread = 0 WHERE id = ?').bind(Number(match[1])).run();
    return json({ ok: true });
  }

  // Chats list (like Kommo inbox): clients with the latest message first
  if (path === '/api/inbox' && m === 'GET') {
    const search = q.get('q');
    let sql = `SELECT c.*,
        (SELECT body FROM messages m WHERE m.client_id = c.id AND m.direction != 'draft' ORDER BY m.id DESC LIMIT 1) AS last_body,
        (SELECT direction FROM messages m WHERE m.client_id = c.id AND m.direction != 'draft' ORDER BY m.id DESC LIMIT 1) AS last_direction,
        (SELECT channel FROM messages m WHERE m.client_id = c.id AND m.direction != 'draft' ORDER BY m.id DESC LIMIT 1) AS last_channel,
        (SELECT COUNT(*) FROM messages m WHERE m.client_id = c.id AND m.direction = 'draft') AS drafts,
        (SELECT status FROM leads l WHERE l.client_id = c.id ORDER BY l.id DESC LIMIT 1) AS lead_status,
        (SELECT MIN(starts_at) FROM events e WHERE e.client_id = c.id AND e.status IN ('scheduled','pending') AND e.starts_at > ?) AS next_lesson
      FROM clients c WHERE 1=1`;
    const args = [nowIso()];
    if (search) { sql += ' AND (c.name LIKE ? OR c.phone LIKE ? OR c.telegram LIKE ? OR c.instagram LIKE ? OR c.email LIKE ?)'; const s2 = `%${search}%`; args.push(s2, s2, s2, s2, s2); }
    if (q.get('filter') === 'unread') sql += ' AND c.unread > 0';
    if (q.get('filter') === 'drafts') sql += " AND EXISTS (SELECT 1 FROM messages m WHERE m.client_id = c.id AND m.direction = 'draft')";
    sql += ' ORDER BY COALESCE(c.last_message_at, c.created_at) DESC LIMIT 300';
    return json((await db.prepare(sql).bind(...args).all()).results);
  }

  // AI helper: what does the client want + a draft reply (saved as a draft, never sent automatically)
  if ((match = path.match(/^\/api\/clients\/(\d+)\/ai$/)) && m === 'POST') {
    const id = Number(match[1]);
    const body = await readJson(request) || {};
    const c = await db.prepare('SELECT * FROM clients WHERE id = ?').bind(id).first();
    if (!c) return fail(404, 'not found');
    const [msgs, teachers, halls, upcoming] = await Promise.all([
      db.prepare("SELECT * FROM messages WHERE client_id = ? AND direction != 'draft' ORDER BY id DESC LIMIT 30").bind(id).all(),
      db.prepare('SELECT name, subjects FROM teachers WHERE active = 1').all(),
      db.prepare('SELECT name FROM halls WHERE active = 1').all(),
      db.prepare(`${EVENT_SELECT} WHERE e.client_id = ? AND e.status IN ('scheduled','pending') AND e.starts_at > ? ORDER BY e.starts_at LIMIT 5`).bind(id, nowIso()).all(),
    ]);
    try {
      const analysis = await analyzeConversation(env, {
        clientCard: { name: c.name, language: c.language, source: c.source, notes: c.notes, tags: c.tags },
        messages: msgs.results.reverse(), teachers: teachers.results, halls: halls.results, upcoming: upcoming.results,
        bookingUrl: env.BOOKING_URL, instruction: String(body.instruction || '').slice(0, 500) });
      const draft = await insert(db, 'messages', { client_id: id, direction: 'draft', channel: 'ai', body: analysis.reply, ai: 1, author_email: user.email });
      return json({ analysis, draft });
    } catch (err) {
      return fail(err.status || 502, err.status ? err.message : `ШІ зараз недоступний: ${err.message}`);
    }
  }
  if (path === '/api/ai/improve' && m === 'POST') {
    const body = await readJson(request) || {};
    const text = String(body.text || '').trim().slice(0, 4000);
    if (!text) return fail(400, 'Порожній текст');
    try { return json({ text: await improveText(env, { text, goal: body.goal, language: body.language }) }); } catch (err) {
      return fail(err.status || 502, err.status ? err.message : `ШІ зараз недоступний: ${err.message}`);
    }
  }

  // Clients
  if (path === '/api/clients' && m === 'GET') {
    const search = q.get('q');
    let sql = 'SELECT * FROM clients';
    const args = [];
    if (search) { sql += ' WHERE name LIKE ? OR phone LIKE ? OR email LIKE ? OR telegram LIKE ?'; const s = `%${search}%`; args.push(s, s, s, s); }
    sql += ' ORDER BY name COLLATE NOCASE LIMIT 1000';
    return json((await db.prepare(sql).bind(...args).all()).results);
  }
  if (path === '/api/clients' && m === 'POST') {
    const data = pick(await readJson(request), CLIENT_FIELDS);
    if (!data.name) return fail(400, 'name required');
    const c = await insert(db, 'clients', data);
    await log(db, user.email, 'client.create', 'client', c.id);
    return json(c, 201);
  }
  if ((match = path.match(/^\/api\/clients\/(\d+)$/))) {
    const id = Number(match[1]);
    if (m === 'GET') {
      const c = await db.prepare('SELECT * FROM clients WHERE id = ?').bind(id).first();
      if (!c) return fail(404, 'not found');
      const [msgs, evs, leads, ser, lastIg] = await Promise.all([
        db.prepare('SELECT * FROM messages WHERE client_id = ? ORDER BY id').bind(id).all(),
        db.prepare(`${EVENT_SELECT} WHERE e.client_id = ? ORDER BY e.starts_at DESC LIMIT 100`).bind(id).all(),
        db.prepare('SELECT * FROM leads WHERE client_id = ? ORDER BY created_at DESC').bind(id).all(),
        db.prepare(`${SERIES_SELECT} WHERE s.client_id = ? ORDER BY s.weekday, s.start_time`).bind(id).all(),
        lastInstagramIn(db, id),
      ]);
      const reach = {
        telegram: !!c.telegram_id,
        instagram: !!(c.instagram_id && lastIg && Date.now() - Date.parse(lastIg) < 24 * 3600_000),
        instagramWindowEnds: lastIg ? new Date(Date.parse(lastIg) + 24 * 3600_000).toISOString() : null,
        best: bestChannel(c, env, Date.now(), lastIg).channel,
      };
      return json({ ...c, messages: msgs.results, events: evs.results, leads: leads.results, series: ser.results, reach });
    }
    if (m === 'PATCH') {
      const c = await update(db, 'clients', id, pick(await readJson(request), CLIENT_FIELDS), true);
      if (!c) return fail(404, 'not found');
      await log(db, user.email, 'client.update', 'client', id);
      return json(c);
    }
  }

  // Halls & teachers
  if (path === '/api/halls' && m === 'GET') return json((await db.prepare('SELECT * FROM halls ORDER BY sort, id').all()).results);
  if (path === '/api/teachers' && m === 'GET') return json((await db.prepare('SELECT * FROM teachers ORDER BY sort, id').all()).results);
  if ((match = path.match(/^\/api\/(halls|teachers)$/)) && m === 'POST') {
    if (user.role !== 'admin') return fail(403, 'admin only');
    const data = pick(await readJson(request), match[1] === 'halls' ? HALL_FIELDS : TEACHER_FIELDS);
    if (!data.name) return fail(400, 'name required');
    return json(await insert(db, match[1], data), 201);
  }
  if ((match = path.match(/^\/api\/(halls|teachers)\/(\d+)$/)) && m === 'PATCH') {
    if (user.role !== 'admin') return fail(403, 'admin only');
    const r = await update(db, match[1], Number(match[2]), pick(await readJson(request), match[1] === 'halls' ? HALL_FIELDS : TEACHER_FIELDS));
    return r ? json(r) : fail(404, 'not found');
  }

  // Bookings (schedule)
  if (path === '/api/events' && m === 'GET') {
    const from = q.get('from') || new Date(Date.now() - 7 * 86400_000).toISOString();
    const to = q.get('to') || new Date(Date.now() + 31 * 86400_000).toISOString();
    const rows = await db.prepare(`${EVENT_SELECT} WHERE e.starts_at < ? AND e.ends_at > ? ORDER BY e.starts_at`).bind(to, from).all();
    return json(rows.results);
  }
  if (path === '/api/availability' && m === 'GET') {
    const ev = normalizeBooking(Object.fromEntries(q.entries()));
    if (ev.id) ev.id = Number(ev.id);
    return json(checkBooking(ev, await bookingContext(db, ev)));
  }
  if (path === '/api/events' && m === 'POST') {
    const ev = normalizeBooking({ kind: 'lesson', format: 'offline', ...pick(await readJson(request), EVENT_FIELDS) });
    if (!isIso(ev.starts_at) || !isIso(ev.ends_at)) return fail(400, 'Вкажіть дату й час');
    const check = checkBooking(ev, await bookingContext(db, ev));
    if (!check.ok) return json({ error: check.errors.join('. '), check }, 409);
    ev.title = await bookingTitle(db, ev);
    const e = await insert(db, 'events', { ...ev, status: 'scheduled', source: ev.source || 'crm', public_token: randomToken(), created_by: user.email });
    await log(db, user.email, 'event.create', 'event', e.id);
    return json(e, 201);
  }
  if ((match = path.match(/^\/api\/events\/(\d+)$/)) && m === 'PATCH') {
    const id = Number(match[1]);
    const old = await db.prepare('SELECT * FROM events WHERE id = ?').bind(id).first();
    if (!old) return fail(404, 'not found');
    const data = pick(await readJson(request), EVENT_FIELDS);
    const ev = normalizeBooking({ ...old, ...data });
    if (!isIso(ev.starts_at) || !isIso(ev.ends_at)) return fail(400, 'bad date');
    if (ev.status !== 'cancelled') {
      const check = checkBooking(ev, await bookingContext(db, ev));
      if (!check.ok) return json({ error: check.errors.join('. '), check }, 409);
    }
    const changes = {};
    for (const k of EVENT_FIELDS) if (ev[k] !== old[k]) changes[k] = ev[k] ?? null;
    if (changes.status === 'cancelled') changes.cancelled_at = nowIso();
    const e = await update(db, 'events', id, changes);
    if (changes.starts_at || changes.status === 'cancelled' || changes.client_id) {
      // the old reminder no longer matches → drop it; a new one is queued by the cron job
      await db.prepare("DELETE FROM outbox WHERE event_id = ? AND template_key = 'lesson_reminder' AND status != 'sent'").bind(id).run();
      if (changes.starts_at) await db.prepare("DELETE FROM outbox WHERE event_id = ? AND template_key = 'lesson_reminder'").bind(id).run();
    }
    if (old.status === 'pending' && e.status === 'scheduled') {
      await queueTemplate(db, env, 'booking_confirmed', e);
      await db.prepare("UPDATE reminders SET status = 'done', done_at = ? WHERE auto_key = ?").bind(nowIso(), `confirm-${id}`).run();
    }
    if (e.status === 'cancelled') await db.prepare("UPDATE reminders SET status = 'done', done_at = ? WHERE auto_key = ?").bind(nowIso(), `confirm-${id}`).run();
    await log(db, user.email, 'event.update', 'event', id, changes);
    return json(e);
  }

  // Regular students
  if (path === '/api/series' && m === 'GET') {
    return json((await db.prepare(`${SERIES_SELECT} ORDER BY s.active DESC, s.weekday, s.start_time`).all()).results);
  }
  if (path === '/api/series' && m === 'POST') {
    const data = pick(await readJson(request), SERIES_FIELDS);
    const err = validateSeries(data);
    if (err) return fail(400, err);
    const sr = await insert(db, 'series', normalizeSeries(data));
    const stats = await generateSeries(env, sr);
    await log(db, user.email, 'series.create', 'series', sr.id, stats);
    return json({ ...sr, stats }, 201);
  }
  if ((match = path.match(/^\/api\/series\/(\d+)$/)) && m === 'PATCH') {
    const id = Number(match[1]);
    const old = await db.prepare('SELECT * FROM series WHERE id = ?').bind(id).first();
    if (!old) return fail(404, 'not found');
    const data = normalizeSeries(pick(await readJson(request), SERIES_FIELDS));
    const err = validateSeries({ ...old, ...data });
    if (err) return fail(400, err);
    const sr = await update(db, 'series', id, data);
    const removed = await clearFutureSeries(db, id);
    const stats = sr.active ? await generateSeries(env, sr) : { created: 0, conflicts: 0 };
    await log(db, user.email, 'series.update', 'series', id, { removed, ...stats });
    return json({ ...sr, stats: { removed, ...stats } });
  }

  // Hot windows (freed slots)
  if (path === '/api/hot-windows' && m === 'GET') return json(await getHotWindows(db));

  // Broadcasts
  if (path === '/api/broadcasts' && m === 'GET') {
    return json((await db.prepare(`SELECT b.*,
        (SELECT COUNT(*) FROM outbox o WHERE o.broadcast_id = b.id AND o.status = 'sent') AS sent,
        (SELECT COUNT(*) FROM outbox o WHERE o.broadcast_id = b.id AND o.status = 'queued') AS queued,
        (SELECT COUNT(*) FROM outbox o WHERE o.broadcast_id = b.id AND o.status = 'failed') AS failed
      FROM broadcasts b ORDER BY b.id DESC LIMIT 100`).all()).results);
  }
  if (path === '/api/broadcasts/preview' && m === 'POST') {
    return json(await audiencePreview(db, env, (await readJson(request))?.audience || {}));
  }
  if (path === '/api/broadcasts' && m === 'POST') {
    const body = await readJson(request) || {};
    const text = String(body.body || '').trim().slice(0, 4000);
    const title = String(body.title || '').trim().slice(0, 200) || text.slice(0, 40);
    if (!text) return fail(400, 'Порожній текст');
    if (body.confirm !== true) return fail(400, 'Підтвердіть розсилку');
    const clients = await audienceClients(db, body.audience || {});
    const b = await insert(db, 'broadcasts', { title, body: text, audience: JSON.stringify(body.audience || {}), created_by: user.email });
    let queued = 0;
    let manual = 0;
    for (const c of clients) {
      const ch = bestChannel(c, env, Date.now(), c.instagram_id ? await lastInstagramIn(db, c.id) : null);
      if (ch.channel === 'manual') { manual++; continue; }
      await insert(db, 'outbox', { channel: ch.channel, to_address: ch.to, client_id: c.id, body: renderTemplate(text, { name: c.name.split(' ')[0] }),
        send_after: nowIso(), broadcast_id: b.id });
      queued++;
    }
    await db.prepare('UPDATE broadcasts SET recipients = ? WHERE id = ?').bind(queued, b.id).run();
    await log(db, user.email, 'broadcast.create', 'broadcast', b.id, { queued, manual });
    return json({ ...b, recipients: queued, manual }, 201);
  }

  // Settings + integrations
  if (path === '/api/settings' && m === 'GET') {
    const st = await getSettings(db);
    return json({ settings: Object.fromEntries(SETTING_KEYS.map((k) => [k, st[k] ?? ''])), integrations: channelsStatus(env),
      bookingUrl: env.BOOKING_URL || `${url.origin}/book/`, sheetLast: { at: st.sheet_last_sync || null, result: st.sheet_last_result || null },
      cronLastRun: st.cron_last_run || null });
  }
  if (path === '/api/settings' && m === 'PATCH') {
    if (user.role !== 'admin') return fail(403, 'admin only');
    const body = await readJson(request) || {};
    for (const k of SETTING_KEYS) if (Object.prototype.hasOwnProperty.call(body, k)) {
      let v = String(body[k] ?? '').trim().slice(0, 300);
      if (k === 'sheet_id') { const mm = v.match(/\/d\/([a-zA-Z0-9_-]{20,})/); if (mm) v = mm[1]; }
      await setSetting(db, k, v);
    }
    return json({ ok: true });
  }
  if (path === '/api/sheets/sync' && m === 'POST') {
    try {
      const res = await syncSheet(env);
      await setSetting(db, 'sheet_last_sync', nowIso());
      await setSetting(db, 'sheet_last_result', JSON.stringify(res));
      return json(res);
    } catch (err) {
      await setSetting(db, 'sheet_last_result', JSON.stringify({ error: err.message }));
      return fail(502, err.message);
    }
  }

  // Reminders
  if (path === '/api/reminders' && m === 'GET') {
    const status = q.get('status') || 'pending';
    return json((await db.prepare('SELECT * FROM reminders WHERE status = ? ORDER BY due_at LIMIT 500').bind(status).all()).results);
  }
  if (path === '/api/reminders' && m === 'POST') {
    const data = pick(await readJson(request), REMINDER_FIELDS);
    if (!data.title || !isIso(data.due_at)) return fail(400, 'title and due_at required');
    return json(await insert(db, 'reminders', { ...data, created_by: user.email }), 201);
  }
  if ((match = path.match(/^\/api\/reminders\/(\d+)$/)) && m === 'PATCH') {
    const data = pick(await readJson(request), REMINDER_FIELDS);
    if (data.status === 'done') data.done_at = nowIso();
    const r = await update(db, 'reminders', Number(match[1]), data);
    return r ? json(r) : fail(404, 'not found');
  }

  // Outbox (automatic messages)
  if (path === '/api/outbox' && m === 'GET') {
    const status = q.get('status') || 'queued';
    return json((await db.prepare('SELECT o.*, c.name AS client_name FROM outbox o LEFT JOIN clients c ON c.id = o.client_id WHERE o.status = ? ORDER BY o.send_after LIMIT 500').bind(status).all()).results);
  }
  if ((match = path.match(/^\/api\/outbox\/(\d+)$/)) && m === 'PATCH') {
    const body = await readJson(request);
    if (!['sent', 'skipped', 'queued'].includes(body?.status)) return fail(400, 'bad status');
    if (body.status === 'queued') {
      const r = await update(db, 'outbox', Number(match[1]), { status: 'queued', attempts: 0, error: null, send_after: nowIso() });
      return r ? json(r) : fail(404, 'not found');
    }
    const r = await update(db, 'outbox', Number(match[1]), { status: body.status, sent_at: nowIso() });
    return r ? json(r) : fail(404, 'not found');
  }

  // Templates
  if (path === '/api/templates' && m === 'GET') return json((await db.prepare('SELECT * FROM templates ORDER BY id').all()).results);
  if ((match = path.match(/^\/api\/templates\/(\d+)$/)) && m === 'PATCH') {
    if (user.role !== 'admin') return fail(403, 'admin only');
    const r = await update(db, 'templates', Number(match[1]), pick(await readJson(request), TEMPLATE_FIELDS));
    return r ? json(r) : fail(404, 'not found');
  }

  // Users (admin only)
  if (path === '/api/users') {
    if (user.role !== 'admin') return fail(403, 'admin only');
    if (m === 'GET') return json((await db.prepare('SELECT * FROM users ORDER BY email').all()).results);
    if (m === 'POST') {
      const body = await readJson(request);
      const email = String(body?.email || '').trim().toLowerCase();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return fail(400, 'bad email');
      const data = { email, ...pick(body, USER_FIELDS) };
      if (data.role && !['admin', 'manager', 'teacher'].includes(data.role)) return fail(400, 'bad role');
      try { return json(await insert(db, 'users', data), 201); } catch { return fail(409, 'already exists'); }
    }
  }
  if ((match = path.match(/^\/api\/users\/(\d+)$/)) && m === 'PATCH') {
    if (user.role !== 'admin') return fail(403, 'admin only');
    const data = pick(await readJson(request), USER_FIELDS);
    if (data.role && !['admin', 'manager', 'teacher'].includes(data.role)) return fail(400, 'bad role');
    const r = await update(db, 'users', Number(match[1]), data);
    return r ? json(r) : fail(404, 'not found');
  }

  return fail(404, 'not found');
}

// ---------- scheduled jobs (every 5 minutes) ----------
export async function runScheduled(env, now = new Date(), { fetchImpl } = {}) {
  const db = env.DB;
  const nowS = now.toISOString();
  const st = await getSettings(db);
  const stats = { lessonReminders: 0, leadReminders: 0, sent: 0, failed: 0, manual: 0, skipped: 0 };
  const step = async (name, fn) => { try { await fn(); } catch (err) { console.error(name, err); stats[`${name}Error`] = err.message; } };

  // 1) Lesson reminders: queued N hours before (default 24 h = "за день")
  await step('queue', async () => {
    const until = new Date(now.getTime() + num(st.reminder_hours, 24) * 3600_000).toISOString();
    const tpl = await db.prepare("SELECT * FROM templates WHERE key = 'lesson_reminder' AND active = 1").first();
    if (!tpl) return;
    const events = await db.prepare(`SELECT e.* FROM events e JOIN clients c ON c.id = e.client_id
      WHERE e.status = 'scheduled' AND e.kind != 'block' AND e.starts_at > ? AND e.starts_at <= ?
        AND NOT EXISTS (SELECT 1 FROM outbox o WHERE o.event_id = e.id AND o.template_key = 'lesson_reminder')`)
      .bind(nowS, until).all();
    for (const e of events.results) {
      const vars = await eventVars(db, e, env);
      const r = await queueForClient(db, env, { clientId: e.client_id, eventId: e.id, templateKey: 'lesson_reminder',
        body: renderTemplate(tpl.body, vars), sendAfter: nowS });
      if (r) stats.lessonReminders++;
    }
  });

  // 2) Deliver the outbox: Telegram / Instagram; up to 3 tries; if it fails, the team gets a task
  await step('deliver', async () => {
    const rows = (await db.prepare(`SELECT o.*, c.name AS client_name, c.phone AS client_phone FROM outbox o
      LEFT JOIN clients c ON c.id = o.client_id WHERE o.status = 'queued' AND o.send_after <= ? ORDER BY o.send_after LIMIT 40`).bind(nowS).all()).results;
    for (const o of rows) {
      if (o.event_id && o.template_key === 'lesson_reminder') {
        const e = await db.prepare('SELECT status, starts_at FROM events WHERE id = ?').bind(o.event_id).first();
        if (!e || e.status !== 'scheduled' || e.starts_at <= nowS) {
          await update(db, 'outbox', o.id, { status: 'skipped', error: 'Урок скасовано або перенесено' });
          stats.skipped++; continue;
        }
      }
      const who = `${o.client_name || 'клієнт'}${o.client_phone ? `, ${o.client_phone}` : ''}`;
      const what = o.template_key === 'lesson_reminder' ? 'нагадування про урок' : o.broadcast_id ? 'розсилку' : 'повідомлення';
      if (o.channel === 'manual') {
        await update(db, 'outbox', o.id, { status: 'manual', error: 'Немає Telegram/Instagram для автоматичного надсилання' });
        await staffReminder(db, { title: `Надіслати вручну ${what}: ${who} — «${o.body.slice(0, 160)}»`, autoKey: `outbox-${o.id}`,
          clientId: o.client_id, eventId: o.event_id });
        stats.manual++; continue;
      }
      try {
        const ext = await send(env, o.channel, o.to_address, o.body, fetchImpl);
        await update(db, 'outbox', o.id, { status: 'sent', sent_at: nowIso(), attempts: o.attempts + 1, error: null });
        if (o.client_id) {
          await insert(db, 'messages', { client_id: o.client_id, direction: 'out', channel: o.channel, body: o.body, status: 'sent',
            external_id: ext ? `${o.to_address}:${ext}` : null, author_email: 'system' });
        }
        stats.sent++;
      } catch (err) {
        const attempts = o.attempts + 1;
        const permanent = err instanceof SendError && err.permanent;
        if (permanent || attempts >= 3) {
          await update(db, 'outbox', o.id, { status: 'failed', attempts, error: err.message });
          await staffReminder(db, { title: `Не вдалося надіслати ${what}: ${who}. Причина: ${err.message}. Зв'яжіться вручну.`,
            autoKey: `outbox-${o.id}`, clientId: o.client_id, eventId: o.event_id });
          stats.failed++;
        } else {
          await update(db, 'outbox', o.id, { attempts, error: err.message, send_after: new Date(now.getTime() + attempts * 5 * 60_000).toISOString() });
        }
      }
    }
  });

  // 3) New leads nobody answered for 30 minutes → task for the team
  await step('leads', async () => {
    const cutoff = new Date(now.getTime() - 30 * 60_000).toISOString();
    const stale = await db.prepare("SELECT id, name FROM leads WHERE status = 'new' AND created_at <= ?").bind(cutoff).all();
    for (const l of stale.results) {
      const r = await db.prepare(`INSERT INTO reminders (title, due_at, lead_id, auto_key, created_by)
        VALUES (?,?,?,?, 'system') ON CONFLICT (auto_key) DO NOTHING`)
        .bind(`Зв'язатися з новою заявкою: ${l.name}`, nowS, l.id, `lead-new-${l.id}`).run();
      stats.leadReminders += r.meta.changes || 0;
    }
  });

  // 4) Regular students: keep the next weeks filled (once an hour)
  if (!st.series_last_run || now - Date.parse(st.series_last_run) > 55 * 60_000) {
    await step('series', async () => {
      const all = (await db.prepare('SELECT * FROM series WHERE active = 1').all()).results;
      for (const sr of all) { const r = await generateSeries(env, sr, now); stats.seriesCreated = (stats.seriesCreated || 0) + r.created; }
      await setSetting(db, 'series_last_run', nowS);
    });
  }

  // 5) Google Sheet (every 10 minutes)
  if (st.sheet_id && env.GOOGLE_SERVICE_ACCOUNT && (!st.sheet_last_sync || now - Date.parse(st.sheet_last_sync) > 9 * 60_000)) {
    await step('sheet', async () => {
      await setSetting(db, 'sheet_last_sync', nowS);
      try { await setSetting(db, 'sheet_last_result', JSON.stringify(await syncSheet(env, { now }))); } catch (err) {
        await setSetting(db, 'sheet_last_result', JSON.stringify({ error: err.message })); throw err;
      }
    });
  }

  await setSetting(db, 'cron_last_run', nowS); // the dashboard warns if this gets old
  return stats;
}

// ---------- security headers for the web interface ----------
function withSecurityHeaders(res) {
  const r = new Response(res.body, res);
  r.headers.set('x-frame-options', 'DENY');
  r.headers.set('x-content-type-options', 'nosniff');
  r.headers.set('referrer-policy', 'no-referrer');
  r.headers.set('content-security-policy',
    "default-src 'self'; script-src 'self'; style-src 'self' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data: https://linasmusicgroup.org; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
  return r;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;

    if (path === '/api/public/lead') {
      if (request.method !== 'POST' && request.method !== 'OPTIONS') return fail(405, 'method not allowed');
      return publicLead(request, env);
    }
    if (path.startsWith('/api/public/')) {
      try { return await publicBooking(request, env, path); } catch (err) { console.error(err); return fail(500, 'server error'); }
    }
    if (path === '/api/hooks/telegram' && request.method === 'POST') return telegramWebhook(request, env);
    if (path === '/api/hooks/instagram') return instagramWebhook(request, env);

    if (path.startsWith('/api/')) {
      // Basic CSRF guard: state-changing calls must come from our own page.
      if (request.method !== 'GET') {
        const origin = request.headers.get('origin');
        if (origin && origin !== url.origin) return fail(403, 'bad origin');
        if (!(request.headers.get('content-type') || '').includes('application/json')) return fail(415, 'json only');
      }
      const user = await authenticate(request, env);
      if (!user) return fail(401, 'not signed in');
      if (user.denied) return fail(403, `Немає доступу для ${user.email}. Попросіть адміністратора додати вас.`);
      try {
        return withSecurityHeaders(await api(request, env, user, path));
      } catch (err) {
        console.error(err);
        return fail(500, 'server error');
      }
    }

    return withSecurityHeaders(await env.ASSETS.fetch(request));
  },

  async scheduled(controller, env, ctx) {
    ctx.waitUntil(runScheduled(env).then((s) => console.log('cron', JSON.stringify(s))));
  },
};
