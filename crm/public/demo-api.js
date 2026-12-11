// Demo mode: an in-browser copy of the CRM server with invented data.
// Used only for the preview link; the real CRM talks to the Cloudflare server.
import { checkBooking, SUBJECTS } from './shared/booking.js';
import { computeSlots, hotWindows, seriesOccurrences } from './shared/slots.js';
import { localParts, addDays, calendarLinks } from './shared/time.js';

const TZ = 'Europe/Warsaw';
const now = new Date();
const iso = (d) => new Date(d).toISOString();
const at = (dayOffset, h, m = 0) => { const d = new Date(now); d.setDate(d.getDate() + dayOffset); d.setHours(h, m, 0, 0); return iso(d); };
const minsAgo = (m) => iso(now.getTime() - m * 60000);
let seq = 1000;

const db = {
  users: [{ id: 1, email: 'lana@linasmusicgroup.org', name: 'Лана', role: 'admin', active: 1, created_at: minsAgo(9000) },
    { id: 2, email: 'admin@linasmusicgroup.org', name: 'Адміністратор', role: 'manager', active: 1, created_at: minsAgo(8000) }],
  halls: [
    { id: 1, name: 'Jazz', sqm: 20, capacity: 6, equipment: 'vocal,piano,guitar', features: 'Колонка, мікрофон, фортепіано Roland, планшет з мінусами, Wi-Fi', price_hour: 70, color: '#00c4b3', sort: 1, active: 1 },
    { id: 2, name: 'Blues', sqm: 10, capacity: 3, equipment: 'vocal,guitar', features: 'Акустична обробка, звукоізоляція, запис голосу', price_hour: 70, color: '#5b8def', sort: 2, active: 1 },
    { id: 3, name: 'Country', sqm: 20, capacity: 8, equipment: 'vocal,piano,guitar', features: 'Фортепіано, групові заняття, вокал', price_hour: 70, color: '#d4a017', sort: 3, active: 1 },
    { id: 4, name: 'Rock', sqm: 30, capacity: 15, equipment: 'vocal,piano,drums,guitar', features: 'Електронні барабани, фортепіано, світло, до 15 осіб', price_hour: 70, color: '#e5534b', sort: 4, active: 1 },
  ],
  teachers: [
    { id: 1, name: 'Лина Поверга', subjects: 'vocal', online: 1, offline: 1, color: '#d4a017', photo: 'photo/teachers/lina.jpg', sort: 1, active: 1 },
    { id: 2, name: 'Катерина Корниюк', subjects: 'vocal,piano', online: 1, offline: 1, color: '#a970ff', photo: 'photo/teachers/kateryna.jpg', sort: 2, active: 1 },
    { id: 3, name: 'Елена Люшневская', subjects: 'vocal,piano,drums', online: 1, offline: 1, color: '#ff7aa8', photo: 'photo/teachers/ilona.jpg', sort: 3, active: 1 },
    { id: 4, name: 'Сергей Панасенко', subjects: 'guitar', online: 1, offline: 1, color: '#4fc3f7', photo: 'photo/teachers/sergey.jpg', sort: 4, active: 1 },
  ],
  clients: [
    { id: 1, name: 'Марія Коваль', phone: '+48 512 340 118', instagram: '@maria.sings', instagram_id: '17841400000001', source: 'instagram', language: 'uk', tags: 'абонемент', birthday: '1996-03-14' },
    { id: 2, name: 'Олег Бондар', phone: '+48 601 220 914', telegram: '@oleg_drums', telegram_id: '511223344', source: 'telegram', language: 'ru' },
    { id: 3, name: 'Anna Nowak', phone: '+48 733 105 662', email: 'anna.nowak@example.com', source: 'site', language: 'pl' },
    { id: 4, name: 'Дарина Савчук', phone: '+48 519 770 301', instagram: '@daryna.s', instagram_id: '17841400000004', source: 'instagram', language: 'uk' },
    { id: 5, name: 'Гурт «Північ»', phone: '+48 692 004 515', telegram: '@pivnich_band', telegram_id: '622334455', source: 'telegram', language: 'uk', tags: 'гурт', notes: 'Репетиції щочетверга, 5 осіб, свої гітари' },
    { id: 6, name: 'Тимур Алієв', phone: '+48 788 411 090', telegram: '@timur_g', telegram_id: '733445566', source: 'site', language: 'ru' },
    { id: 7, name: 'Софія Мельник (9 років)', phone: '+48 530 118 742', instagram: '@melnyk_mama', source: 'instagram', language: 'uk', tags: 'дитина', notes: 'Приводить мама, Ірина' },
    { id: 8, name: 'Вікторія', instagram: '@vika_music', instagram_id: '17841400000008', source: 'instagram', language: 'uk' },
    { id: 9, name: 'Максим', telegram: '@max_beat', telegram_id: '844556677', source: 'telegram', language: 'ru' },
    { id: 10, name: 'Ewa Kowalska', phone: '+48 600 777 121', source: 'site', language: 'pl' },
  ].map((c) => ({ created_at: minsAgo(20000 + c.id * 900), updated_at: minsAgo(500), unread: 0, last_message_at: null, ...c })),
  leads: [
    { id: 1, client_id: 8, name: 'Вікторія', contact_pref: '@vika_music', source: 'instagram', subject: 'vocal', format_pref: 'offline', message: 'Добрий день! Хочу на вокал, ніколи не займалась. Скільки коштує пробне?', status: 'new', created_at: minsAgo(14) },
    { id: 2, name: 'Andrzej', phone: '+48 600 300 200', source: 'site', subject: 'guitar', message: 'Chcę nauczyć się grać na gitarze, wieczorami po 18.', status: 'new', created_at: minsAgo(52) },
    { id: 3, client_id: 9, name: 'Максим', contact_pref: '@max_beat', source: 'telegram', subject: 'drums', format_pref: 'offline', message: 'Цікавлять барабани для сина, 12 років', status: 'new', created_at: minsAgo(130) },
    { id: 4, name: 'Олена К.', contact_pref: '@olena.k', source: 'instagram', subject: 'piano', format_pref: 'online', message: 'Чи можна займатися фортепіано онлайн? Я в Кракові', status: 'in_progress', created_at: minsAgo(400) },
    { id: 5, name: 'Гурт «Вітер»', contact_pref: '@viter_band', source: 'telegram', message: 'Потрібен зал для репетиції в суботу на 3 години', status: 'in_progress', created_at: minsAgo(900) },
    { id: 6, name: 'Дарина Савчук', phone: '+48 519 770 301', source: 'instagram', subject: 'vocal', status: 'trial', client_id: 4, created_at: minsAgo(3000) },
    { id: 7, name: 'Марія Коваль', source: 'instagram', subject: 'vocal', status: 'won', client_id: 1, created_at: minsAgo(30000) },
    { id: 8, name: 'Ігор', source: 'site', subject: 'guitar', message: 'Дорого, подумаю', status: 'lost', lost_reason: 'Ціна', created_at: minsAgo(9000) },
    { id: 9, client_id: 10, name: 'Ewa Kowalska', phone: '+48 600 777 121', source: 'site', subject: 'piano', format_pref: 'offline', message: 'Самозапис: Фортепіано', status: 'trial', created_at: minsAgo(25) },
  ].map((l) => ({ updated_at: l.created_at, ...l })),
  messages: [],
  events: [],
  series: [],
  reminders: [
    { id: 1, title: 'Передзвонити гурту «Вітер» щодо суботи', due_at: minsAgo(30), lead_id: 5, status: 'pending' },
    { id: 2, title: 'Надіслати Олені К. вільні слоти онлайн', due_at: at(0, 18), lead_id: 4, status: 'pending' },
    { id: 3, title: 'Продовжити абонемент Марії Коваль', due_at: at(1, 12), client_id: 1, status: 'pending' },
  ],
  templates: [
    { id: 1, key: 'lesson_reminder', name: 'Нагадування про заняття (за 24 год)', channel: 'any', body: 'Здравствуйте, {name}! Напоминаем о занятии: {title} — {date} в {time}, {place}. Преподаватель: {teacher}. До встречи в Lina\'s Music Studio! Если планы изменились, пожалуйста, напишите нам.', active: 1 },
    { id: 2, key: 'new_lead_ack', name: 'Відповідь на нову заявку', channel: 'any', body: 'Здравствуйте, {name}! Спасибо за заявку в Lina\'s Music Studio. Мы свяжемся с вами в ближайшее время.', active: 1 },
    { id: 3, key: 'booking_received', name: 'Клієнт сам записався (чекає підтвердження)', channel: 'any', body: 'Здравствуйте, {name}! Мы получили вашу запись: {title} — {date} в {time}, {place}. Администратор скоро подтвердит её.', active: 1 },
    { id: 4, key: 'booking_confirmed', name: 'Запис підтверджено', channel: 'any', body: 'Готово, {name}! Ваша запись подтверждена: {title} — {date} в {time}, {place}. Преподаватель: {teacher}. Добавить в календарь: {calendar}', active: 1 },
    { id: 5, key: 'hot_window', name: 'Гаряче вікно (оголошення)', channel: 'any', body: '🔥 Освободилось место: {subject} с преподавателем {teacher}, {date} в {time} ({place}). Напишите нам, чтобы записаться!', active: 1 },
  ],
  outbox: [],
  broadcasts: [{ id: 1, title: 'Новорічний концерт учнів', body: 'Здравствуйте, {name}! 27 декабря — новогодний концерт наших учеников 🎄 Приходите поддержать!', audience: '{}', recipients: 6, created_at: minsAgo(4000), created_by: 'lana@linasmusicgroup.org' }],
  settings: { reminder_hours: '24', booking_days_ahead: '21', booking_min_lead_minutes: '120', series_weeks_ahead: '8', sheet_id: '1AbCdEfGh-демо-таблиця', sheet_export_tab: 'CRM Розклад', sheet_import_tab: 'Записи з таблиці' },
};

