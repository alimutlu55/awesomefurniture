import { test } from 'node:test';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import type { CommandEffects } from '../../src/editing/application/commands/command-effects';
import { createDesignCommands } from '../../src/planner/application/commands/design-commands';
import { createSceneCommands } from '../../src/layout/application/commands/scene-commands';
import { startingScene } from '../../src/editing/application/projects/editor-scene';
import { buildModel } from '../../src/checks/domain/build-model';
import { BUILDER_PROFILES } from '../../src/checks/domain/catalog/builder-profiles';
import { boardEurM2 } from '../../src/catalogue/domain/engine/catalog/price-list';
import { quote } from '../../src/checks/domain/catalog/quote';
import { presetChoice } from '../../src/furniture/domain/piece-presets';
import { pieceCutLayout } from '../../src/build/domain/make-cut-layout';
import { drawerBoards } from '../../src/furniture/domain/make/drawer-stock';
import { makePiece } from '../../src/build/domain/make-parts';
import { resolveMaterials } from '../../src/catalogue/domain/materials/configured-materials';
import { decorCatalog, getDecor } from '../../src/catalogue/domain/materials/decor-catalog';
import { browseMaterials } from '../../src/catalogue/domain/materials/material-browser';
import { stockAt } from '../../src/catalogue/domain/materials/material-stocks';
import { substrateOf } from '../../src/catalogue/domain/materials/substrate';
import { boardBox, boardUVs } from '../../src/view-3d/presentation/board-geometry';
import { createCabinetMaterials, createDecorMaterial } from '../../src/view-3d/presentation/cabinet-materials';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { alone } from './rule-fixtures';
import { worked } from '../helpers/worked';

const BIRCH = 'riga-wood-riga-lacquer', THIN = 'riga-wood-riga-lacquer-board-12';
const room = () => { const scene = startingScene(); return createSceneCommands(() => scene, { studioCtx: PLATFORM_STUDIO, report: () => {} }); };
const chest = () => structuredClone(room().addCabinet(false, 'regular', undefined, presetChoice(PLATFORM_STUDIO, 'chest'))!.state) as EditorDesign;
/** A chest whose drawer boxes are cut from `id`, as the choice is saved. */
const boxesOf = (id: string): EditorDesign => {
  const design = chest();
  return { ...design, materials: { ...resolveMaterials(design), drawerDecorId: id }, construction: { ...design.construction, stockBacked: ['drawer'] } } as EditorDesign;
};
const made = (design: EditorDesign) => makePiece(PLATFORM_STUDIO, alone(design), 1)!;

test('birch plywood · one board in two thicknesses, for drawer boxes alone, and its edges are left as they are', () => {
  const [board, thin] = [BIRCH, THIN].map(id => decorCatalog.find(d => d.id === id)!);
  assert.deepEqual([board!.thicknessMm, board!.plies, thin!.thicknessMm, thin!.plies], [15, 11, 12, 9]);
  assert.equal(thin!.stockOf, BIRCH);
  for (const sku of [board!, thin!]) {
    assert.deepEqual([[...sku.allowedZones], sku.construction, sku.edgeBand.thicknessMm], [['drawers'], 'plywood', 0]);
    assert.equal(sku.pbr.textureUrl ?? sku.pbr.swatchUrl, undefined, 'drawn by the app');
    assert.equal(substrateOf(PLATFORM_STUDIO, sku.id, sku.thicknessMm / 10).key, 'plywood');
  }
  assert.equal(stockAt(PLATFORM_STUDIO, BIRCH, 12, 'drawers')?.id, THIN);
  assert.deepEqual(browseMaterials(decorCatalog, 'drawers', 'birch plywood').map(d => d.id), [BIRCH], 'the list shows the board once');
});

for (const [id, mm] of [[BIRCH, 15], [THIN, 12]] as const) test(`birch plywood · ${mm} mm drawer boxes: cut from its sheet, unbanded, on the piece's own 6 mm bottoms`, () => {
  const mp = made(boxesOf(id)), box = mp.parts.filter(p => /^Box (side|back|front)/.test(p.name)), bottoms = mp.parts.filter(p => p.name.startsWith('Box bottom'));
  assert.ok(box.length && bottoms.length);
  for (const p of box) assert.deepEqual([p.decorId, Math.round(p.cut.thickness * 10), p.edges], [id, mm, '—'], p.name);
  // Plywood is not sold here thin enough for the groove, so a bottom is the inside's board, as on any other piece.
  const usual = made(chest()).parts.filter(p => p.name.startsWith('Box bottom'));
  assert.deepEqual(bottoms.map(p => p.decorId), usual.map(p => p.decorId));
  const layout = pieceCutLayout(PLATFORM_STUDIO, mp);
  assert.deepEqual(layout.sheets.filter(s => s.decorId === id).map(s => s.thickness), [mm]);
  assert.ok(!layout.band.some(b => b.decorId === id), 'no tape is bought for it');
});

