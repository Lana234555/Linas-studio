// End-to-end smoke test against a running local server:
//   npx wrangler dev --test-scheduled   (with .dev.vars DEV_AUTH_EMAIL set)
//   node test/e2e-smoke.mjs   (on a fresh local DB: rm -rf .wrangler && npm run db:migrate:local)
import assert from 'node:assert/strict';
const BASE = process.env.BASE || 'http://localhost:8787';
const call = async (path, method = 'GET', body, headers = {}) => {
  const r = await fetch(BASE + path, { method, headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...headers }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, data: await r.json().catch(() => null), headers: r.headers };
};

// Site form → lead
let r = await call('/api/public/lead', 'POST', { name: 'Anna', phone: '+48 600 000 000', subject: 'vocal', message: 'Хочу на вокал' }, { origin: 'https://linasmusicgroup.org' });
assert.equal(r.status, 201, JSON.stringify(r.data));
assert.equal(r.headers.get('access-control-allow-origin'), 'https://linasmusicgroup.org');
r = await call('/api/public/lead', 'POST', { name: 'Bot' }, { origin: 'https://evil.example' });
assert.equal(r.status, 403);
r = await call('/api/public/lead', 'POST', { name: 'x', website: 'spam' }, { origin: 'https://linasmusicgroup.org' });
assert.equal(r.status, 200); // honeypot silently ignored

// CSRF guard
r = await call('/api/leads', 'POST', { name: 'X' }, { origin: 'https://evil.example' });
assert.equal(r.status, 403);

// Leads
r = await call('/api/leads?status=new');
const anna = r.data.find((l) => l.name === 'Anna');
assert.ok(anna && anna.source === 'site');
assert.ok(!r.data.find((l) => l.name === 'x'), 'honeypot lead must not be saved');
r = await call(`/api/leads/${anna.id}`, 'PATCH', { status: 'bogus' });
assert.equal(r.status, 400);
r = await call(`/api/leads/${anna.id}`, 'PATCH', { status: 'in_progress', id: 999, ip_hash: 'x' });
assert.equal(r.data.status, 'in_progress'); assert.equal(r.data.id, anna.id);
r = await call(`/api/leads/${anna.id}/messages`, 'POST', { body: 'Передзвонила, хоче в суботу', direction: 'out' });
assert.equal(r.status, 201);
r = await call(`/api/leads/${anna.id}/convert`, 'POST', {});
assert.equal(r.status, 201); const client = r.data;
r = await call(`/api/clients/${client.id}`);
assert.equal(r.data.messages.length, 1);

// Bookings: halls, teachers, online
const halls = (await call('/api/halls')).data, teachers = (await call('/api/teachers')).data;
assert.equal(halls.length >= 4, true); assert.equal(teachers.length >= 4, true);
const rock = halls.find((x) => x.name === 'Rock'), jazz = halls.find((x) => x.name === 'Jazz');
const lina = teachers.find((t) => t.subjects === 'vocal'), elena = teachers.find((t) => t.subjects.includes('drums'));
const day = new Date(Date.now() + (3 + Math.floor(Math.random() * 300)) * 86400_000); day.setUTCHours(10, 0, 0, 0);
const start = day.toISOString(), end = new Date(day.getTime() + 3600_000).toISOString();
r = await call('/api/events', 'POST', { kind: 'lesson', teacher_id: elena.id, subject: 'drums', hall_id: jazz.id, starts_at: start, ends_at: end, client_id: client.id });
assert.equal(r.status, 409, 'drums not in Jazz');
r = await call('/api/events', 'POST', { kind: 'lesson', teacher_id: elena.id, subject: 'drums', hall_id: rock.id, starts_at: start, ends_at: end, client_id: client.id });
assert.equal(r.status, 201, JSON.stringify(r.data)); assert.match(r.data.title, /Барабани/);
r = await call('/api/events', 'POST', { kind: 'hall', hall_id: rock.id, starts_at: start, ends_at: end });
assert.equal(r.status, 409, 'Rock is busy');
r = await call('/api/events', 'POST', { kind: 'lesson', teacher_id: elena.id, subject: 'vocal', format: 'online', starts_at: start, ends_at: end });
assert.equal(r.status, 409, 'teacher busy');
for (const x of halls.filter((x) => x.id !== rock.id)) {
  r = await call('/api/events', 'POST', { kind: 'hall', hall_id: x.id, starts_at: start, ends_at: end });
  assert.equal(r.status, 201, JSON.stringify(r.data));
}
r = await call(`/api/availability?kind=lesson&teacher_id=${lina.id}&subject=vocal&format=offline&starts_at=${start}&ends_at=${end}`);
assert.equal(r.data.suggestOnline, true); assert.equal(r.data.freeHalls.length, 0);
r = await call('/api/events', 'POST', { kind: 'lesson', teacher_id: lina.id, subject: 'vocal', format: 'online', starts_at: start, ends_at: end, client_id: client.id });
assert.equal(r.status, 201, JSON.stringify(r.data)); assert.equal(r.data.hall_id, null);
r = await call(`/api/events/${r.data.id}`, 'PATCH', { status: 'cancelled' });
assert.equal(r.data.status, 'cancelled');
// a lesson in the next 24h for the cron test
const soon = new Date(Date.now() + 3 * 3600_000); const soonEnd = new Date(soon.getTime() + 1800_000);
r = await call('/api/events', 'POST', { kind: 'lesson', teacher_id: lina.id, subject: 'vocal', format: 'online', starts_at: soon.toISOString(), ends_at: soonEnd.toISOString(), client_id: client.id });
assert.ok([201, 409].includes(r.status));

