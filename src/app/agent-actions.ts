import type { EditorScene, EditorState } from '../application/projects/editor-scene';
import { SPEC_STEPS, runSpecSteps, type SpecStepDef, type StepOffer } from '../application/spec/spec-steps';
import type { StepField } from '../application/spec/spec-step-types';
import { allowedRange, catalogQuery, LISTED_VALUES } from '../application/spec/step-values';
import { ROOM_STEPS } from '../application/spec/build-spec-room';
import { furnitureModule } from '../domain/furniture/furniture';
import { roomHeight } from '../domain/studio/studio';
import { addFields } from './agent-add-fields';
import { cabinetDoors } from '../domain/wardrobe/door-layout';
import { leafKey } from '../domain/wardrobe/front-styles';
import { createWardrobeGeometry } from '../domain/geometry/wardrobe-geometry.js';
import type { StudioContext } from '../domain/catalog/studio-context';

/**
 * What can be done to one part of a design now, as the editor's tools would offer it (the `actions` tool): each action
 * with every field it takes, what a number may be on this part (its range, or the list a business allows) and every value
 * a choice takes here (or the catalog query that lists a long one); and the actions that cannot be done now, each with
 * the editor's reason. Read from the step registry (SPEC_STEPS, ROOM_STEPS): a new step is offered here with no change.
 */
export interface PartRef {
  readonly part?: 'room' | undefined;
  readonly wall?: number | undefined;
  readonly piece?: number | undefined;
  readonly bay?: number | undefined;
  readonly fitting?: number | undefined;
  readonly board?: number | undefined;
  readonly door?: string | undefined;
}
type Param = Readonly<Record<string, unknown>>;
export interface ActionOffer { readonly do: string; readonly does: string; readonly fields: Readonly<Record<string, Param>>; readonly example: Param }
export interface PartActions {
  readonly part: PartRef;
  readonly actions: readonly ActionOffer[];
  readonly notNow: readonly { readonly do: string; readonly why: string }[];
  /** The parts inside this one an action can name next (its bays, fittings, boards, doors). */
  readonly inside?: Param;
}

/** The actions that are not steps of a registry: what each does, said once here for the actions tool and the guide. */
const OWN = {
  resize: 'Sets the piece\'s outside width, height or depth (cm). What stands beside it, the walls and the ceiling stop it, with the reason.',
  move: 'Stands the piece against a wall, its left side `from` cm along the wall inside the room.',
  remove: 'Takes the piece out of the design.',
  paint: 'Paints a wall, or every wall without `wall`.',
  'change-fixture': 'Changes a fixture (by its number in view_design) as `room.fixtures` changes one, or takes it out with "remove": true. It keeps its place.',
  'change-furnishing': 'Changes a furnishing (by its number in view_design), or takes it out with "remove": true. It keeps its place.',
} as const;
/** What `add` puts in a room: the spec's name for it, the catalog topic that lists its ids, and what it does. */
const ADDS = [
  { what: 'wardrobe', topic: 'shapes', does: 'Adds a wardrobe; with "for" (what it should hold, catalog topic stored-items) Auto design plans its inside.',
    example: (wall: number) => ({ against: wall, from: 0, width: 150, height: 240, depth: 60 }) },
  { what: 'storage', topic: 'storage-pieces', does: 'Adds a storage piece (chest, sideboard, TV unit…).', example: (wall: number) => ({ piece: 'chest', against: wall }) },
  { what: 'kitchen', topic: 'kitchen-units', does: 'Adds a kitchen unit, joined to the run on its wall.', example: (wall: number) => ({ unit: 'base', against: wall }) },
  { what: 'set', topic: 'sets', does: 'Adds a ready-made set of pieces on a wall; the catalog says the floor each takes.', example: (wall: number) => ({ set: 'kitchen-straight', against: wall }) },
  { what: 'fixture', topic: 'fixtures', does: 'Adds a toilet, basin or other fixture on a wall, its middle `at` cm along it.', example: (wall: number) => ({ kind: 'basin', wall, at: 60 }) },
  { what: 'furnishing', topic: 'furnishings', does: 'Adds a bed, rug or other loose furniture: with `wall`, its back to that wall (`at`: its middle along it); else where there is room.',
    example: (wall: number) => ({ kind: 'bed', type: 'double', wall }) },
  { what: 'opening', topic: null, does: 'Adds a door or window to a wall.', example: (wall: number) => ({ kind: 'window', wall, from: 100, width: 120, height: 120, sill: 90 }) },
] as const;

