import fs from "node:fs";
import { chromium, login, srv, SITE, gh } from "./harness.mjs";
export const SH = process.env.SHOTS_DIR || "/tmp/lina-publish-shots"; fs.mkdirSync(SH, { recursive: true });
const D = new URL("./fixtures/", import.meta.url).pathname;
const readContent = () => { const w = {}; new Function("window", fs.readFileSync(SITE + "/content.js", "utf8"))(w); return w.SITE_CONTENT; };
const res = [];
const ok = (name, cond, extra = "") => { res.push({ name, ok: !!cond, extra }); console.log((cond ? "✓ " : "✗ ") + name + (extra ? "  " + extra : "")); };

async function fill(pg, scope, label, value, nth = 0) {
  const loc = pg.locator(`${scope} label.field`).filter({ has: pg.locator(`span:text-is("${label}")`) }).nth(nth).locator("input, textarea").first();
  await loc.fill(String(value));
}
async function langTab(pg, scope, l, nth = 0) { await pg.locator(`${scope} .lang-tab:text-is("${l}")`).nth(nth).click(); }
async function uploadInModal(pg, file, scope = "#modal") {
  await pg.locator(`${scope} input[type=file]`).first().setInputFiles(D + file);
  await pg.waitForSelector("text=Зберегти фото", { timeout: 10000 });
  await pg.click("text=Зберегти фото");
  await pg.waitForTimeout(800);
}
async function saveModal(pg) { await pg.click('#modal button:has-text("Зберегти зміни")'); await pg.waitForTimeout(400); }
async function publish(pg, label) {
  const before = gh.commits.length;
  await pg.click("#publishBtn");
  // review dialog (if any) → publish
  try { await pg.waitForSelector(".pub-review", { timeout: 2500 }); await pg.screenshot({ path: `${SH}/review-${label}.png` }); await pg.click('.pub-review .btn-teal:has-text("Опублікувати")'); } catch (e) {}
  await pg.waitForFunction((n) => window.__n === undefined, before);
  for (let i = 0; i < 60 && gh.commits.length === before; i++) await pg.waitForTimeout(250);
  const c = gh.commits[before];
  ok(`[${label}] публікація пройшла (коміт)`, c, c ? c.message + " | файли: " + c.changed.join(", ") : "");
  // admin watches live content.js → "✓ Зміни вже на сайті"
  try { await pg.waitForSelector("text=Зміни вже на сайті", { timeout: 15000 }); ok(`[${label}] адмінка побачила, що зміни на сайті`, true); } catch (e) { ok(`[${label}] адмінка побачила, що зміни на сайті`, false); }
  await pg.screenshot({ path: `${SH}/published-${label}.png` });
  return c;
}
async function tab(pg, t) { await pg.click(`.tab[data-tab="${t}"]`); await pg.waitForTimeout(400); }

const b = await chromium.launch();
const { pg } = await login(b);
const today = new Date(); const d3 = new Date(Date.now() + 3 * 864e5).toISOString().slice(0, 10);

// ── 1. ПОДІЇ ──
await tab(pg, "events");
await pg.click('button:has-text("+ Додати подію")');
await pg.waitForSelector("#modal:not([hidden])");
await pg.click("#modal .big-toggle");
await pg.locator('#modal input[type=datetime-local]').first().fill(d3 + "T18:00");
await uploadInModal(pg, "event.jpg");
await fill(pg, "#modal", "Назва події", "E2E Тестовый концерт");
await fill(pg, "#modal", "Місце", "E2E Зал Варшава");
await fill(pg, "#modal", "Опис", "E2E описание события для проверки.");
await fill(pg, "#modal", "Текст кнопки (необов'язково)", "E2E Хочу пойти");
await langTab(pg, "#modal", "EN");
await fill(pg, "#modal", "Назва події", "E2E Test concert EN");
await langTab(pg, "#modal", "PL");
await fill(pg, "#modal", "Назва події", "E2E Koncert testowy PL");
await pg.screenshot({ path: `${SH}/a-event-modal.png`, fullPage: false });
await saveModal(pg);
let c = await publish(pg, "events");
let C = readContent();
const ev = C.events.find((e) => e.text.ru.title === "E2E Тестовый концерт");
ok("Подія збережена в content.js", ev, ev && JSON.stringify({ banner: ev.banner, date: ev.date, image: ev.image, en: ev.text.en.title }));
ok("Фото події лежить на сайті", ev && ev.image && fs.existsSync(SITE + "/" + ev.image));

