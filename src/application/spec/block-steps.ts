import type { EditorState } from '../projects/editor-scene';
import { createWardrobeGeometry } from '../../domain/geometry/wardrobe-geometry.js';
import { createMakeCommands } from '../commands/make-commands';
import { edgeEdit } from '../commands/item-edge-resize';
import { roomForShelf } from '../../domain/interior/shelf-boards';
import { cabinetDoors, cabinetDoorLeaves, DOOR_LIMITS } from '../../domain/wardrobe/door-layout';
import { leafCountProblem } from '../../domain/wardrobe/door-offers';
import type { ItemMovePlan } from '../commands/command-types';
import { MAX_LEAVES, MAX_SLIDING_LEAVES, leafKey } from '../../domain/wardrobe/front-styles';
import { slidingSetup, type PanelLayout } from '../../domain/wardrobe/sliding-doors';
import { FITTINGS, type FittingKind } from '../../domain/wardrobe/fittings';
import { fittingFit } from '../../domain/furniture/fitting-fit';
import { interiorFloorOf } from '../../domain/wardrobe/carcass';
import { BOARD_MM } from '../../domain/make/board-stock';
import { wardrobeDividerThickness, wardrobePanelThickness } from '../../domain/make/board-values';
import type { ThicknessTarget } from '../../domain/make/panel-thickness';
import type { FieldChoices } from '../../domain/construction/field-choices';
import { areaOf, spacesBetween } from '../../domain/wardrobe/door-plans';
import { oneOf, type SpecStepDef, type StepOffer, type StepRun } from './spec-step-types';

/**
 * The building blocks of a piece's inside: a fitting or a loose board put at an exact place and given an exact size,
 * an edge moved, a clear distance set, a board's thickness, a door drawn over the spaces it should close. Each runs the
 * command a person's hand runs when it drags the part or types its size (the same edge rule, the same move plan), so
 * what stops a hand stops a step, with the same reason. A block either does exactly what it was asked or is refused,
 * saying how far it can go: never a result near what was asked.
 *
 * Places are the report's: a fitting's `from` (its underside above the inside floor) and `left` (its left edge from
 * the bay's left side inside), a shelf board's `at` (its height), a partition's `at` (from the left).
 */
const rulesOf = (offer: Pick<StepOffer, 'studioCtx'>, design: EditorState) => createWardrobeGeometry(offer.studioCtx, () => design);
const r1 = (v: number) => Math.round(v * 10) / 10;
/** The same to the tenth of a centimetre, as places and sizes are given. */
const NEAR = .06, near = (a: number, b: number) => Math.abs(a - b) < NEAR;
/** Refuses the step: nothing of the design is kept when a step is refused. */
const refuse = (message: string): never => { throw new Error(message); };
const EDGES = { top: 'Its upper edge: `to` is a height above the inside floor.', bottom: 'Its lower edge: `to` is a height above the inside floor.',
  left: 'Its left edge: `to` is a distance from the bay\'s left side inside.', right: 'Its right edge: `to` is a distance from the bay\'s left side inside.' };
const GAP_SIDES = { top: 'From its upper edge to the underside of the piece\'s top.', bottom: 'From the inside floor to its lower edge.' };
const BOARD_SIDES = { before: 'The room under a shelf board, or left of a partition.', after: 'The room above a shelf board, or right of a partition.' };
const ENDS = { left: 'The left end stops in the air, the right one is held.', right: 'The right end stops in the air, the left one is held.' };
export const HINGE_SIDES = { left: 'Its hinges are on the left edge, its handle on the right.', right: 'Its hinges are on the right edge, its handle on the left.' };
/** Every fitting the business offers, with what the piece says of it in this bay: it fits, or why it does not. */
const fitsHere = (design: EditorState, offer: StepOffer, bay: number) => FITTINGS.filter(f => f.key !== 'void' && offer.offersFitting(f.key)).map(f => ({ key: f.key, fit: fittingFit(offer.studioCtx, design, f.key, bay) }));
export const kinds = (design: EditorState, offer: StepOffer, bay: number) => fitsHere(design, offer, bay).filter(f => f.fit.ok).map(f => f.key);
export const kindsRefused = (design: EditorState, offer: StepOffer, bay: number) => Object.fromEntries(fitsHere(design, offer, bay).flatMap(f => f.fit.ok === false ? [[f.key, f.fit.reason]] : []));
const spaces = (design: EditorState, offer: StepOffer) => cabinetDoors(offer.studioCtx, design, rulesOf(offer, design).widths()).map(d => leafKey(d.bay, d.row));

