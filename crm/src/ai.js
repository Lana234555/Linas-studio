// AI helper for the team: understands what the client wants and drafts a polite reply.
// The team always reviews the draft and presses "Надіслати" themselves — nothing is sent automatically.
import Anthropic from '@anthropic-ai/sdk';
import { SUBJECTS } from '../public/shared/booking.js';

export const AI_MODEL = 'claude-opus-5-5';

const ANALYSIS_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['summary', 'intent', 'subject', 'format', 'preferred_times', 'teacher', 'urgency', 'reply', 'next_step'],
  properties: {
    summary: { type: 'string', description: 'What the client wants, 1–2 short sentences in Ukrainian, for the team' },
    intent: { type: 'string', enum: ['book_lesson', 'trial', 'rent_hall', 'reschedule', 'cancel', 'price', 'question', 'complaint', 'other'] },
    subject: { type: 'string', enum: ['vocal', 'piano', 'drums', 'guitar', 'unknown'] },
    format: { type: 'string', enum: ['offline', 'online', 'unknown'] },
    preferred_times: { type: 'string', description: 'Days/times the client mentioned, in Ukrainian, or empty' },
    teacher: { type: 'string', description: 'Teacher the client asked for, or empty' },
    urgency: { type: 'string', enum: ['low', 'normal', 'high'] },
    reply: { type: 'string', description: "Draft reply to the client in the client's language" },
    next_step: { type: 'string', description: 'What the team should do next, in Ukrainian, one sentence' },
  },
};

function client(env) {
  if (!env.ANTHROPIC_API_KEY) {
    const e = new Error('ШІ ще не підключено: додайте ключ ANTHROPIC_API_KEY у Cloudflare');
    e.status = 503;
    throw e;
  }
  return new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });
}

async function ask(env, { system, user, schema, effort = 'low', maxTokens = 4000 }) {
  const params = {
    model: AI_MODEL,
    max_tokens: maxTokens,
    system,
    messages: [{ role: 'user', content: user }],
    output_config: { effort, ...(schema ? { format: { type: 'json_schema', schema } } : {}) },
    // If a request is declined, the API retries it on Anthropic's recommended fallback model.
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
  };
  const res = await client(env).beta.messages.create(params);
  if (res.stop_reason === 'refusal') {
    const e = new Error('ШІ відмовився відповідати на це повідомлення. Напишіть відповідь самостійно.');
    e.status = 422;
    throw e;
  }
  const text = res.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
  return schema ? JSON.parse(text) : text.trim();
}

const STUDIO = (teachers, halls) => `Ти — помічник адміністратора музичної студії Lina's Music Studio (Варшава).
Студія: уроки вокалу, фортепіано, барабанів і гітари; офлайн у залах студії або онлайн; оренда залів (70 zł/год).
Викладачі: ${teachers.map((t) => `${t.name} (${String(t.subjects).split(',').map((s) => SUBJECTS[s] || s).join(', ')})`).join('; ')}.
Зали: ${halls.map((h) => h.name).join(', ')}. Якщо всі зали зайняті, а викладач вільний — урок можна провести онлайн.
Клієнти можуть самі записатися за посиланням на запис.`;

/** Analyse a conversation and draft a reply. */
export async function analyzeConversation(env, { clientCard, messages, teachers, halls, upcoming, bookingUrl, instruction }) {
  const history = messages.slice(-30).map((m) => {
    const who = m.direction === 'in' ? 'Клієнт' : m.direction === 'out' ? 'Студія' : 'Нотатка команди';
    return `[${m.created_at.slice(0, 16).replace('T', ' ')}] ${who} (${m.channel}): ${m.body}`;
  }).join('\n');
  const system = `${STUDIO(teachers, halls)}

Твоє завдання: прочитати листування і (1) коротко пояснити команді, чого хоче клієнт, (2) написати чернетку відповіді.
Правила для чернетки:
- Мова відповіді — мова клієнта (з листування; якщо незрозуміло — російська, як на сайті).
- Ввічливо, тепло, коротко (2–5 речень), без канцеляриту, можна 1 емодзі.
- Не вигадуй цін, вільних годин чи фактів, яких немає в даних. Якщо треба уточнити — постав одне питання.
- Якщо клієнт хоче записатися, запропонуй посилання на самостійний запис${bookingUrl ? ` (${bookingUrl})` : ''} або назви вільний час, якщо він є в даних.
- Не підписуйся іменем людини.
Поля summary, preferred_times, next_step пиши українською для команди.`;
  const user = `Картка клієнта:
${JSON.stringify(clientCard)}

Найближчі записи клієнта: ${upcoming.length ? upcoming.map((e) => `${e.title} ${e.starts_at}`).join('; ') : 'немає'}

Листування (старі → нові):
${history || '(порожньо)'}
${instruction ? `\nПобажання адміністратора до відповіді: ${instruction}` : ''}`;
  return ask(env, { system, user, schema: ANALYSIS_SCHEMA, effort: 'low' });
}

/** Polish a text written by the team (broadcast or reply). */
export async function improveText(env, { text, goal = 'broadcast', language = 'ru' }) {
  const system = `Ти редагуєш повідомлення музичної студії Lina's Music Studio для клієнтів.
Зроби текст ввічливим, теплим і коротким, збережи зміст і всі змінні у фігурних дужках (наприклад {name}) без змін.
Мова результату: ${language === 'uk' ? 'українська' : language === 'pl' ? 'польська' : language === 'en' ? 'англійська' : 'російська'}.
Поверни лише готовий текст повідомлення без пояснень.`;
  return ask(env, { system, user: `${goal === 'broadcast' ? 'Розсилка' : 'Відповідь клієнту'}:\n${text}`, effort: 'low' });
}
