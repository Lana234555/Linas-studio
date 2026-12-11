// CRM · Lina's Studio — web interface (no frameworks).
import { SUBJECTS, KINDS, FORMATS, STATUSES } from './shared/booking.js';
import { DEFAULT_HOURS } from './shared/slots.js';
import { mountBooking } from './book/book.js';

const SITE = 'https://linasmusicgroup.org/';
const START_H = 9, END_H = 22, SLOT = 32; // schedule from 9:00 to 22:00, px per 30 min
const STATUS = { new: 'Нові', in_progress: 'В роботі', trial: 'Пробний урок', won: 'Стали клієнтами', lost: 'Відмова' };
const STATUS_ONE = { new: 'Нова', in_progress: 'В роботі', trial: 'Пробний урок', won: 'Клієнт', lost: 'Відмова' };
const SOURCES = { instagram: 'Instagram', telegram: 'Telegram', site: 'Сайт', other: 'Інше' };
const ROLES = { admin: 'Адміністратор', manager: 'Менеджер', teacher: 'Викладач' };

const ICONS = {
  home: '<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-5h4v5"/>',
  schedule: '<rect x="3" y="4.5" width="18" height="16" rx="2.5"/><path d="M8 2.5v4M16 2.5v4M3 9.5h18"/><path d="M7.5 13h3M13.5 13h3M7.5 16.5h3"/>',
  leads: '<path d="M4 4h16v12H8l-4 4z"/><path d="M8 9h8M8 12.5h5"/>',
  clients: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-3.6 3.3-5.5 6.5-5.5s5.9 1.9 6.5 5.5"/><circle cx="17.5" cy="9" r="2.5"/><path d="M17 14.5c2.4.2 4 1.7 4.5 4.5"/>',
  teachers: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-3.6 3.3-5.5 6.5-5.5s5.9 1.9 6.5 5.5"/><path d="M17.5 4.5v8.2"/><circle cx="16" cy="13" r="1.8"/><path d="M17.5 4.5l3 1"/>',
  halls: '<path d="M3 21V9l9-5.5L21 9v12"/><path d="M9 21v-6h6v6"/><path d="M3 21h18"/>',
  reminders: '<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 20a2 2 0 0 0 4 0"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/>',
  site: '<path d="M14 4h6v6"/><path d="M20 4l-9 9"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
  logout: '<path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3"/><path d="M10 17l-5-5 5-5"/><path d="M5 12h11"/>',
  left: '<path d="M15 18l-6-6 6-6"/>', right: '<path d="M9 18l6-6-6-6"/>', plus: '<path d="M12 5v14M5 12h14"/>',
  instagram: '<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="currentColor"/>',
  telegram: '<path d="M21 4L3 11l6 2 2 6 3-4 5 4z"/><path d="M9 13l8-6"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18"/>',
  chats: '<path d="M4 5h11v8H8l-4 3z"/><path d="M15 9h5v8l-3-2h-6v-2"/>',
  regular: '<path d="M4 12a8 8 0 0 1 14-5.3L20 9"/><path d="M20 4v5h-5"/><path d="M20 12a8 8 0 0 1-14 5.3L4 15"/><path d="M4 20v-5h5"/>',
  broadcasts: '<path d="M4 10v4h3l6 4V6L7 10z"/><path d="M16.5 9a4 4 0 0 1 0 6"/><path d="M19 6.5a7.5 7.5 0 0 1 0 11"/>',
  sparkle: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 16l.7 1.8 1.8.7-1.8.7L19 21l-.7-1.8-1.8-.7 1.8-.7z"/>',
  fire: '<path d="M12 21c-4 0-7-2.8-7-6.6 0-3.4 2.4-5.4 4-7.9.4 1.9 1.4 3 2.6 3.6C11.4 7.2 12.6 4.6 15 3c-.3 3 1.2 4.6 2.6 6.3 1.4 1.6 2.4 3.2 2.4 5.1 0 3.8-3.4 6.6-8 6.6z"/>',
  calendar: '<rect x="3" y="4.5" width="18" height="16" rx="2.5"/><path d="M8 2.5v4M16 2.5v4M3 9.5h18"/><path d="M12 12.5v5M9.5 15h5"/>',
};
const TABS = [
  ['home', 'Головна'], ['schedule', 'Розклад'], ['chats', 'Чати'], ['leads', 'Заявки'], ['clients', 'Клієнти'],
  ['regular', 'Постійні учні'], ['broadcasts', 'Розсилки'], ['teachers', 'Викладачі'], ['halls', 'Зали'],
  ['reminders', 'Нагадування'], ['settings', 'Налаштування'],
];
const CHANNELS = { telegram: 'Telegram', instagram: 'Instagram', manual: 'Вручну', note: 'Нотатка', site: 'Сайт', ai: 'ШІ' };
const WEEKDAYS = [[1, 'Пн', 'понеділок'], [2, 'Вт', 'вівторок'], [3, 'Ср', 'середа'], [4, 'Чт', 'четвер'], [5, 'Пт', 'п’ятниця'], [6, 'Сб', 'субота'], [0, 'Нд', 'неділя']];
const SUBJ_RU = { vocal: 'вокал', piano: 'фортепиано', drums: 'барабаны', guitar: 'гитара' };

let me = null, halls = [], teachers = [], current = 'home';
const state = { day: startOfDay(new Date()), teacherFilter: null, leadSource: '', chatId: null, chatFilter: 'all', chatQ: '', analysis: {}, composer: {}, broadcastDraft: null, outboxStatus: 'manual' };