// ── 2. ВИКЛАДАЧІ ──
await tab(pg, "teachers");
await pg.locator('button:has-text("+ Додати викладача")').first().click();
await pg.waitForSelector("#modal:not([hidden])");
await uploadInModal(pg, "teacher.jpg");
await fill(pg, "#modal", "Ім'я", "E2E Новый Педагог");
await fill(pg, "#modal", "Роль (над ім'ям)", "E2E Вокал Pro");
await fill(pg, "#modal", "Опис", "E2E био преподавателя.");
await fill(pg, "#modal", "Мови викладання", "Рус, Польский");
await pg.click('#modal button:has-text("+ Тег")');
await pg.locator("#modal .multi-row.tags:not(.multi-head) input").first().fill("E2E Джаз");
await saveModal(pg);
// edit first existing teacher's name; hide second
const firstName = C.teachers[0].text.ru.name, secondName = C.teachers[1].text.ru.name;
await pg.locator('#teachersView .trow .icon-btn[title="Редагувати"]').first().click();
await pg.waitForSelector("#modal:not([hidden])");
await fill(pg, "#modal", "Опис", "E2E изменённое описание первого педагога.");
await saveModal(pg);
await pg.locator('#teachersView .trow .icon-btn[title="Сховати з сайту"]').nth(1).click();
await pg.waitForTimeout(300);
await pg.screenshot({ path: `${SH}/a-teachers.png` });
await publish(pg, "teachers");
C = readContent();
const nt = C.teachers.find((t) => t.text.ru.name === "E2E Новый Педагог");
ok("Новий викладач у content.js", nt, nt && nt.photo);
ok("Фото нового викладача на сайті", nt && fs.existsSync(SITE + "/" + nt.photo));
ok("Опис першого викладача змінився", C.teachers[0].text.ru.bio.startsWith("E2E"));
ok("Другий викладач прихований", C.teachers.find((t) => t.text.ru.name === secondName)?.hidden === true);

// ── 3. ЦІНИ ──
await tab(pg, "prices");
const plan0 = pg.locator("#pricesView .plan").first();
await plan0.locator('label.field:has(span:text-is("Заголовок")) input').fill("E2E Вокал");
await plan0.locator('label:has(span:text-is("Разове заняття")) input').fill("123");
await pg.locator("#pricesView .plan").nth(2).locator('.icon-btn[title="Сховати"]').click();
await pg.waitForTimeout(300);
await pg.locator('button:has-text("+ Додати картку цін")').nth(1).click();
await pg.waitForTimeout(300);
const newPlan = pg.locator("#pricesView .group").nth(1).locator(".plan").last();
await newPlan.locator('label.field:has(span:text-is("Заголовок")) input').fill("E2E Гитара");
await newPlan.locator('label:has(span:text-is("Разове заняття")) input').fill("99");
await newPlan.locator('label:has(span:text-is("Пробне заняття")) input').fill("49");
await newPlan.locator("button.calc").click();
await pg.screenshot({ path: `${SH}/a-prices.png` });
await publish(pg, "prices");
C = readContent();
ok("Ціна першої картки = 123", C.prices.vocal[0].single == 123 && C.prices.vocal[0].title.ru === "E2E Вокал", JSON.stringify(C.prices.vocal[0].title));
ok("Третя картка вокалу прихована", C.prices.vocal[2]?.hidden === true);
const np = C.prices.instruments.at(-1);
ok("Нова картка цін інструментів", np.title.ru === "E2E Гитара" && np.single == 99, JSON.stringify({ s: np.single, t: np.trial, s4: np.sub4total, s8: np.sub8total }));