// conversations
const msg = (o) => db.messages.push({ id: ++seq, status: o.direction === 'in' ? 'received' : 'sent', ai: 0, ...o });
msg({ client_id: 8, direction: 'in', channel: 'instagram', body: 'Добрий день! Хочу на вокал, ніколи не займалась. Скільки коштує пробне? І чи можна в суботу зранку?', created_at: minsAgo(14) });
msg({ client_id: 9, direction: 'in', channel: 'telegram', body: 'Здравствуйте. Интересуют барабаны для сына, 12 лет. Есть что-то после школы, часов в 16?', created_at: minsAgo(130) });
msg({ client_id: 1, direction: 'in', channel: 'instagram', body: 'Привіт! Можна в понеділок перенести урок на 11:00?', created_at: minsAgo(260) });
msg({ client_id: 1, direction: 'out', channel: 'instagram', body: 'Привіт, Маріє! Так, 11:00 вільно, переносимо 💛', author_email: 'admin@linasmusicgroup.org', created_at: minsAgo(250) });
msg({ client_id: 2, direction: 'out', channel: 'telegram', body: 'Здравствуйте, Олег! Напоминаем о занятии: урок барабанов — завтра в 14:00, зал Rock.', author_email: 'system', created_at: minsAgo(60) });
msg({ client_id: 2, direction: 'in', channel: 'telegram', body: 'Спасибо, буду 👍', created_at: minsAgo(40) });
msg({ client_id: 10, direction: 'note', channel: 'site', body: '📅 Клієнт сам записався: Пробний · Фортепіано. Чекає підтвердження.', author_email: 'system', created_at: minsAgo(25) });
msg({ client_id: 5, direction: 'note', channel: 'note', body: 'Хочуть Rock, бо там барабани. Перезвонити у четвер.', author_email: 'lana@linasmusicgroup.org', created_at: minsAgo(800) });
for (const c of db.clients) {
  const last = db.messages.filter((m) => m.client_id === c.id && m.direction !== 'draft').map((m) => m.created_at).sort().pop();
  c.last_message_at = last || null;
}
db.clients.find((c) => c.id === 8).unread = 1;
db.clients.find((c) => c.id === 9).unread = 1;
db.clients.find((c) => c.id === 10).unread = 1;