test('birch plywood · it is priced as plywood, by its thickness, and the estimate buys it', () => {
  assert.ok(boardEurM2(PLATFORM_STUDIO, BIRCH, 1.5) > boardEurM2(PLATFORM_STUDIO, THIN, 1.2));
  assert.ok(boardEurM2(PLATFORM_STUDIO, THIN, 1.2) > boardEurM2(PLATFORM_STUDIO, 'egger-w1100-st9', 1.8));
  const lines = quote(PLATFORM_STUDIO, buildModel(PLATFORM_STUDIO, alone(boxesOf(BIRCH))), BUILDER_PROFILES[0]!, 'eur').lines;
  assert.ok(lines.some(l => l.group === 'boards' && l.label.includes('15 mm') && l.label.includes('Birch plywood')), JSON.stringify(lines.filter(l => l.group === 'boards')));
});

test('birch plywood · a piece whose runners do not carry it is not offered it, and it is refused with the thickness they take', () => {
  const design = chest(), ids = drawerBoards(PLATFORM_STUDIO, design, decorCatalog).map(d => d.id);
  assert.ok(!ids.includes(BIRCH) && !ids.includes(THIN));
  // Every board the drawers could be cut from before is still offered.
  assert.deepEqual(ids, decorCatalog.filter(d => d.allowedZones.includes('drawers') && d.construction !== 'plywood').map(d => d.id));
  const said: string[] = [], state = { design };
  const effects = { checkpoint() {}, changed() {}, announce() {}, report: (m: string) => said.push(m) } as unknown as CommandEffects;
  const commands = createDesignCommands(PLATFORM_STUDIO, worked(() => state.design), effects, { fittings: undefined, items: PLATFORM_STUDIO, limits: PLATFORM_STUDIO.limits });
  assert.equal(commands.setOwnDecor('drawers', BIRCH), false);
  assert.match(said.join(), /15 mm is outside 16/);
  // Nor is it a front: a drawer's own finish is its front's.
  const at = design.secs[0]!.findIndex(it => it.k === 'drawer');
  said.length = 0;
  commands.editItem(0, at, { decor: BIRCH });
  assert.equal(state.design.secs[0]![at]!.decor, undefined);
  assert.match(said.join(), /Birch plywood is for the boxes of drawers, not for their fronts/);
});

test('birch plywood in 3D · pale, its layers drawn on the edges alone, as many as the board has; no other board changes', () => {
  const resources = { M: (color: string, options?: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ color, ...options }) };
  const birch = createDecorMaterial(resources, getDecor(PLATFORM_STUDIO, BIRCH));
  assert.ok(birch.map, 'its grain is drawn, not fetched');
  assert.equal(birch.userData.boardMapping.plies, 11);
  const uv = (id: string) => createDecorMaterial(resources, getDecor(PLATFORM_STUDIO, id)).userData.boardMapping;
  const wall = boardUVs(boardBox(1.5, 12, 45), 1, 'vertical', birch.userData.boardMapping);
  const ply = wall.attributes.ply as THREE.BufferAttribute, at = wall.attributes.position as THREE.BufferAttribute, normal = wall.attributes.normal as THREE.BufferAttribute;
  let edges = 0, faces = 0;
  for (let i = 0; i < ply.count; i++) {
    if (Math.abs(normal.getX(i)) > .999) { faces++; assert.equal(ply.getX(i), 0, 'its faces show wood, no layers'); }
    if (Math.abs(normal.getY(i)) > .999) { edges++; assert.ok(Math.abs(ply.getX(i) - 1 - (at.getX(i) + .75) / 1.5 * 11) < .01, 'its top edge counts through the layers'); }
  }
  assert.ok(edges && faces);
  assert.equal(boardUVs(boardBox(1.8, 12, 45), 1, 'vertical', uv('egger-w1100-st9')).attributes.ply, undefined);
  const materials = createCabinetMaterials(PLATFORM_STUDIO, resources as never, boxesOf(BIRCH)), plain = createCabinetMaterials(PLATFORM_STUDIO, resources as never, chest());
  assert.equal(materials.drawerBottom, materials.back);
  assert.equal(plain.drawerBottom, plain.drawer);
});
