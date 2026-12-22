import type { SpecEdit } from '../../domain/spec/design-spec';
import type { EditorCabinet } from '../projects/editor-scene';
import type { RoomBuild } from './build-spec-room';
import { createPiecePlacing } from './place-piece';
import { runSpecSteps, type StepOffer } from './spec-steps';

/**
 * Changes to pieces a design already has (`edit`), each by its number in the report: a new size, a new place, how high it
 * hangs (place-piece.ts), steps (what a person does to it with its tools), or the piece taken out (Remove). Run by the
 * editor's own commands, so each is refused where the editor refuses it. They are one change: what is taken out is gone
 * first and what goes somewhere else is lifted before anything is set down, so a row moves along whichever piece is named
 * first. The numbers a spec gives stay the ones the report listed.
 */
export function buildEdits(build: RoomBuild, edits: readonly SpecEdit[] | undefined, offer: StepOffer): void {
  const { scene, commands, problems } = build, pieces = [...scene.wardrobes], { placePiece } = createPiecePlacing({ studioCtx: offer.studioCtx });
  const lifted = new Set<EditorCabinet>(), gone = new Set((edits ?? []).filter(e => e.remove).map(e => pieces[e.piece - 1]!));
  const stand = () => { scene.wardrobes = pieces.filter(c => !lifted.has(c)); };
  for (const [k, e] of (edits ?? []).entries()) {
    const path = `edit[${k}]`, cabinet = pieces[e.piece - 1];
    if (!cabinet) {
      problems.push({ path: path + '.piece', message: pieces.length ? `The design has no piece ${e.piece}; its pieces are 1 to ${pieces.length}, as the report lists them.` : 'The design has no piece to change yet.' });
    } else if (!e.remove && gone.has(cabinet)) {
      problems.push({ path, message: `Piece ${e.piece} is taken out by this change.` });
    } else if (!e.remove && e.from !== undefined && e.against === undefined) {
      problems.push({ path: path + '.against', message: '"from" is measured along a wall: give "against" with it.' });
    } else if (!e.remove && e.against !== undefined && !scene.studio?.walls.some(w => w.id === 'w' + e.against)) {
      problems.push({ path: path + '.against', message: `The room has no wall ${e.against}.` });
    } else if (!e.remove && e.place && e.against !== undefined) {
      problems.push({ path: path + '.place', message: 'A piece stands either against a wall or at a place: give one.' });
    } else if (e.remove || e.place || e.against !== undefined) lifted.add(cabinet);
  }
  if (problems.length) return;
  for (const cabinet of gone) commands.removeCabinet(cabinet.id);
  stand();
  edits?.forEach((e, k) => {
    const path = `edit[${k}]`, cabinet = pieces[e.piece - 1]!;
    if (e.remove) return;
    lifted.delete(cabinet);
    stand();
    const wrong = placePiece(build, cabinet, e, path, { its: 'Its', it: 'It' });
    if (wrong) return problems.push(wrong);
    if (e.steps?.length) problems.push(...runSpecSteps(cabinet.state, e.steps, offer, path + '.steps', { scene, cabinet, commands }));
  });
}