/** The door from a space to each other it can reach over: the spaces it closes and its size. */
const doorTo = (design: EditorState, offer: StepOffer, door = '') => Object.fromEntries(spaces(design, offer).flatMap(to => {
  const over = spacesBetween(offer.studioCtx, design, rulesOf(offer, design).widths(), door, to), area = over && areaOf(design, over);
  return area ? [[to, `Closes ${over.map(o => leafKey(o.bay, o.row)).join(', ')}: ${r1(area.x1 - area.x0)} × ${r1(area.y1 - area.y0)} cm.`]] : [];
}));

/** Sliding leaves are counted from 1 on the left; a leaf's panels from 1 at the bottom. */
const slides = (design: EditorState): true | string => design.fronts?.sliding ? true : 'Its doors do not slide: set them with door-kind first.';
const leafField = { is: 'number', what: 'The sliding leaf, from 1 on the left', min: 1, max: MAX_SLIDING_LEAVES, whole: true,
  range: (design: EditorState, offer: StepOffer): FieldChoices => ({ kind: 'range', min: 1, max: slidingSetup(offer.studioCtx, design).leaves, title: '', disabled: false }) } as const;
const frontDecors = (_design: EditorState, offer: StepOffer) => ['leaf', ...offer.studioCtx.offered('materials').filter(m => (m.item.allowedZones as readonly string[]).includes('fronts')).map(m => m.id)];
/** The leaf a step names, from 0, refused where the piece has fewer. */
const leafOf = ({ design, offer, value }: Pick<StepRun, 'design' | 'offer' | 'value'>) => {
  const leaves = slidingSetup(offer.studioCtx, design).leaves, leaf = Number(value.leaf);
  return leaf <= leaves ? leaf - 1 : refuse(`It has ${leaves} sliding leaves.`);
};

/** A fitting as it stands in its bay (the report's numbers), or nothing where there is none. */
const stood = (design: EditorState, offer: StepOffer, at: StepRun['at']) => rulesOf(offer, design).computeLayout(at.bay)[at.fitting];
/** How far a fitting is from the underside of the piece's top, or from its inside floor (cm). */
const gapOf = (design: EditorState, offer: StepOffer, at: StepRun['at'], side: keyof typeof GAP_SIDES) =>
  side === 'top' ? rulesOf(offer, design).itemMeasurements(at.bay, at.fitting)?.top : stood(design, offer, at)?.relY0;
const isShelf = (design: EditorState, at: StepRun['at']) => design.dividers?.[at.board]?.orientation === 'horizontal';
const shelfOnly = (design: EditorState, at: StepRun['at']) => isShelf(design, at) ? true : 'Only a shelf board has a width: a partition has a height (board-height).';
const partitionOnly = (design: EditorState, at: StepRun['at']) => !isShelf(design, at) ? true : 'Only a partition has a height: a shelf board has a width (board-width).';
/** What keeps a loose board from going towards `to`: the fitting right beside it that way, or the end of the space. */
export function boardHeld(design: EditorState, offer: StepOffer, at: StepRun['at'], to: number): string {
  const d = design.dividers[at.board]!, shelf = isShelf(design, at), now = (shelf ? d.y : d.x) ?? 0, on = to > now, half = wardrobeDividerThickness(offer.studioCtx, design, d) / 2;
  const edges = rulesOf(offer, design).computeLayout(d.i).map((q, n) => ({ n: n + 1, q, gap: shelf ? on ? q.relY0 - now - half : now - half - q.relY1 : on ? q.x0 - now - half : now - half - (q.x0 + q.w) }));
  const next = edges.filter(e => e.gap > -.3).sort((a, b) => a.gap - b.gap)[0], where = shelf ? on ? 'above' : 'under' : on ? 'right of' : 'left of';
  const stays = `Board ${at.board + 1} stops at ${r1(now)}`, size = next && r1(shelf ? next.q.h : next.q.w);
  if (!next || next.gap > Math.abs(to - now)) return `${stays}: the top, the base or another board stops it ${where} it.`;
  const kind = FITTINGS.find(f => f.key === design.secs[d.i]![next.n - 1]!.k);
  return `${stays}: fitting ${next.n} (${kind?.name.toLowerCase()}), right ${where} it, is as ${shelf ? 'low' : 'narrow'} as it goes (${size} cm). Take that out, or put a lower one there, then move the board.`;
}
const boardRect = (design: EditorState, offer: StepOffer, at: StepRun['at']) => rulesOf(offer, design).visibleRect(design.dividers[at.board]!);

/** Fitting `j` of bay `i` stood with its left edge `left` cm from the bay's left and its underside `from` cm above the
 * inside floor, in bay `to`, at its own size; refused where it does not fit there exactly. */
