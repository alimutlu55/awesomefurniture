import type { Studio, StudioFurnishing } from '../../design/domain/studio/studio';
import { furnishingKind } from '../../design/domain/studio/furnishings/furnishing-kinds';
import type { RoomSelection } from '../../view-3d/presentation/studio-renderer';
import { esc } from '../../kit/presentation/editor-format.js';

/** A furnishing's plan symbol in its own frame (x across, y from its back at -d/2 to its front), as an architect draws it. */
function symbol(f: StudioFurnishing): string {
  const w = f.width, d = f.depth, x0 = -w / 2, y0 = -d / 2, line = (x1: number, y1: number, x2: number, y2: number) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`;
  if (f.kind === 'rug') return `<rect class="sp2d-rug" x="${x0}" y="${y0}" width="${w}" height="${d}" rx="2"/><rect class="sp2d-rug" x="${x0 + 8}" y="${y0 + 8}" width="${w - 16}" height="${d - 16}"/>`;
  const body = `<rect x="${x0}" y="${y0}" width="${w}" height="${d}" rx="${Math.min(4, w / 8)}"/>`;
  if (f.kind === 'bed') {
    const pw = w > 110 ? (w - 22) / 2 : w - 24, pillows = w > 110 ? [-pw - 3, 3] : [-pw / 2];
    return body + line(x0, y0 + 8, -x0, y0 + 8) + pillows.map(px => `<rect x="${px}" y="${y0 + 12}" width="${pw}" height="${34}" rx="6"/>`).join('')
      + line(x0, d / 2 - d * .62, -x0, d / 2 - d * .62) + line(x0 + 4, d / 2 - d * .62 + 6, -x0 - 4, d / 2 - d * .62 + 6);
  }
  if (f.kind === 'desk') return body + `<rect x="-22" y="${d / 2 - 33}" width="44" height="42" rx="8"/>` + line(-21, d / 2 + 6, 21, d / 2 + 6);
  if (f.kind === 'armchair') return body + line(x0, y0 + 18, -x0, y0 + 18) + line(x0 + 13, y0 + 18, x0 + 13, d / 2) + line(-x0 - 13, y0 + 18, -x0 - 13, d / 2);
  if (f.kind === 'sofa') return body + line(x0, y0 + 20, -x0, y0 + 20) + line(x0 + 16, y0 + 20, x0 + 16, d / 2) + line(-x0 - 16, y0 + 20, -x0 - 16, d / 2);
  if (f.kind === 'dining-table') {
    const table = d - 50, each = Math.max(1, Math.min(4, Math.floor((w - 20) / 60)));
    const chairs = Array.from({ length: each }, (_, i) => x0 + w * (i + .5) / each).flatMap(cx => [-1, 1].map(s => `<rect x="${cx - 22}" y="${s < 0 ? y0 : d / 2 - 44}" width="44" height="44" rx="6"/>`));
    return chairs.join('') + `<rect x="${x0}" y="${-table / 2}" width="${w}" height="${table}" rx="2"/>`;
  }
  if (f.kind === 'stools') {
    const n = Math.max(1, Math.round(w / 50));
    return Array.from({ length: n }, (_, i) => `<circle cx="${x0 + w * (i + .5) / n}" cy="0" r="${Math.min(19, d / 2)}"/>`).join('');
  }
  return body + `<circle cx="0" cy="0" r="${Math.min(w, d) / 4}"/>`;
}

/** Furnishings on the plan: rugs first (under everything), each a footprint with its symbol, the selected one in blue. */
export function renderFurnishings(studio: Studio, selection: RoomSelection): string {
  const list = [...studio.furnishings ?? []].sort((a, b) => Number(b.kind === 'rug') - Number(a.kind === 'rug'));
  return list.map(f => {
    const on = selection?.kind === 'furnishing' && selection.id === f.id;
    return `<g class="sp2d-furnishing${on ? ' selected' : ''}" data-furnishing-id="${esc(f.id)}" transform="translate(${f.x},${f.z}) rotate(${-f.angle})">`
      + `<title>${esc(furnishingKind(f.kind)?.name ?? 'Furniture')}</title>${symbol(f)}</g>`;
  }).join('');
}
