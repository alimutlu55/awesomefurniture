import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { readFileSync, readdirSync } from 'node:fs';
import { createInitialDesign } from '../../src/furniture/domain/wardrobe/default-design';
import { createKitchenDesign, KITCHEN_PRESETS } from '../../src/furniture/domain/kitchen/kitchen-design';
import { KITCHEN_UNITS } from '../../src/design/domain/kitchen/kitchen-units';
import { createFromTemplate, SHAPE_TEMPLATES } from '../../src/furniture/domain/wardrobe/shape/shape-templates';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import { PIECE_PRESETS } from '../../src/furniture/domain/piece-presets';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';

/** The kitchen presets that between them hold every kind of kitchen fitting once: the code that builds a preset is proved on
 * each kind of fitting, not on every preset of the library one by one. */
export const CORE_KITCHEN_PRESETS = (() => {
  const seen = new Set<string>();
  return KITCHEN_PRESETS.filter(p => {
    const kinds = createKitchenDesign(PLATFORM_STUDIO, p.unit, p.key).secs.flat().map(item => item.k).filter(k => !seen.has(k));
    for (const k of kinds) seen.add(k);
    return kinds.length > 0;
  });
})();

/** One of each kind of construction the app builds: a wardrobe, each kitchen unit type, a preset for each kind of kitchen
 * fitting, the storage piece the joint tests are written on (the drinks cabinet: drawers level either side of a partition), each shape of top, a golden design of each shape. */
export const constructionCases: [string, EditorDesign][] = [
  ['wardrobe', createInitialDesign()],
  ...KITCHEN_UNITS.map(u => [u.key, createKitchenDesign(PLATFORM_STUDIO, u.key)] as [string, EditorDesign]),
  ...CORE_KITCHEN_PRESETS.map(p => ['preset-' + p.key, createKitchenDesign(PLATFORM_STUDIO, p.unit, p.key)] as [string, EditorDesign]),
  // A storage preset that opens with a layout (the dressings, B81), as a new one is laid out on the platform.
  ...PIECE_PRESETS.filter(p => 'layout' in p && p.id === 'drinks-cabinet').map(p => ['piece-preset-' + p.id, createEditorState(studioContext(platformCatalog()), p.id)] as [string, EditorDesign]),
];
for (const template of SHAPE_TEMPLATES) for (const doors of ['none', 'hinged'] as const) {
  const base = createInitialDesign(), shape = createFromTemplate(template.id, { studioCtx: PLATFORM_STUDIO, w: base.w, h: base.h, maxN: 6 });
  constructionCases.push([`shape-${template.id}-${doors}`, { ...base, ...shape, doors, secs: Array.from({length:6}, () => []) }]);
}
for (const file of readdirSync('tests/fixtures/golden').filter(f => /^design-(regular-default|sloped-default|stepped-default)/.test(f))) {
  const data = JSON.parse(readFileSync('tests/fixtures/golden/' + file, 'utf8'));
  const base = createInitialDesign(), template = file.includes('sloped') ? 'sloped' : file.includes('stepped') ? 'stepped' : 'regular';
  const w = file.includes('narrow') ? 100 : base.w;
  const shape = createFromTemplate(template, { studioCtx: PLATFORM_STUDIO, w, h: base.h, maxN: 6 });
  constructionCases.push([file, { ...base, w, shape: shape.shape, n: data.n, wt: data.wt, secs: data.secs, dividers: data.dividers }]);
}