// bookings: today has a moment (17:00–18:00) when all 4 halls are busy, to show the online suggestion
const ev = (o) => { const e = { id: ++seq, status: 'scheduled', format: 'offline', created_at: minsAgo(3000), ...o }; db.events.push(e); return e; };
ev({ kind: 'lesson', teacher_id: 1, subject: 'vocal', hall_id: 1, client_id: 1, starts_at: at(0, 10), ends_at: at(0, 11), title: 'Вокал · Марія Коваль', price: 120 });
ev({ kind: 'lesson', teacher_id: 4, subject: 'guitar', hall_id: 2, client_id: 6, starts_at: at(0, 11), ends_at: at(0, 12), title: 'Гітара · Тимур Алієв' });
ev({ kind: 'lesson', teacher_id: 3, subject: 'drums', hall_id: 4, client_id: 2, starts_at: at(0, 12), ends_at: at(0, 13), title: 'Барабани · Олег Бондар' });
ev({ kind: 'lesson', teacher_id: 2, subject: 'piano', format: 'online', client_id: 3, starts_at: at(0, 13), ends_at: at(0, 14), title: 'Фортепіано · Anna Nowak' });
ev({ kind: 'trial', teacher_id: 2, subject: 'vocal', hall_id: 3, client_id: 4, starts_at: at(0, 15), ends_at: at(0, 16), title: 'Пробний · Вокал · Дарина Савчук' });
ev({ kind: 'lesson', teacher_id: 3, subject: 'vocal', hall_id: 1, client_id: 7, starts_at: at(0, 16, 30), ends_at: at(0, 17, 30), title: 'Вокал · Софія Мельник (9 років)' });
ev({ kind: 'hall', hall_id: 4, client_id: 5, starts_at: at(0, 17), ends_at: at(0, 20), title: 'Оренда залу · Гурт «Північ»', price: 210 });
ev({ kind: 'hall', hall_id: 2, starts_at: at(0, 17), ends_at: at(0, 19), title: 'Оренда залу · запис голосу', price: 140 });
ev({ kind: 'lesson', teacher_id: 2, subject: 'piano', hall_id: 3, client_id: 1, starts_at: at(0, 17), ends_at: at(0, 18), title: 'Фортепіано · Марія Коваль' });
ev({ kind: 'lesson', teacher_id: 4, subject: 'guitar', hall_id: 1, client_id: 6, starts_at: at(0, 17, 30), ends_at: at(0, 18, 30), title: 'Гітара · Тимур Алієв' });
ev({ kind: 'lesson', teacher_id: 1, subject: 'vocal', format: 'online', client_id: 4, starts_at: at(0, 19), ends_at: at(0, 20), title: 'Вокал · Дарина Савчук' });
ev({ kind: 'block', teacher_id: 1, starts_at: at(0, 13), ends_at: at(0, 15), title: 'Зайнято · запис альбому', source: 'sheet' });
const t1 = ev({ kind: 'lesson', teacher_id: 1, subject: 'vocal', hall_id: 1, client_id: 1, starts_at: at(1, 10), ends_at: at(1, 11), title: 'Вокал · Марія Коваль' });
const t2 = ev({ kind: 'lesson', teacher_id: 3, subject: 'drums', hall_id: 4, client_id: 2, starts_at: at(1, 14), ends_at: at(1, 15, 30), title: 'Барабани · Олег Бондар' });
const t3 = ev({ kind: 'lesson', teacher_id: 2, subject: 'vocal', hall_id: 3, client_id: 7, starts_at: at(1, 16), ends_at: at(1, 17), title: 'Вокал · Софія Мельник (9 років)' });
ev({ kind: 'hall', hall_id: 3, client_id: 5, starts_at: at(1, 18), ends_at: at(1, 21), title: 'Оренда залу · Гурт «Північ»' });
ev({ kind: 'lesson', teacher_id: 2, subject: 'piano', hall_id: 1, client_id: 3, starts_at: at(1, 17), ends_at: at(1, 18), title: 'Фортепіано · Anna Nowak', status: 'cancelled', cancelled_at: minsAgo(90) });
ev({ kind: 'lesson', teacher_id: 4, subject: 'guitar', format: 'online', client_id: 6, starts_at: at(2, 12), ends_at: at(2, 13), title: 'Гітара · Тимур Алієв' });
ev({ kind: 'trial', teacher_id: 2, subject: 'piano', hall_id: 3, client_id: 10, starts_at: at(2, 15), ends_at: at(2, 16), title: 'Пробний · Фортепіано · Ewa Kowalska', status: 'pending', source: 'public:site', lead_id: 9 });
ev({ kind: 'lesson', teacher_id: 3, subject: 'vocal', hall_id: 1, client_id: 4, starts_at: at(3, 18), ends_at: at(3, 19), title: 'Вокал · Дарина Савчук', status: 'cancelled', cancelled_at: minsAgo(30) });
ev({ kind: 'lesson', teacher_id: 1, subject: 'vocal', hall_id: 1, client_id: 1, starts_at: at(-1, 10), ends_at: at(-1, 11), title: 'Вокал · Марія Коваль', status: 'done' });
db.outbox.push({ id: 1, channel: 'telegram', to_address: '511223344', client_id: 2, event_id: t2.id, template_key: 'lesson_reminder', body: 'Здравствуйте, Олег Бондар! Напоминаем о занятии: урок барабанов — завтра в 14:00, зал Rock.', status: 'sent', send_after: minsAgo(60), sent_at: minsAgo(60) });
db.outbox.push({ id: 2, channel: 'instagram', to_address: '17841400000001', client_id: 1, event_id: t1.id, template_key: 'lesson_reminder', body: 'Здравствуйте, Марія Коваль! Напоминаем о занятии: урок вокала — завтра в 10:00, зал Jazz.', status: 'sent', send_after: minsAgo(20), sent_at: minsAgo(20) });
db.outbox.push({ id: 3, channel: 'manual', to_address: '+48 530 118 742', client_id: 7, event_id: t3.id, template_key: 'lesson_reminder', body: 'Здравствуйте, Софія Мельник! Напоминаем о занятии: урок вокала — завтра в 16:00, зал Country.', status: 'manual', error: 'Немає Telegram/Instagram для автоматичного надсилання', send_after: minsAgo(5) });
db.reminders.push({ id: 4, title: 'Надіслати вручну нагадування про урок: Софія Мельник (9 років), +48 530 118 742', due_at: minsAgo(5), client_id: 7, status: 'pending', auto_key: 'outbox-3' });
db.reminders.push({ id: 5, title: 'Підтвердити запис: Ewa Kowalska, пробний урок фортепіано', due_at: minsAgo(25), client_id: 10, status: 'pending', auto_key: 'confirm' });

