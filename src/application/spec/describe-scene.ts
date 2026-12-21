import type { EditorCabinet, EditorScene } from '../projects/editor-scene';
import { createAlignTargets } from '../commands/align-commands';
import { createWardrobeGeometry } from '../../domain/geometry/wardrobe-geometry.js';
import { WardrobePlanner } from '../../domain/planner/wardrobe-planner.js';
import { roomHeight, wallFace, wallLine } from '../../domain/studio/studio';
import type { Studio } from '../../domain/studio/studio';
import { ceilingFrame } from '../../domain/studio/studio-ceiling';
import { resolveShape } from '../../domain/wardrobe/shape/wardrobe-shape';
import { cabinetDoors, doorTop } from '../../domain/wardrobe/door-layout';
import { leafKey } from '../../domain/wardrobe/front-styles';
import { furnitureModule } from '../../domain/furniture/furniture';
import { wallAppearance } from '../../domain/studio/studio-paint';
import { createPieceDescriber, pieceKind, type PieceDress } from './describe-piece';
import type { StudioContext } from '../../domain/catalog/studio-context';
import { requireStudioCtx } from '../../domain/catalog/studio-context';

/**
 * What a design is, as a carpenter would describe it, for agents and anything else that reads designs
 * without looking at them: the room's walls (inside lengths) and openings, the ceilings that come down, and
 * each wardrobe with its size, top, sections, fittings, the gaps around it, what it holds of what it was
 * planned for, and warnings. Plain, versioned JSON, in the same terms as the design spec (walls numbered from
 * 1, "from" measured inside from a wall's left end), so a report can be checked against the spec it came from.
 * Centimetres, rounded to a millimetre.
 */
export const SCENE_REPORT_VERSION = 1;

const r1 = (v: number) => Math.round(v * 10) / 10;
const wallNumber = (id: string) => Number(id.replace(/^w/, '')) || id;

export interface SceneReport {
  readonly reportVersion: typeof SCENE_REPORT_VERSION;
  readonly room: null | {
    readonly height: number;
    readonly walls: readonly { wall: number | string; length: number; height: number; thickness: number; color: string; openings: readonly { kind: string; from: number; width: number; height: number; sill: number }[] }[];
    /** What is fitted to the walls: its kind and type, the wall, its middle from the wall's left end inside, and its size. */
    readonly fixtures: readonly { kind: string; type: string; wall: number | string; at: number; width: number; depth: number; height: number }[];
    /** What stands on the floor: its kind and type, its size and the angle it is turned to. */
    readonly furnishings: readonly { kind: string; type: string; width: number; depth: number; height: number; angle: number }[];
  };
  readonly ceilings: readonly { wall: number | string; run: 'along' | 'across'; depth: number; points: readonly (readonly [number, number])[] }[];
  readonly wardrobes: readonly WardrobeReport[];
}
export interface WardrobeReport extends PieceDress {
  readonly wardrobe: number;
  readonly name: string;
  /** What it is: a wardrobe, a storage piece by its preset, or a kitchen unit by its unit type. */
  readonly kind: string;
  readonly against: number | string | null;
  readonly from: number | null;
  readonly width: number; readonly height: number; readonly depth: number;
  /** The top across the width, [from the left side, height] (two points when flat). */
  readonly top: readonly (readonly [number, number])[];
  readonly sections: readonly { width: number; fittings: readonly { kind: string; purpose: string | null; width: number; height: number; from: number }[] }[];
  /** Its loose boards, numbered as a step names them (`board`): a shelf board or a partition, the bay it is in, and
   * where it is (a shelf board's height above the inside floor, a partition's distance from the left: `move-board`'s `to`). */
  readonly boards: readonly { board: number; kind: 'shelf' | 'partition'; bay: number; at: number; held: 'pins' | 'fixed' | null }[];
  /** Its door spaces, named as a step and `fronts.leaves` name them (`door`: "bay.row" from 0): how many leaves hang
   * there (0: open), how the door opens, and its place on the front, from the left side and the floor. */
  readonly doors: readonly { door: string; leaves: number; type: string; from: number; bottom: number; width: number; height: number }[];
  /** Gaps to the walls, neighbours and ceiling; null where nothing is near. */
  readonly gaps: Readonly<Record<'left' | 'right' | 'back' | 'front' | 'top', number | null>>;
  /** For each possession it was planned for: how many it holds of how many asked. */
  readonly holds: Readonly<Record<string, { asked: number; holds: number }>>;
  readonly warnings: readonly string[];
}

/** The wall a wardrobe stands flush and square against, and where along it. */
function placeOnWall(studio: Studio | undefined, c: EditorCabinet) {
  for (const w of studio?.walls ?? []) {
    const line = wallLine(studio!, w), face = wallFace(studio!, w);
    if (!line || !face) continue;
    const turn = ((c.angle - line.angle) % 360 + 360) % 360, a = c.angle * Math.PI / 180;
    const bx = c.x - Math.sin(a) * c.state.d / 2 - line.a.x, bz = c.z - Math.cos(a) * c.state.d / 2 - line.a.z;
    const along = bx * line.ux + bz * line.uz, out = bx * line.nx + bz * line.nz - w.thickness / 2;
    if ((turn < .5 || turn > 359.5) && Math.abs(out) < 2 && along > face.start - 1 && along < face.end + 1) return { against: wallNumber(w.id), from: r1(along - c.state.w / 2 - face.start) };
  }
  return { against: null, from: null };
}

