import type { EditorCabinet, EditorScene } from '../projects/editor-scene';
import { createMisfit } from '../projects/misfit';
import type { SpecProblem } from '../../domain/spec/design-spec';
import { requireStudioCtx, type StudioContext } from '../../domain/catalog/studio-context';
import { createWardrobeGeometry } from '../../domain/geometry/wardrobe-geometry.js';
import { cornerCabinetWidths } from '../../domain/kitchen/corner-widths';
import { DOOR_LIMITS, autoLeafCount, cabinetDoors, doorFit } from '../../domain/wardrobe/door-layout';
import { leafKey } from '../../domain/wardrobe/front-styles';

/**
 * Doors where two rows of a spec meet: the row on the next wall stands in front of part of a cabinet, so its door is over
 * the rest of it, one leaf, hung on the side away from the corner. Hung on the corner's side it would open into that row.
 * Only a door nobody gave a side: one hung there on purpose is refused, with what to do (`misfitProblem`).
 */
export function createSpecCornerDoors({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createSpecCornerDoors');

  /** The cabinet's hinged doors that a row round the corner covers at one end: the side each opens from, where the cover
   * ends, from the corner, how much of the door's opening it leaves, and whether one leaf closes that. */
  function coveredDoors(cabinet: EditorCabinet, scene: EditorScene) {
    const design = cabinet.state, face = cornerCabinetWidths(studioCtx, cabinet, scene.wardrobes);
    if (design.doors === 'none' || !face.some(s => s.covered)) return [];
    const rules = createWardrobeGeometry(studioCtx, () => design), leaves = design.fronts?.leaves ?? {}, joint = doorFit(studioCtx, design).reveal;
    return cabinetDoors(studioCtx, design, rules.widths()).flatMap(door => {
      const key = leafKey(door.bay, door.row), own = leaves[key], free = face.find(s => !s.covered && !s.strip && s.to > door.x0 && s.from < door.x1);
      const left = !!free && free.from > door.x0, right = !!free && free.to < door.x1;
      if (!door.of || own?.type && own.type !== 'hinged' || left === right) return [];
      const open = Math.min(free!.to, door.x1) - Math.max(free!.from, door.x0), away = left ? 'right' as const : 'left' as const;
      return [{ key, away, to: left ? free!.from : design.w - free!.to, open, one: autoLeafCount(open - joint, joint) === 1, set: own?.hinge ?? (design.doorHang || undefined) }];
    });
  }

  /** Turns the doors that nobody gave a side and one leaf closes, on the pieces that are new, changed or newly covered. */
  function hangAwayFromCorners(before: EditorScene | null, scene: EditorScene): void {
    const old = new Map(before?.wardrobes.map(c => [c.id, c]) ?? []);
    for (const cabinet of scene.wardrobes) {
      const was = old.get(cabinet.id), doors = coveredDoors(cabinet, scene).filter(d => !d.set && d.one);
      if (!doors.length || was && JSON.stringify([was.state.fronts, coveredDoors(was, before!)]) === JSON.stringify([cabinet.state.fronts, coveredDoors(cabinet, scene)])) continue;
      const leaves = { ...cabinet.state.fronts?.leaves };
      for (const { key, away } of doors) leaves[key] = { ...leaves[key], leaves: 1, hinge: away };
      cabinet.state.fronts = { ...cabinet.state.fronts, leaves };
    }
  }

  /** The first piece that would not work as built, said with what to do about it: of a door the corner stops, what does. */
  function misfitProblem(before: EditorScene | null, scene: EditorScene): SpecProblem | null {
    const misfit = createMisfit({ studioCtx }).newMisfit(before, scene);
    if (!misfit) return null;
    const { piece, what } = misfit, doors = coveredDoors(piece, scene), door = doors.find(d => !d.one) ?? doors.find(d => d.open < LEAST_DOOR) ?? doors.find(d => d.set && d.set !== d.away);
    return { path: '', message: `${piece.name} would not work that way: ${what}. ${door ? wayOut(door) : 'Change its size or what is in it.'}` };
  }
  return { hangAwayFromCorners, misfitProblem };
}

/** A door narrower than this, cm, is no way into a corner: its cabinet is better one bay, or wider. */
const LEAST_DOOR = 10;
const cm = (v: number) => Math.round(v * 10) / 10 + ' cm';
/** What works for a door the corner stops: two bays, one bay, or the other side. */
function wayOut({ to, open, one, away }: { readonly to: number; readonly open: number; readonly one: boolean; readonly away: string }): string {
  const covers = `The row on the next wall covers it to ${cm(to)}`;
  if (!one) return `${covers} and leaves ${cm(Math.round(open))}, more than one door (${cm(DOOR_LIMITS.width)}): make it two bays, or no wider than ${cm(to + DOOR_LIMITS.width)}.`;
  if (open < LEAST_DOOR) return `${covers} and leaves ${cm(Math.round(open))} of that door: make it one bay, or wider.`;
  return `${covers}: hang its door away from the corner, one leaf (door-leaves 1, door-hang ${away}).`;
}
