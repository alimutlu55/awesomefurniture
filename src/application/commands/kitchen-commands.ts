import { kitchenUnitStart, stampNewPiece } from '../../domain/catalog/stamp';
import { hungUnderShoulder, suitedUnit, suitedWorktop } from '../../domain/catalog/suited-height';
import type { StudioContext } from '../../domain/catalog/studio-context';
import { parameter } from '../../domain/construction/parameters';
import { expandedEndPanels } from '../../domain/kitchen/explicit-panel-fit';
import { ceilingClearance } from '../../domain/studio/studio-clearance';
import { resolveShape } from '../../domain/wardrobe/shape/wardrobe-shape';
import { endPanelDesign, rememberEndPanels } from '../../domain/kitchen/end-panels';
import type { EditorCabinet, EditorScene } from '../projects/editor-scene';
import type { EditorDesign } from '../../domain/wardrobe/editor-design';
import { createCabinetGeometry } from '../../domain/geometry/cabinet-geometry.js';
import { studioObstacles } from '../../domain/studio/studio-obstacles';
import { createKitchenCover, createKitchenDesign, createKitchenFiller } from '../../domain/kitchen/kitchen-design';
import { installationKind, isFixture, isSingleBoardUnit, isWorktopFixture, kitchenUnit, unitHangsOnWall } from '../../domain/kitchen/kitchen-units';
import { isOwnUnitPreset, unitTypeName, unitTypeOf, type CabinetPreset, type UnitTypeDesign } from '../../domain/kitchen/kitchen-unit-types';
import { MAX_ARRAY_COPIES, arrayPoses, besidePanel, besidePose, isKitchenUnit, kitchenAlong, runOf as runOfUnit, unitAxes, type Pose } from '../../domain/kitchen/kitchen-runs';
import { pieceOf, roomOf } from '../../domain/pieces/pieces';
import { furnitureModule } from '../../domain/furniture/furniture';
import { fitting, hasTrait } from '../../domain/wardrobe/fittings';
import { wardrobePanelThickness } from '../../domain/wardrobe/carcass';
import { worktopThickness } from '../../domain/materials/configured-materials';
import { applyMaxReach } from '../../domain/wardrobe/max-reach';
import { roomHeight } from '../../domain/studio/studio';
import { CEILING_CLEARANCE_TOLERANCE } from '../../domain/studio/studio-clearance';
import { holdsHood } from '../../domain/kitchen/hob-kinds';
import { withStartingHob } from '../../domain/kitchen/kitchen-collections';
import { createHoodCommands } from './hood-commands';
import { createPieceLevels } from '../quality/piece-levels';
import { createWorktopCommands } from './worktop-commands';

/** Where a new unit goes: against the wall in view from the point in view, or `beside` the selected unit. */
/** `empty`: the preset's unit as an empty carcass (C5). `worktop`: the top of the worktop (cm) of the kitchen it is part of,
 * where that is known before it stands in it (a ready-made set, one height for all its units). */
/** For a sink, hob or hood in a design spec: `size`, how wide and deep it is before its place is looked for, and `at`,
 * exactly where it is put (the spec says whether that is on a worktop once its whole kitchen stands). `ownPlace`: it is given
 * its place once it is added, so a hood is not looked a place for over a hob. */
export interface KitchenPlacement { readonly placementWall?: string; readonly placementAlong?: number; readonly beside?: boolean; readonly empty?: boolean; readonly worktop?: number | undefined;
  readonly size?: { readonly w?: number | undefined; readonly d?: number | undefined }; readonly at?: Pose; readonly ownPlace?: boolean }

