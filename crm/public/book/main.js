import { mountBooking } from './book.js';

async function api(path, opts = {}) {
  const res = await fetch(path, { method: opts.method || 'GET', headers: opts.body ? { 'content-type': 'application/json' } : {}, body: opts.body ? JSON.stringify(opts.body) : undefined });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) { const e = new Error(data.error || 'Ошибка ' + res.status); e.status = res.status; throw e; }
  return data;
}
const params = new URLSearchParams(location.search);
// Telegram Mini App passes signed user data in the URL hash
const tgInitData = new URLSearchParams(location.hash.slice(1)).get('tgWebAppData') || '';
mountBooking(document.getElementById('book'), { api, src: params.get('src') || (tgInitData ? 'telegram' : 'site'), tgInitData, lang: params.get('lang') || 'ru' });
