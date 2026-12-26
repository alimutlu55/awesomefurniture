import { MAX_BAYS } from '../../design/domain/wardrobe/bays';
import { chooseInside, nothingChosen, type ChosenInside } from '../../editing/application/projects/editor-scene';
import type { TargetZone } from '../../design/domain/wardrobe/material-choices';
import type { EditorDesign } from '../../design/domain/wardrobe/editor-design';
import { createDesignCommands } from '../../planner/application/commands/design-commands';
import type { SpecProblem, SpecStep } from '../domain/design-spec';
import { createWardrobeGeometry } from '../../furniture/domain/geometry/wardrobe-geometry.js';
import { boardFinishZones, FINISH_ZONE_MEANS } from '../../catalogue/domain/materials/configured-materials';
import { drawerBoards } from '../../furniture/domain/make/drawer-stock';
import { boardChoices, forBoxesAlone } from '../../catalogue/domain/materials/material-stocks';
import { doorsReadAnew, frontsKept } from '../../furniture/domain/wardrobe/fronts-kept';
import { DOOR_LAYOUT_MEANS, doorLayout, doorLayoutRefusals, doorLayouts, takesNoDoors } from '../../doors/domain/door-plans';
import type { DoorSide } from '../../furniture/domain/wardrobe/door-groups';
import { COLUMN_DOORS_MEANS, doorColumns, type ColumnDoors } from '../../doors/domain/door-choices';
import { doorSpaces } from '../../furniture/domain/wardrobe/door-layout';
import { noDoorProblem } from '../../furniture/domain/wardrobe/door-shaping';
import { frontTypeMeans } from '../../furniture/domain/wardrobe/front-types';
import type { FittingKind } from '../../design/domain/wardrobe/fittings';
import { piecefronts } from '../../furniture/domain/drawings/fronts';
import { leafKey, parseLeafKey } from '../../furniture/domain/wardrobe/front-styles';
import { HUNG_FRONT_TYPES } from '../../furniture/domain/wardrobe/front-type-fit';
import { openFloorsOf } from '../../furniture/domain/wardrobe/open-floor';
import { openFloorProblem } from '../../furniture/domain/wardrobe/open-floor-rules';
import { ALL_PURPOSES } from '../../design/domain/wardrobe/purposes';
import { comesInSets, SET_CHOICE_MEANS, type SetChoice } from '../../furniture/domain/wardrobe/fitting-sets';
import { hasBaskets } from '../../furniture/domain/kitchen/cargo-pullout';
import { isShoeTray, SHOE_TRAY_LIE_MEANS, type ShoeTrayLie } from '../../furniture/domain/wardrobe/shoe-tray';
import { oneOf, reached, type PieceContext, type SpecStepDef, type StepField, type StepOffer } from './spec-step-types';
import { SETTING_STEPS } from './setting-steps';
import { BLOCK_STEPS, boardHeld, HINGE_SIDES } from './block-steps';
import { addedKinds, addedKindsRefused, kinds, kindsRefused, spaceFor, takesFitting, takesPartition, takesShelf } from './bay-room';
import { hasDoor, hasNeighbour, joinedSides, notJoined } from './door-here';
import { COMFORT_STEPS } from './comfort-steps';
import { FILL_STEP } from './fill-step';
import { partedKey } from '../../doors/domain/door-shelves';
import { doorTooTall, hangInRows, hasDoors, higherThanADoor } from './door-rows';
import { allowedRange, createStepValues } from './step-values';

import type { StudioContext } from '../../catalogue/domain/studio-context';
import { requireStudioCtx } from '../../catalogue/domain/studio-context';
/**
 * A spec's steps: what a person does to a piece after it is set out, one action each, in order. Every step runs the
 * editor's own command (the one its toolbar calls), so a step is refused exactly where the editor refuses it, with the
 * editor's reason, and a spec with steps builds the same design every time it is opened. One entry in `SPEC_STEPS` is
 * one action: its fields, what it says in the guide, the person's tools it stands for (`agent-parity.ts`) and the
 * command it runs. Never a second implementation of what a command does.
 */
export type { StepOffer, SpecStepDef } from './spec-step-types';

