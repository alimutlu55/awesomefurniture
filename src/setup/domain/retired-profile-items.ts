/** What a profile written before an item left the platform still states, read as if it never had: the Shelves fitting
 * (`cupboard`, taken out in 8c05c25e) with its two generated height parameters, and the Wine cooler and Bar-height cabinet
 * kitchen presets with their starting sizes (a link that names one: `spec/infrastructure/serialization/retired-units.ts`). A saved design's Shelves are read away by
 * `retired-shelves.ts`; a profile's by these. */
const RETIRED_PARAMETERS: readonly string[] = ['cupboardMinHeight', 'cupboardMaxHeight', 'wineCoolerPresetWidth', 'barCounterPresetHeight'];
const RETIRED_ITEMS: Readonly<Record<string, readonly string[]>> = { fittings: ['cupboard'], 'kitchen-presets': ['wine-cooler', 'bar-counter'] };

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** `raw` parameters without the retired platform parameters. */
export function withoutRetiredParameters(raw: unknown): unknown {
  if (!isRecord(raw) || !RETIRED_PARAMETERS.some(key => Object.hasOwn(raw, key))) return raw;
  return Object.fromEntries(Object.entries(raw).filter(([key]) => !RETIRED_PARAMETERS.includes(key)));
}

/** `raw` collection choices without the retired platform items, wherever a choice names them. */
export function withoutRetiredItems(raw: unknown): unknown {
  if (!isRecord(raw)) return raw;
  let out = raw;
  for (const [key, gone] of Object.entries(RETIRED_ITEMS)) {
    const choice = out[key];
    if (!isRecord(choice) || !JSON.stringify(choice).match(new RegExp(gone.map(id => `"${id}"`).join('|')))) continue;
    const next: Record<string, unknown> = { ...choice };
    for (const list of ['allow', 'declined', 'retired']) if (Array.isArray(choice[list])) next[list] = (choice[list] as unknown[]).filter(id => !gone.includes(id as string));
    if (isRecord(choice['labels'])) next['labels'] = Object.fromEntries(Object.entries(choice['labels']).filter(([id]) => !gone.includes(id)));
    out = { ...out, [key]: next };
  }
  return out;
}
