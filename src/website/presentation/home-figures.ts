import type { PlacedPiece } from '../../furniture/domain/placed-piece';
import { buildFromSpec } from '../../spec/application/build-from-spec';
import type { SpecOffer } from '../../spec/application/spec-offer';
import { createEditorMapper } from '../../saving/application/editor-mapper';
import { drawingInputOf } from '../../layout/application/scene-input';
import { placePieces } from '../../layout/domain/room-pieces';
import { pieceFront } from '../../documents/domain/piece-front';
import type { Line, P } from '../../basics/domain/drawings/drawing';
import { DESIGN_SPEC_VERSION, type DesignSpec } from '../../spec/domain/design-spec';
import { DEFAULT_BOARD_MM } from '../../design/domain/make/board-stock';
import { DEFAULT_BACK_MM, DEFAULT_FITTING_SETBACK_MM, DEFAULT_PLINTH_CM, plinthOf, wardrobePanelThickness } from '../../furniture/domain/wardrobe/carcass';
import { railDropOf } from '../../furniture/domain/wardrobe/interior-values';
import { DOOR_STUDY, doorSwing, swingArc } from './door-swing';

/**
 * The home page's figures, drawn in real units. Fig. 02 is the wardrobe in the hero's 3D picture
 * (/assets/hero/wardrobe-cutout.webp, rendered by the editor from this same spec), set out by the drawing engine's own
 * front elevation (`pieceFront`) in millimetres: the SVG's user unit is one millimetre, so the figure is to scale.
 */
export const FIGURE_SPEC: DesignSpec = {
  specVersion: DESIGN_SPEC_VERSION,
  name: 'Two-bay wardrobe',
  wardrobes: [{ width: 120, height: 220, depth: 60, for: { short: 14, folded: 12, shoes: 4 } }],
};

const placed = new WeakMap<SpecOffer, PlacedPiece | null>();
/** The figure's wardrobe as the drawings place it, under `offer` (the site's: B23); built once per offer. */
function figurePiece(offer: SpecOffer): PlacedPiece | null {
  const kept = placed.get(offer);
  if (kept !== undefined) return kept;
  const built = buildFromSpec(FIGURE_SPEC, 'marketing-figure', { offer });
  const scene = built.ok ? createEditorMapper({ studioCtx: offer.studioCtx }).projectToScene(built.project) : undefined;
  const piece = scene ? placePieces(offer.studioCtx, drawingInputOf(scene))[0] ?? null : null;
  placed.set(offer, piece);
  return piece;
}

const mmOf = (cm: number) => Math.round(cm * 10);
/** What the drawing states, each from the constant the model is built with. Millimetres. */
export const FIGURE_FACTS = [
  { key: 'board', code: 'A', mm: DEFAULT_BOARD_MM },
  { key: 'plinth', code: 'B', mm: mmOf(DEFAULT_PLINTH_CM) },
  { key: 'back', code: '', mm: DEFAULT_BACK_MM },
  { key: 'setback', code: '', mm: DEFAULT_FITTING_SETBACK_MM },
  { key: 'rail', code: 'C', mm: mmOf(railDropOf({})) },
] as const;

const n = (v: number) => Number(v.toFixed(1));
const pts = (points: readonly P[]) => points.map(p => `${n(p.x)},${n(-p.y)}`).join(' ');
const STROKES: Record<string, string> = { outline: 'fg-own', thin: 'fg-thin', hidden: 'fg-hidden', centre: 'fg-centre' };

function lineMarkup(item: Line): string {
  const cls = STROKES[item.stroke] ?? 'fg-thin';
  return item.closed
    ? `<polygon class="${cls}" points="${pts(item.points)}"/>`
    : `<polyline class="${cls}" points="${pts(item.points)}"/>`;
}

/** A dimension line with its figure, along x (`y` fixed) or along y (`x` fixed). */
function dim(a: P, b: P, text: string, side: 'above' | 'below' | 'left' | 'right'): string {
  const across = a.y === b.y, t = 22;
  const ticks = across
    ? `M${a.x} ${-a.y - t}v${2 * t}M${b.x} ${-b.y - t}v${2 * t}`
    : `M${a.x - t} ${-a.y}h${2 * t}M${b.x - t} ${-b.y}h${2 * t}`;
  const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  const label = across
    ? `<text class="fg-dim-text" x="${mid.x}" y="${-mid.y + (side === 'below' ? 58 : -26)}" text-anchor="middle">${text}</text>`
    : `<text class="fg-dim-text" x="${mid.x + (side === 'right' ? 30 : -30)}" y="${-mid.y}" text-anchor="middle" dominant-baseline="middle"`
      + ` transform="rotate(-90 ${mid.x + (side === 'right' ? 30 : -30)} ${-mid.y})">${text}</text>`;
  return `<path class="fg-dim" d="M${a.x} ${-a.y}L${b.x} ${-b.y}${ticks}"/>${label}`;
}

/** A pigment marker on the drawing with a thin leader out to its code. */
function marker(at: P, to: P, code: string): string {
  return `<path class="fg-leader" d="M${at.x} ${-at.y}L${to.x} ${-to.y}"/><circle class="fg-marker" cx="${at.x}" cy="${-at.y}" r="20"/>`
    + `<text class="fg-code" x="${to.x + (to.x < at.x ? -20 : 20)}" y="${-to.y}" text-anchor="${to.x < at.x ? 'end' : 'start'}" dominant-baseline="middle">${code}</text>`;
}

