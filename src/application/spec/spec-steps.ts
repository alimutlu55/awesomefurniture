import { createDesignCommands } from '../commands/design-commands';
import type { EditorState } from '../projects/editor-scene';
import type { SpecProblem, SpecStep } from '../../domain/spec/design-spec';
import { offeredItem } from '../../domain/catalog/offered-item';
import type { KnownItems } from '../../domain/catalog/known-items';
import type { ParameterLimits } from '../../domain/catalog/parameter-limits-port';
import { createWardrobeGeometry } from '../../domain/geometry/wardrobe-geometry.js';
import { boardFinishZones } from '../../domain/materials/configured-materials';
import { doorLayouts } from '../../domain/wardrobe/door-plans';
import { DOOR_SIDES } from '../../domain/wardrobe/door-groups';
import { FITTINGS, fitting, type FittingKind } from '../../domain/wardrobe/fittings';
import { fittingFit } from '../../domain/furniture/fitting-fit';
import { piecefronts } from '../../domain/drawings/fronts';
import { leafKey, parseLeafKey } from '../../domain/wardrobe/front-styles';
import { HUNG_FRONT_TYPES } from '../../domain/wardrobe/front-type-fit';
import { ALL_PURPOSES, purposeDef } from '../../domain/wardrobe/purposes';
import { SHOE_TRAY_LIES, type ShoeTrayLie } from '../../domain/wardrobe/shoe-tray';

/**
 * A spec's steps: what a person does to a piece after it is set out, one action each, in order. Every step runs the
 * editor's own command (the one its toolbar calls), so a step is refused exactly where the editor refuses it, with the
 * editor's reason, and a spec with steps builds the same design every time it is opened. One entry in `SPEC_STEPS` is
 * one action: its fields, what it says in the guide, the person's tools it stands for (`agent-parity.ts`) and the
 * command it runs. Never a second implementation of what a command does.
 */
export interface StepOffer {
  readonly offersFitting: (kind: string) => boolean;
  readonly fittingLimit: readonly FittingKind[] | undefined;
  readonly known: KnownItems;
  readonly limits: ParameterLimits;
}

/** A field of a step, as the guide names it and as it is checked before the command runs. */
type StepField =
  /** A bay by number, 1 the left one, as the report lists `sections`. */
  | { readonly is: 'bay' }
  /** A fitting of that bay by number, 1 the first the report lists in the section. */
  | { readonly is: 'fitting' }
  /** A door by its opening, `"bay.row"` counted from 0 as `fronts.leaves` is keyed and the report lists `doors`
   * (`"0.0"`: the left bay's lowest). */
  | { readonly is: 'door' }
  /** A loose board (a shelf board or a partition) by number, 1 the first the report lists in `boards`. */
  | { readonly is: 'board' }
  | { readonly is: 'number'; readonly what: string; readonly min: number; readonly max: number; readonly optional?: true }
  | { readonly is: 'choice'; readonly what: string; readonly of: (design: EditorState, offer: StepOffer, bay: number) => readonly string[];
    /** The names it takes on every piece, for the guide; left out where they depend on the piece (answered when wrong). */
    readonly names?: readonly string[]; readonly optional?: true };

interface StepRun {
  readonly design: EditorState;
  readonly commands: ReturnType<typeof createDesignCommands>;
  readonly offer: StepOffer;
  /** The step's fields, checked: a bay, a fitting and a board as indexes from 0; a door's opening, and its first leaf. */
  readonly at: { readonly bay: number; readonly fitting: number; readonly board: number; readonly door: string; readonly leaf: string };
  readonly value: Readonly<Record<string, string | number>>;
}

export interface SpecStepDef {
  readonly key: string;
  /** What it does, for the guide: one line, in the editor's words. */
  readonly does: string;
  readonly fields: Readonly<Record<string, StepField>>;
  /** The person's tools this step stands for, as `part:tool` (`PART_TOOLS` in contextual-actions.js). */
  readonly tools: readonly string[];
  run(step: StepRun): void;
}

