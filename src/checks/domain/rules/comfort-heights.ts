import { followedHeight, type HeightStep, kitchensOf, onFloor, storageStep, worktopOf, worktopStep } from '../../../layout/domain/catalog/height-steps';
import { COMFORT, comfortRange, discomfort } from '../../../furniture/domain/ergonomics/comfort';
import { type HeightFor, PERSON_HEIGHT, WORKING_HEIGHTS } from '../../../design/domain/ergonomics/working-heights';
import { piecePreset } from '../../../furniture/domain/piece-presets';
import { createWardrobeGeometry } from '../../../furniture/domain/geometry/wardrobe-geometry.js';
import { hangsOnWall } from '../../../design/domain/furniture/piece-stand';
import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';
import { wardrobePanelThickness } from '../../../furniture/domain/wardrobe/carcass';
import { fitting } from '../../../design/domain/wardrobe/fittings';
import { interiorFloorOf } from '../../../furniture/domain/wardrobe/carcass';
import { openFloorProblem, openFloorsProblem } from '../../../furniture/domain/wardrobe/open-floor-rules';
import { openFloorsOf, withOpenFloors } from '../../../furniture/domain/wardrobe/open-floor';
import type { BuiltPiece } from '../build-model';
import { cmText, type ComfortContext, type ComfortNote, type ComfortRule, setHeight } from './comfort-context';
import type { Fix } from './engine-rules';

/** What a person works or sits at: a worktop, a desk, a seat at a height that suits most people, and room for the knees. */
const NAMES: Readonly<Record<HeightFor, string>> = { worktop: 'the worktop', desk: 'the desk', seat: 'the seat' };

/** What is said of one height; nothing where it is comfortable. `stepTo`: the step that brings it as near a height as it goes. */
function heightNote(piece: BuiltPiece, what: HeightFor, height: number, stepTo: (best: number) => HeightStep | null): ComfortNote[] {
  const side = discomfort(what, height);
  if (!side) return [];
  const { most, best } = comfortRange(what), { piece: { id, mark } } = piece;
  const help: ComfortNote['help'] = () => {
    const step = stepTo(best);
    if (!step) return { fixes: [] };
    return { fixes: [setHeight(id, step)], ...Math.abs(step.to - best) >= .05 ? { more: ` ${cmText(step.to)} is as near as this one goes.` } : {} };
  };
  return [{ piece, measured: height, ...side < 0 ? {} : { limit: most }, help,
    title: `${mark}: ${NAMES[what]} at ${cmText(height)} is too ${side < 0 ? 'low' : 'high'} for most people.`,
    why: `${WORKING_HEIGHTS.find(rule => rule.key === what)!.reason} Best at ${cmText(best)} for a person ${cmText(PERSON_HEIGHT.usual)} tall.` }];
}

const worktopHeight: ComfortRule = {
  key: 'worktop-height', measures: 'The top of each kitchen\'s worktop against the heights that suit most people',
  evaluate: context => kitchensOf(context.input).flatMap(kitchen => {
    const { studioCtx, model } = context, now = worktopOf(studioCtx, kitchen), piece = now && now.units.flatMap(unit => model.pieces.find(built => built.piece.id === unit.id) ?? [])[0];
    return now && piece ? heightNote(piece, 'worktop', now.top, best => worktopStep(studioCtx, context.input, kitchen, best)) : [];
  }),
};

/** A desk's or a bench's height: a business's own preset with a height of its own stands as the business made it. */
const storageHeight = (what: HeightFor): ComfortRule => ({
  key: what + '-height', measures: `The height of each piece that is ${NAMES[what].replace('the', 'a')} against the heights that suit most people`,
  evaluate: context => context.model.pieces.flatMap(piece => {
    const { studioCtx, input } = context, { design, id } = piece.piece, stands = input.pieces.find(p => p.id === id);
    if (!stands || followedHeight(studioCtx, design) !== what || !onFloor(piece.piece) || hangsOnWall(design)) return [];
    return heightNote(piece, what, design.h, best => storageStep(studioCtx, input, stands, best));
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

/** An empty bay wide enough opened to the floor, else an open one made wide enough by its widest neighbour, or by both
 * alike where that one is too narrow for it. */
function kneeFix(context: ComfortContext, piece: BuiltPiece, bays: readonly KneeBay[]): Fix | null {
  const { studioCtx } = context, { design, id } = piece.piece;
  const works = (next: EditorDesign) => kneeBays(context, next).some(sitsAt) && !openFloorsProblem(studioCtx, next) && context.builds(piece, next);
  for (const { bay } of bays.filter(b => !b.open && b.empty && b.width >= WIDE - .05).sort((a, b) => b.width - a.width)) {
    if (!openFloorProblem(studioCtx, design, bay) && works(withOpenFloors(design, [...openFloorsOf(design), bay]))) return { label: 'Open a knee space', action: { kind: 'bay-floor', piece: id, bay } };
  }
  for (const { bay, width } of bays.filter(b => b.open && b.width < WIDE - .05).sort((a, b) => b.width - a.width)) {
    const by = WIDE - width, beside = bays.filter(b => Math.abs(b.bay - bay) === 1).sort((a, b) => b.width - a.width).map(b => b.bay);
    const { bayMinW } = createWardrobeGeometry(studioCtx, () => ({ ...design, sel: 0, item: -1, divider: -1, space: null }));
    for (const from of [beside.slice(0, 1), ...beside.length > 1 ? [beside] : []]) {
      const widths = bays.map(b => Math.round((b.bay === bay ? WIDE : from.includes(b.bay) ? b.width - by / from.length : b.width) * 100) / 100), next = { ...design, wt: [...widths, ...design.wt.slice(widths.length)] };
      if (from.length && from.every(b => widths[b]! >= bayMinW(b) - .01) && works(next)) return { label: `Make it ${cmText(WIDE)} wide`, action: { kind: 'set-bay-widths', piece: id, widths, moved: { bay, from } } };
    }
  }
  return null;
}

const kneeRoom: ComfortRule = {
  key: 'knee-room', measures: 'The room under a desk for the knees: a section open to the floor, wide and high enough to sit at',
  evaluate: context => context.model.pieces.flatMap((piece): ComfortNote[] => {
    const { design, mark } = piece.piece;
    if (piecePreset(context.studioCtx, design.piecePreset)?.heightFor !== 'desk' || hangsOnWall(design)) return [];
    const bays = kneeBays(context, design), open = bays.filter(bay => bay.open), widest = Math.max(0, ...open.map(bay => bay.width)), narrow = widest < WIDE - .05;
    if (bays.some(sitsAt)) return [];
    return [{ piece, measured: narrow ? widest : Math.max(...open.map(bay => bay.clear)), help: () => { const fix = kneeFix(context, piece, bays); return { fixes: fix ? [fix] : [] }; },
      title: !open.length ? `${mark}: there is no room for the knees under it.`
        : narrow ? `${mark}: its knee space is ${cmText(widest)} wide, too narrow to sit at.` : `${mark}: what is over the knees comes too low to sit at.`,
      why: `One sits at a section open to the floor, ${cmText(WIDE)} wide, with about ${cmText(CLEAR)} clear for the knees.` }];
  }),
};

export const HEIGHT_RULES: readonly ComfortRule[] = [worktopHeight, storageHeight('desk'), storageHeight('seat'), kneeRoom];
