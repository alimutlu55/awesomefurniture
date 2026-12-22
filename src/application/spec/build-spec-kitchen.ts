import type { EditorCabinet } from '../projects/editor-scene';
import type { SpecKitchenUnit, SpecPlace, SpecProblem } from '../../domain/spec/design-spec';
import { flushAgainst } from '../../domain/studio/studio-placement';
import { pieceOf } from '../../domain/pieces/pieces';
import { type KitchenUnitDef, isWorktopFixture, kitchenUnit, unitHangsOnWall } from '../../domain/kitchen/kitchen-units';
import { type HobKind, hasHob, hobKindOf } from '../../domain/kitchen/hob-kinds';
import { fitting } from '../../domain/wardrobe/fittings';
import { KITCHEN_MODULE } from '../../domain/kitchen/kitchen-module';
import type { FurnitureOffer } from '../../domain/furniture/furniture-offer';
import type { RoomBuild } from './build-spec-room';
import { createSpecSteps, runSpecSteps, type StepOffer } from './spec-steps';
import { createSpecMethods } from './spec-methods';
import { createSpecWorktop } from './build-spec-worktop';
import { endPanelWidthOf, sidePanelThickness } from '../../domain/kitchen/panel-values';
import type { StudioContext } from '../../domain/catalog/studio-context';
import { requireStudioCtx } from '../../domain/catalog/studio-context';

/**
 * A spec's kitchen units, built by the editor's own commands: each from its preset (Add cabinet), at the size asked
 * (Size), stood against its wall (as a person moves it there) or, with no wall, beside the unit before it in its run.
 * Then its steps, as on any piece. Refused where the editor refuses, with its reason at the unit's path.
 */
export type KitchenOffer = StepOffer & Pick<FurnitureOffer, 'offersKind' | 'kitchenPresets' | 'offersKitchenPreset'>;

const AXES = [['width', 'w'], ['height', 'h'], ['depth', 'd']] as const;
const PANELS = [['left', 'leftPanelThickness'], ['right', 'rightPanelThickness']] as const;