interface KitchenCommandOptions {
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
export function createKitchenCommands(getScene: () => EditorScene, { checkpoint = () => {}, report = () => {}, announce = report, placeAlone, presetOf, offered = () => [], studioCtx }: KitchenCommandOptions) {
  const collision = createCabinetGeometry(studioCtx, () => getScene().wardrobes, () => studioObstacles(getScene().studio)), levels = createPieceLevels({ studioCtx });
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

  /** What a new sink or hob is added beside: the selected piece, else the kitchen unit added last. */
  const besideOnWorktop = () => active() ?? anchorFor();

  /** The run a unit stands in, left to right. */
  const runOf = (unit: EditorCabinet) => runOfUnit(studioCtx, getScene().wardrobes, unit) as EditorCabinet[];

  function placeNear(anchor: EditorCabinet, cabinet: EditorCabinet): EditorCabinet | null {
    const scene = getScene();
    return pieceOf(studioCtx, cabinet).placeNear(roomOf(studioCtx, scene.studio, scene.wardrobes), cabinet, anchor, fits);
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

  /** The top of the worktop of the kitchen `unit` stands in: the one most of the floor units along its wall carry, none
   * where it has no floor units. */
  function worktopOf(unit: EditorCabinet): number | undefined {
    const tops = kitchenAlong(getScene().wardrobes, unit).map(piece => piece as EditorCabinet)
      .filter(({ y, state }) => Math.abs(y || 0) < .5 && kitchenUnit(state.unit).heightFor && !installationKind(state)).map(({ state }) => state.h + worktopThickness(studioCtx, state));
    return tops.sort((a, b) => tops.filter(top => top === b).length - tops.filter(top => top === a).length)[0];
  }

  /** A new unit at the height that suits the person, once the project says how tall they are (suited-height.ts): under, on
   * or over the worktop of the run it joins, else of their own. A wall unit stays under the room's ceiling, and one with a
   * microwave under the shoulder. */
  function suited(design: EditorDesign, start: ReturnType<typeof kitchenUnitStart>, joins: EditorCabinet | null, worktop?: number) {
    const { personHeight, studio } = getScene(), hangs = unitHangsOnWall(kitchenUnit(design.unit));
    const under = (elevation: number) => hangs ? hungUnderShoulder(studioCtx, design, elevation, personHeight) : elevation;
    if (personHeight === undefined) return { design, elevation: under(start.elevation) };
    const made = suitedUnit(studioCtx, start, design, worktop ?? (joins ? worktopOf(joins) : undefined) ?? suitedWorktop(studioCtx, personHeight));
    if (!studio || !hangs) return { ...made, elevation: under(made.elevation) };
    return { ...made, elevation: under(Math.min(made.elevation, Math.max(start.elevation, roomHeight(studio) - design.h))) };
  }

  /** Adds a placed unit, or says why there was no room for it. */
  function keep(placed: EditorCabinet | null, name: string): EditorCabinet | null {
    if (placed) return add(placed);
    report('The ' + name.toLowerCase() + ' does not fit beside the other cabinets or against a free wall.');
    return null;
  }

  /** A unit's piece name: its unit type's (its own, with its code, B73) and its id. */
  const named = (design: UnitTypeDesign, id: number) => unitTypeName(unitTypeOf(studioCtx, design)) + ' ' + id;
  /** A copy of a unit's design with nothing chosen inside it (no item, divider or space). */
  const copyOf = (original: EditorCabinet) => ({ ...furnitureModule(original.state).duplicate(original.state),
    leftPanelThickness: undefined, rightPanelThickness: undefined, endPanelThickness: undefined, endPanelSides: undefined,
    item: -1, divider: -1, space: null, open: false });
  const unselected = { sel: 0, item: -1, divider: -1, space: null, open: false };

  /** A new unit of a preset, stamped and as high as suits the person, not yet standing anywhere. `joins`: the unit whose
   * kitchen it is added to. */
  function freshUnit(preset: CabinetPreset, id: number, { joins, anchor = joins, empty, worktop }: { joins: EditorCabinet | null; anchor?: EditorCabinet | null; empty?: boolean | undefined; worktop?: number | undefined }): EditorCabinet {
    // How high it hangs and its preset's own size (an own unit type's, B73), under the business's catalog (catalog/starting-values.ts).
    const start = kitchenUnitStart(studioCtx, preset);
    // A business's own unit type is its base unit with the type saved beside it, and is named by it.
    const typed = isOwnUnitPreset(preset) ? { unitType: preset.unitType } : {};
    const name = isOwnUnitPreset(preset) ? named({ unit: preset.unit, ...typed }, id) : preset.name + ' ' + id;
    const raw = createKitchenDesign(studioCtx, preset.unit, preset.key, empty);
    // A preset's own size wins over its unit's starting size, and over the height that suits the person.
    const { design: stamped, elevation } = suited(stampNewPiece(studioCtx, raw, start.own).design, start, joins, worktop);
    // A standalone board (such as a wall shelf) added to an existing kitchen inherits its materials so it matches the fronts right away.
    const design = isSingleBoardUnit(stamped) && !installationKind(raw) && anchor && isKitchenUnit(anchor) && anchor.state.materials
      ? { ...stamped, fin: anchor.state.fin, materials: structuredClone(anchor.state.materials) } : stamped;
    // A cabinet added to a kitchen is made as well as the ones there (application/quality).
    const made = levels.joining(design, getScene().wardrobes.filter(isKitchenUnit).map(unit => unit.state));
    return { id, name, x: 0, y: elevation, z: 0, angle: 0, state: { ...withStartingHob(studioCtx, made), ...typed, ...unselected } };
  }
  const onWorktop = createWorktopCommands(getScene, { studioCtx, checkpoint, report: announce, add, placeNear, placeAlone: cabinet => placeAlone(cabinet),
    fresh: (preset, id) => freshUnit(preset, id, { joins: null }), presets: offered });

  const hoods = createHoodCommands(getScene, { studioCtx, checkpoint, report: announce, add });

  return {
    centreOverHob: hoods.centreOverHob,
    setHobKind: hoods.setHobKind,
    hoodToRaise: hoods.hoodToRaise,
    raiseHood: hoods.raiseHood,
    moveOntoWorktop: onWorktop.moveOntoWorktop,
    putCabinetUnder: onWorktop.putCabinetUnder,
    /** Adds a unit from a preset (Base cabinet, Sink unit, Wall cabinet...). Asked `beside` the selected unit, or with no
     * wall in view, it joins the kitchen it belongs to. Otherwise it goes on the wall in view: beside a kitchen standing
     * against that wall, else in front of the viewer; another wall only when the one in view is full. */
    addKitchenUnit(presetKey: string, placement: KitchenPlacement = {}): EditorCabinet | null {
      const preset = presetOf(presetKey);
      if (!preset) return null;
      const scene = getScene(), id = scene.nextWardrobeId, anchor = anchorFor(), { beside, empty, worktop, size, at: exact, ownPlace, ...spot } = placement;
      if (preset.unit === 'end-panel' && anchor) {
        if (anchor.state.unit === 'end-panel') { scene.activeWardrobe = anchor.id; return anchor; }
        // A kitchen carcass sizes its own panels (its saved endPanelDefaultThickness, else its board). Beside a unit that
        // has no such value (a filler, sink, hob or shelf) the pane is as thick as a standalone one: stamped.
        const width = parameter('endPanelDefaultThickness').appliesTo(anchor.state, studioCtx) ? undefined
          : stampNewPiece(studioCtx, createKitchenDesign(studioCtx, preset.unit, preset.key), kitchenUnitStart(studioCtx, preset).own).design.w;
        const pane = freshUnit(preset, id, { joins: null });
        for (const side of [1, -1] as const) {
          const design = endPanelDesign(studioCtx, anchor.state, side, width);
          const state = { ...design, ...(pane.state.unitType ? { unitType: pane.state.unitType } : {}), ...unselected };
          const panel = { ...pane, state, ...besidePose(anchor, state.w, state.d, side, anchor.y) };
          if (fits(panel)) return add(panel);
        }
        return keep(null, preset.name);
      }
      const fresh = freshUnit(preset, id, { joins: beside === false ? null : anchor, anchor, empty, worktop });
      // A sink or hob is put on a worktop however it is added: the selected run's, else the nearest.
      if (isWorktopFixture(fresh.state)) {
        Object.assign(fresh.state, Object.fromEntries(Object.entries(size ?? {}).filter(([, value]) => value !== undefined)));
        return exact ? add(at(fresh, exact)) : onWorktop.addOnWorktop(fresh, besideOnWorktop());
      }
      // A hood goes over a hob that has none, however it is added; with no such hob it hangs where any wall unit does.
      if (holdsHood(fresh.state) && !ownPlace) {
        const usual = (top: number) => suitedUnit(studioCtx, kitchenUnitStart(studioCtx, preset), fresh.state, top).elevation;
        const over = hoods.addOverHob(fresh, besideOnWorktop(), usual, size);
        if (over !== undefined) return over;
      }
      const installation = installationKind(fresh.state);
      const addNear = (source: EditorCabinet) => {
        if (installation !== 'filler' || !isKitchenUnit(source)) return placeNear(source, structuredClone(fresh));
        const run = runOf(source);
        for (const side of [1, -1] as const) {
          const neighbour = side === 1 ? run[run.length - 1]! : run[0]!;
          const state = { ...createKitchenFiller(studioCtx, neighbour.state), ...(fresh.state.unitType ? { unitType: fresh.state.unitType } : {}), ...unselected };
          const candidate = { ...fresh, state };
          const placed = at(candidate, besidePanel(studioCtx, neighbour, candidate, side));
          if (fits(placed)) return placed;
        }
        return null;
      };
      // From Add furniture (`beside: false`) it goes straight into the middle of the room (placeAlone): no search for a
      // place. Otherwise (a cabinet's own Add) it joins the selected unit, or the one added last.
      if (beside === false) return keep(placeAlone(fresh, spot), preset.name);
      return keep((anchor ? addNear(anchor) : null) ?? placeAlone(fresh, spot), preset.name);
    },

    /** A copy of the selected unit beside it, including its appliances and front settings. */
    duplicateKitchenUnit(idToCopy = getScene().activeWardrobe): EditorCabinet | null {
      const original = getScene().wardrobes.find(unit => unit.id === idToCopy);
      if (!original || !isKitchenUnit(original)) return null;
      const id = getScene().nextWardrobeId, state = copyOf(original);
      const copy: EditorCabinet = { ...structuredClone(original), id, name: named(state, id), state };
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
        const copy = at({ ...structuredClone(original), id, name: named(state, id), state }, pose);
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
        const narrowed = at({ ...structuredClone(original), id, name: named(state, id), state }, besidePanel(studioCtx, end, { ...original, state: { ...original.state, w: unblockedW } }, side, y));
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
          leftPanelThickness: undefined, rightPanelThickness: undefined, endPanelThickness: undefined, endPanelSides: undefined,
          sel: 0, item: -1, divider: -1, space: null, open: false };
        const cover = at({ ...structuredClone(end), id, name: 'Corner cover ' + id, state }, besidePanel(studioCtx, end, { ...end, state }, side));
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