/** Fig. 02: the figure wardrobe's front elevation with its sizes and the facts it states marked. Empty if it cannot be built. */
export function elevationSvg(label: string, offer: SpecOffer): string {
  const piece = figurePiece(offer);
  if (!piece) return '';
  const items = pieceFront(offer.studioCtx, piece, 0).filter((item): item is Line => item.kind === 'line');
  const W = mmOf(piece.design.w), H = mmOf(piece.design.h), plinth = mmOf(plinthOf(piece.design)), board = mmOf(wardrobePanelThickness(offer.studioCtx, piece.design));
  const boxes = items.filter(item => item.stroke === 'thin' && item.closed && item.points.length === 4);
  const bays = [...new Map(boxes.map(b => [b.points[0]!.x, b.points[1]!.x - b.points[0]!.x])).entries()]
    .filter(([, w]) => w > 100).sort((a, b) => a[0] - b[0]);
  const rail = items.find(item => item.stroke === 'centre');
  const grid: string[] = [];
  for (let x = 0; x <= W; x += 100) grid.push(`M${x} 160V${-H - 160}`);
  for (let y = 0; y <= H; y += 100) grid.push(`M-160 ${-y}H${W + 160}`);
  const marks = [
    marker({ x: board / 2, y: H * .62 }, { x: -230, y: H * .62 }, 'A'),
    marker({ x: W * .3, y: plinth / 2 }, { x: -230, y: plinth / 2 + 260 }, 'B'),
    ...(rail ? [marker(rail.points[0]!, { x: -230, y: rail.points[0]!.y - 140 }, 'C')] : []),
  ];
  const top = H + 70;
  const bayDims = bays.map(([x, w]) => dim({ x, y: top }, { x: x + w, y: top }, String(Math.round(w)), 'above'));
  return `<svg class="fig fig-elevation" viewBox="-420 ${-H - 280} ${W + 840} ${H + 640}" role="img" aria-label="${label}">`
    + `<path class="fg-grid" d="${grid.join('')}"/>`
    + `<path class="fg-axis" d="M${W / 2} 120V${-H - 180}"/>`
    + items.map(lineMarkup).join('')
    + dim({ x: 0, y: -110 }, { x: W, y: -110 }, String(W), 'below')
    + bayDims.join('')
    + dim({ x: W + 90, y: 0 }, { x: W + 90, y: H }, String(H), 'right')
    + dim({ x: -90, y: 0 }, { x: -90, y: plinth }, String(plinth), 'left')
    + marks.join('')
    + `<path class="fg-scale" d="M0 250h500M0 230v40M250 240v20M500 230v40"/>`
    + `<text class="fg-dim-text" x="0" y="320">0</text><text class="fg-dim-text" x="500" y="320" text-anchor="middle">500 mm</text>`
    + `</svg>`;
}

/** The figure's outer size, as the elevation states it: W × H × D in centimetres. */
export function figureSize(offer: SpecOffer): string {
  const p = figurePiece(offer);
  return p ? `${p.design.w} × ${p.design.h} × ${p.design.d} cm` : '';
}

/** Fig. 03: the door study seen from above, at its closed position; home-motion.ts turns it with the scroll. */
export function doorSvg(label: string): string {
  const { leaf, thickness, maxAngle, carcass } = DOOR_STUDY;
  const full = doorSwing(maxAngle), quarter = doorSwing(90);
  return `<svg class="fig fig-door" viewBox="-520 ${-leaf - 160} ${carcass.w + 760} ${leaf + carcass.d + 260}" role="img" aria-label="${label}">`
    + `<path class="fg-grid" d="${Array.from({ length: 19 }, (_, k) => `M${-500 + k * 100} ${-leaf - 140}V${carcass.d + 80}`).join('')}"/>`
    + `<rect class="fg-thin" x="0" y="0" width="${carcass.w}" height="${carcass.d}"/>`
    + `<path class="fg-hidden" d="M${carcass.w / 2} 0V${carcass.d}"/>`
    + `<path class="fg-axis" d="M0 ${-leaf - 120}V${carcass.d + 60}M-480 0H${carcass.w + 200}"/>`
    + `<path class="fg-construct" d="${swingArc(maxAngle)}"/>`
    + `<path class="fg-construct" d="M-480 ${n(quarter.edge.y)}H${carcass.w + 200}"/>`
    + `<path class="fg-construct" d="M0 0L${n(full.edge.x)} ${n(full.edge.y)}"/>`
    + `<path class="fg-travel" data-door-arc d="${swingArc(0)}"/>`
    + `<rect class="fg-leaf" x="${leaf}" y="${-thickness}" width="${leaf}" height="${thickness}"/>`
    + `<g data-door-leaf><rect class="fg-leaf is-moving" x="0" y="${-thickness}" width="${leaf}" height="${thickness}"/></g>`
    + `<circle class="fg-pivot" cx="0" cy="0" r="12"/>`
    + `<circle class="fg-marker" data-door-edge cx="${leaf}" cy="0" r="16"/>`
    + `<text class="fg-dim-text" x="${carcass.w + 190}" y="${n(quarter.edge.y) - 24}" text-anchor="end">${Math.round(quarter.into)} mm</text>`
    + `<text class="fg-dim-text" x="${n(full.edge.x) - 30}" y="${n(full.edge.y) - 30}" text-anchor="end">${maxAngle}°</text>`
    + `</svg>`;
}
