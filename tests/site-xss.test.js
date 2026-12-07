// Loads the site with a hostile SITE_CONTENT and reports if any injected script ran.
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs'), http = require('http');
const root = path.resolve(process.argv[2]);
const PAY = `"><img src=x onerror="window.__pwn=1">'<script>window.__pwn=2</script>`;
const srv = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(root, p);
  if (!f.startsWith(root) || !fs.existsSync(f)) { res.writeHead(404); return res.end(); }
  if (p === '/content.js') {
    let src = fs.readFileSync(f, 'utf8');
    src += `\n;(function(){const P=${JSON.stringify(PAY)};function walk(o){for(const k in o){if(typeof o[k]==='string'){if(!/^(id|src|photo|image|url|enrollUrl|bookUrl|buttonUrl|date|start|end|level)$/.test(k))o[k]=o[k]+P;}else if(o[k]&&typeof o[k]==='object')walk(o[k]);}}walk(window.SITE_CONTENT);
    const t=(window.SITE_CONTENT.teachers||[])[0]; if(t){t.enrollUrl='javascript:window.__pwn=3';t.photo='javascript:alert(1)';t.emoji="x";const h=(window.SITE_CONTENT.halls&&window.SITE_CONTENT.halls.rooms||[])[0];if(h){h.emoji="x';window.__pwn=5;'";h.photo='photo/none.jpg';}}})();`;
    res.writeHead(200, {'content-type':'text/javascript'}); return res.end(src);
  }
  const ct = {'.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json'}[path.extname(f)] || 'application/octet-stream';
  res.writeHead(200, {'content-type': ct}); fs.createReadStream(f).pipe(res);
}).listen(8099, async () => {
  const b = await chromium.launch(); const pg = await b.newPage();
  const errs = []; pg.on('pageerror', e => errs.push(e.message)); pg.on('dialog', d => { errs.push('DIALOG ' + d.message()); d.dismiss(); });
  await pg.route(/^https?:\/\/(?!localhost)/, r => r.abort());
  await pg.goto('http://localhost:8099/', { waitUntil: 'load' });
  for (const l of ['en','pl','ru']) { await pg.evaluate(l => { try { (window.setLang||window.applyLang||(()=>{}))(l); } catch(e){} }, l); }
  await pg.evaluate(() => document.querySelectorAll('img').forEach(i => i.dispatchEvent(new Event('error'))));
  await pg.waitForTimeout(800);
  const pwn = await pg.evaluate(() => window.__pwn || 0);
  const hrefs = await pg.evaluate(() => [...document.querySelectorAll('a[href^="javascript"]')].length);
  console.log(JSON.stringify({ pwn, javascriptLinks: hrefs, pageErrors: errs.slice(0, 5) }));
  await b.close(); srv.close();
});