function place({ design, commands, offer }: Pick<StepRun, 'design' | 'commands' | 'offer'>, i: number, j: number, to: number, want: { left?: number | undefined; from?: number | undefined }) {
  const rules = rulesOf(offer, design), here = rules.computeLayout(i)[j];
  if (!here) return refuse('There is no such fitting.');
  const at = { x: want.left ?? (to === i ? here.x0 : 0), y: want.from ?? here.relY0 };
  type Stood = { x0: number; relY0: number; w: number; h: number };
  const plan = rules.planFreeMove({ i, j }, to, at, { free: true }) as ItemMovePlan & { reason: string; layouts: Record<number, Stood[]> };
  if (!plan.valid) return refuse(plan.reason);
  if (plan.unchanged) return;
  const q = plan.layouts[to]![plan.index]!;
  if (!near(q.x0, at.x) || !near(q.relY0, at.y) || !near(q.w, here.w) || !near(q.h, here.h)) {
    const sized = near(q.w, here.w) && near(q.h, here.h) ? '' : `, cut to ${r1(q.w)} × ${r1(q.h)} cm`;
    refuse(`It does not fit there at ${r1(here.w)} × ${r1(here.h)} cm: the nearest place is "left" ${r1(q.x0)}, "from" ${r1(q.relY0)}${sized}. What is in the way is in the report (view_design).`);
  }
  commands.applyMove(plan);
}

/** The fitting a command just added to bay `i`: the one that was not among `before`. */
const added = (design: EditorState, i: number, before: readonly unknown[]) => design.secs[i]!.findIndex(item => !before.includes(item));

/** The piece's Make commands (a board's own thickness), run on the piece in its room. */
const making = ({ offer, piece }: Pick<StepRun, 'offer' | 'piece'>, said: (message: string) => void) => createMakeCommands(offer.studioCtx, () => piece!.scene, {
  checkpoint: () => { /* a step is one change of the spec: the spec's build is the undo step */ }, limits: offer.limits, report: said,
  materials: offer.studioCtx.offered('materials').map(entry => entry.item), methods: offer.studioCtx,
});
const thickness = { is: 'number', what: 'Its thickness in whole millimetres', min: BOARD_MM.min, max: BOARD_MM.max, whole: true } as const;
/** A board's thickness set, or refused (`board-thickness`, `carcass-thickness`, fill-step.ts): never left as it was unsaid. */
export function setThickness(step: StepRun, target: ThicknessTarget): void {
  const mm = Number(step.value.mm), said: string[] = [];
  if (!Number.isInteger(mm)) refuse('A board\'s thickness is a whole number of millimetres.');
  const { offer: { studioCtx }, design } = step, board = target.kind === 'divider' ? design.dividers[target.index] : undefined;
  if (near((board ? wardrobeDividerThickness(studioCtx, design, board) : wardrobePanelThickness(studioCtx, design)) * 10, mm)) return;
  if (!making(step, message => said.push(message)).setPanelThickness(step.piece!.cabinet.id, target, mm)) {
    refuse(said.at(-1) ?? `It cannot be ${mm} mm there: its finish has no board that thick, or what is inside has no room for it.`);
  }
}