/** A scene described for an agent under the studio's items. */
export function createSceneDescriber({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createSceneDescriber');
  const { describeDress } = createPieceDescriber({ studioCtx });
  const { measureAround } = createAlignTargets({ studioCtx });

  function describeWardrobe(scene: EditorScene, c: EditorCabinet, k: number): WardrobeReport {
    const state = c.state, geometry = createWardrobeGeometry(studioCtx, () => state), widths = geometry.widths();
    const sections = widths.map((width, i) => ({
      width: r1(width),
      fittings: geometry.computeLayout(i).map((q, j) => ({ kind: state.secs[i]![j]!.k, purpose: state.secs[i]![j]!.purpose ?? null, width: r1(q.w), height: r1(q.h), from: r1(q.relY0) })),
    }));
    const { gaps } = measureAround(scene, c, ['left', 'right', 'back', 'front', 'top']), gap = (side: string) => {
      const g = gaps.find(x => x.side === side);
      return g ? r1(g.distance) : null;
    };
    // What it holds of what it was planned for, counted as Auto design counts.
    // Only a piece planned for what it should hold (Auto design) is counted: every other piece carries the kind's defaults.
    const planned = !!state.profile.engaged && !!furnitureModule(state).autoDesign;
    const asked = planned ? Object.entries(state.profile.needs ?? {}).filter(([, n]) => Number(n) > 0) as [string, number][] : [], holds: Record<string, { asked: number; holds: number }> = {};
    if (asked.length) {
      const metrics = WardrobePlanner.analyze(geometry.currentLayout(), geometry.plannerConfig());
      for (const [key, n] of asked) holds[key] = { asked: n, holds: Math.floor(metrics.capacities[key] ?? 0) };
    }
    const warnings: string[] = [];
    const front = gap('front');
    if (front !== null && front < 60) warnings.push(`${front} cm in front: hinged doors need 60 cm to open.`);
    for (const [key, h] of Object.entries(holds)) if (h.holds < h.asked) warnings.push(`Room for ${h.holds} of ${h.asked} ${key}.`);
    if (widths.some((_, i) => !geometry.sectionFits(i))) warnings.push('Some fittings rise into the top.');
    const doors = cabinetDoors(studioCtx, state, widths);
    return {
      wardrobe: k + 1, name: c.name, kind: pieceKind(state), ...placeOnWall(scene.studio, c),
      width: state.w, height: r1(state.h), depth: state.d,
      top: resolveShape(studioCtx, state).top.map(p => [r1(p.x), r1(p.y)] as const),
      sections,
      boards: (state.dividers ?? []).map((d, n) => d.orientation === 'horizontal'
        ? { board: n + 1, kind: 'shelf' as const, bay: d.i + 1, at: r1(d.y ?? 0), held: d.held ?? 'fixed' }
        : { board: n + 1, kind: 'partition' as const, bay: d.i + 1, at: r1(d.x ?? 0), held: null }),
      doors: doors.map(d => ({ door: leafKey(d.bay, d.row), leaves: d.of, type: state.fronts?.leaves?.[leafKey(d.bay, d.row)]?.type ?? 'hinged',
        // An opening that runs to the piece's top has no top of its own: the door's top edge binds, at its highest.
        from: r1(d.x0), bottom: r1(d.y0), width: r1(d.x1 - d.x0),
        height: r1((Number.isFinite(d.y1) ? d.y1 : Math.max(...doorTop(studioCtx, state, d.x0, d.x1).map(p => p.y))) - d.y0) })),
      // Fitted under a ceiling that comes down, it meets the ceiling: no gap above.
      gaps: { left: gap('left'), right: gap('right'), back: gap('back'), front, top: state.shape?.template === 'room' ? 0 : gap('top') },
      holds, warnings, ...describeDress(state, doors.some(d => d.of > 0)),
    };
  }

  /** The report for a scene (the editor's or one built from a spec). */
  function describeScene(scene: EditorScene): SceneReport {
    const studio = scene.studio;
    const room = studio ? {
      height: roomHeight(studio),
      walls: studio.walls.map(w => {
        const face = wallFace(studio, w);
        return {
          wall: wallNumber(w.id), length: r1(face?.length ?? 0), height: w.height, thickness: w.thickness, color: wallAppearance(w).color,
          openings: studio.openings.filter(o => o.wall === w.id).map(o => ({ kind: o.kind, from: r1(o.offset - o.width / 2 - (face?.start ?? 0)), width: o.width, height: o.height, sill: o.sill })),
        };
      }),
      fixtures: (studio.fixtures ?? []).map(f => {
        const wall = studio.walls.find(w => w.id === f.wall), face = wall && wallFace(studio, wall);
        return { kind: f.kind, type: f.type, wall: wallNumber(f.wall), at: r1(f.offset - (face?.start ?? 0)), width: f.width, depth: f.depth, height: f.height };
      }),
      furnishings: (studio.furnishings ?? []).map(f => ({ kind: f.kind, type: f.type, width: f.width, depth: f.depth, height: f.height, angle: f.angle })),
    } : null;
    const ceilings = (studio?.ceilings ?? []).map(c => {
      const fr = ceilingFrame(studio!, c), start = c.run === 'along' ? fr?.face.start ?? 0 : 0;
      return { wall: wallNumber(c.wall), run: c.run, depth: r1(c.depth), points: c.profile.map(p => [r1(p.t - start), r1(p.y)] as const) };
    });
    return { reportVersion: SCENE_REPORT_VERSION, room, ceilings, wardrobes: scene.wardrobes.map((c, k) => describeWardrobe(scene, c, k)) };
  }
  return { describeScene };
}