// ---------- helpers ----------
function h(tag, attrs, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k === 'style') for (const [p, val] of Object.entries(v)) el.style.setProperty(p, val);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat(Infinity)) if (c != null && c !== false) el.append(c instanceof Node ? c : String(c));
  return el;
}
function icon(name, cls = 'tab-ico') {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('fill', 'none'); s.setAttribute('stroke', 'currentColor');
  s.setAttribute('stroke-width', '1.7'); s.setAttribute('stroke-linecap', 'round'); s.setAttribute('stroke-linejoin', 'round');
  if (cls) s.setAttribute('class', cls);
  s.setAttribute('aria-hidden', 'true');
  s.innerHTML = ICONS[name] || ''; // static icon markup only, never user data
  return s;
}
async function api(path, opts = {}) {
  if (window.CRM_DEMO) {
    const r = await window.CRM_DEMO(path, opts);
    if (r.status >= 400) throw new Error(r.data?.error || 'Помилка');
    return r.data;
  }
  const res = await fetch(path, {
    method: opts.method || 'GET', credentials: 'same-origin',
    headers: opts.body ? { 'content-type': 'application/json' } : {},
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Помилка ' + res.status);
  return data;
}
function startOfDay(d) { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; }
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const hm = (iso) => new Date(iso).toLocaleTimeString('uk-UA', { hour: '2-digit', minute: '2-digit' });
const dayLabel = (d) => new Date(d).toLocaleDateString('uk-UA', { weekday: 'long', day: 'numeric', month: 'long' });
const shortDate = (iso) => new Date(iso).toLocaleDateString('uk-UA', { day: 'numeric', month: 'short' });
const ago = (iso) => {
  const m = Math.round((Date.now() - new Date(iso)) / 60000);
  if (m < 1) return 'щойно'; if (m < 60) return `${m} хв тому`;
  if (m < 1440) return `${Math.round(m / 60)} год тому`; return shortDate(iso);
};
const dateInput = (d) => { const x = new Date(d); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
const sameDay = (a, b) => startOfDay(a).getTime() === startOfDay(b).getTime();
const initials = (name) => String(name || '?').trim().split(/\s+/).map((p) => p[0]).slice(0, 2).join('').toUpperCase();
const listOf = (v) => String(v || '').split(',').map((s) => s.trim()).filter(Boolean);
function toast(text) { const t = document.getElementById('toast'); t.textContent = text; t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => { t.hidden = true; }, 2600); }
async function guarded(fn) { try { await fn(); } catch (e) { toast('⚠️ ' + e.message); } }
function avatar(person, big) {
  const label = document.createTextNode(initials(person.name));
  const a = h('span', { class: 'avatar' + (big ? ' big' : ''), style: { '--ac': person.color || 'var(--teal)' } }, label);
  if (person.photo) {
    const img = h('img', { alt: '', src: /^https?:|^data:/.test(person.photo) ? person.photo : SITE + person.photo });
    img.addEventListener('error', () => img.remove());
    img.addEventListener('load', () => label.remove());
    a.append(img);
  }
  return a;
}
const srcKey = (s) => (SOURCES[s] ? s : 'other');
const srcIcon = (s) => (s === 'instagram' ? icon('instagram', '') : s === 'telegram' ? icon('telegram', '') : s === 'site' ? icon('globe', '') : null);
const srcTag = (s) => h('span', { class: 'tag src-' + srcKey(s) }, srcIcon(s), SOURCES[s] || 'Інше');
const stTag = (s) => h('span', { class: 'tag st-' + s }, STATUS_ONE[s] || s);
const subjTags = (subjects) => listOf(subjects).map((s) => h('span', { class: 'tag teal' }, SUBJECTS[s] || s));
const hallById = (id) => halls.find((x) => Number(x.id) === Number(id));
const teacherById = (id) => teachers.find((x) => Number(x.id) === Number(id));

function openModal(title, ...content) {
  const box = document.getElementById('modalBox');
  box.replaceChildren(h('div', { class: 'modal-head' }, h('h2', {}, title), h('button', { class: 'close-x', onclick: closeModal, 'aria-label': 'Закрити' }, '✕')), ...content.flat().filter(Boolean));
  document.getElementById('modal').hidden = false;
}
function closeModal() { document.getElementById('modal').hidden = true; }
document.getElementById('modal').addEventListener('mousedown', (e) => { if (e.target.id === 'modal') closeModal(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal(); });
const field = (label, input) => h('label', { class: 'field' }, h('span', {}, label), input);
function head(title, sub, ...actions) {
  return h('div', { class: 'view-head' }, h('div', {}, sub ? h('div', { class: 'chip' }, sub) : null, h('h2', {}, title)), h('div', { class: 'head-actions' }, actions));
}
const placeOf = (e) => (e.format === 'online' ? 'Онлайн' : hallById(e.hall_id) ? `Зал ${hallById(e.hall_id).name}` : e.hall_name ? `Зал ${e.hall_name}` : '');

// ---------- shell ----------
function buildShell() {
  document.getElementById('tabs').replaceChildren(...TABS.map(([id, label]) =>
    h('button', { class: 'tab', 'data-tab': id, onclick: () => show(id) }, icon(id), h('span', {}, label), h('span', { class: 'badge-n', hidden: true }))));
  document.getElementById('siteLink').replaceChildren(icon('site'), h('span', {}, 'Відкрити сайт'));
  document.getElementById('logoutLink').replaceChildren(icon('logout'), h('span', {}, 'Вийти'));
  if (window.CRM_DEMO) document.getElementById('logoutLink').hidden = true;
}
function setBadge(tab, n) {
  const b = document.querySelector(`.tab[data-tab="${tab}"] .badge-n`);
  if (b) { b.textContent = n; b.hidden = !n; }
}
async function renderSide() {
  const side = document.getElementById('side');
  const now = new Date();
  const evs = (await api(`/api/events?from=${now.toISOString()}&to=${addDays(startOfDay(now), 2).toISOString()}`))
    .filter((e) => e.status !== 'cancelled' && new Date(e.starts_at) >= now).slice(0, 5);
  side.replaceChildren(
    h('div', { class: 'sp-hello' }, h('span', { class: 'sp-avatar' }, initials(me.name || me.email)),
      h('div', {}, h('div', { class: 'sp-hi' }, 'Привіт, ' + (me.name || me.email.split('@')[0]) + '!'), h('div', { class: 'muted' }, dayLabel(now)))),
    h('div', { class: 'sp-card' }, h('div', { class: 'sp-label' }, 'Швидкі дії'), h('div', { class: 'sp-actions' },
      h('button', { class: 'btn btn-teal', onclick: () => bookingForm({}) }, icon('plus', 'tab-ico'), 'Забронювати'),
      h('button', { class: 'btn btn-ghost', onclick: () => leadForm() }, icon('plus', 'tab-ico'), 'Нова заявка'))),
    h('div', { class: 'sp-card' }, h('div', { class: 'sp-label' }, 'Найближчі бронювання'),
      evs.length ? evs.map((e) => h('div', { class: 'sp-next' }, h('b', {}, hm(e.starts_at)),
        h('div', {}, e.title, h('div', { class: 'muted' }, placeOf(e), sameDay(e.starts_at, now) ? '' : ' · ' + shortDate(e.starts_at)))))
        : h('div', { class: 'muted' }, 'Поки нічого')));
}
async function refreshBadges() {
  try {
    const d = await api('/api/dashboard');
    setBadge('leads', d.newLeads.length);
    setBadge('reminders', d.reminders.filter((r) => new Date(r.due_at) <= new Date()).length);
    setBadge('chats', d.unreadChats || 0);
  } catch { /* ignore */ }
}
async function show(tab) {
  current = tab;
  document.body.classList.toggle('has-side', tab !== 'chats');
  document.body.classList.toggle('wide', tab === 'chats');
  document.querySelectorAll('.tab').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
  const v = h('div', { class: 'view-enter' });
  if (window.CRM_DEMO) v.append(h('div', { class: 'demo-banner' }, 'Демо-версія: дані вигадані й живуть лише в цій вкладці. Можна сміливо клацати, бронювати й скасовувати.'));
  const app = document.getElementById('app');
  app.replaceChildren(v); app.scrollTop = 0;
  try { await views[tab](v); } catch (e) { v.append(h('div', { class: 'empty' }, '⚠️ ' + e.message)); }
  refreshBadges(); renderSide().catch(() => {});
}
const refresh = () => show(current);

// ---------- views ----------
const views = {
  async home(v) {
    const d = await api('/api/dashboard');
    const now = new Date();
    const today = await api(`/api/events?from=${startOfDay(now).toISOString()}&to=${addDays(startOfDay(now), 1).toISOString()}`);
    const active = today.filter((e) => e.status !== 'cancelled');
    v.append(head('Сьогодні в студії', dayLabel(now),
      h('button', { class: 'btn btn-teal', onclick: () => bookingForm({}) }, icon('plus', 'tab-ico'), 'Забронювати')));
    v.append(h('div', { class: 'stats' },
      h('button', { class: 'stat hot', onclick: () => show('leads') }, h('b', {}, d.newLeads.length), h('span', {}, 'нових заявок')),
      h('button', { class: 'stat', onclick: () => show('schedule') }, h('b', {}, active.filter((e) => e.kind !== 'hall').length), h('span', {}, 'уроків сьогодні')),
      h('button', { class: 'stat', onclick: () => show('schedule') }, h('b', {}, active.filter((e) => e.kind === 'hall').length), h('span', {}, 'оренд залу сьогодні')),
      h('button', { class: 'stat' + (d.unreadChats ? ' hot' : ''), onclick: () => { state.chatFilter = d.unreadChats ? 'unread' : 'all'; show('chats'); } }, h('b', {}, d.unreadChats || 0), h('span', {}, 'нових повідомлень')),
      h('button', { class: 'stat', onclick: () => show('reminders') }, h('b', {}, d.reminders.length), h('span', {}, 'завдань команді'))));

    if (d.cronAgeMin == null || d.cronAgeMin > 15) {
      v.append(h('div', { class: 'notice err' }, d.cronAgeMin == null
        ? '⚠️ Автоматика ще жодного разу не запускалась. Нагадування клієнтам не підуть, доки не увімкнено розклад у Cloudflare.'
        : `⚠️ Автоматика не запускалась ${d.cronAgeMin} хв. Нагадування можуть не піти — перевірте Cloudflare.`));
    }
    v.append(remindersTomorrowCard(d.remindersTomorrow));
    if (d.pending.length) {
      v.append(h('div', { class: 'group' }, h('div', { class: 'group-title' }, h('h3', {}, 'Записалися самі — підтвердіть'), h('span', { class: 'muted' }, 'Час уже тримається за клієнтом')),
        h('div', { class: 'rows' }, d.pending.map((e) => h('div', { class: 'trow' },
          h('span', { class: 't-time' }, `${shortDate(e.starts_at)}\n${hm(e.starts_at)}`),
          h('div', { class: 't-main' }, h('div', { class: 't-title' }, e.title, h('span', { class: 'tag gold' }, 'чекає'), e.format === 'online' ? h('span', { class: 'tag blue' }, 'Онлайн') : e.hall_name && h('span', { class: 'tag' }, e.hall_name)),
            h('div', { class: 't-sub' }, [e.teacher_name, sourceLabel(e.source)].filter(Boolean).join(' · '))),
          h('button', { class: 'btn btn-ghost btn-small', onclick: () => openChat(e.client_id) }, 'Чат'),
          h('button', { class: 'btn btn-danger btn-small', onclick: () => guarded(async () => { await api('/api/events/' + e.id, { method: 'PATCH', body: { status: 'cancelled' } }); toast('Відхилено'); refresh(); }) }, 'Відхилити'),
          h('button', { class: 'btn btn-teal btn-small', onclick: () => guarded(async () => { await api('/api/events/' + e.id, { method: 'PATCH', body: { status: 'scheduled' } }); toast('Підтверджено ✓ Клієнт отримає повідомлення'); refresh(); }) }, 'Підтвердити'))))));
    }
    v.append(hotWindowsCard(d.hotWindows));

    v.append(h('div', { class: 'group' }, h('div', { class: 'group-title' }, h('h3', {}, 'Зали зараз')),
      h('div', { class: 'halls-now' }, halls.filter((x) => x.active !== 0).map((hall) => {
        const inHall = active.filter((e) => Number(e.hall_id) === Number(hall.id) && e.format !== 'online');
        const cur = inHall.find((e) => new Date(e.starts_at) <= now && new Date(e.ends_at) > now);
        const next = inHall.find((e) => new Date(e.starts_at) > now);
        return h('div', { class: 'hall-now', style: { '--hc': hall.color } }, h('div', { class: 'hn-name' }, hall.name),
          h('div', { class: 'hn-state' }, h('span', { class: 'dot' + (cur ? ' busy' : '') }), cur ? `Зайнятий до ${hm(cur.ends_at)}` : 'Вільний'),
          h('div', { class: 'muted' }, cur ? cur.title : next ? `Далі о ${hm(next.starts_at)}: ${next.title}` : 'Сьогодні більше нічого'));
      }))));

    v.append(h('div', { class: 'group' }, h('div', { class: 'group-title' }, h('h3', {}, 'Нові заявки'), h('button', { class: 'btn btn-ghost btn-small', onclick: () => show('leads') }, 'Усі заявки')),
      d.newLeads.length ? h('div', { class: 'rows' }, d.newLeads.slice(0, 6).map(leadRow)) : h('div', { class: 'empty' }, 'Нових заявок немає 🎉')));

    v.append(h('div', { class: 'group' }, h('div', { class: 'group-title' }, h('h3', {}, 'Розклад на сьогодні'),
      h('button', { class: 'btn btn-ghost btn-small', onclick: () => { state.day = startOfDay(now); show('schedule'); } }, 'Відкрити розклад')),
      active.length ? h('div', { class: 'rows' }, active.map(eventRow)) : h('div', { class: 'empty' }, 'Сьогодні бронювань немає')));
  },

  async schedule(v) {
    const day = state.day;
    const evs = await api(`/api/events?from=${day.toISOString()}&to=${addDays(day, 1).toISOString()}`);
    const cols = [...halls.filter((x) => x.active !== 0).map((x) => ({ hall: x })), { online: true }];
    v.append(head('Розклад', 'Бронювання', h('button', { class: 'btn btn-teal', onclick: () => bookingForm({ day }) }, icon('plus', 'tab-ico'), 'Забронювати')));
    v.append(h('div', { class: 'sched-bar' },
      h('div', { class: 'date-nav' },
        h('button', { class: 'icon-btn', onclick: () => { state.day = addDays(day, -1); refresh(); }, 'aria-label': 'Попередній день' }, icon('left', '')),
        h('div', { class: 'dn-label' }, dayLabel(day)),
        h('button', { class: 'icon-btn', onclick: () => { state.day = addDays(day, 1); refresh(); }, 'aria-label': 'Наступний день' }, icon('right', '')),
        !sameDay(day, new Date()) && h('button', { class: 'btn btn-ghost btn-small', onclick: () => { state.day = startOfDay(new Date()); refresh(); } }, 'Сьогодні')),
      h('div', { class: 'pills' },
        h('button', { class: 'pill' + (!state.teacherFilter ? ' on' : ''), onclick: () => { state.teacherFilter = null; refresh(); } }, 'Усі викладачі'),
        teachers.filter((t) => t.active !== 0).map((t) => h('button', { class: 'pill' + (Number(state.teacherFilter) === Number(t.id) ? ' on' : ''), onclick: () => { state.teacherFilter = t.id; refresh(); } },
          h('span', { class: 'sw', style: { '--sc': t.color } }), t.name.split(' ')[0])))));

    const total = (END_H - START_H) * 2 * SLOT;
    const grid = h('div', { class: 'sched', style: { '--cols': cols.length, '--slot': SLOT + 'px' } });
    grid.append(h('div'));
    for (const c of cols) {
      grid.append(h('div', { class: 'sched-head' }, c.online
        ? [h('div', { class: 'sh-name' }, h('span', { class: 'sw', style: { '--hc': 'var(--tg)' } }), 'Онлайн'), h('div', { class: 'sh-sub' }, 'Онлайн-уроки й особистий час')]
        : [h('div', { class: 'sh-name' }, h('span', { class: 'sw', style: { '--hc': c.hall.color } }), c.hall.name), h('div', { class: 'sh-sub' }, listOf(c.hall.equipment).map((s) => SUBJECTS[s]).join(' · '))]));
    }
    const times = h('div', { class: 'sched-times', style: { height: total + 'px' } });
    for (let hr = START_H; hr <= END_H; hr++) times.append(h('span', { style: { top: (hr - START_H) * 2 * SLOT + 'px' } }, `${hr}:00`));
    grid.append(times);

    const yOf = (iso) => ((new Date(iso) - day) / 60000 - START_H * 60) / 30 * SLOT;
    for (const c of cols) {
      const col = h('div', { class: 'sched-col' + (c.online ? ' online' : ''), style: { height: total + 'px' } });
      const mine = evs.filter((e) => (c.online ? (e.format === 'online' && e.kind !== 'hall') || (e.kind === 'block' && !e.hall_id) : Number(e.hall_id) === Number(c.hall.id) && e.format !== 'online'));
      const lanes = []; // side-by-side lanes for overlapping online lessons
      for (const e of mine) {
        if (e.status === 'cancelled') { e._lane = 0; continue; }
        let i = lanes.findIndex((end) => end <= e.starts_at);
        if (i < 0) { i = lanes.length; lanes.push(''); }
        lanes[i] = e.ends_at; e._lane = i;
      }
      const n = Math.max(1, lanes.length);
      for (const e of mine) {
        const top = Math.max(0, yOf(e.starts_at)), bottom = Math.min(total, yOf(e.ends_at));
        if (bottom <= 0 || top >= total) continue;
        const t = teacherById(e.teacher_id);
        const dim = state.teacherFilter && Number(e.teacher_id) !== Number(state.teacherFilter);
        col.append(h('button', {
          class: 'bk' + (e.kind === 'hall' ? ' rent' : '') + (e.kind === 'block' ? ' block' : '') + (e.status === 'pending' ? ' pending' : '') + (e.status === 'cancelled' ? ' cancelled' : '') + (dim ? ' dim' : ''),
          style: { top: top + 1 + 'px', height: Math.max(22, bottom - top - 2) + 'px', '--bc': e.kind === 'hall' ? 'var(--gold)' : (t?.color || 'var(--teal)'),
            left: `calc(4px + ${e._lane} * (100% - 8px) / ${n})`, right: `calc(4px + ${n - 1 - e._lane} * (100% - 8px) / ${n})` },
          onclick: (ev) => { ev.stopPropagation(); bookingForm(e); },
        }, h('div', { class: 'bk-time' }, `${hm(e.starts_at)}–${hm(e.ends_at)}`),
          h('div', { class: 'bk-title' }, e.status === 'pending' ? '⏳ ' : '', e.series_id ? '🔁 ' : '', e.kind === 'hall' ? 'Оренда залу' : e.kind === 'block' ? 'Зайнято' : (e.kind === 'trial' ? 'Пробний · ' : '') + (SUBJECTS[e.subject] || '')),
          h('div', {}, e.client_name || ''), t && h('div', { class: 'bk-time' }, t.name)));
      }
      if (sameDay(day, new Date())) {
        const y = yOf(new Date().toISOString());
        if (y > 0 && y < total) col.append(h('div', { class: 'now-line', style: { top: y + 'px' } }));
      }
      const hover = h('div', { class: 'hover-slot', hidden: true, style: { height: SLOT * 2 - 4 + 'px' } }, '+ забронювати');
      col.append(hover);
      const slotAt = (ev) => Math.max(0, Math.min((END_H - START_H) * 2 - 2, Math.floor((ev.clientY - col.getBoundingClientRect().top) / SLOT)));
      col.addEventListener('mousemove', (ev) => { if (ev.target !== col && ev.target !== hover) { hover.hidden = true; return; } hover.hidden = false; hover.style.top = slotAt(ev) * SLOT + 2 + 'px'; });
      col.addEventListener('mouseleave', () => { hover.hidden = true; });
      col.addEventListener('click', (ev) => {
        if (ev.target !== col && ev.target !== hover) return;
        const start = new Date(day.getTime() + (START_H * 60 + slotAt(ev) * 30) * 60000).toISOString();
        bookingForm(c.online ? { starts_at: start, format: 'online', kind: 'lesson' } : { starts_at: start, hall_id: c.hall.id, pinHall: true });
      });
      grid.append(col);
    }
    v.append(h('div', { class: 'sched-wrap' }, grid));
    v.append(h('div', { class: 'legend' },
      teachers.filter((t) => t.active !== 0).map((t) => h('span', {}, h('i', { style: { '--lc': t.color } }), t.name)),
      h('span', {}, h('i', { style: { '--lc': 'var(--gold)' } }), 'Оренда залу (смугаста)'),
      h('span', {}, '⏳ чекає підтвердження'), h('span', {}, '🔁 постійний учень'),
      h('span', {}, 'Клацніть на вільне місце в колонці, щоб забронювати')));
  },

  async chats(v) {
    v.append(head('Чати', 'Instagram · Telegram · Сайт — усе листування в одному місці'));
    const listBox = h('div', { class: 'c3-list' }), feedBox = h('div', { class: 'c3-feed' }), profBox = h('div', { class: 'c3-prof' });
    v.append(h('div', { class: 'chat3' }, listBox, feedBox, profBox));
    const items = h('div', { class: 'c3-items' });
    const filters = h('div', { class: 'pills' });
    const search = h('input', { placeholder: 'Пошук: ім’я, телефон, нік…', value: state.chatQ,
      oninput: (e) => { state.chatQ = e.target.value; clearTimeout(search.t); search.t = setTimeout(() => guarded(loadList), 250); } });
    listBox.append(search, filters, items);

    async function loadList() {
      const list = await api(`/api/inbox?q=${encodeURIComponent(state.chatQ)}&filter=${state.chatFilter}`);
      filters.replaceChildren(...[['all', 'Усі'], ['unread', 'Нові'], ['drafts', 'Чернетки']].map(([k, l]) =>
        h('button', { class: 'pill' + (state.chatFilter === k ? ' on' : ''), onclick: () => { state.chatFilter = k; guarded(loadList); } }, l)));
      items.replaceChildren(...(list.length ? list.map((c) => h('button', { class: 'c3-item' + (Number(state.chatId) === Number(c.id) ? ' on' : ''),
        onclick: () => { state.chatId = c.id; guarded(async () => { await loadChat(); await loadList(); }); } },
        avatar({ name: c.name, color: '#3a3a36' }),
        h('div', { class: 'c3-i-main' },
          h('div', { class: 'c3-i-top' }, h('b', {}, c.name), chIcon(c.last_channel && c.last_channel !== 'note' ? c.last_channel : c.source),
            h('span', { class: 'c3-i-time' }, c.last_message_at ? ago(c.last_message_at) : '')),
          h('div', { class: 'c3-i-last' }, c.last_body ? (c.last_direction === 'out' ? 'Ви: ' : c.last_direction === 'note' ? '📝 ' : '') + c.last_body : 'Повідомлень ще немає'),
          h('div', { class: 'c3-i-tags' }, c.lead_status && stTag(c.lead_status), c.drafts ? h('span', { class: 'tag gold' }, 'чернетка') : null,
            c.next_lesson && h('span', { class: 'tag teal' }, 'урок ' + shortDate(c.next_lesson)))),
        c.unread ? h('span', { class: 'unread-n' }, c.unread) : null)) : [h('div', { class: 'empty' }, 'Нікого не знайдено')]));
      if (!state.chatId && list[0]) { state.chatId = list[0].id; await loadChat(); loadList(); }
      if (!list.length && !state.chatId) { feedBox.replaceChildren(h('div', { class: 'empty' }, 'Тут з’являться повідомлення з Instagram, Telegram і сайту')); profBox.replaceChildren(); }
    }

    async function loadChat() {
      const id = state.chatId;
      const c = await api('/api/clients/' + id);
      if (c.unread) api(`/api/clients/${id}/read`, { method: 'POST', body: {} }).then(refreshBadges).catch(() => {});
      drawFeed(c); drawProfile(c);
    }

    function drawFeed(c) {
      const id = c.id;
      const comp = state.composer[id] || (state.composer[id] = { text: '', draftId: null, channel: c.reach.best, ai: false });
      if (comp.channel === 'telegram' && !c.reach.telegram) comp.channel = c.reach.best;
      if (comp.channel === 'instagram' && !c.reach.instagram) comp.channel = c.reach.best;
      const msgs = h('div', { class: 'c3-msgs' }, c.messages.filter((m) => m.direction !== 'draft').map(msgBubble));
      if (!c.messages.some((m) => m.direction !== 'draft')) msgs.append(h('div', { class: 'muted c3-empty' }, 'Листування ще немає. Напишіть першим або додайте нотатку.'));
      setTimeout(() => { msgs.scrollTop = msgs.scrollHeight; });

      const ana = state.analysis[id];
      const aiBox = ana ? h('div', { class: 'ai-box' },
        h('div', { class: 'ai-h' }, icon('sparkle', 'tab-ico'), h('b', {}, 'Що хоче клієнт'), h('button', { class: 'close-x', onclick: () => { delete state.analysis[id]; drawFeed(c); }, 'aria-label': 'Сховати' }, '✕')),
        h('p', {}, ana.summary),
        h('div', { class: 'pc-line' }, ana.subject !== 'unknown' && h('span', { class: 'tag teal' }, SUBJECTS[ana.subject]),
          ana.format !== 'unknown' && h('span', { class: 'tag blue' }, FORMATS[ana.format]), ana.preferred_times && h('span', { class: 'tag' }, '🕒 ' + ana.preferred_times),
          ana.teacher && h('span', { class: 'tag' }, ana.teacher), ana.urgency === 'high' && h('span', { class: 'tag red' }, 'терміново')),
        ana.next_step && h('div', { class: 'muted' }, 'Що зробити: ' + ana.next_step),
        ['book_lesson', 'trial', 'reschedule'].includes(ana.intent) && h('button', { class: 'btn btn-teal btn-small', onclick: () => bookFromChat(c, ana) }, icon('calendar', 'tab-ico'), 'Записати з чату')) : null;

      const drafts = c.messages.filter((m) => m.direction === 'draft');
      const draftBox = drafts.length ? h('div', { class: 'drafts' }, h('div', { class: 'flabel' }, `Чернетки (${drafts.length})`), drafts.map((d) => h('div', { class: 'draft' },
        d.ai ? icon('sparkle', 'tab-ico') : null, h('span', { class: 'draft-text' }, d.body),
        h('button', { class: 'btn btn-ghost btn-small', onclick: () => { comp.text = d.body; comp.draftId = d.id; comp.ai = !!d.ai; drawFeed(c); } }, 'У редактор'),
        h('button', { class: 'icon-btn', 'aria-label': 'Видалити чернетку', onclick: () => guarded(async () => { await api('/api/messages/' + d.id, { method: 'DELETE' }); if (comp.draftId === d.id) Object.assign(comp, { text: '', draftId: null }); loadChat(); }) }, '✕')))) : null;

      const ta = h('textarea', { rows: 4, placeholder: comp.channel === 'note' ? 'Нотатка для команди — клієнт її не побачить' : 'Напишіть відповідь або натисніть «ШІ: відповідь»…', oninput: (e) => { comp.text = e.target.value; } });
      ta.value = comp.text;
      const wish = h('input', { placeholder: 'Побажання до ШІ (необов’язково): напр. запропонуй суботу', class: 'ai-wish' });
      const chOpts = [['telegram', 'Telegram', c.reach.telegram, c.telegram_id ? 'Telegram підключено' : 'Клієнт ще не писав боту'],
        ['instagram', 'Instagram', c.reach.instagram, c.instagram_id ? (c.reach.instagram ? `Можна відповідати до ${hm(c.reach.instagramWindowEnds)} ${shortDate(c.reach.instagramWindowEnds)}` : 'Instagram дозволяє відповісти лише 24 год після повідомлення клієнта') : 'Клієнт ще не писав в Instagram'],
        ['manual', 'Вручну', true, 'Надішлете самі (телефон, WhatsApp) — тут лише запис'], ['note', 'Нотатка', true, 'Бачить тільки команда']];
      const chBox = h('div', { class: 'pills ch-pills' }, chOpts.map(([k, l, okk, tip]) => h('button', { class: 'pill' + (comp.channel === k ? ' on' : ''), disabled: !okk, title: tip,
        onclick: () => { comp.channel = k; drawFeed(c); } }, chIcon(k), l)));
      const aiBtn = h('button', { class: 'btn btn-ghost', onclick: () => guarded(async () => {
        aiBtn.disabled = true; aiBtn.textContent = 'ШІ думає…';
        try {
          const r = await api(`/api/clients/${id}/ai`, { method: 'POST', body: { instruction: wish.value } });
          state.analysis[id] = r.analysis; Object.assign(comp, { text: r.draft.body, draftId: r.draft.id, ai: true });
          if (comp.channel === 'note') comp.channel = c.reach.best;
          toast('Чернетку готово — перевірте й надішліть'); await loadChat();
        } finally { aiBtn.disabled = false; }
      }) }, icon('sparkle', 'tab-ico'), 'ШІ: відповідь');
      const saveDraft = h('button', { class: 'btn btn-ghost', onclick: () => guarded(async () => {
        if (!comp.text.trim()) throw new Error('Порожньо');
        if (comp.draftId) await api('/api/messages/' + comp.draftId, { method: 'PATCH', body: { body: comp.text } });
        else comp.draftId = (await api(`/api/clients/${id}/messages`, { method: 'POST', body: { body: comp.text, direction: 'draft', ai: comp.ai } })).id;
        toast('Чернетку збережено'); loadChat(); loadList();
      }) }, 'Зберегти чернетку');
      const sendBtn = h('button', { class: 'btn btn-teal', onclick: () => guarded(async () => {
        if (!comp.text.trim()) throw new Error('Порожнє повідомлення');
        sendBtn.disabled = true;
        try {
          if (comp.channel === 'note') {
            await api(`/api/clients/${id}/messages`, { method: 'POST', body: { body: comp.text, direction: 'note' } });
            if (comp.draftId) await api('/api/messages/' + comp.draftId, { method: 'DELETE' });
          } else {
            await api(`/api/clients/${id}/messages`, { method: 'POST', body: { body: comp.text, direction: 'out', channel: comp.channel, draft_id: comp.draftId, ai: comp.ai } });
          }
          toast(comp.channel === 'note' ? 'Нотатку додано' : comp.channel === 'manual' ? 'Записано в історію' : 'Надіслано ✓');
          Object.assign(comp, { text: '', draftId: null, ai: false });
          await loadChat(); loadList();
        } finally { sendBtn.disabled = false; }
      }) }, comp.channel === 'note' ? 'Додати нотатку' : comp.channel === 'manual' ? 'Записати як надіслане' : 'Надіслати');

      feedBox.replaceChildren(
        h('div', { class: 'c3-head' }, avatar({ name: c.name, color: '#3a3a36' }), h('div', {}, h('b', {}, c.name),
          h('div', { class: 'muted' }, [c.telegram && 'TG ' + c.telegram, c.instagram && 'IG ' + c.instagram, c.phone].filter(Boolean).join(' · ') || 'контакти не вказані')),
          h('span', { class: 'spacer' }), h('button', { class: 'btn btn-teal btn-small', onclick: () => bookFromChat(c, state.analysis[id]) }, icon('calendar', 'tab-ico'), 'Записати')),
        ...[msgs, aiBox, draftBox].filter(Boolean),
        h('div', { class: 'composer' }, chBox, ta, h('div', { class: 'comp-actions' }, aiBtn, wish, h('span', { class: 'spacer' }), saveDraft, sendBtn),
          comp.ai && comp.channel !== 'note' ? h('div', { class: 'muted' }, '✨ Текст написав ШІ. Перевірте його — без вашого «Надіслати» нічого не піде.') : null));
    }

    function drawProfile(c) {
      const f = {};
      const inp = (k, attrs = {}) => (f[k] = h('input', { value: c[k] || '', ...attrs }));
      const notes = h('textarea', { rows: 3 }); notes.value = c.notes || '';
      const lang = h('select', {}, Object.entries({ ru: 'Русский', uk: 'Українська', pl: 'Polski', en: 'English' }).map(([k, l]) => h('option', { value: k, selected: (c.language || 'ru') === k }, l)));
      const lead = c.leads[0];
      const upcoming = c.events.filter((e) => e.status !== 'cancelled' && new Date(e.ends_at) > new Date()).reverse();
      profBox.replaceChildren(...[
        h('div', { class: 'flabel' }, 'Картка клієнта'),
        field('Ім’я', inp('name')),
        h('div', { class: 'grid2' }, field('Телефон', inp('phone')), field('Email', inp('email', { type: 'email' }))),
        h('div', { class: 'grid2' }, field('Telegram', inp('telegram', { placeholder: '@нік' })), field('Instagram', inp('instagram', { placeholder: '@нік' }))),
        h('div', { class: 'grid2' }, field('День народження', inp('birthday', { type: 'date' })), field('Мова', lang)),
        field('Теги (через кому)', inp('tags', { placeholder: 'дитина, абонемент, гурт…' })),
        field('Нотатки', notes),
        h('button', { class: 'btn btn-teal btn-small', onclick: () => guarded(async () => {
          const body = { language: lang.value, notes: notes.value }; for (const k in f) body[k] = f[k].value;
          if (!body.name.trim()) throw new Error('Вкажіть ім’я');
          await api('/api/clients/' + c.id, { method: 'PATCH', body }); toast('Збережено ✓'); loadChat(); loadList();
        }) }, 'Зберегти картку'),
        h('div', { class: 'auto-ids' }, h('div', { class: 'flabel' }, 'Підтягнуто автоматично'),
          h('div', {}, 'Джерело: ', c.source ? srcTag(c.source) : '—'),
          h('div', {}, 'Telegram ID: ', h('b', {}, c.telegram_id || '—')), h('div', {}, 'Instagram ID: ', h('b', {}, c.instagram_id || '—')),
          h('div', { class: 'muted' }, 'Клієнт у базі з ' + shortDate(c.created_at))),
        lead && h('div', {}, h('div', { class: 'flabel' }, 'Етап заявки'), h('div', { class: 'pills' }, Object.keys(STATUS).map((k) => h('button', { class: 'pill' + (lead.status === k ? ' on' : ''),
          onclick: () => guarded(async () => { await api('/api/leads/' + lead.id, { method: 'PATCH', body: { status: k } }); toast('Етап: ' + STATUS_ONE[k]); loadChat(); loadList(); }) }, STATUS_ONE[k])))),
        h('div', { class: 'flabel' }, `Найближчі записи (${upcoming.length})`),
        upcoming.length ? h('div', { class: 'rows' }, upcoming.slice(0, 5).map(eventRow)) : h('div', { class: 'muted' }, 'Немає'),
        h('div', { class: 'flabel' }, 'Постійний час'),
        c.series.length ? h('div', { class: 'rows' }, c.series.map((s) => h('button', { class: 'trow', onclick: () => seriesForm(s) },
          h('div', { class: 't-main' }, h('div', { class: 't-title' }, `${WEEKDAYS.find((w) => w[0] === s.weekday)?.[1]} ${s.start_time}`, !s.active && h('span', { class: 'tag red' }, 'на паузі')),
            h('div', { class: 't-sub' }, [SUBJECTS[s.subject] || KINDS[s.kind], s.teacher_name, s.format === 'online' ? 'онлайн' : s.hall_name].filter(Boolean).join(' · ')))))) : null,
        h('button', { class: 'btn btn-ghost btn-small', onclick: () => seriesForm({ client_id: c.id, client_name: c.name }) }, icon('regular', 'tab-ico'), 'Додати постійний час')].filter(Boolean));
    }

    await loadList();
    if (state.chatId) await loadChat();
  },

  async regular(v) {
    const list = await api('/api/series');
    v.append(head('Постійні учні', 'Той самий день і час щотижня', h('button', { class: 'btn btn-teal', onclick: () => seriesForm({}) }, icon('plus', 'tab-ico'), 'Додати постійного учня')));
    v.append(h('p', { class: 'muted', style: { 'margin-bottom': '16px' } }, 'CRM сама ставить ці уроки в розклад на 8 тижнів уперед. Якщо звичний зал у якийсь тиждень зайнятий — бере інший вільний. Якщо не виходить зовсім — створює завдання в «Нагадуваннях». Скасувати один тиждень можна в розкладі, сам постійний час залишиться.'));
    if (!list.length) { v.append(h('div', { class: 'empty' }, 'Постійних учнів ще немає')); return; }
    for (const [wd, , full] of WEEKDAYS) {
      const day = list.filter((s) => s.weekday === wd);
      if (!day.length) continue;
      v.append(h('div', { class: 'group' }, h('div', { class: 'group-title' }, h('h3', {}, full[0].toUpperCase() + full.slice(1)), h('span', { class: 'muted' }, `${day.filter((s) => s.active).length} учнів`)),
        h('div', { class: 'rows' }, day.map((s) => h('button', { class: 'trow', onclick: () => seriesForm(s), style: s.active ? null : { opacity: '0.5' } },
          h('span', { class: 't-time' }, s.start_time),
          h('div', { class: 't-main' }, h('div', { class: 't-title' }, s.client_name, s.kind === 'hall' ? h('span', { class: 'tag gold' }, 'Оренда') : h('span', { class: 'tag teal' }, SUBJECTS[s.subject] || ''), !s.active && h('span', { class: 'tag red' }, 'на паузі')),
            h('div', { class: 't-sub' }, [s.teacher_name, s.format === 'online' ? 'онлайн' : s.hall_name ? 'зал ' + s.hall_name : 'вільний зал', `${s.duration} хв`, 'з ' + s.starts_on.split('-').reverse().join('.'), s.ends_on && 'до ' + s.ends_on.split('-').reverse().join('.')].filter(Boolean).join(' · '))),
          h('span', { class: 'sw', style: { '--sc': s.teacher_color || 'var(--gold)' } }))))));
    }
  },

  async broadcasts(v) {
    const draft = state.broadcastDraft || { title: '', body: 'Здравствуйте, {name}! ', audience: {} };
    state.broadcastDraft = null;
    const aud = { mode: draft.audience.subject ? 'subject' : 'all', ...draft.audience };
    const title = h('input', { value: draft.title, placeholder: 'Напр.: Новорічний концерт учнів' });
    const body = h('textarea', { rows: 6 }); body.value = draft.body;
    const confirmBox = h('input', { type: 'checkbox' });
    const preview = h('div', { class: 'bc-preview' }, 'Рахую…');
    const audBox = h('div');
    const MODES = { all: 'Усім клієнтам', regular: 'Постійним учням', active: 'Були на уроках за 60 днів', subject: 'За предметом', teacher: 'За викладачем', source: 'Звідки прийшли', tag: 'З тегом' };
    const audience = () => {
      const a = {};
      if (aud.mode === 'regular') a.regular = 1;
      if (aud.mode === 'active') a.active_days = 60;
      if (aud.mode === 'subject' && aud.subject) a.subject = aud.subject;
      if (aud.mode === 'teacher' && aud.teacher_id) a.teacher_id = aud.teacher_id;
      if (aud.mode === 'source' && aud.source) a.source = aud.source;
      if (aud.mode === 'tag' && aud.tag) a.tag = aud.tag;
      return a;
    };
    async function recount() {
      const r = await api('/api/broadcasts/preview', { method: 'POST', body: { audience: audience() } });
      preview.replaceChildren(h('div', { class: 'bc-num' }, h('b', {}, r.telegram + r.instagram), h('span', {}, 'отримають автоматично')),
        h('div', { class: 'muted' }, `Telegram: ${r.telegram} · Instagram: ${r.instagram}`),
        r.manual ? h('div', { class: 'notice info' }, `${r.manual} із ${r.total} не отримають: у них немає Telegram, або минуло понад 24 год від їхнього останнього повідомлення в Instagram (правило Instagram). Їм можна написати вручну.`) : null,
        r.sample.length ? h('div', { class: 'muted' }, 'Наприклад: ' + r.sample.map((x) => x.name).join(', ')) : h('div', { class: 'muted' }, 'Нікого не знайдено'));
    }
    function drawAud() {
      const sub = [];
      if (aud.mode === 'subject') sub.push(h('div', { class: 'pills' }, Object.entries(SUBJECTS).map(([k, l]) => h('button', { class: 'pill' + (aud.subject === k ? ' on' : ''), onclick: () => { aud.subject = k; drawAud(); } }, l))));
      if (aud.mode === 'teacher') sub.push(h('div', { class: 'pills' }, teachers.filter((t) => t.active !== 0).map((t) => h('button', { class: 'pill' + (Number(aud.teacher_id) === Number(t.id) ? ' on' : ''), onclick: () => { aud.teacher_id = t.id; drawAud(); } }, t.name))));
      if (aud.mode === 'source') sub.push(h('div', { class: 'pills' }, Object.entries(SOURCES).filter(([k]) => k !== 'other').map(([k, l]) => h('button', { class: 'pill' + (aud.source === k ? ' on' : ''), onclick: () => { aud.source = k; drawAud(); } }, l))));
      if (aud.mode === 'tag') { const t = h('input', { value: aud.tag || '', placeholder: 'напр. дитина', onchange: (e) => { aud.tag = e.target.value.trim(); guarded(recount); } }); sub.push(t); }
      audBox.replaceChildren(h('div', { class: 'pills' }, Object.entries(MODES).map(([k, l]) => h('button', { class: 'pill' + (aud.mode === k ? ' on' : ''), onclick: () => { aud.mode = k; drawAud(); } }, l))), ...sub);
      guarded(recount);
    }
    const improve = h('button', { class: 'btn btn-ghost btn-small', onclick: () => guarded(async () => {
      improve.disabled = true; try { body.value = (await api('/api/ai/improve', { method: 'POST', body: { text: body.value, goal: 'broadcast' } })).text; toast('ШІ покращив текст — перевірте'); } finally { improve.disabled = false; }
    }) }, icon('sparkle', 'tab-ico'), 'Покращити текст (ШІ)');
    const send = h('button', { class: 'btn btn-teal btn-big', onclick: () => guarded(async () => {
      if (!confirmBox.checked) throw new Error('Поставте галочку, що перевірили текст і отримувачів');
      const r = await api('/api/broadcasts', { method: 'POST', body: { title: title.value, body: body.value, audience: audience(), confirm: true } });
      toast(`Розсилку запущено: ${r.recipients} отримувачів`); refresh();
    }) }, icon('broadcasts', 'tab-ico'), 'Розіслати');
    v.append(head('Розсилки', 'Повідомлення багатьом клієнтам одразу'));
    v.append(h('div', { class: 'bc-grid' },
      h('div', { class: 'group' }, field('Назва (бачить лише команда)', title), field('Текст повідомлення', body),
        h('div', { class: 'pc-line' }, improve, h('span', { class: 'muted' }, '{name} — підставиться ім’я клієнта')),
        h('div', { class: 'flabel', style: { 'margin-top': '16px' } }, 'Кому'), audBox),
      h('div', { class: 'group' }, h('div', { class: 'flabel' }, 'Перевірка'), preview,
        h('label', { class: 'check' }, confirmBox, h('span', {}, 'Я перевірила текст і список отримувачів')), send,
        h('p', { class: 'muted' }, 'Повідомлення йдуть через Telegram-бот та Instagram студії поступово, протягом кількох хвилин.'))));
    drawAud();
    const hist = await api('/api/broadcasts');
    v.append(h('div', { class: 'group' }, h('div', { class: 'group-title' }, h('h3', {}, 'Історія розсилок')),
      hist.length ? h('div', { class: 'rows' }, hist.map((b) => h('div', { class: 'trow' },
        h('div', { class: 't-main' }, h('div', { class: 't-title' }, b.title), h('div', { class: 't-sub' }, b.body)),
        h('span', { class: 'tag teal' }, `надіслано ${b.sent}`), b.queued ? h('span', { class: 'tag blue' }, `у черзі ${b.queued}`) : null, b.failed ? h('span', { class: 'tag red' }, `помилки ${b.failed}`) : null,
        h('span', { class: 't-side' }, shortDate(b.created_at))))) : h('div', { class: 'empty' }, 'Розсилок ще не було')));
  },

  async leads(v) {
    const all = await api('/api/leads');
    const src = state.leadSource;
    const list = src ? all.filter((l) => srcKey(l.source) === src) : all;
    v.append(head('Заявки', 'Instagram · Telegram · Сайт', h('button', { class: 'btn btn-teal', onclick: () => leadForm() }, icon('plus', 'tab-ico'), 'Нова заявка')));
    v.append(h('div', { class: 'pills', style: { 'margin-bottom': '16px' } },
      h('button', { class: 'pill' + (!src ? ' on' : ''), onclick: () => { state.leadSource = ''; refresh(); } }, `Усі · ${all.length}`),
      Object.entries(SOURCES).map(([k, label]) => h('button', { class: 'pill' + (src === k ? ' on' : ''), onclick: () => { state.leadSource = k; refresh(); } },
        srcIcon(k) && icon(k === 'site' ? 'globe' : k, 'tab-ico'), `${label} · ${all.filter((l) => srcKey(l.source) === k).length}`))));
    v.append(h('div', { class: 'kanban' }, Object.entries(STATUS).map(([st, label]) => {
      const items = list.filter((l) => l.status === st);
      return h('div', { class: 'kcol' }, h('div', { class: 'kcol-head' }, h('h3', {}, label), h('span', { class: 'n' }, items.length)),
        items.length ? items.map((l) => h('button', { class: 'kcard', onclick: () => leadCard(l.id) },
          h('div', { class: 'k-name' }, l.name),
          h('div', { class: 'k-meta' }, srcTag(l.source), l.subject && h('span', { class: 'tag teal' }, SUBJECTS[l.subject] || l.subject), l.format_pref && h('span', { class: 'tag blue' }, FORMATS[l.format_pref])),
          l.message && h('div', { class: 'k-msg' }, l.message),
          h('div', { class: 'k-time' }, ago(l.created_at)))) : h('div', { class: 'muted' }, '—'));
    })));
  },

  async clients(v) {
    let q = '';
    const box = h('div', { class: 'rows' });
    const load = async () => {
      const list = await api('/api/clients?q=' + encodeURIComponent(q));
      box.replaceChildren(...(list.length ? list.map((c) => h('button', { class: 'trow', onclick: () => openChat(c.id) },
        avatar({ name: c.name, color: '#3a3a36' }),
        h('div', { class: 't-main' }, h('div', { class: 't-title' }, c.name, c.source && srcTag(c.source)),
          h('div', { class: 't-sub' }, [c.phone, c.instagram && 'IG ' + c.instagram, c.telegram && 'TG ' + c.telegram, c.email].filter(Boolean).join(' · ') || 'Контакти не вказані')),
        h('span', { class: 't-side' }, 'з ' + shortDate(c.created_at)))) : [h('div', { class: 'empty' }, 'Клієнтів не знайдено')]));
    };
    v.append(head('Клієнти', 'База учнів', h('button', { class: 'btn btn-teal', onclick: () => clientForm() }, icon('plus', 'tab-ico'), 'Новий клієнт')));
    v.append(h('div', { class: 'group' }, h('input', { placeholder: 'Пошук: ім’я, телефон, Instagram, Telegram…', style: { 'margin-bottom': '14px' },
      oninput: (e) => { q = e.target.value; clearTimeout(load.t); load.t = setTimeout(load, 250); } }), box));
    await load();
  },

  async teachers(v) {
    const from = startOfDay(new Date());
    const evs = (await api(`/api/events?from=${from.toISOString()}&to=${addDays(from, 7).toISOString()}`)).filter((e) => e.status !== 'cancelled');
    v.append(head('Викладачі', 'Команда', me.role === 'admin' && h('button', { class: 'btn btn-ghost', onclick: () => teacherForm() }, icon('plus', 'tab-ico'), 'Додати викладача')));
    v.append(h('div', { class: 'cards' }, teachers.map((t) => {
      const mine = evs.filter((e) => Number(e.teacher_id) === Number(t.id));
      const today = mine.filter((e) => sameDay(e.starts_at, new Date()));
      return h('div', { class: 'pcard', style: t.active === 0 ? { opacity: '0.5' } : null },
        h('div', { class: 'pc-top' }, avatar(t, true), h('div', {}, h('h3', {}, t.name),
          h('div', { class: 'pc-line', style: { 'margin-top': '6px' } }, t.offline ? h('span', { class: 'tag gold' }, 'Офлайн') : null, t.online ? h('span', { class: 'tag blue' }, 'Онлайн') : null))),
        h('div', { class: 'pc-line' }, subjTags(t.subjects)),
        h('div', { class: 'pc-num' }, h('div', {}, h('b', {}, today.length), 'сьогодні'), h('div', {}, h('b', {}, mine.length), 'за 7 днів'), h('div', {}, h('b', {}, mine.filter((e) => e.format === 'online').length), 'онлайн')),
        today.length ? h('div', {}, today.map((e) => h('div', { class: 'muted' }, `${hm(e.starts_at)} · ${SUBJECTS[e.subject] || ''} · ${e.client_name || ''} · ${placeOf(e)}`)))
          : h('div', { class: 'muted' }, 'Сьогодні уроків немає'),
        h('div', { class: 'pc-line' },
          h('button', { class: 'btn btn-teal btn-small', onclick: () => bookingForm({ kind: 'lesson', teacher_id: t.id }) }, 'Записати учня'),
          h('button', { class: 'btn btn-ghost btn-small', onclick: () => { state.teacherFilter = t.id; show('schedule'); } }, 'Розклад'),
          me.role === 'admin' && h('button', { class: 'btn btn-ghost btn-small', onclick: () => teacherForm(t) }, 'Редагувати')));
    })));
  },

  async halls(v) {
    const day = startOfDay(new Date());
    const evs = (await api(`/api/events?from=${day.toISOString()}&to=${addDays(day, 1).toISOString()}`)).filter((e) => e.status !== 'cancelled' && e.format !== 'online');
    v.append(head('Зали', 'Jazz · Blues · Country · Rock', me.role === 'admin' && h('button', { class: 'btn btn-ghost', onclick: () => hallForm() }, icon('plus', 'tab-ico'), 'Додати зал')));
    const span = (END_H - START_H) * 60;
    v.append(h('div', { class: 'cards' }, halls.map((hall) => {
      const mine = evs.filter((e) => Number(e.hall_id) === Number(hall.id));
      const busyMin = mine.reduce((s, e) => s + (new Date(e.ends_at) - new Date(e.starts_at)) / 60000, 0);
      return h('div', { class: 'pcard', style: hall.active === 0 ? { opacity: '0.5' } : null },
        h('div', { class: 'pc-top' }, h('span', { class: 'hall-color', style: { '--hc': hall.color } }, hall.name[0]),
          h('div', {}, h('h3', {}, 'Зал «' + hall.name + '»'), h('div', { class: 'muted' }, [hall.sqm && hall.sqm + ' м²', hall.capacity && 'до ' + hall.capacity + ' осіб', hall.price_hour && hall.price_hour + ' zł / год'].filter(Boolean).join(' · ')))),
        h('div', { class: 'pc-line' }, subjTags(hall.equipment)),
        hall.features && h('div', { class: 'muted' }, hall.features),
        h('div', {}, h('div', { class: 'flabel' }, `Сьогодні зайнято ${Math.round(busyMin / 6) / 10} год`),
          h('div', { class: 'occ' }, mine.map((e) => {
            const a = ((new Date(e.starts_at) - day) / 60000 - START_H * 60) / span * 100;
            const b = ((new Date(e.ends_at) - day) / 60000 - START_H * 60) / span * 100;
            return h('i', { style: { left: Math.max(0, a) + '%', width: Math.max(0.5, Math.min(100, b) - Math.max(0, a)) + '%', '--oc': e.kind === 'hall' ? 'var(--gold)' : (teacherById(e.teacher_id)?.color || 'var(--teal)') } });
          })), h('div', { class: 'occ-scale' }, h('span', {}, START_H + ':00'), h('span', {}, '15:30'), h('span', {}, END_H + ':00'))),
        h('div', { class: 'pc-line' },
          h('button', { class: 'btn btn-gold btn-small', onclick: () => bookingForm({ kind: 'hall', hall_id: hall.id, pinHall: true }) }, 'Здати в оренду'),
          h('button', { class: 'btn btn-ghost btn-small', onclick: () => bookingForm({ kind: 'lesson', hall_id: hall.id, pinHall: true }) }, 'Урок тут'),
          me.role === 'admin' && h('button', { class: 'btn btn-ghost btn-small', onclick: () => hallForm(hall) }, 'Редагувати')));
    })));
  },

  async reminders(v) {
    const [list, outbox] = await Promise.all([api('/api/reminders'), api('/api/outbox?status=' + state.outboxStatus)]);
    v.append(head('Нагадування', 'Завдання й автоповідомлення', h('button', { class: 'btn btn-teal', onclick: () => reminderForm({}) }, icon('plus', 'tab-ico'), 'Нове нагадування')));
    v.append(h('div', { class: 'group' }, h('div', { class: 'group-title' }, h('h3', {}, 'Для команди')),
      list.length ? h('div', { class: 'rows' }, list.map((r) => h('div', { class: 'trow' },
        h('span', { class: 'dot' + (new Date(r.due_at) <= new Date() ? ' busy' : '') }),
        h('div', { class: 't-main' }, h('div', { class: 't-title' }, r.title), h('div', { class: 't-sub' }, (new Date(r.due_at) <= new Date() ? 'Час настав · ' : '') + shortDate(r.due_at) + ', ' + hm(r.due_at))),
        r.lead_id && h('button', { class: 'btn btn-ghost btn-small', onclick: () => leadCard(r.lead_id) }, 'Заявка'),
        h('button', { class: 'btn btn-teal btn-small', onclick: () => guarded(async () => { await api('/api/reminders/' + r.id, { method: 'PATCH', body: { status: 'done' } }); toast('Готово ✓'); refresh(); }) }, 'Зроблено'))))
        : h('div', { class: 'empty' }, 'Усе зроблено 🎉')));
    const OST = { manual: 'Надіслати вручну', failed: 'Не вдалося', queued: 'У черзі', sent: 'Надіслані' };
    v.append(h('div', { class: 'group' }, h('div', { class: 'group-title' }, h('h3', {}, 'Повідомлення клієнтам'), h('span', { class: 'muted' }, 'Нагадування за добу до уроку, підтвердження записів, розсилки')),
      h('div', { class: 'pills', style: { 'margin-bottom': '12px' } }, Object.entries(OST).map(([k, l]) => h('button', { class: 'pill' + (state.outboxStatus === k ? ' on' : ''), onclick: () => { state.outboxStatus = k; refresh(); } }, l))),
      outbox.length ? h('div', { class: 'rows' }, outbox.map((o) => h('div', { class: 'trow' },
        h('div', { class: 't-main' }, h('div', { class: 't-title' }, o.client_name || o.to_address || '—', h('span', { class: 'tag ' + (o.channel === 'telegram' ? 'src-telegram' : o.channel === 'instagram' ? 'src-instagram' : '') }, o.channel), o.to_address && h('span', { class: 'muted' }, o.to_address)),
          h('div', { class: 't-sub' }, o.body), o.error && h('div', { class: 't-sub err-text' }, o.error)),
        h('button', { class: 'btn btn-ghost btn-small', onclick: () => navigator.clipboard?.writeText(o.body).then(() => toast('Скопійовано')) }, 'Копіювати'),
        o.status === 'failed' && h('button', { class: 'btn btn-ghost btn-small', onclick: () => guarded(async () => { await api('/api/outbox/' + o.id, { method: 'PATCH', body: { status: 'queued' } }); toast('Спробуємо ще раз за хвилину'); refresh(); }) }, 'Спробувати ще'),
        ['manual', 'failed'].includes(o.status) && h('button', { class: 'btn btn-teal btn-small', onclick: () => guarded(async () => { await api('/api/outbox/' + o.id, { method: 'PATCH', body: { status: 'sent' } }); toast('Позначено як надіслане'); refresh(); }) }, 'Надіслала'))))
        : h('div', { class: 'empty' }, state.outboxStatus === 'manual' || state.outboxStatus === 'failed' ? 'Усе надіслано автоматично 🎉' : 'Порожньо'),
      h('p', { class: 'muted', style: { 'margin-top': '12px' } }, 'Telegram — автоматично завжди, коли клієнт хоч раз писав боту. Instagram — лише протягом 24 год після повідомлення клієнта (так вимагає Instagram). Інакше CRM створює завдання «надіслати вручну».')));
  },

  async settings(v) {
    v.append(head('Налаштування', 'Підключення, запис, таблиця, шаблони'));
    const [tpls, cfg] = await Promise.all([api('/api/templates'), api('/api/settings')]);
    const I = cfg.integrations;
    const intRow = (on, name, what) => h('div', { class: 'trow' }, h('span', { class: 'dot' + (on ? ' ok' : ' busy') }),
      h('div', { class: 't-main' }, h('div', { class: 't-title' }, name), h('div', { class: 't-sub' }, what)), h('span', { class: 'tag ' + (on ? 'teal' : 'red') }, on ? 'підключено' : 'не підключено'));
    v.append(h('div', { class: 'group' }, h('div', { class: 'group-title' }, h('h3', {}, 'Підключення')),
      h('div', { class: 'rows' },
        intRow(I.telegram, 'Telegram-бот', 'Повідомлення з Telegram у Чати, автоматичні нагадування, запис через бот'),
        intRow(I.instagram, 'Instagram Direct', 'Повідомлення з Instagram у Чати, відповіді з CRM (24 год після повідомлення клієнта)'),
        intRow(I.ai, 'ШІ-помічник (Claude)', 'Пояснює, що хоче клієнт, і пише чернетки відповідей'),
        intRow(I.sheets, 'Google Таблиця', 'Розклад у таблицю й записи з таблиці в CRM'),
        intRow(I.turnstile, 'Захист від спаму', 'Перевірка «я не робот» на сайті')),
      h('p', { class: 'muted', style: { 'margin-top': '10px' } }, 'Ключі підключень зберігаються тільки на сервері Cloudflare. Їх додає адміністратор — в цій сторінці їх не видно.')));
    const link = cfg.bookingUrl;
    v.append(h('div', { class: 'group' }, h('div', { class: 'group-title' }, h('h3', {}, 'Самостійний запис для клієнтів')),
      h('p', { class: 'muted' }, 'Клієнт обирає предмет, викладача й годину. Якщо вільний зал є — пропонуємо у студії, якщо ні — тільки онлайн. Запис чекає вашого підтвердження у «Головній».'),
      h('button', { class: 'btn btn-gold btn-small', style: { margin: '10px 0' }, onclick: () => previewBooking(link) }, 'Подивитися, як бачить клієнт'),
      h('div', { class: 'rows' }, [['Сайт (кнопка «Записатися»)', link + '?src=site'], ['Instagram (у шапку профілю та автовідповідь)', link + '?src=instagram'], ['Telegram (кнопка в боті додається сама)', link + '?src=telegram']].map(([l, u]) =>
        h('div', { class: 'trow' }, h('div', { class: 't-main' }, h('div', { class: 't-title' }, l), h('div', { class: 't-sub' }, u)),
          h('button', { class: 'btn btn-ghost btn-small', onclick: () => navigator.clipboard?.writeText(u).then(() => toast('Посилання скопійовано')) }, 'Копіювати'))))));
    if (me.role === 'admin') {
      const S = cfg.settings;
      const inputs = {};
      const inp = (k, attrs = {}) => (inputs[k] = h('input', { value: S[k] ?? '', ...attrs }));
      const last = cfg.sheetLast.result ? JSON.parse(cfg.sheetLast.result) : null;
      v.append(h('div', { class: 'group' }, h('div', { class: 'group-title' }, h('h3', {}, 'Google Таблиця')),
        h('p', { class: 'muted' }, `Команда й далі може працювати в таблиці. CRM кожні 10 хв: 1) записує розклад на 14 днів у вкладку «${S.sheet_export_tab}»; 2) забирає нові рядки з вкладки «${S.sheet_import_tab}» (дата, час, викладач, що, формат, зал, клієнт, телефон) і пише в рядок номер запису або що не так. «Особисте» у колонці «Що» — це особистий час викладача, клієнти його не зможуть забронювати.`),
        field('Посилання на таблицю', inp('sheet_id', { placeholder: 'https://docs.google.com/spreadsheets/d/…' })),
        h('div', { class: 'grid2' }, field('Вкладка з розкладом (пише CRM)', inp('sheet_export_tab')), field('Вкладка для нових записів (пише команда)', inp('sheet_import_tab'))),
        last && h('div', { class: 'notice ' + (last.error ? 'err' : 'ok') }, last.error ? 'Остання синхронізація: ' + last.error : last.skipped ? last.skipped
          : `Остання синхронізація ${cfg.sheetLast.at ? ago(cfg.sheetLast.at) : ''}: нових записів ${last.imported}, з помилками ${last.errors}, скасовано ${last.cancelled}, у розкладі ${last.exported}`),
        h('div', { class: 'pc-line' }, h('button', { class: 'btn btn-ghost btn-small', onclick: () => guarded(async () => { const r = await api('/api/sheets/sync', { method: 'POST', body: {} }); toast(r.skipped || `Готово: додано ${r.imported}, помилок ${r.errors}`); refresh(); }) }, 'Синхронізувати зараз'))));
      v.append(h('div', { class: 'group' }, h('div', { class: 'group-title' }, h('h3', {}, 'Правила')),
        h('div', { class: 'grid2' }, field('Нагадування клієнту за, год', inp('reminder_hours', { type: 'number', min: 2, max: 72 })),
          field('Запис відкритий наперед, днів', inp('booking_days_ahead', { type: 'number', min: 1, max: 90 })),
          field('Не раніше ніж за, хв до уроку', inp('booking_min_lead_minutes', { type: 'number', min: 0, max: 2880 })),
          field('Постійних учнів ставити наперед, тижнів', inp('series_weeks_ahead', { type: 'number', min: 1, max: 26 }))),
        h('button', { class: 'btn btn-teal', onclick: () => guarded(async () => {
          const body = {}; for (const k in inputs) body[k] = inputs[k].value;
          await api('/api/settings', { method: 'PATCH', body }); toast('Збережено ✓'); refresh();
        }) }, 'Зберегти налаштування')));
    }
    v.append(h('div', { class: 'group' }, h('div', { class: 'group-title' }, h('h3', {}, 'Шаблони повідомлень')),
      h('p', { class: 'muted', style: { 'margin-bottom': '12px' } }, 'Можна вставляти: {name} ім’я, {title} урок, {date} дата, {time} час, {teacher} викладач, {subject} предмет, {place} зал або онлайн, {calendar} посилання «додати в календар».'),
      tpls.map((t) => {
        const ta = h('textarea', {}); ta.value = t.body;
        return h('div', { class: 'field' }, h('span', {}, t.name), ta,
          me.role === 'admin' && h('button', { class: 'btn btn-ghost btn-small', style: { 'margin-top': '8px' }, onclick: () => guarded(async () => { await api('/api/templates/' + t.id, { method: 'PATCH', body: { body: ta.value } }); toast('Збережено ✓'); }) }, 'Зберегти'));
      })));
    if (me.role !== 'admin') return;
    const users = await api('/api/users');
    const email = h('input', { type: 'email', placeholder: 'email співробітника' });
    const role = h('select', {}, Object.entries(ROLES).map(([k, l]) => h('option', { value: k, selected: k === 'manager' }, l)));
    v.append(h('div', { class: 'group' }, h('div', { class: 'group-title' }, h('h3', {}, 'Хто має доступ')),
      h('div', { class: 'rows' }, users.map((u) => h('div', { class: 'trow' }, avatar({ name: u.name || u.email, color: '#3a3a36' }),
        h('div', { class: 't-main' }, h('div', { class: 't-title' }, u.email, u.active ? null : h('span', { class: 'tag red' }, 'вимкнено')), h('div', { class: 't-sub' }, ROLES[u.role])),
        u.id !== me.id && h('button', { class: 'btn btn-small ' + (u.active ? 'btn-danger' : 'btn-ghost'), onclick: () => guarded(async () => { await api('/api/users/' + u.id, { method: 'PATCH', body: { active: u.active ? 0 : 1 } }); refresh(); }) }, u.active ? 'Вимкнути' : 'Увімкнути')))),
      h('div', { class: 'grid3', style: { 'margin-top': '14px', 'align-items': 'end' } }, field('Email', email), field('Роль', role),
        h('div', { class: 'field' }, h('button', { class: 'btn btn-teal', onclick: () => guarded(async () => { await api('/api/users', { method: 'POST', body: { email: email.value, role: role.value } }); toast('Додано ✓'); refresh(); }) }, 'Додати'))),
      h('p', { class: 'muted' }, 'Цей email також треба дозволити в Cloudflare Access, інакше людина не побачить сторінку входу.')));
  },
};

function previewBooking(link) {
  if (!window.CRM_DEMO) { window.open(link + '?src=site', '_blank', 'noopener'); return; }
  const box = h('div', { class: 'bk-app bk-embed' });
  openModal('Сторінка запису (так бачить клієнт)', box);
  mountBooking(box, { api, src: 'site' });
}

// ---------- home cards ----------
const sourceLabel = (src) => {
  const k = String(src || '').replace(/^public:/, '');
  return src?.startsWith('public:') ? `сам записався (${SOURCES[k] || k})` : src === 'series' ? 'постійний учень' : src === 'sheet' ? 'з Google Таблиці' : '';
};
const REM_ST = { sent: ['teal', 'надіслано ✓'], queued: ['blue', 'у черзі'], manual: ['gold', 'надіслати вручну'], failed: ['red', 'не вдалося'], skipped: ['', 'пропущено'] };
function remindersTomorrowCard(rt) {
  if (!rt) return null;
  const all = rt.total, sent = rt.sent;
  return h('div', { class: 'group' }, h('div', { class: 'group-title' }, h('h3', {}, 'Нагадування на завтра'),
    h('span', { class: 'tag ' + (rt.problems ? 'red' : sent === all ? 'teal' : 'blue') }, `${sent} з ${all} надіслано`)),
    all ? h('div', { class: 'rows' }, rt.rows.map((r) => {
      const [cls, label] = REM_ST[r.reminder_status || 'queued'] || REM_ST.queued;
      return h('div', { class: 'trow' }, h('span', { class: 't-time' }, hm(r.starts_at)),
        h('div', { class: 't-main' }, h('div', { class: 't-title' }, r.client_name, h('span', { class: 'muted' }, r.title)),
          r.reminder_error && h('div', { class: 't-sub' }, r.reminder_error)),
        r.reminder_channel && r.reminder_status === 'sent' && h('span', { class: 'muted' }, CHANNELS[r.reminder_channel] || r.reminder_channel),
        h('span', { class: 'tag ' + cls }, r.reminder_status ? label : 'піде автоматично'));
    })) : h('div', { class: 'empty' }, 'Завтра уроків з клієнтами немає'),
    rt.problems ? h('p', { class: 'muted', style: { 'margin-top': '10px' } }, 'Червоні й жовті — CRM не змогла надіслати сама. Для кожного вже є завдання у «Нагадуваннях».') : null);
}
function hotText(w) {
  const d = new Date(w.starts_at);
  const date = d.toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' });
  return `🔥 Освободилось место: ${SUBJ_RU[w.subject] || w.subject_name} с преподавателем ${w.teacher_name.split(' ')[0]}, ${date} в ${hm(w.starts_at)}. ${w.offline ? 'В студии' : 'Онлайн'}. Напишите нам, чтобы записаться!`;
}
function hotWindowsCard(list) {
  if (!list || !list.length) return null;
  return h('div', { class: 'group hot-group' }, h('div', { class: 'group-title' }, h('h3', {}, icon('fire', 'tab-ico'), ' Гарячі вікна'), h('span', { class: 'muted' }, 'Звільнились після скасування — можна оголосити')),
    h('div', { class: 'hot-list' }, list.map((w) => h('div', { class: 'hot', style: { '--hc': w.teacher_color || 'var(--gold)' } },
      h('div', { class: 'hot-when' }, h('b', {}, hm(w.starts_at)), h('span', {}, shortDate(w.starts_at))),
      h('div', { class: 't-main' }, h('div', { class: 't-title' }, `${w.subject_name} · ${w.teacher_name}`),
        h('div', { class: 't-sub' }, w.offline ? `У студії${w.hall_name ? ', зал ' + w.hall_name : ''}${w.online ? ' або онлайн' : ''}` : 'Тільки онлайн — зали зайняті')),
      h('div', { class: 'hot-actions' },
        h('button', { class: 'btn btn-ghost btn-small', onclick: () => navigator.clipboard?.writeText(hotText(w)).then(() => toast('Текст скопійовано — вставте в Instagram чи Telegram')) }, 'Копіювати оголошення'),
        h('button', { class: 'btn btn-gold btn-small', onclick: () => { state.broadcastDraft = { title: 'Гаряче вікно ' + shortDate(w.starts_at), body: hotText(w), audience: { subject: w.subject } }; show('broadcasts'); } }, 'Розіслати учням'),
        h('button', { class: 'btn btn-teal btn-small', onclick: () => bookingForm({ kind: 'lesson', teacher_id: w.teacher_id, subject: w.subject, starts_at: w.starts_at, ends_at: w.ends_at, format: w.offline ? 'offline' : 'online', hall_id: w.hall_id }) }, 'Записати'))))));
}

// ---------- rows ----------
function leadRow(l) {
  return h('button', { class: 'trow', onclick: () => leadCard(l.id) }, srcTag(l.source),
    h('div', { class: 't-main' }, h('div', { class: 't-title' }, l.name, l.subject && h('span', { class: 'tag teal' }, SUBJECTS[l.subject])),
      h('div', { class: 't-sub' }, l.message || [l.phone, l.contact_pref].filter(Boolean).join(' · '))),
    h('span', { class: 't-side' }, ago(l.created_at)));
}
function eventRow(e) {
  const t = teacherById(e.teacher_id), hall = hallById(e.hall_id);
  return h('button', { class: 'trow', onclick: () => bookingForm(e) },
    h('span', { class: 't-time' }, `${hm(e.starts_at)}–${hm(e.ends_at)}`),
    h('div', { class: 't-main' }, h('div', { class: 't-title' }, e.title || KINDS[e.kind],
      e.kind === 'hall' ? h('span', { class: 'tag gold' }, 'Оренда') : e.kind === 'trial' ? h('span', { class: 'tag st-trial' }, 'Пробний') : null,
      e.status === 'cancelled' && h('span', { class: 'tag red' }, 'скасовано'), e.status === 'done' && h('span', { class: 'tag teal' }, 'відбулося'),
      e.status === 'pending' && h('span', { class: 'tag gold' }, 'чекає підтвердження'), e.series_id && h('span', { class: 'tag' }, '🔁')),
      h('div', { class: 't-sub' }, [t?.name, shortDate(e.starts_at)].filter(Boolean).join(' · '))),
    e.format === 'online' ? h('span', { class: 'tag blue' }, 'Онлайн') : hall && h('span', { class: 'tag', style: { 'border-color': hall.color, color: hall.color } }, hall.name));
}

// ---------- booking form (the heart of the CRM) ----------
async function bookingForm(init) {
  const clients = await api('/api/clients');
  const editing = !!init.id;
  const roundNext = () => { const d = new Date(); d.setMinutes(0, 0, 0); d.setHours(Math.min(END_H - 1, Math.max(START_H, d.getHours() + 1))); return d; };
  const startGuess = init.starts_at ? new Date(init.starts_at) : (init.day && !sameDay(init.day, new Date()) ? new Date(new Date(init.day).setHours(10, 0, 0, 0)) : roundNext());
  const st = {
    kind: init.kind || 'lesson', teacher_id: init.teacher_id || null, subject: init.subject || null, format: init.format || 'offline',
    hall_id: init.hall_id || null, pinHall: !!init.pinHall || editing, client_id: init.client_id || null, lead_id: init.lead_id || null,
    date: dateInput(startGuess), time: hm(startGuess),
    dur: init.starts_at && init.ends_at ? Math.round((new Date(init.ends_at) - new Date(init.starts_at)) / 60000) : 60,
    price: init.price ?? '', notes: init.notes || '',
  };
  if (st.teacher_id && !st.subject) { const s = listOf(teacherById(st.teacher_id)?.subjects); if (s.length === 1) st.subject = s[0]; }
  if (!st.teacher_id && st.subject && st.kind !== 'hall') {
    const can = teachers.filter((x) => x.active !== 0 && listOf(x.subjects).includes(st.subject));
    if (can.length === 1) st.teacher_id = can[0].id; // e.g. drums → the only drum teacher
  }
  const clientInput = h('input', { list: 'clientList', placeholder: 'Почніть вводити ім’я…', value: clients.find((c) => Number(c.id) === Number(st.client_id))?.name || init.client_name || '' });
  const phoneInput = h('input', { placeholder: '+48 … або @нік' });
  const newClientBox = h('div', { hidden: true }, field('Новий клієнт: телефон або нік', phoneInput));
  const body = h('div'), result = h('div');
  const saveBtn = h('button', { class: 'btn btn-teal btn-big' }, editing ? 'Зберегти зміни' : 'Забронювати');
  let check = null;

  const times = []; for (let m = START_H * 60; m < END_H * 60; m += 15) times.push(`${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`);
  if (!times.includes(st.time)) times.push(st.time);
  times.sort();

  const span = () => { const s = new Date(`${st.date}T${st.time}`); return { starts_at: s.toISOString(), ends_at: new Date(s.getTime() + st.dur * 60000).toISOString() }; };
  const isLesson = () => st.kind === 'lesson' || st.kind === 'trial';
  const needsTeacher = () => isLesson() || st.kind === 'block';
  const needsHall = () => st.kind === 'hall' || (isLesson() && st.format !== 'online');
  const payload = () => ({
    kind: st.kind, teacher_id: needsTeacher() ? st.teacher_id : null, subject: isLesson() ? st.subject : null,
    format: isLesson() ? st.format : 'offline', hall_id: needsHall() ? st.hall_id : null,
    client_id: st.client_id, lead_id: st.lead_id, price: st.price === '' ? null : Number(st.price), notes: st.notes, ...span(),
  });
  const ask = (p) => api('/api/availability?' + new URLSearchParams(Object.entries({ ...p, ...(editing ? { id: init.id } : {}) }).filter(([, v]) => v != null && v !== '').map(([k, v]) => [k, String(v)])));

  async function recheck() {
    check = await ask(payload());
    if (needsHall() && !st.pinHall && !check.freeHalls.includes(Number(st.hall_id))) {
      st.hall_id = check.freeHalls[0] || null; // pick the first free suitable hall automatically
      check = await ask(payload());
    }
    draw();
  }

  function draw() {
    const t = teacherById(st.teacher_id);
    const parts = [];
    parts.push(h('div', { class: 'big-toggle four' }, Object.entries({ lesson: 'Учень на урок', trial: 'Перше знайомство', hall: 'Зал без викладача', block: 'Особистий час викладача' }).map(([k, sub]) =>
      h('button', { type: 'button', class: st.kind === k ? 'on' : '', onclick: () => { st.kind = k; recheck(); } }, h('b', {}, KINDS[k]), h('small', {}, sub)))));
    if (needsTeacher()) {
      parts.push(h('div', { class: 'field' }, h('span', { class: 'flabel' }, 'Викладач'), h('div', { class: 'tpick' }, teachers.filter((x) => x.active !== 0).map((x) =>
        h('button', { type: 'button', class: Number(st.teacher_id) === Number(x.id) ? 'on' : '', onclick: () => {
          st.teacher_id = x.id; const s = listOf(x.subjects);
          if (!s.includes(st.subject)) st.subject = s.length === 1 ? s[0] : null;
          if (!x.online && st.format === 'online') st.format = 'offline';
          if (!x.offline) st.format = 'online';
          recheck();
        } }, avatar(x), h('span', {}, h('b', {}, x.name), h('small', {}, listOf(x.subjects).map((s) => SUBJECTS[s]).join(', '))))))));
    }
    if (isLesson()) {
      parts.push(h('div', { class: 'field' }, h('span', { class: 'flabel' }, 'Предмет'), h('div', { class: 'pills' }, Object.entries(SUBJECTS).map(([k, label]) =>
        h('button', { type: 'button', class: 'pill' + (st.subject === k ? ' on' : ''), disabled: !!t && !listOf(t.subjects).includes(k), onclick: () => { st.subject = k; recheck(); } }, label)))));
    }
    parts.push(h('div', { class: 'grid3' },
      field('Дата', h('input', { type: 'date', value: st.date, onchange: (e) => { if (e.target.value) { st.date = e.target.value; recheck(); } } })),
      field('Початок', h('select', { onchange: (e) => { st.time = e.target.value; recheck(); } }, times.map((x) => h('option', { value: x, selected: x === st.time }, x)))),
      field('Тривалість', h('select', { onchange: (e) => { st.dur = Number(e.target.value); recheck(); } },
        [[30, '30 хв'], [45, '45 хв'], [60, '1 год'], [90, '1,5 год'], [120, '2 год'], [180, '3 год']].map(([m, l]) => h('option', { value: m, selected: m === st.dur }, l))))));
    if (isLesson()) {
      parts.push(h('div', { class: 'field' }, h('span', { class: 'flabel' }, 'Формат'), h('div', { class: 'big-toggle' },
        h('button', { type: 'button', class: st.format === 'offline' ? 'on' : '', disabled: !!t && !t.offline, onclick: () => { st.format = 'offline'; recheck(); } }, h('b', {}, 'Офлайн'), h('small', {}, 'У залі студії')),
        h('button', { type: 'button', class: st.format === 'online' ? 'on' : '', disabled: !!t && !t.online, onclick: () => { st.format = 'online'; recheck(); } }, h('b', {}, 'Онлайн'), h('small', {}, 'Зал не потрібен')))));
    }
    if (needsHall()) {
      parts.push(h('div', { class: 'field' }, h('span', { class: 'flabel' }, 'Зал'), h('div', { class: 'hpick' }, halls.filter((x) => x.active !== 0).map((x) => {
        const id = Number(x.id);
        const busy = check?.busyHalls.includes(id), unsuit = check?.unsuitableHalls.includes(id);
        return h('button', { type: 'button', class: (Number(st.hall_id) === id ? 'on ' : '') + (busy ? 'busy' : unsuit ? 'unsuit' : ''), style: { '--hc': x.color },
          disabled: busy || unsuit, onclick: () => { st.hall_id = id; st.pinHall = true; recheck(); } },
          h('b', {}, x.name), h('small', {}, busy ? 'Зайнятий' : unsuit ? 'Немає умов' : 'Вільний'));
      }))));
    }
    if (check?.suggestOnline && isLesson() && st.format === 'offline') {
      parts.push(h('div', { class: 'notice info' }, h('span', {}, `Усі відповідні зали в цей час зайняті, але ${t?.name || 'викладач'} вільна. Урок можна провести онлайн.`),
        h('button', { type: 'button', class: 'btn btn-teal btn-small', onclick: () => { st.format = 'online'; recheck(); } }, 'Зробити онлайн')));
    }
    parts.push(h('div', { class: 'sep' }));
    if (st.kind !== 'block') parts.push(h('div', { class: 'grid2' }, field('Клієнт', clientInput), field('Ціна, zł', h('input', { type: 'number', min: 0, value: st.price, placeholder: 'необов’язково', oninput: (e) => { st.price = e.target.value; } }))));
    parts.push(newClientBox);
    parts.push(field('Нотатка', h('textarea', { oninput: (e) => { st.notes = e.target.value; } }, st.notes)));
    body.replaceChildren(...parts);
    const where = st.kind === 'block' ? 'особистий час' : isLesson() && st.format === 'online' ? 'онлайн' : 'зал ' + (hallById(st.hall_id)?.name || '');
    result.replaceChildren(check && !check.ok ? h('div', { class: 'notice err' }, check.errors.join('. ')) : check ? h('div', { class: 'notice ok' }, `✓ Вільно: ${dayLabel(st.date + 'T12:00')}, ${st.time}, ${where}`) : '');
    saveBtn.disabled = !check?.ok;
  }

  clientInput.addEventListener('input', () => {
    const found = clients.find((c) => c.name.toLowerCase() === clientInput.value.trim().toLowerCase());
    st.client_id = found ? found.id : null;
    newClientBox.hidden = !!found || !clientInput.value.trim();
  });

  saveBtn.addEventListener('click', () => guarded(async () => {
    saveBtn.disabled = true;
    try {
      if (!st.client_id && clientInput.value.trim()) {
        const v = phoneInput.value.trim();
        const c = await api('/api/clients', { method: 'POST', body: { name: clientInput.value.trim(), ...(v.startsWith('@') ? { instagram: v } : { phone: v }) } });
        st.client_id = c.id;
      }
      if (editing) await api('/api/events/' + init.id, { method: 'PATCH', body: payload() });
      else await api('/api/events', { method: 'POST', body: payload() });
      if (st.lead_id && !editing) await api('/api/leads/' + st.lead_id, { method: 'PATCH', body: { status: st.kind === 'trial' ? 'trial' : 'won', client_id: st.client_id } });
      toast(editing ? 'Збережено ✓' : 'Заброньовано ✓');
      closeModal(); state.day = startOfDay(new Date(`${st.date}T12:00`)); refresh();
    } finally { saveBtn.disabled = false; }
  }));

  const actions = [saveBtn, h('button', { class: 'btn btn-ghost', onclick: closeModal }, 'Закрити'), h('span', { class: 'spacer' })];
  if (editing && init.status === 'pending') {
    actions.unshift(h('button', { class: 'btn btn-gold btn-big', onclick: () => guarded(async () => { await api('/api/events/' + init.id, { method: 'PATCH', body: { status: 'scheduled' } }); toast('Підтверджено ✓ Клієнт отримає повідомлення'); closeModal(); refresh(); }) }, 'Підтвердити запис'));
  }
  if (editing && init.status !== 'cancelled') {
    if (init.status !== 'done') actions.push(h('button', { class: 'btn btn-ghost', onclick: () => guarded(async () => { await api('/api/events/' + init.id, { method: 'PATCH', body: { status: 'done' } }); toast('Позначено: відбулося'); closeModal(); refresh(); }) }, 'Відбулося'));
    actions.push(h('button', { class: 'btn btn-danger', onclick: () => guarded(async () => { await api('/api/events/' + init.id, { method: 'PATCH', body: { status: 'cancelled' } }); toast('Бронювання скасовано'); closeModal(); refresh(); }) }, 'Скасувати бронювання'));
  }
  openModal(editing ? 'Бронювання' : 'Нове бронювання',
    h('datalist', { id: 'clientList' }, clients.map((c) => h('option', { value: c.name }))),
    editing && init.status === 'cancelled' ? h('div', { class: 'notice err' }, 'Це бронювання скасоване') : null,
    editing && init.status === 'pending' ? h('div', { class: 'notice info' }, `Клієнт записався сам (${sourceLabel(init.source) || 'онлайн'}). Час уже тримається — підтвердіть або змініть.`) : null,
    editing && init.series_id ? h('div', { class: 'muted', style: { 'margin-bottom': '10px' } }, '🔁 Урок постійного учня. Зміни тут — лише для цього тижня.') : null,
    body, result, h('div', { class: 'form-actions' }, actions));
  await recheck();
}

// ---------- leads ----------
async function leadCard(id) {
  const l = await api('/api/leads/' + id);
  const setStatus = (s) => guarded(async () => { await api('/api/leads/' + id, { method: 'PATCH', body: { status: s } }); toast('Етап: ' + STATUS_ONE[s]); refresh(); leadCard(id); });
  openModal(l.name,
    h('div', { class: 'pc-line', style: { 'margin-bottom': '12px' } }, srcTag(l.source), stTag(l.status), l.subject && h('span', { class: 'tag teal' }, SUBJECTS[l.subject]), l.format_pref && h('span', { class: 'tag blue' }, FORMATS[l.format_pref]), h('span', { class: 'muted' }, ago(l.created_at))),
    h('div', { class: 'muted', style: { 'margin-bottom': '12px' } }, [l.phone && '📞 ' + l.phone, l.contact_pref && '💬 ' + l.contact_pref, l.email && '✉️ ' + l.email].filter(Boolean).join('    ')),
    l.message && h('div', { class: 'notice info' }, l.message),
    h('div', { class: 'flabel' }, 'Етап'),
    h('div', { class: 'pills', style: { 'margin-bottom': '16px' } }, Object.keys(STATUS).map((k) => h('button', { class: 'pill' + (l.status === k ? ' on' : ''), onclick: () => setStatus(k) }, STATUS_ONE[k]))),
    h('div', { class: 'pc-line', style: { 'margin-bottom': '16px' } },
      h('button', { class: 'btn btn-teal', onclick: () => guarded(async () => {
        const c = await api(`/api/leads/${id}/convert`, { method: 'POST', body: {} });
        bookingForm({ kind: 'trial', lead_id: id, client_id: c.id, client_name: c.name, subject: l.subject, format: l.format_pref || 'offline' });
      }) }, 'Записати на пробний урок'),
      h('button', { class: 'btn btn-ghost', onclick: () => reminderForm({ lead_id: id, title: 'Зв’язатися: ' + l.name }) }, 'Нагадати'),
      l.client_id ? h('button', { class: 'btn btn-ghost', onclick: () => openChat(l.client_id) }, 'Чат і картка клієнта')
        : h('button', { class: 'btn btn-ghost', onclick: () => guarded(async () => { await api(`/api/leads/${id}/convert`, { method: 'POST', body: {} }); toast('Клієнта створено ✓'); leadCard(id); }) }, 'Зробити клієнтом')),
    chat(l.messages, `/api/leads/${id}/messages`, () => leadCard(id), l.source));
}

function pillPicker(obj, st, key, allowEmpty) {
  const box = h('div', { class: 'pills' });
  const draw = () => box.replaceChildren(...Object.entries(obj).map(([k, label]) => h('button', { type: 'button', class: 'pill' + (st[key] === k ? ' on' : ''),
    onclick: () => { st[key] = st[key] === k && allowEmpty ? '' : k; draw(); } }, label)));
  draw(); return box;
}
function leadForm() {
  const st = { source: 'instagram', subject: '', format_pref: '' };
  const name = h('input'), phone = h('input'), contact = h('input', { placeholder: '@нік або посилання' }), msg = h('textarea');
  openModal('Нова заявка',
    h('div', { class: 'field' }, h('span', { class: 'flabel' }, 'Звідки прийшла'), pillPicker(SOURCES, st, 'source', false)),
    h('div', { class: 'grid2' }, field('Ім’я *', name), field('Телефон', phone)),
    field('Instagram / Telegram', contact),
    h('div', { class: 'field' }, h('span', { class: 'flabel' }, 'Що цікавить'), pillPicker(SUBJECTS, st, 'subject', true)),
    h('div', { class: 'field' }, h('span', { class: 'flabel' }, 'Формат'), pillPicker(FORMATS, st, 'format_pref', true)),
    field('Повідомлення клієнта', msg),
    h('div', { class: 'form-actions' }, h('button', { class: 'btn btn-teal btn-big', onclick: () => guarded(async () => {
      if (!name.value.trim()) throw new Error('Вкажіть ім’я');
      await api('/api/leads', { method: 'POST', body: { name: name.value, phone: phone.value, contact_pref: contact.value, message: msg.value, ...st } });
      toast('Заявку додано ✓'); closeModal(); refresh();
    }) }, 'Додати заявку'), h('button', { class: 'btn btn-ghost', onclick: closeModal }, 'Скасувати')));
}

function chat(messages, postUrl, reload, source) {
  const text = h('textarea', { placeholder: 'Нотатка або текст листування…' });
  const st = { dir: 'note' };
  const box = h('div', { class: 'chat' }, messages.length ? messages.map((m) => h('div', { class: 'msg ' + m.direction },
    h('small', {}, `${shortDate(m.created_at)} ${hm(m.created_at)} · ${m.direction === 'in' ? 'клієнт' : (m.author_email || '').split('@')[0]}`), m.body)) : h('div', { class: 'muted' }, 'Поки порожньо'));
  setTimeout(() => { box.scrollTop = box.scrollHeight; });
  return h('div', {},
    h('div', { class: 'flabel' }, 'Листування і нотатки' + (source === 'instagram' || source === 'telegram' ? ` · після підключення ${SOURCES[source]} повідомлення з’являтимуться тут самі` : '')),
    box, h('div', { style: { 'margin-bottom': '8px' } }, pillPicker({ note: 'Нотатка', in: 'Клієнт написав', out: 'Ми відповіли' }, st, 'dir', false)),
    h('div', { class: 'chat-send' }, text, h('button', { class: 'btn btn-teal', onclick: () => guarded(async () => {
      if (!text.value.trim()) return;
      await api(postUrl, { method: 'POST', body: { body: text.value, direction: st.dir } }); reload();
    }) }, 'Додати')));
}

// ---------- clients ----------
function clientCard(id) { openChat(id); }
function openChat(id) { closeModal(); state.chatId = Number(id); state.chatFilter = 'all'; state.chatQ = ''; show('chats'); }
function chIcon(ch) {
  if (ch === 'telegram') return h('span', { class: 'ch tg', title: 'Telegram' }, icon('telegram', ''));
  if (ch === 'instagram') return h('span', { class: 'ch ig', title: 'Instagram' }, icon('instagram', ''));
  if (ch === 'site') return h('span', { class: 'ch site', title: 'Сайт' }, icon('globe', ''));
  return null;
}
function msgBubble(m) {
  const who = m.direction === 'in' ? 'клієнт' : m.author_email === 'system' ? 'CRM автоматично' : (m.author_email || '').split('@')[0];
  return h('div', { class: 'msg ' + m.direction + (m.status === 'failed' ? ' failed' : '') },
    h('small', {}, chIcon(m.channel), `${shortDate(m.created_at)} ${hm(m.created_at)} · ${who}`, m.ai ? ' · ✨ ШІ' : '',
      m.status === 'failed' ? ' · ⚠️ не доставлено' : m.status === 'manual' ? ' · надіслано вручну' : ''), m.body);
}
function bookFromChat(c, ana) {
  const lead = c.leads?.[0];
  bookingForm({ client_id: c.id, client_name: c.name, lead_id: lead?.id,
    kind: ana?.intent === 'trial' || (lead && ['new', 'in_progress'].includes(lead.status)) ? 'trial' : 'lesson',
    subject: ana && ana.subject !== 'unknown' ? ana.subject : lead?.subject || undefined,
    format: ana && ana.format !== 'unknown' ? ana.format : lead?.format_pref || 'offline' });
}

async function seriesForm(s0) {
  const s = { kind: 'lesson', format: 'offline', duration: 60, weekday: 1, start_time: '17:00', active: 1, starts_on: dateInput(new Date()), ...s0 };
  const clients = await api('/api/clients');
  const clientInput = h('input', { list: 'serClients', value: s.client_name || clients.find((c) => c.id === s.client_id)?.name || '', placeholder: 'Ім’я учня' });
  const body = h('div');
  function draw() {
    const t = teacherById(s.teacher_id);
    const isL = s.kind !== 'hall';
    body.replaceChildren(
      field('Учень', clientInput),
      h('div', { class: 'big-toggle' }, [['lesson', 'Урок'], ['hall', 'Оренда залу']].map(([k, l]) => h('button', { type: 'button', class: s.kind === k ? 'on' : '', onclick: () => { s.kind = k; draw(); } }, h('b', {}, l)))),
      isL && h('div', { class: 'field' }, h('span', { class: 'flabel' }, 'Викладач'), h('div', { class: 'tpick' }, teachers.filter((x) => x.active !== 0).map((x) =>
        h('button', { type: 'button', class: Number(s.teacher_id) === Number(x.id) ? 'on' : '', onclick: () => { s.teacher_id = x.id; const sub = listOf(x.subjects); if (!sub.includes(s.subject)) s.subject = sub[0]; draw(); } },
          avatar(x), h('span', {}, h('b', {}, x.name), h('small', {}, listOf(x.subjects).map((k) => SUBJECTS[k]).join(', '))))))),
      isL && h('div', { class: 'field' }, h('span', { class: 'flabel' }, 'Предмет'), h('div', { class: 'pills' }, Object.entries(SUBJECTS).map(([k, l]) =>
        h('button', { type: 'button', class: 'pill' + (s.subject === k ? ' on' : ''), disabled: !!t && !listOf(t.subjects).includes(k), onclick: () => { s.subject = k; draw(); } }, l)))),
      h('div', { class: 'field' }, h('span', { class: 'flabel' }, 'День тижня'), h('div', { class: 'pills' }, WEEKDAYS.map(([n, l]) =>
        h('button', { type: 'button', class: 'pill' + (Number(s.weekday) === n ? ' on' : ''), onclick: () => { s.weekday = n; draw(); } }, l)))),
      h('div', { class: 'grid3' }, field('Час', h('input', { type: 'time', step: 900, value: s.start_time, onchange: (e) => { s.start_time = e.target.value; } })),
        field('Тривалість', h('select', { onchange: (e) => { s.duration = Number(e.target.value); } }, [[30, '30 хв'], [45, '45 хв'], [60, '1 год'], [90, '1,5 год'], [120, '2 год'], [180, '3 год']].map(([m, l]) => h('option', { value: m, selected: m === Number(s.duration) }, l)))),
        field('Ціна, zł', h('input', { type: 'number', value: s.price ?? '', oninput: (e) => { s.price = e.target.value === '' ? null : Number(e.target.value); } }))),
      isL && h('div', { class: 'big-toggle' }, Object.entries(FORMATS).map(([k, l]) => h('button', { type: 'button', class: s.format === k ? 'on' : '', onclick: () => { s.format = k; draw(); } }, h('b', {}, l)))),
      (!isL || s.format === 'offline') && h('div', { class: 'field' }, h('span', { class: 'flabel' }, 'Звичний зал'), h('div', { class: 'pills' },
        h('button', { type: 'button', class: 'pill' + (!s.hall_id ? ' on' : ''), onclick: () => { s.hall_id = null; draw(); } }, 'Будь-який вільний'),
        halls.filter((x) => x.active !== 0 && (!isL || !s.subject || listOf(x.equipment).includes(s.subject))).map((x) =>
          h('button', { type: 'button', class: 'pill' + (Number(s.hall_id) === Number(x.id) ? ' on' : ''), onclick: () => { s.hall_id = x.id; draw(); } }, x.name)))),
      h('div', { class: 'grid2' }, field('Починаючи з', h('input', { type: 'date', value: s.starts_on, onchange: (e) => { s.starts_on = e.target.value; } })),
        field('До (необов’язково)', h('input', { type: 'date', value: s.ends_on || '', onchange: (e) => { s.ends_on = e.target.value || null; } }))),
      field('Нотатка', h('input', { value: s.notes || '', oninput: (e) => { s.notes = e.target.value; } })),
      s.id && h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: !s.active, onchange: (e) => { s.active = e.target.checked ? 0 : 1; } }), h('span', {}, 'Поставити на паузу (майбутні уроки приберуться з розкладу)')));
  }
  draw();
  const save = h('button', { class: 'btn btn-teal btn-big', onclick: () => guarded(async () => {
    const c = clients.find((x) => x.name.toLowerCase() === clientInput.value.trim().toLowerCase());
    if (!c) throw new Error('Оберіть учня зі списку (або спершу створіть клієнта)');
    const payload = { client_id: c.id, teacher_id: s.kind === 'hall' ? null : s.teacher_id, hall_id: s.hall_id || null, kind: s.kind, subject: s.kind === 'hall' ? null : s.subject,
      format: s.kind === 'hall' ? 'offline' : s.format, weekday: s.weekday, start_time: s.start_time, duration: s.duration, starts_on: s.starts_on, ends_on: s.ends_on || null,
      price: s.price ?? null, notes: s.notes || null, active: s.active };
    const r = await api(s.id ? '/api/series/' + s.id : '/api/series', { method: s.id ? 'PATCH' : 'POST', body: payload });
    const st = r.stats || {};
    toast(`Збережено ✓ У розклад додано уроків: ${st.created || 0}${st.conflicts ? `, конфліктів: ${st.conflicts} (див. Нагадування)` : ''}`);
    closeModal(); refresh();
  }) }, 'Зберегти');
  openModal(s.id ? 'Постійний час' : 'Новий постійний учень', h('datalist', { id: 'serClients' }, clients.map((c) => h('option', { value: c.name }))), body,
    h('div', { class: 'form-actions' }, save, h('button', { class: 'btn btn-ghost', onclick: closeModal }, 'Скасувати')));
}