/** A fitting of `kind` added at an exact place and size, or refused (`place-fitting`; a cabinet filled for what it keeps, fill-step.ts). */
export function placeFitting(step: StepRun): void {
  const { design, commands, at, value, offer } = step, before = [...design.secs[at.bay]!];
  // Added to the open space at the place asked for, as a person taps that space before adding.
  if (value.from !== undefined || value.left !== undefined) {
    design.space = { i: at.bay, x: Number(value.left ?? 0) + Number(value.width ?? 1) / 2, y: interiorFloorOf(offer.studioCtx, design) + Number(value.from ?? 0) + Number(value.height ?? 1) / 2 };
  }
  commands.addMod0(value.kind as FittingKind);
  const j = added(design, at.bay, before);
  if (j < 0) return;
  Object.assign(design, { sel: at.bay, item: j, space: null });
  if (value.width !== undefined) {
    commands.setItemW(Number(value.width));
    const w = rulesOf(offer, design).computeLayout(at.bay)[j]!.w;
    if (!near(w, Number(value.width))) refuse(`It is ${r1(w)} cm wide here: this fitting takes no other width in this bay.`);
  }
  if (value.height !== undefined && !near(design.secs[at.bay]![j]!.h, Number(value.height))) {
    commands.setItemH(Number(value.height));
    const h = design.secs[at.bay]![j]!.h;
    if (!near(h, Number(value.height))) refuse(`Its height stops at ${r1(h)} cm here.`);
  }
  if (value.from !== undefined || value.left !== undefined) place(step, at.bay, j, at.bay, { left: value.left as number | undefined, from: value.from as number | undefined });
}
/** The open spaces of a bay a new shelf board goes in, the highest first, from the inside floor (cm). */
const shelfRooms = (design: EditorState, offer: Pick<StepOffer, 'studioCtx'>, bay: number) => {
  const need = roomForShelf(offer.studioCtx, design), floor = interiorFloorOf(offer.studioCtx, design);
  return rulesOf(offer, design).sectionSpaces(bay).filter(q => q.h >= need.h - 1e-9 && q.w >= need.w).sort((a, b) => b.h - a.h || b.w - a.w)
    .map(q => ({ x0: q.x0 ?? 0, x1: q.x1 ?? 0, y0: (q.y0 ?? 0) - floor, y1: (q.y1 ?? 0) - floor }));
};
/** Whether a bay takes one more shelf board, or what it would need. */
export const takesShelf = (design: EditorState, at: StepRun['at'], offer: StepOffer): true | string => {
  const need = roomForShelf(offer.studioCtx, design);
  return shelfRooms(design, offer, at.bay).length ? true : `No open space in this bay is big enough for a shelf: it needs one ${r1(need.h)} cm high and ${need.w} cm wide.`;
};
/** A height in the bay's highest open space, half way up it, and where that space is when it is not across the bay's middle. */
function shelfExample(design: EditorState, at: StepRun['at'], offer: StepOffer) {
  const room = shelfRooms(design, offer, at.bay)[0], mid = rulesOf(offer, design).widths()[at.bay]! / 2;
  if (!room) return {};
  return { at: r1((room.y0 + room.y1) / 2), ...(room.x0 <= mid && room.x1 >= mid ? {} : { left: r1(room.x0) }) };
}
/** A loose shelf board added at an exact height, or refused (`place-shelf`, fill-step.ts). */
export function placeShelf({ design, commands, offer, at, value }: StepRun, off = NEAR): void {
  const rules = rulesOf(offer, design), before = design.dividers?.length ?? 0, mid = value.left === undefined ? rules.widths()[at.bay]! / 2 : Number(value.left) + .5;
  design.space = { i: at.bay, x: mid, y: interiorFloorOf(offer.studioCtx, design) + Number(value.at) + 1 };
  commands.addShelfBoard();
  const index = (design.dividers?.length ?? 0) - 1;
  if (index < before) return;
  if (!near(design.dividers[index]!.y ?? 0, Number(value.at))) commands.moveDividerTo(index, Number(value.at));
  const stands = design.dividers[index]!.y ?? 0;
  if (Math.abs(stands - Number(value.at)) >= off) refuse(`A shelf board cannot stand at ${value.at} cm there: the nearest height is ${r1(stands)} cm, where the open space ends or what is fitted stops it.`);
  if (value.width !== undefined && !commands.setShelfWidth(index, Number(value.width), value.open as 'left' | 'right' | undefined)) {
    const r = rulesOf(offer, design).visibleRect(design.dividers[index]!);
    if (!near(r.x1 - r.x0, Number(value.width))) refuse(`It is ${r1(r.x1 - r.x0)} cm wide there and cannot be cut to ${value.width} cm.`);
  }
}

