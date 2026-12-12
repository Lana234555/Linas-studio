// Smoke test of /admin/ WITHOUT the admin server (old DNS cache / bare GitHub Pages copy):
// the old GitHub-key login must be switched off, nothing may call GitHub, no page errors or CSP violations,
// and the admin must stay blank inside a frame. Tabs and the real login are covered by admin-protected.test.mjs.
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs'), http = require('http');
const root = path.resolve(process.argv[2]);
(async () => {
  const srv = http.createServer((req, res) => {
    let p = decodeURIComponent(req.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
    if (p === '/frame.html') { res.writeHead(200, {'content-type':'text/html'}); return res.end('<iframe id=f src="/admin/" width=800 height=600></iframe>'); }
    const f = path.join(root, p);
    if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404, {'content-type':'text/html'}); return res.end('<h1>404</h1>'); }
    const ct = {'.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.jpg':'image/jpeg','.png':'image/png','.webp':'image/webp'}[path.extname(f)] || 'application/octet-stream';
    res.writeHead(200, {'content-type': ct}); fs.createReadStream(f).pipe(res);
  }).listen(8098);
  const b = await chromium.launch(); const ctx = await b.newContext(); const pg = await ctx.newPage();
  const errs = [], csp = [], github = [];
  pg.on('pageerror', e => errs.push(e.message));
  pg.on('console', m => { if (/Content Security Policy|Refused to/i.test(m.text())) csp.push(m.text().slice(0, 200)); });
  await ctx.route('https://api.github.com/**', r => { github.push(r.request().url()); r.abort(); });
  await ctx.route(/^https:\/\/(?!api\.github\.com)/, r => r.abort());
  // an old browser that still holds a GitHub key from the legacy login
  await ctx.addInitScript(() => { try { sessionStorage.setItem('linaAdminToken', 'github_pat_OLD'); } catch (e) {} });
  await pg.goto('http://localhost:8098/admin/'); await pg.waitForTimeout(1500);
  const r = await pg.evaluate(() => ({
    loginFormVisible: !!document.querySelector('#loginForm') && !document.querySelector('#loginForm').hidden,
    setupVisible: !document.querySelector('#setupBox').hidden,
    tabsVisible: !document.querySelector('#tabs').hidden,
    message: document.querySelector('#loginError').innerText,
    oldTokenKept: sessionStorage.getItem('linaAdminToken'),
  }));
  await pg.goto('http://localhost:8098/frame.html'); await pg.waitForTimeout(1200);
  const framedText = await pg.frame({ url: /admin/ }).evaluate(() => document.documentElement.innerText.length);
  const out = { ...r, framedTextLength: framedText, githubCalls: github.length, pageErrors: errs.slice(0, 5), cspViolations: [...new Set(csp)].slice(0, 8) };
  console.log(JSON.stringify(out, null, 1));
  const ok = !out.loginFormVisible && !out.setupVisible && !out.tabsVisible && /недоступна/.test(out.message) && !out.oldTokenKept && out.framedTextLength === 0 && !out.githubCalls && !errs.length && !csp.length;
  await b.close(); srv.close();
  if (!ok) { console.error('FAIL'); process.exit(1); }
  console.log('PASS');
})();