function clientForm(c = {}) {
  const f = {}; for (const k of ['name', 'phone', 'instagram', 'telegram', 'email']) f[k] = h('input', { value: c[k] || '' });
  const notes = h('textarea', {}, c.notes || '');
  const lang = h('select', {}, Object.entries({ ru: 'Русский', uk: 'Українська', pl: 'Polski', en: 'English' }).map(([k, l]) => h('option', { value: k, selected: (c.language || 'ru') === k }, l)));
  openModal(c.id ? 'Редагувати клієнта' : 'Новий клієнт',
    field('Ім’я *', f.name), h('div', { class: 'grid2' }, field('Телефон', f.phone), field('Email', f.email), field('Instagram', f.instagram), field('Telegram', f.telegram)),
    field('Мова повідомлень', lang), field('Нотатки', notes),
    h('div', { class: 'form-actions' }, h('button', { class: 'btn btn-teal btn-big', onclick: () => guarded(async () => {
      const body = { language: lang.value, notes: notes.value }; for (const k in f) body[k] = f[k].value;
      if (!body.name.trim()) throw new Error('Вкажіть ім’я');
      await api(c.id ? '/api/clients/' + c.id : '/api/clients', { method: c.id ? 'PATCH' : 'POST', body });
      toast('Збережено ✓'); closeModal(); refresh();
    }) }, 'Зберегти'), h('button', { class: 'btn btn-ghost', onclick: closeModal }, 'Скасувати')));
}

