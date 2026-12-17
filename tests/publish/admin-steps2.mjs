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
let C = readContent();
// ── 8. ВИДАЛЕННЯ викладача з фото ──
await tab(pg, "teachers");
const vic = C.teachers.findIndex((t) => t.text.ru.name === "E2E Новый Педагог");
const vicPhoto = C.teachers[vic].photo;
const n0 = await pg.locator("#teachersView .trow").count();
const row = pg.locator("#teachersView .trow").filter({ hasText: "E2E Новый Педагог" });
await row.locator(".icon-btn.danger").click();
await pg.click('button:has-text("Так, видалити")');
await pg.click('button:has-text("Видалити остаточно")');
await pg.waitForTimeout(400);
await publish(pg, "delete");
C = readContent();
ok("Викладача видалено з content.js", !C.teachers.some((t) => t.text.ru.name === "E2E Новый Педагог"));
ok("Його фото видалено з сайту", !fs.existsSync(SITE + "/" + vicPhoto), vicPhoto);
// ── 9. ІСТОРІЯ: повернути версію до видалення ──
await tab(pg, "history");
await pg.waitForSelector(".hist-item", { timeout: 10000 });
await pg.screenshot({ path: `${SH}/a-history.png` });
await pg.locator(".hist-item:not(.current) .hist-restore").first().click();
await pg.waitForTimeout(1500);
await publish(pg, "restore");
C = readContent();
const back = C.teachers.find((t) => t.text.ru.name === "E2E Новый Педагог");
ok("Повернення версії: викладач знову є", back);
ok("Повернення версії: його фото знову на сайті", back && fs.existsSync(SITE + "/" + back.photo));
// ── 10. «Порахувати» на новій картці з лише разовою ціною ──
await tab(pg, "prices");
await pg.locator('button:has-text("+ Додати картку цін")').nth(1).click();
await pg.waitForTimeout(300);
const np2 = pg.locator("#pricesView .group").nth(1).locator(".plan").last();
await np2.locator('label.field:has(span:text-is("Заголовок")) input').fill("E2E Укулеле");
await np2.locator('label:has(span:text-is("Разове заняття")) input').fill("100");
await np2.locator("button.calc").click();
await publish(pg, "calc");
C = readContent();
const u = C.prices.instruments.at(-1);
ok("«Порахувати» дає суми абонементів (не 0)", u.sub4total === 400 && u.sub8total === 800, JSON.stringify({ s4: u.sub4total, s8: u.sub8total, d4: u.sub4disc }));
console.log("page errors:", pg.errs);
await b.close(); srv.close();
if (res.some((r) => !r.ok) || pg.errs.length) { console.error("FAIL"); process.exit(1); }
console.log("PASS");
