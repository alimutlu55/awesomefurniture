import { readyMadeOffer } from '../../domain/ready-made-offer';
import { unitAxes } from '../../../basics/domain/geometry/turned';
import { buildFromSpec, type SpecBuild } from '../../../spec/application/build-from-spec';
import type { SpecOffer } from '../../../spec/application/spec-offer';
import { buildRoom } from '../../../spec/application/build-spec-plan';
import { setFootprints, type SetFootprint } from '../../../spec/application/build-spec-sets';
import { DESIGN_SPEC_VERSION, type DesignSpec, type SpecSet } from '../../../spec/domain/design-spec';
import { boundedRoomPolygons, insideFloor } from '../../../room/domain/room-polygons';
import type { ProjectDocument } from '../../../design/domain/project/project';
import type { EditorScene } from '../../../editing/application/projects/editor-scene';
import { createEditorMapper } from '../../../saving/application/editor-mapper';
import { coveredOpenings } from '../../../layout/domain/opening-cover';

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
function covers(offer: Pick<SpecOffer, 'studioCtx'>, before: EditorScene, built: ProjectDocument): string {
  const { studioCtx } = offer;
  const { projectToScene } = createEditorMapper({ studioCtx });
  const after = projectToScene(built), studio = after?.studio;
  if (!after || !studio) return '';
  const old = new Set(before.wardrobes.map(piece => piece.id));
  const added = after.wardrobes.filter(piece => !old.has(piece.id))
    .map(({ x, y, z, angle, state }) => ({ x, y, z, angle, w: state.w, h: state.h, d: state.d }));
  const kinds = [...new Set(coveredOpenings(studio, added).map(opening => opening.kind))];
  return kinds.join(' and ');
}

/** Builds a spec onto the design shown: in place by default; the editor passes one that builds in a worker, so Auto
 * design planning a set's wardrobes never holds the page (spec-worker-client.ts). */
export type SetBuilder = (spec: DesignSpec, onto: EditorScene) => SpecBuild | null | Promise<SpecBuild | null>;

/** The places of `setPlacements` where the set stands inside the room, read from its layout alone (nothing is built):
 * every piece's footprint, its end panels included, on the room's floor. A set longer than a wall at its starting sizes
 * is fitted to the wall (`fill`) where its pieces can narrow that far. With no room, the open floor. */
export function setCandidates(scene: EditorScene, set: string, offer: SpecOffer): readonly SpecSet[] {
  const floors = scene.studio ? boundedRoomPolygons(scene.studio) : [];
  const inside = (placement: SpecSet) => {
    const footprints = setFootprints(scene, placement, offer);
    if (!footprints) return false;
    return !floors.length || footprints.every(piece => {
      const { u, v } = unitAxes(piece.turn), inset = .5, [left, right] = piece.ends ?? [0, 0];
      const corners = [-1, 1].flatMap(s => [-1, 1].map(t => {
        const across = s * (piece.w / 2 + (s < 0 ? left : right) - inset), deep = t * (piece.d / 2 - inset);
        return { x: piece.x + u.x * across + v.x * deep, z: piece.z + u.z * across + v.z * deep };
      }));
      return floors.some(floor => corners.every(c => insideFloor(floor, c.x, c.z)));
    });
  };
  return setPlacements(scene, set).flatMap(placement => {
    if (inside(placement)) return [placement];
    const fitted = { ...placement, fill: true };
    return placement.against !== undefined && inside(fitted) ? [fitted] : [];
  });
}

/** The design shown with `set` added at the first place it fits (`setCandidates`, then built there) and leaves every door
 * and window clear; where every place it fits covers one, the first of them, saying what it covers; or why it fits
 * nowhere. Only the places its layout fits are built, one at a time, until one is clear. */
export async function addFurnitureSet(scene: EditorScene, set: string, offer: SpecOffer,
  build: SetBuilder = (spec, onto) => buildFromSpec(spec, 'ready-made', { offer, onto })): Promise<ReadyMade> {
  const entry = offer.furnitureSets.find(candidate => candidate.id === set);
  if (!entry) return { ok: false, message: 'This ready-made furniture is not offered here.' };
  let last = '', covering: Extract<ReadyMade, { ok: true }> | undefined;
  const candidates = setCandidates(scene, set, offer);
  for (const placement of candidates) {
    const built = await build({ specVersion: DESIGN_SPEC_VERSION, sets: [placement] }, scene);
    if (!built) { last = 'it could not be set out'; continue; }
    if (!built.ok) { last = built.problems[0]?.message ?? last; continue; }
    const covered = scene.studio ? covers(offer, scene, built.project) : '';
    if (!covered) return { ok: true, project: built.project, wall: placement.against };
    covering ??= { ok: true, project: built.project, wall: placement.against, covers: covered };
  }
  if (covering) return covering;
  const where = scene.studio ? 'along any wall of this room' : 'here';
  return { ok: false, message: `${entry.label} does not fit ${where}${last ? ': ' + last : candidates.length ? '.' : ': no wall is long enough for it.'}` };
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
  const template = readyMadeOffer(offer.studioCtx).roomTemplates.find(entry => entry.id === room)?.item;
  const studio = template ? buildRoom(offer, template.spec, []) : null;
  if (!template || !studio) return null;
  const scene: EditorScene = { wardrobes: [], activeWardrobe: 0, nextWardrobeId: 1, studio };
  const pieces = (template.spec.sets ?? []).flatMap(placement => setFootprints(scene, placement, offer) ?? []);
  return { outline: studio.corners.map(({ x, z }) => ({ x, z })), pieces };
}
