import { paintFamily, type PaintFamily } from './paint-family';

/** Paint makers whose colours a wall can take, each read off the maker's own site (scripts/paints/README.md). */
export const PAINT_BRANDS = [
  { id: 'flugger', name: 'Flügger', site: 'flugger.dk' },
  { id: 'jotun', name: 'Jotun', site: 'jotun.com' },
  { id: 'tikkurila', name: 'Tikkurila', site: 'tikkurila.com' },
  { id: 'farrow-ball', name: 'Farrow & Ball', site: 'farrow-ball.com', codePrefix: 'No.' },
  // Dulux's own ids are internal: its colours go by name.
  { id: 'dulux', name: 'Dulux', site: 'dulux.co.uk', hideCode: true },
] as const satisfies readonly { id: string; name: string; site: string; codePrefix?: string; hideCode?: boolean }[];
export type PaintBrandId = typeof PAINT_BRANDS[number]['id'];
type Brand = { readonly id: PaintBrandId; readonly name: string; readonly site: string; readonly codePrefix?: string; readonly hideCode?: boolean };
export const paintBrand = (id: string): Brand | undefined => (PAINT_BRANDS as readonly Brand[]).find(b => b.id === id);

export interface PaintColour {
  /** `brand:code`, what a wall stores (`StudioWall.paint`). */
  readonly id: string;
  readonly brand: PaintBrandId;
  readonly code: string;
  /** The maker's name for it; NCS colours mostly have none. */
  readonly name: string;
  readonly hex: string;
  readonly family: PaintFamily;
  /** The maker's colour cards it is on, by name (Flügger 32, NCS...). */
  readonly collections: readonly string[];
}
interface BrandData { readonly brand: PaintBrandId; readonly collections: Record<string, string>; readonly rows: readonly (readonly [string, string, string, string])[] }

/** A wall's paint id: the brand, then the maker's code. */
export const paintId = (brand: PaintBrandId, code: string) => `${brand}:${code}`;
export const PAINT_ID = /^[a-z-]{2,20}:[^\s:]{1,40}$/;
export const paintIdBrand = (id: string) => paintBrand(id.slice(0, id.indexOf(':')));

/** The maker's code as printed on its cards ("No.229", "S1002-Y50R"), or nothing where it has none to show. */
export function paintCode(colour: Pick<PaintColour, 'brand' | 'code'>): string {
  const brand = paintBrand(colour.brand);
  return brand?.hideCode ? '' : `${brand?.codePrefix ?? ''}${colour.code}`;
}
/** Two lines a card shows: the brand with the code (or the card it is on when the code is the name), and the name. */
export function paintLabel(colour: PaintColour): { line: string; name: string } {
  const brand = paintBrand(colour.brand)!.name, code = paintCode(colour);
  // NCS colours have only a code; Arne Aksel's colours only a name (their id is the name).
  const codeIsName = !code || !colour.name || searchKey(colour.name) === searchKey(colour.code);
  return { line: codeIsName ? `${brand} ${colour.collections[0] ?? ''}`.trim() : `${brand} ${code}`, name: colour.name || code };
}
/** A wall's paint named from its id alone, before the catalogue loads: "Flügger S1002-Y50R", "Farrow & Ball No.229". */
export function paintIdTitle(id: string): string {
  const brand = paintIdBrand(id), code = id.slice(id.indexOf(':') + 1);
  return brand ? [brand.name, paintCode({ brand: brand.id, code })].filter(Boolean).join(' ') : id;
}
/** One line naming a paint for a summary or a prompt: "Flügger S1002-Y50R", "Farrow & Ball No.229 Elephant's Breath". */
export function paintTitle(colour: PaintColour): string {
  return [paintBrand(colour.brand)!.name, paintCode(colour), colour.name].filter(Boolean).join(' ');
}

