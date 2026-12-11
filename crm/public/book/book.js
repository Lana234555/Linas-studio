export let LOGO_SRC = '/icons/favicon-192.png';
export function setLogoSrc(v) { LOGO_SRC = v; }
// Client self-booking page: subject → teacher → day & hour → contacts → done (+ add to calendar).
// Works on the site, inside the Telegram bot (Mini App) and from the Instagram profile link.
const SITE = 'https://linasmusicgroup.org/';
const T = {
  ru: {
    title: 'Запись на урок', sub: "Lina's Music Studio · Варшава",
    s1: 'Что хотите изучать?', trial: 'Это мой первый (пробный) урок',
    subjects: { vocal: 'Вокал', piano: 'Фортепиано', drums: 'Барабаны', guitar: 'Гитара' },
    s2: 'Преподаватель', s3: 'День и время', s4: 'Ваши контакты',
    offline: 'в студии', online: 'онлайн', onlyOnline: 'В это время все подходящие залы заняты — урок пройдёт онлайн.',
    chooseFormat: 'Как удобнее?', fOffline: 'В студии', fOnline: 'Онлайн',
    noSlots: 'В этот день свободных часов нет. Выберите другой день.', loading: 'Загрузка…',
    name: 'Имя', phone: 'Телефон', insta: 'Instagram (ник)', comment: 'Комментарий (необязательно)',
    send: 'Записаться', sending: 'Отправляем…', back: '← Назад',
    doneT: 'Вы записаны!', doneS: 'Администратор подтвердит запись и напишет вам.',
    gcal: 'Добавить в Google Календарь', ics: 'Добавить в календарь iPhone / Outlook',
    again: 'Записаться ещё', tgNote: 'Мы напишем вам в Telegram.', err: 'Не получилось. Попробуйте ещё раз или напишите нам.',
  },
};
const subjectIcons = { vocal: '🎤', piano: '🎹', drums: '🥁', guitar: '🎸' };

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

