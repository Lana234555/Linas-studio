// Incoming messages from Telegram and Instagram (webhooks).
// Every message lands in the client's chat in the CRM; a new person gets a client card and a request (lead).

const enc = new TextEncoder();
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
async function hmac(key, msg) {
  const k = await crypto.subtle.importKey('raw', typeof key === 'string' ? enc.encode(key) : key,
    { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return crypto.subtle.sign('HMAC', k, enc.encode(msg));
}
export function safeEqual(a, b) {
  a = String(a || ''); b = String(b || '');
  if (a.length !== b.length || !a.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** Telegram Mini App: proves which Telegram user opened the booking page. */
export async function verifyTelegramInitData(initData, botToken, maxAgeSec = 86400, now = Date.now()) {
  if (!initData || !botToken) return null;
  const params = new URLSearchParams(initData);
  const hash = params.get('hash');
  params.delete('hash');
  const dcs = [...params.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${k}=${v}`).join('\n');
  const secret = await hmac('WebAppData', botToken);
  if (!safeEqual(hex(await hmac(secret, dcs)), hash)) return null;
  if (now / 1000 - Number(params.get('auth_date') || 0) > maxAgeSec) return null;
  try { return JSON.parse(params.get('user') || 'null'); } catch { return null; }
}

export async function verifyMetaSignature(rawBody, header, appSecret) {
  if (!appSecret || !header?.startsWith('sha256=')) return false;
  return safeEqual(hex(await hmac(appSecret, rawBody)), header.slice(7));
}

const nowIso = () => new Date().toISOString();

/** Find the client by messenger id or create client + lead. Returns {client, isNew}. */
export async function upsertMessengerClient(db, { channel, externalId, name, username, language }) {
  const col = channel === 'telegram' ? 'telegram_id' : 'instagram_id';
  let client = await db.prepare(`SELECT * FROM clients WHERE ${col} = ?`).bind(externalId).first();
  if (client) {
    // keep the nickname fresh, but never overwrite what the team typed by hand
    const nickCol = channel === 'telegram' ? 'telegram' : 'instagram';
    if (username && !client[nickCol]) {
      client = await db.prepare(`UPDATE clients SET ${nickCol} = ? WHERE id = ? RETURNING *`).bind(`@${username}`, client.id).first();
    }
    return { client, isNew: false };
  }
  const nick = username ? `@${username}` : null;
  client = await db.prepare(`INSERT INTO clients (name, ${col}, ${channel}, language, source) VALUES (?,?,?,?,?) RETURNING *`)
    .bind(name || nick || (channel === 'telegram' ? 'Telegram' : 'Instagram'), externalId, nick,
      ['ru', 'uk', 'pl', 'en'].includes(language) ? language : 'ru', channel).first();
  await db.prepare('INSERT INTO leads (client_id, name, contact_pref, source) VALUES (?,?,?,?)')
    .bind(client.id, client.name, nick || externalId, channel).run();
  return { client, isNew: true };
}

export async function storeIncoming(db, client, { channel, body, externalId, direction = 'in' }) {
  if (externalId) {
    const dup = await db.prepare('SELECT id FROM messages WHERE channel = ? AND external_id = ?').bind(channel, externalId).first();
    if (dup) return null; // webhook retries must not duplicate messages
  }
  const msg = await db.prepare(`INSERT INTO messages (client_id, direction, channel, body, external_id, status)
    VALUES (?,?,?,?,?,?) RETURNING *`).bind(client.id, direction, channel, body, externalId || null, direction === 'in' ? 'received' : 'sent').first();
  if (direction === 'in') {
    await db.prepare('UPDATE clients SET last_message_at = ?, unread = unread + 1 WHERE id = ?').bind(nowIso(), client.id).run();
  }
  return msg;
}

function describeTelegram(m) {
  if (m.text) return m.text;
  if (m.caption) return m.caption;
  if (m.photo) return '[фото]';
  if (m.voice) return '[голосове повідомлення]';
  if (m.video || m.video_note) return '[відео]';
  if (m.document) return `[файл ${m.document.file_name || ''}]`.trim();
  if (m.sticker) return `[стікер ${m.sticker.emoji || ''}]`.trim();
  if (m.contact) return `[контакт ${m.contact.phone_number || ''}]`;
  return '[повідомлення]';
}

export async function telegramWebhook(request, env) {
  if (!env.TELEGRAM_WEBHOOK_SECRET
    || !safeEqual(request.headers.get('x-telegram-bot-api-secret-token'), env.TELEGRAM_WEBHOOK_SECRET)) {
    return new Response('forbidden', { status: 403 });
  }
  const update = await request.json().catch(() => null);
  const m = update?.message || update?.edited_message;
  if (!m || m.chat?.type !== 'private' || !m.from || m.from.is_bot) return new Response('ok');

  const db = env.DB;
  const name = [m.from.first_name, m.from.last_name].filter(Boolean).join(' ');
  const { client } = await upsertMessengerClient(db, { channel: 'telegram', externalId: String(m.from.id),
    name, username: m.from.username, language: m.from.language_code });
  if (m.contact?.phone_number && !client.phone) {
    await db.prepare('UPDATE clients SET phone = ? WHERE id = ?').bind(m.contact.phone_number, client.id).run();
  }
  const text = describeTelegram(m);
  await storeIncoming(db, client, { channel: 'telegram', body: text, externalId: `${m.chat.id}:${m.message_id}` });

  if (text.startsWith('/start') && env.TELEGRAM_BOT_TOKEN && env.BOOKING_URL) {
    // Welcome + button that opens the booking page inside Telegram
    await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ chat_id: m.chat.id,
        text: 'Здравствуйте! Это Lina\'s Music Studio 🎶\nЗапишитесь на урок сами — выберите преподавателя и время. Или просто напишите сюда, мы ответим.',
        reply_markup: { inline_keyboard: [[{ text: '🎤 Записаться на урок', web_app: { url: `${env.BOOKING_URL}?src=telegram` } }]] } }),
    }).catch(() => {});
  }
  return new Response('ok');
}

export async function instagramWebhook(request, env) {
  const url = new URL(request.url);
  if (request.method === 'GET') {
    // Meta checks the webhook once when you connect it
    if (url.searchParams.get('hub.mode') === 'subscribe' && env.INSTAGRAM_VERIFY_TOKEN
      && safeEqual(url.searchParams.get('hub.verify_token'), env.INSTAGRAM_VERIFY_TOKEN)) {
      return new Response(url.searchParams.get('hub.challenge') || '');
    }
    return new Response('forbidden', { status: 403 });
  }
  const raw = await request.text();
  if (!(await verifyMetaSignature(raw, request.headers.get('x-hub-signature-256'), env.INSTAGRAM_APP_SECRET))) {
    return new Response('bad signature', { status: 403 });
  }
  let body;
  try { body = JSON.parse(raw); } catch { return new Response('ok'); }
  const db = env.DB;
  for (const entry of body.entry || []) {
    for (const ev of entry.messaging || []) {
      const msg = ev.message;
      if (!msg || msg.is_deleted) continue;
      const echo = !!msg.is_echo; // a reply typed in the Instagram app by the team
      const igsid = String(echo ? ev.recipient?.id : ev.sender?.id || '');
      if (!igsid || igsid === String(env.INSTAGRAM_ACCOUNT_ID)) continue;
      let profile = {};
      const known = await db.prepare('SELECT id FROM clients WHERE instagram_id = ?').bind(igsid).first();
      if (!known && env.INSTAGRAM_TOKEN) {
        const v = env.INSTAGRAM_API_VERSION || 'v23.0';
        profile = await fetch(`https://graph.instagram.com/${v}/${igsid}?fields=name,username`, {
          headers: { authorization: `Bearer ${env.INSTAGRAM_TOKEN}` },
        }).then((r) => r.json()).catch(() => ({}));
      }
      const { client } = await upsertMessengerClient(db, { channel: 'instagram', externalId: igsid,
        name: profile.name, username: profile.username });
      const text = msg.text || (msg.attachments?.length ? `[${msg.attachments[0].type || 'вкладення'}]` : '[повідомлення]');
      await storeIncoming(db, client, { channel: 'instagram', body: text, externalId: msg.mid, direction: echo ? 'out' : 'in' });
    }
  }
  return new Response('ok');
}