/** The fittings a bay of this piece takes: those the business offers that fit it (fitting-fit.ts). */
const kinds = (design: EditorState, offer: StepOffer, bay: number) => FITTINGS.filter(f => f.key !== 'void' && offer.offersFitting(f.key) && fittingFit(design, f.key, bay).ok).map(f => f.key);
const decors = (zone: (design: EditorState) => readonly string[]) => (design: EditorState, offer: StepOffer) =>
  offer.known.offered('materials').filter(entry => zone(design).some(z => (entry.item.allowedZones as readonly string[]).includes(z))).map(entry => entry.id);
const SHELF_HOLDS = ['pins', 'fixed'] as const, SIDES = ['left', 'right'] as const, DOOR_HANGS = ['left', 'right', 'auto'] as const;
/** Apply the stops last so a sketch or a door split cannot overwrite their leaf settings. */
export function fitOpeningStops(design: EditorState, keys: readonly string[], path: string): SpecProblem[] {
  const hung = piecefronts(design).fronts.filter(f => f.opens === 'side' && !f.label && !f.own);
  const leaves = { ...design.fronts?.leaves };
  for (const key of keys) {
    if (!hung.some(f => f.leaf === key)) return [{ path: path + '.openingStops', message: `No hinged leaf at ${key}.` }];
    leaves[key] = { ...leaves[key], stop90: true };
  }
  design.fronts = { ...design.fronts, leaves };
  return [];
}

const widths = (design: EditorState) => createWardrobeGeometry(() => design).widths();

