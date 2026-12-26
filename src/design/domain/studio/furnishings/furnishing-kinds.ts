/**
 * Furnishings: the loose furniture a room already has, such as a bed, a bedside table or a rug. They are not designed
 * or built here (no boards, no price): they stand in the room so a wardrobe can be planned around them, and the
 * room looks lived in. THIS IS THE ONLY PLACE TO ADD ONE: append an entry to FURNISHINGS. The catalogue, the 3D model,
 * saving, sizes, placing and validation all follow from it. Plain data in scene centimetres.
 *
 * A furnishing stands anywhere on the floor at any angle, as a wardrobe does: `x`/`z` is its middle, and at angle 0
 * its back (a bed's headboard, a desk's back edge) is at -z and its front faces +z.
 */

export interface FurnishingSize { readonly width: number; readonly depth: number; readonly height: number }
type Range = readonly [number, number];

/** A kind's variant: its usual size and the sizes it can be set to. */
export interface FurnishingType {
  readonly id: string;
  readonly name: string;
  readonly note?: string;
  readonly size: FurnishingSize;
  readonly limits: { readonly width: Range; readonly depth: Range; readonly height: Range };
}

export type FurnishingFinishGroup = 'fabric' | 'wood';
export interface FurnishingFinish { readonly id: string; readonly name: string; readonly color: string; readonly roughness: number }

export const FURNISHING_FINISHES: Readonly<Record<FurnishingFinishGroup, readonly FurnishingFinish[]>> = Object.freeze({
  fabric: [
    { id: 'linen', name: 'Linen', color: '#e9e4da', roughness: .95 },
    { id: 'oatmeal', name: 'Oatmeal', color: '#cbbba3', roughness: .95 },
    { id: 'sage', name: 'Sage', color: '#a3ad99', roughness: .95 },
    { id: 'charcoal', name: 'Charcoal', color: '#55585a', roughness: .95 },
  ],
  wood: [
    { id: 'oak', name: 'Oak', color: '#c9a273', roughness: .6 },
    { id: 'walnut', name: 'Walnut', color: '#6e4c35', roughness: .55 },
    { id: 'white', name: 'White', color: '#efede8', roughness: .5 },
    { id: 'black', name: 'Black', color: '#2d2c2b', roughness: .5 },
  ],
});
export const FURNISHING_FINISH_NAMES: Readonly<Record<FurnishingFinishGroup, string>> = Object.freeze({ fabric: 'Fabric', wood: 'Wood' });

/** Where a new one goes: its back against a wall (`wall`), beside a bed on the same wall (`bedside`), or in the
 * middle of the floor (`floor`). */
export type FurnishingPlacing = 'wall' | 'bedside' | 'floor';

export interface FurnishingKind {
  readonly key: string;
  readonly name: string;
  readonly description: string;
  /** Catalogue and menu icon: an SVG path on a 24 × 24 grid. */
  readonly icon: string;
  readonly types: readonly FurnishingType[];
  /** The type a new one starts with (else its first). */
  readonly start?: string;
  /** What its size fields are called: across its front, from back to front, and its height. */
  readonly labels: { readonly width: string; readonly depth: string; readonly height: string };
  /** Free floor a person needs to use it, in front and at its sides (a bed is got into from its sides): advice shown
   * amber, never enforced. Centimetres. */
  readonly use: { readonly front: number; readonly sides: number };
  readonly finishes: readonly FurnishingFinishGroup[];
  readonly placing: FurnishingPlacing;
  /** How it is in the way: it stands `firm`; a person moves it `aside` as they pass (a stool), so it takes no walking space,
   * though a front can still open into it; or it lies `flat` on the floor (a rug) and furniture stands on it, so it is in
   * nothing's way. */
  readonly stands: 'firm' | 'aside' | 'flat';
}

const bed = (id: string, name: string, mattress: number): FurnishingType => ({
  id, name, note: `${mattress} × 200 mattress`, size: { width: mattress + 8, depth: 212, height: 100 },
  limits: { width: [80, 240], depth: [190, 240], height: [60, 140] },
});

