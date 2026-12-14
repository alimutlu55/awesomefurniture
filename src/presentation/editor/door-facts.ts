import type { DoorFacts } from '../../domain/drawings/door-facts';

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
/** The leaf drawn small, seen from the front: its outline, a mark at each hinge on its hinge edge and the handle, then its
 * facts as labels and numbers. Markup for the toolbar's own popover, in the editor's ink and line colours. */
export function doorFactsHtml(f: DoorFacts): string {
  const H = 132, k = H / f.height, W = Math.max(24, f.width * k), left = f.hinges.side === 'left';
  const hinges = f.hinges.at.map(y => `<rect x="${(left ? 2 : W - 8).toFixed(1)}" y="${(H - y * k - 3).toFixed(1)}" width="6" height="6" rx="3" fill="currentColor"/>`).join('');
  const handle = f.handle ? `<rect x="${(f.handle.x * k - 1.5).toFixed(1)}" y="${(H - f.handle.y * k - 9).toFixed(1)}" width="3" height="18" rx="1.5" fill="currentColor"/>` : '';
  // Numbers and names stay as they are; words are the editor's to translate. Labels muted, values in ink.
  const row = (label: string, value: string, literal = true) => `<span style="color:var(--mute,#7d725f)">${esc(label)}</span><b${literal ? ' translate="no"' : ''} style="font-weight:600">${esc(value)}</b>`;
  const tone = { ok: ['#2f6b3c', '#2f6b3c1a'], warning: ['#8a5a00', '#c58a1a24'], critical: ['#a3271c', '#c4382a1f'] }[f.status.severity];
  const badge = f.status.severity === 'ok' ? 'OK' : f.status.severity === 'warning' ? 'Check' : 'Problem';
  const chip = `display:inline-block;padding:2px 9px;border-radius:999px;font-size:11.5px;font-weight:700;color:${tone[0]};background:${tone[1]}`;
  const why = f.status.severity === 'ok' ? '' : `<span style="grid-column:1/-1;font-size:11.5px;line-height:1.4;color:var(--mute,#7d725f)">${esc(f.status.rule ?? '')}`
    + `${f.status.fix ? `<br><b style="color:var(--ink)">${esc(f.status.fix)}</b>` : ''}</span>`;
  return `<div class="door-facts" data-door-facts="${esc(f.key)}" style="display:flex;gap:16px;align-items:flex-start;color:var(--ink);min-width:min(380px,calc(100vw - 72px))">`
    + `<svg viewBox="-1 -1 ${(W + 2).toFixed(1)} ${H + 2}" width="${(W + 2).toFixed(0)}" height="${H + 2}" role="img" aria-label="Door" style="flex:none">`
    + `<rect x="0" y="0" width="${W.toFixed(1)}" height="${H}" rx="1.5" fill="var(--panel)" stroke="currentColor" stroke-width="1"/>${hinges}${handle}</svg>`
    + `<div style="display:grid;grid-template-columns:max-content 1fr;gap:7px 14px;font-size:12.5px;align-items:baseline;flex:1">`
    + row('Size', `${f.width} × ${f.height} × ${f.thickness} mm`) + row('Decor', f.decor)
    + row('Hinges', `${f.hinges.count} × ${f.hinges.name}`) + row('Soft-close', f.hinges.softClose ? 'Yes' : 'No', false)
    + row('Opens', `${f.hinges.angle}°`) + row('Hinged', f.hinges.side === 'left' ? 'Left' : 'Right', false)
    + row('Handle', f.grip ?? f.handle?.label ?? 'Push-to-open', !!f.handle)
    + `<span style="color:var(--mute,#7d725f)">Rules</span><span><b data-status="${f.status.severity}" style="${chip}">${badge}</b></span>`
    + why + `</div></div>`;
}