/** The boards a part takes, each once: its thickness follows the part (`boardChoices`), as in the Finish panel. */
const decors = (zone: (design: EditorDesign) => readonly TargetZone[]) => (design: EditorDesign, offer: StepOffer) => {
  const items = boardChoices(offer.studioCtx.offered('materials').map(entry => entry.item)), zones = zone(design);
  // A board for drawers alone is offered where the piece's drawer boxes can be cut from it.
  const boxes = zones.includes('drawers') ? new Set(drawerBoards(offer.studioCtx, design, items)) : undefined;
  return items.filter(decor => decor.allowedZones.some(z => zones.includes(z) && (z !== 'drawers' || boxes!.has(decor)))).map(decor => decor.id);
};
/** What a drawer's own front may be made of: every board for fronts or for drawers but one for their boxes alone. */
const drawerFrontDecors = (_design: EditorDesign, offer: StepOffer) => boardChoices(offer.studioCtx.offered('materials').map(entry => entry.item))
  .filter(decor => !forBoxesAlone(decor) && decor.allowedZones.some(z => z === 'fronts' || z === 'drawers')).map(decor => decor.id);
/** A finish made for another part is refused with the one of its colour this part takes: a back is a thin board with an id of its own. */
function ofThatPart(offer: StepOffer, part: string, id: string) {
  const all = offer.studioCtx.offered('materials').map(entry => entry.item), asked = all.find(d => d.id === id), takes = (d: typeof all[number]) => (d.allowedZones as readonly string[]).includes(part);
  if (!asked || takes(asked)) return;
  const same = all.find(d => takes(d) && d.manufacturer === asked.manufacturer && d.code === asked.code && d.surfaceStructure === asked.surfaceStructure);
  throw new Error(`${asked.name} is not made for the ${part}: ${same ? `give \`${same.id}\`, the same colour` : `catalog topic finishes with "part": "${part}" lists what is`}.`);
}
const SHELF_HOLDS = { pins: 'On pins in drilled holes: it lifts out and can be moved up or down.', fixed: 'Screwed to the sides: it stays where it is.' };
/** Why a bay with a floor board keeps it. */
const floorKept = (design: EditorDesign, offer: StepOffer, bay: number) => openFloorsOf(design).has(bay) ? undefined : openFloorProblem(offer.studioCtx, design, bay);
const BAY_FLOORS = { board: 'A floor board, as every bay starts with.', open: 'No floor board: the bay is open to the room\'s floor.' };
const DOOR_HANGS = { ...HINGE_SIDES, auto: 'Each door hangs on the side nearer the piece\'s end.' };
const NEIGHBOURS: Readonly<Record<DoorSide, string>> = { up: 'The door right above it.', down: 'The door right below it.', left: 'The door beside it on the left.', right: 'The door beside it on the right.' };
const HUNG_TYPES = Object.fromEntries(HUNG_FRONT_TYPES.map(k => [k, frontTypeMeans(k)]));
/** A spec's steps checked under the studio's items. */
export function createSpecSteps({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createSpecSteps');
  /** Apply the stops last so a sketch or a door split cannot overwrite their leaf settings. */
  function fitOpeningStops(design: EditorDesign, keys: readonly string[], path: string): SpecProblem[] {
    const hung = piecefronts(studioCtx, design).fronts.filter(f => f.opens === 'side' && !f.label && !f.own);
    const leaves = { ...design.fronts?.leaves };
    for (const key of keys) {
      if (!hung.some(f => f.leaf === key)) return [{ path: path + '.openingStops', message: `No hinged leaf at ${key}.` }];
      leaves[key] = { ...leaves[key], stop90: true };
    }
    design.fronts = { ...design.fronts, leaves };
    return [];
  }
  return { fitOpeningStops };
}

const widths = (offer: Pick<StepOffer, 'studioCtx'>, design: EditorDesign) => createWardrobeGeometry(offer.studioCtx, () => design).widths();

/** The layout that is not one of Fronts': a shelf board in every bay first (door-rows.ts). */
const ROWS = 'rows';
const PIECE_STEPS: readonly SpecStepDef[] = [
  { key: 'bays', does: 'Sets how many bays it has, one more or one fewer at a time, keeping its fittings where they fit.',
    fields: { count: { is: 'number', what: 'How many bays', min: 1, max: MAX_BAYS, whole: true } }, tools: ['piece:resize'],
    already: ({ design, value }) => design.n === value.count, sample: design => ({ count: design.n }),
    run: ({ design, commands, value }) => {
      for (let guard = 0; design.n !== value.count && guard < 6; guard++) {
        const before = design.n;
        commands.changeSections(Number(value.count) > design.n ? 1 : -1);
        if (design.n === before) return;
      }
    } },
  { key: 'bay-width', does: 'Sets one bay\'s inside width; the others share what is left, or the bay named in `from` alone gives or takes the difference.',
    fields: { bay: { is: 'bay' }, width: { is: 'number', what: 'Its inside width in cm', min: 25, max: 300 },
      from: { is: 'number', what: 'The bay that gives or takes the difference, by number', min: 1, max: MAX_BAYS, optional: true,
        range: design => ({ kind: 'list', values: Array.from({ length: design.n }, (_, i) => i + 1), title: '', disabled: false }) } }, tools: ['piece:resize'],
    applies: design => design.n > 1 ? true : 'It has one bay, as wide as the piece: change the piece\'s width (resize), or its number of bays.',
    sample: (design, at, offer) => ({ width: Math.round((widths(offer, design)[at.bay] ?? 25) * 10) / 10 }),
    run: ({ design, commands, offer, at, value }) => {
      const stands = () => reached(widths(offer, design)[at.bay]!, Number(value.width), w => `The bay is ${w} cm wide here: the other bays keep 25 cm each, and what is fitted keeps its place.`);
      if (value.from === undefined) { commands.setWidth(at.bay, Number(value.width)); stands(); return; }
      const now = [...widths(offer, design)], from = Number(value.from) - 1, left = now[from]! + now[at.bay]! - Number(value.width), least = createWardrobeGeometry(offer.studioCtx, () => design).bayMinW(from);
      if (from === at.bay) throw new Error('Give "from" as another bay.');
      if (left < least - .01) throw new Error(`Bay ${from + 1} would be ${Math.round(left * 10) / 10} cm wide, and needs ${Math.round(least * 10) / 10}.`);
      now[at.bay] = Number(value.width); now[from] = Math.round(left * 100) / 100;
      commands.setBayWidths(now); stands();
    } },
  { key: 'bay-floor', sets: true, does: 'Gives a bay its floor board (`board`), or leaves it out so the bay is open to the room\'s floor (`open`), as under a desk: its uprights stand on the floor. '
      + 'What stands on the floor board, or closes on it, has to go first. In the app it is Knee space in Fittings.',
    fields: { bay: { is: 'bay' }, floor: { ...oneOf('Its floor', BAY_FLOORS), of: (design, offer, bay) => floorKept(design, offer, bay) ? ['board'] : Object.keys(BAY_FLOORS),
      refused: (design, offer, bay): Record<string, string> => { const why = floorKept(design, offer, bay); return why ? { open: `Not here: ${why}` } : {}; } } }, tools: ['piece:add-item'],
    sample: (design, at, offer) => ({ floor: openFloorsOf(design).has(at.bay) || floorKept(design, offer, at.bay) ? 'board' : 'open' }),
    run: ({ commands, at, value }) => { commands.setBayFloor(at.bay, value.floor === 'open'); } },
  { key: 'split-bay', does: 'Splits a bay in two with a partition under its middle, or in `parts` equal bays, as Design check\'s "Split the bay" does: what is across the bay is in each, and a pair of doors is one on each.',
    fields: { bay: { is: 'bay' }, parts: { is: 'number', what: 'In how many equal bays; 2 when left out', min: 2, max: MAX_BAYS, whole: true, optional: true } }, tools: ['piece:resize'], hand: 'Split the bay, tapped in Design check.',
    run: ({ commands, value }) => { commands.splitBay(value.parts === undefined ? undefined : Number(value.parts)); } },
  { key: 'add-fitting', does: 'Adds a fitting to a bay\'s free space, as Fittings does: it goes in at its usual height where it fits.',
    fields: { bay: { is: 'bay' }, kind: { is: 'choice', what: 'The fitting', of: addedKinds, refused: addedKindsRefused, topic: 'fittings' } }, tools: ['piece:add-item'], fits: takesFitting,
    run: ({ design, choose, commands, offer, at, value }) => {
      const kind = value.kind as FittingKind, before = design.secs[at.bay]!.length;
      commands.addMod(kind);
      if (design.secs[at.bay]!.length > before) return;
      // No room where one goes first (on top of what is there): it goes in the open space that has it.
      const space = spaceFor(design, offer, at.bay, kind);
      if (space) { choose({ space }); commands.addMod(kind); }
    } },
  { key: 'add-shelf', does: 'Adds a loose shelf board in a bay\'s open space.',
    fields: { bay: { is: 'bay' } }, tools: ['piece:add-item'], fits: takesShelf,
    run: ({ commands }) => { commands.addShelfBoard(); } },
  { key: 'fill-bay', does: 'Plans one bay with Auto design, for what the wardrobe should hold.',
    fields: { bay: { is: 'bay' } }, tools: ['piece:auto'], plans: true,
    run: ({ commands, at }) => { commands.autofill(at.bay); } },
  FILL_STEP,
  { key: 'clear-bay', does: 'Takes every fitting and board out of a bay.',
    fields: { bay: { is: 'bay' } }, tools: ['fitting:remove'],
    fits: (design, at) => design.secs[at.bay]?.length || design.dividers?.some(d => d.i === at.bay) ? true : 'The bay is empty already.',
    run: ({ commands, at }) => { commands.clearSection(at.bay); } },
  { key: 'change-fitting', does: 'Changes a fitting: its type, what it stores, a cargo pull-out\'s baskets, the side its door hangs on, its front\'s finish, how a shoe pull-out\'s tray lies, or which set of waste bins it is.',
    fields: {
      bay: { is: 'bay' }, fitting: { is: 'fitting' },
      kind: { is: 'choice', what: 'Its new type', of: kinds, refused: kindsRefused, optional: true, topic: 'fittings' },
      purpose: { is: 'choice', what: 'What it stores', of: () => ALL_PURPOSES, optional: true, topic: 'stored-items' },
      tiers: { is: 'number', what: 'How many baskets a cargo pull-out has', min: 1, max: 12, whole: true, optional: true, has: hasBaskets },
      hinge: { ...oneOf('The side its door hangs on', HINGE_SIDES), optional: true },
      decor: { is: 'choice', what: 'Its front\'s finish, a decor id', of: drawerFrontDecors, optional: true, topic: 'finishes' },
      tray: { ...oneOf('How a shoe pull-out\'s tray lies', SHOE_TRAY_LIE_MEANS), optional: true, has: it => isShoeTray(it.k) },
      set: { ...oneOf('Which waste bins, where a tall and a low set go in', SET_CHOICE_MEANS), optional: true, has: it => comesInSets(it.k) },
    }, tools: ['fitting:stores', 'fitting:item-hinge', 'fitting:drawer-material'],
    already: ({ design, at, value }) => {
      const it = design.secs[at.bay]?.[at.fitting], is: Record<string, unknown> = { kind: it?.k, purpose: it?.purpose };
      return !!it && Object.entries(value).every(([name, v]) => is[name] === v);
    },
    run: ({ commands, at, value }) => {
      const { kind, purpose, tiers, hinge, decor, tray, set } = value;
      commands.editItem(at.bay, at.fitting, {
        ...(kind === undefined ? {} : { kind: kind as FittingKind }), ...(purpose === undefined ? {} : { purpose: purpose as never }),
        ...(tiers === undefined ? {} : { tiers: Number(tiers) }), ...(hinge === undefined ? {} : { hinge: hinge as 'left' | 'right' }),
        ...(decor === undefined ? {} : { decor: String(decor) }), ...(tray === undefined ? {} : { tray: tray as ShoeTrayLie }), ...(set === undefined ? {} : { set: set as SetChoice }),
      });
    } },
  { key: 'fitting-height', does: 'Sets a fitting\'s height, as when its edge is dragged; refused where it is stopped short, saying where.',
    fields: { bay: { is: 'bay' }, fitting: { is: 'fitting' }, height: { is: 'number', what: 'Its height in cm', min: 5, max: 260 } }, tools: ['fitting:resize'],
    sample: (design, at) => ({ height: Math.round((design.secs[at.bay]?.[at.fitting]?.h ?? 30) * 10) / 10 }),
    already: ({ design, at, value }) => Math.abs((design.secs[at.bay]?.[at.fitting]?.h ?? 0) - Number(value.height)) < .05,
    run: ({ design, commands, at, value }) => {
      commands.setItemH(Number(value.height));
      reached(design.secs[at.bay]![at.fitting]!.h, Number(value.height), h => `Its height stops at ${h} cm here.`);
    } },
  { key: 'duplicate-fitting', does: 'Adds a copy of a fitting that stands as it does: over it with the same clear distance under it, beside it, or at the same height in the next bay.',
    fields: { bay: { is: 'bay' }, fitting: { is: 'fitting' } }, tools: ['fitting:duplicate'],
    run: ({ commands, at }) => { commands.duplicateItem(at.bay, at.fitting); } },
  { key: 'remove-fitting', does: 'Takes a fitting out.',
    fields: { bay: { is: 'bay' }, fitting: { is: 'fitting' } }, tools: ['fitting:remove'],
    run: ({ commands, at }) => { commands.deleteItem(at.bay, at.fitting); } },
  { key: 'finish', sets: true, does: 'Sets the finish of one part of the piece (its carcass, fronts, backing or drawers; a kitchen unit\'s worktop and backsplash too) to a decor.',
    fields: {
      part: { is: 'choice', what: 'The part', means: FINISH_ZONE_MEANS, of: design => boardFinishZones(design), none: 'It has no finish of its own: leave out this step.' },
      decor: { is: 'choice', what: 'The decor id', of: decors(design => boardFinishZones(design)), topic: 'finishes' },
    }, tools: ['piece:fronts', 'installation:fronts'],
    run: ({ commands, value, offer }) => { ofThatPart(offer, String(value.part), String(value.decor)); commands.setOwnDecor(value.part as never, String(value.decor)); } },
  { key: 'doors', does: 'Lays out the whole piece\'s doors one way, as Fronts offers; "rows" on a piece too tall for one door: a shelf board at one height in every bay, a door under it and one over it.',
    fields: { layout: { is: 'choice', what: 'The layout',
      means: { ...DOOR_LAYOUT_MEANS, [ROWS]: 'Two rows of doors: a shelf board at one height in every bay, a door under it and one over it.' },
      of: (design, offer) => [...doorLayouts(offer.studioCtx, design, widths(offer, design)).map(layout => layout.id), ...(inRows(design, offer) ? [ROWS] : []),
        ...(shutByFittings(design, offer) ? Object.keys(doorLayoutRefusals(offer.studioCtx, design, widths(offer, design))) : [])],
      takes: (id, design, offer) => !!doorLayout(offer.studioCtx, design, widths(offer, design), id),
      refused: (design, offer) => {
        if (shutByFittings(design, offer)) return {};
        const { bay, ...rest } = doorLayoutRefusals(offer.studioCtx, design, widths(offer, design));
        return { ...rest, ...(bay ? { bay: inRows(design, offer) ? `${bay} Use "${ROWS}": it puts a shelf board at one height in every bay and hangs two rows.` : bay } : {}) };
      } } }, tools: ['piece:handles'],
    already: ({ design, offer, value }) => shutByFittings(design, offer) || (value.layout === ROWS ? hasDoors(design, offer)
      : !!doorLayout(offer.studioCtx, design, widths(offer, design), String(value.layout))?.current),
    run: step => { if (step.value.layout === ROWS) hangInRows(step); else step.commands.layOutDoors(step.value.layout as never); } },
  { key: 'door-hang', sets: true, does: 'Sets the side every door of the piece hangs on: \'left\' (its handle on the right), \'right\', or \'auto\' (each on the side nearer the piece\'s end), as Fronts offers.',
    fields: { side: oneOf('The side its doors hang on', DOOR_HANGS) }, tools: ['piece:handles'],
    run: ({ commands, value }) => { commands.setDoorHang(value.side === 'auto' ? null : value.side as 'left' | 'right'); } },
  { key: 'door-column', sets: true, does: 'Chooses how one column of the front is closed, from its bottom to its top with every shelf in it behind the door, as tapping the column in Fronts does. '
      + 'Every other door stays as it hangs. `door` is any space of the column.',
    fields: { door: { is: 'door' }, doors: oneOf('Its doors', COLUMN_DOORS_MEANS) }, tools: ['piece:handles'],
    run: ({ design, commands, offer, at, value }) => { commands.setColumnDoors(columnOf(design, offer, at.door), value.doors as ColumnDoors); } },
  { key: 'door-on', does: 'Puts a door on an open space.',
    fields: { door: { is: 'door' } }, tools: ['piece:handles'],
    run: ({ commands, at }) => { commands.putDoorOn(at.door); } },
  { key: 'door-off', does: 'Takes a door off its spaces.',
    fields: { door: { is: 'door' } }, tools: ['front:leaf-remove'],
    run: ({ commands, at }) => { commands.takeDoorOff(at.door); } },
  { key: 'join-doors', does: 'Makes one door of a door and the one beside, above or below it.',
    fields: { door: { is: 'door' }, with: { ...oneOf('The door on which side', NEIGHBOURS), notes: notJoined } }, fits: hasNeighbour,
    sample: (design, at, offer) => { const side = joinedSides(design, offer, at.door)[0]; return side ? { with: side } : {}; }, tools: ['front:leaf-join-up', 'front:leaf-join-down', 'front:leaf-join-left', 'front:leaf-join-right'],
    run: ({ commands, at, value }) => { commands.joinDoor(at.door, value.with as never); } },
  { key: 'separate-doors', does: 'Splits a door over several spaces back into one door on each.',
    fields: { door: { is: 'door' } }, tools: ['front:leaf-separate'],
    run: ({ commands, at }) => { commands.separateDoors(at.door); } },
  { key: 'door-type', sets: true, does: 'Sets how a door opens: hinged, lift-up, or a fixed panel, where its hardware can hang it.',
    fields: { door: { is: 'door' }, type: oneOf('How it opens', HUNG_TYPES) }, tools: ['front:leaf-front'], fits: hasDoor,
    run: ({ commands, at, value }) => { commands.setFrontType(at.leaf, value.type as never); } },
  { key: 'add-partition', does: 'Stands a partition in the middle of a bay\'s open space, where each side keeps 25 cm.',
    fields: { bay: { is: 'bay' } }, tools: ['piece:add-item'], fits: takesPartition,
    run: ({ commands }) => { commands.addSpaceDivider(); } },
  { key: 'move-board', does: 'Moves a loose board: a shelf board to a height above the inside floor, a partition to a distance from the left, as the report gives `at`. Fittings beside it give way where they can.',
    fields: { board: { is: 'board' }, to: { is: 'number', what: 'Where it goes, in cm', min: 0, max: 400 } }, tools: ['board:resize'], sets: true,
    sample: (design, at) => { const d = design.dividers?.[at.board]; return { to: Math.round(((d?.orientation === 'horizontal' ? d.y : d?.x) ?? 0) * 10) / 10 }; },
    run: ({ commands, at, value, design, offer }) => {
      const stands = () => { const d = design.dividers[at.board]!; return (d.orientation === 'horizontal' ? d.y : d.x) ?? 0; }, to = Number(value.to);
      if (Math.abs(stands() - to) >= .06) commands.moveDividerTo(at.board, to);
      if (Math.abs(stands() - to) >= .06) throw new Error(boardHeld(design, offer, at, to));
    } },
  { key: 'board-held', sets: true, does: 'Holds a shelf board on pins (it can be moved later) or fixes it.',
    fields: { board: { is: 'board' }, held: oneOf('How it is held', SHELF_HOLDS) }, tools: ['board:shelf-held'],
    run: ({ commands, at, value }) => { commands.setDividerHold(at.board, value.held as never); } },
  { key: 'duplicate-board', does: 'Adds a copy of a loose board that stands as it does: a shelf as far over it as it is from what is under it, or at the same height in the next space or bay; a partition as far to its side.',
    fields: { board: { is: 'board' } }, tools: ['board:duplicate'],
    run: ({ choose, commands, at }) => { choose({ divider: at.board }); commands.duplicateDivider(); } },
  { key: 'remove-board', does: 'Takes a loose board out; the two rooms it parted join.',
    fields: { board: { is: 'board' } }, tools: ['board:remove'],
    run: ({ choose, commands, at }) => { choose({ divider: at.board }); commands.removeDivider(); } },
];

/** The column of the front the space is in, by the key Fronts names it by, or why no door closes that space. */
function columnOf(design: EditorDesign, offer: StepOffer, door: string): string {
  const ws = widths(offer, design), key = partedKey(offer.studioCtx, design, ws, door), column = doorColumns(offer.studioCtx, design, ws).find(c => c.openings.some(o => leafKey(o.bay, o.row) === key));
  if (column) return column.key;
  const space = doorSpaces(offer.studioCtx, design, ws).find(o => leafKey(o.bay, o.row) === door);
  throw new Error((space && noDoorProblem(offer.studioCtx, design, ws, [space])) ?? 'No door closes that space.');
}
const inRows = (design: EditorDesign, offer: Pick<StepOffer, 'studioCtx'>) => higherThanADoor(design) && !shutByFittings(design, offer);
/** The fronts of its drawers, pull-outs and appliances close all of it: doors asked of it are there as they can be. */
const shutByFittings = (design: EditorDesign, offer: Pick<StepOffer, 'studioCtx'>) => design.secs.slice(0, design.n).some(bay => bay.length) && takesNoDoors(offer.studioCtx, design, widths(offer, design));
/** Doors asked for with a piece too tall for one door hang in two rows, or else bay by bay, where its inside lets them;
 * else it stays as asked. */
export function hangWhereTooTall(design: EditorDesign, offer: StepOffer): void {
  if (!inRows(design, offer) || !(doorTooTall(design, offer) || doorLayoutRefusals(offer.studioCtx, design, widths(offer, design)).bay)) return;
  for (const layout of [ROWS, 'bay']) {
    const trial = structuredClone(design);
    if (!runSpecSteps(trial, [{ do: 'doors', layout }], offer, '').length && !doorTooTall(trial, offer)) return void Object.assign(design, trial);
  }
}
/** Doors asked for with a wardrobe the app plans itself: hung on its bays while they are empty and kept as the plan's boards
 * go in behind them, as they are for a person who hangs doors before Auto design. Read from the boards they would be parted
 * at a divider that ends halfway up, which holds no hinge over it. In rows where that is too tall; doors set one by one stay. */
export function hangOverPlan(design: EditorDesign, offer: StepOffer): void {
  const { doors, fronts } = design;
  if (doors === 'none' || fronts?.sliding || Object.keys(fronts?.leaves ?? {}).length) return;
  const bare = { ...design, secs: design.secs.map(() => []), dividers: [] };
  if (doorsReadAnew(offer.studioCtx, bare, design)) design.fronts = frontsKept(offer.studioCtx, bare, design).fronts;
  hangWhereTooTall(design, offer);
}
/** Every step: what is done inside a piece, its parts put and sized exactly (block-steps.ts), then how the whole piece
 * is dressed, stood and built (setting-steps.ts). */
export const SPEC_STEPS: readonly SpecStepDef[] = [...PIECE_STEPS, ...BLOCK_STEPS, ...COMFORT_STEPS, ...SETTING_STEPS];
/** The steps an assistant is offered: every one but Auto design's. */
export const AGENT_STEPS: readonly SpecStepDef[] = SPEC_STEPS.filter(step => !step.plans);

/** A step that left the piece as it was, with nothing said by the editor. */
export const AS_IT_IS = 'Nothing changed: the piece already is this way, or there is no room for it.';

/** The most steps one piece takes: more than a person does to one, few enough that a spec stays quick to build. */
export const MAX_SPEC_STEPS = 60;

const stepDef = (key: unknown) => SPEC_STEPS.find(step => step.key === key);

/** The checked fields of a step, or the problems of the ones that are wrong, each at its own path. */
export function readStep(def: SpecStepDef, step: SpecStep, design: EditorDesign, offer: StepOffer, path: string) {
  const problems: SpecProblem[] = [], value: Record<string, string | number> = {};
  let bay = 0, item = -1, board = -1, door = '', leaf = '', leafGiven = false;
  for (const key of Object.keys(step)) {
    if (key !== 'do' && !def.fields[key]) problems.push({ path: `${path}.${key}`, message: `"${def.key}" takes ${Object.keys(def.fields).map(f => `"${f}"`).join(', ')}.` });
  }
  const applies = def.applies?.(design, offer) ?? true;
  if (applies !== true) return { problems: [{ path, message: applies }], at: { bay, fitting: item, board, door, leaf, leafGiven }, value };
  for (const [name, field] of Object.entries(def.fields)) {
    const given = step[name], at = `${path}.${name}`;
    const count = (most: number, what: string) => {
      if (typeof given === 'number' && Number.isInteger(given) && given >= 1 && given <= most) return given - 1;
      problems.push({ path: at, message: most ? `Give ${what} by number, 1 to ${most}.` : `There is no ${what.replace(/^an? /, '')} there.` });
      return -1;
    };
    if (field.is === 'bay') bay = Math.max(0, count(design.n, 'a bay'));
    else if (field.is === 'fitting') item = count(design.secs[bay]?.length ?? 0, 'a fitting of that bay');
    else if (field.is === 'board') board = count(design.dividers?.length ?? 0, 'a board');
    else if (field.is === 'door') {
      const parsed = typeof given === 'string' ? parseLeafKey(given) : undefined;
      if (parsed) { door = leafKey(parsed.bay, parsed.row); leaf = leafKey(parsed.bay, parsed.row, parsed.leaf ?? 0); leafGiven = parsed.leaf !== undefined; }
      else problems.push({ path: at, message: 'Give the door by its opening, "bay.row" counted from 0: "0.0" is the left bay\'s lowest.' });
    } else if (given === undefined) {
      if (!field.optional) problems.push({ path: at, message: `${field.what}: give "${name}".` });
    } else if (field.is === 'number') {
      const range = allowedRange(field, design, offer);
      const fits = typeof given === 'number' && Number.isFinite(given)
        && (range.kind === 'list' ? range.values.some(v => Math.abs(v - given) < 1e-6) : given >= range.min && given <= range.max);
      if (fits) value[name] = given;
      else problems.push({ path: at, message: `${field.what}: ${range.kind === 'list' ? 'one of ' + range.values.join(', ') : `a number from ${range.min} to ${range.max}`}${range.title ? ` (${range.title})` : ''}.` });
    } else {
      const choice = field.acceptNumber && typeof given === 'number' && Number.isFinite(given) ? String(given) : given;
      if (typeof choice === 'string' && field.takes?.(choice, design, offer)) { value[name] = choice; continue; }
      const allowed = field.of(design, offer, bay, { ...step, ...value });
      if (typeof choice === 'string' && allowed.includes(choice)) value[name] = choice;
      else {
        const why = typeof given === 'string' ? field.refused?.(design, offer, bay)[given] : undefined;
        problems.push({ path: at, message: createStepValues({ studioCtx: offer.studioCtx }).choiceProblem(name, field, step, allowed, design, offer, bay, why) });
        // With no such part there is nothing to say of the rest.
        if (!allowed.length && field.none) break;
      }
    }
  }
  return { problems, at: { bay, fitting: item, board, door, leaf, leafGiven }, value };
}

/**
 * Runs a piece's steps in order on its design. Each is checked, then run through the editor's command; a step the
 * command refuses, or that changes nothing, is a problem at its path with what the editor said. Stops at the first
 * step that fails: the ones after it were written for a design that was not reached.
 */
export function runSpecSteps(design: EditorDesign, steps: readonly SpecStep[], offer: StepOffer, path: string, piece?: PieceContext): SpecProblem[] {
  const said: string[] = [];
  // The steps choose for themselves: what the person has chosen in the piece stays chosen.
  const worked = { state: design, chosen: nothingChosen() }, choose = (change: Partial<ChosenInside>) => { chooseInside(worked, change); };
  const commands = createDesignCommands(offer.studioCtx, () => worked,
    { report: message => { said.push(message); } }, { fittings: offer.fittingLimit, items: offer.studioCtx, limits: offer.limits });
  const active = piece?.scene.activeWardrobe;
  try {
    for (const [index, step] of steps.entries()) {
      const at = `${path}[${index}]`, def = stepDef(step.do);
      if (!def) return [{ path: at + '.do', message: `There is no step "${String(step.do)}". The steps are: ${AGENT_STEPS.map(s => s.key).join(', ')}.` }];
      const read = readStep(def, step, design, offer, at);
      if (read.problems.length) return read.problems;
      // The command works on what is chosen, as the toolbar's does: the step's bay and fitting are chosen first.
      choose({ bay: read.at.board >= 0 ? design.dividers[read.at.board]!.i : read.at.bay, item: read.at.fitting, divider: -1, space: null });
      const before = JSON.stringify(design), heard = said.length;
      if (def.room && !piece) return [{ path: at, message: `"${def.key}" is set on a piece standing in its room: give it in the piece's steps.` }];
      const fits = def.fits?.(design, read.at, offer, piece) ?? true;
      if (fits !== true) return [{ path: at, message: fits }];
      if (piece) piece.scene.activeWardrobe = piece.cabinet.id;
      piece?.listen();
      const asItWas = () => JSON.stringify(design) === before, told = () => said.slice(heard).at(-1) ?? piece?.heard();
      try { def.run({ design, choose, commands, offer, at: read.at, value: read.value, piece }); } catch (error) {
        // A command that did nothing and said why gives the reason itself; else the step says what came out instead.
        return [{ path: at, message: (asItWas() ? told() : undefined) ?? (error as Error).message }];
      }
      // A room command may give the piece a new design (kitchen settings do): the steps go on with it, in the same object.
      if (piece && piece.cabinet.state !== design) keepDesign(design, piece);
      if (asItWas() && !(def.sets && !told()) && !def.already?.({ design, at: read.at, value: read.value, offer })) {
        return [{ path: at, message: told() ?? AS_IT_IS }];
      }
    }
    return [];
  } finally {
    if (piece && active !== undefined) piece.scene.activeWardrobe = active;
  }
}

/** Takes what a room command left the piece as into the design the steps run on, and stands that design in the piece. */
function keepDesign(design: EditorDesign, piece: PieceContext) {
  const next = piece.cabinet.state as unknown as Record<string, unknown>, held = design as unknown as Record<string, unknown>;
  for (const key of Object.keys(held)) if (!(key in next)) delete held[key];
  Object.assign(held, next);
  piece.cabinet.state = design;
}

/** The steps as the guide lists them: each with its fields and what it does. */
export function specStepsGuide(): string {
  const named = (name: string, field: StepField) => field.is === 'number' ? `\`${name}\`${field.optional ? '?' : ''} (${field.what.toLowerCase()})`
    : field.is === 'choice' ? `\`${name}\`${field.optional ? '?' : ''} (${field.what.toLowerCase()}${field.names ? ': ' + field.names.map(n => `"${n}"`).join(', ') : ''})` : `\`${name}\``;
  return AGENT_STEPS.map(step => `- \`"do": "${step.key}"\`: ` + [Object.entries(step.fields).map(([name, field]) => named(name, field)).join(', '), step.does].filter(Boolean).join('. ')).join('\n');
}
