// A drawer's front follows its opening (C5): behind a door an inner front with a finger grip; with no door over it, on a
// piece set to overlay, an overlay front in the piece's overlay and reveal, with its handle. Older designs keep inner fronts.
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startingScene } from '../../src/application/projects/editor-mapper';
import { createSceneCommands } from '../../src/application/commands/scene-commands';
import { createDesignCommands } from '../../src/application/commands/design-commands';
import { createFrontCommands } from '../../src/application/commands/front-commands';
import type { EditorState } from '../../src/application/projects/editor-scene';
import { studioContext } from '../../src/domain/catalog/studio-context';
import { platformCatalog } from '../../src/domain/catalog/platform-catalog';
import { PIECE_PRESETS, presetChoice } from '../../src/domain/furniture/piece-presets';
import { drawerFronts } from '../../src/domain/drawings/drawer-fronts';
import { createWardrobeGeometry } from '../../src/domain/geometry/wardrobe-geometry.js';
import { cabinetDoorLeaves, doorFit } from '../../src/domain/wardrobe/door-layout';
import { leafKey } from '../../src/domain/wardrobe/front-styles';
import { makePiece } from '../../src/domain/make/make-parts';
import { verifyPiece } from '../../src/domain/make/make-verify';
import { JOINT_SYSTEMS } from '../../src/domain/make/make-construction';
import { alone } from './rule-fixtures';
import type { EditorDesign } from '../../src/domain/wardrobe/editor-design';

const platform = studioContext(platformCatalog());
const widths = (d: EditorDesign) => createWardrobeGeometry(PLATFORM_STUDIO, () => ({ ...d, sel: 0, item: -1, divider: -1, space: null }) as never).widths() as number[];
const piece = (id: string) => {
  const scene = startingScene(), said: string[] = [];
  const commands = createSceneCommands(() => scene, { studioCtx: platform, report: m => said.push(m) });
  return { state: commands.addCabinet(false, 'regular', undefined, presetChoice(PLATFORM_STUDIO, id))!.state as EditorState, said, commands };
};
const clean = (d: EditorDesign) => assert.deepEqual(JOINT_SYSTEMS.flatMap(joints => verifyPiece(PLATFORM_STUDIO, makePiece(PLATFORM_STUDIO, alone({ ...d, construction: { back: 'nailed', ...d.construction, joints } }), 1)!).map(x => `${joints} ${x.kind}: ${x.what}`)), []);

test('overlay drawer fronts · a new chest\'s fronts cover the carcass in its overlay and reveal, each with a handle, a box behind each', () => {
  const { state } = piece('chest'), fit = doorFit(PLATFORM_STUDIO, state), fronts = drawerFronts(PLATFORM_STUDIO, state);
  assert.equal(fronts.length, 4);
  // Over the sides as far as the overlay covers them, a reveal's share in from each edge; stacked a reveal apart.
  for (const f of fronts) assert.deepEqual([f.x0, f.x1].map(n => Math.round(n * 100) / 100), [fit.showing + fit.reveal / 2, state.w - fit.showing - fit.reveal / 2]);
  const ys = fronts.map(f => [f.y0, f.y1]).sort((a, b) => a[0]! - b[0]!);
  for (let i = 1; i < ys.length; i++) assert.ok(Math.abs(ys[i]![0]! - ys[i - 1]![1]! - fit.reveal) < 1e-6, 'one reveal between fronts');
  const made = makePiece(PLATFORM_STUDIO, alone(state), 1)!;
  assert.equal(made.boards.filter(b => b.name === 'Box front').length, 4, 'each drawer box has its own front behind the applied one');
  assert.equal(made.fittings.filter(f => f.kind === 'handle').length, 4, 'a handle on each');
  clean(state);
});

