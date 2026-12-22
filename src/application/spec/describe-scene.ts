import { interiorFloorOf, wardrobeDividerThickness, wardrobePanelThickness } from '../../domain/wardrobe/carcass';
import { pieceUser, settledUser, type PieceUser } from '../../domain/ergonomics/piece-users';
import type { PieceNote } from './build-spec-room';
import { unitUnder, worktopsOf } from '../../domain/kitchen/on-worktop';
import { isWorktopFixture } from '../../domain/kitchen/kitchen-units';
import type { EditorCabinet, EditorScene, EditorState } from '../projects/editor-scene';
import { createAlignTargets } from '../commands/align-commands';
import { createWardrobeGeometry } from '../../domain/geometry/wardrobe-geometry.js';
import { WardrobePlanner } from '../../domain/planner/wardrobe-planner.js';
import { roomHeight, wallFace, wallLine } from '../../domain/studio/studio';
import { skirtingOf, type Skirting } from '../../domain/studio/skirting';
import { skirtingTakenOff } from '../../domain/pieces/piece-skirting';
import { skirtingNotchOf } from '../../domain/wardrobe/skirting-cut';
import type { Studio } from '../../domain/studio/studio';
import { wallWidthsOf, type WallWidths } from '../../domain/studio/wall-widths';
import { ceilingFrame } from '../../domain/studio/studio-ceiling';
import { areaOf, insideOutline, planRooms } from '../../domain/studio/room-polygons';
import { wallSides } from '../../domain/studio/studio-draw';
import { resolveShape, sectionOrigins } from '../../domain/wardrobe/shape/wardrobe-shape';
import { fixturePlace } from '../../domain/studio/fixtures/fixture-place';
import { openFloorsOf } from '../../domain/wardrobe/open-floor';
import { type CableBoard, cableHolesOf } from '../../domain/wardrobe/cable-hole';
import { cablePlace } from '../../domain/wardrobe/cable-hole-rules';
import { cabinetDoors, doorTop } from '../../domain/wardrobe/door-layout';
import { leafKey } from '../../domain/wardrobe/front-styles';
import { furnitureModule } from '../../domain/furniture/furniture';
import { type KitchenSpan, unitAxes, worktopSteps } from '../../domain/kitchen/kitchen-runs';
import { resolveMaterials } from '../../domain/materials/configured-materials';
import { wallAppearance } from '../../domain/studio/studio-paint';
import { pieceKind } from '../../domain/furniture/piece-kind';
import { cornerCabinetWidths } from '../../domain/kitchen/corner-widths';
import { piecefronts } from '../../domain/drawings/fronts';
import { type Footing, placeOnWall, r1, turned, wallNumber } from '../../domain/practice/wall-place';
import { type FrontOwnDress, createPieceDescriber, type PieceDress } from './describe-piece';
import { builtMethodKeys } from '../../domain/construction/piece-methods';
import { TOP_EDGE } from '../../domain/construction/top-edge-methods';
import { cabinetBoards } from '../../domain/drawings/cabinet-boards';
import { legFeet, legPlaces } from '../../domain/make/leg-places';
import { DEFAULT_LEG_FINISH } from '../../domain/hardware/leg-finishes';
import { FURNITURE_LEG_ENTRY, legForm } from '../../domain/hardware/furniture-legs-hardware';
import { pieceVariant } from '../../domain/hardware/piece-variants';
import { onFurnitureLegs } from '../../domain/furniture/stand-choice';
import { plinthOf } from '../../domain/wardrobe/plinth-values';
import { overallSize } from '../../domain/drawings/overall-size';
import { carcassThicknessMm } from '../../domain/make/board-values';
import type { EditorDesign } from '../../domain/wardrobe/editor-design';
import { topReach } from '../../domain/wardrobe/top-reach';
import { hasOwnTop, topThicknessMm } from '../../domain/wardrobe/top-values';
import { type TopLoadKey, topLoadOf } from '../../domain/engine/physics/top-loads';
import { heightsFor, type WorkingHeightKey } from '../../domain/ergonomics/working-heights';
import { insertHeld, type DrawerInsertKey } from '../../domain/wardrobe/drawer-inserts';
import { setChoiceIn, type SetChoice } from '../../domain/wardrobe/fitting-sets';
import { hasHob, hobKindOf } from '../../domain/kitchen/hob-kinds';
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

