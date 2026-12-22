import { hangsOnWall } from '../furniture/piece-stand';
import { FRONT_TYPES, frontHangsOn } from '../wardrobe/front-types';
import { FIXED_PANEL_SCREW_SIZE } from '../hardware/fixed-panel-screw';
import type { Board, MountedBoard } from '../drawings/cabinet-boards';
import { isFrontBoard, piecefronts, type Front } from '../drawings/fronts';
import { cornerFaceWidths } from '../drawings/corner-widths';
import type { PlacedPiece } from '../drawings/room-pieces';
import { isKitchen } from '../furniture/furniture';
import { installationKind, kitchenUnit } from '../kitchen/kitchen-units';
import { resolveMaterials } from '../materials/configured-materials';
import { getDecor } from '../materials/decor-catalog';
import {
  APPLIANCE_KIT_ENTRY, CABINET_HANGER_ENTRY, CARGO_MECHANISM_ENTRY, HANDLE_ENTRY, HINGE_ENTRY, SCREW_ENTRY,
  RAIL_ENTRY, SHELF_BRACKET_ENTRY,
  SHELF_PIN_ENTRY, WALL_BRACKET_ENTRY, hardware as hardwareEntry,
} from '../hardware/hardware-registry';
import { createWardrobeGeometry } from '../geometry/wardrobe-geometry.js';
import { hasPlinth, wardrobePanelThickness } from '../wardrobe/carcass';
import { fitting, FITTING_HARDWARE_KEYS, hasTrait, type FittingHardware } from '../wardrobe/fittings';
import { setIn } from '../wardrobe/fitting-sets';
import { pulloutSpans, uprightsAround } from '../wardrobe/door-hinges';
import { handleFittingSize, handlePlacement, resolveHandle, resolveLeafHandle } from '../wardrobe/handles';
import { doorHandleHeight } from '../wardrobe/front-values';
import { boreIsClear } from './bore-clearance';
import { liftScrews, liftsUp, pieceHinges } from './piece-hinges';
import { frontDecorOf } from './front-weight';
import { completeDrawerHardware } from './drawer-installation';
import { connectorStations, type Fitting, type Groove, type Hole } from './make-joints';
import { heightsAt, thinAxis, type Vec3 } from './make-measures';
import { cargoPulloutGeometry, onPulloutFrame } from '../kitchen/cargo-pullout';
import { slidingHardware } from './make-sliding';
import { frontGrips } from '../wardrobe/made-fronts';
import { withPieceItem } from '../hardware/piece-variants';
import { pieceRunner } from '../hardware/piece-runner';
import { runnerUnder } from '../wardrobe/drawer-runners';
import { pieceMethodFittings } from './method-parts';
import { cableGrommets } from './cable-grommets';

import type { StudioContext } from '../catalog/studio-context';
/** The System 32 line: holes for plates and pins sit 37 mm in from a board's front edge. */
export const SYSTEM_LINE = (SHELF_PIN_ENTRY.rules.systemLineMm ?? 37) / 10;
/** One System 32 step: shelf pin rows are this far apart. */
const PITCH = (SHELF_PIN_ENTRY.rules.pitchMm ?? 32) / 10;
const HANDLE_THROUGH_HOLE = HANDLE_ENTRY.drilling[0]!;
const HANDLE_BACK_HOLE = HANDLE_ENTRY.drilling[1]!;

/** Whether a hole drilled into an upright's face at `at` (going in along x, `sign` the way it faces out) is in another
 * hole's way: any bore already in that board that it would come within 2 mm of, in three dimensions (bore-clearance.ts):
 * one beside it on the same face, a connector's right through the board or run in from its end, or one from the other
 * face that it would meet. */
function inTheWay(boards: readonly Board[], holes: readonly Hole[], post: { b: Board; i: number }, at: Vec3, sign: 1 | -1, hole: { d: number; depth: number }, kind: Hole['kind'] = 'runner') {
  return !boreIsClear(boards, holes, { board: post.i, kind, at, axis: 0, sign, d: hole.d, depth: hole.depth });
}

