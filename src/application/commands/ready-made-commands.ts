import { buildFromSpec, buildRoom, type SpecOffer } from '../spec/build-from-spec';
import { setFootprints, type SetFootprint } from '../spec/build-spec-sets';
import { DESIGN_SPEC_VERSION, type SpecSet } from '../../domain/spec/design-spec';
import type { ProjectDocument } from '../../domain/project/project';
import type { EditorScene } from '../projects/editor-scene';
import { projectToScene } from '../projects/editor-mapper';
import { coveredOpenings } from '../../domain/studio/opening-cover';

/**
 * Ready-made furniture and rooms in the editor (the `furniture-sets` and `room-templates` collections): a set added to
 * the design shown, built by the design spec's own commands on a copy, so the editor puts the result in as one undo
 * step; and what each looks like from above, laid out without building anything, for its card.
 */

/** Where a set is tried in the design shown, in order: against each wall of its room from the wall's left end; with no
 * room, on the open floor beside what stands there. */
export function setPlacements(scene: EditorScene, set: string): readonly SpecSet[] {
  const walls = scene.studio?.walls.length ?? 0;
  return walls ? Array.from({ length: walls }, (_, k) => ({ set, against: k + 1, from: 0 })) : [{ set }];
}

export type ReadyMade = { readonly ok: true; readonly project: ProjectDocument; readonly wall?: number | undefined; readonly covers?: string | undefined }
  | { readonly ok: false; readonly message: string };

/** What of the room's doors and windows the set's new pieces cover in `built` ('' for none). */
function covers(before: EditorScene, built: ProjectDocument): string {
  const after = projectToScene(built), studio = after?.studio;
  if (!after || !studio) return '';
  const old = new Set(before.wardrobes.map(piece => piece.id));
  const added = after.wardrobes.filter(piece => !old.has(piece.id))
    .map(({ x, y, z, angle, state }) => ({ x, y, z, angle, w: state.w, h: state.h, d: state.d }));
  const kinds = [...new Set(coveredOpenings(studio, added).map(opening => opening.kind))];
  return kinds.join(' and ');
}

/** The design shown with `set` added at the first place it fits (`setPlacements`) and leaves every door and window clear;
 * where every place it fits covers one, the first of them, saying what it covers; or why it fits nowhere. */
export function addFurnitureSet(scene: EditorScene, set: string, offer: SpecOffer): ReadyMade {
  const entry = offer.furnitureSets.find(candidate => candidate.id === set);
  if (!entry) return { ok: false, message: 'This ready-made furniture is not offered here.' };
  let last = '', covering: Extract<ReadyMade, { ok: true }> | undefined;
  for (const placement of setPlacements(scene, set)) {
    const built = buildFromSpec({ specVersion: DESIGN_SPEC_VERSION, sets: [placement] }, 'ready-made', { offer, onto: scene });
    if (!built.ok) { last = built.problems[0]?.message ?? last; continue; }
    const covered = scene.studio ? covers(scene, built.project) : '';
    if (!covered) return { ok: true, project: built.project, wall: placement.against };
    covering ??= { ok: true, project: built.project, wall: placement.against, covers: covered };
  }
  if (covering) return covering;
  return { ok: false, message: `${entry.label} does not fit ${scene.studio ? 'along any wall of this room' : 'here'}${last ? ': ' + last : '.'}` };
}

/** A ready-made set or room seen from above: the room's corners (none for a set alone) and each piece's footprint. */
export interface ReadyPlan {
  readonly outline: readonly { readonly x: number; readonly z: number }[] | null;
  readonly pieces: readonly SetFootprint[];
}

/** A set on its own, laid out on the open floor. */
export function setPlan(set: string, offer: SpecOffer): ReadyPlan | null {
  const pieces = setFootprints({ wardrobes: [], activeWardrobe: 0, nextWardrobeId: 1 }, { set }, offer);
  return pieces ? { outline: null, pieces } : null;
}

/** A ready-made room: its walls and its sets where it stands them (its loose furniture is placed only when it is built). */
export function roomPlan(room: string, offer: SpecOffer): ReadyPlan | null {
  const template = offer.roomTemplates.find(entry => entry.id === room)?.item;
  const studio = template ? buildRoom(template.spec, []) : null;
  if (!template || !studio) return null;
  const scene: EditorScene = { wardrobes: [], activeWardrobe: 0, nextWardrobeId: 1, studio };
  const pieces = (template.spec.sets ?? []).flatMap(placement => setFootprints(scene, placement, offer) ?? []);
  return { outline: studio.corners.map(({ x, z }) => ({ x, z })), pieces };
}