/** A corner, opening or ceiling shape by its number: its id without the letter. */
const partNumber = (id: string) => Number(id.slice(1)) || id;

/** A section's cable hole, centimetres. */
export interface CableHoleReport { readonly in: CableBoard; readonly across: number; readonly left: number; readonly behind?: number; readonly from?: number }
/** The person of the project, none where neither their height nor their reach is set. */
export const personOf = ({ personHeight, maxReach }: EditorScene): Pick<SceneReport, 'person'> => personHeight === undefined && maxReach === undefined ? {}
  : { person: { ...(personHeight === undefined ? {} : { height: personHeight }), ...(maxReach === undefined ? {} : { maxReach }), ...(personHeight === undefined ? {} : { heights: heightsFor(personHeight) }) } };

export interface SceneReport {
  readonly reportVersion: typeof SCENE_REPORT_VERSION;
  /** The person the design is for, where it says: how tall they are, the highest they reach, and the heights over the floor
   * that suit them (ergonomics/working-heights.ts), which new pieces start at as near as they can be made. */
  readonly person?: { readonly height?: number; readonly maxReach?: number; readonly heights?: Readonly<Record<WorkingHeightKey, number>> };
  readonly room: null | {
    readonly height: number;
    /** The skirting board along the foot of the walls; null where there is none. */
    readonly skirting: Skirting | null;
    /** The plan's corners, numbered as an action names one: where each is on the floor (cm; x to the right, z down the
     * page of a floor plan, towards the viewer in 3D). A piece's `place` and a wall's ends use the same x and z. */
    readonly corners: readonly { corner: number | string; x: number; z: number }[];
    /** Each wall from one corner to another on its centre line. `length` is its front face inside the room, `faces` the
     * way that face looks (degrees, as a piece's turn: 0 towards +z, 90 towards +x); `front` and `back` are the enclosed
     * rooms each face looks into (null: none), `backLength` its back face where a room is behind it. `widths`: what it was
     * measured at three heights (`wall-length`), left out where it was measured once. An opening's
     * `from` is its left edge from the left end of the front face. */
    readonly walls: readonly { wall: number | string; from: number | string; to: number | string; length: number; faces: number; height: number; thickness: number; color: string;
      front: number | null; back: number | null; backLength?: number; widths?: WallWidths;
      openings: readonly { opening: number | string; kind: string; from: number; width: number; height: number; sill: number; x: number; z: number; hinge?: string; swing?: string }[] }[];
    /** The enclosed rooms the walls make, numbered by the lowest wall numbers round each (a room keeps its number while
     * its walls keep theirs): each one's floor area inside its walls (m²), the walls round it and its corners in order.
     * Empty where the walls close no room. */
    readonly rooms: readonly { room: number; area: number; walls: readonly (number | string)[]; corners: readonly (number | string)[] }[];
    /** What stands on a wall, numbered as a change names one (`fixture`): its kind and type, its wall, its middle along the
     * wall from the wall's left end inside (`at`), its size, and the middle of its footprint on the plan. */
    readonly fixtures: readonly { fixture: number; kind: string; type: string; wall: number | string; at: number; width: number; depth: number; height: number; x: number; z: number; turn: number }[];
    /** What stands on the floor, numbered as a change names one (`furnishing`): its kind and type, its size, the angle it
     * is turned to, where its middle is on the floor (`x`, `z`), and the wall nearest one of its sides, its middle along
     * that wall from the wall's left end inside, and how far that side is off it. */
    readonly furnishings: readonly { furnishing: number; kind: string; type: string; width: number; depth: number; height: number; angle: number; x: number; z: number;
      wall: number | string | null; at: number | null; off: number | null }[];
  };
  readonly ceilings: readonly { ceiling: number | string; wall: number | string; run: 'along' | 'across'; depth: number; points: readonly (readonly [number, number])[] }[];
  readonly wardrobes: readonly WardrobeReport[];
}
export interface WardrobeReport extends PieceDress {
  readonly wardrobe: number;
  readonly name: string;
  /** What it is: a wardrobe, a storage piece by its preset, or a kitchen unit by its unit type. */
  readonly kind: string;
  /** Its kind of hob (`hob-kind`), on a hob and on a cabinet with one built in. */
  readonly hob?: string;
  /** Who uses it (`used-by`), left out where that is the person the home is for. */
  readonly usedBy?: PieceUser;
  readonly against: number | string | null;
  readonly from: number | null;
  /** With `against`: the wall's back face, where the piece stands behind the wall (in the room at its back). */
  readonly side?: 'back';
  /** Where it stands on the floor, whatever it is against: the middle of its footprint (the plan's x and z, cm) and the
   * way it faces (degrees: 0 towards +z, 90 towards +x). What a `place` takes. */
  readonly x: number; readonly z: number; readonly turn: number;
  readonly width: number; readonly height: number; readonly depth: number;
  /** The top across the width, [from the left side, height] (two points when flat). */
  readonly top: readonly (readonly [number, number])[];
  /** Its bays, left to right: each one's clear width and where its inside starts from the piece's left side (`left`),
   * with its fittings as they stand: `from` is a fitting's underside above the inside floor, `left` its left edge from
   * the bay's left side inside (what `move-fitting` and `place-fitting` take); `front` what its own front has of its own
   * (`fitting-style`, `fitting-handle`, `change-fitting` decor), left out where it follows the piece; `set` which set of
   * waste bins it is (`change-fitting` set). `floor` is "open"
   * where the bay has no floor board (`bay-floor`), left out where it has one; `cable` its cable holes (`cable-hole`), left
   * out where it has none: the hole across and its middle from the bay's left side (`left`), and from the piece's back edge in
   * the top (`behind`) or above the inside floor in the back (`from`). */
  readonly sections: readonly { width: number; left: number; floor?: 'open'; cable?: readonly CableHoleReport[];
    fittings: readonly { kind: string; purpose: string | null; width: number; height: number; from: number; left: number; front?: FrontOwnDress; set?: SetChoice; insert?: DrawerInsertKey }[] }[];
  /** The inside floor above the floor the piece stands on (its plinth and bottom board): what every height inside the
   * piece is measured from. */
  readonly insideFloor: number;
  /** The thickness of its carcass boards, in millimetres (`carcass-thickness`). */
  readonly boardThicknessMm: number;
  /** Its top board, where it is not one more carcass board (`top` step): how thick, how far past the fronts (0 level with
   * them, null behind them) and past each side, its edge, and the piece's overall width and depth with it. */
  readonly topBoard?: { thicknessMm: number; pastFrontsMm: number | null; pastSidesMm: number; edge: string; overallWidth: number; overallDepth: number };
  /** What stands or sits on its top (`on-top` step), which Design check counts the top, the legs or the hangers for; left out where
   * nothing is put on it (a tall piece, a shaped top, a kitchen unit). */
  readonly onTop?: TopLoadKey;
  /** The legs in sight it stands on (`stand` step), left out where it stands on none: which, how tall (cm), a wooden one's
   * colour, and where their feet stand (`feet`: from the piece's left side and back, cm). */
  readonly legs?: { style: string; height: number; colour?: string; feet: readonly (readonly [number, number])[] };
  /** Its loose boards, numbered as a step names them (`board`): a shelf board or a partition, the bay it is in, and
   * where it is (a shelf board's height above the inside floor, a partition's distance from the left: `move-board`'s `to`).
   * Its extent as it is cut: `left` and `width` along the bay, `bottom` and `height` above the inside floor (a shelf
   * board's height is its thickness, a partition's width is), and its own thickness in millimetres. */
  readonly boards: readonly { board: number; kind: 'shelf' | 'partition'; bay: number; at: number; held: 'pins' | 'fixed' | null;
    left: number; width: number; bottom: number; height: number; thicknessMm: number }[];
  /** Its door spaces, named as a step and `fronts.leaves` name them (`door`: "bay.row" from 0): how many leaves hang
   * there (0: an open space a door can go on), how the door there opens (null with none), and its place on the front,
   * from the left side and the floor. */
  readonly doors: readonly { door: string; leaves: number; type: string | null; from: number; bottom: number; width: number; height: number }[];
  /** Gaps from the carcass to the walls, neighbours and ceiling, a filler strip or none in them; null where nothing is near. */
  readonly gaps: Readonly<Record<'left' | 'right' | 'back' | 'front' | 'top', number | null>>;
  /** For each possession it was planned for: how many it holds of how many asked. */
  readonly holds: Readonly<Record<string, { asked: number; holds: number }>>;
  readonly warnings: readonly string[];
  /** What is done with the skirting board it stands in (`skirting-behind`): taken off along it, or its sides cut round it,
   * with how high and deep the cut in each is (cm). Null where it stands in none. */
  readonly skirting: { readonly behind: 'taken-off' } | { readonly behind: 'cut-round'; readonly height: number; readonly depth: number } | null;
}