/** Whether a fitting's hardware is a set bought whole and mounted as one thing (the registry sells it as a set). The
 * cargo mechanism is one too, but Make sets it out part by part above. */
const isSet = (key: FittingHardware) => key !== 'cargoMechanism' && hardwareEntry(FITTING_HARDWARE_KEYS[key])?.unit === 'set';
/** Where a fixed panel's screws go: two rows up its length, 5 cm in from each end and no more than 30 cm apart, on
 * the lines a quarter of its width in from each long edge (one row down the middle of a strip under 10 cm wide). */
function fixedPanelStations(b: Board): Vec3[] {
  const t = ({ x: 0, y: 1, z: 2 } as const)[thinAxis(b)], lo = [b.x0, b.y0, b.z0], hi = [b.x1, b.y1, b.z1];
  const [u, v] = ([0, 1, 2] as const).filter(k => k !== t).sort((p, q) => (hi[q]! - lo[q]!) - (hi[p]! - lo[p]!)) as [0 | 1 | 2, 0 | 1 | 2];
  const wide = hi[v]! - lo[v]!, rows = wide < 10 ? [lo[v]! + wide / 2] : [lo[v]! + wide / 4, hi[v]! - wide / 4];
  return rows.flatMap(row => connectorStations(hi[u]! - lo[u]!).map(s => { const p = [0, 0, 0]; p[t] = lo[t]!; p[u] = lo[u]! + s; p[v] = row; return p as unknown as Vec3; }));
}

export { pulloutSpans, uprightsAround };
export const centre = (b: Board): Vec3 => [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, (b.z0 + b.z1) / 2];
/** The cut front that is this board. */
export const frontOf = (fronts: readonly Front[], b: Board) => fronts.find(f => isFrontBoard(f, b));

/** Hinges, runners, shelf pins and handles, with the holes each needs, and the rails, legs, hangers and wall brackets.
 * `drilled`: the holes the joints already have, which runner screws keep clear of. */
