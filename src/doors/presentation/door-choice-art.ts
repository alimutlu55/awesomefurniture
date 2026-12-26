import type { EditorDesign } from '../../design/domain/wardrobe/editor-design';
import { topAt, type ColumnChoice, type DoorColumn } from '../domain/door-choices';
import { cabinetBoards } from '../../furniture/domain/boards/cabinet-boards';
import { requireStudioCtx, type StudioContext } from '../../catalogue/domain/studio-context';
import { getDecor, swatchPicture } from '../../catalogue/domain/materials/decor-catalog';
import { resolveMaterials } from '../../catalogue/domain/materials/configured-materials';
import { wardrobePanelThickness } from '../../furniture/domain/wardrobe/carcass';
import { cabinetDoorLeaves } from '../../furniture/domain/wardrobe/door-layout';
import { type DoorArea } from '../../furniture/domain/wardrobe/door-leaf';
import { handleFinishDef, resolveHandle } from '../../catalogue/domain/wardrobe/handles';
import { outerPolyline, resolveShape } from '../../furniture/domain/wardrobe/shape/wardrobe-shape';
import { esc } from '../../kit/presentation/editor-format.js';

/** The card's drawing, in its own units: the photo cards' six by five. */
const W = 120, H = 100, PAD = 6;
/** How far a door stands open: the part of its width still seen, and how much its free edge comes towards the eye. */
const SEEN = .6, NEARER = 3.2;
let cards = 0;
const n = (v: number) => v.toFixed(1);

/** A board's surface as a fill named `id`: its own picture over its colour, its grain standing upright as a door's does.
 * `scale`: the picture's units to a centimetre. */
export function boardFill({ pbr }: Pick<ReturnType<typeof getDecor>, 'pbr'>, id: string, scale: number): string {
  const image = swatchPicture({ pbr }), square = `width="${n(90 * scale)}" height="${n(90 * scale)}"`;
  const upright = pbr.textureUrl && pbr.textureGrainAxis !== 'v' ? 'patternTransform="rotate(90)"' : '';
  return `<pattern id="${id}" patternUnits="userSpaceOnUse" ${upright} ${square}><rect width="100%" height="100%" fill="${esc(pbr.baseHex)}"/>`
    + (image ? `<image href="${esc(image)}" ${square} preserveAspectRatio="xMidYMid slice"/>` : '') + '</pattern>';
}

/** The pictures of a column's doors (door-choices.ts): the piece as it stands in its own boards, the doors of the column
 * standing ajar so the side each opens to is seen, and the rest of the piece paler. */
