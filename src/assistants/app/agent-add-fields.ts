import type { StudioContext } from '../../catalogue/domain/studio-context';
import { createDesignSpecJsonSchema } from '../../spec/infrastructure/serialization/design-spec-codec';
import { LISTED_VALUES } from '../../spec/application/step-values';

/**
 * The fields of each thing the room's `add` action takes (a wardrobe, a kitchen unit, a fixture…), read from the design
 * spec's own schema for the request's business: each with what it is, in the schema's words, whether it must be given
 * and the names it takes where they are a short list. So an agent adds one from the actions tool's answer, without
 * reading the whole spec; a field that is itself an object (`fronts`, `handle`, `layout`) is said, and the spec guide
 * gives its parts. Never a second list of fields: a field the spec gains is offered here.
 */
export interface AddField {
  readonly type: string;
  readonly what: string;
  readonly required?: true;
  readonly values?: readonly unknown[];
}
interface SchemaNode {
  readonly type?: string;
  readonly description?: string;
  readonly enum?: readonly unknown[];
  readonly properties?: Readonly<Record<string, SchemaNode>>;
  readonly required?: readonly string[];
  readonly items?: SchemaNode;
}

/** Where the spec keeps each thing `add` takes: at its top, or in `room`. */
export const ADD_LISTS: Readonly<Record<string, string>> = { wardrobe: 'wardrobes', storage: 'storage', kitchen: 'kitchen', set: 'sets', ceiling: 'ceilings' };
export const ROOM_ADD_LISTS: Readonly<Record<string, string>> = { fixture: 'fixtures', furnishing: 'furnishings', opening: 'openings' };
/** Fields of a spec entry that change one already there: `change-fixture` and `change-furnishing` are the actions for that. */
const NOT_ADDING = new Set(['change', 'remove']);

const schemas = new WeakMap<StudioContext, SchemaNode>();
function specSchema(studioCtx: StudioContext): SchemaNode {
  let schema = schemas.get(studioCtx);
  if (!schema) schemas.set(studioCtx, schema = createDesignSpecJsonSchema(studioCtx) as SchemaNode);
  return schema;
}

/** Whether `add` takes a thing of this name. */
export const addable = (what: string): boolean => what in ADD_LISTS || what in ROOM_ADD_LISTS;

export function addFields(studioCtx: StudioContext, what: string): Readonly<Record<string, AddField>> {
  const top = specSchema(studioCtx).properties ?? {};
  const entry = what in ADD_LISTS ? top[ADD_LISTS[what]!]?.items : top.room?.properties?.[ROOM_ADD_LISTS[what] ?? '']?.items;
  return Object.fromEntries(Object.entries(entry?.properties ?? {}).filter(([name]) => !NOT_ADDING.has(name)).map(([name, node]) => [name, {
    type: node.type ?? 'object', what: node.description ?? name,
    ...(entry!.required?.includes(name) ? { required: true as const } : {}),
    ...(node.enum && node.enum.length <= LISTED_VALUES ? { values: node.enum } : {}),
  }]));
}