export function frontHardware(studioCtx: StudioContext, piece: PlacedPiece, pieces: readonly PlacedPiece[], boards: readonly MountedBoard[], drilled: readonly Hole[] = []) {
  const { design } = piece, holes: Hole[] = [], fittings: Fitting[] = [], h = design.h, kitchen = isKitchen(design);
  const { fronts, inside } = piecefronts(studioCtx, design, cornerFaceWidths(studioCtx, piece, pieces)), handle = resolveHandle(studioCtx, resolveMaterials(design));
  const hung = pieceHinges(studioCtx, design, boards, fronts, piece.sides, drilled);
  // A glass or mirror face takes no screw through it: no handle holes.
  const glass = (studioCtx: StudioContext, b: Board) => { try { return getDecor(studioCtx, frontDecorOf(design, b)).category === 'glass_mirror' || !!frontOf(fronts, b)?.glass; } catch { return false; } };
  boards.forEach((b, i) => {
    if (b.stock !== 'door' && b.stock !== 'front') return;
    const f = frontOf(fronts, b);
    if (f && frontHangsOn(f.type, !!f.label) === HINGE_ENTRY.key) {
      // One answer for Make and the 3D view (piece-hinges.ts).
      const solved = hung.get(b)!;
      const { hinge, edgeX, post, faceX: face, sign, kind, stations, cranking, plateHeight, plateZ: z } = solved;
      const pitch = kind.plate.pitch / 10;
      for (const y of stations) {
        const inset = (kind.cup?.fromEdge ?? 22.5) / 10, cup: Vec3 = [edgeX + (hinge === 'left' ? inset : -inset), y, b.z0];
        if (kind.cup) holes.push({ board: i, kind: 'cup', at: cup, axis: 2, sign: 1, d: kind.cup.d, depth: kind.cup.depth, of: fittings.length });
        fittings.push({ kind: 'hinge', at: cup, axis: 2, boards: post ? [i, post.i] : [i], size: kind.size, purpose: cranking, item: kind.key });
        if (!post) continue;
        for (const dy of [-pitch / 2, pitch / 2]) holes.push({ board: post.i, kind: 'plate', at: [face, y + dy, z], axis: 0, sign, ...kind.plate.screw, of: fittings.length });
        fittings.push({ kind: 'plate', at: [face, y, z], axis: 0, boards: [post.i], size: plateHeight });
      }
    }
    // A drawer's own front behind a door that covers it has a finger grip, not a handle (D4).
    const grip = !f && !!b.behindDoor;
    // A front made in a style that is its own grip (a handle rail; made-fronts.ts): no handle drilled.
    const rail = (!!f || b.name === 'Drawer front') && !grip && frontGrips(studioCtx, design, b);
    const leafH = b.handle ? resolveLeafHandle(studioCtx, resolveMaterials(design), b.handle) : handle;
    // A sliding leaf has no handle that stands proud: it would catch the leaf passing in front of it (make-sliding.ts).
    const handleAt = f ? (f.type && !f.own ? FRONT_TYPES[f.type].handle : 'none') : b.name === 'Drawer front' ? FRONT_TYPES.drawer.handle : 'none';
    if (!leafH.none && !grip && !rail && handleAt !== 'none') {
      const centred = !f && b.name === 'Drawer front' && !!b.overlay;
      const at = handlePlacement({ ...b, door: handleAt === 'door', bottom: handleAt === 'bottom', hinge: f?.hinge, centred }, leafH, doorHandleHeight(design));
      const back = at.back, z = back ? b.z0 : b.z1;
      const holeSpec = back ? HANDLE_BACK_HOLE : HANDLE_THROUGH_HOLE;
      if (!glass(studioCtx, b)) for (const [x, y] of at.screws) holes.push({ board: i, kind: 'handle', at: [x, y, z], axis: 2, sign: back ? 1 : -1, d: holeSpec.dMm, depth: holeSpec.depthMm, of: fittings.length });
      fittings.push({ kind: 'handle', at: [at.x, at.y, b.z1], axis: 2, boards: [i], size: handleFittingSize(leafH), item: leafH.kind.key,
        ...(leafH.finish !== handle.finish ? { handleFinish: leafH.finish } : {}) });
    }
  });
  // Cargo pull-out hardware: GTV Cargo Movix 150/200 runners (374 mm vertical spacing), 4 slide brackets + M4×6 locking screws,
  // 2 3D-adjustable front fittings (78 mm screw pattern, 374 mm vertical spacing, "GTV move" covers), 4×14 screws, and pilot holes.
  boards.forEach((b, i) => {
    if (!onPulloutFrame(b)) return;
    const [cx, cy] = centre(b), { left, right } = uprightsAround(boards, cx, cy, h);
    const { cargoPullouts } = piecefronts(studioCtx, design, cornerFaceWidths(studioCtx, piece, pieces));
    const cargo = cargoPullouts.find(c => Math.abs(c.cx - cx) < 1 && Math.abs(c.y0 - b.y0) < 5)
      ?? cargoPulloutGeometry(cx, b.y0, b.x1 - b.x0, b.y1 - b.y0, design.d);
    const runner = cargo.runners.length * 10;
    const sideMounted = cargo.mount !== 'bottom';
    // The board its runner lies on or hangs under: the unit's base or top, or the fixed board the frame brings (kitchen-seats.ts).
    const lying = (face: 'y0' | 'y1', y: number) => boards.findIndex(q => q.stock === 'carcass' && thinAxis(q) === 'y' && q.x0 < cx && q.x1 > cx && Math.abs(q[face] - y) < .1);
    const top = cargo.isTall ? lying('y0', cargo.runners.top!.y1) : -1;
    const lower = sideMounted ? (cargo.mount === 'right' ? right : left)?.i ?? -1 : lying('y1', cargo.runners.bottom.y0);
    const fixed = [lower, top].filter(idx => idx >= 0);
    fittings.push({
      kind: 'runner',
      cargo,
      at: [cx, cargo.runners.bottom.y0, (cargo.runners.bottom.z0 + cargo.runners.bottom.z1) / 2],
      axis: sideMounted ? 0 : 1,
      boards: [i, ...fixed],
      size: String(runner),
      runner: { moving: fixed.map(() => i), fixed },
    });
    const cargoSlideDrill = CARGO_MECHANISM_ENTRY.drilling[0]!;
    const cargoSlideFix = CARGO_MECHANISM_ENTRY.fixings[0]!;
    const cargoLockFix = CARGO_MECHANISM_ENTRY.fixings[1]!;
    const cargoFrontDrill = CARGO_MECHANISM_ENTRY.drilling[1]!;
    const cargoFrontFix = CARGO_MECHANISM_ENTRY.fixings[2]!;
    const cargoFrontSetback = (cargoSlideDrill.lineMm ?? 45) / 10;
    for (const host of fixed) {
      const q = boards[host]!, upper = host === top;
      const axis = sideMounted && !upper ? 0 as const : 1 as const;
      const sign = axis === 0 ? (cargo.mount === 'right' ? 1 as const : -1 as const) : upper ? 1 as const : -1 as const;
      // Side-mounted Cargo Movix uses both lower slide (min 50 mm) and upper slide (+374 mm) on the carcass side wall.
      const slideLevels = sideMounted && !upper && cargo.runners.top
        ? [(cargo.runners.bottom.y0 + cargo.runners.bottom.y1) / 2, (cargo.runners.top.y0 + cargo.runners.top.y1) / 2]
        : [cargo.runners.bottom.y0 + 1.5];
      for (const slideY of slideLevels) {
        for (const distance of [cargoFrontSetback, runner / 10 - 5]) {
          const at: Vec3 = [
            axis === 0 ? (sign < 0 ? q.x1 : q.x0) : cx,
            axis === 1 ? (upper ? q.y0 : q.y1) : slideY,
            cargo.runners.bottom.z1 - distance,
          ];
          const of = fittings.length;
          fittings.push({ kind: 'screw', at, axis, boards: [host], size: cargoSlideFix.size, purpose: cargoSlideFix.purpose ?? 'runner-mount' });
          holes.push({ board: host, kind: 'runner', at, axis, sign, d: cargoSlideDrill.dMm, depth: cargoSlideDrill.depthMm, of });
        }
      }
    }

    fittings.push({
      kind: 'support',
      at: [cx, (b.y0 + b.y1) / 2, (b.z0 + b.z1) / 2],
      axis: 2,
      boards: [i],
      cargo,
      size: `cargo frame:${cargo.tiers}:${cargo.basketStyle}:${cargo.mount}`,
    });

    for (let k = 0; k < cargo.baskets.length; k++) {
      const bkt = cargo.baskets[k]!;
      const bz = (bkt.base.z0 + bkt.base.z1) / 2;
      fittings.push({
        kind: 'rail',
        at: [cx, bkt.base.y0, bz],
        axis: 2,
        boards: [i],
        cargo,
        size: `cargo basket:${cargo.basketStyle}`,
      });
    }

    // 4 × M4 × 6 machine screws locking the 4 basket slide brackets (2–3 pręt & 16–17 pręt) to the slides (Manual Page 4 Step 3).
    for (const sb of cargo.slideBrackets) {
      fittings.push({ kind: 'screw', at: sb.screwAt, axis: 1, boards: [i], size: cargoLockFix.size, purpose: cargoLockFix.purpose ?? 'cargo-lock' });
    }

    // 2 × 3D-adjustable front fittings (Mocowania frontu 103.5 × 36.5 mm, 78 mm screw spacing) + 4 × 4×14 screws (Manual Page 5 Step 4).
    for (const br of cargo.brackets) {
      fittings.push({ kind: 'plate', at: [cx, br.y, b.z0], axis: 2, boards: [i], size: 'cargo front bracket' });
      for (const s of br.screws) {
        const screwOf = fittings.length;
        fittings.push({ kind: 'screw', at: [s[0], s[1], b.z0], axis: 2, boards: [i], size: cargoFrontFix.size, purpose: cargoFrontFix.purpose ?? 'drawer-front' });
        holes.push({ board: i, kind: 'pilot', at: [s[0], s[1], b.z0], axis: 2, sign: 1, d: cargoFrontDrill.dMm, depth: cargoFrontDrill.depthMm, of: screwOf });
      }
    }
  });
  // Runners: a pair for every drawer box, each rail screwed to the upright beside it through its front bracket, its rear
  // peg in a hole near its end: where the piece's runner says for its length (piece-runner.ts).
  const slide = pieceRunner(studioCtx, design), { slotMm, screwHole, pegHole } = slide.cabinet, foot = slide.cabinet.belowBoxMm / 10;
  // A hole this far behind the first screw, counted in the steps its rail's own holes repeat at where they do.
  const behind = (mm: number) => slotMm ? mm / slotMm * (slotMm / 10) : mm / 10;
  boards.forEach((b, i) => {
    if (b.name !== 'Box side') return;
    // Its length goes with the box's, from its front face to the back's rear face.
    const back = boards.find(q => q.name === 'Box back' && Math.abs(q.y0 - b.y0) < .01 && q.x0 <= b.x0 + .01 && q.x1 >= b.x1 - .01);
    const boxFront = boards.find(q => q.name === 'Box front' && Math.abs(q.y0 - b.y0) < .01 && q.x0 <= b.x0 + .01 && q.x1 >= b.x1 - .01);
    const runner = runnerUnder(slide, (boxFront?.z1 ?? b.z1) - (back?.z0 ?? b.z0));
    const [cx, cy] = centre(b), { left, right } = uprightsAround(boards, cx, cy, h);
    if (!left || !right) return;
    const upright = b.x0 - left.b.x1 < right.b.x0 - b.x1 ? left : right, sign = upright === left ? -1 : 1, y = b.y0 - foot;
    // A drawer standing clear of a door's hinges runs on the strip beside it, not on the upright behind that (hinge-spacers.ts).
    const strip = boards.findIndex(q => q.name === 'Hinge spacer' && q.y0 < y && q.y1 > y && (sign < 0 ? q.x1 <= b.x0 && q.x0 >= upright.b.x1 - .01 : q.x0 >= b.x1 && q.x1 <= upright.b.x0 + .01));
    const post = strip < 0 ? upright : { b: boards[strip]!, i: strip }, face = sign < 0 ? post.b.x1 : post.b.x0;
    // One fitting is the pair: the left side adds it, the right side's holes are for it too.
    if (sign < 0) fittings.push({ kind: 'runner', at: [face, y, (back?.z0 ?? b.z0) + runner.lengthMm / 20 + (runner.boxMm - runner.lengthMm) / 10], axis: 0, boards: [i, post.i], size: String(runner.lengthMm) });
    const of = fittings.map((f, k) => f.kind === 'runner' && Math.abs(f.at[1] - y) < .01 ? k : -1).reduce((m, k) => Math.max(m, k), -1);
    const first = runner.screwsMm[0]!, steps = slotMm ? [0, -1, -2, -3, ...strip < 0 ? [1, 2] : [-4, -5]] : [0];
    for (const [k, inMm] of [...runner.screwsMm, runner.pegMm].entries()) {
      // The front bracket's screws go into pilot holes; the rear peg into a hole of its own.
      const hole = k < runner.screwsMm.length ? screwHole : pegHole, bore = { d: hole.dMm, depth: hole.depthMm };
      // A screw in another hole's way (a hinge plate's, or a runner's from the other face of a partition with drawers
      // level either side) goes in the runner's next free slot back, a step at a time, or else forward.
      const z = upright.b.z1 - first / 10 - behind(inMm - first), free = (z: number) => !inTheWay(boards, [...drilled, ...holes], post, [face, y, z], sign, bore);
      const slots = steps.map(k => z + k * (slotMm / 10)).filter(s => s >= post.b.z0 + 2 && s <= post.b.z1 - 2);
      holes.push({ board: post.i, kind: 'runner', at: [face, y, slots.find(free) ?? z], axis: 0, sign, ...bore, of });
    }
  });
  // Shelf pins: four under every adjustable shelf, in a row of five either side to move it up or down. A row that
  // would run into a connector or a plate screw moves a System 32 step back or forward; a row that meets the row of a
  // shelf at the same height on the other face of a partition is drilled right through, one hole for both pins
  // (two 10 mm holes would leave nothing between them in an 18 mm board).
  const pinHole = SHELF_PIN_ENTRY.drilling[0]!;
  const pinStationsCm = (pinHole.stationsMm ?? [-64, -32, 0, 32, 64]).map(mm => mm / 10);
  boards.forEach((b, i) => {
    if (b.note !== 'adjustable') return;
    const { left, right } = uprightsAround(boards, (b.x0 + b.x1) / 2, b.y0, h);
    for (const [post, face, sign] of [[left, left?.b.x1, -1], [right, right?.b.x0, 1]] as const) {
      if (!post || face === undefined) continue;
      const far = sign < 0 ? post.b.x0 : post.b.x1;
      for (const line of [b.z0 + SYSTEM_LINE, b.z1 - SYSTEM_LINE]) {
        const row = (z: number): Hole[] => pinStationsCm.map(dy => ({ board: post.i, kind: 'pin' as const, at: [face, b.y0 + dy, z] as Vec3, axis: 0 as const, sign, d: pinHole.dMm, depth: pinHole.depthMm, of: fittings.length }));
        // The row opposite, from the other face: the same holes seen from behind.
        const opposite = (p: Hole) => (o: Hole) => o.board === post.i && o.kind === 'pin' && o.axis === 0 && o.sign === -sign
          && Math.abs(o.at[1] - p.at[1]) < .005 && Math.abs(o.at[2] - p.at[2]) < .005 && Math.abs(o.at[0] - far) < .005;
        const all = () => [...drilled, ...holes];
        const free = (z: number) => row(z).every(p => boreIsClear(boards, all(), p, opposite(p), true));
        const z = [0, PITCH, -PITCH, 2 * PITCH, -2 * PITCH].map(step => line + step).find(free) ?? line;
        for (const p of row(z)) {
          const met = holes.findIndex(opposite(p));
          if (met >= 0) { holes[met] = { ...holes[met]!, depth: 0 }; holes.push({ ...p, depth: 0 }); } else holes.push(p);
        }
        fittings.push({ kind: 'pin', at: [face, b.y0, z], axis: 0, boards: [i, post.i] });
      }
    }
  });
  // Hanging rails with an end support at each side, cut 4 mm shorter than the bay.
  const railCutShortMm = RAIL_ENTRY.rules.clearanceMm.endCutShort ?? 4;
  for (const r of inside.filter(x => x.kind === 'rail')) {
    const y = r.y0, at: Vec3 = [(r.x0 + r.x1) / 2, y, design.d / 2];
    fittings.push({ kind: 'rail', at, axis: 0, boards: [], size: String(Math.round((r.x1 - r.x0) * 10) - railCutShortMm) });
    // Each end support is screwed to the upright it stands against.
    const { left, right } = uprightsAround(boards, at[0], y, h), on = (post: typeof left) => post ? [post.i] : [];
    fittings.push({ kind: 'support', at: [r.x0, y, design.d / 2], axis: 0, boards: on(left) }, { kind: 'support', at: [r.x1, y, design.d / 2], axis: 0, boards: on(right) });
  }
  // Sets bought whole and mounted by their maker's template (pull-down rails, trouser racks, baskets, flap lifts, corner
  // mechanisms): one for each fitting that names it, on the uprights of its bay, with its screws from the registry.
  // The layout's `y0` is already from the floor (wardrobe-rules/layout.js), in a wardrobe as in a kitchen unit.
  const editing = { ...design, sel: 0, item: -1, divider: -1, space: null }, geometry = createWardrobeGeometry(studioCtx, () => editing);
  const stock = wardrobePanelThickness(studioCtx, design);
  let bayLeft = stock;
  if (!installationKind(design) && !piece.fixture) geometry.widths().forEach((sw: number, i: number) => {
    geometry.computeLayout(i).forEach((pos: { off: number; w: number; y0: number }, j: number) => {
      const it = design.secs[i]?.[j];
      for (const key of (it ? fitting(it.k)?.hardware ?? [] : []) as readonly FittingHardware[]) {
        if (!isSet(key)) continue;
        const kind = FITTING_HARDWARE_KEYS[key] as Fitting['kind'];
        const x = bayLeft + pos.off + pos.w / 2, y = pos.y0 + (it?.h ?? 0) / 2, { left, right } = uprightsAround(boards, x, y, h);
        const front = boards.findIndex(b => b.stock === 'front' && b.x0 <= x && b.x1 >= x && b.y0 <= y && b.y1 >= y);
        const base = boards.findIndex(b => b.name === 'Base');
        // A flap's lift fitting carries its front; so does a pull-out set behind a kitchen front (B80: the basket on its runners).
        const carries = kind === 'liftFitting' || (kitchen && hasTrait(it?.k, 'pullout'));
        const on = kind === 'cornerMechanism' ? (base >= 0 ? [base] : []) : [...(carries && front >= 0 ? [front] : []), ...[left, right].flatMap(u => u ? [u.i] : [])];
        // One made in fixed sizes is bought as the set that goes in there (fitting-sets.ts): its size, its bins, its price.
        const set = it && setIn(studioCtx, design, it, pos.w, it.h);
        fittings.push({ kind, at: [x, y, design.d / 2], axis: kind === 'cornerMechanism' ? 1 : 0, boards: on, size: set?.sizeLabel ?? 'for ' + Math.round(pos.w * 10) + ' wide', ...(set ? { item: set.key } : {}) });
      }
    });
    bayLeft += sw + stock;
  });
  // An integrated appliance's door is carried by the appliance, on the fixing kit that comes with it.
  boards.forEach((b, i) => {
    const f = b.stock === 'front' || b.stock === 'door' ? frontOf(fronts, b) : undefined;
    // A door of the piece made a lift-up front (front-types.ts) hangs on a lift fitting pair, on the uprights beside it and
    // its back, as a flap's does; a flap's own comes with its fitting (above).
    if (f && liftsUp(f)) {
      const lift = liftScrews(design, boards, b);
      for (const h of lift.holes) holes.push({ ...h, of: fittings.length });
      fittings.push({ kind: 'liftFitting', at: centre(b), axis: 0, boards: [i, ...lift.on], size: 'for ' + Math.round((b.x1 - b.x0) * 10) + ' wide' });
    }
    else if (f && frontHangsOn(f.type, !!f.label) === APPLIANCE_KIT_ENTRY.key) fittings.push({ kind: 'applianceKit', at: centre(b), axis: 2, boards: [i], size: APPLIANCE_KIT_ENTRY.display.listLine.defaultSpec });
    // A front that does not open (a blind corner panel, a filler cover) is screwed on from inside the carcass.
    else if (f && frontHangsOn(f.type, !!f.label) === SCREW_ENTRY.key) for (const at of fixedPanelStations(b)) fittings.push({ kind: 'screw', at, axis: 2, boards: [i], size: FIXED_PANEL_SCREW_SIZE, purpose: 'front-fixing' });
    else if (b.name === 'Hinge spacer') {
      const { left, right } = uprightsAround(boards, (b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, h);
      const host = left && Math.abs(b.x0 - left.b.x1) < .1 ? left : right && Math.abs(right.b.x0 - b.x1) < .1 ? right : undefined;
      if (host) for (const z of [b.z0 + 5, b.z1 - 5]) fittings.push({ kind: 'screw', at: [host === left ? b.x0 : b.x1, (b.y0 + b.y1) / 2, z], axis: 0, boards: [i, host.i], size: FIXED_PANEL_SCREW_SIZE, purpose: 'front-fixing' });
    }
  });
  // A filler strip or an end panel is one board, screwed on from inside the cabinet beside it; a wall shelf stands on
  // brackets, one at each end and one more every 800 mm.
  if (installationKind(design) && boards.length === 1) {
    const slab = boards[0]!, axis = ({ x: 0, y: 1, z: 2 } as const)[thinAxis(slab)];
    for (const at of fixedPanelStations(slab)) fittings.push({ kind: 'screw', at, axis, boards: [0], size: FIXED_PANEL_SCREW_SIZE, purpose: 'front-fixing' });
  }
  if (piece.fixture === 'shelf' && boards.length === 1) {
    const b = boards[0]!, count = 2 + Math.floor((Math.round((b.x1 - b.x0) * 10) - 1) / (SHELF_BRACKET_ENTRY.rules.maxSpacingMm ?? 800)), inset = Math.min(5, (b.x1 - b.x0) / 4);
    for (let k = 0; k < count; k++) fittings.push({ kind: 'shelfBracket', at: [b.x0 + inset + (b.x1 - b.x0 - 2 * inset) * k / (count - 1), b.y0, b.z0], axis: 1, boards: [0], size: 'for ' + Math.round(design.d * 10) + ' deep' });
  }
  // Standing, hanging and fixing: what the piece's base methods set out (method-parts.ts: legs and their clips), hangers
  // on a wall unit, brackets on tall pieces.
  const unit = kitchen ? kitchenUnit(design.unit) : null;
  fittings.push(...pieceMethodFittings({ studioCtx, design, boards }));
  const hangerDrop = (CABINET_HANGER_ENTRY.rules.clearanceMm.topDrop ?? 30) / 10;
  // A wall shelf stands on its brackets (below); only a cabinet hangs on hangers.
  // A pair of hangers over each bay, the weight of what it holds shared between them, as a maker hangs a wide piece (one
  // bay: one pair, in the middle).
  if (piece.hung && piece.fixture !== 'shelf') {
    let left = stock;
    for (const sw of geometry.widths() as number[]) {
      fittings.push({ kind: 'hanger', at: [left + sw / 2, design.h - hangerDrop, 0], axis: 2, boards: [], size: CABINET_HANGER_ENTRY.display.listLine.defaultSpec });
      left += sw + stock;
    }
  }
  const bracketInset = (WALL_BRACKET_ENTRY.rules.edgeInsetMm ?? 100) / 10;
  if ((!kitchen && !hangsOnWall(design)) || (unit && !unit.worktop && hasPlinth(design))) for (const x of [bracketInset, design.w - bracketInset]) {
    const roof = boards.findIndex(b => b.name === 'Top' && b.x0 <= x && b.x1 >= x);
    if (roof >= 0) fittings.push({ kind: 'bracket', at: [x, heightsAt(boards[roof]!, x)[0], 0], axis: 2, boards: [roof] });
  }
  const grooves: Groove[] = []; // a sliding front's track grooves (make-sliding.ts)
  slidingHardware(studioCtx, piece, boards, grooves, fittings);
  completeDrawerHardware(slide, boards, fittings, holes);
  // A cable hole's grommet, last: it is bored where the piece's rule puts it (cable-hole-rules.ts), clear of the rest.
  for (const g of cableGrommets(studioCtx, design, boards)) { holes.push({ ...g.hole, of: fittings.length }); fittings.push(g.fitting); }
  return { holes, fittings: fittings.map(f => withPieceItem(studioCtx, design, f)), grooves };
}
