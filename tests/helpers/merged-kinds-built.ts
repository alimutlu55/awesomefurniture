// What a scene builds (Make's boards, holes, fittings and steps, the hardware list, the fronts), with the names that the
// kinds merged in C4 gave their parts written as their kind's now (a "Pan drawer front" is a "Drawer front"): the one
// dump `merged-fittings.test.ts` compares, recorded from develop before the merge (tests/fixtures/c4-merged-kinds.json).
import { PLATFORM_STUDIO } from './platform-catalog';
import { createHash } from 'node:crypto';
import { placePieces } from '../../src/layout/domain/room-pieces';
import { makePlacedPiece } from '../../src/build/domain/make-parts';
import { hardwareList } from '../../src/build/domain/drawings/hardware-list';
import { piecefronts } from '../../src/furniture/domain/drawings/fronts';
import { cornerFaceWidths } from '../../src/furniture/domain/boards/corner-widths';

type Scene = { wardrobes: { id: number; name: string; x: number; y: number; z: number; angle: number; state: unknown }[] };
const NAMES: [RegExp, string][] = [
  [/"(?:Cutlery|Pan) drawer front"/g, '"Drawer front"'], [/(Cutlery|Pan) drawer/g, 'Drawer'], [/(cutlery|pan) drawer/g, 'drawer'],
  [/"(k|kind)":"(?:cutlery|pan)"/g, '"$1":"drawer"'], [/"(k|kind)":"niche"/g, '"$1":"shelf"'], [/Open shelf/g, 'Shelf'], [/open shelf/g, 'shelf'],
];
export function mergedKindsBuilt(scene: Scene): string {
  const pieces = placePieces(PLATFORM_STUDIO, { pieces: scene.wardrobes.map(w => ({ id: w.id, name: w.name, x: w.x, y: w.y, z: w.z, angle: w.angle, design: w.state as never })) });
  // `banding` (new with the factory per-edge model) is strictly additive on Board/MakePart alongside legacy `edges`, and so is
  // `cutFor`, the part of the design a board was cut for.
  const withoutBanding = (v: unknown): unknown => Array.isArray(v) ? v.map(withoutBanding)
    : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([k]) => k !== 'banding' && k !== 'cutFor').map(([k, val]) => [k, withoutBanding(val)])) : v;
  const make = pieces.map(p => { const m = makePlacedPiece(PLATFORM_STUDIO, p, pieces); if (!m) return null; const { piece: _p, opens: _o, runner: _r, ...rest } = m; return withoutBanding(rest); });
  // `opens` (new with front mechanisms) is each front's motion as designed; `motions` keeps what actually moves. `runner` (new
  // with own drawer runners) is the product its drawers run on, looked up from the design.
  const fronts = pieces.map(p => piecefronts(PLATFORM_STUDIO, p.design, cornerFaceWidths(PLATFORM_STUDIO, p, pieces)).fronts.map(({ type: _t, leaf: _l, covered: _c, ...f }) => f));
  return NAMES.reduce((s, [from, to]) => s.replace(from, to), JSON.stringify({ make, hardware: hardwareList(PLATFORM_STUDIO, pieces), fronts }));
}
export const mergedKindsHash = (scene: Scene) => createHash('sha256').update(mergedKindsBuilt(scene)).digest('hex');