// ── 4. ЗАЛИ ──
await tab(pg, "halls");
await pg.locator('#hallsView label.field:has(span:text-is("RU")) textarea').first().fill("E2E вступ про залы");
await pg.locator('#hallsView .trow .icon-btn[title="Редагувати"]').first().click();
await pg.waitForSelector("#modal:not([hidden])");
await fill(pg, "#modal", "Назва", "E2E Большой зал");
await saveModal(pg);
await pg.click('button:has-text("+ Додати зал")');
await pg.waitForSelector("#modal:not([hidden])");
await uploadInModal(pg, "hall.jpg");
await fill(pg, "#modal", "Назва", "E2E Новый зал");
await fill(pg, "#modal", "Площа, m²", "33");
await fill(pg, "#modal", "Опис", "E2E описание нового зала");
await saveModal(pg);
await pg.click('button:has-text("+ Додати ціну")');
await pg.waitForTimeout(300);
const hp = pg.locator("#hallsView .hp-plans .plan").last();
await hp.locator('label.field:has(span:text-is("Ціна, zł")) input').fill("555");
await hp.locator('label.field:has(span:text-is("Назва RU")) input').fill("E2E Абонемент XL");
await hp.locator('label.field:has(span:text-is("Підпис RU")) input').fill("E2E 55 zł / час");
await pg.click('button:has-text("+ Додати умову")');
await pg.waitForTimeout(200);
await pg.locator("#hallsView .multi-row.tags.wide:not(.multi-head)").last().locator("input").first().fill("E2E условие аренды");
await pg.screenshot({ path: `${SH}/a-halls.png`, fullPage: true });
await publish(pg, "halls");
C = readContent();
ok("Вступ залів змінено", C.halls.intro.ru === "E2E вступ про залы");
ok("Назва першого залу змінена", C.halls.rooms[0].text.ru.name === "E2E Большой зал");
const nr = C.halls.rooms.find((r) => r.text.ru.name === "E2E Новый зал");
ok("Новий зал з фото", nr && nr.photo && fs.existsSync(SITE + "/" + nr.photo), nr && nr.photo);
ok("Нова ціна оренди", C.halls.prices.some((p) => p.title.ru === "E2E Абонемент XL" && p.price == 555));
ok("Нова умова оренди", C.halls.conditions.some((x) => x.ru === "E2E условие аренды"));

// ── 5. ПРО СТУДІЮ ──
await tab(pg, "about");
await fill(pg, "#aboutView", "Заголовок, перший рядок", "E2E Заголовок студии");
await fill(pg, "#aboutView", "Абзац 1", "E2E первый абзац о студии.");
await pg.click('button:has-text("+ Додати число")');
const st = pg.locator("#aboutView .multi-row.stats:not(.multi-head)").last().locator("input[type=text]");
await st.nth(0).fill("999+"); await st.nth(1).fill("E2E тестов");
await pg.click('button:has-text("+ Додати жанр")');
await pg.locator("#aboutView .multi-row.tags:not(.multi-head)").last().locator("input").first().fill("E2E Рок");
await pg.screenshot({ path: `${SH}/a-about.png`, fullPage: true });
await publish(pg, "about");
C = readContent();
ok("Заголовок «Про студію» змінено", C.founder.text.ru.title === "E2E Заголовок студии");
ok("Нове число і жанр", C.founder.stats.some((s) => s.num === "999+") && C.founder.tags.some((t) => t.ru === "E2E Рок"));

// ── 6. СЕРТИФІКАТ ──
await tab(pg, "cert");
await fill(pg, "#certView", "Ціна «от …»", "777");
await fill(pg, "#certView", "Абзац 1", "E2E текст сертификата.");
await publish(pg, "cert");
C = readContent();
ok("Сертифікат: ціна 777 і текст", C.cert.price === "777" && C.cert.text.ru.p1 === "E2E текст сертификата.");

// ── 7. ГАЛЕРЕЯ ──
await tab(pg, "gallery");
const photosBefore = C.gallery.photos.length;
await pg.locator("#galleryView input[type=file]").first().setInputFiles(D + "gallery.jpg");
await pg.waitForSelector("text=Зберегти фото", { timeout: 10000 });
await pg.screenshot({ path: `${SH}/a-gallery-editor.png` });
await pg.click("text=Зберегти фото");
await pg.waitForTimeout(1000);
await pg.screenshot({ path: `${SH}/a-gallery-after-upload.png` });
// if a tag chooser appears, pick first tag
await pg.click('#modal:not([hidden]) button:has-text("Концерт")');
await pg.waitForTimeout(400);
await pg.screenshot({ path: `${SH}/a-gallery-tagged.png` });
await pg.waitForTimeout(500);
await publish(pg, "gallery");
C = readContent();
const gp = C.gallery.photos.length > photosBefore ? C.gallery.photos.find((p) => !fs.existsSync(new URL("../../" + p.src, import.meta.url).pathname)) : null;
ok("Нове фото в галереї", gp && fs.existsSync(SITE + "/" + gp.src), gp && JSON.stringify(gp));

console.log("page errors:", pg.errs);
await b.close(); srv.close();
if (res.some((r) => !r.ok) || pg.errs.length) { console.error("FAIL"); process.exit(1); }
console.log("PASS");
