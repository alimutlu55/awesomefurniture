#!/bin/bash
# Tikkurila's Symphony colours (codes like M442) from each colour's own page on tikkurila.com, found through the site's
# sitemap: the page's title ("M442 Fjord") and its "RGB value 70,93,85 (#465D55)".
#   bash scripts/paints/harvest-tikkurila.sh <out folder>
set -euo pipefail
out="$1"; work=$(mktemp -d)
for p in $(seq 1 20); do
  curl -sS -L --compressed --max-time 60 -A "Mozilla/5.0" "https://tikkurila.com/tikkurilaen/sitemap.xml?page=$p" \
    | grep -oE '<loc>[^<]+</loc>' | sed 's#</\?loc>##g' >> "$work/urls" || true
done
grep -E 'tikkurila.com/colors/' "$work/urls" | sed -E 's#.*/colors/##' | grep -E -- '-[a-z][0-9]{3}$' | sort -u > "$work/slugs"
one() {
  local slug="$1" url="https://tikkurila.com/colors/$1" h
  for n in 1 2 3; do h=$(curl -sS -L --compressed --max-time 40 -A "Mozilla/5.0" "$url") && break; sleep $((n * 3)); done
  h=$(printf '%s' "$h" | tr -s ' \t\r\n' ' ')
  local title rgb
  title=$(printf '%s' "$h" | grep -oE '<h1 class="product-title">[^<]+' | head -1 | sed 's/.*>//')
  rgb=$(printf '%s' "$h" | grep -oE 'RGB value</p> ?<p class="color-info--description">[^<]+' | head -1 | sed 's/.*>//')
  printf '{"slug":"%s","title":"%s","rgb":"%s","href":"%s"}\n' "$slug" "$title" "$rgb" "$url"
}
export -f one
xargs -P 4 -I{} bash -c 'one {}' < "$work/slugs" > "$out/tikkurila-raw.jsonl"
wc -l < "$out/tikkurila-raw.jsonl"