export const FURNISHINGS = [
  {
    key: 'bed', name: 'Bed', description: 'A bed with its headboard against a wall: single, double, king or super king',
    icon: 'M3 18V7M3 13h18v5M21 18v-5M6 13v-3h5v3M13 13v-3h5v3',
    types: [bed('single', 'Single', 90), bed('double', 'Double', 140), bed('king', 'King', 160), bed('super-king', 'Super king', 180)],
    start: 'king',
    labels: { width: 'Width', depth: 'Length', height: 'Headboard height' },
    use: { front: 60, sides: 60 }, finishes: ['fabric', 'wood'], placing: 'wall', stands: 'firm',
  },
  {
    key: 'bedside', name: 'Bedside table', description: 'A small table with a drawer beside a bed',
    icon: 'M5 7h14v12H5zM5 12h14M11 9.5h2',
    types: [{ id: 'bedside', name: 'Bedside table', size: { width: 45, depth: 40, height: 52 },
      limits: { width: [30, 80], depth: [25, 60], height: [35, 80] } }],
    labels: { width: 'Width', depth: 'Depth', height: 'Height' },
    use: { front: 0, sides: 0 }, finishes: ['wood'], placing: 'bedside', stands: 'firm',
  },
  {
    key: 'desk', name: 'Desk and chair', description: 'A desk against a wall with its chair tucked under it',
    icon: 'M3 8h18M5 8v11M19 8v11M10 13h4v3h-4zM12 16v3',
    types: [{ id: 'desk', name: 'Desk', size: { width: 120, depth: 60, height: 75 },
      limits: { width: [70, 200], depth: [45, 90], height: [65, 90] } }],
    labels: { width: 'Width', depth: 'Depth', height: 'Height' },
    use: { front: 80, sides: 0 }, finishes: ['wood', 'fabric'], placing: 'wall', stands: 'firm',
  },
  {
    key: 'armchair', name: 'Armchair', description: 'An upholstered armchair',
    icon: 'M6 11V7a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v4M4 11h3v4h10v-4h3v7H4zM6 18v2M18 18v2',
    types: [{ id: 'armchair', name: 'Armchair', size: { width: 80, depth: 85, height: 85 },
      limits: { width: [60, 120], depth: [60, 110], height: [65, 110] } }],
    labels: { width: 'Width', depth: 'Depth', height: 'Height' },
    use: { front: 50, sides: 0 }, finishes: ['fabric', 'wood'], placing: 'wall', stands: 'firm',
  },
  {
    key: 'sofa', name: 'Sofa', description: 'An upholstered sofa for two or three, its back to a wall or to the room',
    icon: 'M5 11V8a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v3M3 11h3v4h12v-4h3v6H3zM5 17v2M19 17v2',
    types: [
      { id: 'two', name: 'Two seats', note: '170 wide', size: { width: 170, depth: 90, height: 82 }, limits: { width: [120, 320], depth: [75, 110], height: [65, 100] } },
      { id: 'three', name: 'Three seats', note: '220 wide', size: { width: 220, depth: 92, height: 82 }, limits: { width: [120, 320], depth: [75, 110], height: [65, 100] } },
    ],
    start: 'three',
    labels: { width: 'Width', depth: 'Depth', height: 'Height' },
    use: { front: 60, sides: 0 }, finishes: ['fabric', 'wood'], placing: 'wall', stands: 'firm',
  },
  {
    key: 'dining-table', name: 'Dining table', description: 'A dining table with its chairs tucked in: they need room to be pulled out on both sides',
    icon: 'M4 10h16M6 10v9M18 10v9M8 6v4M16 6v4M8 14v5M16 14v5',
    types: [
      { id: 'four', name: 'Four seats', note: 'Table 140 × 80', size: { width: 140, depth: 130, height: 75 }, limits: { width: [80, 300], depth: [100, 160], height: [70, 78] } },
      { id: 'six', name: 'Six seats', note: 'Table 190 × 90', size: { width: 190, depth: 140, height: 75 }, limits: { width: [80, 300], depth: [100, 160], height: [70, 78] } },
    ],
    start: 'four',
    labels: { width: 'Length', depth: 'Width with chairs', height: 'Height' },
    use: { front: 60, sides: 60 }, finishes: ['wood', 'fabric'], placing: 'floor', stands: 'firm',
  },
  {
    key: 'stools', name: 'Bar stools', description: 'A row of stools at a counter or a bar: counter height (65 cm seat) or bar height (75 cm seat)',
    icon: 'M6 5h4M14 5h4M8 5v14M16 5v14M6 12h4M14 12h4',
    types: [
      { id: 'counter', name: 'Counter stools', note: 'Two, 65 cm seats', size: { width: 100, depth: 40, height: 65 }, limits: { width: [40, 300], depth: [35, 55], height: [45, 82] } },
      { id: 'bar', name: 'Bar stools', note: 'Three, 75 cm seats', size: { width: 150, depth: 40, height: 75 }, limits: { width: [40, 300], depth: [35, 55], height: [45, 82] } },
    ],
    start: 'counter',
    labels: { width: 'Row length', depth: 'Depth', height: 'Seat height' },
    use: { front: 40, sides: 0 }, finishes: ['wood', 'fabric'], placing: 'wall', stands: 'aside',
  },
  {
    key: 'rug', name: 'Rug', description: 'A rug on the floor: furniture stands on it',
    icon: 'M4 6h16v12H4zM7 9h10v6H7z',
    types: [
      { id: 'small', name: 'Small', note: '120 × 170', size: { width: 120, depth: 170, height: 1 }, limits: { width: [60, 400], depth: [60, 500], height: [.5, 4] } },
      { id: 'medium', name: 'Medium', note: '160 × 230', size: { width: 160, depth: 230, height: 1 }, limits: { width: [60, 400], depth: [60, 500], height: [.5, 4] } },
      { id: 'large', name: 'Large', note: '200 × 300', size: { width: 200, depth: 300, height: 1 }, limits: { width: [60, 400], depth: [60, 500], height: [.5, 4] } },
    ],
    start: 'medium',
    labels: { width: 'Width', depth: 'Length', height: 'Thickness' },
    use: { front: 0, sides: 0 }, finishes: ['fabric'], placing: 'floor', stands: 'flat',
  },
] as const satisfies readonly FurnishingKind[];

export type FurnishingKey = typeof FURNISHINGS[number]['key'];
export const FURNISHING_KEYS = FURNISHINGS.map(k => k.key) as readonly FurnishingKey[];

const BY_KEY = new Map<string, FurnishingKind>(FURNISHINGS.map(k => [k.key, k]));
export const furnishingKind = (key: string): FurnishingKind | undefined => BY_KEY.get(key);
export const furnishingType = (key: string, type: string): FurnishingType | undefined => BY_KEY.get(key)?.types.find(t => t.id === type);
/** The type a kind starts with. */
export const startFurnishingType = (key: string): FurnishingType | undefined => {
  const k = BY_KEY.get(key);
  return k && (k.types.find(t => t.id === k.start) ?? k.types[0]);
};
export const furnishingFinish = (group: FurnishingFinishGroup, id: string | undefined): FurnishingFinish =>
  FURNISHING_FINISHES[group].find(f => f.id === id) ?? FURNISHING_FINISHES[group][0]!;