export const SPEC_STEPS: readonly SpecStepDef[] = [
  { key: 'bays', does: 'Sets how many bays it has, one more or one fewer at a time, keeping its fittings where they fit.',
    fields: { count: { is: 'number', what: 'How many bays', min: 1, max: 6 } }, tools: ['piece:resize'],
    run: ({ design, commands, value }) => {
      for (let guard = 0; design.n !== value.count && guard < 6; guard++) {
        const before = design.n;
        commands.changeSections(Number(value.count) > design.n ? 1 : -1);
        if (design.n === before) return;
      }
    } },
  { key: 'bay-width', does: 'Sets one bay\'s inside width; the others share what is left.',
    fields: { bay: { is: 'bay' }, width: { is: 'number', what: 'Its inside width in cm', min: 25, max: 300 } }, tools: ['piece:resize'],
    run: ({ commands, at, value }) => { commands.setWidth(at.bay, Number(value.width)); } },
  { key: 'add-fitting', does: 'Adds a fitting to a bay\'s free space, as Fittings does: it goes in at its usual height where it fits.',
    fields: { bay: { is: 'bay' }, kind: { is: 'choice', what: 'The fitting', of: kinds } }, tools: ['piece:add-item'],
    run: ({ commands, value }) => { commands.addMod(value.kind as FittingKind); } },
  { key: 'add-shelf', does: 'Adds a loose shelf board in a bay\'s open space.',
    fields: { bay: { is: 'bay' } }, tools: ['piece:add-item'],
    run: ({ commands }) => { commands.addShelfBoard(); } },
  { key: 'fill-bay', does: 'Plans one bay with Auto design, for what the wardrobe should hold.',
    fields: { bay: { is: 'bay' } }, tools: ['piece:auto'],
    run: ({ commands, at }) => { commands.autofill(at.bay); } },
  { key: 'clear-bay', does: 'Takes every fitting and board out of a bay.',
    fields: { bay: { is: 'bay' } }, tools: ['fitting:remove'],
    run: ({ commands, at }) => { commands.clearSection(at.bay); } },
  { key: 'change-fitting', does: 'Changes a fitting: its type, what it stores, how many tiers it has, the side its door hangs on, its front\'s finish, or how a shoe pull-out\'s tray lies.',
    fields: {
      bay: { is: 'bay' }, fitting: { is: 'fitting' },
      kind: { is: 'choice', what: 'Its new type', of: kinds, optional: true },
      purpose: { is: 'choice', what: 'What it stores', of: () => [], optional: true },
      tiers: { is: 'number', what: 'How many tiers', min: 1, max: 12, optional: true },
      hinge: { is: 'choice', what: 'The side its door hangs on', of: () => SIDES, names: SIDES, optional: true },
      decor: { is: 'choice', what: 'Its front\'s finish, a decor id', of: decors(() => ['fronts', 'drawers']), optional: true },
      tray: { is: 'choice', what: 'How a shoe pull-out\'s tray lies: flat, or angled down towards the front', of: () => SHOE_TRAY_LIES, names: SHOE_TRAY_LIES, optional: true },
    }, tools: ['fitting:stores', 'fitting:item-hinge', 'fitting:drawer-material'],
    run: ({ commands, at, value }) => {
      const { kind, purpose, tiers, hinge, decor, tray } = value;
      commands.editItem(at.bay, at.fitting, {
        ...(kind === undefined ? {} : { kind: kind as FittingKind }), ...(purpose === undefined ? {} : { purpose: purpose as never }),
        ...(tiers === undefined ? {} : { tiers: Number(tiers) }), ...(hinge === undefined ? {} : { hinge: hinge as 'left' | 'right' }),
        ...(decor === undefined ? {} : { decor: String(decor) }), ...(tray === undefined ? {} : { tray: tray as ShoeTrayLie }),
      });
    } },
  { key: 'fitting-height', does: 'Sets a fitting\'s height; what stops it short is said, as when its edge is dragged.',
    fields: { bay: { is: 'bay' }, fitting: { is: 'fitting' }, height: { is: 'number', what: 'Its height in cm', min: 5, max: 260 } }, tools: ['fitting:resize'],
    run: ({ commands, value }) => { commands.setItemH(Number(value.height)); } },
  { key: 'duplicate-fitting', does: 'Adds a copy of a fitting that stands as it does: over it with the same clear distance under it, beside it, or at the same height in the next bay.',
    fields: { bay: { is: 'bay' }, fitting: { is: 'fitting' } }, tools: ['fitting:duplicate'],
    run: ({ commands, at }) => { commands.duplicateItem(at.bay, at.fitting); } },
  { key: 'remove-fitting', does: 'Takes a fitting out.',
    fields: { bay: { is: 'bay' }, fitting: { is: 'fitting' } }, tools: ['fitting:remove'],
    run: ({ commands, at }) => { commands.deleteItem(at.bay, at.fitting); } },
  { key: 'finish', does: 'Sets the finish of one part of the piece (its carcass, fronts, back or drawers; a kitchen unit\'s worktop and backsplash too) to a decor.',
    fields: {
      part: { is: 'choice', what: 'The part', of: design => boardFinishZones(design) },
      decor: { is: 'choice', what: 'The decor id', of: decors(design => boardFinishZones(design)) },
    }, tools: ['piece:fronts', 'installation:fronts'],
    run: ({ commands, value }) => { commands.setOwnDecor(value.part as never, String(value.decor)); } },
  { key: 'doors', does: 'Lays out the whole piece\'s doors one way, as Doors & handles offers.',
    fields: { layout: { is: 'choice', what: 'The layout', of: design => doorLayouts(design, widths(design)).map(layout => layout.id) } }, tools: ['piece:handles'],
    run: ({ commands, value }) => { commands.layOutDoors(value.layout as never); } },
  { key: 'door-hang', does: 'Sets the side every door of the piece hangs on: \'left\' (its handle on the right), \'right\', or \'auto\' (each on the side nearer the piece\'s end), as Doors & handles offers.',
    fields: { side: { is: 'choice', what: 'The side its doors hang on', of: () => DOOR_HANGS, names: DOOR_HANGS } }, tools: ['piece:handles'],
    run: ({ commands, value }) => { commands.setDoorHang(value.side === 'auto' ? null : value.side as 'left' | 'right'); } },
  { key: 'door-on', does: 'Puts a door on an open space.',
    fields: { door: { is: 'door' } }, tools: ['piece:handles'],
    run: ({ commands, at }) => { commands.putDoorOn(at.door); } },
  { key: 'door-off', does: 'Takes a door off its spaces.',
    fields: { door: { is: 'door' } }, tools: ['front:leaf-remove', 'front:leaves-0'],
    run: ({ commands, at }) => { commands.takeDoorOff(at.door); } },
  { key: 'join-doors', does: 'Makes one door of a door and the one beside, above or below it.',
    fields: { door: { is: 'door' }, with: { is: 'choice', what: 'The door on which side', of: () => DOOR_SIDES, names: DOOR_SIDES } }, tools: ['front:leaf-leaves'],
    run: ({ commands, at, value }) => { commands.joinDoor(at.door, value.with as never); } },
  { key: 'separate-doors', does: 'Splits a door over several spaces back into one door on each.',
    fields: { door: { is: 'door' } }, tools: ['front:leaf-leaves', 'front:leaf-separate'],
    run: ({ commands, at }) => { commands.separateDoors(at.door); } },
  { key: 'door-type', does: 'Sets how a door opens: hinged, lift-up, or a fixed panel, where its hardware can hang it.',
    fields: { door: { is: 'door' }, type: { is: 'choice', what: 'How it opens', of: () => HUNG_FRONT_TYPES, names: HUNG_FRONT_TYPES } }, tools: ['front:leaf-style'],
    run: ({ commands, at, value }) => { commands.setFrontType(at.leaf, value.type as never); } },
  { key: 'add-partition', does: 'Stands a partition in the middle of a bay\'s open space, where each side keeps 25 cm.',
    fields: { bay: { is: 'bay' } }, tools: ['piece:add-item'],
    run: ({ commands }) => { commands.addSpaceDivider(); } },
  { key: 'move-board', does: 'Moves a loose board: a shelf board to a height above the inside floor, a partition to a distance from the left, as the report gives `at`. Fittings beside it give way where they can.',
    fields: { board: { is: 'board' }, to: { is: 'number', what: 'Where it goes, in cm', min: 0, max: 400 } }, tools: ['board:resize'],
    run: ({ commands, at, value }) => { commands.moveDividerTo(at.board, Number(value.to)); } },
  { key: 'board-held', does: 'Holds a shelf board on pins (it can be moved later) or fixes it.',
    fields: { board: { is: 'board' }, held: { is: 'choice', what: 'How it is held', of: () => SHELF_HOLDS, names: SHELF_HOLDS } }, tools: ['board:shelf-held'],
    run: ({ commands, at, value }) => { commands.setDividerHold(at.board, value.held as never); } },
  { key: 'duplicate-board', does: 'Adds a copy of a loose board that stands as it does: a shelf as far over it as it is from what is under it, or at the same height in the next space or bay; a partition as far to its side.',
    fields: { board: { is: 'board' } }, tools: ['board:duplicate'],
    run: ({ design, commands, at }) => { design.divider = at.board; commands.duplicateDivider(); } },
  { key: 'remove-board', does: 'Takes a loose board out; the two rooms it parted join.',
    fields: { board: { is: 'board' } }, tools: ['board:remove'],
    run: ({ design, commands, at }) => { design.divider = at.board; commands.removeDivider(); } },
];

