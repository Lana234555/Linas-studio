// Google Sheets link: the team keeps working in their familiar table.
//  • Tab "CRM Розклад"      ← the CRM writes the schedule for the next 14 days (read-only copy for the team)
//  • Tab "Записи з таблиці" → rows the team types there become bookings in the CRM;
//                              the CRM writes back the booking number and status (or what is wrong).
// Access: a Google service account (JSON key in the Worker secret GOOGLE_SERVICE_ACCOUNT);
// the sheet must be shared with the service account e-mail as Editor.
import { checkBooking, SUBJECTS, KINDS, STATUSES } from '../public/shared/booking.js';
import { localParts, localToIso, addMinutes } from '../public/shared/time.js';

export const IMPORT_HEADER = ['Дата', 'Час', 'Хвилин', 'Викладач', 'Що (вокал / фортепіано / барабани / гітара / пробний / оренда / особисте)',
  'Формат (офлайн / онлайн)', 'Зал', 'Клієнт', 'Телефон', 'Примітка', 'Номер у CRM (заповнює CRM)', 'Статус (заповнює CRM; напишіть «скасовано», щоб скасувати)'];
export const EXPORT_HEADER = ['Дата', 'День', 'Початок', 'Кінець', 'Викладач', 'Що', 'Формат', 'Зал', 'Клієнт', 'Телефон', 'Статус', 'Номер у CRM'];

const b64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const b64urlStr = (s) => b64url(new TextEncoder().encode(s));

let tokenCache = null;
export async function googleAccessToken(env, fetchImpl = fetch) {
  if (tokenCache && tokenCache.exp > Date.now() + 60_000) return tokenCache.token;
  const sa = JSON.parse(env.GOOGLE_SERVICE_ACCOUNT);
  const now = Math.floor(Date.now() / 1000);
  const head = b64urlStr(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = b64urlStr(JSON.stringify({ iss: sa.client_email, scope: 'https://www.googleapis.com/auth/spreadsheets',
    aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 }));
  const pem = sa.private_key.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
  const der = Uint8Array.from(atob(pem), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(`${head}.${claim}`));
  const r = await fetchImpl('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: `grant_type=${encodeURIComponent('urn:ietf:params:oauth:grant-type:jwt-bearer')}&assertion=${head}.${claim}.${b64url(sig)}`,
  });
  const out = await r.json();
  if (!out.access_token) throw new Error(`Google: ${out.error_description || out.error || r.status}`);
  tokenCache = { token: out.access_token, exp: Date.now() + (out.expires_in || 3600) * 1000 };
  return tokenCache.token;
}

function sheetsApi(env, sheetId, fetchImpl = fetch) {
  const base = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(sheetId)}`;
  const call = async (path, init = {}) => {
    const token = await googleAccessToken(env, fetchImpl);
    const r = await fetchImpl(base + path, { ...init, headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' } });
    const out = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(`Google Sheets: ${out.error?.message || r.status}`);
    return out;
  };
  const range = (tab, a1) => encodeURIComponent(`'${tab.replace(/'/g, "''")}'!${a1}`);
  return {
    async ensureTab(tab, header) {
      const meta = await call('?fields=sheets.properties.title');
      if (meta.sheets?.some((s) => s.properties.title === tab)) return false;
      await call(':batchUpdate', { method: 'POST', body: JSON.stringify({ requests: [{ addSheet: { properties: { title: tab, gridProperties: { frozenRowCount: 1 } } } }] }) });
      await call(`/values/${range(tab, 'A1')}?valueInputOption=RAW`, { method: 'PUT', body: JSON.stringify({ values: [header] }) });
      return true;
    },
    get: (tab, a1) => call(`/values/${range(tab, a1)}?valueRenderOption=FORMATTED_VALUE`),
    clear: (tab, a1) => call(`/values/${range(tab, a1)}:clear`, { method: 'POST', body: '{}' }),
    put: (tab, a1, values) => call(`/values/${range(tab, a1)}?valueInputOption=RAW`, { method: 'PUT', body: JSON.stringify({ values }) }),
    batchPut: (data) => call('/values:batchUpdate', { method: 'POST', body: JSON.stringify({ valueInputOption: 'RAW',
      data: data.map((d) => ({ range: `'${d.tab.replace(/'/g, "''")}'!${d.a1}`, values: d.values })) }) }),
  };
}