export function createDoorChoiceArt({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createDoorChoiceArt');

  const surface = (id: string, decorId: string, scale: number) => boardFill(getDecor(studioCtx, decorId), id, scale);

  return function doorChoiceArt(piece: EditorDesign, widths: readonly number[], { area: column, top: over }: Pick<DoorColumn, 'area' | 'top'>, choice: Pick<ColumnChoice, 'doors' | 'fronts' | 'inside'>): string {
    const design = { ...piece, ...choice.inside, doors: choice.doors, fronts: choice.fronts }, scale = Math.min((W - 2 * PAD) / piece.w, (H - 2 * PAD) / piece.h), id = 'dca' + ++cards;
    const X = (cm: number) => (W - piece.w * scale) / 2 + cm * scale, Y = (cm: number) => H - PAD - cm * scale;
    const at = (points: readonly { x: number; y: number }[]) => points.map(p => n(X(p.x)) + ' ' + n(Y(p.y))).join('L');
    const box = (a: { x0: number; x1: number; y0: number; y1: number }, look: string) =>
      `<rect x="${n(X(a.x0))}" y="${n(Y(a.y1))}" width="${n((a.x1 - a.x0) * scale)}" height="${n((a.y1 - a.y0) * scale)}" ${look}/>`;
    const materials = resolveMaterials(piece), handle = resolveHandle(studioCtx, materials), metal = handle.none ? undefined : handleFinishDef(studioCtx, handle.finish).colour;
    const glass = design.doors === 'glass', edge = 'stroke="#2b1e10" stroke-opacity=".38" stroke-width=".7"', front = glass ? 'fill="#cfe0e4" fill-opacity=".72"' : `fill="url(#${id}f)"`;
    const top = outerPolyline(resolveShape(studioCtx, piece), 0, piece.w, wardrobePanelThickness(studioCtx, piece)), outline = `M${at([{ x: 0, y: 0 }, ...top, { x: piece.w, y: 0 }])}Z`;
    // The carcass and its fittings' own fronts: the doors are drawn from their leaves, open or shut.
    const boards = cabinetBoards(studioCtx, { ...piece, doors: 'none' }).filter(b => b.stock !== 'back' && b.role !== 'back' && b.stock !== 'door').sort((a, b) => a.z1 - b.z1);
    // A shelf's edge is no thinner than can be seen at this size.
    const seen = (b: typeof boards[number]) => (b.y1 - b.y0) * scale < 1.6 ? { ...b, y0: (b.y0 + b.y1) / 2 - .8 / scale, y1: (b.y0 + b.y1) / 2 + .8 / scale } : b;
    const carcass = boards.map(b => {
      const look = b.stock === 'front' ? `fill="url(#${id}f)" ${edge}` : `fill="url(#${id}c)"`;
      return b.outline ? `<path d="M${at(b.outline)}Z" ${look}/>` : box(seen(b), look);
    }).join('');
    // The inside of the column falls away to its back, so what is open is seen to be.
    const deep = Math.min(5 / scale, (column.x1 - column.x0) * .2);
    /** The column's own shape, `by` centimetres inside its edges: its upper edge as the piece's top runs. */
    const shape = (by: number) => `M${at([{ x: column.x1 - by, y: column.y0 + by }, { x: column.x0 + by, y: column.y0 + by },
      ...over.map(p => ({ x: Math.min(column.x1 - by, Math.max(column.x0 + by, p.x)), y: p.y - by }))])}Z`;
    const inside = `<path d="${shape(0)}" fill="#2b1e10" fill-opacity=".34"/><path d="${shape(deep)}" fill="#fff" fill-opacity=".2"/>`;
    const leaves = design.doors === 'none' ? [] : cabinetDoorLeaves(studioCtx, design, widths).map(l => ({ ...l, y1: Math.min(l.y1, piece.h) }));
    const mine = (l: DoorArea) => (l.x0 + l.x1) / 2 > column.x0 && (l.x0 + l.x1) / 2 < column.x1 && l.y0 > column.y0 - 1 && l.y1 < column.y1 + 1;
    const bar = (x: number, y: number, look: string) => `<path d="M${n(x)} ${n(y - 5)}v10" stroke-linecap="round" ${look}/>`;
    const pull = (x: number, y: number) => metal
      ? bar(x, y, 'stroke="#2b1e10" stroke-opacity=".45" stroke-width="3"') + bar(x, y, `stroke="${metal}" stroke-width="1.9"`) : '';
    const grip = (l: DoorArea) => Math.max(Y(Math.min(l.y1 - 8, Math.max(l.y0 + 8, Math.min(105, (l.y0 + l.y1) / 2)))), 0);
    const shut = leaves.filter(l => !mine(l)).map(l => box(l, `${front} ${edge}`) + pull(l.hinge === 'left' ? X(l.x1) - 2.6 : X(l.x0) + 2.6, grip(l))).join('');
    const ajar = leaves.filter(mine).map(l => {
      const way = l.hinge === 'left' ? 1 : -1, hung = X(l.hinge === 'left' ? l.x0 : l.x1), free = hung + way * (l.x1 - l.x0) * scale * SEEN, lo = Y(l.y0);
      // Under a slope each side of the door ends where the piece's top is over it.
      const [hi, far] = (l.hinge === 'left' ? [l.x0, l.x1] : [l.x1, l.x0]).map(x => Y(Math.min(l.y1, topAt({ top: over }, x)))) as [number, number];
      const face = `M${n(hung)} ${n(hi)}L${n(free)} ${n(far - NEARER)}V${n(lo + NEARER)}L${n(hung)} ${n(lo)}Z`;
      return `<path d="${face}" ${front} stroke="#2b1e10" stroke-opacity=".55" stroke-width=".8" stroke-linejoin="round"/><path d="${face}" fill="#fff" fill-opacity=".12"/>`
        + `<path d="M${n(free)} ${n(far - NEARER)}V${n(lo + NEARER)}" stroke="#2b1e10" stroke-opacity=".6" stroke-width="1.5"/>${pull(free - way * 3.4, grip(l))}`;
    }).join('');
    return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" aria-hidden="true"><defs>${surface(id + 'c', materials.carcassDecorId, scale)}${surface(id + 'f', materials.frontDecorId, scale)}`
      + `<clipPath id="${id}p"><path d="${outline}"/></clipPath></defs><g clip-path="url(#${id}p)"><path d="${outline}" fill="url(#${id}c)"/><path d="${outline}" fill="#2b1e10" fill-opacity=".3"/>${inside}${carcass}${shut}`
      + `<path d="${outline}${shape(0)}" fill="#f3f0ea" fill-opacity=".62" fill-rule="evenodd"/></g>${ajar}</svg>`;
  };
}