export function mountBooking(root, { api, src = 'site', tgInitData = '', lang = 'ru' }) {
  const t = T[lang] || T.ru;
  const st = { step: 1, subject: null, trial: false, teacher: null, date: null, slot: null, format: null, opts: null, slots: null, done: null, busy: false, error: '' };
  const days = (from, to) => { const out = []; let d = new Date(from + 'T12:00:00Z'); const end = new Date(to + 'T12:00:00Z'); while (d <= end) { out.push(d.toISOString().slice(0, 10)); d = new Date(d.getTime() + 86400000); } return out; };
  const dayLabel = (ds) => { const d = new Date(ds + 'T12:00:00Z'); return { wd: d.toLocaleDateString(lang, { weekday: 'short', timeZone: 'UTC' }), d: d.getUTCDate(), m: d.toLocaleDateString(lang, { month: 'short', timeZone: 'UTC' }) }; };
  const photo = (p) => (!p ? null : /^https?:|^data:/.test(p) ? p : SITE + p);

  async function loadSlots() {
    st.slots = null; st.slot = null; st.format = null; draw();
    try { st.slots = await api(`/api/public/slots?date=${st.date}&teacher_id=${st.teacher.id}&subject=${st.subject}`); } catch (e) { st.error = e.message; st.slots = []; }
    draw();
  }

  function header() {
    return h('div', { class: 'bk-head' }, h('div', { class: 'bk-logo' }, h('img', { src: LOGO_SRC, alt: "Lina's Music Studio" })), h('div', {}, h('h1', {}, t.title), h('div', { class: 'bk-sub' }, t.sub)),
      st.step > 1 && !st.done ? h('div', { class: 'bk-steps' }, [1, 2, 3, 4].map((n) => h('i', { class: n <= st.step ? 'on' : '' }))) : null);
  }

  function draw() {
    const parts = [header()];
    if (st.error) parts.push(h('div', { class: 'bk-err' }, st.error));
    if (!st.opts) { parts.push(h('div', { class: 'bk-muted' }, t.loading)); root.replaceChildren(...parts); return; }
    if (st.done) {
      const b = st.done.booking;
      parts.push(h('div', { class: 'bk-done' }, h('div', { class: 'bk-check' }, '✓'), h('h2', {}, t.doneT),
        h('div', { class: 'bk-card' }, h('b', {}, b.title), h('div', {}, `${b.date}, ${b.time}`), h('div', {}, [b.teacher, b.place].filter(Boolean).join(' · '))),
        h('p', {}, t.doneS, tgInitData ? ' ' + t.tgNote : ''),
        h('a', { class: 'bk-btn', href: st.done.calendar.google, target: '_blank', rel: 'noopener' }, '📅 ' + t.gcal),
        h('a', { class: 'bk-btn ghost', href: st.done.calendar.ics, download: 'lina-studio.ics' }, '🗓 ' + t.ics),
        h('button', { class: 'bk-link', onclick: () => { Object.assign(st, { step: 1, done: null, slot: null, format: null, date: null }); draw(); } }, t.again)));
      root.replaceChildren(...parts); return;
    }
    if (st.step > 1) parts.push(h('button', { class: 'bk-link', onclick: () => { st.step -= 1; st.error = ''; draw(); } }, t.back));

    if (st.step === 1) {
      parts.push(h('h2', {}, t.s1), h('div', { class: 'bk-grid' }, Object.entries(t.subjects).filter(([k]) => st.opts.teachers.some((x) => x.subjects.split(',').includes(k))).map(([k, l]) =>
        h('button', { class: 'bk-tile' + (st.subject === k ? ' on' : ''), onclick: () => { st.subject = k; st.step = 2; st.teacher = null; draw(); } }, h('span', { class: 'bk-emoji' }, subjectIcons[k]), h('b', {}, l)))),
      h('label', { class: 'bk-checkrow' }, h('input', { type: 'checkbox', checked: st.trial, onchange: (e) => { st.trial = e.target.checked; } }), h('span', {}, t.trial)));
    }
    if (st.step === 2) {
      const list = st.opts.teachers.filter((x) => x.subjects.split(',').includes(st.subject));
      parts.push(h('h2', {}, t.s2), h('div', { class: 'bk-teachers' }, list.map((x) => {
        const ph = photo(x.photo);
        const av = h('span', { class: 'bk-av', style: { '--c': x.color || '#00c4b3' } }, x.name[0]);
        if (ph) { const img = h('img', { src: ph, alt: '' }); img.addEventListener('error', () => img.remove()); av.append(img); }
        return h('button', { class: 'bk-teacher' + (st.teacher?.id === x.id ? ' on' : ''), onclick: () => { st.teacher = x; st.step = 3; st.date = st.date || st.opts.today; loadSlots(); } },
          av, h('span', {}, h('b', {}, x.name), h('small', {}, x.subjects.split(',').map((s) => t.subjects[s]).join(', ')),
            h('small', { class: 'bk-fmt' }, [x.offline ? t.offline : null, x.online ? t.online : null].filter(Boolean).join(' · '))));
      })));
    }
    if (st.step === 3) {
      parts.push(h('h2', {}, t.s3), h('div', { class: 'bk-days' }, days(st.opts.today, st.opts.lastDay).map((ds) => {
        const l = dayLabel(ds);
        return h('button', { class: 'bk-day' + (st.date === ds ? ' on' : ''), onclick: () => { st.date = ds; loadSlots(); } }, h('small', {}, l.wd), h('b', {}, l.d), h('small', {}, l.m));
      })));
      if (!st.slots) parts.push(h('div', { class: 'bk-muted' }, t.loading));
      else if (!st.slots.length) parts.push(h('div', { class: 'bk-muted' }, t.noSlots));
      else parts.push(h('div', { class: 'bk-slots' }, st.slots.map((s) => h('button', { class: 'bk-slot' + (st.slot?.starts_at === s.starts_at ? ' on' : '') + (!s.offline ? ' only-online' : ''),
        onclick: () => { st.slot = s; st.format = s.offline && !s.online ? 'offline' : !s.offline ? 'online' : null; if (st.format) st.step = 4; draw(); } },
        h('b', {}, s.time), h('small', {}, s.offline ? t.offline + (s.online ? ' / ' + t.online : '') : t.online)))));
      if (st.slot && !st.format) {
        parts.push(h('div', { class: 'bk-format' }, h('div', {}, t.chooseFormat),
          h('button', { class: 'bk-btn', onclick: () => { st.format = 'offline'; st.step = 4; draw(); } }, '🏠 ' + t.fOffline),
          h('button', { class: 'bk-btn ghost', onclick: () => { st.format = 'online'; st.step = 4; draw(); } }, '💻 ' + t.fOnline)));
      }
    }
    if (st.step === 4) {
      const s = st.slot;
      const name = h('input', { autocomplete: 'name', required: true });
      const phone = h('input', { type: 'tel', autocomplete: 'tel', placeholder: '+48 …' });
      const insta = h('input', { placeholder: '@' });
      const comment = h('textarea', { rows: 2 });
      const hp = h('input', { name: 'website', tabindex: '-1', autocomplete: 'off', class: 'bk-hp', 'aria-hidden': 'true' });
      const btn = h('button', { class: 'bk-btn big', type: 'submit' }, t.send);
      const l = dayLabel(st.date);
      parts.push(h('h2', {}, t.s4),
        h('div', { class: 'bk-card' }, h('b', {}, `${subjectIcons[st.subject]} ${t.subjects[st.subject]}${st.trial ? ' · пробный' : ''}`),
          h('div', {}, `${l.wd}, ${l.d} ${l.m}, ${s.time} · ${st.teacher.name}`), h('div', {}, st.format === 'online' ? '💻 ' + t.fOnline : '🏠 ' + t.fOffline)),
        !s.offline ? h('div', { class: 'bk-note' }, t.onlyOnline) : null,
        h('form', { class: 'bk-form', onsubmit: async (e) => {
          e.preventDefault();
          if (st.busy) return;
          st.busy = true; btn.disabled = true; btn.textContent = t.sending; st.error = '';
          try {
            st.done = await api('/api/public/book', { method: 'POST', body: { name: name.value, phone: phone.value, instagram: insta.value, comment: comment.value, website: hp.value,
              teacher_id: st.teacher.id, subject: st.subject, starts_at: s.starts_at, format: st.format, trial: st.trial, src, lang, tgInitData } });
          } catch (err) {
            st.error = err.message || t.err;
            if (err.status === 409) { st.step = 3; loadSlots(); }
          } finally { st.busy = false; draw(); }
        } },
        h('label', {}, h('span', {}, t.name), name), h('label', {}, h('span', {}, t.phone), phone),
        src === 'instagram' ? h('label', {}, h('span', {}, t.insta), insta) : null,
        h('label', {}, h('span', {}, t.comment), comment), hp, btn));
      if (!tgInitData) phone.required = true;
    }
    root.replaceChildren(...parts);
  }

  draw();
  api('/api/public/options').then((o) => { st.opts = o; draw(); }).catch((e) => { st.error = e.message; st.opts = { teachers: [], today: '', lastDay: '' }; draw(); });
}
