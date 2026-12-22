import { isCabinetPiece } from '../../domain/make/board-values';
import { offeredPieceStyles, type PieceStyle } from '../../domain/furniture/piece-styles';
import { createStyleChanges, styleNoteText } from '../commands/style-changes';
import type { SpecStepDef, StepOffer } from './spec-step-types';
import type { EditorState } from '../projects/editor-scene';

const past = (mm: number, what: string) => mm > 0 ? `${mm} mm past ${what}` : `level with ${what}`;
/** Everything a style sets, in the ids and measures the steps for each part take. */
export function styleSays({ carcass, fronts, frontStyle, overlay, handle, accessories, drawers, legs, top }: PieceStyle): string {
  return `Carcass and top ${carcass}; fronts ${fronts}, style ${frontStyle}, overlay ${overlay}; handle ${handle.kind}${handle.sizeMm ? ` ${handle.sizeMm} mm` : ''}, ${handle.finish}; fittings ${accessories}; `
    + `drawer fronts ${drawers}; legs ${legs.product}, ${legs.heightMm / 10} cm${legs.finish ? `, ${legs.finish}` : ''}; `
    + `top ${top.thicknessMm === null ? 'as thick as the sides' : `${top.thicknessMm} mm`}, ${past(top.frontMm, 'the fronts')}, ${past(top.sideMm, 'the sides')}, ${top.edge} edge.`;
}
const stylesFor = (design: EditorState, offer: StepOffer) => createStyleChanges({ studioCtx: offer.studioCtx }).stylesFor(design);

/** A finished style on one piece, as the cards at the head of Finish put it on (style-commands.ts). What the piece takes
 * otherwise, or not at all, is told with the change. */
export const STYLE_STEP: SpecStepDef = {
  key: 'style', sets: true, does: 'Puts the piece in a finished style, as Finish\'s Style cards do: its boards, fronts, handles, drawer fronts, legs and top at once. '
    + 'Its size and what is in it stay; what it cannot take is fitted or left, and said in the answer.',
  fields: { style: { is: 'choice', what: 'Which style', topic: 'styles', of: (design, offer) => stylesFor(design, offer).map(style => style.key),
    notes: (design, offer) => Object.fromEntries(stylesFor(design, offer).map(style => [style.key, styleSays(style)])) } },
  tools: ['piece:fronts'], room: true, offeredOn: isCabinetPiece,
  applies: (design, offer) => !isCabinetPiece(design) ? 'Only a wardrobe or a storage piece takes a finished style.' : offeredPieceStyles(offer.studioCtx).length > 0 || 'No finished style is offered here.',
  run: ({ piece, value }) => {
    for (const { notes } of piece!.commands.setPieceStyle([piece!.cabinet.id], String(value.style))) {
      if (notes.length) piece!.tell?.(`Style "${value.style}": ${notes.map(styleNoteText).join(' ')}`);
    }
  },
};
