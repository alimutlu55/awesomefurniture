import type { StudioContext } from '../../catalogue/domain/studio-context';
import type { EditorScene } from '../../editing/application/projects/editor-scene';
import { drawingInputOf } from '../../layout/application/scene-input';
import { type FreeStretch, outlineRoom, type WallReading } from '../../checks/domain/practice/read-room';
import { wallFace } from '../../design/domain/studio/studio';

/**
 * What the room's `add` puts in it: the spec's name for it, the catalog topic that lists its ids, what it does, and an
 * example in the room as it is, on a stretch of wall that is free at the height the thing stands or hangs at.
 */
type Band = 'freeAtFloor' | 'freeAtWallCabinets' | 'freeFullHeight';
/** A wall by its number, and its longest stretch that is free where the thing goes, and at which height; none where nothing is. */
export interface AddPlace { readonly wall: number; readonly free?: FreeStretch | undefined; readonly band?: Band | undefined }
interface Add {
  readonly what: string; readonly topic: string | null; readonly does: string;
  /** Where on a wall it has to be free, the first that is; left out where it takes no stretch of one. */
  readonly on?: readonly Band[];
  /** It stands on that stretch or not at all: where a wall has none, it is not offered on that wall. */
  readonly needs?: true;
  readonly example: (place: AddPlace) => Readonly<Record<string, unknown>>;
}
const r1 = (v: number) => Math.round(v * 10) / 10;
/** `width` or what there is, in the middle of a stretch. */
const amid = (free: FreeStretch | undefined, width: number, from: number) => {
  const wide = free ? Math.min(width, free.width) : width;
  return { from: free ? r1((free.from + free.to - wide) / 2) : from, width: r1(wide) };
};

export const ADDS: readonly Add[] = [
  { what: 'wardrobe', topic: 'shapes', does: 'Adds a wardrobe, open and empty; with "steps" ("bays", then "place-fitting" in each) its inside is set out in the same call.', on: ['freeFullHeight'], needs: true,
    example: ({ wall, free }) => ({ against: wall, ...amid(free, 100, 0), height: Math.min(240, Math.floor(free?.clearTo ?? 240)), depth: 60 }) },
  { what: 'storage', topic: 'storage-pieces', does: 'Adds a storage piece (chest, sideboard, TV unit…).', on: ['freeAtFloor'], needs: true, example: ({ wall }) => ({ piece: 'chest', against: wall }) },
  { what: 'kitchen', topic: 'kitchen-units', does: 'Adds a kitchen unit, joined to the run on its wall.', on: ['freeAtFloor', 'freeAtWallCabinets'], needs: true,
    example: ({ wall, band }) => ({ unit: band === 'freeAtWallCabinets' ? 'upper' : 'base', against: wall }) },
  { what: 'set', topic: 'sets', does: 'Adds a ready-made set of pieces on a wall; the catalog says the floor each takes.', on: ['freeAtFloor'], needs: true,
    example: ({ wall, free }) => ({ set: 'kitchen-straight', against: wall, ...(free ? { from: free.from } : {}), fill: true }) },
  { what: 'fixture', topic: 'fixtures', does: 'Adds a toilet, basin or other fixture on a wall, its middle `at` cm along it.', on: ['freeAtFloor'], needs: true,
    example: ({ wall, free }) => ({ kind: 'basin', wall, at: free ? r1((free.from + free.to) / 2) : 60 }) },
  { what: 'furnishing', topic: 'furnishings', does: 'Adds a bed, rug or other loose furniture: with `wall`, its back to that wall (`at`: its middle along it); else where there is room.',
    example: ({ wall }) => ({ kind: 'bed', type: 'double', wall }) },
  { what: 'opening', topic: null, does: 'Adds a door, window or archway to a wall: by the wall and how far along it, or at a point of the plan (`at`).', on: ['freeFullHeight'],
    example: ({ wall, free }) => ({ kind: 'window', wall, ...amid(free && { ...free, from: free.from + 5, to: free.to - 5, width: free.width - 10 }, 120, 100), height: 120, sill: 90 }) },
  { what: 'ceiling', topic: null, does: 'Adds a ceiling shape that comes down along a wall (stairs, a slope, a boxing), with its own profile points where given.', example: ({ wall }) => ({ wall, shape: 'stairs' }) },
];

const NAMES: Readonly<Record<string, string>> = { storage: 'storage piece', kitchen: 'kitchen unit' };
const longest = (w: WallReading | undefined, band: Band) => [...w?.[band] ?? []].sort((a, b) => b.width - a.width)[0];

/** Where each thing would stand in this room, on `wall` where one is asked about; or why that wall has no place for it. */
export function createAddPlaces(studioCtx: StudioContext, scene: EditorScene, wall?: number) {
  const room = scene.studio, walls = room ? outlineRoom(studioCtx, drawingInputOf(scene)).walls.filter(w => w.side === undefined && typeof w.wall === 'number') : [];
  // What takes no stretch goes to the longest wall, where most things fit.
  const lengths = room ? room.walls.map(w => [Number(w.id.slice(1)), wallFace(room, w)?.length ?? 0] as const).sort((a, b) => b[1] - a[1]) : [], roomiest = lengths[0]?.[0] || 1;
  return (add: Add): AddPlace | { readonly why: string } => {
    const asked = wall === undefined ? walls : walls.filter(w => w.wall === wall);
    for (const band of add.on ?? []) {
      const best = [...asked].sort((a, b) => (longest(b, band)?.width ?? 0) - (longest(a, band)?.width ?? 0))[0], free = longest(best, band);
      if (free) return { wall: Number(best!.wall), free, band };
    }
    return add.needs && wall !== undefined && asked.length ? { why: `Nothing is free on wall ${wall} for a ${NAMES[add.what] ?? add.what}.` } : { wall: wall ?? roomiest };
  };
}
