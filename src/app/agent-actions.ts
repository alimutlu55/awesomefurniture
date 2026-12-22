import { wallFace } from '../domain/studio/studio';
import type { EditorScene, EditorState } from '../application/projects/editor-scene';
import { AGENT_STEPS, runSpecSteps, type SpecStepDef, type StepOffer } from '../application/spec/spec-steps';
import { createSpecFit } from '../application/spec/build-spec-fit';
import { createPieceView } from '../application/spec/piece-view';
import type { StepField } from '../application/spec/spec-step-types';
import { allowedRange, catalogQuery, LISTED_VALUES } from '../application/spec/step-values';
import { ROOM_STEPS, PREFIX, isPart, roomPartNumbers, type RoomPart, type RoomStepDef } from '../application/spec/room-steps';
import { hangsOnWall } from '../domain/furniture/piece-stand';
import { roomHeight } from '../domain/studio/studio';
import { addFields, addable } from './agent-add-fields';
import { cabinetDoors } from '../domain/wardrobe/door-layout';
import { leafKey } from '../domain/wardrobe/front-styles';
import { isWorktopFixture } from '../domain/kitchen/kitchen-units';
import { createWardrobeGeometry } from '../domain/geometry/wardrobe-geometry.js';
import { PERSON_HEIGHT } from '../domain/ergonomics/working-heights';
import { MAX_REACH, MIN_REACH } from '../domain/wardrobe/max-reach';
import type { StudioContext } from '../domain/catalog/studio-context';

/**
 * What can be done to one part of a design now, as the editor's tools would offer it (the `actions` tool): each action
 * with every field it takes, what a number may be on this part (its range, or the list a business allows) and every value
 * a choice takes here (or the catalog query that lists a long one); and the actions that cannot be done now, each with
 * the editor's reason. Read from the step registry (AGENT_STEPS, ROOM_STEPS): a new step is offered here with no change.
 */
export interface PartRef {
  readonly part?: 'room' | undefined;
  readonly wall?: number | undefined;
  readonly corner?: number | undefined;
  readonly opening?: number | undefined;
  readonly ceiling?: number | undefined;
  readonly piece?: number | undefined;
  readonly bay?: number | undefined;
  readonly fitting?: number | undefined;
  readonly board?: number | undefined;
  readonly door?: string | undefined;
  /** One of the things the room's `add` takes, set out in full; without it the room's answer names their fields only. */
  readonly add?: string | undefined;
}
type Param = Readonly<Record<string, unknown>>;
export interface ActionOffer { readonly do: string; readonly does: string; readonly fields: Readonly<Record<string, Param>> | readonly string[]; readonly example: Param }
export interface PartActions {
  readonly part: PartRef;
  readonly actions: readonly ActionOffer[];
  readonly notNow: readonly { readonly do: string; readonly why: string }[];
  /** The parts inside this one an action can name next (its bays, fittings, boards, doors). */
  readonly inside?: Param;
  /** How to have set out what this answer only names. */
  readonly more?: string;
}