/** The most steps one piece takes: more than a person does to one, few enough that a spec stays quick to build. */
export const MAX_SPEC_STEPS = 60;

const stepDef = (key: unknown) => SPEC_STEPS.find(step => step.key === key);

/** The checked fields of a step, or the problems of the ones that are wrong, each at its own path. */
function readStep(def: SpecStepDef, step: SpecStep, design: EditorState, offer: StepOffer, path: string) {
  const problems: SpecProblem[] = [], value: Record<string, string | number> = {};
  let bay = 0, item = -1, board = -1, door = '', leaf = '';
  for (const key of Object.keys(step)) {
    if (key !== 'do' && !def.fields[key]) problems.push({ path: `${path}.${key}`, message: `"${def.key}" takes ${Object.keys(def.fields).map(f => `"${f}"`).join(', ')}.` });
  }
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
      if (parsed) { door = leafKey(parsed.bay, parsed.row); leaf = leafKey(parsed.bay, parsed.row, parsed.leaf ?? 0); }
      else problems.push({ path: at, message: 'Give the door by its opening, "bay.row" counted from 0: "0.0" is the left bay\'s lowest.' });
    } else if (given === undefined) {
      if (!field.optional) problems.push({ path: at, message: `${field.what}: give "${name}".` });
    } else if (field.is === 'number') {
      if (typeof given === 'number' && Number.isFinite(given) && given >= field.min && given <= field.max) value[name] = given;
      else problems.push({ path: at, message: `${field.what}: a number from ${field.min} to ${field.max}.` });
    } else {
      const allowed = name === 'purpose' ? null : field.of(design, offer, bay);
      if (typeof given === 'string' && (allowed ? allowed.includes(given) : !!purposeDef(given))) value[name] = given;
      else if (!allowed) problems.push({ path: at, message: `${field.what}: one of ${ALL_PURPOSES.map(p => `"${p}"`).join(', ')}.` });
      else if (name === 'kind' && typeof given === 'string' && fitting(given)) {
        const fit = offer.offersFitting(given) ? fittingFit(design, given as FittingKind, bay) : undefined;
        problems.push({ path: at, message: fit?.ok === false ? `${fitting(given)!.name}: ${fit.reason}` : `${fitting(given)!.name} is not offered here.` });
      }
      else if (name === 'decor' && typeof given === 'string') {
        const offered = offeredItem(offer.known, 'materials', given);
        problems.push({ path: at, message: offered.ok === false ? offered.message : `${field.what}: that decor is not made for this part.` });
      } else problems.push({ path: at, message: `${field.what}: ${allowed?.length ? 'one of ' + allowed.map(a => `"${a}"`).join(', ') : 'nothing is offered for it here'}.` });
    }
  }
  return { problems, at: { bay, fitting: item, board, door, leaf }, value };
}

