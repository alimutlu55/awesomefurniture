import type { SpecProblem, SpecRoomStep } from '../../domain/spec/design-spec';
import { STUDIO_LIMITS as L, wallFace, wallLine, type Studio } from '../../domain/studio/studio';
import { mergeCorners, moveCorner, moveOpening2D, moveWall, removeOpening, removeWall, setDoorOperation, setOpeningSize, setWallSize, splitWall } from '../../domain/studio/studio-edit';
import { removeStudioCorner, stepStudioWall } from '../../domain/studio/studio-plan';
import { flipCeiling, removeCeiling, setCeilingDepth } from '../../domain/studio/studio-ceiling';
import { DEFAULT_SKIRTING, SKIRTING_LIMITS, setSkirting } from '../../domain/studio/skirting';
import { addRoomBeside } from '../../domain/studio/studio-rooms';
import { STUDIO_TEMPLATES, createStudio, rectangleStudio } from '../../domain/studio/studio-templates';
import { drawWall, faceRooms, joinFreeEnd, planPoint } from '../../domain/studio/studio-draw';
import type { RoomBuild } from './build-spec-room';
import { oneOf } from './spec-step-types';

/**
 * What a person does to a room's own parts in Studio, one action each: a wall drawn between two points, a corner moved
 * or joined to another, a wall moved, made longer, thicker, stepped, split or taken out, a door or window moved, sized or
 * taken out, a ceiling shape changed, a second room. Each is the room edit the editor itself makes (studio-edit.ts,
 * studio-draw.ts), with the numbers given instead of a drag, checked as the editor checks it and refused with its reason.
 * Points are `[x, z]` on the floor in centimetres, as the report gives each corner.
 */
export type RoomField =
  /** A part of the room by its number in the report. */
  | { readonly is: 'wall' | 'corner' | 'opening' | 'ceiling'; readonly what?: string }
  | { readonly is: 'number'; readonly what: string; readonly min: number; readonly max: number; readonly optional?: true }
  | { readonly is: 'point'; readonly what: string }
  | { readonly is: 'choice'; readonly what: string; readonly names: readonly string[]; readonly means: Readonly<Record<string, string>>; readonly optional?: true };

type Point = readonly [number, number];
export interface RoomStepRun {
  readonly build: RoomBuild;
  readonly room: Studio;
  /** The parts the step names, by id. */
  readonly at: { readonly wall: string; readonly corner: string; readonly opening: string; readonly ceiling: string };
  readonly value: Readonly<Record<string, number | string | Point | undefined>>;
}
export interface RoomStepDef {
  readonly key: string;
  readonly does: string;
  readonly fields: Readonly<Record<string, RoomField>>;
  /** The person's tools this step stands for, as `part:tool`. */
  readonly tools: readonly string[];
  /** What is said when the editor refuses it without a word. */
  readonly refusal: string;
  /** What a person does with their hands where no tool stands for it: a drag in the plan. */
  readonly hand?: string;
  /** An example's values beside the parts it names, for the room as it is: one the room takes. */
  readonly sample?: (room: Studio, at: Readonly<Partial<Record<RoomPart, string>>>) => Readonly<Record<string, number | string | Point>>;
  /** Whether a part of the room (by its id) takes this step as it is, or why not: asked before it is offered for that part. */
  readonly takes?: (room: Studio, id: string) => true | string;
  /** The room as edited (committed by the editor's own `editStudio`, which checks it), a reason it is refused, null
   * where the edit does not apply, or true when it ran a command of the editor's itself. */
  run(step: RoomStepRun): Studio | string | null | true;
}

