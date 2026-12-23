import { FRONT_STYLES } from '../../src/catalogue/domain/wardrobe/front-style-items';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { closedKitchen } from '../helpers/closed-kitchen';
import { test } from 'node:test';
import type * as THREE from 'three';
import assert from 'node:assert/strict';
import { goldenWardrobes, welcomeSpaces } from './rule-fixtures';
import { renderDoorHandles, renderFittings } from './front-style-probe';
import { KITCHEN_PRESETS, kitchenPreset } from '../../src/furniture/domain/kitchen/kitchen-design';
import { defaultMaterials, resolveMaterials } from '../../src/catalogue/domain/materials/configured-materials';
import { makePiece } from '../../src/build/domain/make-parts';
import { hardwareList } from '../../src/build/domain/drawings/hardware-list';
import { placePieces } from '../../src/layout/domain/room-pieces';
import type { MountedBoard } from '../../src/furniture/domain/boards/cabinet-boards';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';

/**
 * On every leaf, 3D, Make and the hardware list agree on the style a front is made in, whether it is its own grip and
 * whether it has a handle: over the golden and welcome designs and every kitchen preset, in every platform style (in a
 * decor every platform style is made in), front by front: each front Make cuts has a handle drawn on it in 3D exactly
 * when Make drills one, and each front that took a handle as a slab and has none in a style is listed by its rail profile.
 */

/** Fronts whose 3D and Make differ for a reason that is not a front style's (each named, with why). An appliance's own
 * front (an oven, a washer) is not cut by Make, so it is no front here: the handle 3D draws on it is the appliance's. */
const KNOWN: Record<string, string> = {};

/** A piece's fronts as Make cuts them, each with whether Make drills a handle on it and whether 3D draws one on it. */
function fronts(design: EditorDesign) {
  const input = { pieces: [{ id: 1, name: 'P', x: 0, y: 0, z: 0, angle: 0, design }] }, piece = makePiece(PLATFORM_STUDIO, input, 1);
  const drawn = [...renderDoorHandles(design), ...renderFittings(design).at];
  const drilled = new Set(piece?.fittings.filter(f => f.kind === 'handle').map(f => f.boards[0]) ?? []);
  const seen = new Map<string, number>();
  const out = (piece?.boards ?? []).flatMap((b, i) => {
    const role = (b as MountedBoard).role;
    if (!(b.stock === 'door' || b.stock === 'front') || role === 'fixed-front' || role === 'sliding-infill') return [];
    const n = (seen.get(b.name) ?? 0) + 1;
    seen.set(b.name, n);
    // A handle stands on its front's face, or on its edge (an edge pull): within 1.5 cm of the front.
    const on = drawn.some(p => p.x >= b.x0 - 1.5 && p.x <= b.x1 + 1.5 && p.y >= b.y0 - 1.5 && p.y <= b.y1 + 1.5);
    return [{ name: `${b.name} ${n}`, drilled: drilled.has(i), drawn: on }];
  });
  const rails = hardwareList(PLATFORM_STUDIO, placePieces(PLATFORM_STUDIO, input)).flatMap(t => t.rows).filter(r => r[0] === 'Handle rail profile').reduce((s, r) => s + Number(r[2]), 0);
  return { fronts: out, rails };
}

const styled = (design: EditorDesign, style: string): EditorDesign => ({ ...design, fronts: { ...design.fronts, style: style as never },
  materials: { ...resolveMaterials(design), frontDecorId: 'egger-u702-st9', linkedDecors: false } });

const pieces: [string, EditorDesign][] = [
  ...goldenWardrobes(),
  ...welcomeSpaces().flatMap(([name, input]) => input.pieces.map((p, i) => [`${name} ${i}`, p.design] as [string, EditorDesign])),
  ...KITCHEN_PRESETS.map(p => [`kitchen ${p.key}`, { ...closedKitchen(kitchenPreset(p.key)!.unit, PLATFORM_STUDIO, p.key), materials: { ...defaultMaterials() } }] as [string, EditorDesign]),
];

test('3D, Make and the hardware list agree on every front\'s grip and handle, front by front, in every platform style', () => {
  let checked = 0;
  const known = new Set<string>();
  for (const [name, design] of pieces) {
    const plain = fronts(styled(design, 'slab'));
    for (const { key } of FRONT_STYLES) {
      const now = key === 'slab' ? plain : fronts(styled(design, key));
      now.fronts.forEach((f, k) => {
        checked++;
        if (KNOWN[`${name}: ${f.name}`] && f.drilled !== f.drawn) { known.add(`${name}: ${f.name}`); return; }
        assert.equal(f.drawn, f.drilled, `${name} in ${key}, ${f.name}: 3D draws a handle where Make drills one (${f.drawn} / ${f.drilled})`);
        assert.ok(!f.drilled || plain.fronts[k]!.drilled, `${name} in ${key}, ${f.name}: a style adds no handle`);
      });
      // Each front that took a handle as a slab and has none in this style is its own grip: its rail profile is listed.
      const gripping = now.fronts.filter((f, k) => plain.fronts[k]!.drilled && !f.drilled).length;
      assert.equal(now.rails, gripping, `${name} in ${key}: ${now.rails} rail profiles listed for ${gripping} gripping fronts`);
    }
  }
  assert.deepEqual([...known], Object.keys(KNOWN), 'each known difference is still there (else remove it)');
  assert.ok(checked > 300, `${checked} fronts checked`);
});

