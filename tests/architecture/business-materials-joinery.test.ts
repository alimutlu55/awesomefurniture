import { catalogFromSource } from '../../src/domain/catalog/catalog-source';
import { studioContext } from '../../src/domain/catalog/studio-context';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { catalogPort } from '../../src/domain/catalog/catalog-port';
import { createEditorState } from '../../src/application/projects/editor-state';
import { getDecor } from '../../src/domain/materials/decor-catalog';
import { withOwnBoardFinish } from '../../src/domain/materials/configured-materials';
import { browseMaterials } from '../../src/domain/materials/material-browser';
import { stocksOf } from '../../src/domain/materials/material-stocks';
import { technicalDrawings } from '../../src/domain/drawings/technical-drawings';
import { makePiece } from '../../src/domain/make/make-parts';
import { cutLayout } from '../../src/domain/make/make-cut-layout';
import { PLATFORM_SHEET } from '../../src/domain/make/stock-sheet';
import { substrateOf } from '../../src/domain/materials/substrate';
import { buildModel } from '../../src/domain/engine/build-model';
import { boardEurM2 } from '../../src/domain/engine/catalog/price-list';
import { deserializeBusinessProfile } from '../../src/infrastructure/serialization/business-profile-codec';
import { createDecorMaterial } from '../../src/presentation/viewport/cabinet-materials';
import { alone } from './rule-fixtures';
const installedPort = () => catalogPort(testCatalog);

const ASSETS = 'https://assets.example/joinery/';
const profile = deserializeBusinessProfile(readFileSync(new URL('../fixtures/businesses/joinery.json', import.meta.url), 'utf8'));
const testCatalog = catalogFromSource({ business: 'joinery', profile, assets: ASSETS });
const testKnown = studioContext(testCatalog);

const M = (color: string, options?: THREE.MeshStandardMaterialParameters) =>
  new THREE.MeshStandardMaterial({ color: new THREE.Color(color).convertSRGBToLinear(), ...options });

test('joinery own oak is offered, loads its texture from assets, keeps grain in cutLayout, prints its code, groups stocks, and is plywood', () => {
  const offered = catalogPort(testCatalog).offered('materials').map(entry => entry.item);
  const oakId = 'b:joinery:oak';
  const backingId = 'b:joinery:oak-backing';

  // Offered in Finish panel lists for its zones.
  for (const zone of ['carcass', 'fronts', 'drawers'] as const) {
    assert.ok(browseMaterials(offered, zone).some(item => item.id === oakId), `offered in ${zone}`);
  }
  assert.ok(browseMaterials(offered, 'backing').some(item => item.id === backingId), 'backing offered in backing');
  assert.ok(!browseMaterials(offered, 'backing').some(item => item.id === oakId), '18mm oak not offered in backing');

  // Lookup resolves through the business's items.
  const oak = getDecor(testKnown, oakId);
  assert.equal(oak.manufacturer, 'Atelier du Bois');
  assert.equal(oak.code, 'ADB-OAK');
  assert.equal(oak.surfaceStructure, 'Oiled');
  assert.equal(oak.thicknessMm, 18);
  assert.deepEqual(oak.edgeBand, { thicknessMm: 1, matching: true });
  assert.equal(oak.pbr.textureUrl, `${ASSETS}textures/oak.webp`);

  // createDecorMaterial requests the resolved texture URL.
  const requestedUrls: string[] = [];
  const material = createDecorMaterial({
    M,
    decorTexture(url) {
      requestedUrls.push(url);
      return new THREE.Texture();
    },
  }, oak);
  assert.deepEqual(requestedUrls, [`${ASSETS}textures/oak.webp`]);
  material.dispose();

  // Stocks grouped by code (sorted by thickness).
  assert.deepEqual(stocksOf(offered, oakId).map(s => [s.id, s.thicknessMm]), [
    [backingId, 8],
    [oakId, 18],
    ['b:joinery:oak-19', 19],
    ['b:joinery:oak-22', 22],
  ]);
  assert.deepEqual(stocksOf(offered, oakId, 'backing').map(s => s.id), [backingId]);
  assert.deepEqual(stocksOf(offered, oakId, 'fronts').map(s => s.id), [oakId, 'b:joinery:oak-19', 'b:joinery:oak-22'], 'the 22 mm stock is fronts only');

  // Own oak on a wardrobe: withOwnBoardFinish accepts it, cutLayout preserves vertical grain (no rotation),
  // technical drawings print its code, and the engine gives it the plywood substrate.
  let state = createEditorState(installedPort());
  state.doors = 'hinged';
  state = withOwnBoardFinish(testKnown, state, 'carcass', oakId)!;
  state = withOwnBoardFinish(testKnown, state, 'fronts', oakId)!;
  state = withOwnBoardFinish(testKnown, state, 'backing', backingId)!;
  assert.ok(state);

  const piece = makePiece(testKnown, alone(state), 1);
  assert.ok(piece);
  const layout = cutLayout(testKnown, piece.parts, PLATFORM_SHEET);
  const oakSheets = layout.sheets.filter(sheet => sheet.decorId === oakId);
  assert.ok(oakSheets.length > 0, 'oak parts placed on stock sheets');
  for (const sheet of oakSheets) {
    for (const part of sheet.parts) {
      assert.equal(part.turned, false, `grain keeps part #${part.n} from turning`);
    }
  }

  const sheets = technicalDrawings(testKnown, { pieces: [{ id: 1, name: 'Wardrobe', x: 0, y: 0, z: 0, angle: 0, design: state }] });
  const schedule = sheets.find(s => s.title === 'Material & Hardware Schedule')!;
  assert.ok(schedule.table!.rows.some(r => r[1] === 'Carcass Board' && r[2]!.includes('Atelier du Bois ADB-OAK Oiled')));
  const cuts = sheets.filter(s => s.title.startsWith('Cutting list')).flatMap(s => s.table!.rows);
  assert.ok(cuts.some(r => r[6]?.includes('Atelier du Bois ADB-OAK Oiled')));

  // Engine substrate is plywood for both 18mm carcass and 8mm plywood backing; pricing falls back cleanly without throwing.
  assert.equal(substrateOf(testKnown, oakId, 1.8).key, 'plywood');
  assert.equal(substrateOf(testKnown, backingId, 0.8).key, 'plywood');
  const model = buildModel(testKnown, alone(state));
  const oakPart = model.pieces[0]!.make.parts.find(p => p.decorId === oakId);
  assert.ok(oakPart);
  const sub = substrateOf(testKnown, oakPart.decorId, oakPart.cut.thickness);
  assert.equal(sub.key, 'plywood');
  assert.equal(sub.densityKgM3, 680);
  assert.equal(sub.bendingModulusMpa, 7450);
  assert.ok(model.pieces[0]!.kg > 0);
  assert.equal(boardEurM2(testKnown, oakId, 1.8), 14);
});