export const PREFIX = { wall: 'w', corner: 'c', opening: 'o', ceiling: 'k' } as const;
export type RoomPart = keyof typeof PREFIX;
const point = (p: Point) => ({ x: p[0], z: p[1] });
const num = (v: unknown) => typeof v === 'number' ? v : undefined;
const r1 = (v: number) => Math.round(v * 10) / 10;
/** A wall's front face, by the wall's id. */
const faceOf = (room: Studio, id: string | undefined) => { const w = room.walls.find(x => x.id === id); return w ? wallFace(room, w) : null; };
/** The stretches of a wall no door or window is in, along its front face, the longest first; none where it has no face. */
function clearOf(room: Studio, id: string | undefined): readonly { readonly from: number; readonly to: number }[] {
  const face = faceOf(room, id), out: { from: number; to: number }[] = [];
  let at = 0;
  for (const o of face ? room.openings.filter(x => x.wall === id).sort((a, b) => a.offset - b.offset) : []) {
    const from = o.offset - o.width / 2 - face!.start;
    if (from > at) out.push({ from: at, to: from });
    at = Math.max(at, from + o.width);
  }
  if (face && face.length > at) out.push({ from: at, to: face.length });
  return out.sort((a, b) => b.to - b.from - (a.to - a.from));
}
const clearMiddle = (room: Studio, id: string | undefined) => { const q = clearOf(room, id)[0]; return q ? r1((q.from + q.to) / 2) : 0; };
const hasOpening = (room: Studio, walls: readonly { readonly id: string }[]) => room.openings.some(o => walls.some(w => w.id === o.wall));
const THICK = { is: 'number', what: 'Its thickness, cm', min: L.minThickness, max: L.maxThickness, optional: true } as const;
const HIGH = { is: 'number', what: 'Its height, cm', min: L.minHeight, max: L.maxHeight, optional: true } as const;
const size = (value: RoomStepRun['value']) => ({ ...(num(value.thickness) === undefined ? {} : { thickness: num(value.thickness)! }), ...(num(value.height) === undefined ? {} : { height: num(value.height)! }) });

