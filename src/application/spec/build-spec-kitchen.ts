import type { EditorCabinet } from '../projects/editor-scene';
import type { SpecKitchenUnit } from '../../domain/spec/design-spec';
import { flushAgainst } from '../../domain/studio/studio-placement';
import { pieceOf } from '../../domain/pieces/pieces';
import { KITCHEN_MODULE } from '../../domain/kitchen/kitchen-module';
import type { FurnitureOffer } from '../../domain/furniture/furniture-offer';
import type { RoomBuild } from './build-spec-room';
import { runSpecSteps, type StepOffer } from './spec-steps';

/**
 * A spec's kitchen units, built by the editor's own commands: each from its preset (Add cabinet), at the size asked
 * (Size), stood against its wall (as a person moves it there) or, with no wall, beside the unit before it in its run.
 * Then its steps, as on any piece. Refused where the editor refuses, with its reason at the unit's path.
 */
export type KitchenOffer = StepOffer & Pick<FurnitureOffer, 'offersKind' | 'kitchenPresets' | 'offersKitchenPreset'>;

const AXES = [['width', 'w'], ['height', 'h'], ['depth', 'd']] as const;

export function buildKitchen(build: RoomBuild, units: readonly SpecKitchenUnit[] | undefined, offer: KitchenOffer): void {
  const { scene, commands, problems } = build;
  units?.forEach((u, k) => {
    const path = `kitchen[${k}]`, preset = offer.kitchenPresets.find(entry => entry.id === u.unit);
    if (!offer.offersKind(KITCHEN_MODULE.key)) return problems.push({ path, message: 'Kitchens are not offered here.' });
    if (!preset || !offer.offersKitchenPreset(u.unit)) {
      return problems.push({ path: path + '.unit', message: `There is no kitchen unit "${u.unit}": use ${offer.kitchenPresets.filter(e => offer.offersKitchenPreset(e.id)).map(e => `"${e.id}" (${e.label})`).join(', ')}.` });
    }
    const wall = u.against === undefined ? undefined : scene.studio?.walls.find(w => w.id === 'w' + u.against);
    if (u.against !== undefined && !wall) {
      return problems.push({ path: path + '.against', message: scene.studio ? `The room has no wall ${u.against}.` : 'A unit against a wall needs a room: add one under "room".' });
    }
    if (u.from !== undefined && !wall) return problems.push({ path: path + '.from', message: '"from" is measured along a wall: give "against" with it.' });
    build.listen();
    // With a wall it starts on its own and is moved there; without one it joins the unit before it (its run).
    const cabinet: EditorCabinet | null = commands.addKitchenUnit(u.unit, { ...(wall || !k ? { beside: false } : {}), ...(u.empty ? { empty: true } : {}) });
    if (!cabinet) return problems.push({ path, message: build.heard() ?? `There is no room for the ${preset.label.toLowerCase()}.` });
    for (const [name, key] of AXES) {
      const value = u[name];
      if (value === undefined || cabinet.state[key] === value) continue;
      build.listen();
      commands.setCabinetSize(key, value, false, cabinet);
      if (cabinet.state[key] !== value) {
        const range = pieceOf(cabinet).limits()[name];
        const outside = range && (value < range[0]! || value > range[1]!);
        return problems.push({ path: `${path}.${name}`, message: outside ? `A ${preset.label.toLowerCase()}'s ${name} is ${range[0]}–${range[1]} cm.` : build.heard() ?? `It cannot be ${value} cm in ${name} there.` });
      }
    }
    const refused = wall ? standOnWall(build, cabinet, wall.id, u.from) : null;
    if (refused) return problems.push({ path: u.from !== undefined ? path + '.from' : path + '.against', message: `The ${preset.label.toLowerCase()} does not fit there on wall ${u.against}: ${refused}` });
    scene.activeWardrobe = cabinet.id;
    if (u.steps?.length) problems.push(...runSpecSteps(cabinet.state, u.steps, offer, path + '.steps'));
  });
}

const CLASH = 'it would run into a wall, a door, a fixture or another piece.';

/** Stands a piece against a wall as a person does: turned to face out of it and moved flush, its left side `from` cm
 * from the wall's left end inside (left out, the wall's free stretch). Null when it stands there, else why it does not. */
export function standOnWall({ scene, commands, listen, heard }: RoomBuild, cabinet: EditorCabinet, wall: string, from: number | undefined): string | null {
  const size = { w: cabinet.state.w, d: cabinet.state.d };
  listen();
  const pose = from !== undefined ? flushAgainst(scene.studio!, wall, from, size) : commands.fillWall(cabinet, wall, size.w)?.pose;
  if (!pose) return heard() ?? CLASH;
  const turn = (a: number) => ((a % 360) + 360) % 360, near = (a: number, b: number) => Math.abs(a - b) < .5;
  const there = () => near(cabinet.x, pose.x) && near(cabinet.z, pose.z) && turn(cabinet.angle) === turn(pose.angle);
  const before = { x: cabinet.x, y: cabinet.y, z: cabinet.z, angle: cabinet.angle };
  if (turn(cabinet.angle) !== turn(pose.angle)) commands.commitCabinetTurn(cabinet, turn(pose.angle));
  if (!(near(cabinet.x, pose.x) && near(cabinet.z, pose.z))) commands.commitCabinetMove(cabinet, { ...pose, y: cabinet.y });
  if (there()) return null;
  // Where it stood left it no room to turn on the spot (in a corner, beside another piece): it is lifted to its new
  // place, and stays only if the piece itself finds nothing in its way there.
  commands.restorePose(cabinet.id, { x: pose.x, z: pose.z, angle: turn(pose.angle) });
  const clash = commands.pieceProblem({ family: 'cabinet', id: String(cabinet.id) });
  if (!clash) return null;
  commands.restorePose(cabinet.id, before);
  return clash;
}
