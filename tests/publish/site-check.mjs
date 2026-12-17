import fs from "node:fs";
import { chromium, srv, SITE, ORIGIN } from "./harness.mjs";
const SH = (process.env.SHOTS_DIR || "/tmp/lina-publish-shots") + "/site"; fs.mkdirSync(SH, { recursive: true });
const w = {}; new Function("window", fs.readFileSync(SITE + "/content.js", "utf8"))(w); const C = w.SITE_CONTENT;
const hiddenTeacher = C.teachers.find((t) => t.hidden).text.ru.name;
const hiddenPlan = C.prices.vocal.find((p) => p.hidden);
const newGal = C.gallery.photos.filter((p) => p.added).sort((a, b) => (a.added < b.added ? 1 : -1))[0].src;
const MUST = ["E2E Тестовый концерт", "E2E Зал Варшава", "E2E Новый Педагог", "E2E изменённое описание", "E2E Вокал", "E2E Гитара", "E2E вступ про залы", "E2E Большой зал", "E2E Новый зал", "E2E Абонемент XL", "E2E условие аренды", "E2E Заголовок студии", "E2E первый абзац", "999+", "E2E Рок", "E2E текст сертификата", "E2E Джаз"];
const DEV = [
  ["phone-360", { viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true }],
  ["phone-390", { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }],
  ["phone-430", { viewport: { width: 430, height: 932 }, isMobile: true, hasTouch: true }],
  ["tablet-768", { viewport: { width: 768, height: 1024 }, isMobile: true, hasTouch: true }],
  ["tablet-1024", { viewport: { width: 1024, height: 1366 }, isMobile: true, hasTouch: true }],
  ["tablet-land-1180", { viewport: { width: 1180, height: 820 }, isMobile: true, hasTouch: true }],
  ["laptop-1366", { viewport: { width: 1366, height: 768 } }],
  ["desktop-1920", { viewport: { width: 1920, height: 1080 } }],
];
const SECTIONS = ["afisha", "vocal", "pricing", "instruments", "halls", "founder", "cert", "gallery"];
const b = await chromium.launch();
const report = {};
for (const [name, opts] of DEV) {
  const ctx = await b.newContext({ ...opts, deviceScaleFactor: 1, locale: "ru-RU" });
  await ctx.route(/^https:\/\/(?!fonts)/, (r) => r.abort());
  const pg = await ctx.newPage(); const errs = [];
  pg.on("pageerror", (e) => errs.push(e.message));
  await pg.goto(ORIGIN + "/", { waitUntil: "load" });
  await pg.waitForTimeout(1500);
  const r = { errs };
  r.bannerShown = await pg.evaluate(() => { const m = document.querySelector(".evb-box"); return !!m && m.offsetParent !== null && /E2E/.test(m.textContent); });
  r.bannerOverflow = await pg.evaluate(() => { const m = document.querySelector(".evb-box"); if (!m) return null; const q = m.getBoundingClientRect(); return q.right > innerWidth + 1 || q.left < -1 ? [q.left, q.right] : false; });
  await pg.waitForTimeout(1800);
  r.bannerBtnOnScreen = await pg.evaluate(() => { const bt = document.querySelector(".evb .evb-btn"); if (!bt) return "no button"; const q = bt.getBoundingClientRect(); return q.bottom <= innerHeight && q.top >= 0 && getComputedStyle(bt).opacity === "1"; });
  await pg.screenshot({ path: `${SH}/${name}-0-banner.jpg`, type: "jpeg", quality: 70 });
  await pg.click("[data-evb-close]").catch(() => {});
  await pg.waitForTimeout(800);
  // scroll whole page so lazy / reveal animations run
  await pg.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 400) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 60)); } scrollTo(0, 0); });
  await pg.waitForTimeout(800);
  const body = (await pg.evaluate(() => document.body.innerText)).toLowerCase();
  r.missing = MUST.filter((m) => !body.includes(m.toLowerCase()));
  r.prices = { has123: /123/.test(body), has777: /777/.test(await pg.locator("#cert").innerText()) };
  r.hiddenTeacherVisible = await pg.evaluate((n) => document.querySelector('[data-content="teachers-vocal"]').textContent.includes(n), hiddenTeacher);
  r.vocalPlanCards = (await pg.evaluate(() => document.querySelectorAll('[data-content="prices-vocal"] .plan-card').length)) + " of expected " + C.prices.vocal.filter((p) => !p.hidden).length;
  r.newGalleryInDom = await pg.evaluate((s) => !!document.querySelector(`img[src*="${s}"], img[data-src*="${s}"]`), newGal.split("/").pop());
  await pg.locator('#gallery .gallery-tag[data-tag="koncert"]').click();
  await pg.waitForTimeout(400);
  for (let i = 0; i < 10; i++) { const vis = await pg.evaluate((s) => { const im = document.querySelector(`img[src*="${s}"]`); return !!im && im.offsetParent !== null; }, newGal.split("/").pop()); if (vis) break; const more = pg.locator("#galleryMoreBtn:visible"); if (await more.count()) { await more.click(); await pg.waitForTimeout(400); } else break; }
  r.newGalleryVisible = await pg.evaluate(async (s) => { const im = document.querySelector(`img[src*="${s}"]`); if (!im) return false; im.scrollIntoView({ block: "center" }); await new Promise((r) => setTimeout(r, 700)); return im.offsetParent !== null && im.naturalWidth > 0; }, newGal.split("/").pop());
  await pg.screenshot({ path: `${SH}/${name}-gallery-koncert.jpg`, type: "jpeg", quality: 65 });
  r.overflowX = await pg.evaluate(() => {
    const W = document.documentElement.clientWidth, bad = [];
    if (document.documentElement.scrollWidth > W + 1) bad.push("page scrollWidth " + document.documentElement.scrollWidth + " > " + W);
    for (const el of document.querySelectorAll("body *")) {
      const cs = getComputedStyle(el); if (cs.display === "none" || cs.visibility === "hidden" || cs.position === "fixed") continue;
      const q = el.getBoundingClientRect(); if (!q.width) continue;
      if (q.right > W + 2 || q.left < -2) {
        let p = el.parentElement, clipped = false;
        while (p && p !== document.body) { const s = getComputedStyle(p); if (/(hidden|clip|auto|scroll)/.test(s.overflowX)) { const pq = p.getBoundingClientRect(); if (pq.right <= W + 2 && pq.left >= -2) { clipped = true; break; } } p = p.parentElement; }
        if (!clipped) bad.push((el.id ? "#" + el.id : el.tagName.toLowerCase() + "." + [...el.classList].join(".")) + " " + Math.round(q.left) + "→" + Math.round(q.right));
      }
    }
    return bad.slice(0, 12);
  });
  r.brokenImgs = await pg.evaluate(() => [...document.images].filter((i) => i.complete && i.naturalWidth === 0 && i.getAttribute("src") && !/^https?:/.test(i.getAttribute("src"))).map((i) => i.getAttribute("src")).slice(0, 10));
  r.smallText = await pg.evaluate(() => { let n = 0; const ex = []; for (const el of document.querySelectorAll("p, span, a, li, button, h1, h2, h3, h4")) { if (!el.offsetParent || !el.childNodes.length || ![...el.childNodes].some((c) => c.nodeType === 3 && c.nodeValue.trim())) continue; const fs = parseFloat(getComputedStyle(el).fontSize); if (fs < 11) { n++; if (ex.length < 5) ex.push(el.textContent.trim().slice(0, 30) + " " + fs + "px"); } } return { n, ex }; });
  // EN / PL
  for (const [lang, want] of [["en", "E2E Test concert EN"], ["pl", "E2E Koncert testowy PL"]]) {
    await pg.evaluate((l) => window.i18n.setLang(l), lang); await pg.waitForTimeout(300);
    r["lang_" + lang] = (await pg.evaluate(() => document.body.innerText)).includes(want);
  }
  await pg.evaluate(() => window.i18n.setLang("ru")); await pg.waitForTimeout(300);
  await pg.evaluate(() => document.querySelectorAll(".reveal").forEach((e) => e.classList.add("in")));
  await pg.waitForTimeout(700);
  for (const s of SECTIONS) {
    const el = pg.locator("#" + s);
    if (!(await el.count())) { r["noSection_" + s] = true; continue; }
    await el.scrollIntoViewIfNeeded(); await pg.waitForTimeout(500);
    await el.screenshot({ path: `${SH}/${name}-${s}.jpg`, type: "jpeg", quality: 65 }).catch((e) => (r["shotErr_" + s] = e.message.slice(0, 80)));
  }
  report[name] = r;
  console.log(name, JSON.stringify(r));
  await ctx.close();
}
const bad = Object.entries(report).filter(([, r]) => r.errs.length || r.missing.length || r.overflowX.length || r.brokenImgs.length || !r.bannerShown || r.bannerBtnOnScreen !== true || r.hiddenTeacherVisible || !r.newGalleryVisible || !r.lang_en || !r.lang_pl || !r.prices.has123 || !r.prices.has777);
console.log(bad.length ? "FAIL: " + bad.map(([n]) => n).join(", ") : "PASS");
await b.close(); srv.close();
if (bad.length) process.exit(1);
