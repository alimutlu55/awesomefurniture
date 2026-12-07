// Records tests/fixtures/parameter-baseline.json from the readers that existed before the parameter registry:
// the value each construction setting has, the range its field offers and whether the field shows, for every design in
// tests/fixtures/parameter-designs.ts. Run once, from the code as it was; the registry test compares against the file
// and it is never re-recorded (a changed number there is a behaviour change, so say so in the commit instead).
//
//   node --import tsx scripts/record-parameter-baseline.mts
import { writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { parameterDesigns, editorState, CODEC_CASES } from '../tests/fixtures/parameter-designs';
import { projectToScene, sceneToProject } from '../src/application/projects/editor-mapper';
import { createProject } from '../src/domain/project/project';
import { parseProject, serializeProject } from '../src/infrastructure/serialization/project-codec';
import { KITCHEN_CONSTRUCTION_LIMITS, kitchenConstructionRange, type KitchenConstructionKey } from '../src/domain/kitchen/construction-limits';
import { SHELF_THICKNESS_MM, WARDROBE_STOCK_MAX_MM } from '../src/domain/make/make-construction';
import { cornerStripWidth } from '../src/domain/kitchen/corner-widths';
import { sidePanelThickness, endPanelThickness } from '../src/domain/kitchen/end-panels';
import { kitchenFrontThickness } from '../src/domain/kitchen/installation-parts';
import { worktopThickness } from '../src/domain/materials/configured-materials';
import { kitchenUnit, isFixture, installationKind } from '../src/domain/kitchen/kitchen-units';
import { plinthOf, wardrobePanelThickness, wardrobeShelfThickness, wardrobeDividerThickness } from '../src/domain/wardrobe/carcass';
import { isKitchen } from '../src/domain/furniture/furniture';
import type { EditorDesign } from '../src/domain/wardrobe/editor-design';

type Record3 = { value: number; range: { min: number; max: number }; visible: boolean | null };

// Copied as they were in kitchen-construction-fields.ts (currentConstructionValue and syncKitchenConstruction).
function currentValue(d: EditorDesign, key: Exclude<KitchenConstructionKey, 'endPanelThickness'>) {
  return key === 'plinthHeight' ? plinthOf(d) : key === 'cornerStrip' ? cornerStripWidth(d)
    : key === 'leftPanelThickness' ? sidePanelThickness(d, -1)
      : key === 'rightPanelThickness' ? sidePanelThickness(d, 1)
        : key === 'frontThickness' ? kitchenFrontThickness(d)
          : key === 'worktopThickness' ? worktopThickness(d) : d[key] ?? 0;
}
function visible(d: EditorDesign, key: Exclude<KitchenConstructionKey, 'endPanelThickness'>) {
  const hidden = key === 'plinthHeight' ? !kitchenUnit(d.unit).plinth
    : key === 'cornerStrip' || key === 'leftPanelThickness' || key === 'rightPanelThickness' ? !!installationKind(d) : key === 'worktopThickness' ? !kitchenUnit(d.unit).worktop
      : key === 'ventilationWidth' || key === 'ventilationHeight' || key === 'fridgeSplit' ? !d.secs.flat().some(i => i.k === 'fridge') : key === 'frontThickness' ? installationKind(d) === 'end-panel' : false;
  return d.product === 'kitchen' && !isFixture(d) && !hidden;
}

const out: Record<string, Record<string, Record3> & { parts?: Record<string, number> }> = {};
for (const [name, d] of Object.entries(parameterDesigns())) {
  const record: Record<string, Record3> & { parts?: Record<string, number> } = {};
  for (const key of Object.keys(KITCHEN_CONSTRUCTION_LIMITS) as KitchenConstructionKey[]) {
    const range = kitchenConstructionRange(key, { w: d.w, h: d.h, plinth: plinthOf(d), heights: kitchenUnit(d.unit).sizes.h });
    record[key] = key === 'endPanelThickness'
      ? { value: endPanelThickness(d), range, visible: null }
      : { value: currentValue(d, key), range, visible: visible(d, key) };
  }
  const wardrobe = !isKitchen(d);
  record.carcassThickness = { value: Math.round(wardrobePanelThickness(d) * 10), range: { min: SHELF_THICKNESS_MM.min, max: WARDROBE_STOCK_MAX_MM }, visible: wardrobe };
  record.shelfThickness = { value: Math.round(wardrobeShelfThickness(d) * 10), range: { min: SHELF_THICKNESS_MM.min, max: SHELF_THICKNESS_MM.max }, visible: wardrobe };
  const parts: Record<string, number> = {};
  d.secs.flat().forEach((item, i) => { if (item.thicknessMm !== undefined) parts['item' + i] = Math.round(wardrobeShelfThickness(d, item) * 10); });
  d.dividers.forEach((div, i) => { if (div.thicknessMm !== undefined) parts['divider' + i] = Math.round(wardrobeDividerThickness(d, div) * 10); });
  if (Object.keys(parts).length) record.parts = parts;
  out[name] = record;
}
writeFileSync('tests/fixtures/parameter-baseline.json', JSON.stringify(out, null, 1) + '\n');

// What the saved format writes for each design (a hash of the exact text), and what it does with hand-written values.
const documentOf = (d: EditorDesign) => sceneToProject(createProject('p', 'Parameters'),
  { activeWardrobe: 1, nextWardrobeId: 2, wardrobes: [{ id: 1, name: 'Piece', x: 0, y: 0, z: 0, angle: 0, state: editorState(d) }] });
const designs = parameterDesigns();
const saved: Record<string, string> = {};
for (const [name, d] of Object.entries(designs)) {
  try { saved[name] = createHash('sha256').update(serializeProject(documentOf(d))).digest('hex'); } catch { saved[name] = 'rejected'; }
}
const cases: Record<string, unknown> = {};
for (const c of CODEC_CASES) {
  const doc = JSON.parse(JSON.stringify(documentOf(designs[c.on]!))) as Record<string, any>;
  const [head, tail] = c.field.split('.');
  if (tail) (doc.wardrobes[0].construction ??= { joints: 'confirmat', back: 'nailed' })[tail] = c.value; else doc.wardrobes[0][head!] = c.value;
  try {
    const parsed = parseProject(doc).wardrobes[0] as Record<string, any>;
    cases[c.name] = { value: tail ? parsed.construction?.[tail] : parsed[head!] };
  } catch { cases[c.name] = 'rejected'; }
}
writeFileSync('tests/fixtures/parameter-saved.json', JSON.stringify({ saved, cases }, null, 1) + '\n');
void projectToScene;
console.log('recorded', Object.keys(out).length, 'designs');