// Reminders
r = await call('/api/reminders', 'POST', { title: 'Передзвонити Anna', due_at: new Date().toISOString(), lead_id: anna.id });
assert.equal(r.status, 201);
r = await call(`/api/reminders/${r.data.id}`, 'PATCH', { status: 'done' });
assert.ok(r.data.done_at);

// Cron → automatic lesson reminder in outbox
await fetch(BASE + '/__scheduled?cron=*/5+*+*+*+*');
// no Telegram for this client → the reminder becomes a task for the team ("надіслати вручну")
r = await call('/api/outbox?status=manual');
const o = r.data.find((x) => x.client_id === client.id && x.template_key === 'lesson_reminder');
assert.ok(o, 'lesson reminder queued'); assert.match(o.body, /Anna/); assert.match(o.body, /онлайн|зал/);
r = await call('/api/reminders');
assert.ok(r.data.find((x) => x.auto_key === `outbox-${o.id}`), 'team gets a manual-send task');
await fetch(BASE + '/__scheduled?cron=*/5+*+*+*+*');
r = await call('/api/outbox?status=manual');
assert.equal(r.data.filter((x) => x.client_id === client.id && x.template_key === 'lesson_reminder').length, 1, 'no duplicates');

// Dashboard + users
r = await call('/api/dashboard');
assert.ok(Array.isArray(r.data.newLeads));
r = await call('/api/users', 'POST', { email: `m${Date.now()}@test.local`, role: 'manager' });
assert.equal(r.status, 201);
r = await call('/api/users', 'POST', { email: 'bad', role: 'manager' });
assert.equal(r.status, 400);

// Static page has security headers
const page = await fetch(BASE + '/');
assert.equal(page.status, 200);
assert.match(page.headers.get('content-security-policy') || '', /frame-ancestors 'none'/);

// ---------- v0.3 ----------
const SITE = { origin: 'https://linasmusicgroup.org' };
r = await call('/api/public/options', 'GET', null, SITE);
assert.equal(r.status, 200); assert.equal(r.data.teachers.length >= 4, true);
const elenaP = r.data.teachers.find((t) => t.name.startsWith('Елена'));
// find a weekday ~10 days ahead
let bookDate = new Date(Date.now() + 10 * 86400_000);
while (bookDate.getUTCDay() === 0) bookDate = new Date(bookDate.getTime() + 86400_000);
const ds = bookDate.toISOString().slice(0, 10);
r = await call(`/api/public/slots?date=${ds}&teacher_id=${elenaP.id}&subject=drums`, 'GET', null, SITE);
assert.equal(r.status, 200); assert.ok(r.data.length > 3, 'drum slots'); assert.equal(r.data[0].offline, true);
assert.equal(r.data[0].hall_id, undefined, 'clients do not see halls');
const slot = r.data[2];
const phone = `+48 5${String(Date.now()).slice(-8)}`;
r = await call('/api/public/book', 'POST', { name: 'Ola Test', phone, teacher_id: elenaP.id, subject: 'drums', starts_at: slot.starts_at, format: 'offline', src: 'site' }, SITE);
assert.equal(r.status, 201, JSON.stringify(r.data)); assert.match(r.data.calendar.google, /calendar\.google\.com/);
const ics = await fetch(r.data.calendar.ics); assert.match(await ics.text(), /BEGIN:VCALENDAR/);
// same hour again: Rock (only drum hall) is taken and Elena is busy → refused
r = await call('/api/public/book', 'POST', { name: 'Ola 2', phone: '+48 511 111 112', teacher_id: elenaP.id, subject: 'drums', starts_at: slot.starts_at, format: 'offline' }, SITE);
assert.equal(r.status, 409);
r = await call(`/api/public/slots?date=${ds}&teacher_id=${elenaP.id}&subject=drums`, 'GET', null, SITE);
assert.ok(!r.data.find((x) => x.starts_at === slot.starts_at), 'taken hour disappears');
r = await call('/api/public/book', 'POST', { name: 'Evil', phone: '1', teacher_id: elenaP.id, subject: 'drums', starts_at: slot.starts_at }, { origin: 'https://evil.example' });
assert.equal(r.status, 403);
// pending booking shows on dashboard; confirm it
r = await call('/api/dashboard');
const pend = r.data.pending.find((e) => e.starts_at === slot.starts_at);
assert.ok(pend && pend.status === 'pending');
assert.ok('remindersTomorrow' in r.data && Array.isArray(r.data.hotWindows));
r = await call(`/api/events/${pend.id}`, 'PATCH', { status: 'scheduled' });
assert.equal(r.data.status, 'scheduled');
// cancel → becomes a hot window
r = await call(`/api/events/${pend.id}`, 'PATCH', { status: 'cancelled' });
r = await call('/api/hot-windows');
assert.ok(r.data.find((w) => w.starts_at === slot.starts_at && w.teacher_id === elenaP.id), 'hot window');

