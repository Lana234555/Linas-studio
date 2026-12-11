// Sending messages to clients: Telegram bot and Instagram Direct.
// Tokens live only in Worker secrets (wrangler secret put …), never in the page.

export class SendError extends Error {
  constructor(message, { permanent = false } = {}) { super(message); this.permanent = permanent; }
}

const INSTAGRAM_WINDOW_MS = 24 * 3600_000; // Instagram lets a business answer only within 24 h of the client's last message

export function channelsStatus(env) {
  return {
    telegram: !!env.TELEGRAM_BOT_TOKEN,
    instagram: !!(env.INSTAGRAM_TOKEN && env.INSTAGRAM_ACCOUNT_ID),
    ai: !!env.ANTHROPIC_API_KEY,
    sheets: !!env.GOOGLE_SERVICE_ACCOUNT,
    turnstile: !!env.TURNSTILE_SECRET,
  };
}

/** Which channel can reach this client right now. */
export function bestChannel(client, env, now = Date.now(), lastInstagramInAt = null) {
  if (client?.telegram_id && env.TELEGRAM_BOT_TOKEN) return { channel: 'telegram', to: client.telegram_id };
  if (client?.instagram_id && env.INSTAGRAM_TOKEN && lastInstagramInAt
    && now - Date.parse(lastInstagramInAt) < INSTAGRAM_WINDOW_MS) return { channel: 'instagram', to: client.instagram_id };
  return { channel: 'manual', to: client?.phone || client?.telegram || client?.instagram || client?.email || null };
}

export async function sendTelegram(env, chatId, text, fetchImpl = fetch) {
  if (!env.TELEGRAM_BOT_TOKEN) throw new SendError('Telegram-бот ще не підключений', { permanent: true });
  const r = await fetchImpl(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ chat_id: chatId, text, disable_web_page_preview: true }),
  });
  const out = await r.json().catch(() => ({}));
  if (!out.ok) {
    // 400/403 = chat not found / user blocked the bot → retrying will not help
    throw new SendError(`Telegram: ${out.description || r.status}`, { permanent: r.status === 400 || r.status === 403 });
  }
  return String(out.result?.message_id ?? '');
}

export async function sendInstagram(env, igsid, text, fetchImpl = fetch) {
  if (!env.INSTAGRAM_TOKEN || !env.INSTAGRAM_ACCOUNT_ID) throw new SendError('Instagram ще не підключений', { permanent: true });
  const v = env.INSTAGRAM_API_VERSION || 'v23.0';
  const r = await fetchImpl(`https://graph.instagram.com/${v}/${env.INSTAGRAM_ACCOUNT_ID}/messages`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${env.INSTAGRAM_TOKEN}` },
    body: JSON.stringify({ recipient: { id: igsid }, message: { text } }),
  });
  const out = await r.json().catch(() => ({}));
  if (!r.ok || out.error) {
    throw new SendError(`Instagram: ${out.error?.message || r.status}`, { permanent: r.status === 400 || r.status === 403 });
  }
  return String(out.message_id ?? '');
}

export async function send(env, channel, to, text, fetchImpl = fetch) {
  if (!to) throw new SendError('Немає куди надіслати', { permanent: true });
  if (channel === 'telegram') return sendTelegram(env, to, text, fetchImpl);
  if (channel === 'instagram') return sendInstagram(env, to, text, fetchImpl);
  throw new SendError('Цей канал надсилається вручну', { permanent: true });
}
