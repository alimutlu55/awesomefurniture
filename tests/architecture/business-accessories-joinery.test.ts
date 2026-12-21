import { catalogFromSource } from '../../src/domain/catalog/catalog-source';
import { studioContext } from '../../src/domain/catalog/studio-context';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as THREE from 'three';
import { createSceneCommands } from '../../src/application/commands/scene-commands';
import type { EditorScene } from '../../src/application/projects/editor-scene';
import { catalogPort } from '../../src/domain/catalog/catalog-port';
import { hardwareThicknessLimits } from '../../src/domain/construction/parameter-limits';
import { hardwareList } from '../../src/domain/drawings/hardware-list';
import { hardwareThickness } from '../../src/domain/drawings/manufacturing-rules/hardware-thickness';
import { placePieces } from '../../src/domain/drawings/room-pieces';
import { technicalDrawings } from '../../src/domain/drawings/technical-drawings';
import { pieceHardwareLimits } from '../../src/domain/hardware/piece-hardware';
import { makePiece } from '../../src/domain/make/make-parts';
import { deserializeBusinessProfile } from '../../src/infrastructure/serialization/business-profile-codec';
import { createHandlesPanel } from '../../src/presentation/editor/handles-panel';
import { createMakePanelTabs } from '../../src/presentation/make/make-panel-tabs';
import { createHardware } from '../../src/presentation/viewport/hardware';
import { alone } from './rule-fixtures';
import { handleKind } from '../../src/domain/wardrobe/handles';
import { hinge } from '../../src/domain/wardrobe/hinges';
const installedPort = () => catalogPort(testCatalog);

const ASSETS = 'https://assets.example/joinery/';
const profile = deserializeBusinessProfile(readFileSync(new URL('../fixtures/businesses/joinery.json', import.meta.url), 'utf8'));
const testCatalog = catalogFromSource({ business: 'joinery', profile, assets: ASSETS });
const testKnown = studioContext(testCatalog);
const { makeFittingHandleMesh } = createHardware({ studioCtx: testKnown });
const { hardwareDisplay } = createMakePanelTabs({ studioCtx: testKnown });

function newJoineryWardrobe() {
  const scene: EditorScene = { wardrobes: [], activeWardrobe: 0, nextWardrobeId: 1 };
  const wardrobe = createSceneCommands(() => scene, { studioCtx: installedPort() }).addCabinet();
  assert.ok(wardrobe);
  wardrobe.state.doors = 'hinged';
  return wardrobe.state;
}

test('with joinery installed its own hinge and handle are found by id; an id nothing knows throws (B87)', () => {
  assert.equal(hinge(testKnown, 'b:joinery:blum-110').key, 'b:joinery:blum-110');
  assert.equal(handleKind(testKnown, 'b:joinery:oak-bar').key, 'b:joinery:oak-bar');
  assert.throws(() => hinge(testKnown, 'b:other:blum-110'), { message: 'Unknown hinge: b:other:blum-110' });
  assert.throws(() => handleKind(testKnown, 'b:other:oak-bar'), { message: 'Unknown handle: b:other:oak-bar' });
});

