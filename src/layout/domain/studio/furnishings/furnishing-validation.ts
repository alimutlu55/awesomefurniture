/**
 * Why a furnishing cannot be where it is, worded as what to do about it. The same rules hold for adding, dragging,
 * turning, typing a size and every wall edit: a bed never stands in a wall, a pillar, a doorway, a toilet or another bed.
 * A rug lies under things, so only the walls stop it. Wardrobes are checked by the commands, which know them. Centimetres.
 */
import type { Studio, StudioFurnishing } from '../../../../design/domain/studio/studio';
import { FURNISHING_FINISHES, furnishingKind, furnishingType } from '../../../../design/domain/studio/furnishings/furnishing-kinds';
import { fixturePiece, furnishingPiece } from '../../pieces/pieces';

import type { StudioContext } from '../../../../catalogue/domain/studio-context';
const EPS = .01;
export const furnishingNoun = (f: Pick<StudioFurnishing, 'kind'>) => furnishingKind(f.kind)?.name.toLowerCase() ?? 'furnishing';

/** What is wrong with one furnishing on its own. */
export function furnishingProblems(f: StudioFurnishing): string[] {
  const kind = furnishingKind(f.kind), type = furnishingType(f.kind, f.type);
  if (!kind || !type) return ['Choose a piece of furniture from the catalogue.'];
  const name = furnishingNoun(f), out: string[] = [];
  for (const key of ['width', 'depth', 'height'] as const) {
    const [min, max] = type.limits[key], v = f[key];
    if (!Number.isFinite(v) || v < min - EPS || v > max + EPS) out.push(`The ${name}'s ${kind.labels[key].toLowerCase()} must be ${min}–${max} cm.`);
  }
  if (![f.x, f.z, f.angle].every(Number.isFinite)) out.push(`Place the ${name} on the floor again.`);
  for (const group of ['fabric', 'wood'] as const) {
    const id = f[group];
    if (id !== undefined && (!(kind.finishes as readonly string[]).includes(group) || !FURNISHING_FINISHES[group].some(x => x.id === id))) out.push(`Choose a ${name} finish from the list.`);
  }
  return out;
}

/** Check floor pieces against the room and each other, and each fixture against the furnishings. */
export function furnishingClashes(studioCtx: StudioContext, studio: Studio): string[] {
  const furnishings = (studio.furnishings ?? []).map(f => furnishingPiece(studioCtx, f));
  const room = { studio, bodies: furnishings.map(piece => piece.body(studio)) };
  return [...furnishings.flatMap(piece => piece.clashes(room)), ...(studio.fixtures ?? []).flatMap(f => fixturePiece(studioCtx, f).meets(room))];
}