test('overlay drawer fronts · a door put over a drawer makes it an inner front with a finger grip; taken off, an overlay front again', () => {
  const { state, said } = piece('sideboard');
  // A drawer in the last bay, behind its pair of doors.
  const bay = state.n - 1;
  Object.assign(state, { sel: bay, item: -1, divider: -1, space: { i: bay, x: widths(state)[bay]! / 2, y: 5 } });
  createDesignCommands(PLATFORM_STUDIO, () => state, { report: m => said.push(m) }, { fittings: undefined, items: platform, limits: platform.limits }).addMod('drawer');
  const inBay = () => drawerFronts(PLATFORM_STUDIO, state).filter(f => f.x0 > widths(state).slice(0, bay).reduce((a, b) => a + b, 0));
  assert.equal(inBay().length, 1, said.join('; '));
  const behind = () => inBay()[0]!;
  assert.ok(behind().behindDoor && !behind().overlay && behind().note === 'finger grip', 'behind its door: an inner front with a finger grip');
  assert.ok(behind().z1 <= state.d, 'set inside the carcass');
  clean(state);
  const doors = createFrontCommands({ studioCtx: PLATFORM_STUDIO, getDesign: () => state, widths: () => widths(state), run: (fn: () => void) => fn(), report: (m: string) => said.push(m), items: platform, limits: platform.limits } as never);
  const leaf = cabinetDoorLeaves(PLATFORM_STUDIO, state, widths(state)).find(l => l.bay === bay)!, key = leafKey(leaf.bay, leaf.row, 0);
  assert.notEqual(doors.takeDoorOff(key), null, said.join('; '));
  assert.ok(!behind().behindDoor && behind().overlay, 'on show: an overlay front');
  assert.ok(behind().z0 >= state.d - 1e-6, 'standing on the carcass edge');
  clean(state);
  assert.notEqual(doors.putDoorOn(leafKey(leaf.bay, leaf.row)), null, said.join('; '));
  assert.ok(behind().behindDoor && !behind().overlay, 'behind the door again: inner');
});

test('overlay drawer fronts · a chest saved before C5 (no drawerFronts) keeps its inner fronts', () => {
  const { state } = piece('chest');
  const { drawerFronts: _overlay, ...old } = state;
  for (const f of drawerFronts(PLATFORM_STUDIO, old as EditorDesign)) assert.ok(!f.overlay && f.z1 <= old.d, 'inner');
  clean(old as EditorDesign);
});

test('overlay drawer fronts · on every built preset each overlay drawer front\'s handle is across its middle, as Make drills it and the 3D view draws it', () => {
  let overlaid = 0;
  for (const preset of PIECE_PRESETS) {
    const { state } = piece(preset.id), made = makePiece(PLATFORM_STUDIO, alone(state), 1)!;
    // Inner fronts on show (a wardrobe's drawers with no door) keep their handle near the top, as on develop.
    const fronts = made.boards.map((b, i) => ({ b, i })).filter(({ b }) => b.name === 'Drawer front' && b.overlay);
    if (state.drawerFronts === 'overlay') assert.ok(fronts.length > 0 || !drawerFronts(PLATFORM_STUDIO, state).length, `${preset.id}: overlay fronts`);
    overlaid += fronts.length;
    for (const { b, i } of fronts) {
      const handle = made.fittings.find(f => f.kind === 'handle' && f.boards.includes(i));
      assert.ok(handle, `${preset.id}: a handle on each drawer front on show`);
      assert.ok(Math.abs(handle.at[0] - (b.x0 + b.x1) / 2) < .01 && Math.abs(handle.at[1] - (b.y0 + b.y1) / 2) < .01,
        `${preset.id}: the handle at the middle of its front (${handle.at[1]} on ${b.y0}–${b.y1})`);
      const holes = made.holes.filter(h => h.kind === 'handle' && h.board === i);
      assert.ok(holes.length > 0 && holes.every(h => Math.abs(h.at[1] - (b.y0 + b.y1) / 2) < .01), `${preset.id}: drilled at that height`);
    }
  }
});
