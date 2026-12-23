// What the 3D view keeps between two drawings is what it would draw new. The parts here stand outside a piece's own group:
// the lights in a wardrobe's sections, the worktop and plinth a kitchen run shares, and the outline on the floor of a piece
// that stepped out of the view.
import { isDeepStrictEqual } from 'node:util';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { DESIGN_SETTINGS } from '../../src/design/domain/design-settings';
import { SETTINGS, changed, kitchen, wardrobe, type Setting } from '../helpers/design-setting-samples';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { nothingChosen, type EditorCabinet } from '../../src/editing/application/projects/editor-scene';
import { createWardrobeLamps } from '../../src/view-3d/presentation/daylight';
import { createKitchenRunRenderer } from '../../src/view-3d/presentation/kitchen-run-renderer';
import { createViewCutaway } from '../../src/view-3d/presentation/view-cutaway';

const board = (color: string) => new THREE.MeshStandardMaterial({ color });
const at = (id: number, x: number, state: EditorDesign): EditorCabinet => ({ id, name: `Piece ${id}`, x, y: 0, z: 0, angle: 0, state, chosen: nothingChosen() });

/** Every part in a scene: where it stands, its shape and its colour. */
function parts(scene: THREE.Scene): unknown[] {
  const out: unknown[] = [];
  scene.updateMatrixWorld(true);
  scene.traverse(o => {
    const { geometry, material } = o as THREE.Mesh, points = geometry?.getAttribute('position')?.array ?? [];
    out.push([o.type, o.matrixWorld.elements.map(v => Math.round(v * 1000)), Array.from(points, v => Math.round(v * 1000)),
      (material as THREE.MeshStandardMaterial | undefined)?.color?.getHex()]);
  });
  return out;
}
/** What a layer shows after it has drawn these designs one after the other. */
type Draw = (...designs: readonly EditorDesign[]) => unknown[];
const lamps: Draw = (...designs) => {
  const scene = new THREE.Scene(), layer = createWardrobeLamps(PLATFORM_STUDIO, scene);
  for (const design of designs) layer.sync([at(1, 0, design)], true);
  return parts(scene);
};
const besideKitchen = { ...kitchen(), w: 60 };
/** The piece on its own, with a cabinet beside it and with one across a corner. */
const inKitchens = (design: EditorDesign): EditorCabinet[] => [at(1, 0, design), at(2, 1000, design), at(3, 1000 + (design.w + 60) / 2, besideKitchen),
  at(4, 2000, design), { ...at(5, 2000 + design.w / 2 + 28, besideKitchen), z: 60, angle: -90 }];
const kitchenRun = () => {
  const scene = new THREE.Scene();
  return { scene, layer: createKitchenRunRenderer(PLATFORM_STUDIO, scene, { M: board, wood: board, shade: color => color }) };
};
const run: Draw = (...designs) => {
  const { scene, layer } = kitchenRun();
  for (const design of designs) layer.sync(inKitchens(design));
  return parts(scene);
};
/** A view of a piece that stands before the narrow piece being worked on, from a camera `y` cm high: whether it is out of the way. */
const view = () => {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(), subject = { family: 'cabinet', id: '2' } as const, room = { studio: undefined, cabinets: [] as EditorCabinet[] };
  const layer = createViewCutaway(PLATFORM_STUDIO, { scene, groups: () => [], room: () => room, aim: () => ({ subject, focus: undefined }), studio: null, runs: null });
  return { scene, look: (piece: EditorCabinet, y: number) => {
    room.cabinets = [piece, { ...at(2, 0, { ...wardrobe(), w: 60 }), z: -200 }];
    camera.position.set(0, y, 500); layer.frame(camera, 60);
    return layer.hiddenIds().includes(1);
  } };
};
/** The outline on the floor, and from which heights the piece is out of the way. */
const outline: Draw = (...designs) => {
  const { scene, look } = view();
  for (const design of designs) look(at(1, 0, design), 30);
  const last = at(1, 0, designs.at(-1)!);
  return [parts(scene), Array.from({ length: 100 }, (_, i) => look(last, 30 + i * 10))];
};

