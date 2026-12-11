// Time helpers that work the same in the Worker and in the browser.
// The studio works in Europe/Warsaw; the database stores UTC ISO strings.

const fmtCache = new Map();
function partsFmt(tz) {
  if (!fmtCache.has(tz)) {
    fmtCache.set(tz, new Intl.DateTimeFormat('en-GB', {
      timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit', weekday: 'short',
    }));
  }
  return fmtCache.get(tz);
}
const WD = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

/** Local calendar parts of a moment in a time zone. */
export function localParts(isoOrMs, tz) {
  const p = Object.fromEntries(partsFmt(tz).formatToParts(new Date(isoOrMs)).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}`, weekday: WD[p.weekday],
    y: +p.year, m: +p.month, d: +p.day, h: +p.hour, mi: +p.minute, s: +p.second };
}

function offsetMs(ms, tz) {
  const p = localParts(ms, tz);
  return Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi, p.s) - Math.floor(ms / 1000) * 1000;
}

/** 'YYYY-MM-DD' + 'HH:MM' in the studio's time zone → UTC ISO string (handles summer/winter time). */
export function localToIso(date, time, tz) {
  const [y, m, d] = date.split('-').map(Number);
  const [h, mi] = time.split(':').map(Number);
  const guess = Date.UTC(y, m - 1, d, h, mi);
  let ms = guess - offsetMs(guess, tz);
  ms = guess - offsetMs(ms, tz);
  return new Date(ms).toISOString();
}

export function addDays(date, n) {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}
export function weekdayOf(date) {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}
export const addMinutes = (iso, min) => new Date(Date.parse(iso) + min * 60_000).toISOString();

const WEEKDAYS = ['неділя', 'понеділок', 'вівторок', 'середа', 'четвер', "п'ятниця", 'субота'];
export const weekdayName = (n) => WEEKDAYS[n];

/** Human date/time for messages (Russian by default — the site language). */
export function humanDateTime(iso, tz, lang = 'ru') {
  const loc = { ru: 'ru-RU', uk: 'uk-UA', pl: 'pl-PL', en: 'en-GB' }[lang] || 'ru-RU';
  const d = new Date(iso);
  return {
    date: new Intl.DateTimeFormat(loc, { timeZone: tz, day: 'numeric', month: 'long', weekday: 'long' }).format(d),
    time: new Intl.DateTimeFormat(loc, { timeZone: tz, hour: '2-digit', minute: '2-digit' }).format(d),
  };
}

/** Google Calendar "add event" link + .ics text for the client. */
export function calendarLinks({ title, starts_at, ends_at, details = '', location = '' }) {
  const g = (iso) => iso.replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const google = 'https://calendar.google.com/calendar/render?action=TEMPLATE'
    + `&text=${encodeURIComponent(title)}&dates=${g(starts_at)}/${g(ends_at)}`
    + `&details=${encodeURIComponent(details)}&location=${encodeURIComponent(location)}`;
  const esc = (s) => String(s).replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\n/g, '\\n');
  const ics = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Lina Studio//CRM//RU', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'BEGIN:VEVENT', `UID:${g(starts_at)}-${Math.abs(hash(title + starts_at))}@linasmusicgroup.org`,
    `DTSTAMP:${g(new Date().toISOString())}`, `DTSTART:${g(starts_at)}`, `DTEND:${g(ends_at)}`,
    `SUMMARY:${esc(title)}`, `DESCRIPTION:${esc(details)}`, `LOCATION:${esc(location)}`,
    'BEGIN:VALARM', 'TRIGGER:-PT2H', 'ACTION:DISPLAY', `DESCRIPTION:${esc(title)}`, 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR',
  ].join('\r\n');
  return { google, ics };
}
function hash(s) { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0; return h; }
