import { unitAxes } from '../../../basics/domain/geometry/turned';
import { kitchenUnitStart, stampNewPiece } from '../../../furniture/domain/catalog/stamp';
import { hungOver, hungUnderShoulder } from '../../../furniture/domain/catalog/suited-height';
import type { StudioContext } from '../../../catalogue/domain/studio-context';
import { parameter } from '../../../furniture/domain/construction/parameters';
import { expandedEndPanels } from '../../domain/kitchen/explicit-panel-fit';
import { ceilingClearance } from '../../domain/studio/studio-clearance';
import { resolveShape } from '../../../furniture/domain/wardrobe/shape/wardrobe-shape';
import { endPanelDesign, rememberEndPanels } from '../../domain/kitchen/end-panels';
import { bayAlone, nothingChosen, type EditorCabinet, type EditorScene } from '../../../editing/application/projects/editor-scene';
import { createCabinetGeometry } from '../../domain/geometry/cabinet-geometry.js';
import { studioObstacles } from '../../domain/pieces/room-things';
import { createKitchenCover, createKitchenDesign, createKitchenFiller } from '../../../furniture/domain/kitchen/kitchen-design';
import { installationKind, isFixture, isSingleBoardUnit, isWorktopFixture, kitchenUnit, unitHangsOnWall } from '../../../design/domain/kitchen/kitchen-units';
import { isOwnUnitPreset, unitTypeName, unitTypeOf, type CabinetPreset, type UnitTypeDesign } from '../../../furniture/domain/kitchen/kitchen-unit-types';
import { MAX_ARRAY_COPIES, arrayPoses, besidePanel, besidePose, isKitchenUnit, runOf as runOfUnit, type Pose } from '../../../furniture/domain/kitchen/kitchen-runs';
import { pieceOf, roomOf } from '../../domain/pieces/pieces';
import { furnitureModule } from '../../../furniture/domain/furniture';
import { fitting, hasTrait } from '../../../design/domain/wardrobe/fittings';
import { wardrobePanelThickness } from '../../../furniture/domain/wardrobe/carcass';
import { applyMaxReach } from '../../../furniture/domain/wardrobe/max-reach';
import { insideFloor, roomOfWall } from '../../../room/domain/room-polygons';
import { roomHeight } from '../../../design/domain/studio/studio';
import { CEILING_CLEARANCE_TOLERANCE } from '../../domain/studio/studio-clearance';
import { holdsHood } from '../../../design/domain/kitchen/hob-kinds';
import { withStartingHob } from '../../../furniture/domain/kitchen/kitchen-collections';
import type { RoomUnder } from '../projects/room-under';
import { createHoodCommands } from './hood-commands';
import { createWorktopCommands } from './worktop-commands';

/** Where a new unit goes. `beside`: true joins the selected piece, else the kitchen unit added last; 'row' (Add furniture)
 * joins the kitchen's row in the room in view, else goes on a free wall there; false goes straight into the middle of the
 * room, where whatever finds no other place goes too. */
/** `empty`: the preset's unit as an empty carcass (C5). */
/** For a design spec: `size`, how wide a unit is before its place is looked for (a sink or hob: how deep too), and for a
 * sink or hob `at`, exactly where it is put (the spec says whether that is on a worktop once its whole kitchen stands). `ownPlace`: it is given
 * its place once it is added, so a hood is not looked a place for over a hob. */
export interface KitchenPlacement { readonly placementWall?: string; readonly placementAlong?: number; readonly beside?: boolean | 'row'; readonly empty?: boolean;
  readonly size?: { readonly w?: number | undefined; readonly d?: number | undefined }; readonly at?: Pose; readonly ownPlace?: boolean }

