// Smoke test of /admin/ with GitHub API mocked: login, every tab, CSP violations, token storage, framing.
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs'), http = require('http');
const { webcrypto: C } = require('crypto');
const root = path.resolve(process.argv[2]);
const EMAIL = 'test@example.com', PASS = 'correct horse battery', TOKEN = 'github_pat_TEST';
async function makeUser() {
  const enc = new TextEncoder(), b64 = (b) => Buffer.from(b).toString('base64');
  const salt = C.getRandomValues(new Uint8Array(16)), iv = C.getRandomValues(new Uint8Array(12));
  const base = await C.subtle.importKey('raw', enc.encode(EMAIL + '\n' + PASS), 'PBKDF2', false, ['deriveKey']);
  const key = await C.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 310000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt']);
  const data = await C.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(TOKEN));
  const id = b64(await C.subtle.digest('SHA-256', enc.encode('lina-admin:' + EMAIL)));
  return { users: [{ id, salt: b64(salt), iv: b64(iv), data: b64(data) }] };
}
(async () => {
  const users = await makeUser();
  const srv = http.createServer((req, res) => {
    let p = decodeURIComponent(req.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
    if (p === '/frame.html') { res.writeHead(200, {'content-type':'text/html'}); return res.end('<iframe id=f src="/admin/" width=800 height=600></iframe>'); }
    const f = path.join(root, p);
    if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
    const ct = {'.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.jpg':'image/jpeg','.png':'image/png','.webp':'image/webp'}[path.extname(f)] || 'application/octet-stream';
    res.writeHead(200, {'content-type': ct}); fs.createReadStream(f).pipe(res);
  }).listen(8098);
  const b = await chromium.launch(); const ctx = await b.newContext(); const pg = await ctx.newPage();
  const errs = [], csp = [], authSeen = [];
  pg.on('pageerror', e => errs.push(e.message));
  pg.on('console', m => { if (/Content Security Policy|Refused to/i.test(m.text())) csp.push(m.text().slice(0, 200)); });
  await ctx.route('https://api.github.com/**', async (r) => {
    const u = new URL(r.request().url()); const a = r.request().headers().authorization; if (a) authSeen.push(a);
    const J = (o) => r.fulfill({ status: 200, contentType: 'application/json', headers: {'access-control-allow-origin':'*'}, body: JSON.stringify(o) });
    if (/\/contents\/admin\/users\.json/.test(u.pathname)) return J({ sha: 'u1', content: Buffer.from(JSON.stringify(users)).toString('base64') });
    if (/\/contents\/content\.js/.test(u.pathname)) return J({ sha: 'c1', content: fs.readFileSync(path.join(root, 'content.js')).toString('base64') });
    if (/\/commits/.test(u.pathname)) return J([]);
    if (/\/git\/trees/.test(u.pathname)) return J({ tree: [] });
    return J({});
  });
  await ctx.route(/^https:\/\/(?!api\.github\.com)/, r => r.abort());
  await pg.goto('http://localhost:8098/admin/');
  await pg.fill('#emailInput', EMAIL); await pg.fill('#passInput', 'wrong password!!');
  await pg.click('#loginBtn'); await pg.waitForTimeout(2500);
  const wrongShown = await pg.isVisible('#loginError');
  await pg.fill('#passInput', PASS); await pg.click('#loginBtn'); await pg.waitForTimeout(3000);
  const tabs = await pg.$$eval('.tab:not([hidden])', ts => ts.map(t => t.dataset.tab));
  const tabResults = {};
  for (const t of tabs) { await pg.click(`.tab[data-tab="${t}"]`); await pg.waitForTimeout(400); tabResults[t] = await pg.evaluate(() => (document.querySelector('#view') || document.body).innerText.length); }
  await pg.click('.tab[data-tab="gallery"]'); await pg.waitForTimeout(300);
  const fi = await pg.$('input[type=file]');
  let upload = 'no input';
  if (fi) { await fi.setInputFiles(path.join(root, 'hero-concert.jpg')); await pg.waitForTimeout(2500); upload = await pg.evaluate(() => !!document.querySelector('canvas, .pe-wrap, [class*=editor]')); }
  await pg.keyboard.press('Escape'); await pg.waitForTimeout(300); await pg.click('.tab[data-tab="teachers"]'); await pg.click('#previewBtn').catch(()=>{}); await pg.waitForTimeout(2500);
  const pv = await pg.evaluate(() => { const f = document.querySelector('iframe'); try { return f ? f.contentDocument.body.innerText.length : -1; } catch (e) { return 'x' + e.message; } });
  const store = await pg.evaluate(() => ({ local: localStorage.getItem('linaAdminToken'), session: sessionStorage.getItem('linaAdminToken') }));
  // new tab: must ask to log in again
  const pg2 = await ctx.newPage(); await pg2.goto('http://localhost:8098/admin/'); await pg2.waitForTimeout(800);
  const newTabNeedsLogin = await pg2.isVisible('#loginForm');
  // framed admin must be blank
  await pg2.goto('http://localhost:8098/frame.html'); await pg2.waitForTimeout(1200);
  const framedText = await pg2.frame({ url: /admin/ }).evaluate(() => document.documentElement.innerText.length);
  console.log(JSON.stringify({ upload, previewTextLength: pv, wrongPasswordRejected: wrongShown, tabs: tabResults, tokenIn: store, newTabNeedsLogin, framedTextLength: framedText, authHeaderSent: authSeen.some(a => a === 'Bearer ' + TOKEN), pageErrors: errs.slice(0, 5), cspViolations: [...new Set(csp)].slice(0, 8) }, null, 1));
  await b.close(); srv.close();
})();
