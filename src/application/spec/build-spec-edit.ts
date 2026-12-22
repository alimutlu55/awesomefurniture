import type { SpecEdit } from '../../domain/spec/design-spec';
import { pieceOf } from '../../domain/pieces/pieces';
import { roomHeight } from '../../domain/studio/studio';
import type { RoomBuild } from './build-spec-room';
import { placePose, standAt, standOnWall } from './build-spec-kitchen';
import { runSpecSteps, type StepOffer } from './spec-steps';
import { createSpecWorktop } from './build-spec-worktop';
import type { EditorScene } from '../projects/editor-scene';
import { samePlace } from '../projects/hood-following';
import { createWorktopSettling, worktopSettled } from '../projects/worktop-settling';
import { isWorktopFixture, kitchenUnit } from '../../domain/kitchen/kitchen-units';

/**
 * Changes to pieces a design already has (`edit`), each by its number in the report: a new size (Size), a new place
 * against a wall (as a person moves it there), steps (what a
 * person does to it with its tools), or the piece taken out (Remove). Run by the editor's own commands, so each is
 * refused where the editor refuses it. Removals come last, highest number first, so the numbers a spec gives stay the
 * ones the report listed. A sink or hob is changed after everything else: it goes with its worktop first
 * (projects/worktop-settling.ts), and its new place is held to the kitchen as it then stands (build-spec-worktop.ts). The
 * hood over a hob goes along each time, unless its own change gives it another place.
 */
const AXES = [['width', 'w'], ['height', 'h'], ['depth', 'd']] as const;

export function buildEdits(build: RoomBuild, edits: readonly SpecEdit[] | undefined, offer: StepOffer, before: EditorScene | null): { readonly onWorktops: () => void } {
  const { scene, commands, problems } = build, pieces = [...scene.wardrobes], none = { onWorktops: () => {} };
  const { standOnWorktop } = createSpecWorktop({ studioCtx: offer.studioCtx }), { settleOnWorktops } = createWorktopSettling({ studioCtx: offer.studioCtx });
  const change = (e: SpecEdit, k: number) => {
    const path = `edit[${k}]`, cabinet = pieces[e.piece - 1];
    if (!cabinet) {
      return problems.push({ path: path + '.piece', message: pieces.length ? `The design has no piece ${e.piece}; its pieces are 1 to ${pieces.length}, as the report lists them.` : 'The design has no piece to change yet.' });
    }
    if (e.remove) return;
    const onTop = isWorktopFixture(cabinet.state), noun = onTop ? kitchenUnit(cabinet.state.unit).name.toLowerCase() : '';
    if (!scene.wardrobes.includes(cabinet)) return problems.push({ path: path + '.piece', message: `The ${noun} went with its worktop: add one again on another.` });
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
      if (onTop) {
        const off = standOnWorktop(build, cabinet, { wall: { id: wall.id, number: e.against!, from: e.from, side: e.side } });
        if (off) return problems.push({ path: `${path}.${off.field}`, message: off.message });
      }
      const refused = onTop ? null : standOnWall(build, cabinet, wall.id, e.from, e.side);
      if (refused) return problems.push({ path: e.from !== undefined ? path + '.from' : path + '.against', message: `It does not fit there on wall ${e.against}: ${refused}` });
    }
    if (e.place) {
      // Anywhere on the floor, turned any way, as a person drags and turns it there.
      if (e.against !== undefined || e.from !== undefined) return problems.push({ path: path + '.place', message: 'A piece stands either against a wall or at a place: give one.' });
      const refused = onTop ? standOnWorktop(build, cabinet, { place: e.place })?.message : standAt(build, cabinet, placePose(e.place));
      if (refused && onTop) return problems.push({ path: path + '.place', message: refused });
      if (refused) return problems.push({ path: path + '.place', message: `It does not fit there: ${refused}` });
    }
    if (e.steps?.length) problems.push(...runSpecSteps(cabinet.state, e.steps, offer, path + '.steps', { scene, cabinet, commands }));
  };
  const all = edits ?? [], placed = (e: SpecEdit) => e.against !== undefined || e.from !== undefined || !!e.place;
  const fixtures = all.filter(e => { const piece = pieces[e.piece - 1]; return !!piece && isWorktopFixture(piece.state); });
  const stood = new Map(scene.wardrobes.map(({ id, x, y, z, angle }) => [id, { x, y, z, angle }]));
  all.forEach((e, k) => { if (!fixtures.includes(e)) change(e, k); });
  /** Those a change itself put elsewhere: they stay where it says. */
  const own = scene.wardrobes.filter(piece => { const was = stood.get(piece.id); return was && !samePlace(was, piece); });
  if (problems.length) return none;
  for (const e of [...(edits ?? [])].filter(x => x.remove).sort((a, b) => b.piece - a.piece)) {
    const cabinet = pieces[e.piece - 1];
    if (cabinet) commands.removeCabinet(cabinet.id);
  }
  // What stood on a cabinet that was changed goes along with it, as in the editor.
  const later = fixtures.filter(e => !e.remove && placed(e)).map(e => pieces[e.piece - 1]!);
  for (const one of settleOnWorktops(before, scene, later)) {
    const said = worktopSettled(one), piece = one.how === 'removed' ? scene.wardrobes[0] : one.piece;
    if (said && piece) build.notes.push({ piece, said });
  }
  return { onWorktops() {
    const was = structuredClone(scene);
    fixtures.forEach(e => change(e, all.indexOf(e)));
    if (fixtures.length) settleOnWorktops(was, scene, own);
  } };
}