export const ROOM_STEPS: readonly RoomStepDef[] = [
  { key: 'add-wall', does: 'Draws a wall from one point to another, at any angle. An end on a corner joins it; an end on a wall (its face or its middle) splits that wall there and joins it, so rooms close. '
      + 'A new wall takes the room\'s thickness and height unless given its own.',
    fields: { from: { is: 'point', what: 'Where it starts, [x, z]' }, to: { is: 'point', what: 'Where it ends, [x, z]' }, thickness: THICK, height: HIGH }, tools: ['wall:new'],
    // The example: from the middle of the longest stretch without a door or window, two metres into the room square to it.
    sample: room => {
      const longest = (id: string) => { const q = clearOf(room, id)[0]; return q ? q.to - q.from : 0; }, w = [...room.walls].sort((a, b) => longest(b.id) - longest(a.id))[0];
      const l = w && wallLine(room, w), along = l ? (faceOf(room, w.id)?.start ?? 0) + clearMiddle(room, w.id) : 0, mid = l && { x: l.a.x + l.ux * along, z: l.a.z + l.uz * along };
      return l && mid ? { from: [r1(mid.x), r1(mid.z)], to: [r1(mid.x + l.nx * 200), r1(mid.z + l.nz * 200)] } : { from: [0, 0], to: [300, 0] };
    }, refusal: 'A wall cannot be drawn there.',
    run: ({ build, room, value }) => {
      const like = room.walls[0], given = size(value);
      const drawn = drawWall(build.studioCtx, room, planPoint(room, point(value.from as Point)), planPoint(room, point(value.to as Point)), 1,
        { thickness: given.thickness ?? like?.thickness ?? 12, height: given.height ?? like?.height ?? 260 });
      return drawn ? faceRooms({ ...drawn, template: 'custom' }) : 'A wall needs two ends apart: both points are the same corner.';
    } },
  { key: 'move-corner', does: 'Moves a corner to a point: every wall that meets there stretches with it, doors and windows keep their place. A free wall end moved onto a corner or a wall joins it.',
    fields: { corner: { is: 'corner' }, to: { is: 'point', what: 'Where it goes, [x, z]' } }, tools: [], hand: 'A corner dragged in the plan.',
    sample: (room, at) => { const c = room.corners.find(x => x.id === at.corner); return { to: [r1((c?.x ?? 0) + 20), r1(c?.z ?? 0)] }; }, refusal: 'The corner cannot go there.',
    run: ({ build, room, at, value }) => {
      const to = planPoint(room, point(value.to as Point));
      return joinFreeEnd(build.studioCtx, room, at.corner, to, 1)?.room ?? moveCorner(build.studioCtx, room, at.corner, to.x, to.z);
    } },
  { key: 'join-corners', does: 'Joins a corner into another: the walls that ended at it end at the other, which closes a room there.',
    fields: { corner: { is: 'corner' }, into: { is: 'corner' } }, tools: [], hand: 'A corner dragged onto another in the plan.', refusal: 'Those corners cannot be joined.',
    run: ({ build, room, at, value }) => {
      const into = room.corners.find(c => c.id === PREFIX.corner + value.into), moved = into && moveCorner(build.studioCtx, room, at.corner, into.x, into.z);
      return into && moved ? mergeCorners(build.studioCtx, moved, at.corner, into.id) : `The room has no corner ${String(value.into)}.`;
    } },
  { key: 'remove-corner', does: 'Takes out a corner where two walls meet: they become one straight wall between their far ends.',
    fields: { corner: { is: 'corner' } }, tools: [], hand: 'A corner taken out in the plan.', refusal: 'Only a corner where exactly two walls meet is taken out, and the doors and windows of those walls first.',
    takes: (room, id) => { const met = room.walls.filter(w => w.a === id || w.b === id); return met.length !== 2 ? 'Only a corner where exactly two walls meet is taken out.'
      : room.corners.length <= 3 ? 'A room keeps at least three corners.' : hasOpening(room, met) ? 'Take the doors and windows of its two walls out first.' : true; },
    run: ({ room, at }) => removeStudioCorner(room, at.corner) },
  { key: 'move-wall', does: 'Moves a wall square to itself by `by` cm: towards its front (the side a piece against it stands on), or away with a negative number. The walls joined to it stretch; pieces against it go with it.',
    fields: { wall: { is: 'wall' }, by: { is: 'number', what: 'How far, cm (negative: away from its front)', min: -L.maxWallLength, max: L.maxWallLength } }, tools: [], hand: 'A wall dragged in the plan.',
    sample: () => ({ by: 20 }), refusal: 'The wall cannot move there.',
    run: ({ build, room, at, value }) => {
      const { commands, scene } = build, carried = commands.standingAgainst(at.wall), next = moveWall(build.studioCtx, room, at.wall, num(value.by) ?? 0);
      const problem = next ? commands.studioProblem(next, carried) : null;
      if (!next || problem) return problem;
      scene.studio = next;
      commands.carryWardrobes(carried, next);
      return true;
    } },
  { key: 'wall-length', does: 'Sets a wall\'s length inside the room, as its Length field does: a free end moves; else the wall joined to its end moves, so the room stays square.',
    fields: { wall: { is: 'wall' }, length: { is: 'number', what: 'Its length inside the room, cm', min: L.minWallLength, max: L.maxWallLength } }, tools: ['studio:room-size'],
    sample: (room, at) => ({ length: r1((faceOf(room, at.wall)?.length ?? 380) + 20) }), refusal: 'The wall cannot be that long there.',
    run: ({ build, room, at, value }) => {
      const face = wallFace(room, room.walls.find(w => w.id === at.wall)!);
      return (face && Math.abs(face.length - num(value.length)!) < .05) || build.commands.resizeWallLength(at.wall, num(value.length)!) ? true : null;
    } },
  { key: 'wall-size', does: 'Sets one wall\'s thickness or height.', fields: { wall: { is: 'wall' }, thickness: THICK, height: HIGH }, tools: ['wall:wall-size'],
    sample: () => ({ thickness: 10 }), refusal: 'The wall cannot be that size.', run: ({ build, room, at, value }) => setWallSize(build.studioCtx, room, at.wall, size(value)) },
  { key: 'step-wall', does: 'Steps a wall forward from a point along it (`at` cm from its left end inside; its middle when left out) by `depth` cm: a recess or a chimney breast.',
    fields: { wall: { is: 'wall' }, at: { is: 'number', what: 'Where along the wall, cm from its left end inside', min: 0, max: L.maxWallLength, optional: true },
      depth: { is: 'number', what: 'How far it steps towards its front, cm (negative: back)', min: -300, max: 300, optional: true } }, tools: [], hand: 'A wall stepped in the plan.',
    takes: (room, id) => hasOpening(room, [{ id }]) ? 'A wall is stepped with no door or window on it: take them out first.' : (faceOf(room, id)?.length ?? 0) < 80 ? 'It needs 80 cm of length.' : true,
    sample: (room, at) => ({ at: r1((faceOf(room, at.wall)?.length ?? 200) / 2), depth: 50 }), refusal: 'The wall cannot be stepped there: it needs 80 cm of length, each part its least length, and no door or window on it.',
    run: ({ room, at, value }) => {
      const w = room.walls.find(x => x.id === at.wall)!, face = wallFace(room, w), line = wallLine(room, w);
      const fraction = num(value.at) !== undefined && face && line?.length ? (face.start + num(value.at)!) / line.length : .5;
      return stepStudioWall(room, at.wall, num(value.depth) ?? 50, fraction);
    } },
  { key: 'split-wall', does: 'Splits a wall in two at a point along it (`at` cm from its left end inside; its middle when left out), so each part is its own wall, numbered after the others.',
    fields: { wall: { is: 'wall' }, at: { is: 'number', what: 'Where along the wall, cm from its left end inside', min: 0, max: L.maxWallLength, optional: true } }, tools: ['wall:split'],
    sample: (room, at) => ({ at: clearMiddle(room, at.wall) }), refusal: 'The wall cannot be split there: each part must keep its least length.',
    run: ({ build, room, at, value }) => {
      // Along a wall is measured inside the room, as everywhere in a spec; the wall itself is split along its own line.
      const face = wallFace(room, room.walls.find(w => w.id === at.wall)!);
      return splitWall(build.studioCtx, room, at.wall, num(value.at) !== undefined && face ? face.start + num(value.at)! : undefined);
    } },
  { key: 'remove-wall', does: 'Takes a wall out, with its doors and windows.', fields: { wall: { is: 'wall' } }, tools: ['wall:remove'],
    refusal: 'That wall cannot be taken out.', run: ({ build, room, at }) => removeWall(build.studioCtx, room, at.wall) },
  { key: 'move-opening', does: 'Moves a door or window along its wall (`from`: its left edge from the wall\'s left end inside) or, a window, up and down (`sill`).',
    fields: { opening: { is: 'opening' }, from: { is: 'number', what: 'Its left edge from the wall\'s left end inside, cm', min: 0, max: L.maxWallLength, optional: true },
      sill: { is: 'number', what: 'A window\'s sill above the floor, cm', min: 0, max: L.maxHeight, optional: true } }, tools: [], hand: 'A door or window dragged along its wall.',
    sample: (room, at) => { const o = room.openings.find(x => x.id === at.opening), face = o && faceOf(room, o.wall); return { from: o && face ? r1(o.offset - o.width / 2 - face.start) : 0 }; }, refusal: 'It cannot go there on its wall.',
    run: ({ build, room, at, value }) => {
      const o = room.openings.find(x => x.id === at.opening)!, w = room.walls.find(x => x.id === o.wall)!, face = wallFace(room, w);
      const offset = num(value.from) !== undefined && face ? face.start + num(value.from)! + o.width / 2 : o.offset;
      const moved = moveOpening2D(build.studioCtx, room, o.id, offset, num(value.sill)), now = moved?.openings.find(x => x.id === o.id);
      // The edit keeps it on its wall; said, not done, where that is not the place asked.
      if (now && face && Math.abs(now.offset - offset) > .1) return `It stays on its wall: its left edge can be ${Math.round((now.offset - o.width / 2 - face.start) * 10) / 10} cm from the wall's left end there.`;
      if (now && num(value.sill) !== undefined && Math.abs(now.sill - num(value.sill)!) > .1) return o.kind === 'window' ? `Its sill can be ${now.sill} cm there.` : 'Only a window moves up and down.';
      return moved;
    } },
  { key: 'size-opening', does: 'Sets a door\'s or window\'s width, height or sill; its middle stays where it is.',
    fields: { opening: { is: 'opening' }, width: { is: 'number', what: 'Its width, cm', min: 10, max: L.maxWallLength, optional: true },
      height: { is: 'number', what: 'Its height, cm', min: 10, max: L.maxHeight, optional: true }, sill: { is: 'number', what: 'Its sill above the floor, cm', min: 0, max: L.maxHeight, optional: true } },
    tools: ['opening:opening-size'], sample: (room, at) => ({ width: room.openings.find(x => x.id === at.opening)?.width ?? 90 }), refusal: 'It cannot be that size on its wall.',
    run: ({ build, room, at, value }) => setOpeningSize(build.studioCtx, room, at.opening, Object.fromEntries((['width', 'height', 'sill'] as const).flatMap(k => num(value[k]) === undefined ? [] : [[k, num(value[k])]]))) },
  { key: 'door-opens', does: 'Sets a room door\'s hinge side (seen from inside the room) and the way it opens.',
    fields: { opening: { is: 'opening' }, hinge: { ...oneOf('Its hinge side', { left: 'Hinges on its left, seen from inside the room.', right: 'Hinges on its right, seen from inside the room.' }), optional: true },
      swing: { ...oneOf('The way it opens', { in: 'Into the room.', out: 'Out of the room.' }), optional: true } },
    tools: ['opening:door-opens'], takes: (room, id) => room.openings.find(o => o.id === id)?.kind === 'door' ? true : 'Only a door has hinges.', sample: () => ({ hinge: 'right', swing: 'in' }), refusal: 'Only a door has hinges.',
    run: ({ build, room, at, value }) => setDoorOperation(build.studioCtx, room, at.opening, { hinge: value.hinge as 'left' | 'right' | undefined, swing: value.swing as 'in' | 'out' | undefined }) },
  { key: 'remove-opening', does: 'Takes a door or window out of its wall.', fields: { opening: { is: 'opening' } }, tools: ['opening:remove'],
    refusal: 'That opening cannot be taken out.', run: ({ build, room, at }) => removeOpening(build.studioCtx, room, at.opening) },
  { key: 'ceiling-depth', does: 'Sets how far a ceiling shape (stairs, a slope, a boxing) reaches into the room from its wall.',
    fields: { ceiling: { is: 'ceiling' }, depth: { is: 'number', what: 'How far into the room, cm', min: L.minCeilingDepth, max: L.maxWallLength } }, tools: ['ceiling:ceiling-size'],
    sample: (room, at) => ({ depth: room.ceilings?.find(c => c.id === at.ceiling)?.depth ?? 120 }), refusal: 'It cannot reach that far there.', run: ({ room, at, value }) => setCeilingDepth(room, at.ceiling, num(value.depth)!) },
  { key: 'flip-ceiling', does: 'Turns a ceiling shape that runs along its wall end for end.', fields: { ceiling: { is: 'ceiling' } }, tools: ['ceiling:flip'],
    refusal: 'Only a ceiling that runs along its wall (stairs, a box) is turned round.', run: ({ room, at }) => flipCeiling(room, at.ceiling) },
  { key: 'remove-ceiling', does: 'Takes a ceiling shape out.', fields: { ceiling: { is: 'ceiling' } }, tools: ['ceiling:remove'],
    refusal: 'That ceiling shape cannot be taken out.', run: ({ room, at }) => removeCeiling(room, at.ceiling) },
  { key: 'skirting', does: 'Sets the skirting board along the foot of the walls, which is taken off where furniture stands in it: its height and thickness, or none (`board`).'
    + ` A room starts with one ${DEFAULT_SKIRTING.height} cm high and ${DEFAULT_SKIRTING.thickness} cm thick.`,
    fields: { board: { ...oneOf('Whether the walls have one', { on: 'They have one.', none: 'They have none.' }), optional: true },
      height: { is: 'number', what: 'Its height, cm', min: SKIRTING_LIMITS.minHeight, max: SKIRTING_LIMITS.maxHeight, optional: true },
      thickness: { is: 'number', what: 'Its thickness, cm', min: SKIRTING_LIMITS.minThickness, max: SKIRTING_LIMITS.maxThickness, optional: true } }, tools: ['studio:room-size'],
    sample: () => ({ height: 12, thickness: 1.8 }), refusal: 'The skirting board cannot be that size.',
    run: ({ room, value }) => value.board === 'none' ? setSkirting(room, 'none') : setSkirting(room, size(value)) },
  { key: 'add-room', does: 'Adds another room beside the ones there, a metre off, as Add room does: a built-in shape by `template`, or a rectangle `width` by `depth` inside. Rooms that share walls are drawn with "add-wall".',
    fields: { template: { ...oneOf('A built-in room shape', Object.fromEntries(STUDIO_TEMPLATES.map(t => [t.id, t.description]))), optional: true },
      width: { is: 'number', what: 'A rectangle\'s inside width, cm', min: L.minWallLength, max: L.maxWallLength, optional: true },
      depth: { is: 'number', what: 'A rectangle\'s inside depth, cm', min: L.minWallLength, max: L.maxWallLength, optional: true } }, tools: ['studio:new'],
    sample: () => ({ width: 300, depth: 300 }), refusal: 'There is no free space beside these rooms.',
    run: ({ build, room, value }) => {
      const like = room.walls[0], added = typeof value.template === 'string' ? createStudio(value.template as never)
        : num(value.width) !== undefined && num(value.depth) !== undefined ? rectangleStudio(num(value.width)!, num(value.depth)!, like?.height, like?.thickness) : null;
      if (!added) return 'Give "template", or a "width" and a "depth".';
      const result = addRoomBeside(room, added, next => build.commands.studioProblem(next));
      return result.studio ?? result.reason;
    } },
];

