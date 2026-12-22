import { followedHeight, type HeightStep, kitchensOf, onFloor, storageStep, worktopOf, worktopStep } from '../../catalog/height-steps';
import { COMFORT, comfortRange, discomfort, statureOf } from '../../ergonomics/comfort';
import { type HeightFor, WORKING_HEIGHTS } from '../../ergonomics/working-heights';
import { piecePreset } from '../../furniture/piece-presets';
import { createWardrobeGeometry } from '../../geometry/wardrobe-geometry.js';
import { hangsOnWall } from '../../furniture/piece-stand';
import type { EditorDesign } from '../../wardrobe/editor-design';
import { wardrobePanelThickness } from '../../wardrobe/carcass';
import { fitting } from '../../wardrobe/fittings';
import { interiorFloorOf } from '../../wardrobe/carcass';
import { openFloorProblem, openFloorsProblem } from '../../wardrobe/open-floor-rules';
import { openFloorsOf, withOpenFloors } from '../../wardrobe/open-floor';
import type { BuiltPiece } from '../build-model';
import { cmText, type ComfortContext, type ComfortNote, type ComfortRule, forWhom, setHeight } from './comfort-context';
import { type Fix, showPiece } from './engine-rules';

/** What a person works or sits at: a worktop, a desk, a seat at a height that suits them, and room for the knees. */
const NAMES: Readonly<Record<HeightFor, string>> = { worktop: 'the worktop', desk: 'the desk', seat: 'the seat' };

/** What is said of one height, with the step that brings it as near as it goes; nothing where it is comfortable. */
function heightNote({ person }: ComfortContext, piece: BuiltPiece, what: HeightFor, height: number, step: HeightStep | null): ComfortNote[] {
  const side = discomfort(what, height, person, !step);
  if (!side) return [];
  const { most, best } = comfortRange(what, person), short = step && Math.abs(step.to - best) >= .05 ? ` ${cmText(step.to)} is as near as this one goes.` : '';
  const { piece: { id, mark } } = piece;
  return [{ piece, measured: height, ...side < 0 ? {} : { limit: most }, fixes: [...step ? [setHeight(id, step)] : [], showPiece(id)],
    title: `${mark}: ${NAMES[what]} at ${cmText(height)} is too ${side < 0 ? 'low' : 'high'} ${forWhom(person, statureOf(person))}.`,
    why: `${WORKING_HEIGHTS.find(rule => rule.key === what)!.reason} Best at ${cmText(best)}${person?.height === undefined ? ` for a person ${cmText(statureOf(person))} tall` : ''}.${short}` }];
}

const worktopHeight: ComfortRule = {
  key: 'worktop-height', measures: 'The top of each kitchen\'s worktop against the height that suits the person',
  evaluate: context => kitchensOf(context.input).flatMap(kitchen => {
    const { studioCtx, person, model } = context, now = worktopOf(studioCtx, kitchen), piece = now && model.pieces.find(built => built.piece.id === now.units[0]?.id);
    if (!now || !piece || !discomfort('worktop', now.top, person, false)) return [];
    return heightNote(context, piece, 'worktop', now.top, worktopStep(studioCtx, context.input, kitchen, comfortRange('worktop', person).best));
  }),
};

/** A desk's or a bench's height: a business's own preset with a height of its own stands as the business made it. */
const storageHeight = (what: HeightFor): ComfortRule => ({
  key: what + '-height', measures: `The height of each piece that is ${NAMES[what].replace('the', 'a')} against the height that suits the person`,
  evaluate: context => context.model.pieces.flatMap(piece => {
    const { studioCtx, person, input } = context, { design, id } = piece.piece, stands = input.pieces.find(p => p.id === id);
    if (!stands || followedHeight(studioCtx, design) !== what || !onFloor(piece.piece) || hangsOnWall(design) || !discomfort(what, design.h, person, false)) return [];
    return heightNote(context, piece, what, design.h, storageStep(studioCtx, input, stands, comfortRange(what, person).best));
  }),
});

/** Each bay as one sits at it: how wide it is, how far down what is over the knees comes over the room's floor, and
 * whether it is empty. */