/**
 * Runs a piece's steps in order on its design. Each is checked, then run through the editor's command; a step the
 * command refuses, or that changes nothing, is a problem at its path with what the editor said. Stops at the first
 * step that fails: the ones after it were written for a design that was not reached.
 */
export function runSpecSteps(design: EditorState, steps: readonly SpecStep[], offer: StepOffer, path: string): SpecProblem[] {
  const said: string[] = [];
  const commands = createDesignCommands(() => design, { report: message => { said.push(message); } },
    { fittings: offer.fittingLimit, items: offer.known, limits: offer.limits });
  const chosen = { sel: design.sel, item: design.item, divider: design.divider, space: design.space };
  try {
    for (const [index, step] of steps.entries()) {
      const at = `${path}[${index}]`, def = stepDef(step.do);
      if (!def) return [{ path: at + '.do', message: `There is no step "${String(step.do)}". The steps are: ${SPEC_STEPS.map(s => s.key).join(', ')}.` }];
      const read = readStep(def, step, design, offer, at);
      if (read.problems.length) return read.problems;
      // The command works on what is chosen, as the toolbar's does: the step's bay and fitting are chosen first.
      Object.assign(design, { sel: read.at.board >= 0 ? design.dividers[read.at.board]!.i : read.at.bay, item: read.at.fitting, divider: -1, space: null });
      const before = JSON.stringify({ ...design, ...chosen }), heard = said.length;
      try { def.run({ design, commands, offer, at: read.at, value: read.value }); } catch (error) {
        return [{ path: at, message: (error as Error).message }];
      }
      if (JSON.stringify({ ...design, ...chosen }) === before) {
        return [{ path: at, message: said.slice(heard).at(-1) ?? 'Nothing changed: the piece already is this way, or there is no room for it.' }];
      }
    }
    return [];
  } finally { Object.assign(design, chosen); }
}

/** The steps as the guide lists them: each with its fields and what it does. */
export function specStepsGuide(): string {
  const named = (name: string, field: StepField) => field.is === 'number' ? `\`${name}\`${field.optional ? '?' : ''} (${field.what.toLowerCase()})`
    : field.is === 'choice' ? `\`${name}\`${field.optional ? '?' : ''} (${field.what.toLowerCase()}${field.names ? ': ' + field.names.map(n => `"${n}"`).join(', ') : ''})` : `\`${name}\``;
  return SPEC_STEPS.map(step => `- \`${step.key}\`: ${Object.entries(step.fields).map(([name, field]) => named(name, field)).join(', ')}. ${step.does}`).join('\n');
}
