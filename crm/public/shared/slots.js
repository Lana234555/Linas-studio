// Free hours for clients, "hot windows" and regular-student occurrences.
// Shared by the Worker, the CRM page and the demo.
import { checkBooking, SUBJECTS } from './booking.js';
import { localToIso, addDays, weekdayOf, addMinutes } from './time.js';

const list = (v) => String(v || '').split(',').map((s) => s.trim()).filter(Boolean);

export const DEFAULT_HOURS = { 1: '10:00-21:00', 2: '10:00-21:00', 3: '10:00-21:00', 4: '10:00-21:00', 5: '10:00-21:00', 6: '10:00-18:00', 0: '' };

/** Teacher working hours for a weekday → [from, to] 'HH:MM' or null (day off). */
export function workHours(teacher, weekday) {
  let map = DEFAULT_HOURS;
  if (teacher?.work_hours) {
    try { map = typeof teacher.work_hours === 'string' ? JSON.parse(teacher.work_hours) : teacher.work_hours; } catch { /* keep default */ }
  }
  const v = map[weekday] ?? map[String(weekday)] ?? '';
  const m = String(v).match(/^(\d{1,2}:\d{2})\s*-\s*(\d{1,2}:\d{2})$/);
  return m ? [m[1].padStart(5, '0'), m[2].padStart(5, '0')] : null;
}

const toMin = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
const toTime = (n) => `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`;

/**
 * Free hours of one teacher on one day for one subject.
 * Each slot says whether the lesson can be offline (a suitable hall is free) or only online.
 */
export function computeSlots({ date, teacher_id, subject, duration = 60, tz, now = new Date(), minLeadMinutes = 120, step = 60 }, ctx) {
  const teacher = ctx.teachers.find((t) => Number(t.id) === Number(teacher_id) && t.active !== 0);
  if (!teacher || !list(teacher.subjects).includes(subject)) return [];
  const hours = workHours(teacher, weekdayOf(date));
  if (!hours) return [];
  const earliest = now.getTime() + minLeadMinutes * 60_000;
  const out = [];
  for (let t = toMin(hours[0]); t + duration <= toMin(hours[1]); t += step) {
    const starts_at = localToIso(date, toTime(t), tz);
    if (Date.parse(starts_at) < earliest) continue;
    const ends_at = addMinutes(starts_at, duration);
    const c = checkBooking({ kind: 'lesson', teacher_id: teacher.id, subject, format: 'offline', hall_id: null, starts_at, ends_at }, ctx);
    if (c.teacherBusy) continue;
    const offline = !!teacher.offline && c.freeHalls.length > 0;
    const online = !!teacher.online;
    if (!offline && !online) continue;
    out.push({ time: toTime(t), starts_at, ends_at, offline, online, hall_id: offline ? c.freeHalls[0] : null });
  }
  return out;
}

/**
 * Hot windows: future lessons that were cancelled while the teacher is still free at that time.
 * Admins can announce them or book someone else.
 */
export function hotWindows(cancelled, ctx, now = new Date()) {
  const seen = new Set();
  const out = [];
  for (const e of cancelled) {
    if (e.status !== 'cancelled' || !e.teacher_id || !['lesson', 'trial'].includes(e.kind)) continue;
    if (Date.parse(e.starts_at) <= now.getTime()) continue;
    const key = `${e.teacher_id}|${e.starts_at}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const teacher = ctx.teachers.find((t) => Number(t.id) === Number(e.teacher_id));
    if (!teacher || teacher.active === 0) continue;
    const subject = e.subject || list(teacher.subjects)[0];
    const c = checkBooking({ kind: 'lesson', teacher_id: teacher.id, subject, format: 'offline', hall_id: null,
      starts_at: e.starts_at, ends_at: e.ends_at, id: e.id }, ctx);
    if (c.teacherBusy) continue;
    const offline = !!teacher.offline && c.freeHalls.length > 0;
    if (!offline && !teacher.online) continue;
    out.push({ event_id: e.id, teacher_id: teacher.id, teacher_name: teacher.name, teacher_color: teacher.color,
      subject, subject_name: SUBJECTS[subject] || subject, starts_at: e.starts_at, ends_at: e.ends_at,
      offline, online: !!teacher.online, hall_id: offline ? c.freeHalls[0] : null });
  }
  return out.sort((a, b) => a.starts_at.localeCompare(b.starts_at));
}

/** Dates (and UTC times) of a regular student's lessons between two local dates. */
export function seriesOccurrences(s, fromDate, toDate, tz) {
  const out = [];
  let d = s.starts_on > fromDate ? s.starts_on : fromDate;
  const last = s.ends_on && s.ends_on < toDate ? s.ends_on : toDate;
  // jump to the first matching weekday
  d = addDays(d, (Number(s.weekday) - weekdayOf(d) + 7) % 7);
  for (; d <= last; d = addDays(d, 7)) {
    const starts_at = localToIso(d, s.start_time, tz);
    out.push({ date: d, starts_at, ends_at: addMinutes(starts_at, Number(s.duration) || 60) });
  }
  return out;
}