/** A spec's kitchen built under the studio's items. */
export function createSpecKitchen({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createSpecKitchen');
  const { runSpecMethods } = createSpecMethods({ studioCtx });
  const { fitOpeningStops } = createSpecSteps({ studioCtx }), { standOnWorktop } = createSpecWorktop({ studioCtx });

  /** `placed`: for units a set brings, where each came from and the top of the worktop of the set's kitchen. */
  function buildKitchen(build: RoomBuild, units: readonly SpecKitchenUnit[] | undefined, offer: KitchenOffer, placed?: readonly { readonly path: string; readonly worktop?: number | undefined }[]): void {
    const built = new Map<number, EditorCabinet>(), turn = new Map<EditorCabinet, number>(), kinds = (units ?? []).map(u => offer.kitchenPresets.find(entry => entry.id === u.unit)).map(preset => preset && kitchenUnit(preset.item.unit));
    /** Whether a preset's part is a hood: a fitting that hangs on the wall. */
    const isHood = (preset: string) => (offer.kitchenPresets.find(entry => entry.id === preset)?.item.parts as readonly (readonly [string, ...unknown[]])[] | undefined)
      ?.some(([kind]) => fitting(kind)?.fits.stands === 'hung') ?? false;
    const hoods = new Set((units ?? []).flatMap((u, k) => isHood(u.unit) ? [k] : []));
    for (const k of buildOrder(units ?? [], kinds, hoods)) {
      // Each joins the unit before it in the spec, whichever was built last.
      const before = [...built.keys()].filter(at => at < k).sort((p, q) => q - p)[0];
      if (before !== undefined && before !== k - 1) build.scene.activeWardrobe = built.get(before)!.id;
      const from = build.scene.wardrobes.length, cabinet = buildUnit(build, units![k]!, k, offer, standsOnTop(kinds[k]), placed);
      if (cabinet) built.set(k, cabinet);
      for (const piece of build.scene.wardrobes.slice(from)) turn.set(piece, k);
    }
    // The design lists them as the spec does, a cabinet that came with a sink just before it.
    build.scene.wardrobes.sort((a, b) => (turn.get(a) ?? -1) - (turn.get(b) ?? -1));
  }

  function buildUnit(build: RoomBuild, u: SpecKitchenUnit, k: number, offer: KitchenOffer, onTop: boolean, placed?: readonly { readonly path: string; readonly worktop?: number | undefined }[]): EditorCabinet | null {
    const { scene, commands, problems } = build, refuse = (...found: SpecProblem[]) => { problems.push(...found); return null; };
    const path = placed?.[k]?.path ?? `kitchen[${k}]`, preset = offer.kitchenPresets.find(entry => entry.id === u.unit);
    if (!offer.offersKind(KITCHEN_MODULE.key)) return refuse({ path, message: 'Kitchens are not offered here.' });
    if (!preset || !offer.offersKitchenPreset(u.unit)) {
      return refuse({ path: path + '.unit', message: `There is no kitchen unit "${u.unit}": use ${offer.kitchenPresets.filter(e => offer.offersKitchenPreset(e.id)).map(e => `"${e.id}" (${e.label})`).join(', ')}.` });
    }
    const wall = u.against === undefined ? undefined : scene.studio?.walls.find(w => w.id === 'w' + u.against), label = preset.label.toLowerCase();
    if (u.against !== undefined && !wall) {
      return refuse({ path: path + '.against', message: scene.studio ? `The room has no wall ${u.against}.` : 'A unit against a wall needs a room: add one under "room".' });
    }
    if (u.from !== undefined && !wall) return refuse({ path: path + '.from', message: '"from" is measured along a wall: give "against" with it.' });
    build.listen();
    // With a wall it starts on its own and is moved there; without one it joins the unit before it (its run).
    if (u.place && (wall || u.from !== undefined)) return refuse({ path: path + '.place', message: 'A unit stands either against a wall or at a place: give one.' });
    const asked = wall ? { wall: { id: wall.id, number: u.against!, from: u.from, side: u.side } } : u.place ? { place: u.place, set: !!placed } : null, count = scene.wardrobes.length;
    const cabinet: EditorCabinet | null = commands.addKitchenUnit(u.unit, { ...(wall || u.place || !k ? { beside: false } : {}), ...(u.empty ? { empty: true } : {}), worktop: placed?.[k]?.worktop,
      ...(asked && !onTop ? { ownPlace: true } : {}),
      ...(onTop ? { size: { w: u.width, d: u.depth }, ...(asked ? { at: { x: 0, y: 0, z: 0, angle: 0 } } : {}) } : { size: { w: u.width } }) });
    if (!cabinet) return refuse({ path, message: build.heard() ?? `There is no room for the ${label}.` });
    if (onTop && scene.wardrobes.length > count + 1) build.notes.push({ piece: cabinet, said: build.heard() ?? '' });
    for (const [name, key] of AXES) {
      const value = u[name], range = pieceOf(offer.studioCtx, cabinet).limits()[name], outside = value !== undefined && range && (value < range[0]! || value > range[1]!);
      if (value === undefined || (cabinet.state[key] === value && !(onTop && outside))) continue;
      build.listen();
      commands.setCabinetSize(key, value, false, cabinet);
      // Where it was added left no room to grow (beside a piece already placed): sized again at the place it is given.
      if (cabinet.state[key] !== value && u.place && !standAt(build, cabinet, placePose(u.place))) {
        build.listen();
        commands.setCabinetSize(key, value, false, cabinet);
      }
      if (cabinet.state[key] !== value || outside) {
        return refuse({ path: `${path}.${name}`, message: outside ? `A ${label}'s ${name} is ${range[0]}–${range[1]} cm.` : build.heard() ?? `It cannot be ${value} cm in ${name} there.` });
      }
    }
    if (onTop) {
      const off = asked && standOnWorktop(build, cabinet, asked);
      if (off) return refuse({ path: placed ? path : `${path}.${off.field}`, message: off.message });
    } else {
      const refused = wall ? standOnWall(build, cabinet, wall.id, u.from, u.side) : u.place ? standAt(build, cabinet, placePose(u.place)) : null;
      if (refused && u.place) return refuse({ path: path + '.place', message: `The ${label} does not fit there: ${refused}` });
      if (refused) return refuse({ path: u.from !== undefined ? path + '.from' : path + '.against', message: `The ${label} does not fit there on wall ${u.against}: ${refused}` });
    }
    scene.activeWardrobe = cabinet.id;
    if (u.hob !== undefined) {
      if (!hasHob(cabinet.state)) return refuse({ path: path + '.hob', message: `A ${label} has no hob.` });
      build.listen();
      if (!commands.setHobKind(u.hob as HobKind, cabinet) && hobKindOf(cabinet.state).key !== u.hob) return refuse({ path: path + '.hob', message: build.heard() ?? `There is no kind of hob "${u.hob}".` });
    }
    // Its end panels, as Size sets them, once it stands where they go.
    for (const [side, key] of PANELS) {
      const value = u.panels?.[side] === true ? endPanelWidthOf(studioCtx, cabinet.state) : u.panels?.[side];
      if (value === undefined) continue;
      build.listen();
      if (!commands.setKitchenConstruction(key, value) && sidePanelThickness(studioCtx, cabinet.state, side === 'left' ? -1 : 1) !== value) {
        return refuse({ path: `${path}.panels.${side}`, message: build.heard() ?? `The ${side} panel cannot be ${value} cm there.` });
      }
    }
    // How it is built (its carcass, joints, back), before what is done to it.
    problems.push(...runSpecMethods(cabinet.state, u.methods, path));
    if (u.steps?.length) problems.push(...runSpecSteps(cabinet.state, u.steps, offer, path + '.steps', { scene, cabinet, commands }));
    if (u.openingStops?.length) problems.push(...fitOpeningStops(cabinet.state, u.openingStops, path));
    return cabinet;
  }
  return { buildKitchen };
}

/** The order a kitchen's units are built in: as the spec gives them, but its sinks and hobs once every cabinet on the floor
 * stands, after them the hoods, which hang over the hobs, and then what joins one of these. Where a hood is to find its hob,
 * the wall units with no place of their own wait for it, so none of them hangs there first. */
function buildOrder(units: readonly SpecKitchenUnit[], kinds: readonly (KitchenUnitDef | undefined)[], hoods: ReadonlySet<number>): number[] {
  const last = kinds.reduce((at, unit, k) => unit?.worktop || unit?.plinth ? k : at, -1), later = new Set<number>();
  const placed = (k: number) => units[k]!.against !== undefined || !!units[k]!.place, finds = [...hoods].filter(k => !placed(k)), hob = kinds.some(kind => kind?.fixture === 'hob');
  const waits = hob ? finds : [];
  units.forEach((_, k) => {
    const kind = kinds[k];
    if (!kind) return;
    if (standsOnTop(kind) ? k < last || later.size > 0 || waits.length > 0 : unitHangsOnWall(kind) && !placed(k) && (later.has(k - 1) || waits.length > 0)) later.add(k);
  });
  const all = units.map((_, k) => k), turn = (k: number) => !waits.length || standsOnTop(kinds[k]) ? 0 : waits.includes(k) ? 1 : 2;
  return [...all.filter(k => !later.has(k)), ...all.filter(k => later.has(k)).sort((a, b) => turn(a) - turn(b))];
}
const standsOnTop = (unit: KitchenUnitDef | undefined) => !!unit && isWorktopFixture({ product: 'kitchen', unit: unit.key });

const CLASH = 'it would run into a wall, a door, a fixture or another piece.';

/** A spec's floor place as a piece's pose. */
export const placePose = (place: SpecPlace) => ({ x: place.x, z: place.z, angle: place.turn ?? 0 });

/** Stands a piece against a wall as a person does: turned to face out of it and moved flush, its left side `from` cm
 * from the wall's left end inside (left out, the wall's free stretch); on the wall's back with `side`. Null when it
 * stands there, else why it does not. */
export function standOnWall(build: RoomBuild, cabinet: EditorCabinet, wall: string, from: number | undefined, side: 'front' | 'back' = 'front'): string | null {
  const { scene, commands, listen, heard } = build;
  const size = { w: cabinet.state.w, d: cabinet.state.d };
  listen();
  const pose = from !== undefined ? flushAgainst(scene.studio!, wall, from, size, side) : commands.fillWall(cabinet, wall, size.w, undefined, side)?.pose;
  if (!pose) return heard() ?? CLASH;
  return standAt(build, cabinet, pose);
}

/** Stands a piece at a pose on the floor as a person turns and moves it there (its height kept). Null when it stands
 * there, else why it does not: a wall, a door, a fixture or another piece in the way. */
export function standAt({ commands }: RoomBuild, cabinet: EditorCabinet, pose: { readonly x: number; readonly z: number; readonly angle: number }): string | null {
  const turn = (a: number) => ((a % 360) + 360) % 360, near = (a: number, b: number) => Math.abs(a - b) < .5;
  const there = () => near(cabinet.x, pose.x) && near(cabinet.z, pose.z) && turn(cabinet.angle) === turn(pose.angle);
  const before = { x: cabinet.x, y: cabinet.y, z: cabinet.z, angle: cabinet.angle };
  if (turn(cabinet.angle) !== turn(pose.angle)) commands.commitCabinetTurn(cabinet, turn(pose.angle));
  if (!(near(cabinet.x, pose.x) && near(cabinet.z, pose.z))) commands.commitCabinetMove(cabinet, { ...pose, y: cabinet.y });
  if (there()) return settle(commands, cabinet, pose);
  // Where it stood left it no room to turn on the spot (in a corner, beside another piece): it is lifted to its new
  // place, and stays only if the piece itself finds nothing in its way there.
  commands.restorePose(cabinet.id, { x: pose.x, z: pose.z, angle: turn(pose.angle) });
  const clash = commands.pieceProblem({ family: 'cabinet', id: String(cabinet.id) });
  if (!clash) return null;
  commands.restorePose(cabinet.id, before);
  return clash;
}

/** A move slides a piece until it touches what is in its way, so it can stop a hair short of the place asked (59.99996
 * for 60): the next piece stood flush beside it would then overlap it by that hair and be refused. It is set exactly where
 * it was asked to stand, unless that is in the way of something. */
function settle(commands: RoomBuild['commands'], cabinet: EditorCabinet, pose: { readonly x: number; readonly z: number; readonly angle: number }): null {
  if (cabinet.x === pose.x && cabinet.z === pose.z) return null;
  const moved = { x: cabinet.x, z: cabinet.z, angle: cabinet.angle };
  commands.restorePose(cabinet.id, { x: pose.x, z: pose.z, angle: cabinet.angle });
  if (commands.pieceProblem({ family: 'cabinet', id: String(cabinet.id) })) commands.restorePose(cabinet.id, moved);
  return null;
}