// ---------- teachers / halls editing (admin) ----------
function subjectChecks(selected) {
  const set = new Set(listOf(selected));
  const box = h('div', { class: 'pills' });
  const draw = () => box.replaceChildren(...Object.entries(SUBJECTS).map(([k, l]) => h('button', { type: 'button', class: 'pill' + (set.has(k) ? ' on' : ''), onclick: () => { if (set.has(k)) set.delete(k); else set.add(k); draw(); } }, l)));
  draw(); return { box, value: () => [...set].join(',') };
}
function teacherForm(t = {}) {
  const name = h('input', { value: t.name || '' }), color = h('input', { type: 'color', value: t.color || '#00c4b3', style: { height: '44px', padding: '4px' } });
  const subj = subjectChecks(t.subjects || '');
  const fmt = { online: t.online ?? 1, offline: t.offline ?? 1 };
  const fmtBox = h('div', { class: 'pills' });
  const drawF = () => fmtBox.replaceChildren(...Object.entries(FORMATS).map(([k, l]) => h('button', { type: 'button', class: 'pill' + (fmt[k] ? ' on' : ''), onclick: () => { fmt[k] = fmt[k] ? 0 : 1; drawF(); } }, l)));
  drawF();
  let hours = DEFAULT_HOURS;
  try { if (t.work_hours) hours = JSON.parse(t.work_hours); } catch { /* default */ }
  const hourInputs = WEEKDAYS.map(([n, l]) => [n, h('input', { value: hours[n] ?? '', placeholder: 'вихідний' }), l]);
  openModal(t.id ? t.name : 'Новий викладач', h('div', { class: 'grid2' }, field('Ім’я', name), field('Колір у розкладі', color)),
    h('div', { class: 'field' }, h('span', { class: 'flabel' }, 'Що викладає'), subj.box), h('div', { class: 'field' }, h('span', { class: 'flabel' }, 'Як працює'), fmtBox),
    h('div', { class: 'field' }, h('span', { class: 'flabel' }, 'Години для самозапису клієнтів (напр. 10:00-20:00; порожньо — вихідний)'),
      h('div', { class: 'hours-grid' }, hourInputs.map(([, inp, l]) => h('label', { class: 'field' }, h('span', {}, l), inp)))),
    h('div', { class: 'form-actions' }, h('button', { class: 'btn btn-teal btn-big', onclick: () => guarded(async () => {
      const wh = {};
      for (const [n, inp] of hourInputs) {
        const val = inp.value.trim().replace(/\s+/g, '').replace('–', '-');
        if (val && !/^\d{1,2}:\d{2}-\d{1,2}:\d{2}$/.test(val)) throw new Error('Години пишіть так: 10:00-20:00');
        wh[n] = val;
      }
      const body = { name: name.value, color: color.value, subjects: subj.value(), ...fmt, work_hours: JSON.stringify(wh) };
      if (!body.subjects) throw new Error('Оберіть хоча б один предмет');
      await api(t.id ? '/api/teachers/' + t.id : '/api/teachers', { method: t.id ? 'PATCH' : 'POST', body });
      await loadRefs(); toast('Збережено ✓'); closeModal(); refresh();
    }) }, 'Зберегти'), h('button', { class: 'btn btn-ghost', onclick: closeModal }, 'Скасувати'),
    t.id && h('span', { class: 'spacer' }), t.id && h('button', { class: 'btn btn-danger', onclick: () => guarded(async () => { await api('/api/teachers/' + t.id, { method: 'PATCH', body: { active: t.active === 0 ? 1 : 0 } }); await loadRefs(); closeModal(); refresh(); }) }, t.active === 0 ? 'Повернути' : 'Сховати')));
}
function hallForm(x = {}) {
  const name = h('input', { value: x.name || '' }), sqm = h('input', { type: 'number', value: x.sqm || '' }), cap = h('input', { type: 'number', value: x.capacity || '' });
  const price = h('input', { type: 'number', value: x.price_hour || '' }), color = h('input', { type: 'color', value: x.color || '#00c4b3', style: { height: '44px', padding: '4px' } });
  const features = h('textarea', {}, x.features || ''); const eq = subjectChecks(x.equipment || 'vocal');
  openModal(x.id ? 'Зал «' + x.name + '»' : 'Новий зал', h('div', { class: 'grid2' }, field('Назва', name), field('Колір', color)),
    h('div', { class: 'grid3' }, field('Площа, м²', sqm), field('Місткість', cap), field('Оренда, zł/год', price)),
    h('div', { class: 'field' }, h('span', { class: 'flabel' }, 'Які уроки можна проводити'), eq.box), field('Обладнання', features),
    h('div', { class: 'form-actions' }, h('button', { class: 'btn btn-teal btn-big', onclick: () => guarded(async () => {
      const body = { name: name.value, sqm: Number(sqm.value) || null, capacity: Number(cap.value) || null, price_hour: Number(price.value) || null, color: color.value, features: features.value, equipment: eq.value() };
      await api(x.id ? '/api/halls/' + x.id : '/api/halls', { method: x.id ? 'PATCH' : 'POST', body });
      await loadRefs(); toast('Збережено ✓'); closeModal(); refresh();
    }) }, 'Зберегти'), h('button', { class: 'btn btn-ghost', onclick: closeModal }, 'Скасувати')));
}

