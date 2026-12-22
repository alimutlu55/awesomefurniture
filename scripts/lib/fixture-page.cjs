// A check's own page that mounts the editor itself (a fixture). Every page Vite serves carries the studio entry
// (`#fd-business`, B86) that the editor installs its catalog from (B87), so a fixture carries the same entry, taken
// from the editor page.
const entries = new Map();

/** The editor page's `<script id="fd-business">`, read once per server. */
function studioEntry(page, base) {
  if (!entries.has(base)) entries.set(base, page.request.get(base + '/editor.html').then(async res => {
    const entry = (await res.text()).match(/<script[^>]*id="fd-business"[^>]*>[\s\S]*?<\/script>/)?.[0];
    if (!entry) throw new Error(`${base}/editor.html carries no studio entry`);
    return entry;
  }));
  return entries.get(base);
}

/** Serves `html` at `url` for this page, with the studio entry just after its doctype. The page keeps every file it loads in
 * its timing list (a browser keeps 250), where a check finds the Three.js the editor runs on. */
async function fixtureRoute(page, base, url, html) {
  const entry = await studioEntry(page, base);
  const body = html.replace(/^<!doctype html>/i, match => match + entry + '<script>performance.setResourceTimingBufferSize(10000)</script>');
  if (body === html) throw new Error('a fixture page starts with <!doctype html>');
  await page.route(url, route => route.fulfill({ contentType: 'text/html', body }));
}

module.exports = { fixtureRoute, studioEntry };