const kindOfPart = (ref: PartRef) => ref.fitting !== undefined ? 'fitting' : ref.board !== undefined ? 'board' : ref.door !== undefined ? 'door' : ref.bay !== undefined ? 'bay' : 'piece';
/** The part a step is done to: the most specific reference among its fields. */
const stepPart = (def: SpecStepDef): 'piece' | 'bay' | 'fitting' | 'board' | 'door' => {
  const fields = Object.values(def.fields).map(f => f.is);
  return fields.includes('fitting') ? 'fitting' : fields.includes('board') ? 'board' : fields.includes('door') ? 'door' : fields.includes('bay') ? 'bay' : 'piece';
};
const REFS = new Set(['bay', 'fitting', 'board', 'door']);
/** Steps that take no value and are quick to try: tried on a copy, so one the editor would refuse is listed with its reason. */
const tryable = (def: SpecStepDef) => !def.room && def.key !== 'fill-bay' && Object.values(def.fields).every(f => REFS.has(f.is));

function fieldOffer(field: StepField, design: EditorState, offer: StepOffer, bay: number): Param | null {
  if (REFS.has(field.is)) return null;
  if (field.is === 'number') {
    const range = allowedRange(field, design, offer);
    return { type: 'number', what: field.what, ...(range.kind === 'list' ? { values: range.values } : { min: range.min, max: range.max }),
      ...(field.optional ? { optional: true } : {}) };
  }
  if (field.is !== 'choice') return null;
  const values = field.of(design, offer, bay, {}), notes = field.notes?.(design, offer) ?? {}, refused = field.refused?.(design, offer) ?? {};
  const listed = values.length <= LISTED_VALUES ? { values } : { count: values.length, catalog: catalogQuery(field, {}), first: values.slice(0, 10) };
  return { type: 'choice', what: field.what, ...listed, ...(Object.keys(notes).length ? { notes } : {}), ...(Object.keys(refused).length ? { notNow: refused } : {}),
    ...(field.optional ? { optional: true } : {}) };
}

/** A choice whose values follow another field (a handle's sizes, a family's methods): its values for each value of that one. */
function followed(def: SpecStepDef, fields: Record<string, Param>, design: EditorState, offer: StepOffer, bay: number) {
  for (const [name, field] of Object.entries(def.fields)) {
    if (field.is !== 'choice') continue;
    for (const [other, lead] of Object.entries(def.fields)) {
      if (other === name || lead.is !== 'choice') continue;
      const leads = lead.of(design, offer, bay, {}).filter(v => v !== 'piece');
      if (leads.length > LISTED_VALUES) continue;
      const by = Object.fromEntries(leads.map(v => [v, field.of(design, offer, bay, { [other]: v })]));
      const distinct = new Set(Object.values(by).map(v => v.join(','))).size;
      if (distinct > 1) fields[name] = { ...fields[name], values: undefined, count: undefined, first: undefined, by: { [other]: by } };
    }
  }
}