function reminderForm(r) {
  const title = h('input', { value: r.title || '' });
  const d = new Date(); d.setHours(d.getHours() + 1, 0, 0, 0);
  const date = h('input', { type: 'date', value: dateInput(d) }), time = h('input', { type: 'time', value: hm(d) });
  openModal('Нове нагадування', field('Що зробити', title), h('div', { class: 'grid2' }, field('День', date), field('Час', time)),
    h('div', { class: 'form-actions' }, h('button', { class: 'btn btn-teal btn-big', onclick: () => guarded(async () => {
      if (!title.value.trim()) throw new Error('Напишіть, що зробити');
      await api('/api/reminders', { method: 'POST', body: { title: title.value, due_at: new Date(`${date.value}T${time.value}`).toISOString(), lead_id: r.lead_id, client_id: r.client_id } });
      toast('Нагадування додано ✓'); closeModal(); refresh();
    }) }, 'Зберегти'), h('button', { class: 'btn btn-ghost', onclick: closeModal }, 'Скасувати')));
}

// ---------- start ----------
async function loadRefs() { [halls, teachers] = await Promise.all([api('/api/halls'), api('/api/teachers')]); }
(async () => {
  buildShell();
  try {
    me = await api('/api/me');
    await loadRefs();
    show('home');
  } catch (e) {
    document.getElementById('app').replaceChildren(h('div', { class: 'empty' }, '⚠️ ' + e.message));
  }
})();