test('a drawer front at the grip\'s threshold is a rail or has a handle alike in 3D, Make and the hardware list', () => {
  // An open piece with one drawer, its front just under and just over a 30 mm grip's 7 cm: decided on the front Make cuts.
  for (const h of [8, 8.5, 9, 9.5, 10, 10.5, 11]) {
    const design = styled({ ...goldenWardrobes()[0]![1], doors: 'none' as const, n: 1, wt: [1], secs: [[{ k: 'drawer', h } as never]] }, 'rail');
    const { fronts: [front], rails } = fronts(design);
    assert.ok(front, `${h}: a drawer front`);
    assert.equal(front.drawn, front.drilled, `${h} cm drawer: 3D and Make agree`);
    assert.equal(rails, front.drilled ? 0 : 1, `${h} cm drawer: the list agrees`);
  }
});

test('every kitchen preset: Make and 3D agree on every front hung on the carcass, leaf by leaf (where, how many, which side or edge, the handle); a wall unit\'s handle is at its bottom', async () => {
  const { createDoorRenderer } = await import('../../src/view-3d/presentation/door-renderer');
  const { renderCabinetDoors } = createDoorRenderer({ studioCtx: PLATFORM_STUDIO });
  const { createWardrobeGeometry } = await import('../../src/furniture/domain/geometry/wardrobe-geometry.js');
  const THREE = await import('three');
  let doors = 0, fittings = 0;
  for (const p of KITCHEN_PRESETS) {
    const design = { ...closedKitchen(p.unit, PLATFORM_STUDIO, p.key), materials: { ...defaultMaterials() } };
    const piece = makePiece(PLATFORM_STUDIO, { pieces: [{ id: 1, name: 'K', x: 0, y: 0, z: 0, angle: 0, design }] }, 1);
    if (!piece) continue;
    // What Make hangs on the carcass and moves: a unit's doors and a fitting's hung fronts (a fridge's doors, a corner's door,
    // a lift-up flap); a drop-down door is its dishwasher's (kitchen-fitting-renderer.ts).
    const leaves = piece.boards.flatMap((b, i) => {
      const motion = piece.motions[i];
      return motion?.kind === 'swing' || (motion?.kind === 'tilt' && motion.edge === 'top') ? [{ b, i, motion }] : [];
    });
    // 3D: the pivots the door renderer hangs, each with its motion and its handle.
    const state = { ...design, sel: 0, item: -1, divider: -1, space: null, open: false }, group = new THREE.Group(), m = new THREE.MeshStandardMaterial();
    const box = (w: number, h: number, d: number, x: number, y: number, z: number, mat: THREE.Material, parent: THREE.Object3D = group) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); mesh.position.set(x, y, z); parent.add(mesh); return mesh; };
    const pivots = renderCabinetDoors(state as never, createWardrobeGeometry(PLATFORM_STUDIO, () => state).widths(), group, box as never, (() => new THREE.Group()) as never, { M: () => m } as never, m, m);
    assert.equal(pivots.length, leaves.length, `${p.key}: as many leaves in 3D as Make hangs`);
    assert.ok(pivots.every(q => typeof q.userData.leaf === 'string'), `${p.key}: each a leaf of the fronts model, chosen as one`);
    const handles = renderDoorHandles(design);
    leaves.forEach(({ b, i, motion }, n) => {
      if ((b as MountedBoard).role === 'door') doors++; else fittings++;
      const drilled = piece.fittings.filter(f => f.kind === 'handle' && f.boards[0] === i), drawn = handles.filter(h => h.x >= b.x0 - 1.5 && h.x <= b.x1 + 1.5 && h.y >= b.y0 - 1.5 && h.y <= b.y1 + 1.5);
      assert.equal(drawn.length, drilled.length, `${p.key} front ${n}: a handle in both or neither`);
      for (const [k, f] of drilled.entries()) assert.ok(Math.abs(f.at[1] - drawn[k]!.y) < 1.5, `${p.key} front ${n}: handle at ${f.at[1]} in Make, ${drawn[k]!.y} in 3D`);
      if (motion.kind === 'tilt') {
        const pivot = pivots.find(q => q.userData.frontMotion.motion.kind === 'tilt' && Math.abs(q.position.y - b.y1) < .2);
        assert.ok(pivot, `${p.key} front ${n}: 3D tilts it about its top edge, as Make does`);
        return;
      }
      const pivot = pivots.find(q => q.userData.frontMotion.motion.kind === 'swing' && q.userData.frontMotion.motion.dir === motion.dir && Math.abs(q.position.x + design.w / 2 - (motion.dir === 1 ? b.x0 : b.x1)) < .2
        && Math.abs(new THREE.Box3().setFromObject(q).min.y - b.y0) < .2);
      assert.ok(pivot, `${p.key} front ${n}: 3D hangs it on the same hinge edge, on the same side, as Make`);
      if (p.unit === 'upper' && drilled.length) {
        assert.ok(drilled[0]!.at[1] - b.y0 < 10 && drawn[0]!.y - b.y0 < 10, `${p.key}: a wall unit's handle within 10 cm of its door's bottom`);
      }
    });
  }
  assert.ok(fittings >= 5, `${fittings} fittings' hung fronts checked`);
  assert.ok(doors >= 9, `${doors} kitchen doors checked`);
});