// Inbox, drafts, notes
const ola = (await call(`/api/clients?q=${encodeURIComponent('Ola Test')}`)).data[0];
r = await call(`/api/clients/${ola.id}/messages`, 'POST', { body: 'Чернетка', direction: 'draft' });
assert.equal(r.status, 201); const draftId = r.data.id;
r = await call(`/api/messages/${draftId}`, 'PATCH', { body: 'Чернетка 2' });
assert.equal(r.data.body, 'Чернетка 2');
r = await call('/api/inbox?filter=drafts');
assert.ok(r.data.find((c) => c.id === ola.id));
r = await call(`/api/clients/${ola.id}/messages`, 'POST', { body: 'Привіт', direction: 'out', channel: 'telegram', draft_id: draftId });
assert.equal(r.status, 502, 'no Telegram yet → failed, shown to the team');
r = await call(`/api/clients/${ola.id}`);
assert.ok(r.data.reach && r.data.reach.best === 'manual');
r = await call(`/api/clients/${ola.id}/ai`, 'POST', {});
assert.equal(r.status, 503, 'AI needs a key');
r = await call(`/api/clients/${ola.id}`, 'PATCH', { tags: 'барабани, постійний', birthday: '2001-05-04', telegram_id: 'hack' });
assert.equal(r.data.tags, 'барабани, постійний'); assert.equal(r.data.telegram_id, null);

// Regular student: Mondays 18:00 guitar with Sergey
const teachers2 = (await call('/api/teachers')).data;
const sergey = teachers2.find((t) => t.name.startsWith('Сергей'));
r = await call('/api/series', 'POST', { client_id: ola.id, teacher_id: sergey.id, subject: 'guitar', format: 'offline', weekday: 1, start_time: '08:00', duration: 60, starts_on: ds });
assert.equal(r.status, 201, JSON.stringify(r.data)); assert.ok(r.data.stats.created >= 6, JSON.stringify(r.data.stats));
const sid = r.data.id;
r = await call(`/api/series/${sid}`, 'PATCH', { start_time: '08:30' });
assert.ok(r.data.stats.removed >= 6 && r.data.stats.created >= 6);
r = await call(`/api/series/${sid}`, 'PATCH', { active: 0 });
assert.equal(r.data.stats.created, 0);

// Broadcast preview
r = await call('/api/broadcasts/preview', 'POST', { audience: { subject: 'drums' } });
assert.ok(r.data.total >= 1);
r = await call('/api/broadcasts', 'POST', { body: 'Привіт, {name}!', audience: {} });
assert.equal(r.status, 400, 'needs confirm');

// Settings
r = await call('/api/settings', 'PATCH', { sheet_id: 'https://docs.google.com/spreadsheets/d/1AbCdEfGhIjKlMnOpQrStUvWxYz012345/edit' });
r = await call('/api/settings');
assert.equal(r.data.settings.sheet_id, '1AbCdEfGhIjKlMnOpQrStUvWxYz012345');
await call('/api/settings', 'PATCH', { sheet_id: '' });

// Telegram webhook: wrong secret refused; right secret creates client with Telegram id + nickname
r = await fetch(BASE + '/api/hooks/telegram', { method: 'POST', body: '{}', headers: { 'content-type': 'application/json' } });
assert.equal(r.status, 403);
const tgId = Date.now();
const upd = { message: { message_id: 7, chat: { id: tgId, type: 'private' }, from: { id: tgId, first_name: 'Ira', username: 'ira_sings', language_code: 'uk' }, text: 'Хочу на вокал у суботу' } };
r = await fetch(BASE + '/api/hooks/telegram', { method: 'POST', body: JSON.stringify(upd), headers: { 'content-type': 'application/json', 'x-telegram-bot-api-secret-token': 'test-secret' } });
assert.equal(r.status, 200);
await fetch(BASE + '/api/hooks/telegram', { method: 'POST', body: JSON.stringify(upd), headers: { 'content-type': 'application/json', 'x-telegram-bot-api-secret-token': 'test-secret' } });
r = await call('/api/inbox?filter=unread');
const ira = r.data.find((c) => c.telegram_id === String(tgId));
assert.ok(ira && ira.telegram === '@ira_sings' && ira.unread === 1, 'telegram client, no duplicate');
r = await call(`/api/clients/${ira.id}`);
assert.equal(r.data.reach.best, 'manual'); // bot token not set locally
console.log('E2E smoke: all checks passed ✅');
