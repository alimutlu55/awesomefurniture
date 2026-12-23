// The final check of the cabinet standard (C5): every piece the catalogue offers, each way it can stand and with both
// drawer front forms, walked as a person would use it: added, opened, a shelf added behind a door, a front's type
// changed, then taken down in Make, in every joint system, with no defect and no blocking finding in Design check.
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startingScene } from '../../src/saving/application/editor-mapper';
import { createSceneCommands } from '../../src/layout/application/commands/scene-commands';
import { createDesignCommands } from '../../src/furniture/application/commands/design-commands';
import { createFrontCommands } from '../../src/doors/application/commands/front-commands';
import type { EditorCabinet, EditorState } from '../../src/editing/application/projects/editor-scene';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
import { PIECE_PRESETS, presetChoice } from '../../src/furniture/domain/piece-presets';
import { CORE_KITCHEN_PRESETS } from './construction-cases';
import { kitchenUnit } from '../../src/design/domain/kitchen/kitchen-units';
import { furnitureModule } from '../../src/furniture/domain/furniture';
import { standOf } from '../../src/design/domain/furniture/piece-stand';
import { drawerFrontChoices } from '../../src/furniture/domain/wardrobe/drawer-fronts';
import { createWardrobeGeometry } from '../../src/furniture/domain/geometry/wardrobe-geometry.js';
import { cabinetDoorLeaves } from '../../src/furniture/domain/wardrobe/door-layout';
import { leafKey } from '../../src/furniture/domain/wardrobe/front-styles';
import { HUNG_FRONT_TYPES } from '../../src/furniture/domain/wardrobe/front-type-fit';
import { frontCapabilities } from '../../src/furniture/domain/part-capabilities';
import { frontMotionKind, piecefronts } from '../../src/furniture/domain/drawings/fronts';
import { cabinetBoards } from '../../src/furniture/domain/boards/cabinet-boards';
import { plinthOf } from '../../src/furniture/domain/wardrobe/carcass';
import { makePiece } from '../../src/build/domain/make-parts';
import { verifyPiece } from '../../src/build/domain/make-verify';
import { JOINT_SYSTEMS } from '../../src/design/domain/make/make-construction';
import { buildModel } from '../../src/checks/domain/build-model';
import { evaluate, RULE_PACKS } from '../../src/checks/domain/rules/rule-packs';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import type { DrawingInput } from '../../src/layout/domain/room-pieces';

const platform = studioContext(platformCatalog());
const widths = (d: EditorDesign) => createWardrobeGeometry(PLATFORM_STUDIO, () => ({ ...d, sel: 0, item: -1, divider: -1, space: null }) as never).widths() as number[];

/** One of each kind of piece in Add furniture: a kitchen preset for each kind of kitchen fitting, each empty kitchen carcass,
 * a storage preset as it comes and empty. */
interface CataloguePiece { readonly name: string; add(commands: ReturnType<typeof createSceneCommands>): EditorCabinet | null }
const KITCHEN_EMPTY = ['base', 'upper', 'tall'] as const;
export const CATALOGUE: readonly CataloguePiece[] = [
  ...CORE_KITCHEN_PRESETS.map(p => ({ name: 'kitchen ' + p.key, add: (c: ReturnType<typeof createSceneCommands>) => c.addKitchenUnit(p.key) })),
  ...KITCHEN_EMPTY.map(key => ({ name: 'empty kitchen ' + key, add: (c: ReturnType<typeof createSceneCommands>) => c.addKitchenUnit(key, { empty: true }) })),
  ...PIECE_PRESETS.slice(0, 1).map(p => ({ name: p.id, add: (c: ReturnType<typeof createSceneCommands>) => c.addCabinet(false, 'regular', undefined, presetChoice(PLATFORM_STUDIO, p.id)) })),
  ...PIECE_PRESETS.slice(0, 1).map(p => ({ name: 'empty ' + p.id, add: (c: ReturnType<typeof createSceneCommands>) => c.addCabinet(false, 'regular', undefined, presetChoice(PLATFORM_STUDIO, p.id, true)) })),
];

/** The piece alone, at the height it stands (a hung one above the floor). */
const placed = (design: EditorDesign, y = 0): DrawingInput => ({ pieces: [{ id: 1, name: 'Piece', x: 0, y, z: 0, angle: 0, design }] });
const defects = (design: EditorDesign, y: number) => JOINT_SYSTEMS.flatMap(joints => {
  const made = makePiece(PLATFORM_STUDIO, placed({ ...design, construction: { back: 'nailed', ...design.construction, joints } }, y), 1);
  return made ? verifyPiece(PLATFORM_STUDIO, made).map(d => `${joints} ${d.kind}: ${d.what}`) : [];
});
const blocking = (design: EditorDesign, y: number) =>
  evaluate(PLATFORM_STUDIO, buildModel(PLATFORM_STUDIO, placed(design, y)), RULE_PACKS).findings.filter(f => f.severity === 'blocking').map(f => f.id + ': ' + f.title);

/** Whether every front opens: a hung or carried front moves by its type, unless it is fixed, an appliance's own face or an
 * installation strip; every drawer front Make cuts slides. */
function shutFronts(design: EditorDesign): string[] {
  const stuck = piecefronts(PLATFORM_STUDIO, design).fronts.filter(f => f.type && f.type !== 'fixed' && !f.own && !f.installation && !frontMotionKind(f));
  return stuck.map(f => `${f.name} at ${f.x0},${f.y0}`);
}