/** Where a piece stands on the floor plan. */
const standing = ({ x, z, angle, state }: { readonly x: number; readonly z: number; readonly angle: number; readonly state: { readonly w: number; readonly d: number } }): Footing => ({ x, z, angle, w: state.w, d: state.d });

/** The wall nearest one side of something standing on the floor, its middle along that wall and how far that side is off it. */
function besideWall(studio: Studio, f: { readonly x: number; readonly z: number; readonly angle: number; readonly width: number; readonly depth: number }) {
  let best: { wall: number | string; at: number; off: number } | null = null;
  const { u, v } = unitAxes(f.angle);
  for (const w of studio.walls) {
    const line = wallLine(studio, w), face = wallFace(studio, w);
    if (!line || !face) continue;
    const px = f.x - line.a.x, pz = f.z - line.a.z, along = px * line.ux + pz * line.uz;
    if (along < face.start - 1 || along > face.end + 1) continue;
    // Its half extent towards the wall, whichever way it is turned.
    const half = Math.abs(u.x * line.nx + u.z * line.nz) * f.width / 2 + Math.abs(v.x * line.nx + v.z * line.nz) * f.depth / 2;
    const off = px * line.nx + pz * line.nz - w.thickness / 2 - half;
    if (off > -2 && (!best || off < best.off)) best = { wall: wallNumber(w.id), at: r1(along - face.start), off: r1(Math.max(0, off)) };
  }
  return best ?? { wall: null, at: null, off: null };
}

