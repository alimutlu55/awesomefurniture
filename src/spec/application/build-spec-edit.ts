import type { SpecEdit } from '../domain/design-spec';
import { isWorktopFixture, kitchenUnit } from '../../design/domain/kitchen/kitchen-units';
import type { EditorCabinet, EditorScene } from '../../editing/application/projects/editor-scene';
import { samePlace } from '../../layout/application/projects/hood-following';
import { createWorktopSettling, worktopSettled } from '../../layout/application/projects/worktop-settling';
import type { RoomBuild } from './build-spec-room';
import { createPiecePlacing } from './place-piece';
import { runSpecSteps, type StepOffer } from './spec-steps';
import { wallId } from './spec-walls';

/**
 * Changes to pieces a design already has (`edit`), each by its number in the report: a new size, a new place, how high it
 * hangs (place-piece.ts), steps (what a person does to it with its tools), or the piece taken out (Remove). Run by the
 * editor's own commands, so each is refused where the editor refuses it. They are one change: what is taken out is gone
 * first and what goes somewhere else is lifted before anything is set down, so a row moves along whichever piece is named
 * first. The numbers a spec gives stay the ones the report listed. A sink or hob is changed after everything else, the
 * cabinets this change adds too (`onWorktops`): it goes with its worktop first (projects/worktop-settling.ts), and its new
 * place is held to the kitchen as it then stands. The hood over a hob goes along each time, unless this change gives the
 * hood a place of its own.
 */
export function buildEdits(build: RoomBuild, edits: readonly SpecEdit[] | undefined, offer: StepOffer, before: EditorScene | null): { readonly onWorktops: () => void } {
  const { scene, commands, problems, roomUnder } = build, pieces = [...scene.wardrobes], none = { onWorktops: () => {} };
  const { placePiece } = createPiecePlacing({ studioCtx: offer.studioCtx }), { settleOnWorktops } = createWorktopSettling({ studioCtx: offer.studioCtx, roomUnder });
  const stood = new Map(pieces.map(({ id, x, y, z, angle }) => [id, { x, y, z, angle }])), lifted = new Set<EditorCabinet>(), gone = new Set((edits ?? []).filter(e => e.remove).map(e => pieces[e.piece - 1]!));
  for (const [k, e] of (edits ?? []).entries()) {
    const path = `edit[${k}]`, cabinet = pieces[e.piece - 1];
    if (!cabinet) {
      problems.push({ path: path + '.piece', message: pieces.length ? `The design has no piece ${e.piece}; its pieces are 1 to ${pieces.length}, as the report lists them.` : 'The design has no piece to change yet.' });
    } else if (!e.remove && gone.has(cabinet)) {
      problems.push({ path, message: `Piece ${e.piece} is taken out by this change.` });
    } else if (!e.remove && e.from !== undefined && e.against === undefined) {
      problems.push({ path: path + '.against', message: '"from" is measured along a wall: give "against" with it.' });
    } else if (!e.remove && e.against !== undefined && !scene.studio?.walls.some(w => w.id === wallId(e.against!))) {
      problems.push({ path: path + '.against', message: `The room has no wall ${e.against}.` });
    } else if (!e.remove && e.place && e.against !== undefined) {
      problems.push({ path: path + '.place', message: 'A piece stands either against a wall or at a place: give one.' });
    } else if (e.remove || e.place || e.against !== undefined) lifted.add(cabinet);
  }
  if (problems.length) return none;
  /** The pieces asked to change, one by one: what is in `lifted` is out of the room until its turn, then stands at its own
   * number among `all` again. What a step brings with it (a cabinet under a sink) stays. */
  const change = (which: (cabinet: EditorCabinet) => boolean, all: readonly EditorCabinet[]) => {
    scene.wardrobes = scene.wardrobes.filter(c => !lifted.has(c));
    edits?.forEach((e, k) => {
      const path = `edit[${k}]`, cabinet = pieces[e.piece - 1]!, after = new Set(all.slice(all.indexOf(cabinet) + 1));
      if (e.remove || !which(cabinet)) return;
      if (!all.includes(cabinet)) return problems.push({ path: path + '.piece', message: `The ${kitchenUnit(cabinet.state.unit).name.toLowerCase()} went with its worktop: add one again on another.` });
      if (lifted.delete(cabinet)) {
        const at = scene.wardrobes.findIndex(c => after.has(c));
        scene.wardrobes.splice(at < 0 ? scene.wardrobes.length : at, 0, cabinet);
      }
      const wrong = placePiece(build, cabinet, e, path, { its: 'Its', it: 'It' });
      if (wrong) return problems.push(wrong);
      if (e.steps?.length) problems.push(...runSpecSteps(cabinet.state, e.steps, offer, path + '.steps', { scene, cabinet, commands, heard: build.heard, listen: build.listen }));
    });
  };
  const onTop = (c: EditorCabinet) => isWorktopFixture(c.state), placed = [...lifted].filter(c => onTop(c) && !gone.has(c));
  for (const cabinet of gone) commands.removeCabinet(cabinet.id);
  change(c => !onTop(c), pieces);
  if (problems.length) return none;
  /** Those this change itself put elsewhere: they stay where it says. */
  const own = pieces.filter(c => !gone.has(c) && !samePlace(stood.get(c.id)!, c));
  // What stood on a cabinet that was changed goes along with it, as in the editor; one given a place waits where it was.
  scene.wardrobes = [...pieces.filter(c => !gone.has(c)), ...scene.wardrobes.filter(c => !pieces.includes(c))];
  for (const one of settleOnWorktops(before, scene, placed)) {
    const said = worktopSettled(one), piece = one.how === 'removed' ? scene.wardrobes[0] : one.piece;
    if (said && piece) build.notes.push({ piece, said });
  }
  return { onWorktops() {
    const was = placed.length ? structuredClone(scene) : null;
    for (const c of placed) lifted.add(c);
    change(onTop, [...scene.wardrobes]);
    settleOnWorktops(was, scene, [...own, ...placed]);
  } };
}