// One file per maker, loaded the first time a person opens wall paint: the catalogue stays out of the editor's first load.
const SOURCES: Record<PaintBrandId, () => Promise<{ default: unknown }>> = {
  flugger: () => import('./data/flugger.json'),
  jotun: () => import('./data/jotun.json'),
  tikkurila: () => import('./data/tikkurila.json'),
  'farrow-ball': () => import('./data/farrow-ball.json'),
  dulux: () => import('./data/dulux.json'),
};
export function paintsFrom(data: BrandData): PaintColour[] {
  return data.rows.map(([code, name, hex, keys]) => ({
    id: paintId(data.brand, code), brand: data.brand, code, name, hex: `#${hex}`, family: paintFamily(`#${hex}`),
    collections: keys ? keys.split(',').map(k => data.collections[k] ?? k) : [],
  }));
}
let loading: Promise<readonly PaintColour[]> | null = null;
/** Every maker's colours, in PAINT_BRANDS order. */
export function loadPaints(): Promise<readonly PaintColour[]> {
  loading ??= Promise.all(PAINT_BRANDS.map(b => SOURCES[b.id]().then(m => paintsFrom(m.default as BrandData)))).then(all => all.flat());
  return loading;
}

/** Letters and digits only, without accents: "Flügger S 1002-Y50R" and "flugger s1002y50r" read the same. */
export const searchKey = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '');
/** Every word of the query in the brand, code, name or cards: "flugger clay", "S1002-Y50R", "no.229", "jotun 2026". */
export function searchPaints(paints: readonly PaintColour[], query: string): PaintColour[] {
  const words = query.split(/\s+/).map(searchKey).filter(Boolean);
  if (!words.length) return [];
  // Each word within one field: "clay 01" is Clay 01, not a code that happens to hold "01" across two fields.
  return paints.filter(p => { const fields = fieldsOf(p); return words.every(w => fields.some(f => f.includes(w))); });
}
const searchFields = new WeakMap<PaintColour, readonly string[]>();
function fieldsOf(p: PaintColour): readonly string[] {
  let fields = searchFields.get(p);
  if (!fields) {
    fields = [paintBrand(p.brand)!.name, paintCode(p), p.code, ...p.name.split(/\s+/), p.name, ...p.collections].map(searchKey).filter(Boolean);
    searchFields.set(p, fields);
  }
  return fields;
}

/** Popular first, each with where it comes from:
 * - Flügger: the whole Flügger 32 card, its selection of whites and soft neutrals for walls (white "remains the most
 *   popular wall colour", flugger.com, Flügger 32 launch); and the NCS whites S 1002-Y50R and S 1002-Y20R, which the
 *   product owner named as the ones customers choose most (no public sales list says so).
 * - Tikkurila: "The loved ones: Our most popular colours in Tikkurila" (tikkurila.com/inspirations).
 * No other maker's site gave such a list when this was checked (2026-12-01), so none of theirs is here. */
export const POPULAR_PAINTS: readonly string[] = [
  'flugger:S1002-Y50R', 'flugger:S1002-Y20R',
  ...['X420', 'H484', 'V484', 'M442', 'N429', 'V447', 'N494'].map(code => paintId('tikkurila', code)),
];
const POPULAR_CARDS: ReadonlySet<string> = new Set(['Flügger 32']);
export const isPopular = (p: PaintColour) => POPULAR_PAINTS.includes(p.id) || p.collections.some(c => POPULAR_CARDS.has(c));
/** Popular in order: the colours named one by one first, then the cards'. */
export const popularPaints = (paints: readonly PaintColour[]) => paints.filter(isPopular)
  .map((p, i) => ({ p, rank: POPULAR_PAINTS.includes(p.id) ? POPULAR_PAINTS.indexOf(p.id) : POPULAR_PAINTS.length + i }))
  .sort((a, b) => a.rank - b.rank).map(x => x.p);
/** The most popular of each colour family, in the order of their popularity: a few that do not look alike. */
export const popularByFamily = (paints: readonly PaintColour[]) => popularPaints(paints)
  .filter((paint, i, all) => all.findIndex(other => other.family === paint.family) === i);