// ---------- tiny router ----------
const ok = (data, status = 200) => ({ status, data: JSON.parse(JSON.stringify(data)) });
const fail = (status, error) => ({ status, data: { error } });
const byId = (arr, id) => arr.find((x) => Number(x.id) === Number(id));
const clientName = (id) => byId(db.clients, id)?.name;
const withNames = (e) => ({ ...e, client_name: clientName(e.client_id), teacher_name: byId(db.teachers, e.teacher_id)?.name, teacher_color: byId(db.teachers, e.teacher_id)?.color, hall_name: byId(db.halls, e.hall_id)?.name });
const ME = db.users[0];
const SUBJ = SUBJECTS;
const titleOf = (e) => [e.kind === 'hall' ? 'Оренда залу' : e.kind === 'block' ? 'Зайнято' : (e.kind === 'trial' ? 'Пробний · ' : '') + (SUBJ[e.subject] || ''), clientName(e.client_id)].filter(Boolean).join(' · ');

function normalize(e) {
  for (const k of ['teacher_id', 'hall_id', 'client_id', 'lead_id', 'price']) if (e[k] != null && e[k] !== '') e[k] = Number(e[k]); else if (e[k] === '') e[k] = null;
  if (e.kind === 'hall') { e.teacher_id = null; e.subject = null; e.format = 'offline'; }
  if (e.format === 'online') e.hall_id = null;
  return e;
}
const ctx = () => ({ halls: db.halls.filter((x) => x.active), teachers: db.teachers.filter((x) => x.active), events: db.events });
const reach = (c) => {
  const lastIg = db.messages.filter((m) => m.client_id === c.id && m.channel === 'instagram' && m.direction === 'in').map((m) => m.created_at).sort().pop();
  const ig = !!(c.instagram_id && lastIg && Date.now() - Date.parse(lastIg) < 86400000);
  return { telegram: !!c.telegram_id, instagram: ig, instagramWindowEnds: lastIg ? iso(Date.parse(lastIg) + 86400000) : null, best: c.telegram_id ? 'telegram' : ig ? 'instagram' : 'manual' };
};

function generateSeries(s) {
  const today = localParts(new Date(), TZ).date;
  let created = 0, conflicts = 0;
  for (const o of seriesOccurrences(s, today, addDays(today, 56), TZ)) {
    if (Date.parse(o.starts_at) < Date.now() || db.events.some((e) => e.series_id === s.id && e.starts_at === o.starts_at)) continue;
    const e = normalize({ kind: s.kind, teacher_id: s.teacher_id, hall_id: s.hall_id, subject: s.subject, format: s.format, client_id: s.client_id, starts_at: o.starts_at, ends_at: o.ends_at });
    let c = checkBooking(e, ctx());
    if (!c.ok && e.format === 'offline' && !c.teacherBusy && c.freeHalls.length) { e.hall_id = c.freeHalls[0]; c = checkBooking(e, ctx()); }
    if (!c.ok) { conflicts++; db.reminders.push({ id: ++seq, title: `Постійний учень ${clientName(s.client_id)}: ${o.date} ${s.start_time} — ${c.errors.join('. ')}`, due_at: iso(new Date()), status: 'pending', client_id: s.client_id }); continue; }
    db.events.push({ id: ++seq, status: 'scheduled', created_at: iso(new Date()), ...e, title: titleOf(e), series_id: s.id, source: 'series' });
    created++;
  }
  return { created, conflicts };
}
const addSeries = (o) => { const s = { id: ++seq, kind: 'lesson', format: 'offline', duration: 60, active: 1, starts_on: localParts(new Date(), TZ).date, created_at: iso(new Date()), ...o }; db.series.push(s); generateSeries(s); return s; };
addSeries({ client_id: 1, teacher_id: 1, subject: 'vocal', hall_id: 1, weekday: 1, start_time: '11:00' });
addSeries({ client_id: 2, teacher_id: 3, subject: 'drums', hall_id: 4, weekday: 3, start_time: '14:00', duration: 90 });
addSeries({ client_id: 6, teacher_id: 4, subject: 'guitar', format: 'online', weekday: 5, start_time: '18:00' });
addSeries({ client_id: 5, kind: 'hall', hall_id: 4, weekday: 4, start_time: '19:00', duration: 180, notes: 'Репетиція гурту' });

