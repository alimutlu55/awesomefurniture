import type { StudioContext } from '../../../catalogue/domain/studio-context';
import { isWorktopFixture, type WorktopFixture } from '../../../design/domain/kitchen/kitchen-units';
import type { KitchenSpan } from '../../../furniture/domain/kitchen/kitchen-runs';
import type { LetInBody } from '../../../furniture/domain/placed-piece';
import { sectionOrigins, sectionWidths } from '../../../furniture/domain/wardrobe/shape/wardrobe-shape';
import { bodySeenFrom, hasBowl, openedFor, type WorktopCutout, worktopCutouts } from './worktop-cutouts';
import { type WorktopUnit, worktopsOf } from './on-worktop';

/**
 * What is let into a worktop is solid under it too: a sink's bowl and a hob's body hang into whatever stands below. This
 * is the one place that says what of them a piece has in it, as solids in that piece's own frame (fit/solid.ts), so the
 * piece is proved with them in it as with any part of its own (build/domain/fit/fit-proof.ts). Their size and place are
 * the cut-out's (worktop-cutouts.ts). Centimetres.
 */
type Hanging = ReadonlyMap<WorktopUnit['id'], readonly LetInBody[]>;

/** What each is called where a part of the piece stands in it. */
const NAMES: Readonly<Record<WorktopFixture, string>> = { sink: "Sink's bowl", hob: 'Hob' };

function bodyIn(unit: WorktopUnit, cut: WorktopCutout): LetInBody[] {
  const { w, d, h } = unit.state, surface = cut.of.y - (unit.y ?? 0), y0 = surface - cut.hangs, y1 = Math.min(surface, h);
  return y1 <= y0 ? [] : bodySeenFrom(unit, cut).filter(at => at.x1 > -w / 2 && at.x0 < w / 2 && at.z1 > -d / 2 && at.z0 < d / 2)
    .map(at => ({ name: NAMES[cut.of.kind], opens: openedFor(cut.of), x0: at.x0 + w / 2, x1: at.x1 + w / 2, y0, y1, z0: at.z0 + d / 2, z1: at.z1 + d / 2 }));
}

/** What hangs in each of these pieces through these cut-outs, by the piece's id; one with nothing in it has no entry. */
export function hangingIn(cuts: readonly WorktopCutout[], units: readonly WorktopUnit[]): Hanging {
  const found = new Map<WorktopUnit['id'], readonly LetInBody[]>();
  for (const unit of cuts.length ? units : []) {
    const bodies = isWorktopFixture(unit.state) ? [] : cuts.filter(cut => cut.top.units.includes(unit.id)).flatMap(cut => bodyIn(unit, cut));
    if (bodies.length) found.set(unit.id, bodies);
  }
  return found;
}
/** What hangs in each of these pieces from the worktops over them. */
export const letInBodies = (studioCtx: StudioContext, tops: readonly KitchenSpan[], units: readonly WorktopUnit[]): Hanging => hangingIn(worktopCutouts(studioCtx, tops, units), units);
/** The sinks' bowls that hang in `into`, of all these pieces: ones let into the worktops over them, or built into them. */
export const bowlsIn = (studioCtx: StudioContext, units: readonly WorktopUnit[], into = units): Hanging =>
  hangingIn(worktopCutouts(studioCtx, worktopsOf(studioCtx, units), units).filter(cut => hasBowl(cut.of)), into);
/** Those of the bodies in a piece that hang in its bay `bay`. */
export function bodiesInBay(studioCtx: StudioContext, state: WorktopUnit['state'], bay: number, bodies: readonly LetInBody[] = []): readonly LetInBody[] {
  const from = sectionOrigins(studioCtx, state)[bay]!, to = from + sectionWidths(studioCtx, state)[bay]!;
  return bodies.filter(({ x0, x1 }) => x1 > from && x0 < to);
}
/** Whether a sink's bowl hangs in bay `bay` of this piece. */
export const holdsBowl = (studioCtx: StudioContext, units: readonly WorktopUnit[], unit: WorktopUnit, bay: number): boolean =>
  bodiesInBay(studioCtx, unit.state, bay, bowlsIn(studioCtx, units, [unit]).get(unit.id)).length > 0;