/** A scene described for an agent under the studio's items. */
export function createSceneDescriber({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createSceneDescriber');
  const { describeDress, ownFront } = createPieceDescriber({ studioCtx });
  const { measureAround } = createAlignTargets({ studioCtx });
  /** What is done with the skirting board a piece stands in. */
  const skirtingDone = (scene: EditorScene, c: EditorCabinet): WardrobeReport['skirting'] => {
    const notch = skirtingNotchOf(c.state);
    return notch ? { behind: 'cut-round', height: notch.height, depth: notch.depth } : skirtingTakenOff(studioCtx, scene.studio, { ...c, design: c.state }).length ? { behind: 'taken-off' } : null;
  };

  /** A door style its fronts' finish is not made in: said, with what the fronts are made as and the finishes it is made in. */
  function styleWarnings(state: EditorCabinet['state'], dress: PieceDress): string[] {
    const fronts = dress.fronts, out: string[] = [];
    const said = (what: string, style: string, made: string, decor: string | undefined) => {
      const types = (studioCtx.get('front-styles', style)?.item.decors ?? []) as readonly string[];
      const why = state.doors === 'glass' && !decor ? 'glass doors' : `${what} finish (${decor ?? resolveMaterials(state).frontDecorId})`;
      return `Door style "${style}" is not made in ${why}: made as "${made}".`
        + (types.length ? ` It is made in finishes of type ${types.join(', ')}: catalog {"topic":"finishes","part":"fronts","type":"${types[0]}"}.` : '');
    };
    if (fronts?.madeAs) out.push(said('its fronts\'', fronts.style, fronts.madeAs, undefined));
    for (const [door, leaf] of Object.entries(fronts?.own ?? {})) if (leaf.madeAs) out.push(said(`door ${door}'s`, leaf.style ?? fronts!.style, leaf.madeAs, leaf.finish));
    return out;
  }

  /** What is read of a scene's kitchen runs once for all its pieces: its worktops, and where they step. */
  const runsRead = new WeakMap<EditorScene, { readonly tops: readonly KitchenSpan[]; readonly steps: ReturnType<typeof worktopSteps> }>();
  function runsOf(scene: EditorScene) {
    const read = runsRead.get(scene) ?? { tops: worktopsOf(studioCtx, scene.wardrobes), steps: worktopSteps(studioCtx, scene.wardrobes) };
    runsRead.set(scene, read);
    return read;
  }

  /** A base unit standing higher or lower than the one it touches: the worktop steps there. */
  function stepWarnings(scene: EditorScene, c: EditorCabinet): string[] {
    const byRise = new Map<number, number[]>();
    for (const step of runsOf(scene).steps) {
      if (step.unit !== c.id) continue;
      byRise.set(step.by, [...(byRise.get(step.by) ?? []), scene.wardrobes.findIndex(o => o.id === step.beside) + 1]);
    }
    return [...byRise].map(([by, pieces]) => `It stands ${Math.abs(by)} cm ${by > 0 ? 'higher' : 'lower'} than piece ${pieces.join(' and piece ')} beside it: the worktop steps there. `
      + 'Give the units of a run the same height and plinth-height.');
  }

  /** Section `i`'s cable holes, as they are made. */
  function cables(state: EditorState, i: number, left: number): { cable?: CableHoleReport[] } {
    const floor = interiorFloorOf(studioCtx, state);
    const cable = cableHolesOf(state).filter(hole => hole.bay === i).flatMap((hole): CableHoleReport[] => {
      const answer = cablePlace(studioCtx, state, hole);
      if (!('place' in answer)) return [];
      const { at: [x, y, z], d } = answer.place;
      return [{ in: hole.in, across: d / 10, left: r1(x - left), ...(hole.in === 'top' ? { behind: r1(z) } : { from: r1(y - floor) }) }];
    });
    return cable.length ? { cable } : {};
  }

  /** What a door hung at its side has in front of it where that is less than it sweeps, its own width: the door it is worst
   * for. Each is read on its own stretch of the face: what stands before an open bay, or where the run turns at a corner,
   * stops no other bay's door. A drawer and a drop-down door that something stops are the practice rules' (`access`). */
  function blockedDoor(scene: EditorScene, c: EditorCabinet, front: number | null): string[] {
    if (front === null) return [];
    const { u } = unitAxes(c.angle), doors = piecefronts(studioCtx, c.state, cornerCabinetWidths(studioCtx, c, scene.wardrobes)).fronts.filter(f => f.opens === 'side' && front < f.x1 - f.x0 - .5);
    const stopped = doors.flatMap(({ x0, x1 }) => {
      const by = (x0 + x1 - c.state.w) / 2, gap = measureAround(scene, { ...c, x: c.x + u.x * by, z: c.z + u.z * by, state: { ...c.state, w: x1 - x0 } }, ['front']).gaps[0];
      return gap && gap.distance < x1 - x0 - .5 ? [{ clear: r1(gap.distance), swept: r1(x1 - x0) }] : [];
    }).sort((a, b) => a.clear - a.swept - (b.clear - b.swept))[0];
    return stopped ? [`${stopped.clear} cm in front: its ${stopped.swept} cm door cannot open.`] : [];
  }

  /** A side set for doors that all hang in pairs, one left and one right: nothing shows of it. */
  const pairWarnings = (state: EditorCabinet['state'], doors: readonly { readonly of: number }[]) => {
    const hung = doors.filter(d => d.of > 0);
    return state.doorHang && hung.length && hung.every(d => d.of > 1) ? ['Its doors hang in pairs, one on the left and one on the right: door-hang changes nothing until they are one leaf each (door-leaves 1).'] : [];
  };

  /** `notes`: what building the change did to a piece that was not asked for. */
  function describeWardrobe(scene: EditorScene, c: EditorCabinet, k: number, notes: readonly PieceNote[] = []): WardrobeReport {
    const state = c.state, geometry = createWardrobeGeometry(studioCtx, () => state), widths = geometry.widths();
    const origins = sectionOrigins(studioCtx, state), open = openFloorsOf(state);
    const sections = widths.map((width, i) => ({
      width: r1(width), left: r1(origins[i] ?? 0), ...(open.has(i) ? { floor: 'open' as const } : {}), ...cables(state, i, origins[i] ?? 0),
      fittings: geometry.computeLayout(i).map((q, j) => {
        const it = state.secs[i]![j]!, set = setChoiceIn(studioCtx, state, it, q.w, it.h);
        return { kind: it.k, purpose: it.purpose ?? null, width: r1(q.w), height: r1(q.h), from: r1(q.relY0), left: r1(q.x0), ...ownFront(state, it), ...(set ? { set } : {}), ...insertHeld(it) };
      }),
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
    const front = gap('front'), warnings: string[] = blockedDoor(scene, c, front);
    // A sink or hob stands in the middle of its worktop: its wall is the wall of the cabinet it stands on.
    const under = isWorktopFixture(state) ? unitUnder(runsOf(scene).tops, scene.wardrobes, c) : undefined;
    for (const [key, h] of Object.entries(holds)) if (h.holds < h.asked) warnings.push(`Room for ${h.holds} of ${h.asked} ${key}.`);
    if (widths.some((_, i) => !geometry.sectionFits(i))) warnings.push('Some fittings rise into the top.');
    const doors = cabinetDoors(studioCtx, state, widths), dress = describeDress(state, doors.some(d => d.of > 0));
    warnings.push(...styleWarnings(state, dress), ...stepWarnings(scene, c), ...pairWarnings(state, doors), ...notes.filter(one => one.piece.id === c.id).map(one => one.said));
    const user = pieceUser(state);
    return {
      wardrobe: k + 1, name: c.name, kind: pieceKind(state),
      ...(hasHob(state) ? { hob: hobKindOf(state).key } : {}), ...(user ? { usedBy: settledUser(user) } : {}),
      ...placeOnWall(scene.studio, standing(c), under && standing(under)), x: r1(c.x), z: r1(c.z), turn: turned(c.angle),
      width: state.w, height: r1(state.h), depth: state.d,
      top: resolveShape(studioCtx, state).top.map(p => [r1(p.x), r1(p.y)] as const),
      sections, insideFloor: r1(geometry.interiorFloor()), boardThicknessMm: Math.round(wardrobePanelThickness(studioCtx, state) * 10), ...ownTop(state), ...legsUnder(state), ...onTop(state, c.y || 0),
      boards: (state.dividers ?? []).map((d, n) => {
        const r = geometry.visibleRect(d), cut = { left: r1(r.x0), width: r1(r.x1 - r.x0), bottom: r1(r.y0), height: r1(r.y1 - r.y0), thicknessMm: Math.round(wardrobeDividerThickness(studioCtx, state, d) * 10) };
        return d.orientation === 'horizontal'
          ? { board: n + 1, kind: 'shelf' as const, bay: d.i + 1, at: r1(d.y ?? 0), held: d.held ?? 'fixed', ...cut }
          : { board: n + 1, kind: 'partition' as const, bay: d.i + 1, at: r1(d.x ?? 0), held: null, ...cut };
      }),
      doors: doors.map(d => ({ door: leafKey(d.bay, d.row), leaves: d.of, type: d.of ? state.fronts?.leaves?.[leafKey(d.bay, d.row)]?.type ?? 'hinged' : null,
        // An opening that runs to the piece's top has no top of its own: the door's top edge binds, at its highest.
        from: r1(d.x0), bottom: r1(d.y0), width: r1(d.x1 - d.x0),
        height: r1((Number.isFinite(d.y1) ? d.y1 : Math.max(...doorTop(studioCtx, state, d.x0, d.x1).map(p => p.y))) - d.y0) })),
      // Fitted under a ceiling that comes down, it meets the ceiling: no gap above.
      gaps: { left: gap('left'), right: gap('right'), back: gap('back'), front, top: state.shape?.template === 'room' ? 0 : gap('top') },
      holds, warnings, skirting: skirtingDone(scene, c), ...dress,
    };
  }

  /** The piece's top board as it is built, where it is a board of its own. */
  function ownTop(state: EditorDesign): Pick<WardrobeReport, 'topBoard'> {
    const reach = topReach(studioCtx, state), edge = builtMethodKeys(state)[TOP_EDGE.key], thicknessMm = topThicknessMm(studioCtx, state);
    if (!hasOwnTop(state) || thicknessMm === carcassThicknessMm(studioCtx, state) && reach.front === undefined && !reach.side) return {};
    const { w: width, d: depth } = overallSize(studioCtx, state);
    return { topBoard: { thicknessMm, pastFrontsMm: reach.front === undefined ? null : Math.round(reach.front * 10), pastSidesMm: Math.round(reach.side * 10), edge: edge!,
      overallWidth: r1(width), overallDepth: r1(depth) } };
  }

  /** What is on the piece's top, where something may be. */
  function onTop(state: EditorDesign, y: number): Pick<WardrobeReport, 'onTop'> {
    const load = topLoadOf(studioCtx, state, y);
    return load ? { onTop: load.key } : {};
  }

  /** The legs in sight it stands on. */
  function legsUnder(state: EditorDesign): Pick<WardrobeReport, 'legs'> {
    if (!onFurnitureLegs(state)) return {};
    const leg = pieceVariant(studioCtx, state, FURNITURE_LEG_ENTRY), feet = legPlaces(studioCtx, state, cabinetBoards(studioCtx, state)).flatMap(place => legFeet(place.x, place.z, place.leg));
    return { legs: { style: leg.key, height: r1(plinthOf(state)), ...(legForm(leg).material === 'wood' ? { colour: state.construction?.legFinish ?? DEFAULT_LEG_FINISH } : {}), feet: feet.map(([x, z]) => [r1(x), r1(z)] as const) } };
  }

  /** The room of a scene, without its furniture: its plan, openings, ceilings, fixtures and furnishings. */
  function describeRoom(scene: EditorScene): Pick<SceneReport, 'room' | 'ceilings'> {
    const studio = scene.studio;
    const found = studio ? planRooms(studio) : [], faced = studio ? wallSides(studio, found) : new Map<string, { front: number | null; back: number | null }>();
    const byNumber = <T extends { id: string }>(parts: readonly T[]) => [...parts].sort((p, q) => (Number(p.id.slice(1)) || 0) - (Number(q.id.slice(1)) || 0));
    // A room keeps its number while its walls keep theirs: rooms are numbered by the lowest wall numbers round them, not by size.
    const round = found.map((_, i) => byNumber((studio?.walls ?? []).filter(w => { const s = faced.get(w.id); return s?.front === i || s?.back === i; })));
    const order = found.map((_, i) => i).sort((p, q) => {
      const a = round[p]!.map(w => Number(w.id.slice(1))), b = round[q]!.map(w => Number(w.id.slice(1)));
      for (let k = 0; k < Math.min(a.length, b.length); k++) if (a[k] !== b[k]) return a[k]! - b[k]!;
      return a.length - b.length;
    });
    const numbered = (index: number | null | undefined) => index === null || index === undefined ? null : order.indexOf(index) + 1;
    const room = studio ? {
      height: roomHeight(studio), skirting: skirtingOf(studio) ?? null,
      corners: byNumber(studio.corners).map(c => ({ corner: partNumber(c.id), x: r1(c.x), z: r1(c.z) })),
      walls: byNumber(studio.walls).map(w => {
        const face = wallFace(studio, w), behind = numbered(faced.get(w.id)?.back), line = wallLine(studio, w), widths = wallWidthsOf(studio, w);
        return {
          wall: wallNumber(w.id), from: partNumber(w.a), to: partNumber(w.b), length: r1(face?.length ?? 0), faces: turned(line?.angle ?? 0), height: w.height, thickness: w.thickness,
          color: wallAppearance(w).color, front: numbered(faced.get(w.id)?.front), back: behind, ...(behind === null ? {} : { backLength: r1(wallFace(studio, w, 'back')?.length ?? 0) }), ...(widths && { widths }),
          openings: studio.openings.filter(o => o.wall === w.id).map(o => ({ opening: partNumber(o.id), kind: o.kind, from: r1(o.offset - o.width / 2 - (face?.start ?? 0)), width: o.width, height: o.height,
            sill: o.sill, x: r1((line?.a.x ?? 0) + (line?.ux ?? 0) * o.offset), z: r1((line?.a.z ?? 0) + (line?.uz ?? 0) * o.offset), ...(o.kind === 'door' ? { hinge: o.hinge ?? 'left', swing: o.swing ?? 'in' } : {}) })),
        };
      }),
      rooms: order.map((i, n) => ({ room: n + 1, area: Math.round(areaOf(insideOutline(studio, found[i]!.floor)) / 100) / 100,
        walls: round[i]!.map(w => wallNumber(w.id)), corners: [...new Set(found[i]!.floor.map(c => partNumber(c.id)))] })),
      fixtures: (studio.fixtures ?? []).map((f, n) => {
        const wall = studio.walls.find(w => w.id === f.wall), face = wall && wallFace(studio, wall);
        const solid = fixturePlace(studio, f)?.solid;
        return { fixture: n + 1, kind: f.kind, type: f.type, wall: wallNumber(f.wall), at: r1(f.offset - (face?.start ?? 0)), width: f.width, depth: f.depth, height: f.height,
          x: r1(solid?.x ?? 0), z: r1(solid?.z ?? 0), turn: turned(solid?.angle ?? 0) };
      }),
      furnishings: (studio.furnishings ?? []).map((f, n) => ({ furnishing: n + 1, kind: f.kind, type: f.type, width: f.width, depth: f.depth, height: f.height, angle: f.angle, x: r1(f.x), z: r1(f.z),
        ...besideWall(studio, f) })),
    } : null;
    const ceilings = (studio?.ceilings ?? []).map(c => {
      const fr = ceilingFrame(studio!, c), start = c.run === 'along' ? fr?.face.start ?? 0 : 0;
      return { ceiling: partNumber(c.id), wall: wallNumber(c.wall), run: c.run, depth: r1(c.depth), points: c.profile.map(p => [r1(p.t - start), r1(p.y)] as const) };
    });
    return { room, ceilings };
  }
  /** The report for a scene (the editor's or one built from a spec), with what building it did that was not asked for. */
  const describeScene = (scene: EditorScene, notes: readonly PieceNote[] = []): SceneReport =>
    ({ reportVersion: SCENE_REPORT_VERSION, ...personOf(scene), ...describeRoom(scene), wardrobes: scene.wardrobes.map((c, k) => describeWardrobe(scene, c, k, notes)) });
  return { describeScene, describeRoom, describePiece: describeWardrobe };
}