/** The actions that are not steps of a registry: what each does, said once here for the actions tool and the guide. */
const OWN = {
  resize: 'Sets the piece\'s outside width, height or depth (cm). What stands beside it, the walls and the ceiling stop it, with the reason.',
  move: 'Stands the piece against a wall, its left side `from` cm along the wall inside the room (`side: "back"` for the wall\'s other face), or anywhere on the floor with `place`: its middle (x, z) and its turn in degrees. '
    + 'A piece that hangs goes up and down with `bottom`.',
  remove: 'Takes the piece out of the design.',
  'fit-to-wall': 'Makes a kitchen row as long as its wall has room for, done last: its cabinets share the length, a gap a whole cabinet fits in gets one, and the wall cabinets follow. '
    + 'Name any cabinet of the row. Any other piece fills the stretch between the walls or pieces on either side of it: at a wall it stops a filler strip\'s width short, '
    + 'so it can be put in, the strip closes the gap, and its doors are made equally wide.',
  paint: 'Paints a wall, or every wall without `wall`.',
  person: 'Says who the design is for: with `height`, how tall they are, kitchens, desks and benches added from then on take heights '
    + 'that suit them, and wardrobes are planned within their reach; `reach` sets the highest they reach on its own. '
    + '`fit: true` sets the kitchens, desks and benches already there to those heights, every one or none.',
  'change-fixture': 'Changes a fixture (by its number in view_design) as `room.fixtures` changes one, moves it along its wall with `at`, or takes it out with "remove": true.',
  'change-furnishing': 'Changes a furnishing (by its number in view_design), moves and turns it with `place` (x, z, turn), or takes it out with "remove": true.',
} as const;
/** What `add` puts in a room: the spec's name for it, the catalog topic that lists its ids, and what it does. */
const ADDS = [
  { what: 'wardrobe', topic: 'shapes', does: 'Adds a wardrobe, open and empty; with "steps" ("bays", then "place-fitting" in each) its inside is set out in the same call.',
    example: (wall: number) => ({ against: wall, from: 0, width: 150, height: 240, depth: 60 }) },
  { what: 'storage', topic: 'storage-pieces', does: 'Adds a storage piece (chest, sideboard, TV unit…).', example: (wall: number) => ({ piece: 'chest', against: wall }) },
  { what: 'kitchen', topic: 'kitchen-units', does: 'Adds a kitchen unit, joined to the run on its wall.', example: (wall: number) => ({ unit: 'base', against: wall }) },
  { what: 'set', topic: 'sets', does: 'Adds a ready-made set of pieces on a wall; the catalog says the floor each takes.', example: (wall: number) => ({ set: 'kitchen-straight', against: wall }) },
  { what: 'fixture', topic: 'fixtures', does: 'Adds a toilet, basin or other fixture on a wall, its middle `at` cm along it.', example: (wall: number) => ({ kind: 'basin', wall, at: 60 }) },
  { what: 'furnishing', topic: 'furnishings', does: 'Adds a bed, rug or other loose furniture: with `wall`, its back to that wall (`at`: its middle along it); else where there is room.',
    example: (wall: number) => ({ kind: 'bed', type: 'double', wall }) },
  { what: 'opening', topic: null, does: 'Adds a door, window or archway to a wall: by the wall and how far along it, or at a point of the plan (`at`).',
    example: (wall: number) => ({ kind: 'window', wall, from: 100, width: 120, height: 120, sill: 90 }) },
  { what: 'ceiling', topic: null, does: 'Adds a ceiling shape that comes down along a wall (stairs, a slope, a boxing), with its own profile points where given.',
    example: (wall: number) => ({ wall, shape: 'stairs' }) },
] as const;

const kindOfPart = (ref: PartRef) => ref.fitting !== undefined ? 'fitting' : ref.board !== undefined ? 'board' : ref.door !== undefined ? 'door' : ref.bay !== undefined ? 'bay' : 'piece';
/** The part a step is done to: the most specific reference among its fields. */
const stepPart = (def: SpecStepDef): 'piece' | 'bay' | 'fitting' | 'board' | 'door' => {
  const fields = Object.values(def.fields).map(f => f.is);
  return fields.includes('fitting') ? 'fitting' : fields.includes('board') ? 'board' : fields.includes('door') ? 'door' : fields.includes('bay') ? 'bay' : 'piece';
};
const WALL_SIDE_MEANS = { front: 'The face the wall\'s length is read along.', back: 'The face behind it, in the room at its back.' };
const REFS = new Set(['bay', 'fitting', 'board', 'door']);
/** Steps that take no value and are quick to try: tried on a copy, so one the editor would refuse is listed with its reason. */
const tryable = (def: SpecStepDef) => !def.room && def.key !== 'fill-bay' && Object.values(def.fields).every(f => REFS.has(f.is));