function aiMock(c) {
  const text = db.messages.filter((m) => m.client_id === c.id && m.direction === 'in').map((m) => m.body).join(' ').toLowerCase();
  const subject = /барабан|ударн|drum/.test(text) ? 'drums' : /гітар|гитар|gitar/.test(text) ? 'guitar' : /фортеп|піан|пиан|piano/.test(text) ? 'piano' : /вокал|спів|пени/.test(text) ? 'vocal' : 'unknown';
  const ru = c.language === 'ru';
  const first = c.name.split(' ')[0];
  if (/перенест|перенес/.test(text)) {
    return { summary: 'Хоче перенести урок на інший час.', intent: 'reschedule', subject, format: 'unknown', preferred_times: 'понеділок 11:00', teacher: '', urgency: 'normal',
      reply: `Привіт, ${first}! Так, перенесемо 💛 Підтверджую новий час — до зустрічі!`, next_step: 'Перенести урок у розкладі й підтвердити клієнтці.' };
  }
  const times = /суббот|субот/.test(text) ? (ru ? 'субота зранку' : 'субота зранку') : /16|після школи|после школы/.test(text) ? 'будні близько 16:00' : '';
  return {
    summary: subject === 'drums' ? 'Батько шукає уроки барабанів для сина 12 років, після школи.' : 'Новенька, хоче спробувати вокал, питає ціну пробного уроку і час у суботу.',
    intent: 'trial', subject, format: 'offline', preferred_times: times, teacher: '', urgency: 'normal',
    reply: ru
      ? `Здравствуйте, ${first}! Да, конечно 😊 Барабаны ведёт Елена, занятия в зале Rock. После школы есть свободные окна около 16:00. Хотите, запишу сына на пробный урок? Можно и самому выбрать время по ссылке: crm.linasmusicgroup.org/book`
      : `Вітаю, ${first}! Дуже раді 😊 Пробний урок вокалу — чудовий старт, навіть якщо ви ніколи не займались. У суботу зранку є вільні години. Записати вас, чи зручніше обрати час самостійно за посиланням: crm.linasmusicgroup.org/book?`,
    next_step: subject === 'drums' ? 'Запропонувати пробний урок з Оленою в будній день о 16:00.' : 'Запропонувати пробний урок вокалу в суботу й записати.',
  };
}