/** A cabinet with a sink and a hob in its worktop. */
const cooking = (): EditorDesign => ({ ...kitchen(), w: 120, n: 2, secs: [[{ k: 'sink', h: 20, y: 52 }], [{ k: 'hob', h: 20, y: 52 }], [], [], [], []] });
/** The piece a picture is looked at with where the setting's own sample does not show in it, and the settings the picture shows. */
const PICTURES: Record<string, { draw: Draw; piece: (key: Setting) => (() => EditorDesign) | undefined; shows: readonly Setting[] }> = {
  "the lights in a wardrobe's sections": {
    draw: lamps, piece: key => key === 'wt' ? () => ({ ...wardrobe(), n: 2 }) : undefined,
    shows: ['w', 'h', 'd', 'n', 'wt', 'shape', 'corners', 'product'],
  },
  'what a kitchen run shares': {
    draw: run, piece: key => key === 'fin' ? () => ({ ...cooking(), materials: undefined }) : key === 'product' ? undefined : cooking,
    shows: SETTINGS.filter(key => DESIGN_SETTINGS[key].drawn === 'shared'),
  },
  'a piece that stepped out of the view': {
    draw: outline, piece: () => undefined,
    shows: ['w', 'h', 'd', 'construction'],
  },
};

/** The layers that put a piece in the room, drawn after it stood at each of these places one after the other. */
type Place = Pick<EditorCabinet, 'x' | 'y' | 'z' | 'angle'>;
const placed: Record<string, (...places: readonly Place[]) => unknown[]> = {
  "the lights in a wardrobe's sections": (...places) => {
    const scene = new THREE.Scene(), layer = createWardrobeLamps(PLATFORM_STUDIO, scene);
    for (const place of places) layer.sync([{ ...at(1, 0, wardrobe()), ...place }], true);
    return parts(scene);
  },
  'what a kitchen run shares': (...places) => {
    const { scene, layer } = kitchenRun();
    for (const place of places) layer.sync([{ ...at(1, 0, cooking()), ...place }]);
    return parts(scene);
  },
  'a piece that stepped out of the view': (...places) => {
    const { scene, look } = view();
    for (const place of places) look({ ...at(1, 0, wardrobe()), ...place }, 30);
    return parts(scene);
  },
};
for (const [what, draw] of Object.entries(placed)) {
  test(`${what}: drawn where the piece stands now`, () => {
    const start = { x: 0, y: 0, z: 0, angle: 0 };
    // The outline is on the floor, however high the piece hangs.
    for (const change of [{ x: 10 }, { z: 10 }, { angle: 20 }, ...what.startsWith('a piece') ? [] : [{ y: 10 }]]) {
      const after = draw({ ...start, ...change });
      assert.ok(isDeepStrictEqual(draw(start, { ...start, ...change }), after), `an old picture after ${JSON.stringify(change)}`);
      assert.ok(!isDeepStrictEqual(draw(start), after), `${JSON.stringify(change)} shows`);
    }
  });
}

for (const [what, { draw, piece, shows }] of Object.entries(PICTURES)) {
  test(`${what}: kept is what would be drawn new, and it shows the settings said here and no others`, () => {
    const shown = SETTINGS.filter(key => {
      const [before, after] = changed(key, piece(key)), fresh = draw(after);
      // The parts themselves are too long to print.
      assert.ok(isDeepStrictEqual(draw(before, after), fresh), `an old picture after a change of ${key}`);
      return !isDeepStrictEqual(draw(before), fresh);
    });
    assert.deepEqual(shown, shows);
  });
}

test('a light stands in every section, also after a section is added and after a partition is moved', () => {
  const two = { ...wardrobe(), n: 2 }, moved = { ...two, wt: two.wt.map((width, i) => i ? width : width * 2) };
  const strips = (drawn: unknown[]) => drawn.filter(part => (part as unknown[])[0] === 'Mesh');
  assert.equal(strips(lamps(wardrobe(), two)).length, 2);
  assert.deepEqual(lamps(two, moved), lamps(moved));
  assert.notDeepEqual(lamps(moved), lamps(two));
});

test('what a kitchen run shares stays as it is while no setting changes that is drawn in it', () => {
  const { layer } = kitchenRun(), drawn = (design: EditorDesign) => { layer.sync(inKitchens(design)); return [...layer.group.children]; };
  const first = drawn(cooking());
  assert.ok(first.length);
  for (const key of SETTINGS.filter(key => DESIGN_SETTINGS[key].drawn !== 'shared')) {
    const [before, after] = changed(key, cooking), was = drawn(before);
    assert.ok(drawn(after).every((part, i) => part === was[i]), `drawn again for ${key}`);
  }
  assert.ok(drawn({ ...cooking(), w: 130 })[0] !== first[0]);
});