function kneeBays({ studioCtx }: ComfortContext, design: EditorDesign) {
  const geometry = createWardrobeGeometry(studioCtx, () => ({ ...design, sel: 0, item: -1, divider: -1, space: null })), widths = geometry.widths() as number[];
  const floor = interiorFloorOf(studioCtx, design), open = openFloorsOf(design);
  return widths.map((width, bay) => {
    const places = geometry.computeLayout(bay) as { y0: number }[], over = design.secs[bay]!.flatMap((item, j) => fitting(item.k)?.nature === 'space' ? [] : [places[j]!.y0]);
    const boards = (geometry.sectionDividers(bay) as EditorDesign['dividers']).map(board => floor + (geometry.dividerRect(board) as { y0: number }).y0);
    return { bay, width, open: open.has(bay), empty: !over.length && !boards.length, clear: Math.min(design.h - wardrobePanelThickness(studioCtx, design), ...over, ...boards) };
  });
}
type KneeBay = ReturnType<typeof kneeBays>[number];

const { width: WIDE, clear: CLEAR } = COMFORT.knees;
/** Whether one can sit at a bay. An empty one under a low top is a low desk, which its height already says. */
const sitsAt = (bay: KneeBay) => bay.open && bay.width >= WIDE - .05 && (bay.empty || bay.clear >= CLEAR - .05);

/** An empty bay wide enough opened to the floor, else an open one made wide enough by its widest neighbour. */
function kneeFix(context: ComfortContext, piece: BuiltPiece, bays: readonly KneeBay[]): Fix | null {
  const { studioCtx } = context, { design, id } = piece.piece, works = (next: EditorDesign) => kneeBays(context, next).some(sitsAt) && !openFloorsProblem(studioCtx, next) && context.builds(piece, next);
  for (const { bay } of bays.filter(b => !b.open && b.empty && b.width >= WIDE - .05).sort((a, b) => b.width - a.width)) {
    if (!openFloorProblem(studioCtx, design, bay) && works(withOpenFloors(design, [...openFloorsOf(design), bay]))) return { label: 'Open a knee space', action: { kind: 'bay-floor', piece: id, bay } };
  }
  for (const { bay, width } of bays.filter(b => b.open && b.width < WIDE - .05).sort((a, b) => b.width - a.width)) {
    const by = WIDE - width, beside = bays.filter(b => Math.abs(b.bay - bay) === 1).sort((a, b) => b.width - a.width)[0];
    if (!beside) continue;
    const widths = bays.map(b => Math.round((b.bay === bay ? WIDE : b.bay === beside.bay ? b.width - by : b.width) * 100) / 100), next = { ...design, wt: [...widths, ...design.wt.slice(widths.length)] };
    const { bayMinW } = createWardrobeGeometry(studioCtx, () => ({ ...design, sel: 0, item: -1, divider: -1, space: null }));
    if (widths[beside.bay]! >= bayMinW(beside.bay) - .01 && works(next)) return { label: `Make it ${cmText(WIDE)} wide`, action: { kind: 'set-bay-widths', piece: id, widths, moved: { bay, from: beside.bay } } };
  }
  return null;
}

const kneeRoom: ComfortRule = {
  key: 'knee-room', measures: 'The room under a desk for the knees: a section open to the floor, wide and high enough to sit at',
  evaluate: context => context.model.pieces.flatMap((piece): ComfortNote[] => {
    const { design, mark, id } = piece.piece;
    if (piecePreset(context.studioCtx, design.piecePreset)?.heightFor !== 'desk' || hangsOnWall(design)) return [];
    const bays = kneeBays(context, design), open = bays.filter(bay => bay.open);
    if (bays.some(sitsAt)) return [];
    const widest = Math.max(0, ...open.map(bay => bay.width)), narrow = widest < WIDE - .05, fix = kneeFix(context, piece, bays);
    return [{ piece, measured: narrow ? widest : Math.max(...open.map(bay => bay.clear)), fixes: [...fix ? [fix] : [], showPiece(id)],
      title: !open.length ? `${mark}: there is no room for the knees under it.`
        : narrow ? `${mark}: its knee space is ${cmText(widest)} wide, too narrow to sit at.` : `${mark}: what is over the knees comes too low to sit at.`,
      why: `One sits at a section open to the floor, ${cmText(WIDE)} wide, with about ${cmText(CLEAR)} clear for the knees.` }];
  }),
};

export const HEIGHT_RULES: readonly ComfortRule[] = [worktopHeight, storageHeight('desk'), storageHeight('seat'), kneeRoom];
