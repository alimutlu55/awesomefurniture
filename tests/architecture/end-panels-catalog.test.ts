import assert from 'node:assert/strict';
import test from 'node:test';
import { installCatalog } from '../../src/domain/catalog/active-catalog';
import { stampNewPiece } from '../../src/domain/catalog/stamp';
import { automaticEndPanels } from '../../src/domain/kitchen/end-panels';
import { createKitchenDesign } from '../../src/domain/kitchen/kitchen-design';
import { panelAtSide, sidePanelThickness } from '../../src/domain/kitchen/panel-values';
import type { EditorDesign } from '../../src/domain/wardrobe/editor-design';
import { catalogPort } from '../../src/domain/catalog/catalog-port';
import { activeCatalog } from '../../src/domain/catalog/active-catalog';
import { completeProfile } from '../helpers/complete-profile';
const installedPort = () => catalogPort(activeCatalog());

/** B54 with only a 25 mm end panel default installed: a legacy design that lists a side in `endPanelSides` with no
 * thickness takes the unit's value (own file: it installs a catalog for the whole process). */
installCatalog({ business: 'thick-panels', profile: completeProfile({ parameters: { endPanelDefaultThickness: { defaults: { kitchen: 25 } } } }) });

test('end panels · inline 25 mm: a legacy side with no thickness derives a panel 2.5 wide', () => {
  const { design, skipped } = stampNewPiece(createKitchenDesign('base'), installedPort().stamp);
  assert.deepEqual(skipped, []);
  assert.equal(design.construction?.endPanelThicknessMm, 25);
  assert.equal(design.construction?.ventGrilleWidthMm, undefined, 'a business that sets no grille size stamps none');
  const legacy = { ...design, endPanelSides: [1] as (-1 | 1)[] };
  assert.equal(sidePanelThickness(legacy, 1), 2.5);
  assert.deepEqual(panelAtSide(legacy, 1), { width: 2.5, configured: false });
  assert.equal(sidePanelThickness(legacy, -1), 0, 'a side with no panel stays 0');
  const panels = automaticEndPanels<EditorDesign>([{ id: 1, x: 0, y: 0, z: 29, angle: 0, state: legacy }]);
  assert.deepEqual(panels.map(p => [p.side, p.state.w, p.x]), [[1, 2.5, 31.25]]);
});

test('end panels · inline 25 mm: a standalone pane is stamped 2.5 wide', () => {
  const { design } = stampNewPiece(createKitchenDesign('end-panel'), installedPort().stamp);
  assert.equal(design.w, 2.5);
  assert.equal(design.construction?.endPanelThicknessMm, undefined, 'a pane saves its thickness as its width');
});
