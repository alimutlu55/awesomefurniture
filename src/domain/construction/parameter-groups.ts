/**
 * The parameter groups: the sections a business fills in, in the order its form shows them (B56). Each parameter names
 * one group (`ParameterDefinition.group`); generated parameters take theirs from their generator. A group with no
 * parameter, or a parameter whose group is not here, fails `parameter-groups.test.ts`. Ask `PARAMETER_GROUPS` and
 * `parameterGroup(key)`; never copy the keys.
 */

export interface ParameterGroupDefinition<Key extends string = string> {
  readonly key: Key;
  /** The heading a form shows. */
  readonly label: string;
  /** Where a form shows the group: lower first. Parameters keep registry order inside a group. */
  readonly order: number;
  /** One plain sentence on what the group sets. */
  readonly help: string;
}
export type ParameterGroup<Key extends string = string> = Readonly<ParameterGroupDefinition<Key>>;

const KEY_PATTERN = /^[a-z][A-Za-z0-9]*$/;

export function defineParameterGroup<const Key extends string>(definition: ParameterGroupDefinition<Key>): ParameterGroup<Key> {
  const { key, label, order, help } = definition;
  if (!KEY_PATTERN.test(key)) throw new Error(`Parameter group ${key}: its key must be camelCase`);
  if (!label.trim()) throw new Error(`Parameter group ${key}: it needs a label`);
  if (!help.trim()) throw new Error(`Parameter group ${key}: it needs help text`);
  if (!Number.isFinite(order)) throw new Error(`Parameter group ${key}: its order must be a number`);
  return Object.freeze({ ...definition });
}

function checkGroups<const List extends readonly ParameterGroup[]>(list: List): List {
  for (const [what, values] of [['key', list.map(g => g.key)], ['label', list.map(g => g.label)], ['order', list.map(g => g.order)]] as const) {
    if (new Set<unknown>(values).size !== values.length) throw new Error(`Two parameter groups share a ${what}`);
  }
  return Object.freeze([...list].sort((a, b) => a.order - b.order)) as unknown as List;
}

export const PARAMETER_GROUPS = checkGroups([
  defineParameterGroup({ key: 'carcass', label: 'Carcass boards', order: 10,
    help: 'The board stock the sides, top, base, shelves and drawer boxes are cut from.' }),
  defineParameterGroup({ key: 'backs', label: 'Backs and setbacks', order: 20,
    help: 'The back board, how it sits in its groove, and how far boards stop behind the front.' }),
  defineParameterGroup({ key: 'base', label: 'Plinth', order: 30,
    help: 'The plinth a floor-standing piece stands on: its height and how far it is set back.' }),
  defineParameterGroup({ key: 'wallStrips', label: 'Filler strips', order: 35,
    help: 'The strips that close the gap between a wardrobe or storage piece and the wall beside it or the ceiling.' }),
  defineParameterGroup({ key: 'fronts', label: 'Fronts', order: 40,
    help: 'Doors and drawer fronts: their thickness, the gaps around them and where the handles go.' }),
  defineParameterGroup({ key: 'interior', label: 'Interior', order: 50,
    help: 'Inside the piece: the hanging rail and the gaps around kitchen shelves.' }),
  defineParameterGroup({ key: 'kitchenUnits', label: 'Kitchen units', order: 60,
    help: 'What a kitchen unit has beside its boards: corner allowances, end panels, vent grilles and the fridge door.' }),
  defineParameterGroup({ key: 'worktop', label: 'Worktop', order: 70,
    help: 'The worktop over the base units: its thickness and how far it stands out at the front.' }),
  defineParameterGroup({ key: 'stockSheet', label: 'Stock sheet and cutting', order: 80,
    help: 'The sheet the boards are cut from, the saw blade and the trim around the sheet.' }),
  defineParameterGroup({ key: 'corners', label: 'Rounded corners', order: 85,
    help: 'Rounded parts: how tight your edgebander tapes a rounded corner, and how your workshop forms a rounded carcass corner.' }),
  defineParameterGroup({ key: 'fittingHeights', label: 'Fitting heights', order: 90,
    help: 'The lowest and highest each fitting (drawer, shelf, rail...) may be made.' }),
  defineParameterGroup({ key: 'startingSizes', label: 'Starting sizes', order: 100,
    help: 'The size a new piece starts at, each kitchen preset\'s own size, and where a wall unit hangs.' }),
  defineParameterGroup({ key: 'sizeLimits', label: 'Size limits', order: 110,
    help: 'The narrowest and widest, lowest and tallest, shallowest and deepest each kind of piece may be.' }),
] as const);

export type ParameterGroupKey = typeof PARAMETER_GROUPS[number]['key'];

export function parameterGroup(key: string): ParameterGroup<ParameterGroupKey> | undefined {
  return PARAMETER_GROUPS.find(g => g.key === key);
}
