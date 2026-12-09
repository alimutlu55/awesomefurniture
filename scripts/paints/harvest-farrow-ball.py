# Farrow & Ball's colours: every colour page listed under farrow-ball.com/paint/all-paint-colours, then from each page
# its name, its number (the sample code, or "No.G7" in the title for archive colours), its colour group and the hex of
# its own swatch in its colour schemes.   python3 scripts/paints/harvest-farrow-ball.py <out folder>
import html, json, re, subprocess, sys, time
from concurrent.futures import ThreadPoolExecutor
out = sys.argv[1]
def get(url):
    for n in range(3):
        text = subprocess.run(['curl', '-sS', '-L', '--compressed', '--max-time', '60', '-A', 'Mozilla/5.0', url], capture_output=True, text=True).stdout
        if text: return text
        time.sleep(3 * (n + 1))
    return ''
pages = {}
for p in range(1, 60):
    items = re.findall(r'<li class="item product product-item[^"]*" data-product-id="\d+">(.*?)</li>', get(f'https://www.farrow-ball.com/paint/all-paint-colours?p={p}'), flags=re.S)
    new = [h.group(1) for h in (re.search(r'href="(https://www.farrow-ball.com/paint/[^"]+)"', i) for i in items) if h and h.group(1) not in pages]
    if not new: break
    pages.update(dict.fromkeys(new))
def colour(url):
    t = re.sub(r'\s+', ' ', get(url))
    name = re.search(r'<h1[^>]*>\s*(?:<span[^>]*>)?\s*([^<]+)', t)
    code = re.search(r'"sample_code":"([^"]+)"', t) or re.search(r'<title>[^<|]*?No\.\s?([A-Z]{0,3}\d+)', t)
    group = re.search(r'"colour_group":"([^"]+)"', t)
    base = re.search(r'product-data-colour-box base" style=" ?background-color: ?(#[0-9A-Fa-f]{6})', t)
    return {'href': url, 'name': html.unescape(name.group(1).strip()) if name else '', 'code': code.group(1) if code else '',
            'group': group.group(1) if group else '', 'hex': base.group(1).lower() if base else ''}
with ThreadPoolExecutor(3) as pool: rows = list(pool.map(colour, pages))
missing = [r['href'] for r in rows if not (r['name'] and r['code'] and r['hex'])]
json.dump([r for r in rows if r['href'] not in missing], open(f'{out}/farrow-ball.json', 'w'), indent=1)
print('Farrow & Ball', len(rows) - len(missing), 'incomplete:', missing)
