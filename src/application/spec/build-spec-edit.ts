import type { SpecEdit } from '../../domain/spec/design-spec';
import { pieceOf } from '../../domain/pieces/pieces';
import { roomHeight } from '../../domain/studio/studio';
import type { RoomBuild } from './build-spec-room';
import { placePose, standAt, standOnWall } from './build-spec-kitchen';
import { runSpecSteps, type StepOffer } from './spec-steps';

/**
 * Changes to pieces a design already has (`edit`), each by its number in the report: a new size (Size), a new place
 * against a wall (as a person moves it there), steps (what a
 * person does to it with its tools), or the piece taken out (Remove). Run by the editor's own commands, so each is
 * refused where the editor refuses it. Removals come last, highest number first, so the numbers a spec gives stay the
 * ones the report listed.
 */
const AXES = [['width', 'w'], ['height', 'h'], ['depth', 'd']] as const;

export function buildEdits(build: RoomBuild, edits: readonly SpecEdit[] | undefined, offer: StepOffer): void {
  const { scene, commands, problems } = build, pieces = [...scene.wardrobes];
  edits?.forEach((e, k) => {
    const path = `edit[${k}]`, cabinet = pieces[e.piece - 1];
    if (!cabinet) {
      return problems.push({ path: path + '.piece', message: pieces.length ? `The design has no piece ${e.piece}; its pieces are 1 to ${pieces.length}, as the report lists them.` : 'The design has no piece to change yet.' });
    }
    if (e.remove) return;
    for (const [name, key] of AXES) {
      const value = e[name];
      if (value === undefined || cabinet.state[key] === value) continue;
      build.listen();
      commands.setCabinetSize(key, value, false, cabinet);
      if (cabinet.state[key] !== value) {
        const range = pieceOf(offer.studioCtx, cabinet).limits()[name], outside = range && (value < range[0]! || value > range[1]!);
        // The size command stops under a ceiling without a word (a dragged edge just stops): the room's height is the reason.
        const ceiling = name === 'height' && scene.studio && value > cabinet.state.h ? ` The ceiling is in the way: the room is ${roomHeight(scene.studio)} cm high.` : '';
        return problems.push({ path: `${path}.${name}`, message: outside ? `Its ${name} is ${range[0]}–${range[1]} cm.` : build.heard() ?? `It cannot be ${value} cm in ${name} there.${ceiling}` });
      }
    }
    if (e.against !== undefined || e.from !== undefined) {
      const wall = scene.studio?.walls.find(w => w.id === 'w' + e.against);
      if (!wall) return problems.push({ path: path + '.against', message: e.against === undefined ? '"from" is measured along a wall: give "against" with it.' : `The room has no wall ${e.against}.` });
      const refused = standOnWall(build, cabinet, wall.id, e.from, e.side);
      if (refused) return problems.push({ path: e.from !== undefined ? path + '.from' : path + '.against', message: `It does not fit there on wall ${e.against}: ${refused}` });
    }
    if (e.place) {
      // Anywhere on the floor, turned any way, as a person drags and turns it there.
      if (e.against !== undefined || e.from !== undefined) return problems.push({ path: path + '.place', message: 'A piece stands either against a wall or at a place: give one.' });
      const refused = standAt(build, cabinet, placePose(e.place));
      if (refused) return problems.push({ path: path + '.place', message: `It does not fit there: ${refused}` });
    }
    if (e.steps?.length) problems.push(...runSpecSteps(cabinet.state, e.steps, offer, path + '.steps', { scene, cabinet, commands, heard: build.heard, listen: build.listen }));
  });
  if (problems.length) return;
  for (const e of [...(edits ?? [])].filter(x => x.remove).sort((a, b) => b.piece - a.piece)) {
    const cabinet = pieces[e.piece - 1];
    if (cabinet) commands.removeCabinet(cabinet.id);
  }
}
