"""Builds one self-contained demo page (dist/demo.html) from public/ for the preview link."""
import base64, io, os, re, subprocess, sys
from PIL import Image
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITE = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, '..', 'linas-studio')
pub = lambda p: open(os.path.join(ROOT, 'public', p), encoding='utf-8').read()

js = subprocess.run([os.path.join(ROOT, 'node_modules', '.bin', 'esbuild'), os.path.join(ROOT, 'scripts', 'demo-entry.js'),
                     '--bundle', '--format=iife', '--target=es2020', '--charset=utf8'], check=True, capture_output=True, text=True).stdout
for name in ['lina', 'kateryna', 'ilona', 'sergey']:
    path = os.path.join(SITE, 'photo', 'teachers', name + '.jpg')
    if not os.path.exists(path):
        continue
    im = Image.open(path).convert('RGB'); w, h = im.size; s = min(w, h)
    im = im.crop(((w - s) // 2, 0, (w - s) // 2 + s, s)).resize((128, 128), Image.LANCZOS)
    buf = io.BytesIO(); im.save(buf, 'JPEG', quality=80)
    js = js.replace(f'"photo/teachers/{name}.jpg"', '"data:image/jpeg;base64,' + base64.b64encode(buf.getvalue()).decode() + '"')

# booking page styles, without its page-level rules (body, reset, colours) so they don't touch the CRM
book_css = '\n'.join(l for l in pub('book/book.css').splitlines() if not re.match(r'^(:root|\*|body) ', l))
book_css += '\n.bk-embed { padding: 0; max-width: 520px; }\n'
html = pub('index.html')
html = html.replace('<link rel="stylesheet" href="/styles.css">', '<style>\n' + pub('styles.css') + '\n' + book_css + '\n</style>')
html = html.replace('<script type="module" src="/app.js"></script>', '<script>\n' + js.replace('</script', '<\\/script') + '\n</script>')
html = html.replace("<title>CRM · Lina's Studio</title>", "<title>CRM · Lina's Studio (демо)</title>\n  <meta name=\"claude:search\" content=\"Демо CRM музичної студії в темному стилі з бірюзовим боковим меню. Чати з клієнтами з Instagram і Telegram як у Kommo з ШІ-чернетками відповідей, картка клієнта, розклад по чотирьох залах і онлайн, самостійний запис клієнтів, постійні учні, гарячі вікна, розсилки, нагадування за день і синхронізація з Google Таблицею.\">")
logo = 'data:image/png;base64,' + base64.b64encode(open(os.path.join(ROOT, 'public', 'icons', 'favicon-192.png'), 'rb').read()).decode()
html = html.replace('/icons/favicon-192.png', logo).replace('/icons/favicon-32.png', logo).replace('/icons/apple-touch-icon.png', logo)
html = html.replace('<link rel="icon" href="/favicon.ico" sizes="any">\n', '')
os.makedirs(os.path.join(ROOT, 'dist'), exist_ok=True)
out = os.path.join(ROOT, 'dist', 'demo.html')
open(out, 'w', encoding='utf-8').write(html)
print(out, len(html))
