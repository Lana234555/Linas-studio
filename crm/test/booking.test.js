import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkBooking } from '../public/shared/booking.js';

const halls = [
  { id: 1, name: 'Jazz', equipment: 'vocal,piano,guitar' },
  { id: 2, name: 'Blues', equipment: 'vocal,guitar' },
  { id: 3, name: 'Country', equipment: 'vocal,piano,guitar' },
  { id: 4, name: 'Rock', equipment: 'vocal,piano,drums,guitar' },
];
const teachers = [
  { id: 1, name: 'Ліна', subjects: 'vocal', online: 1, offline: 1 },
  { id: 3, name: 'Олена', subjects: 'vocal,piano,drums', online: 1, offline: 1 },
];
const T = (h) => `2026-12-10T${String(h).padStart(2, '0')}:00:00.000Z`;
const ev = (o) => ({ kind: 'lesson', format: 'offline', starts_at: T(10), ends_at: T(11), ...o });

test('offline lesson in a free suitable hall is ok', () => {
  const r = checkBooking(ev({ teacher_id: 1, subject: 'vocal', hall_id: 2 }), { halls, teachers, events: [] });
  assert.ok(r.ok, r.errors.join());
  assert.deepEqual(r.freeHalls, [1, 2, 3, 4]);
});
test('drums only in Rock', () => {
  const r = checkBooking(ev({ teacher_id: 3, subject: 'drums', hall_id: 1 }), { halls, teachers, events: [] });
  assert.ok(!r.ok); assert.deepEqual(r.freeHalls, [4]);
});
test('teacher cannot teach a subject they do not teach', () => {
  const r = checkBooking(ev({ teacher_id: 1, subject: 'piano', hall_id: 1 }), { halls, teachers, events: [] });
  assert.match(r.errors.join(), /не викладає/);
});
test('all halls busy → suggest online, online booking is ok', () => {
  const events = halls.map((h, i) => ({ id: 100 + i, kind: 'hall', hall_id: h.id, format: 'offline', starts_at: T(9), ends_at: T(12) }));
  const off = checkBooking(ev({ teacher_id: 1, subject: 'vocal', hall_id: 1 }), { halls, teachers, events });
  assert.ok(!off.ok); assert.ok(off.suggestOnline);
  const on = checkBooking(ev({ teacher_id: 1, subject: 'vocal', format: 'online' }), { halls, teachers, events });
  assert.ok(on.ok, on.errors.join());
});
test('teacher double booking is refused, even online', () => {
  const events = [{ id: 9, kind: 'lesson', teacher_id: 1, format: 'online', starts_at: T(10), ends_at: T(11) }];
  const r = checkBooking(ev({ teacher_id: 1, subject: 'vocal', format: 'online' }), { halls, teachers, events });
  assert.ok(!r.ok); assert.ok(r.teacherBusy); assert.ok(!r.suggestOnline);
});
test('hall rental conflicts with a lesson in that hall; cancelled and touching bookings do not', () => {
  const events = [{ id: 9, kind: 'lesson', teacher_id: 1, hall_id: 4, format: 'offline', starts_at: T(10), ends_at: T(11) },
    { id: 10, kind: 'hall', hall_id: 3, starts_at: T(10), ends_at: T(11), status: 'cancelled' },
    { id: 11, kind: 'hall', hall_id: 2, starts_at: T(11), ends_at: T(12) }];
  assert.ok(!checkBooking({ kind: 'hall', hall_id: 4, starts_at: T(10), ends_at: T(11) }, { halls, teachers, events }).ok);
  assert.ok(checkBooking({ kind: 'hall', hall_id: 3, starts_at: T(10), ends_at: T(11) }, { halls, teachers, events }).ok);
  assert.ok(checkBooking({ kind: 'hall', hall_id: 2, starts_at: T(10), ends_at: T(11) }, { halls, teachers, events }).ok);
});
test('editing a booking does not clash with itself', () => {
  const events = [{ id: 5, kind: 'hall', hall_id: 1, starts_at: T(10), ends_at: T(11) }];
  assert.ok(checkBooking({ id: 5, kind: 'hall', hall_id: 1, starts_at: T(10), ends_at: T(11) }, { halls, teachers, events }).ok);
});
