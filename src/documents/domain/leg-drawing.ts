import type { StudioContext } from '../../catalogue/domain/studio-context';
import { onFurnitureLegs } from '../../furniture/domain/stand-choice';
import { FURNITURE_LEG_ENTRY, legForm } from '../../catalogue/domain/hardware/furniture-legs-hardware';
import { frameSilhouette, LEG_FORMS, legSilhouette, type LegShape } from '../../catalogue/domain/hardware/leg-shapes';
import { hardwareVariantName, pieceVariant } from '../../catalogue/domain/hardware/piece-variants';
import { footHalf, legFeet, legPlaces, type StandingLeg } from '../../furniture/domain/make/leg-places';
import type { EditorDesign } from '../../design/domain/wardrobe/editor-design';
import { plinthOf } from '../../furniture/domain/wardrobe/plinth-values';
import { cabinetBoards } from '../../furniture/domain/boards/cabinet-boards';
import { type Item, type P, type Stroke } from '../../basics/domain/drawings/drawing';

/**
 * How the drawings show the legs a piece stands on in sight: the same profile, at the same places, as the 3D view and Make
 * (hardware/leg-shapes.ts, make/leg-places.ts). Centimetres from the piece's left face, floor and back.
 */
type To = (x: number, y: number) => P;
const placed = (studioCtx: StudioContext, design: EditorDesign): StandingLeg[] => onFurnitureLegs(design) ? legPlaces(studioCtx, design, cabinetBoards(studioCtx, design)) : [];

/** How high a piece's own outline starts: over its legs where the floor shows under it, else the floor. */
export const outlineFrom = (design: EditorDesign): number => onFurnitureLegs(design) ? plinthOf(design) : 0;

const shapesOnce = (shapes: readonly (readonly [number, LegShape])[]) =>
  [...new Map(shapes.map(([at, shape]) => { const moved = shape.map(p => ({ x: p.x + at, y: p.y })); return [JSON.stringify(moved), moved] as const; })).values()];

/** The legs from one side: across the front (`x`), or from the back to the front (`z`). Those behind a leg are hidden by it. */
function seen(studioCtx: StudioContext, design: EditorDesign, axis: 'x' | 'z', to: To, stroke: Stroke): Item[] {
  const way = axis === 'x' ? 0 : 1;
  const shapes = shapesOnce(placed(studioCtx, design).flatMap(({ leg, ...at }) => (leg.frame ? frameSilhouette(LEG_FORMS[leg.form], leg.heightMm, way ? leg.frame.d : leg.frame.w, [...new Set(leg.frame.between.map(p => p[way]))])
    : legSilhouette(LEG_FORMS[leg.form], leg.heightMm, leg.lean[way])).map(shape => [at[axis], shape] as const)));
  return shapes.map((points): Item => ({ kind: 'line', stroke, closed: true, points: points.map(p => to(p.x, p.y)) }));
}
export const legsFromFront = (studioCtx: StudioContext, design: EditorDesign, to: To): Item[] => seen(studioCtx, design, 'x', to, 'outline');
/** From the side, their distance from the piece's back across. */
export const legsFromSide = (studioCtx: StudioContext, design: EditorDesign, to: To, stroke: Stroke = 'outline'): Item[] => seen(studioCtx, design, 'z', to, stroke);

/** Where they stand on the floor under the piece, hidden in a plan by the piece over them: each foot, and a frame's outline. */
export function legsFromAbove(studioCtx: StudioContext, design: EditorDesign, to: To): Item[] {
  const square = (x: number, z: number, w: number, d = w): Item => ({ kind: 'line', stroke: 'hidden', closed: true, points: [to(x - w, z - d), to(x + w, z - d), to(x + w, z + d), to(x - w, z + d)] });
  return placed(studioCtx, design).flatMap(({ x, z, leg }) => [...(leg.frame ? [square(x, z, leg.frame.w / 2, leg.frame.d / 2)] : []), ...legFeet(x, z, leg).map(([fx, fz]) => square(fx, fz, footHalf(leg.form)))]);
}

/** The legs in the words of a shop sheet: which, how tall, how many. */
export function legsNote(studioCtx: StudioContext, design: EditorDesign): string {
  const places = placed(studioCtx, design);
  if (!places.length) return '';
  const leg = pieceVariant(studioCtx, design, FURNITURE_LEG_ENTRY), mm = Math.round(plinthOf(design) * 10), name = hardwareVariantName(leg).toLowerCase();
  return `${legForm(leg).tubeMm ? `on a ${name}` : `on ${places.length} legs (${name})`} ${mm} mm high`;
}