/** What each of a choice's values is, in the words of the step. */
function meaning(field: StepField, values: readonly string[], design: EditorState, offer: StepOffer, door?: string): { readonly means?: Readonly<Record<string, string>> } {
  const means = field.is !== 'choice' ? {} : typeof field.means === 'function' ? field.means(design, offer, door) : field.means ?? {}, told = values.flatMap(v => means[v] ? [[v, means[v]] as const] : []);
  return told.length ? { means: Object.fromEntries(told) } : {};
}
function fieldOffer(field: StepField, design: EditorState, offer: StepOffer, bay: number, door?: string): Param | null {
  if (REFS.has(field.is)) return null;
  if (field.is === 'number') {
    const range = allowedRange(field, design, offer), whole = field.whole && range.kind !== 'list' ? { values: Array.from({ length: range.max - range.min + 1 }, (_, n) => range.min + n) } : null;
    return { type: 'number', what: field.what, ...(range.kind === 'list' ? { values: range.values } : whole ?? { min: range.min, max: range.max }),
      ...(field.optional ? { optional: true } : {}) };
  }
  if (field.is !== 'choice') return null;
  const values = field.of(design, offer, bay, { door }), notes = field.notes?.(design, offer, door) ?? {}, refused = field.refused?.(design, offer, bay) ?? {};
  // A short list whose values do not say what they are says where they do.
  const listed = values.length <= LISTED_VALUES ? { values, ...(field.topic ? { catalog: { topic: field.topic } } : {}) } : { count: values.length, catalog: catalogQuery(field, {}), first: values.slice(0, 10) };
  return { type: 'choice', what: field.what, ...listed, ...meaning(field, values, design, offer, door), ...(Object.keys(notes).length ? { notes } : {}), ...(Object.keys(refused).length ? { notNow: refused } : {}),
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
      if (distinct > 1) fields[name] = { ...fields[name], values: undefined, count: undefined, first: undefined, by: { [other]: by }, ...meaning(field, [...new Set(Object.values(by).flat())], design, offer) };
    }
  }
}