const NOUN = { wall: 'wall', corner: 'corner', opening: 'door or window', ceiling: 'ceiling shape' } as const;
/** A field that names a part of the room by its number. */
export const isPart = (field: RoomField): field is Extract<RoomField, { is: RoomPart }> => field.is in PREFIX;
const partsOf = (room: Studio, part: keyof typeof PREFIX) => ({ wall: room.walls, corner: room.corners, opening: room.openings, ceiling: room.ceilings ?? [] })[part];
/** The numbers of a room's parts of one kind, as the report gives them. */
export const roomPartNumbers = (room: Studio, part: keyof typeof PREFIX): number[] => partsOf(room, part).map(x => Number(x.id.slice(1))).filter(Number.isFinite);

/** A step's fields checked against the room as it is: the parts it names by id and its values, or the first problem. */
function readStep(def: RoomStepDef, step: SpecRoomStep, room: Studio, path: string): { at: RoomStepRun['at']; value: RoomStepRun['value'] } | SpecProblem {
  const extra = Object.keys(step).find(key => key !== 'do' && !(key in def.fields));
  if (extra) return { path: `${path}.${extra}`, message: `"${def.key}" takes ${Object.keys(def.fields).map(f => `"${f}"`).join(', ')}.` };
  const at = { wall: '', corner: '', opening: '', ceiling: '' }, value: Record<string, number | string | Point | undefined> = {};
  for (const [name, field] of Object.entries(def.fields)) {
    const given = step[name], where = `${path}.${name}`;
    if (isPart(field)) {
      const id = PREFIX[field.is] + String(given), there = roomPartNumbers(room, field.is);
      if (typeof given !== 'number' || !partsOf(room, field.is).some(x => x.id === id)) {
        const asked = typeof given === 'number' ? ` ${given}` : '';
        return { path: where, message: there.length ? `The room has no ${NOUN[field.is]}${asked}: it has ${there.join(', ')}, as view_design lists them.` : `The room has no ${NOUN[field.is]}.` };
      }
      // The first field of its kind names the part the step is done to; a second (a corner joined `into` another) is a value.
      if (at[field.is]) value[name] = given; else at[field.is] = id;
      continue;
    }
    if (given === undefined) {
      if ('optional' in field && field.optional) continue;
      return { path: where, message: `"${def.key}" needs "${name}": ${field.what}.` };
    }
    if (field.is === 'point') {
      if (!Array.isArray(given) || given.length !== 2 || !given.every(n => typeof n === 'number' && Number.isFinite(n))) return { path: where, message: `Give "${name}" as [x, z] in cm, as view_design gives each corner.` };
    } else if (field.is === 'number') {
      if (typeof given !== 'number' || given < field.min || given > field.max) return { path: where, message: `${field.what}: ${field.min}–${field.max}.` };
    } else if (typeof given !== 'string' || !field.names.includes(given)) {
      return { path: where, message: `${field.what}: ${field.names.map(n => `"${n}"`).join(', ')}.` };
    }
    value[name] = given as number | string | Point;
  }
  return { at, value };
}