function stepOffer(def: SpecStepDef, design: EditorState, offer: StepOffer, ref: PartRef): ActionOffer | { why: string } {
  const applies = def.applies?.(design, offer) ?? true;
  if (applies !== true) return { why: applies };
  const bay = (ref.bay ?? 1) - 1, fields: Record<string, Param> = {}, example: Record<string, unknown> = { do: def.key, piece: ref.piece };
  for (const [name, field] of Object.entries(def.fields)) {
    if (field.is === 'bay') example.bay = ref.bay;
    else if (field.is === 'fitting') example.fitting = ref.fitting;
    else if (field.is === 'board') example.board = ref.board;
    else if (field.is === 'door') example.door = ref.door;
    const described = fieldOffer(field, design, offer, bay);
    if (!described) continue;
    fields[name] = described;
    if (!('optional' in described)) example[name] = Array.isArray(described.values) ? described.values[0] : 'min' in described ? described.min : (described.first as unknown[] | undefined)?.[0];
  }
  followed(def, fields, design, offer, bay);
  const empty = Object.entries(fields).find(([, f]) => f.type === 'choice' && !f.optional && Array.isArray(f.values) && !f.values.length);
  if (empty) return { why: `${String(empty[1].what)}: nothing is offered or fits here now.` };
  return { do: def.key, does: def.does, fields, example };
}

/** What a piece has inside it, for naming its parts: its bays, how many fittings each bay has (left to right), its loose
 * boards, every space a door can go on (the `door` an action names) and those a door hangs on now. */
function inside(studioCtx: StudioContext, state: EditorState) {
  const doors = cabinetDoors(studioCtx, state, createWardrobeGeometry(studioCtx, () => state).widths());
  return {
    bays: state.n, fittings: state.secs.slice(0, state.n).map(s => s.length), boards: state.dividers?.length ?? 0,
    doorSpaces: doors.map(d => leafKey(d.bay, d.row)), doors: doors.filter(d => d.of > 0).map(d => leafKey(d.bay, d.row)),
  };
}

function pieceActions(scene: EditorScene, ref: PartRef, offer: StepOffer): PartActions {
  const cabinet = scene.wardrobes[(ref.piece ?? 0) - 1];
  if (!cabinet) return { part: ref, actions: [], notNow: [{ do: '', why: `There is no piece ${ref.piece}: the design has ${scene.wardrobes.length}.` }] };
  const design = cabinet.state, kind = kindOfPart(ref), actions: ActionOffer[] = [], notNow: { do: string; why: string }[] = [];
  for (const def of SPEC_STEPS.filter(d => stepPart(d) === kind && (d.offeredOn?.(design) ?? true))) {
    const found = stepOffer(def, design, offer, ref);
    if ('why' in found) { notNow.push({ do: def.key, why: found.why }); continue; }
    if (tryable(def)) {
      const trial = structuredClone(design), { piece: _piece, ...fields } = found.example;
      const refused = runSpecSteps(trial, [fields as never], offer, 'try');
      if (refused.length) { notNow.push({ do: def.key, why: refused[0]!.message }); continue; }
    }
    actions.push(found);
  }
  if (kind === 'piece') {
    const range = furnitureModule(design).sizes(offer.studioCtx, design), walls = (scene.studio?.walls ?? []).map(w => Number(w.id.replace(/^w/, '')));
    // No taller than the room over where it stands; a ceiling that comes down over it stops it lower still, with the reason.
    const most = { w: range.w[1], d: range.d[1], h: scene.studio ? Math.max(range.h[0], Math.min(range.h[1], roomHeight(scene.studio) - (cabinet.y ?? 0))) : range.h[1] };
    actions.push(
      { do: 'resize', does: OWN.resize,
        example: { do: 'resize', piece: ref.piece, width: design.w },
        fields: Object.fromEntries((['w', 'h', 'd'] as const).map(a => [{ w: 'width', h: 'height', d: 'depth' }[a], { type: 'number', min: range[a][0], max: most[a], optional: true }])) },
      { do: 'move', does: OWN.move, example: { do: 'move', piece: ref.piece, against: walls[0] ?? 1, from: 0 },
        fields: { against: { type: 'choice', values: walls }, from: { type: 'number', min: 0, optional: true } } },
      { do: 'remove', does: OWN.remove, example: { do: 'remove', piece: ref.piece }, fields: {} },
    );
  }
  return { part: ref, actions, notNow, ...(kind === 'piece' ? { inside: inside(offer.studioCtx, design) } : {}) };
}