function stepOffer(def: SpecStepDef, design: EditorState, offer: StepOffer, ref: PartRef): ActionOffer | { why: string } {
  const applies = def.applies?.(design, offer) ?? true;
  if (applies !== true) return { why: applies };
  const bay = (ref.bay ?? 1) - 1, fields: Record<string, Param> = {}, example: Record<string, unknown> = { do: def.key, piece: ref.piece };
  const item = design.secs[bay]?.[(ref.fitting ?? 1) - 1];
  for (const [name, field] of Object.entries(def.fields)) {
    if ('has' in field && field.has && item && !field.has(item)) continue;
    if (field.is === 'bay') example.bay = ref.bay;
    else if (field.is === 'fitting') example.fitting = ref.fitting;
    else if (field.is === 'board') example.board = ref.board;
    else if (field.is === 'door') example.door = ref.door;
    const described = fieldOffer(field, design, offer, bay, ref.door);
    if (!described) continue;
    fields[name] = described;
    if (!('optional' in described)) example[name] = Array.isArray(described.values) ? described.values[0] : 'min' in described ? described.min : (described.first as unknown[] | undefined)?.[0];
  }
  followed(def, fields, design, offer, bay);
  // A choice that follows another (a method of its family) takes the first value of the one the example names.
  for (const [name, field] of Object.entries(fields)) {
    const [other, by] = Object.entries(field.by ?? {})[0] ?? [];
    if (other && by && !field.optional && example[name] === undefined) example[name] = by[String(example[other])]?.[0];
  }
  const at = { bay, fitting: (ref.fitting ?? 1) - 1, board: (ref.board ?? 1) - 1, door: ref.door ?? '', leaf: ref.door ?? '', leafGiven: false };
  const fits = def.fits?.(design, at, offer) ?? true;
  if (fits !== true) return { why: fits };
  Object.assign(example, def.sample?.(design, at, offer));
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
  // A part the piece does not have takes nothing: said once, with what the piece has.
  const fittings = design.secs[(ref.bay ?? 1) - 1]?.length ?? 0, boards = design.dividers?.length ?? 0;
  const absent = ref.bay !== undefined && !(ref.bay >= 1 && ref.bay <= design.n) ? `There is no bay ${ref.bay}: the piece has ${design.n}.`
    : ref.fitting !== undefined && !(ref.fitting >= 1 && ref.fitting <= fittings) ? `There is no fitting ${ref.fitting} in bay ${ref.bay ?? 1}: it has ${fittings}.`
      : ref.board !== undefined && !(ref.board >= 1 && ref.board <= boards) ? `There is no board ${ref.board}: the piece has ${boards} loose board${boards === 1 ? '' : 's'}.` : null;
  if (absent) return { part: ref, actions: [], notNow: [{ do: '', why: absent }] };
  for (const def of AGENT_STEPS.filter(d => stepPart(d) === kind && (d.offeredOn?.(design) ?? true))) {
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
    const at = (value: number) => Math.round(value * 10) / 10, onTop = isWorktopFixture(design);
    const walls = (scene.studio?.walls ?? []).map(w => Number(w.id.replace(/^w/, '')));
    const bottom = { type: 'number' as const, min: 0, optional: true, what: 'How high its underside hangs off the floor', ...(scene.studio ? { max: Math.round((roomHeight(scene.studio) - design.h) * 10) / 10 } : {}) };
    const unfit = createSpecFit({ studioCtx: offer.studioCtx }).whyNotFitted(scene, cabinet);
    if (unfit) notNow.push({ do: 'fit-to-wall', why: unfit });
    actions.push(
      { do: 'resize', does: OWN.resize,
        example: { do: 'resize', piece: ref.piece, width: design.w },
        fields: Object.fromEntries(Object.entries(createPieceView({ studioCtx: offer.studioCtx }).pieceSizes(scene, cabinet)).map(([side, [min, max]]) => [side, { type: 'number', min, max, optional: true }])) },
      { do: 'move', does: OWN.move + (onTop ? ' It stays on a worktop: off one it is refused with the nearest place that works.' : ''),
        example: { do: 'move', piece: ref.piece, ...(onTop ? { place: { x: at(cabinet.x), z: at(cabinet.z), turn: at(cabinet.angle) } } : { against: walls[0] ?? 1, from: 0 }) },
        fields: { against: { type: 'choice', values: walls, optional: true }, side: { type: 'choice', values: ['front', 'back'], means: WALL_SIDE_MEANS, optional: true, what: 'The wall\'s face' },
          from: { type: 'number', min: 0, optional: true },
          ...(hangsOnWall(design) ? { bottom } : {}),
          place: { type: 'object', optional: true, what: 'Instead of a wall: {"x", "z", "turn"}, the middle of its footprint on the floor (the plan\'s x and z, cm) and the way it faces (degrees, 0 towards +z)' } } },
      ...(unfit ? [] : [{ do: 'fit-to-wall', does: OWN['fit-to-wall'], example: { do: 'fit-to-wall', piece: ref.piece }, fields: {} }]),
      { do: 'remove', does: OWN.remove, example: { do: 'remove', piece: ref.piece }, fields: {} },
    );
  }
  return { part: ref, actions, notNow, ...(kind === 'piece' ? { inside: inside(offer.studioCtx, design) } : {}) };
}

const ROOM_PARTS = ['wall', 'corner', 'opening', 'ceiling'] as const;
const PART_NAMES: Record<RoomPart, string> = { wall: 'wall', corner: 'corner', opening: 'door or window', ceiling: 'ceiling shape' };
/** What stands in the room and is changed by its number: the action, the name its number goes by, and its list. */
const STANDING = [{ do: 'change-fixture', what: 'fixture', list: 'fixtures' }, { do: 'change-furnishing', what: 'furnishing', list: 'furnishings' }] as const;
/** The part of the room a step is done to: the first it names, or the room itself. */
const roomStepPart = (def: RoomStepDef): RoomPart | 'room' => Object.values(def.fields).find(isPart)?.is ?? 'room';