// ---------- parsing a row typed by people ----------
const norm = (s) => String(s ?? '').trim().toLowerCase();
export function parseDate(s) {
  s = String(s ?? '').trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  m = s.match(/^(\d{1,2})[./](\d{1,2})[./](\d{2,4})$/);
  if (m) return `${m[3].length === 2 ? `20${m[3]}` : m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  return null;
}
export function parseTime(s) {
  const m = String(s ?? '').trim().match(/^(\d{1,2})[:.](\d{2})/);
  return m && +m[1] < 24 && +m[2] < 60 ? `${m[1].padStart(2, '0')}:${m[2]}` : null;
}
const WHAT = [
  [/особ|зайнят|занят|block|вихідн/, { kind: 'block' }],
  [/оренд|аренд|rent/, { kind: 'hall' }],
  [/барабан|ударн|drum/, { kind: 'lesson', subject: 'drums' }],
  [/фортеп|піан|пиан|piano/, { kind: 'lesson', subject: 'piano' }],
  [/гітар|гитар|guitar/, { kind: 'lesson', subject: 'guitar' }],
  [/вокал|спів|пени|vocal/, { kind: 'lesson', subject: 'vocal' }],
];
export function parseWhat(s, teacher) {
  const v = norm(s);
  const trial = /пробн|trial/.test(v);
  for (const [re, out] of WHAT) if (re.test(v)) return { ...out, kind: trial && out.kind === 'lesson' ? 'trial' : out.kind };
  // only "пробний" or empty: take the teacher's first subject
  const first = String(teacher?.subjects || '').split(',')[0] || null;
  return { kind: trial ? 'trial' : 'lesson', subject: first };
}
export function findByName(rows, name) {
  const v = norm(name);
  if (!v) return null;
  return rows.find((r) => norm(r.name) === v) || rows.find((r) => norm(r.name).split(/\s+/)[0] === v.split(/\s+/)[0]) || null;
}

/** Turn one sheet row into a booking (or an error text). */
export async function importRow(db, row, ctxBase, tz) {
  const [dateS, timeS, minS, teacherS, whatS, formatS, hallS, clientS, phoneS, noteS] = row;
  const date = parseDate(dateS);
  const time = parseTime(timeS);
  if (!date || !time) return { error: 'Не розпізнано дату або час (приклад: 15.12.2026 та 17:00)' };
  const minutes = Math.min(Math.max(parseInt(minS, 10) || 60, 15), 600);
  const teacher = findByName(ctxBase.teachers, teacherS);
  const what = parseWhat(whatS, teacher);
  if (what.kind !== 'hall' && !teacher) return { error: `Не знайдено викладача «${teacherS || ''}»` };
  const starts_at = localToIso(date, time, tz);
  const ev = { kind: what.kind, subject: what.kind === 'hall' || what.kind === 'block' ? null : what.subject,
    teacher_id: what.kind === 'hall' ? null : teacher?.id ?? null,
    format: /онлайн|online/.test(norm(formatS)) ? 'online' : 'offline', starts_at, ends_at: addMinutes(starts_at, minutes),
    notes: String(noteS || '').trim() || null, source: 'sheet', status: 'scheduled' };
  const hall = findByName(ctxBase.halls, hallS);
  ev.hall_id = ev.format === 'online' ? null : hall?.id ?? null;
  if (ev.kind === 'block' && !hall) ev.hall_id = null;

  const events = (await db.prepare("SELECT * FROM events WHERE status != 'cancelled' AND starts_at < ? AND ends_at > ?")
    .bind(ev.ends_at, ev.starts_at).all()).results;
  const ctx = { ...ctxBase, events };
  if ((ev.kind === 'lesson' || ev.kind === 'trial' || ev.kind === 'hall') && ev.format === 'offline' && !ev.hall_id) {
    const pre = checkBooking({ ...ev, hall_id: null }, ctx);
    ev.hall_id = pre.freeHalls[0] ?? null;
    if (!ev.hall_id && pre.suggestOnline) return { error: 'Усі зали зайняті — напишіть «онлайн» у колонці Формат' };
  }
  const check = checkBooking(ev, ctx);
  if (!check.ok) return { error: check.errors.join('. ') };

  let clientId = null;
  const cname = String(clientS || '').trim();
  const phone = String(phoneS || '').trim();
  if (cname || phone) {
    const found = (phone && await db.prepare('SELECT id FROM clients WHERE phone = ?').bind(phone).first())
      || (cname && await db.prepare('SELECT id FROM clients WHERE name = ? COLLATE NOCASE').bind(cname).first());
    clientId = found?.id ?? (await db.prepare('INSERT INTO clients (name, phone, source) VALUES (?,?,?) RETURNING id')
      .bind(cname || phone, phone || null, 'sheet').first()).id;
  }
  const what2 = ev.kind === 'block' ? `Зайнято${ev.notes ? ` · ${ev.notes}` : ''}` : ev.kind === 'hall' ? KINDS.hall
    : `${ev.kind === 'trial' ? 'Пробний · ' : ''}${SUBJECTS[ev.subject] || ''}`;
  const title = [what2, cname].filter(Boolean).join(' · ');
  const e = await db.prepare(`INSERT INTO events (title, kind, teacher_id, hall_id, subject, format, starts_at, ends_at, client_id, notes, status, source, created_by)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?) RETURNING *`).bind(title, ev.kind, ev.teacher_id, ev.hall_id, ev.subject, ev.format,
    ev.starts_at, ev.ends_at, clientId, ev.notes, 'scheduled', 'sheet', 'google-sheet').first();
  return { event: e };
}

/** One full sync: import new rows, apply cancellations, then refresh the schedule tab. */
export async function syncSheet(env, { now = new Date(), fetchImpl = fetch } = {}) {
  const db = env.DB;
  const tz = env.TIMEZONE || 'Europe/Warsaw';
  const settings = Object.fromEntries((await db.prepare('SELECT key, value FROM settings').all()).results.map((r) => [r.key, r.value]));
  if (!settings.sheet_id) return { skipped: 'Не вказано Google Таблицю' };
  if (!env.GOOGLE_SERVICE_ACCOUNT) return { skipped: 'Не додано ключ Google (GOOGLE_SERVICE_ACCOUNT)' };
  const api = sheetsApi(env, settings.sheet_id, fetchImpl);
  const importTab = settings.sheet_import_tab || 'Записи з таблиці';
  const exportTab = settings.sheet_export_tab || 'CRM Розклад';
  const res = { imported: 0, errors: 0, cancelled: 0, exported: 0 };

  // 1) Import
  await api.ensureTab(importTab, IMPORT_HEADER);
  const rows = (await api.get(importTab, 'A2:L1000')).values || [];
  const [halls, teachers] = await Promise.all([
    db.prepare('SELECT * FROM halls WHERE active = 1').all(), db.prepare('SELECT * FROM teachers WHERE active = 1').all()]);
  const ctxBase = { halls: halls.results, teachers: teachers.results };
  const writes = [];
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const rowNo = i + 2;
    if (!row || row.every((c) => !String(c ?? '').trim())) continue;
    const crmId = parseInt(row[10], 10);
    if (crmId) {
      if (/^скас|^отмен|^cancel/.test(norm(row[11]))) {
        const r = await db.prepare("UPDATE events SET status = 'cancelled', cancelled_at = ? WHERE id = ? AND status != 'cancelled'")
          .bind(now.toISOString(), crmId).run();
        if (r.meta.changes) { res.cancelled++; writes.push({ tab: importTab, a1: `L${rowNo}`, values: [['Скасовано в CRM']] }); }
      }
      continue;
    }
    const out = await importRow(db, row, ctxBase, tz);
    if (out.event) {
      res.imported++;
      writes.push({ tab: importTab, a1: `K${rowNo}:L${rowNo}`, values: [[String(out.event.id), '✓ Додано в CRM']] });
    } else {
      res.errors++;
      if (row[11] !== `⚠ ${out.error}`) writes.push({ tab: importTab, a1: `L${rowNo}`, values: [[`⚠ ${out.error}`]] });
    }
  }
  if (writes.length) await api.batchPut(writes);

  // 2) Export the next 14 days
  await api.ensureTab(exportTab, EXPORT_HEADER);
  const to = new Date(now.getTime() + 14 * 86400_000).toISOString();
  const evs = (await db.prepare(`SELECT e.*, c.name AS client_name, c.phone AS client_phone, t.name AS teacher_name, h.name AS hall_name
      FROM events e LEFT JOIN clients c ON c.id = e.client_id LEFT JOIN teachers t ON t.id = e.teacher_id LEFT JOIN halls h ON h.id = e.hall_id
      WHERE e.status != 'cancelled' AND e.ends_at > ? AND e.starts_at < ? ORDER BY e.starts_at`).bind(now.toISOString(), to).all()).results;
  const days = ['Нд', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];
  const values = [EXPORT_HEADER, ...evs.map((e) => {
    const s = localParts(e.starts_at, tz);
    const en = localParts(e.ends_at, tz);
    return [s.date.split('-').reverse().join('.'), days[s.weekday], s.time, en.time, e.teacher_name || '',
      e.kind === 'lesson' ? SUBJECTS[e.subject] || '' : KINDS[e.kind] + (e.subject ? ` · ${SUBJECTS[e.subject]}` : ''),
      e.format === 'online' ? 'Онлайн' : 'Офлайн', e.hall_name || '', e.client_name || '', e.client_phone || '',
      STATUSES[e.status] || e.status, String(e.id)];
  }), [], [`Оновлено ${localParts(now, tz).date.split('-').reverse().join('.')} ${localParts(now, tz).time}. Цю вкладку заповнює CRM — зміни робіть у CRM або у вкладці «${importTab}».`]];
  await api.clear(exportTab, 'A1:L2000');
  await api.put(exportTab, 'A1', values);
  res.exported = evs.length;
  return res;
}