/** The room's own actions and what can be added to it, each addition taking the design spec's own fields. */
function roomActions(scene: EditorScene, ref: PartRef, offer: StepOffer): PartActions {
  const walls = (scene.studio?.walls ?? []).map(w => Number(w.id.replace(/^w/, '')));
  const add = ({ what, topic, does, example }: typeof ADDS[number]): ActionOffer =>
    ({ do: 'add', does, fields: { [what]: { type: 'object', fields: addFields(offer.studioCtx, what),
      what: `A ${what}, with these fields${topic ? `; its ids are in catalog {"topic":"${topic}"}` : ''}. A field that is itself an object is set out in guide {"topic":"spec"}` } },
      example: { do: 'add', [what]: example(walls[0] ?? 1) } });
  const stepField = (field: string) => field === 'wall' ? { type: 'choice', what: 'The wall', values: walls } : { type: 'number', what: 'Where along the wall, cm from its left end inside', optional: true };
  return {
    part: ref, notNow: scene.studio ? [] : [{ do: 'split-wall', why: 'The design has no room.' }],
    actions: [
      ...ROOM_STEPS.map(step => ({ do: step.key, does: step.does, fields: Object.fromEntries(step.fields.map(f => [f, stepField(f)])),
        example: { do: step.key, wall: ref.wall ?? walls[0] ?? 1 } })),
      ...ADDS.map(add),
      { do: 'paint', does: OWN.paint, example: { do: 'paint', wall: walls[0] ?? 1, color: '#e5e2d8', finish: 'matte' },
        fields: { wall: { type: 'choice', values: walls, optional: true }, color: { type: 'string', what: '"#rrggbb"' },
          paint: { type: 'string', what: 'a maker\'s paint id, catalog {"topic":"wall-paints"}', optional: true },
          finish: { type: 'string', what: 'catalog {"topic":"wall-paints","type":"finish"}', optional: true } } },
      { do: 'change-fixture', does: OWN['change-fixture'],
        fields: { fixture: { type: 'number', min: 1 } }, example: { do: 'change-fixture', fixture: 1, remove: true } },
      { do: 'change-furnishing', does: OWN['change-furnishing'],
        fields: { furnishing: { type: 'number', min: 1 } }, example: { do: 'change-furnishing', furnishing: 1, remove: true } },
    ],
  };
}

/** Every action there is, by the part it is done to, with what it does: read from the step registries and this file's
 * own, for the guide (a new step is listed with no change). */
export type ActionPart = 'room' | 'piece' | 'bay' | 'fitting' | 'board' | 'door';
export function everyAction(): readonly { readonly part: ActionPart; readonly do: string; readonly does: string }[] {
  return [
    ...ADDS.map(a => ({ part: 'room' as const, do: 'add', does: `with "${a.what}": ${a.does}` })),
    ...ROOM_STEPS.map(step => ({ part: 'room' as const, do: step.key, does: step.does })),
    ...(['paint', 'change-fixture', 'change-furnishing'] as const).map(key => ({ part: 'room' as const, do: key, does: OWN[key] })),
    ...(['resize', 'move', 'remove'] as const).map(key => ({ part: 'piece' as const, do: key, does: OWN[key] })),
    ...SPEC_STEPS.map(step => ({ part: stepPart(step), do: step.key, does: step.does })),
  ];
}

export function partActions(scene: EditorScene, ref: PartRef, offer: StepOffer): PartActions {
  return ref.piece === undefined ? roomActions(scene, ref, offer) : pieceActions(scene, ref, offer);
}