/** The room's own actions and what can be added to it, each addition taking the design spec's own fields. Asked for one
 * wall, corner, door or window, or ceiling shape, only what is done to that part. */
function roomActions(scene: EditorScene, ref: PartRef, offer: StepOffer): PartActions {
  const room = scene.studio, numbers = (part: RoomPart) => room ? roomPartNumbers(room, part) : [], walls = numbers('wall');
  const scope = ROOM_PARTS.find(part => part !== 'wall' && ref[part] !== undefined) ?? (ref.wall !== undefined ? 'wall' : 'room');
  // An example stands its piece on the longest wall, where most things fit.
  const lengths = room ? room.walls.map(w => [Number(w.id.slice(1)), wallFace(room, w)?.length ?? 0] as const).sort((a, b) => b[1] - a[1]) : [];
  const roomiest = lengths[0]?.[0] || walls[0] || 1;
  const add = ({ what, topic, does, example }: typeof ADDS[number]): ActionOffer =>
    ({ do: 'add', does, fields: ref.add === undefined ? Object.keys(addFields(offer.studioCtx, what)) : { [what]: { type: 'object', fields: addFields(offer.studioCtx, what),
      what: `A ${what}, with these fields${topic ? `; its ids are in catalog {"topic":"${topic}"}` : ''}. A field that is itself an object is set out in guide {"topic":"spec"}` } },
      example: { do: 'add', [what]: example(ref.wall ?? roomiest) } });
  // One thing asked for by name is set out in full; the room's whole list names their fields, so it stays short enough to read.
  if (ref.add !== undefined) {
    return addable(ref.add) ? { part: ref, actions: ADDS.filter(a => a.what === ref.add).map(add), notNow: [] }
      : { part: ref, actions: [], notNow: [{ do: 'add', why: `"${ref.add}" is not added: ${ADDS.map(a => `"${a.what}"`).join(', ')} are.` }] };
  }
  const stepOffer = (step: RoomStepDef): ActionOffer => {
    const fields: Record<string, Param> = {}, example: Record<string, unknown> = { do: step.key };
    for (const [name, field] of Object.entries(step.fields)) {
      if (isPart(field)) {
        const there = numbers(field.is), given = ref[field.is];
        fields[name] = { type: 'choice', what: `A ${PART_NAMES[field.is]}, by its number in view_design {"part":"room"}`, values: there };
        // A second part of the same kind (the corner another is joined into) is another one than the first.
        example[name] = field.is in example ? there.find(n => n !== example[field.is]) : given ?? there[0];
      } else if (field.is === 'number') fields[name] = { type: 'number', what: field.what, min: field.min, max: field.max, ...(field.optional ? { optional: true } : {}) };
      else if (field.is === 'point') fields[name] = { type: 'point', what: `${field.what} on the floor, in cm: the plan's own x and z, as view_design {"part":"room"} gives each corner` };
      else fields[name] = { type: 'choice', what: field.what, values: field.names, means: field.means, ...(field.optional ? { optional: true } : {}) };
    }
    const named = Object.fromEntries(ROOM_PARTS.map(part => [part, typeof example[part] === 'number' ? PREFIX[part] + example[part] : undefined]));
    return { do: step.key, does: step.does, fields, example: { ...example, ...(room ? step.sample?.(room, named) : {}) } };
  };
  const steps = ROOM_STEPS.filter(step => scope === 'room' || roomStepPart(step) === scope);
  /** Why a step cannot be done now: no room, or none of the part it is done to. */
  const missing = (step: RoomStepDef) => {
    const part = roomStepPart(step);
    return !room ? 'The design has no room.' : part !== 'room' && !numbers(part).length ? `The room has no ${PART_NAMES[part]}.` : null;
  };
  const own: ActionOffer[] = scope !== 'room' && scope !== 'wall' ? [] : [
    ...ADDS.map(add),
    { do: 'paint', does: OWN.paint, example: { do: 'paint', wall: ref.wall ?? walls[0] ?? 1, color: '#e5e2d8', finish: 'matte' },
      fields: { wall: { type: 'choice', values: walls, optional: true }, color: { type: 'string', what: '"#rrggbb"' },
        paint: { type: 'string', what: 'a maker\'s paint id, catalog {"topic":"wall-paints"}', optional: true },
        finish: { type: 'string', what: 'catalog {"topic":"wall-paints","type":"finish"}', optional: true } } },
    ...(scope === 'wall' ? [] : [{ do: 'person', does: OWN.person, example: { do: 'person', height: PERSON_HEIGHT.usual },
      fields: { height: { type: 'number', min: PERSON_HEIGHT.least, max: PERSON_HEIGHT.most, optional: true, what: 'How tall the person is who uses it most, cm; null: no longer set' },
        reach: { type: 'number', min: MIN_REACH, max: MAX_REACH, optional: true, what: 'The highest they reach, cm; left out, it follows from `height`; null: no longer set' },
        fit: { type: 'choice', values: [true, false], optional: true, what: 'Whether what is there already takes the heights too' } } }]),
    ...(scope === 'wall' ? [] : STANDING.filter(s => room?.[s.list]?.length).map(s =>
      ({ do: s.do, does: OWN[s.do], fields: { [s.what]: { type: 'number' as const, min: 1, max: room![s.list]!.length } }, example: { do: s.do, [s.what]: 1, remove: true } }))),
  ];
  const none = scope === 'room' ? STANDING.filter(s => !room?.[s.list]?.length).map(s => ({ do: s.do, why: `The room has no ${s.what} to change: add one first.` })) : [];
  return {
    part: ref, notNow: [...steps.flatMap(step => { const why = missing(step); return why ? [{ do: step.key, why }] : []; }), ...none],
    actions: [...steps.filter(step => !missing(step)).map(stepOffer), ...own],
    ...(room && scope === 'room' ? { inside: Object.fromEntries(ROOM_PARTS.map(part => [part === 'opening' ? 'openings' : part + 's', numbers(part)])) } : {}),
    ...(own.length ? { more: 'An "add" lists the names of its fields: "add": "wardrobe" here sets out each one of a wardrobe\'s.' } : {}),
  };
}

/** Every action there is, by the part it is done to, with what it does: read from the step registries and this file's
 * own, for the guide (a new step is listed with no change). */
export type ActionPart = 'room' | RoomPart | 'piece' | 'bay' | 'fitting' | 'board' | 'door';
export function everyAction(): readonly { readonly part: ActionPart; readonly do: string; readonly does: string }[] {
  return [
    ...ADDS.map(a => ({ part: 'room' as const, do: 'add', does: `with "${a.what}": ${a.does}` })),
    ...ROOM_STEPS.map(step => ({ part: roomStepPart(step), do: step.key, does: step.does })),
    ...(['person', 'paint', 'change-fixture', 'change-furnishing'] as const).map(key => ({ part: 'room' as const, do: key, does: OWN[key] })),
    ...(['resize', 'move', 'fit-to-wall', 'remove'] as const).map(key => ({ part: 'piece' as const, do: key, does: OWN[key] })),
    ...AGENT_STEPS.map(step => ({ part: stepPart(step), do: step.key, does: step.does })),
  ];
}

export function partActions(scene: EditorScene, ref: PartRef, offer: StepOffer): PartActions {
  return ref.piece === undefined ? roomActions(scene, ref, offer) : pieceActions(scene, ref, offer);
}