window.CRM_DEMO = async (path, opts = {}) => {
  const url = new URL(path, 'https://demo.local');
  const p = url.pathname, m = opts.method || 'GET', body = opts.body || {}, q = url.searchParams;
  let r;
  await new Promise((res) => setTimeout(res, 60));
  if (p === '/api/me') return ok(ME);
  if (p === '/api/dashboard') {
    const in24 = iso(now.getTime() + 86400000);
    const tom = addDays(localParts(new Date(), TZ).date, 1);
    const rows = db.events.filter((e) => e.status === 'scheduled' && e.client_id && e.kind !== 'block' && localParts(e.starts_at, TZ).date === tom).sort((a, b) => a.starts_at.localeCompare(b.starts_at)).map((e) => {
      const o = db.outbox.find((x) => x.event_id === e.id && x.template_key === 'lesson_reminder');
      return { id: e.id, title: e.title, starts_at: e.starts_at, client_name: clientName(e.client_id), reminder_status: o?.status || null, reminder_channel: o?.channel, reminder_error: o?.error };
    });
    return ok({ newLeads: db.leads.filter((l) => l.status === 'new').sort((a, b) => b.created_at.localeCompare(a.created_at)),
      reminders: db.reminders.filter((x) => x.status === 'pending' && x.due_at <= in24), events: [], outboxQueued: db.outbox.filter((o) => o.status === 'queued').length,
      remindersTomorrow: { total: rows.length, sent: rows.filter((x) => x.reminder_status === 'sent').length, queued: rows.filter((x) => !x.reminder_status || x.reminder_status === 'queued').length, problems: rows.filter((x) => ['manual', 'failed'].includes(x.reminder_status)).length, rows },
      pending: db.events.filter((e) => e.status === 'pending').map(withNames), unreadChats: db.clients.filter((c) => c.unread).length,
      hotWindows: hotWindows(db.events.filter((e) => e.status === 'cancelled'), ctx(), new Date()).map((w) => ({ ...w, hall_name: byId(db.halls, w.hall_id)?.name })),
      cronAgeMin: 2, integrations: { telegram: true, instagram: true, ai: true, sheets: true, turnstile: true } });
  }
  if (p === '/api/halls') { if (m === 'POST') { const x = { id: ++seq, active: 1, ...body }; db.halls.push(x); return ok(x, 201); } return ok(db.halls); }
  if (p === '/api/teachers') { if (m === 'POST') { const x = { id: ++seq, active: 1, ...body }; db.teachers.push(x); return ok(x, 201); } return ok(db.teachers); }
  if ((r = p.match(/^\/api\/(halls|teachers|templates|users)\/(\d+)$/)) && m === 'PATCH') { const x = byId(db[r[1]], r[2]); Object.assign(x, body); return ok(x); }
  if (p === '/api/templates') return ok(db.templates);
  if (p === '/api/users') { if (m === 'POST') { const x = { id: ++seq, active: 1, name: '', ...body }; db.users.push(x); return ok(x, 201); } return ok(db.users); }

  if (p === '/api/events' && m === 'GET') {
    const from = q.get('from'), to = q.get('to');
    return ok(db.events.filter((e) => e.starts_at < to && e.ends_at > from).sort((a, b) => a.starts_at.localeCompare(b.starts_at)).map(withNames));
  }
  if (p === '/api/availability') { const e = normalize(Object.fromEntries(q.entries())); if (e.id) e.id = Number(e.id); return ok(checkBooking(e, ctx())); }
  if (p === '/api/events' && m === 'POST') {
    const e = normalize({ kind: 'lesson', format: 'offline', ...body });
    const c = checkBooking(e, ctx()); if (!c.ok) return fail(409, c.errors.join('. '));
    e.title = titleOf(e);
    const x = { id: ++seq, status: 'scheduled', created_at: iso(new Date()), ...e }; db.events.push(x); return ok(x, 201);
  }
  if ((r = p.match(/^\/api\/events\/(\d+)$/)) && m === 'PATCH') {
    const old = byId(db.events, r[1]); const e = normalize({ ...old, ...body });
    if (e.status !== 'cancelled') { const c = checkBooking(e, ctx()); if (!c.ok) return fail(409, c.errors.join('. ')); }
    if (old.status === 'pending' && e.status === 'scheduled' && e.client_id) {
      msg({ client_id: e.client_id, direction: 'out', channel: 'site', body: 'Готово! Ваша запись подтверждена. (у демо повідомлення не надсилається)', author_email: 'system', created_at: iso(new Date()) });
      db.reminders.filter((x) => x.auto_key === 'confirm').forEach((x) => { x.status = 'done'; });
    }
    Object.assign(old, e); return ok(old);
  }

  if (p === '/api/leads' && m === 'GET') return ok([...db.leads].sort((a, b) => b.created_at.localeCompare(a.created_at)));
  if (p === '/api/leads' && m === 'POST') { const x = { id: ++seq, status: 'new', created_at: iso(new Date()), ...body }; db.leads.push(x); return ok(x, 201); }
  if ((r = p.match(/^\/api\/leads\/(\d+)$/))) {
    const l = byId(db.leads, r[1]);
    if (m === 'PATCH') { Object.assign(l, body); return ok(l); }
    return ok({ ...l, messages: db.messages.filter((x) => Number(x.lead_id) === l.id || (l.client_id && x.client_id === l.client_id && x.direction !== 'draft')), reminders: [] });
  }
  if ((r = p.match(/^\/api\/leads\/(\d+)\/convert$/))) {
    const l = byId(db.leads, r[1]);
    if (l.client_id) return ok(byId(db.clients, l.client_id));
    const c = { id: ++seq, name: l.name, phone: l.phone, instagram: l.source === 'instagram' ? l.contact_pref : null, telegram: l.source === 'telegram' ? l.contact_pref : null, source: l.source, notes: l.message, created_at: iso(new Date()), unread: 0 };
    db.clients.push(c); l.client_id = c.id; db.messages.filter((x) => Number(x.lead_id) === l.id).forEach((x) => { x.client_id = c.id; });
    return ok(c, 201);
  }
  if ((r = p.match(/^\/api\/(leads|clients)\/(\d+)\/messages$/))) {
    const dir = body.direction || 'note';
    const x = { id: ++seq, direction: dir, channel: body.channel || (dir === 'note' ? 'note' : 'manual'), body: body.body, ai: body.ai ? 1 : 0, author_email: ME.email, created_at: iso(new Date()),
      status: dir === 'out' ? (['telegram', 'instagram'].includes(body.channel) ? 'sent' : 'manual') : null, [r[1] === 'leads' ? 'lead_id' : 'client_id']: Number(r[2]) };
    if (body.draft_id) db.messages = db.messages.filter((mm) => mm.id !== Number(body.draft_id));
    db.messages.push(x);
    const c = r[1] === 'clients' ? byId(db.clients, r[2]) : null;
    if (c && dir !== 'draft') { c.last_message_at = x.created_at; c.unread = 0; }
    return ok(x, 201);
  }
  if ((r = p.match(/^\/api\/messages\/(\d+)$/))) {
    const x = byId(db.messages, r[1]);
    if (m === 'DELETE') { db.messages = db.messages.filter((mm) => mm !== x); return ok({ ok: true }); }
    Object.assign(x, { body: body.body }); return ok(x);
  }
  if ((r = p.match(/^\/api\/clients\/(\d+)\/read$/))) { byId(db.clients, r[1]).unread = 0; return ok({ ok: true }); }
  if ((r = p.match(/^\/api\/clients\/(\d+)\/ai$/))) {
    await new Promise((res) => setTimeout(res, 900));
    const c = byId(db.clients, r[1]);
    const analysis = aiMock(c);
    const d = { id: ++seq, client_id: c.id, direction: 'draft', channel: 'ai', body: analysis.reply, ai: 1, author_email: ME.email, created_at: iso(new Date()) };
    db.messages.push(d);
    return ok({ analysis, draft: d });
  }
  if (p === '/api/ai/improve') {
    await new Promise((res) => setTimeout(res, 700));
    return ok({ text: String(body.text || '').trim().replace(/!+\s*$/, '') + '! 🎶 Будем рады видеть вас в Lina\'s Music Studio.' });
  }
  if (p === '/api/inbox') {
    const s = (q.get('q') || '').toLowerCase(), f = q.get('filter');
    const list = db.clients.filter((c) => !s || [c.name, c.phone, c.instagram, c.telegram, c.email].some((v) => String(v || '').toLowerCase().includes(s))).map((c) => {
      const ms = db.messages.filter((mm) => mm.client_id === c.id && mm.direction !== 'draft').sort((a, b) => a.created_at.localeCompare(b.created_at));
      const last = ms[ms.length - 1];
      const lead = db.leads.filter((l) => l.client_id === c.id).sort((a, b) => b.id - a.id)[0];
      const next = db.events.filter((e) => e.client_id === c.id && ['scheduled', 'pending'].includes(e.status) && e.starts_at > iso(new Date())).map((e) => e.starts_at).sort()[0];
      return { ...c, last_body: last?.body, last_direction: last?.direction, last_channel: last?.channel, drafts: db.messages.filter((mm) => mm.client_id === c.id && mm.direction === 'draft').length, lead_status: lead?.status, next_lesson: next };
    }).filter((c) => (f === 'unread' ? c.unread : f === 'drafts' ? c.drafts : true))
      .sort((a, b) => String(b.last_message_at || b.created_at).localeCompare(String(a.last_message_at || a.created_at)));
    return ok(list);
  }
  if (p === '/api/clients' && m === 'GET') {
    const s = (q.get('q') || '').toLowerCase();
    return ok(db.clients.filter((c) => !s || [c.name, c.phone, c.instagram, c.telegram, c.email].some((v) => String(v || '').toLowerCase().includes(s))).sort((a, b) => a.name.localeCompare(b.name)));
  }
  if (p === '/api/clients' && m === 'POST') { const x = { id: ++seq, created_at: iso(new Date()), unread: 0, ...body }; db.clients.push(x); return ok(x, 201); }
  if ((r = p.match(/^\/api\/clients\/(\d+)$/))) {
    const c = byId(db.clients, r[1]);
    if (m === 'PATCH') { for (const k of ['name', 'phone', 'email', 'telegram', 'instagram', 'birthday', 'tags', 'language', 'source', 'notes']) if (k in body) c[k] = body[k] || null; return ok(c); }
    return ok({ ...c, messages: db.messages.filter((x) => Number(x.client_id) === c.id).sort((a, b) => a.created_at.localeCompare(b.created_at)),
      events: db.events.filter((e) => Number(e.client_id) === c.id).sort((a, b) => b.starts_at.localeCompare(a.starts_at)).map(withNames),
      leads: db.leads.filter((l) => l.client_id === c.id).sort((a, b) => b.id - a.id), series: db.series.filter((s) => s.client_id === c.id).map(seriesNames), reach: reach(c) });
  }
  if (p === '/api/series' && m === 'GET') return ok(db.series.map(seriesNames).sort((a, b) => b.active - a.active || a.start_time.localeCompare(b.start_time)));
  if (p === '/api/series' && m === 'POST') { const s = { id: ++seq, active: 1, ...body }; db.series.push(s); const stats = generateSeries(s); return ok({ ...s, stats }, 201); }
  if ((r = p.match(/^\/api\/series\/(\d+)$/))) {
    const s = byId(db.series, r[1]); Object.assign(s, body);
    const before = db.events.length;
    db.events = db.events.filter((e) => !(e.series_id === s.id && e.starts_at > iso(new Date()) && ['scheduled', 'pending'].includes(e.status)));
    const stats = s.active ? generateSeries(s) : { created: 0, conflicts: 0 };
    return ok({ ...s, stats: { removed: before - db.events.length, ...stats } });
  }
  if (p === '/api/hot-windows') return ok(hotWindows(db.events.filter((e) => e.status === 'cancelled'), ctx(), new Date()));
  if (p === '/api/broadcasts/preview' || (p === '/api/broadcasts' && m === 'POST')) {
    const a = body.audience || {};
    const list = db.clients.filter((c) => (!a.source || c.source === a.source) && (!a.tag || String(c.tags || '').includes(a.tag))
      && (!a.subject || db.events.some((e) => e.client_id === c.id && e.subject === a.subject && e.status !== 'cancelled'))
      && (!a.teacher_id || db.events.some((e) => e.client_id === c.id && Number(e.teacher_id) === Number(a.teacher_id)))
      && (!a.regular || db.series.some((s) => s.client_id === c.id && s.active))
      && (!a.active_days || db.events.some((e) => e.client_id === c.id && e.status !== 'cancelled')));
    const ch = list.map((c) => reach(c).best);
    const out = { total: list.length, telegram: ch.filter((x) => x === 'telegram').length, instagram: ch.filter((x) => x === 'instagram').length, manual: ch.filter((x) => x === 'manual').length,
      sample: list.slice(0, 12).map((c) => ({ id: c.id, name: c.name })) };
    if (p === '/api/broadcasts/preview') return ok(out);
    if (!body.confirm) return fail(400, 'Підтвердіть розсилку');
    const b = { id: ++seq, title: body.title || body.body.slice(0, 40), body: body.body, audience: JSON.stringify(a), recipients: out.telegram + out.instagram, created_at: iso(new Date()), sent: out.telegram + out.instagram, queued: 0, failed: 0 };
    db.broadcasts.unshift(b); return ok(b, 201);
  }
  if (p === '/api/broadcasts') return ok(db.broadcasts.map((b) => ({ sent: b.recipients, queued: 0, failed: 0, ...b })));
  if (p === '/api/settings') {
    if (m === 'PATCH') { Object.assign(db.settings, body); return ok({ ok: true }); }
    return ok({ settings: db.settings, integrations: { telegram: true, instagram: true, ai: true, sheets: true, turnstile: true }, bookingUrl: 'https://crm.linasmusicgroup.org/book/',
      sheetLast: { at: minsAgo(4), result: JSON.stringify({ imported: 2, errors: 1, cancelled: 0, exported: db.events.filter((e) => e.status !== 'cancelled').length }) }, cronLastRun: minsAgo(2) });
  }
  if (p === '/api/sheets/sync') return ok({ imported: 0, errors: 0, cancelled: 0, exported: db.events.length });
  if (p === '/api/reminders' && m === 'GET') return ok(db.reminders.filter((x) => x.status === 'pending').sort((a, b) => a.due_at.localeCompare(b.due_at)));
  if (p === '/api/reminders' && m === 'POST') { const x = { id: ++seq, status: 'pending', ...body }; db.reminders.push(x); return ok(x, 201); }
  if ((r = p.match(/^\/api\/reminders\/(\d+)$/))) { Object.assign(byId(db.reminders, r[1]), body); return ok({}); }
  if (p === '/api/outbox') { const st = q.get('status') || 'queued'; return ok(db.outbox.filter((o) => o.status === st).map((o) => ({ ...o, client_name: clientName(o.client_id) }))); }
  if ((r = p.match(/^\/api\/outbox\/(\d+)$/))) { Object.assign(byId(db.outbox, r[1]), body); return ok({}); }

  // client booking page (public)
  if (p === '/api/public/options') {
    const today = localParts(new Date(), TZ).date;
    return ok({ teachers: db.teachers.filter((t) => t.active).map(({ id, name, subjects, online, offline, color, photo }) => ({ id, name, subjects, online, offline, color, photo })), subjects: SUBJ, today, lastDay: addDays(today, 21), timezone: TZ });
  }
  if (p === '/api/public/slots') {
    return ok(computeSlots({ date: q.get('date'), teacher_id: q.get('teacher_id'), subject: q.get('subject'), tz: TZ }, ctx()).map(({ time, starts_at, ends_at, offline, online }) => ({ time, starts_at, ends_at, offline, online })));
  }
  if (p === '/api/public/book') {
    const date = localParts(body.starts_at, TZ).date;
    const slot = computeSlots({ date, teacher_id: body.teacher_id, subject: body.subject, tz: TZ }, ctx()).find((s) => s.starts_at === body.starts_at);
    if (!slot || !slot[body.format]) return fail(409, 'Цей час щойно зайняли. Оберіть, будь ласка, інший.');
    if (!body.name || !body.phone) return fail(400, 'Вкажіть ім’я та телефон');
    const c = { id: ++seq, name: body.name, phone: body.phone, source: body.src || 'site', created_at: iso(new Date()), unread: 1, last_message_at: iso(new Date()) };
    db.clients.push(c);
    const e = normalize({ kind: body.trial ? 'trial' : 'lesson', teacher_id: body.teacher_id, subject: body.subject, format: body.format, hall_id: body.format === 'offline' ? slot.hall_id : null, starts_at: slot.starts_at, ends_at: slot.ends_at, client_id: c.id });
    const x = { id: ++seq, status: 'pending', source: 'public:' + (body.src || 'site'), created_at: iso(new Date()), ...e, title: titleOf(e) };
    db.events.push(x);
    db.leads.push({ id: ++seq, client_id: c.id, name: c.name, phone: c.phone, source: c.source, subject: e.subject, format_pref: e.format, status: 'trial', message: 'Самозапис: ' + x.title, created_at: iso(new Date()) });
    msg({ client_id: c.id, direction: 'note', channel: c.source, body: `📅 Клієнт сам записався: ${x.title}. Чекає підтвердження.`, author_email: 'system', created_at: iso(new Date()) });
    const tch = byId(db.teachers, e.teacher_id);
    const place = e.format === 'online' ? 'онлайн' : 'зал ' + byId(db.halls, e.hall_id)?.name;
    const d = new Date(x.starts_at);
    const SUBJ_CLIENT = { vocal: 'вокала', piano: 'фортепиано', drums: 'барабанов', guitar: 'гитары' };
    const title = `${e.kind === 'trial' ? 'Пробный урок' : 'Урок'} ${SUBJ_CLIENT[e.subject]}`;
    const cal = calendarLinks({ title: "Lina's Music Studio · " + title, starts_at: x.starts_at, ends_at: x.ends_at, details: `${tch?.name}, ${place}` });
    return ok({ ok: true, booking: { title, date: d.toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' }), time: d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }), teacher: tch?.name, place },
      calendar: { google: cal.google, ics: 'data:text/calendar;charset=utf-8,' + encodeURIComponent(cal.ics) } }, 201);
  }
  return fail(404, 'not found');
};
function seriesNames(s) {
  return { ...s, client_name: clientName(s.client_id), teacher_name: byId(db.teachers, s.teacher_id)?.name, teacher_color: byId(db.teachers, s.teacher_id)?.color, hall_name: byId(db.halls, s.hall_id)?.name };
}
