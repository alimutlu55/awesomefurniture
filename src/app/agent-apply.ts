import { ROOM_STEPS } from '../application/spec/room-steps';
import { SPEC_STEPS } from '../application/spec/spec-steps';
import type { SpecProblem } from '../domain/spec/design-spec';
import { ADD_LISTS, ROOM_ADD_LISTS } from './agent-add-fields';

/**
 * The `apply` tool's actions turned into the design spec's change (`edit` for pieces already there, `room` for the room's
 * own, the spec's lists for what is added), built by the same code as any change (checkSpecFor with `onto`), so an
 * action does what a spec does and is refused where a spec is. Each part of the change remembers the action it came from,
 * so a refusal names the action (`actions[2].decor`), not the spec.
 */
export type AgentAction = Readonly<Record<string, unknown>> & { readonly do: string };
export interface ChangeSpec {
  readonly spec: Record<string, unknown>;
  /** A path in the spec, and the action it came from. */
  readonly origins: readonly (readonly [string, number])[];
}

const ADDS = ADD_LISTS, ROOM_ADDS = ROOM_ADD_LISTS;
/** What `person` takes, and the spec's name for each. */
const PERSON: Readonly<Record<string, string>> = { height: 'personHeight', reach: 'maxReach', fit: 'fitHeights' };

export function changeSpec(actions: readonly AgentAction[]): ChangeSpec | { readonly problems: SpecProblem[] } {
  const spec: Record<string, any> = { specVersion: 1 }, origins: [string, number][] = [], edits = new Map<number, Record<string, any>>();
  const room = () => (spec.room ??= {});
  const list = (holder: Record<string, any>, key: string) => (holder[key] ??= []) as unknown[];
  const edit = (piece: number) => {
    if (!edits.has(piece)) { edits.set(piece, { piece }); list(spec, 'edit').push(edits.get(piece)); }
    return edits.get(piece)!;
  };
  const editPath = (piece: number) => `edit[${[...edits.keys()].indexOf(piece)}]`;
  for (const [index, action] of actions.entries()) {
    const { do: key, ...fields } = action, at = `actions[${index}]`;
    const piece = typeof fields.piece === 'number' ? fields.piece : undefined;
    const needsPiece = () => ({ problems: [{ path: at + '.piece', message: `"${key}" is done to a piece: give "piece", its number in view_design.` }] });
    if (key === 'undo') return { problems: [{ path: at, message: '"undo" goes alone: it takes the design back to before the last change.' }] };
    if (key === 'person') {
      const given = Object.keys(fields);
      if (!given.length || given.some(field => !Object.hasOwn(PERSON, field))) return { problems: [{ path: at, message: `"person" takes ${Object.keys(PERSON).map(k => `"${k}"`).join(', ')}.` }] };
      for (const field of given) { spec[PERSON[field]!] = fields[field]; origins.push([PERSON[field]!, index]); }
    } else if (key === 'add') {
      const what = Object.keys(fields).find(k => k in ADDS || k in ROOM_ADDS);
      if (!what || typeof fields[what] !== 'object') return { problems: [{ path: at, message: `"add" takes one of ${[...Object.keys(ADDS), ...Object.keys(ROOM_ADDS)].map(k => `"${k}"`).join(', ')}, as the design spec gives one.` }] };
      const holder = what in ADDS ? spec : room(), field = ADDS[what] ?? ROOM_ADDS[what]!, items = list(holder, field);
      origins.push([`${what in ADDS ? '' : 'room.'}${field}[${items.length}]`, index]);
      items.push(fields[what]);
    } else if (key === 'paint') {
      const items = list(room(), 'paint');
      origins.push([`room.paint[${items.length}]`, index]);
      items.push(fields);
    } else if (key === 'change-fixture' || key === 'change-furnishing') {
      const what = key.slice('change-'.length), { [what]: number, ...rest } = fields, items = list(room(), what + 's');
      origins.push([`room.${what}s[${items.length}]`, index]);
      items.push({ change: number, ...rest });
    } else if (ROOM_STEPS.some(step => step.key === key)) {
      const items = list(room(), 'steps');
      origins.push([`room.steps[${items.length}]`, index]);
      items.push(action);
    } else if (key === 'resize' || key === 'move' || key === 'remove') {
      if (piece === undefined) return needsPiece();
      const target = edit(piece), { piece: _piece, ...rest } = fields;
      origins.push([editPath(piece), index]);
      Object.assign(target, key === 'remove' ? { remove: true } : rest);
    } else if (SPEC_STEPS.some(step => step.key === key)) {
      if (piece === undefined) return needsPiece();
      const steps = list(edit(piece), 'steps'), { piece: _piece, ...rest } = fields;
      origins.push([`${editPath(piece)}.steps[${steps.length}]`, index]);
      steps.push({ do: key, ...rest });
    } else {
      return { problems: [{ path: at + '.do', message: `There is no action "${key}": the actions tool lists what can be done to each part.` }] };
    }
  }
  return { spec, origins };
}

/** A spec's problem named by the action it came from: the longest spec path it starts with. */
export function actionProblem(problem: SpecProblem, origins: ChangeSpec['origins']): SpecProblem {
  const found = origins.filter(([path]) => problem.path === path || problem.path.startsWith(path + '.') || problem.path.startsWith(path + '['))
    .sort((a, b) => b[0].length - a[0].length)[0];
  // A problem of the whole design (a piece that would not stand shut or open) is the whole apply's.
  if (!found) return problem.path ? problem : { path: 'actions', message: problem.message };
  const rest = problem.path.slice(found[0].length);
  return { path: `actions[${found[1]}]${rest}`, message: problem.message };
}
