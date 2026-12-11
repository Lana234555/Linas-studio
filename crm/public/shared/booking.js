// Booking rules shared by the server (Worker) and the web page.
// Halls, teachers and subjects come from the database; this file only decides what is allowed.

export const SUBJECTS = { vocal: 'Вокал', piano: 'Фортепіано', drums: 'Барабани', guitar: 'Гітара' };
export const KINDS = { lesson: 'Урок', trial: 'Пробний урок', hall: 'Оренда залу', block: 'Зайнято (особисте)' };
export const STATUSES = { pending: 'Чекає підтвердження', scheduled: 'Заплановано', done: 'Відбулося', cancelled: 'Скасовано' };
export const FORMATS = { offline: 'Офлайн', online: 'Онлайн' };

const list = (v) => (Array.isArray(v) ? v : String(v || '').split(',').map((s) => s.trim()).filter(Boolean));
export const overlaps = (a, b) => a.starts_at < b.ends_at && b.starts_at < a.ends_at;

/**
 * Checks a booking against the schedule.
 * @param ev {kind, teacher_id, subject, format, hall_id, starts_at, ends_at, id?}
 * @param ctx {halls, teachers, events}  events = existing bookings (any range; filtered here)
 * @returns {ok, errors[], freeHalls[], busyHalls[], unsuitableHalls[], teacherBusy, suggestOnline}
 */
export function checkBooking(ev, { halls, teachers, events }) {
  const errors = [];
  const isLesson = ev.kind === 'lesson' || ev.kind === 'trial';
  const hasTime = ev.starts_at && ev.ends_at;
  if (!hasTime) errors.push('Вкажіть дату й час');
  else if (ev.ends_at <= ev.starts_at) errors.push('Кінець має бути пізніше за початок');

  const others = hasTime ? events.filter((e) => e.status !== 'cancelled' && e.id !== ev.id && overlaps(e, ev)) : [];
  const activeHalls = halls.filter((h) => h.active !== 0);
  const busyHallIds = new Set(others.filter((e) => e.hall_id && e.format !== 'online').map((e) => Number(e.hall_id)));

  let teacher = null;
  let teacherBusy = null;
  if (isLesson) {
    teacher = teachers.find((t) => Number(t.id) === Number(ev.teacher_id));
    if (!teacher) errors.push('Оберіть викладача');
    else {
      if (!ev.subject) errors.push('Оберіть предмет');
      else if (!list(teacher.subjects).includes(ev.subject)) errors.push(`${teacher.name} не викладає «${SUBJECTS[ev.subject] || ev.subject}»`);
      teacherBusy = others.find((e) => Number(e.teacher_id) === Number(teacher.id)) || null;
      if (teacherBusy) errors.push(`${teacher.name} у цей час зайнята іншим уроком`);
      if (ev.format === 'online' && !teacher.online) errors.push(`${teacher.name} не працює онлайн`);
      if (ev.format !== 'online' && !teacher.offline) errors.push(`${teacher.name} працює лише онлайн`);
    }
  }

  const suitable = (h) => !isLesson || !ev.subject || list(h.equipment).includes(ev.subject);
  const freeHalls = activeHalls.filter((h) => suitable(h) && !busyHallIds.has(Number(h.id))).map((h) => Number(h.id));
  const busyHalls = activeHalls.filter((h) => busyHallIds.has(Number(h.id))).map((h) => Number(h.id));
  const unsuitableHalls = activeHalls.filter((h) => !suitable(h)).map((h) => Number(h.id));

  const needsHall = ev.kind === 'hall' || (isLesson && ev.format !== 'online');
  if (needsHall && hasTime) {
    const hall = activeHalls.find((h) => Number(h.id) === Number(ev.hall_id));
    if (!hall) errors.push(freeHalls.length ? 'Оберіть зал' : 'У цей час немає вільного залу');
    else if (busyHallIds.has(Number(hall.id))) errors.push(`Зал «${hall.name}» у цей час зайнятий`);
    else if (!suitable(hall)) errors.push(`У залі «${hall.name}» немає умов для «${SUBJECTS[ev.subject]}»`);
  }

  if (ev.kind === 'block') {
    // Personal time of a teacher (e.g. from the Google Sheet): never refused, only reported.
    const te = errors.filter((e) => e.startsWith('Вкажіть') || e.startsWith('Кінець'));
    const tBusy = ev.teacher_id ? others.some((e) => Number(e.teacher_id) === Number(ev.teacher_id)) : false;
    return { ok: te.length === 0, errors: te, freeHalls, busyHalls, unsuitableHalls, teacherBusy: tBusy, suggestOnline: false };
  }
  const suggestOnline = isLesson && !!teacher && !teacherBusy && !!teacher.online && freeHalls.length === 0;
  return { ok: errors.length === 0, errors, freeHalls, busyHalls, unsuitableHalls, teacherBusy: !!teacherBusy, suggestOnline };
}