/** The room's own steps, in order, each by the editor's room edit. Stops at the first that fails, with its reason. */
export function buildRoomSteps(build: RoomBuild, steps: readonly SpecRoomStep[] | undefined): void {
  for (const [k, step] of (steps ?? []).entries()) {
    const path = `room.steps[${k}]`, def = ROOM_STEPS.find(s => s.key === step.do), room = build.scene.studio;
    if (!def) return void build.problems.push({ path: path + '.do', message: `There is no room step "${String(step.do)}". The room's steps are: ${ROOM_STEPS.map(s => s.key).join(', ')}.` });
    if (!room) return void build.problems.push({ path, message: 'This needs a room: add one under "room".' });
    const read = readStep(def, step, room, path);
    if ('message' in read) return void build.problems.push(read);
    build.listen();
    const done = def.run({ build, room, at: read.at, value: read.value });
    // A step's own reason when it gives one; without it, what the editor said, or the step's usual refusal.
    if (typeof done === 'string' || done === null) return void build.problems.push({ path, message: typeof done === 'string' ? done : build.heard() ?? def.refusal });
    if (done !== true && !build.commands.editStudio(() => done) && JSON.stringify(done) !== JSON.stringify(room)) {
      return void build.problems.push({ path, message: build.heard() ?? def.refusal });
    }
    // Pieces under a ceiling shape, or beside a wall that moved, follow the room as they do when a person edits it.
    if (build.scene.wardrobes.length) build.commands.followCeilings(true);
  }
}