export const BLOCK_STEPS: readonly SpecStepDef[] = [
  { key: 'place-fitting', does: 'Adds a fitting at an exact place and size: its left edge `left` cm from the bay\'s left side inside, its underside `from` cm above the inside floor, `width` and `height` in cm. '
      + 'Left out, a size is its usual one and a place the first free one. Refused where it does not fit exactly, saying the nearest place.',
    fields: { bay: { is: 'bay' }, kind: { is: 'choice', what: 'The fitting', of: kinds, refused: kindsRefused, topic: 'fittings' },
      left: { is: 'number', what: 'Its left edge from the bay\'s left side inside, in cm', min: 0, max: 300, optional: true },
      from: { is: 'number', what: 'Its underside above the inside floor, in cm', min: 0, max: 400, optional: true },
      width: { is: 'number', what: 'Its width in cm', min: 5, max: 300, optional: true }, height: { is: 'number', what: 'Its height in cm', min: 1, max: 400, optional: true } },
    tools: ['piece:add-item'], hand: 'A fitting added, then dragged to its place and its edges dragged to its size.',
    run: placeFitting },
  { key: 'move-fitting', does: 'Moves a fitting to an exact place, in its bay or another (`to`): its left edge `left` cm from the bay\'s left side inside, its underside `from` cm above the inside floor. '
      + 'What stands on it goes with it. Refused where it does not fit there at its own size, saying the nearest place.',
    fields: { bay: { is: 'bay' }, fitting: { is: 'fitting' },
      to: { is: 'number', what: 'The bay it goes to, by number', min: 1, max: 6, whole: true, optional: true, range: design => ({ kind: 'range', min: 1, max: design.n, title: '', disabled: false }) },
      left: { is: 'number', what: 'Its left edge from the bay\'s left side inside, in cm', min: 0, max: 300, optional: true },
      from: { is: 'number', what: 'Its underside above the inside floor, in cm', min: 0, max: 400, optional: true } },
    tools: [], hand: 'A fitting dragged to another place or another bay.',
    sample: (design, at, offer) => { const q = stood(design, offer, at); return q ? { left: r1(q.x0), from: r1(q.relY0) } : {}; },
    // Where it stands already, put there by the change before it as often as not.
    already: ({ design, offer, at, value }) => {
      const q = stood(design, offer, at);
      return !!q && (value.to === undefined || Number(value.to) - 1 === at.bay) && near(q.x0, Number(value.left ?? q.x0)) && near(q.relY0, Number(value.from ?? q.relY0));
    },
    run: step => {
      const { design, at, value } = step, to = value.to === undefined ? at.bay : Number(value.to) - 1;
      if (!Number.isInteger(to) || to < 0 || to >= design.n) refuse(`Give "to" as a bay, 1 to ${design.n}.`);
      if (value.to === undefined && value.left === undefined && value.from === undefined) refuse('Give where it goes: "left", "from", or another bay ("to").');
      place(step, at.bay, at.fitting, to, { left: value.left as number | undefined, from: value.from as number | undefined });
    } },
  { key: 'fitting-edge', does: 'Moves one edge of a fitting to an exact place, the opposite edge staying: `top` and `bottom` to a height above the inside floor, `left` and `right` to a distance from the bay\'s left side inside. '
      + 'An edge between two fittings moves both. Refused where the edge is stopped short, saying where and by what.',
    fields: { bay: { is: 'bay' }, fitting: { is: 'fitting' }, edge: oneOf('Which edge', EDGES),
      to: { is: 'number', what: 'Where the edge goes, in cm', min: 0, max: 400 } },
    tools: ['fitting:resize'], hand: 'A fitting\'s edge handle dragged.',
    sample: (design, at, offer) => { const q = stood(design, offer, at); return q ? { edge: 'top', to: r1(q.relY1) } : {}; },
    run: ({ design, commands, offer, at, value }) => {
      const rules = rulesOf(offer, design), q = rules.computeLayout(at.bay)[at.fitting]!, edge = value.edge as keyof typeof EDGES, to = Number(value.to);
      const now = { top: q.relY1, bottom: q.relY0, left: q.x0, right: q.x1 }[edge];
      if (near(now, to)) return;
      const edit = edgeEdit(rules, design.secs[at.bay]!, at.bay, at.fitting, edge, to - now);
      if (!edit || !commands.applyItemEdgeSize(edit.session, edit.target)) refuse(edit?.stopped ?? 'That edge cannot move there: what stands beside it is in the way.');
      const after = rulesOf(offer, design).computeLayout(at.bay)[at.fitting]!, reached = { top: after.relY1, bottom: after.relY0, left: after.x0, right: after.x1 }[edge];
      if (!near(reached, to)) refuse(`${edit!.stopped ?? 'What stands beside it is in the way.'} The ${edge} edge stops at ${r1(reached)} cm.`);
    } },
  { key: 'fitting-width', does: 'Sets a fitting\'s width in cm (the bay\'s whole width where it is as wide as the bay), as its width field does. `move-fitting` then says where it stands in the bay.',
    fields: { bay: { is: 'bay' }, fitting: { is: 'fitting' }, width: { is: 'number', what: 'Its width in cm', min: 5, max: 300 } },
    tools: ['fitting:resize'], sample: (design, at, offer) => { const q = stood(design, offer, at); return q ? { width: r1(q.w) } : {}; },
    run: ({ design, commands, offer, at, value }) => {
      commands.setItemW(Number(value.width));
      const w = rulesOf(offer, design).computeLayout(at.bay)[at.fitting]!.w;
      if (!near(w, Number(value.width))) refuse(`It is ${r1(w)} cm wide here: this fitting takes no other width in this bay.`);
    } },
  { key: 'fitting-gap', does: 'Sets how far a fitting is from the underside of the piece\'s top (`top`) or from its inside floor (`bottom`), by moving the fitting; its size stays.',
    fields: { bay: { is: 'bay' }, fitting: { is: 'fitting' }, side: oneOf('Measured to the top or to the inside floor', GAP_SIDES),
      gap: { is: 'number', what: 'The distance in cm', min: 0, max: 400 } },
    tools: ['fitting:resize'], hand: 'A fitting\'s clearance badge typed into.',
    sample: (design, at, offer) => { const gap = gapOf(design, offer, at, 'bottom'); return gap === undefined ? {} : { side: 'bottom', gap: r1(gap) }; },
    run: ({ design, commands, offer, at, value }) => {
      const side = value.side as keyof typeof GAP_SIDES;
      if (!commands.setItemClearance(at.bay, at.fitting, side, Number(value.gap))) refuse('That fitting has no clear distance to set there.');
      const gap = gapOf(design, offer, at, side)!;
      if (!near(gap, Number(value.gap))) refuse(`It stops ${r1(gap)} cm from there: what stands above or below it is in the way.`);
    } },
  { key: 'fitting-thickness', does: 'Sets the thickness of a fitting\'s own shelf boards, in whole millimetres, where the business allows it; the boards that meet it are recut.',
    fields: { bay: { is: 'bay' }, fitting: { is: 'fitting' }, mm: thickness }, tools: ['piece:make'], room: true, sets: true,
    run: step => setThickness(step, { kind: 'item', bay: step.at.bay, index: step.at.fitting }) },
  { key: 'place-shelf', does: 'Adds a loose shelf board at an exact height: its centre line `at` cm above the inside floor (the report\'s `at`; `bottom` there is its underside), in the open space there. '
      + 'With `width`, it is cut shorter from one end (`open`, the end that stops in the air); with `left`, it goes in the space at that distance from the bay\'s left side.',
    fields: { bay: { is: 'bay' }, at: { is: 'number', what: 'Its centre line above the inside floor, in cm', min: 0, max: 400 },
      left: { is: 'number', what: 'A distance from the bay\'s left side inside that is in the space it goes in, in cm', min: 0, max: 300, optional: true },
      width: { is: 'number', what: 'Its width in cm, where it is shorter than the space', min: 5, max: 300, optional: true },
      open: { ...oneOf('The end that stops in the air when it is cut shorter', ENDS), optional: true } },
    tools: ['piece:add-item', 'front:leaf-shelf'], hand: 'A shelf board added, then dragged to its height.', fits: takesShelf, sample: shelfExample,
    run: step => placeShelf(step) },
  { key: 'place-partition',
    does: 'Stands a partition at an exact place: its centre line `at` cm from the bay\'s left side inside (the report\'s `at`), in the open space that holds the height `level`. '
      + 'With `height`, it stops that high above its foot.',
    fields: { bay: { is: 'bay' }, at: { is: 'number', what: 'Its centre line from the bay\'s left side inside, in cm', min: 0, max: 300 },
      level: { is: 'number', what: 'A height above the inside floor that is in the space it goes in, in cm', min: 0, max: 400, optional: true },
      height: { is: 'number', what: 'Its height in cm, where it stops short of the space\'s top', min: 15, max: 400, optional: true } },
    tools: ['piece:add-item', 'front:leaf-divide'], hand: 'A partition added, then dragged to its place.',
    sample: (design, at, offer) => ({ at: r1(rulesOf(offer, design).widths()[at.bay]! / 2) }),
    run: ({ design, commands, offer, at, value }) => {
      const before = design.dividers?.length ?? 0;
      design.space = { i: at.bay, x: Number(value.at), y: interiorFloorOf(offer.studioCtx, design) + Number(value.level ?? 1) };
      commands.addSpaceDivider();
      const index = (design.dividers?.length ?? 0) - 1;
      if (index < before) return;
      if (!near(design.dividers[index]!.x ?? 0, Number(value.at))) commands.moveDividerTo(index, Number(value.at));
      const stands = design.dividers[index]!.x ?? 0;
      if (!near(stands, Number(value.at))) refuse(`A partition cannot stand at ${value.at} cm there: the nearest place is ${r1(stands)} cm. Each side of it keeps 25 cm, and what is fitted there is in its way.`);
      if (value.height !== undefined && !commands.setDividerHeight(index, Number(value.height))) {
        const d = design.dividers[index]!;
        if (!near((d.y1 ?? 0) - (d.y0 ?? 0), Number(value.height))) refuse(`It is ${r1((d.y1 ?? 0) - (d.y0 ?? 0))} cm high there and cannot be ${value.height} cm.`);
      }
    } },
  { key: 'board-width', does: 'Sets a loose shelf board\'s width in cm: cut shorter or made longer from its open end (`open`), the other end staying on the side or board it stands on. A shelf on pins keeps its whole width.',
    fields: { board: { is: 'board' }, width: { is: 'number', what: 'Its width in cm', min: 5, max: 300 },
      open: { ...oneOf('The end that stops in the air', ENDS), optional: true } },
    tools: ['board:resize'], fits: shelfOnly,
    sample: (design, at, offer) => { const r = boardRect(design, offer, at); return { width: r1(r.x1 - r.x0) }; },
    run: ({ design, commands, offer, at, value }) => {
      commands.setShelfWidth(at.board, Number(value.width), value.open as 'left' | 'right' | undefined);
      const r = rulesOf(offer, design).visibleRect(design.dividers[at.board]!);
      if (!near(r.x1 - r.x0, Number(value.width))) refuse(`It reaches ${r1(r.x1 - r.x0)} cm at most there, from support to support.`);
    } },
  { key: 'board-height', does: 'Sets a partition\'s height in cm above its foot; under a sloped top it stops where the top is.',
    fields: { board: { is: 'board' }, height: { is: 'number', what: 'Its height in cm', min: 15, max: 400 } },
    tools: ['board:resize'], fits: partitionOnly,
    sample: (design, at) => { const d = design.dividers[at.board]!; return { height: r1((d.y1 ?? 0) - (d.y0 ?? 0)) }; },
    run: ({ design, commands, at, value }) => {
      commands.setDividerHeight(at.board, Number(value.height));
      const d = design.dividers[at.board]!;
      if (!near((d.y1 ?? 0) - (d.y0 ?? 0), Number(value.height))) refuse(`It reaches ${r1((d.y1 ?? 0) - (d.y0 ?? 0))} cm at most there.`);
    } },
  { key: 'board-gap', does: 'Sets the clear distance on one side of a loose board by moving it: `before` is under a shelf board or left of a partition, `after` above or right of it.',
    fields: { board: { is: 'board' }, side: oneOf('Which side', BOARD_SIDES), gap: { is: 'number', what: 'The clear distance in cm', min: 0, max: 400 } },
    tools: ['board:resize'], hand: 'A board\'s clearance badge typed into.',
    sample: (design, at, offer) => { const side = 'before'; return { side, gap: r1(rulesOf(offer, design).dividerMeasurements(at.board)?.[side] ?? 30) }; },
    run: ({ design, commands, offer, at, value }) => {
      commands.setDividerClearance(at.board, value.side as 'before' | 'after', Number(value.gap));
      const m = rulesOf(offer, design).dividerMeasurements(at.board), reached = m && (value.side === 'before' ? m.before : m.after);
      if (reached !== null && reached !== undefined && !near(reached, Number(value.gap))) refuse(`The board stops with ${r1(reached)} cm clear on that side: what is fitted there is in its way.`);
    } },
  { key: 'board-thickness', does: 'Sets one loose board\'s thickness, in whole millimetres, where the business allows it; the boards that meet it are recut.',
    fields: { board: { is: 'board' }, mm: thickness }, tools: ['piece:make'], room: true, sets: true,
    run: step => setThickness(step, { kind: 'divider', index: step.at.board }) },
  { key: 'thicker-shelves', does: 'Cuts the shelves of a bay from the thinnest board that holds what stands on them, as Design check\'s "Thicker shelves" does; refused where no board the business offers holds them.',
    fields: { bay: { is: 'bay' } }, tools: ['piece:make'], hand: 'Thicker shelves, tapped in Design check.', room: true,
    run: step => {
      const said: string[] = [];
      if (!making(step, message => said.push(message)).thickerShelves(step.piece!.cabinet.id, step.at.bay)) refuse(said.at(-1)!);
    } },
  { key: 'carcass-thickness', does: 'Sets the thickness of the piece\'s carcass boards (sides, top, base, fixed partitions), in whole millimetres, where the business allows it: the inside is refitted to the new boards.',
    fields: { mm: thickness }, tools: ['piece:make'], room: true, sets: true,
    run: step => setThickness(step, { kind: 'wardrobe' }) },
  { key: 'door-across', does: 'Hangs one door over the rectangle of door spaces from one to another, as a door is drawn over them in Fronts: the spaces must meet edge to edge.',
    fields: { door: { is: 'door' }, to: { is: 'choice', what: 'The space at the other corner, as the report lists `doors`', of: spaces, means: doorTo } },
    tools: ['piece:handles'], hand: 'A door drawn over several spaces on the piece.',
    run: ({ commands, at, value }) => { commands.doorAcross(at.door, String(value.to)); } },
  { key: 'door-leaves', does: 'Sets how many leaves hang in a door: 1, 2 (a pair that meets in the middle) or more where it is wide enough; 0 takes the door off.',
    fields: { door: { is: 'door' }, leaves: { is: 'number', what: `How many leaves: a hinged one is at most ${DOOR_LIMITS.width} cm wide to be built`, min: 0, max: MAX_LEAVES, whole: true } },
    tools: ['front:leaves-1', 'front:leaves-2'], sets: true,
    run: ({ design, commands, offer, at, value }) => {
      const tooWide = leafCountProblem(offer.studioCtx, design, rulesOf(offer, design).widths(), at.door, Number(value.leaves));
      if (tooWide) refuse(tooWide);
      commands.setOpeningLeaves(at.leaf, Number(value.leaves));
      const hung = cabinetDoors(offer.studioCtx, design, rulesOf(offer, design).widths()).find(d => d.openings.some(o => leafKey(o.bay, o.row) === at.door))?.of;
      if (hung === 0 && Number(value.leaves)) refuse('No door hangs there: put one on with door-on or door-column.');
      if (hung !== Number(value.leaves)) refuse(hung === undefined ? 'There is no door space there: the report lists them (`doors`).' : `It hangs ${hung} there and cannot hang ${value.leaves}.`);
    } },
  { key: 'door-hinge', does: 'Hangs a single-leaf door on its `left` or `right` side: its hinges move to that upright, its handle to the other edge.', sets: true,
    fields: { door: { is: 'door' }, side: oneOf('The side its hinges are on', HINGE_SIDES) },
    tools: ['front:leaf-hinge'],
    run: ({ design, commands, offer, at, value }) => {
      const leaf = cabinetDoorLeaves(offer.studioCtx, design, rulesOf(offer, design).widths()).find(l => leafKey(l.bay, l.row) === at.door);
      if (!leaf) refuse('No door hangs there: put one on with door-on or door-column.');
      if (leaf!.of > 1) refuse('A pair of doors hinges outwards and meets in the middle: set it to one leaf (door-leaves) to choose its side.');
      if (leaf!.hinge !== value.side && !commands.flipLeafHinge(at.leaf)) refuse('That door\'s side cannot be changed: it hangs with its fitting.');
    } },
  { key: 'sliding-leaf-finish', does: 'Gives one sliding leaf its own finish (a mirror leaf among wood ones), or "leaf" as decor to follow the piece\'s fronts.', sets: true,
    fields: { leaf: leafField, decor: { is: 'choice', what: 'Its finish, a decor id', of: frontDecors, topic: 'finishes' } }, tools: ['piece:handles'], applies: slides,
    run: step => { if (!step.commands.setSlidingLeafDecor(leafOf(step), step.value.decor === 'leaf' ? null : String(step.value.decor))) refuse('That leaf does not take that finish.'); } },
  { key: 'sliding-panels', does: 'Splits one aluminium-framed sliding leaf into panels by transoms, as a panel layout says; `every` splits every leaf the same way.', sets: true,
    fields: { leaf: leafField, layout: { is: 'choice', what: 'The panel layout', of: (_d, offer) => offer.studioCtx.offered('panel-layouts').map(entry => entry.id), topic: 'sliding-doors' },
      every: { ...oneOf('Every leaf, not only this one', { yes: 'Every leaf is split so.', no: 'Only this leaf is.' }), optional: true } },
    tools: ['piece:handles'], applies: slides,
    run: step => { if (!step.commands.setSlidingPanels(leafOf(step), step.value.layout as PanelLayout, step.value.every === 'yes')) refuse('That leaf cannot be split so.'); } },
  { key: 'sliding-panel-finish', does: 'Gives one panel of a split sliding leaf its own finish (a mirror band), or "leaf" as decor to follow its leaf. Panels are counted from 1 at the bottom.', sets: true,
    fields: { leaf: leafField, panel: { is: 'number', what: 'The panel, from 1 at the bottom', min: 1, max: 8 }, decor: { is: 'choice', what: 'Its finish, a decor id', of: frontDecors, topic: 'finishes' } },
    tools: ['piece:handles'], applies: slides,
    run: step => {
      if (!step.commands.setSlidingPanelDecor(leafOf(step), Number(step.value.panel) - 1, step.value.decor === 'leaf' ? null : String(step.value.decor))) {
        refuse('That leaf has no such panel: split it with sliding-panels first (view_design lists each leaf\'s panels).');
      }
    } },
];