test('joinery wardrobe hangs on blum-110 (40 × 13 mm cup at 25 mm) and uses oak-bar in Make, drawings and hardware list', () => {
  const design = newJoineryWardrobe();
  assert.equal(design.fronts?.hinges?.standard, 'b:joinery:blum-110');
  assert.equal(design.materials?.handleKind, 'b:joinery:oak-bar');

  const input = alone(design);
  const made = makePiece(testKnown, input, 1)!;
  assert.ok(made);

  // Cup holes: Ø40 × 13 mm, centred 25 mm (2.5 cm) from the hinge edge.
  const cups = made.holes.filter(h => h.kind === 'cup');
  assert.ok(cups.length > 0, 'hinged doors have cup holes');
  for (const cup of cups) {
    assert.equal(cup.d, 40, 'cup diameter is 40 mm');
    assert.equal(cup.depth, 13, 'cup depth is 13 mm');
    const door = made.boards[cup.board]!;
    const distFromEdgeMm = Math.round(Math.min(Math.abs(cup.at[0] - door.x0), Math.abs(door.x1 - cup.at[0])) * 10);
    assert.equal(distFromEdgeMm, 25, 'cup centre is 25 mm from hinge edge (40/2 + 5)');
  }

  // Make buy list carries item ids and hardwareDisplay names own products with name + code.
  const hingeBuy = made.buy.find(b => b.kind === 'hinge');
  assert.equal(hingeBuy?.item, 'b:joinery:blum-110');
  assert.equal(hardwareDisplay(hingeBuy!).name, 'Atelier 110° · ADB-H110');

  const handleBuy = made.buy.find(b => b.kind === 'handle');
  assert.equal(handleBuy?.item, 'b:joinery:oak-bar');
  assert.equal(hardwareDisplay(handleBuy!).name, 'Atelier Oak Bar · ADB-HB01');

  // Hardware list and drawings show both own products by name and code.
  const hwRows = hardwareList(testKnown, placePieces(testKnown, input)).flatMap(t => t.rows);
  assert.ok(hwRows.some(r => r[0] === 'Atelier 110° · ADB-H110' && r[1] === '40 mm cup'), `hardware list missing blum-110: ${JSON.stringify(hwRows)}`);
  assert.ok(hwRows.some(r => r[0] === 'Handle' && r[1]!.includes('Atelier Oak Bar · ADB-HB01')), `hardware list missing oak-bar: ${JSON.stringify(hwRows)}`);

  const sheets = technicalDrawings(testKnown, input);
  const hwSheetRows = sheets.filter(s => s.title.startsWith('Hardware list')).flatMap(s => s.table?.rows ?? []);
  assert.ok(hwSheetRows.some(r => r[0] === 'Atelier 110° · ADB-H110'), 'drawings hardware sheet names blum-110');
  assert.ok(hwSheetRows.some(r => r[1]?.includes('Atelier Oak Bar · ADB-HB01')), 'drawings hardware sheet names oak-bar');

  // 3D handle builder resolves own handle by fitting item id.
  const handleFitting = made.fittings.find(f => f.kind === 'handle')!;
  assert.equal(handleFitting.item, 'b:joinery:oak-bar');
  const mesh = makeFittingHandleMesh(made, handleFitting, new THREE.Vector3(), new THREE.MeshStandardMaterial());
  assert.ok(mesh.children.length > 0, '3D handle mesh built from own handle id');
});

test('joinery wardrobe front thickness limits are 16–22 mm limited by blum-110, and a saved 25 mm front triggers the finding naming it', () => {
  const design = newJoineryWardrobe();
  const limits = hardwareThicknessLimits(pieceHardwareLimits(testKnown, design), ['door', 'front']);
  assert.equal(limits.min, 16);
  assert.equal(limits.max, 22);
  assert.equal(limits.lower?.key, 'Atelier 110°');
  assert.equal(limits.upper?.key, 'Atelier 110°');

  // A saved 25 mm front gets the hinged-leaf finding naming blum-110.
  design.construction = { ...design.construction!, panelThicknessMm: 25 };
  const input = alone(design);
  const findings = hardwareThickness(testKnown, input, placePieces(testKnown, input));
  const leafFinding = findings.find(f => f.id.startsWith('leaf-thickness:'));
  assert.ok(leafFinding, `expected leaf-thickness finding, got ${JSON.stringify(findings)}`);
  assert.equal(leafFinding.limit, 22);
  assert.match(leafFinding.rule, /Atelier 110°.*ADB-H110.*22 mm/);
});

test('joinery Doors & handles panel shows oak-bar with its picture, name and code', () => {
  const stub = () => ({ onclick: null, hidden: false, disabled: false, title: '', dataset: {}, classList: { toggle() {} }, setAttribute() {}, replaceChildren() {}, querySelector: () => null });
  const root = { className: '', innerHTML: '', querySelector: stub, querySelectorAll: () => [] };
  const port = catalogPort(testCatalog);
  createHandlesPanel({ createElement: () => root } as unknown as Document, {
    studioCtx: port,
    handleFinish: () => {},
    handle: () => {},
    accessory: () => {},
    pieces: () => 1,
  });
  assert.match(root.innerHTML, /data-handle-kind="b:joinery:oak-bar"/);
  assert.match(root.innerHTML, /<b>Atelier Oak Bar<\/b>/);
  assert.match(root.innerHTML, /<small class="mp-hcode">ADB-HB01<\/small>/);
  assert.ok(root.innerHTML.includes(`src="${ASSETS}hardware/oak-bar.webp"`), 'oak-bar card renders its picture');
});