/** The spaces a door closes with nothing in them: every opening has an interior or is open on purpose. */
function emptyBehindDoors(design: EditorDesign): string[] {
  const geometry = createWardrobeGeometry(PLATFORM_STUDIO, () => ({ ...design, sel: 0, item: -1, divider: -1, space: null }) as never);
  return cabinetDoorLeaves(PLATFORM_STUDIO, design, widths(design)).filter(leaf => {
    const lay = geometry.computeLayout(leaf.bay) as { y0: number; y1: number }[], floor = geometry.interiorFloor() as number;
    const items = lay.some(pos => floor + pos.y1 > leaf.y0 + .5 && floor + pos.y0 < leaf.y1 - .5);
    const boards = design.dividers.some(d => d.i === leaf.bay);
    return !items && !boards;
  }).map(leaf => `bay ${leaf.bay} row ${leaf.row}`);
}

test('cabinet standard · every catalogue piece walks through: added, opened, a shelf behind a door, a front\'s type changed, made', () => {
  for (const piece of CATALOGUE) {
    const scene = startingScene(), said: string[] = [];
    const commands = createSceneCommands(() => scene, { studioCtx: platform, report: m => said.push(m) });
    const cabinet = piece.add(commands);
    assert.ok(cabinet, `${piece.name}: added (${said.join('; ')})`);
    const state = cabinet.state as EditorState;
    if (kitchenUnit(state.unit).installation || kitchenUnit(state.unit).fixture) continue;
    assert.deepEqual(shutFronts(state), [], `${piece.name}: every front opens`);
    if (!piece.name.startsWith('empty')) assert.deepEqual(emptyBehindDoors(state), [], `${piece.name}: no door closes an empty space`);
    // A shelf behind a door: a board in a bay a door closes.
    const doors = cabinetDoorLeaves(PLATFORM_STUDIO, state, widths(state));
    const run = (fn: () => void) => fn();
    if (doors.length) {
      const bay = doors[0]!.bay;
      const shelfCount = () => cabinetBoards(PLATFORM_STUDIO, state).filter(b => b.name === 'Shelf').length;
      let before = shelfCount();
      {
        const design = createDesignCommands(PLATFORM_STUDIO, () => state, { report: m => said.push(m) }, { fittings: undefined, items: platform, limits: platform.limits });
        Object.assign(state, { sel: bay, item: -1, divider: -1, space: null });
        design.addMod('shelf');
        // A low piece's bay with its shelf has no room 15 cm clear either side of another (a sideboard's): its shelf taken
        // out, the shelf goes in the empty opening.
        if (shelfCount() === before) {
          state.secs[bay] = [];
          before = shelfCount();
          Object.assign(state, { sel: bay, item: -1, divider: -1, space: null });
          design.addMod('shelf');
        }
      }
      assert.ok(shelfCount() > before, `${piece.name}: a shelf more behind the door (${said.join('; ')})`);
      // A front's type changed to another its opening takes.
      const key = leafKey(doors[0]!.bay, doors[0]!.row, 0), front = piecefronts(PLATFORM_STUDIO, state).fronts.find(f => f.leaf === key);
      const other = HUNG_FRONT_TYPES.find(t => t !== front?.type && frontCapabilities(PLATFORM_STUDIO, state, key)[`type-${t}`] === true);
      assert.ok(other, `${piece.name}: its door takes another type`);
      const fronts = createFrontCommands({ studioCtx: PLATFORM_STUDIO, getDesign: () => state, widths: () => widths(state), run, report: (m: string) => said.push(m), items: platform, limits: platform.limits } as never);
      assert.ok(fronts.setFrontType(key, other), `${piece.name}: the door made ${other}`);
      assert.equal(piecefronts(PLATFORM_STUDIO, state).fronts.find(f => f.leaf === key || f.leaf?.startsWith(key.replace(/\.0$/, '')))?.type, other);
    }
    assert.deepEqual(defects(state, cabinet.y || 0), [], `${piece.name}: Make finds no defect`);
    assert.deepEqual(blocking(state, cabinet.y || 0), [], `${piece.name}: Design check blocks nothing`);
  }
});

test('cabinet standard · every preset each way it can stand and with both drawer front forms is clean in every joint system', () => {
  for (const piece of CATALOGUE) {
    const fresh = () => {
      const scene = startingScene(), said: string[] = [], commands = createSceneCommands(() => scene, { studioCtx: platform, report: m => said.push(m) });
      return { cabinet: piece.add(commands)!, commands, said };
    };
    const { cabinet: first } = fresh(), stands = furnitureModule(first.state).stands(first.state, PLATFORM_STUDIO), forms = drawerFrontChoices(first.state);
    for (const stand of stands) for (const form of forms.length ? forms : [undefined]) {
      const { cabinet, commands, said } = fresh(), at = `${piece.name} ${stand} ${form ?? ''}`, state = cabinet.state as EditorState;
      if (standOf(state) !== stand) assert.ok(commands.setPieceStand(stand), `${at}: stood that way (${said.join('; ')})`);
      if (form) createDesignCommands(PLATFORM_STUDIO, () => cabinet.state as EditorState, {}, { fittings: undefined, items: platform, limits: platform.limits }).setDrawerFronts(form);
      assert.equal(standOf(state), stand);
      assert.equal(state.drawerFronts ?? (forms.length ? 'inner' : undefined), form);
      if (stand !== 'plinth') assert.equal(plinthOf(state), 0, `${at}: no plinth`);
      if (stand === 'wall') assert.ok((cabinet.y || 0) > 0, `${at}: off the floor`);
      assert.deepEqual(defects(state, cabinet.y || 0), [], at);
      assert.deepEqual(blocking(state, cabinet.y || 0), [], at);
    }
  }
});