interface KitchenCommandOptions {
  /** What a sink's or hob's place is asked (worktop-commands.ts). */
  roomUnder?: RoomUnder | undefined;
  checkpoint?: () => void;
  report?: (message: string) => void;
  /** What a person has to know of it (scene-commands.ts). */
  announce?: (message: string) => void;
  /** Places a cabinet that has no kitchen neighbour, the way a new wardrobe is placed (in a room: against a free wall). */
  placeAlone: (cabinet: EditorCabinet, placement?: Omit<KitchenPlacement, 'beside'>) => EditorCabinet | null;
  /** The card a key adds: a platform preset, or a business's own unit type it offers (B73). Always given (B78). */
  presetOf: (key: string) => CabinetPreset | undefined;
  /** The cards the business offers: a sink or hob with no worktop brings one of its cabinets (worktop-commands.ts). */
  offered?: () => readonly CabinetPreset[];
  /** The business's catalog: a new unit is stamped with it (B78). */
  studioCtx: StudioContext;
}

/**
 * Kitchen units go together: a new unit stands beside the selected one (or the last one added), a wall unit
 * hangs over a base unit, and duplicates line up along the run. Each add is one undo step.
 */
export function createKitchenCommands(getScene: () => EditorScene, { checkpoint = () => {}, report = () => {}, announce = report, placeAlone, presetOf, offered = () => [], roomUnder, studioCtx }: KitchenCommandOptions) {
  const collision = createCabinetGeometry(studioCtx, () => getScene().wardrobes, () => studioObstacles(studioCtx, getScene().studio));
  const active = () => getScene().wardrobes.find(w => w.id === getScene().activeWardrobe);
  const maxTop = () => Math.max(
    getScene().studio ? roomHeight(getScene().studio!) + CEILING_CLEARANCE_TOLERANCE : Infinity,
    (active()?.y || 0) + (active()?.state.h || 0) + .01,
  );
  const fits = (candidate: EditorCabinet) => !collision.cabinetCollides(candidate)
    && (!getScene().studio || (candidate.y || 0) + candidate.state.h <= maxTop())
    && expandedEndPanels([...getScene().wardrobes.filter(p => p.id !== candidate.id), candidate]).filter(p => p.state.unit === 'end-panel')
      .every(p => !ceilingClearance(getScene().studio, { ...p, w: p.state.w, d: p.state.d }, 1e-5)(resolveShape(studioCtx, p.state)));
  // Preserve contact exactly: rounding a pose can nudge a copy into the original or the wall.
  const at = (cabinet: EditorCabinet, pose: Pose): EditorCabinet => ({ ...cabinet, ...pose });

  /** The unit a new one goes next to: the selected kitchen unit, else the one added last. */
  function anchorFor(): EditorCabinet | null {
    const selected = active();
    if (selected && !isFixture(selected.state)) return selected;
    return [...getScene().wardrobes].reverse().find(isKitchenUnit) ?? null;
  }

  /** The unit whose row one from Add furniture joins: the selected kitchen unit, else the one added last, in the room of the
   * wall in view. Never another piece, a wardrobe say, nor what lies on a worktop. */
  function rowAnchor(wallInView: string | undefined): EditorCabinet | null {
    const scene = getScene(), floor = scene.studio ? roomOfWall(scene.studio, wallInView)?.floor : undefined;
    const row = scene.wardrobes.filter(unit => isKitchenUnit(unit) && !isFixture(unit.state) && (!floor || insideFloor(floor, unit.x, unit.z)));
    return row.find(unit => unit.id === scene.activeWardrobe) ?? row[row.length - 1] ?? null;
  }

  /** What a new sink or hob is added beside: the selected piece, else the kitchen unit added last. */
  const besideOnWorktop = () => active() ?? anchorFor();

  /** The run a unit stands in, left to right. */
  const runOf = (unit: EditorCabinet) => runOfUnit(studioCtx, getScene().wardrobes, unit) as EditorCabinet[];

  function placeNear(anchor: EditorCabinet, cabinet: EditorCabinet): EditorCabinet | null {
    const scene = getScene();
    return pieceOf(studioCtx, cabinet).placeNear(roomOf(studioCtx, scene.studio, scene.wardrobes), cabinet, anchor, fits);
  }

  function onFreeWall(cabinet: EditorCabinet, { placementWall, placementAlong }: KitchenPlacement): EditorCabinet | null {
    const scene = getScene();
    return pieceOf(studioCtx, cabinet).placeOnFreeWall(roomOf(studioCtx, scene.studio, scene.wardrobes), cabinet, fits, { wallId: placementWall, near: placementAlong });
  }

  /** Puts new units in as one undo step, the last one selected. */
  function add(...cabinets: EditorCabinet[]): EditorCabinet {
    const scene = getScene(), cabinet = cabinets[cabinets.length - 1]!;
    checkpoint();
    for (const one of cabinets) applyMaxReach(one.state, scene.maxReach);
    scene.wardrobes.push(...cabinets);
    for (const p of expandedEndPanels(scene.wardrobes)) if (p.state.unit === 'end-panel') {
      const original = scene.wardrobes.find(q => q.id === p.id)!; Object.assign(original, { x: p.x, y: p.y, z: p.z, state: p.state });
    }
    rememberEndPanels(studioCtx, scene.wardrobes);
    scene.activeWardrobe = cabinet.id;
    scene.nextWardrobeId = Math.max(scene.nextWardrobeId, ...cabinets.map(one => one.id + 1));
    return cabinet;
  }

  /** Adds a placed unit, or says why there was no room for it. */
  function keep(placed: EditorCabinet | null, name: string): EditorCabinet | null {
    if (placed) return add(placed);
    report('The ' + name.toLowerCase() + ' does not fit beside the other cabinets or against a free wall.');
    return null;
  }

  /** A unit's piece name: its unit type's (its own, with its code, B73) and its id. */
  const named = (design: UnitTypeDesign, id: number) => unitTypeName(unitTypeOf(studioCtx, design)) + ' ' + id;
  /** A copy of a unit's design, without the panels its place gave it. */
  const copyOf = (original: EditorCabinet) => ({ ...furnitureModule(original.state).duplicate(original.state),
    leftPanelThickness: undefined, rightPanelThickness: undefined, endPanelThickness: undefined, endPanelSides: undefined });

  /** A new unit of a preset, stamped, not yet standing anywhere. `anchor`: the unit of the kitchen it is added to. */
  function freshUnit(preset: CabinetPreset, id: number, anchor: EditorCabinet | null = null, empty?: boolean): EditorCabinet {
    // How high it hangs and its preset's own size (an own unit type's, B73), under the business's catalog (catalog/starting-values.ts).
    const start = kitchenUnitStart(studioCtx, preset);
    // A business's own unit type is its base unit with the type saved beside it, and is named by it.
    const typed = isOwnUnitPreset(preset) ? { unitType: preset.unitType } : {};
    const name = isOwnUnitPreset(preset) ? named({ unit: preset.unit, ...typed }, id) : preset.name + ' ' + id;
    const raw = createKitchenDesign(studioCtx, preset.unit, preset.key, empty);
    // A preset's own size wins over its unit's starting size. What something hot is lifted out of hangs under the shoulder.
    const stamped = stampNewPiece(studioCtx, raw, start.own).design, elevation = unitHangsOnWall(kitchenUnit(stamped.unit)) ? hungUnderShoulder(studioCtx, stamped, start.elevation) : start.elevation;
    // A standalone board (such as a wall shelf) added to an existing kitchen inherits its materials so it matches the fronts right away.
    const design = isSingleBoardUnit(stamped) && !installationKind(raw) && anchor && isKitchenUnit(anchor) && anchor.state.materials
      ? { ...stamped, fin: anchor.state.fin, materials: structuredClone(anchor.state.materials) } : stamped;
    return { id, name, x: 0, y: elevation, z: 0, angle: 0, state: { ...withStartingHob(studioCtx, design), ...typed }, chosen: nothingChosen() };
  }
  const onWorktop = createWorktopCommands(getScene, { studioCtx, checkpoint, report: announce, add, placeNear, placeAlone: cabinet => placeAlone(cabinet),
    fresh: (preset, id) => freshUnit(preset, id), roomUnder, presets: offered });

  const hoods = createHoodCommands(getScene, { studioCtx, checkpoint, report: announce, add });

  return {
    centreOverHob: hoods.centreOverHob,
    setHobKind: hoods.setHobKind,
    moveOntoWorktop: onWorktop.moveOntoWorktop,
    putCabinetUnder: onWorktop.putCabinetUnder,
    /** Adds a unit from a preset (Base cabinet, Sink unit, Wall cabinet...). Asked `beside` the selected unit, or with no
     * wall in view, it joins the kitchen it belongs to. Otherwise it goes on the wall in view: beside a kitchen standing
     * against that wall, else in front of the viewer; another wall only when the one in view is full. */
    addKitchenUnit(presetKey: string, placement: KitchenPlacement = {}): EditorCabinet | null {
      const preset = presetOf(presetKey);
      if (!preset) return null;
      const scene = getScene(), id = scene.nextWardrobeId, anchor = anchorFor(), { beside, empty, size, at: exact, ownPlace, ...spot } = placement;
      if (preset.unit === 'end-panel' && anchor) {
        if (anchor.state.unit === 'end-panel') { scene.activeWardrobe = anchor.id; return anchor; }
        // A kitchen carcass sizes its own panels (its saved endPanelDefaultThickness, else its board). Beside a unit that
        // has no such value (a filler, sink, hob or shelf) the pane is as thick as a standalone one: stamped.
        const width = parameter('endPanelDefaultThickness').appliesTo(anchor.state, studioCtx) ? undefined
          : stampNewPiece(studioCtx, createKitchenDesign(studioCtx, preset.unit, preset.key), kitchenUnitStart(studioCtx, preset).own).design.w;
        const pane = freshUnit(preset, id);
        for (const side of [1, -1] as const) {
          const design = endPanelDesign(studioCtx, anchor.state, side, width);
          const state = { ...design, ...(pane.state.unitType ? { unitType: pane.state.unitType } : {}) };
          const panel = { ...pane, state, ...besidePose(anchor, state.w, state.d, side, anchor.y) };
          if (fits(panel)) return add(panel);
        }
        return keep(null, preset.name);
      }
      const fresh = freshUnit(preset, id, anchor, empty);
      // A sink or hob is put on a worktop however it is added: the selected run's, else the nearest.
      if (isWorktopFixture(fresh.state)) {
        Object.assign(fresh.state, Object.fromEntries(Object.entries(size ?? {}).filter(([, value]) => value !== undefined)));
        return exact ? add(at(fresh, exact)) : onWorktop.addOnWorktop(fresh, besideOnWorktop(), size?.w === undefined);
      }
      // A hood goes over a hob that has none, however it is added; with no such hob it hangs where any wall unit does.
      if (holdsHood(fresh.state) && !ownPlace) {
        const usual = (top: number) => hungOver(studioCtx, fresh.state, kitchenUnitStart(studioCtx, preset).elevation, top);
        const over = hoods.addOverHob(fresh, besideOnWorktop(), usual, size);
        if (over !== undefined) return over;
      }
      // The width asked for is the width its place beside a neighbour is worked out for; one it is not made at is left to
      // who asked, as it is sized.
      const range = pieceOf(studioCtx, fresh).limits().width;
      if (size?.w !== undefined && range && size.w >= range[0] && size.w <= range[1]) fresh.state.w = size.w;
      const installation = installationKind(fresh.state);
      const addNear = (source: EditorCabinet) => {
        if (installation !== 'filler' || !isKitchenUnit(source)) return placeNear(source, structuredClone(fresh));
        const run = runOf(source);
        for (const side of [1, -1] as const) {
          const neighbour = side === 1 ? run[run.length - 1]! : run[0]!;
          const state = { ...createKitchenFiller(studioCtx, neighbour.state), ...(fresh.state.unitType ? { unitType: fresh.state.unitType } : {}) };
          const candidate = { ...fresh, state };
          const placed = at(candidate, besidePanel(studioCtx, neighbour, candidate, side));
          if (fits(placed)) return placed;
        }
        return null;
      };
      // It joins a row at one of its ends. From Add furniture it goes on a free wall else. The middle of the room is the last place.
      const source = beside === false ? null : beside === 'row' ? rowAnchor(spot.placementWall) : anchor;
      return keep((source ? addNear(source) : null) ?? (beside === 'row' ? onFreeWall(fresh, spot) : null) ?? placeAlone(fresh, spot), preset.name);
    },

    /** A copy of the selected unit beside it, including its appliances and front settings. */
    duplicateKitchenUnit(idToCopy = getScene().activeWardrobe): EditorCabinet | null {
      const original = getScene().wardrobes.find(unit => unit.id === idToCopy);
      if (!original || !isKitchenUnit(original)) return null;
      const id = getScene().nextWardrobeId, state = copyOf(original);
      const copy: EditorCabinet = { ...structuredClone(original), id, name: named(state, id), state, chosen: bayAlone(original.chosen) };
      if (isWorktopFixture(state)) return onWorktop.addOnWorktop(copy, original);
      const placed = placeNear(original, copy);
      if (!placed) { report('There is no room for another cabinet beside this one.'); return null; }
      return add(placed);
    },
    /**
     * Copies of the selected unit pulled out from its run (`side` 1: after its right end, -1: before its left end):
     * as many as fit up to `count`, nearest first. Returns how many stand. The caller restores and checkpoints around live previews,
     * like any drag; `recordHistory` false adds them without a checkpoint.
     */
    arrayKitchenUnit(count: number, side: 1 | -1, recordHistory = true): number {
      const scene = getScene(), original = active();
      if (!original || !isKitchenUnit(original) || !Number.isInteger(count) || count < 1) return 0;
      count = Math.min(count, MAX_ARRAY_COPIES);
      const copies: EditorCabinet[] = [];
      const run = runOf(original), end = side > 0 ? run[run.length - 1]! : run[0]!;
      for (const pose of arrayPoses(studioCtx, original, count, side, end)) {
        const id = scene.nextWardrobeId + copies.length, state = copyOf(original);
        const copy = at({ ...structuredClone(original), id, name: named(state, id), state, chosen: bayAlone(original.chosen) }, pose);
        // Copies line up end to end, so each only has to clear the room and the other furniture.
        if (!fits(copy)) break;
        copies.push(copy);
      }
      if (!copies.length) return 0;
      if (recordHistory) checkpoint();
      for (const copy of copies) applyMaxReach(copy.state, scene.maxReach);
      scene.wardrobes.push(...copies);
      rememberEndPanels(studioCtx, scene.wardrobes);
      scene.nextWardrobeId += copies.length;
      return copies.length;
    },
    /**
     * Extends the selected unit's run by one step on `side` (what clicking the `+` grip does):
     * 1. If a full-width copy fits and its front is not blocked by a perpendicular kitchen run, places that copy.
     *    An appliance unit requires this full-width copy; it never becomes a different cabinet to fill a gap.
     * 2. If at least 30 cm is free in front of any perpendicular run, fits a narrower cabinet (`30..w cm`) into that space.
     * 3. Otherwise, if at least 5 cm is free (either a narrow end-of-run gap `< 30 cm` or a dead corner pocket behind a
     *    perpendicular kitchen run), fits a flush Corner / Filler cover (`createKitchenCover`) that carries the continuous
     *    worktop and plinth into the corner or to the wall.
     */
    extendKitchenRun(side: 1 | -1, recordHistory = true): EditorCabinet | null {
      const scene = getScene(), original = active();
      if (!original || !isKitchenUnit(original)) return null;
      const run = runOf(original), end = side > 0 ? run[run.length - 1]! : run[0]!, y = original.y || 0;
      const probeAt = (w: number): EditorCabinet => at({ ...original, id: scene.nextWardrobeId, state: { ...original.state, w } }, besidePanel(studioCtx, end, { ...original, state: { ...original.state, w } }, side, y));
      const fitsWidth = (w: number) => w >= .1 && fits(probeAt(w));
      const isPerpCabinet = (o: EditorCabinet, angle: number) =>
        o.id !== original.id && o.id !== end.id && isKitchenUnit(o) && !isFixture(o.state)
        && Math.abs(((o.angle - angle) % 360 + 540) % 360 - 180) > 15;
      const blockedInFront = (w: number) => {
        const p = probeAt(w), { v } = unitAxes(p.angle), front = { ...p, x: p.x + v.x * 20, z: p.z + v.z * 20, state: { ...p.state, w: Math.max(4, w - 2) } };
        return scene.wardrobes.some(o => isPerpCabinet(o, p.angle) && collision.cabinetOverlaps(front, o));
      };
      const farEdgeBlocked = (w: number) => {
        const p = probeAt(w), { u, v } = unitAxes(p.angle);
        const point = { x: p.x + u.x * side * w / 2 + v.x * 20, z: p.z + u.z * side * w / 2 + v.z * 20 };
        // Test the exact far edge inclusively; an infinitesimally thin box depends on collision tolerance.
        return scene.wardrobes.some(o => {
          if (!isPerpCabinet(o, p.angle) || o.y >= y + p.state.h || o.y + o.state.h <= y) return false;
          const axes = unitAxes(o.angle), dx = point.x - o.x, dz = point.z - o.z;
          let lo = -p.state.d / 2, hi = p.state.d / 2;
          for (const [axis, half] of [[axes.u, o.state.w / 2], [axes.v, o.state.d / 2]] as const) {
            const offset = dx * axis.x + dz * axis.z, velocity = v.x * axis.x + v.z * axis.z;
            if (Math.abs(velocity) < 1e-9) { if (Math.abs(offset) > half + 1e-7) return false; }
            else {
              const a = (-half - offset) / velocity, b = (half - offset) / velocity;
              lo = Math.max(lo, Math.min(a, b)); hi = Math.min(hi, Math.max(a, b));
            }
          }
          return hi >= lo - 1e-7;
        });
      };
      if (fitsWidth(original.state.w) && !blockedInFront(original.state.w)) {
        return this.arrayKitchenUnit(1, side, recordHistory) ? scene.wardrobes[scene.wardrobes.length - 1]! : null;
      }
      if (original.state.secs.some(items => items.some(item => hasTrait(item.k, 'appliance')))) {
        report('There is no room for an identical appliance cabinet on this side.');
        return null;
      }
      let clearW = 0, unblockedW = 0, pocketW = 0;
      const maxSearch = Math.max(original.state.w, 65);
      for (let w = .1; w <= maxSearch + .01; w = Math.round((w + .1) * 10) / 10) {
        if (!fitsWidth(w)) continue;
        if (w <= original.state.w) clearW = w;
        if (w <= original.state.w && !blockedInFront(w)) unblockedW = w;
        if (farEdgeBlocked(w)) pocketW = w;
      }
      if (unblockedW >= 30) {
        const id = scene.nextWardrobeId, state = copyOf(original);
        state.w = unblockedW;
        state.secs[0] = state.secs[0]!.filter(it => (fitting(it.k)?.fits.minWidth ?? 0) <= unblockedW - 2 * wardrobePanelThickness(studioCtx, state));
        const narrowed = at({ ...structuredClone(original), id, name: named(state, id), state, chosen: bayAlone(original.chosen) }, besidePanel(studioCtx, end, { ...original, state: { ...original.state, w: unblockedW } }, side, y));
        if (!fits(narrowed)) return null;
        if (recordHistory) checkpoint();
        applyMaxReach(narrowed.state, scene.maxReach);
        scene.wardrobes.push(narrowed);
        rememberEndPanels(studioCtx, scene.wardrobes);
        scene.nextWardrobeId = Math.max(scene.nextWardrobeId, id + 1);
        return narrowed;
      }
      const coverW = pocketW >= .1 ? pocketW : clearW;
      if (coverW >= .1) {
        const id = scene.nextWardrobeId;
        const inherited = coverW < 5
          ? createKitchenFiller(studioCtx, end.state, coverW)
          : createKitchenCover(studioCtx, end.state, coverW);
        const state = { ...inherited,
          leftPanelThickness: undefined, rightPanelThickness: undefined, endPanelThickness: undefined, endPanelSides: undefined };
        const cover = at({ ...structuredClone(end), id, name: 'Corner cover ' + id, state, chosen: nothingChosen() }, besidePanel(studioCtx, end, { ...end, state }, side));
        if (!fits(cover)) return null;
        if (recordHistory) checkpoint();
        applyMaxReach(cover.state, scene.maxReach);
        scene.wardrobes.push(cover);
        rememberEndPanels(studioCtx, scene.wardrobes);
        scene.nextWardrobeId = Math.max(scene.nextWardrobeId, id + 1);
        return cover;
      }
      return null;
    },
  };
}

