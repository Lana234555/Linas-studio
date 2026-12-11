import test from 'node:test';
import assert from 'node:assert/strict';
import { localToIso, localParts, calendarLinks } from '../public/shared/time.js';
import { computeSlots, hotWindows, seriesOccurrences, workHours } from '../public/shared/slots.js';
import { verifyTelegramInitData, verifyMetaSignature } from '../src/hooks.js';
import { parseDate, parseTime, parseWhat } from '../src/sheets.js';

const TZ = 'Europe/Warsaw';
const halls = [
  { id: 1, name: 'Jazz', equipment: 'vocal,piano,guitar' }, { id: 2, name: 'Blues', equipment: 'vocal,guitar' },
  { id: 3, name: 'Country', equipment: 'vocal,piano,guitar' }, { id: 4, name: 'Rock', equipment: 'vocal,piano,drums,guitar' }];
const teachers = [{ id: 1, name: 'Лина', subjects: 'vocal', online: 1, offline: 1 }, { id: 3, name: 'Елена', subjects: 'vocal,piano,drums', online: 1, offline: 1 }];

test('Warsaw time ↔ UTC incl. summer time', () => {
  assert.equal(localToIso('2026-12-15', '17:00', TZ), '2026-12-15T16:00:00.000Z');
  assert.equal(localToIso('2026-07-15', '17:00', TZ), '2026-07-15T15:00:00.000Z');
  assert.equal(localParts('2026-12-15T16:00:00.000Z', TZ).time, '17:00');
});

test('slots: offline when a suitable hall is free, online-only otherwise', () => {
  const now = new Date('2026-12-01T00:00:00Z');
  const s = localToIso('2026-12-15', '17:00', TZ);
  const e = localToIso('2026-12-15', '18:00', TZ);
  const events = [{ id: 9, kind: 'hall', hall_id: 4, starts_at: s, ends_at: e, status: 'scheduled' }];
  const slots = computeSlots({ date: '2026-12-15', teacher_id: 3, subject: 'drums', tz: TZ, now }, { halls, teachers, events });
  const at17 = slots.find((x) => x.time === '17:00');
  assert.equal(at17.offline, false); assert.equal(at17.online, true);
  assert.equal(slots.find((x) => x.time === '16:00').offline, true);
  // Sunday: day off by default
  assert.equal(computeSlots({ date: '2026-12-13', teacher_id: 3, subject: 'drums', tz: TZ, now }, { halls, teachers, events: [] }).length, 0);
  // teacher does not teach the subject
  assert.equal(computeSlots({ date: '2026-12-15', teacher_id: 1, subject: 'drums', tz: TZ, now }, { halls, teachers, events: [] }).length, 0);
  assert.deepEqual(workHours({ work_hours: '{"2":"12:00-14:00"}' }, 2), ['12:00', '14:00']);
});

test('hot windows: cancelled lesson with a free teacher', () => {
  const now = new Date('2026-12-01T00:00:00Z');
  const s = localToIso('2026-12-15', '17:00', TZ);
  const e = localToIso('2026-12-15', '18:00', TZ);
  const cancelled = [{ id: 1, kind: 'lesson', teacher_id: 1, subject: 'vocal', starts_at: s, ends_at: e, status: 'cancelled' }];
  assert.equal(hotWindows(cancelled, { halls, teachers, events: [] }, now).length, 1);
  const busy = [{ id: 2, kind: 'lesson', teacher_id: 1, subject: 'vocal', format: 'online', starts_at: s, ends_at: e, status: 'scheduled' }];
  assert.equal(hotWindows(cancelled, { halls, teachers, events: busy }, now).length, 0, 'slot already taken');
});

test('regular student: every Monday', () => {
  const occ = seriesOccurrences({ weekday: 1, start_time: '18:00', duration: 45, starts_on: '2026-12-01' }, '2026-12-01', '2026-12-31', TZ);
  assert.deepEqual(occ.map((o) => o.date), ['2026-12-07', '2026-12-14', '2026-12-21', '2026-12-28']);
  assert.equal(occ[0].starts_at, '2026-12-07T17:00:00.000Z');
});

test('calendar links', () => {
  const c = calendarLinks({ title: 'Урок', starts_at: '2026-12-15T16:00:00.000Z', ends_at: '2026-12-15T17:00:00.000Z' });
  assert.match(c.google, /dates=20261215T160000Z\/20261215T170000Z/);
  assert.match(c.ics, /DTSTART:20261215T160000Z/);
});

async function hmacHex(key, msg) {
  const k = await crypto.subtle.importKey('raw', typeof key === 'string' ? new TextEncoder().encode(key) : key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(msg)));
}
test('Telegram Mini App data is verified', async () => {
  const bot = '123:ABC';
  const user = JSON.stringify({ id: 42, username: 'ira' });
  const auth = Math.floor(Date.now() / 1000);
  const dcs = `auth_date=${auth}\nuser=${user}`;
  const secret = await hmacHex('WebAppData', bot);
  const hash = [...await hmacHex(secret, dcs)].map((b) => b.toString(16).padStart(2, '0')).join('');
  const init = new URLSearchParams({ user, auth_date: String(auth), hash }).toString();
  assert.equal((await verifyTelegramInitData(init, bot)).id, 42);
  assert.equal(await verifyTelegramInitData(init.replace('ira', 'eve'), bot), null);
  assert.equal(await verifyTelegramInitData(init, '999:XYZ'), null);
});

test('Instagram signature', async () => {
  const sig = [...await hmacHex('appsecret', '{"a":1}')].map((b) => b.toString(16).padStart(2, '0')).join('');
  assert.equal(await verifyMetaSignature('{"a":1}', `sha256=${sig}`, 'appsecret'), true);
  assert.equal(await verifyMetaSignature('{"a":2}', `sha256=${sig}`, 'appsecret'), false);
});

test('sheet rows typed by people', () => {
  assert.equal(parseDate('15.12.2026'), '2026-12-15');
  assert.equal(parseDate('5/1/27'), '2027-01-05');
  assert.equal(parseTime('9:30'), '09:30');
  assert.deepEqual(parseWhat('Пробний вокал'), { kind: 'trial', subject: 'vocal' });
  assert.equal(parseWhat('особисте').kind, 'block');
  assert.equal(parseWhat('Оренда').kind, 'hall');
  assert.deepEqual(parseWhat('', { subjects: 'guitar' }), { kind: 'lesson', subject: 'guitar' });
});
