import '../helpers/install-platform';
import { builtOnce } from '../helpers/built-once';
import { constructionCases } from './construction-cases';
import { goldenWardrobes, welcomeSpaces } from './rule-fixtures';
import { createEditorState } from '../../src/application/projects/editor-state';
import { createDesignCommands } from '../../src/application/commands/design-commands';
import { createWardrobeGeometry } from '../../src/domain/geometry/wardrobe-geometry.js';
import { generateDesignedLayouts } from '../../src/domain/planner/wardrobe-composer';
import type { EditorDesign } from '../../src/domain/wardrobe/editor-design';
import { catalogPort } from '../../src/domain/catalog/catalog-port';
import { platformCatalog } from '../../src/domain/catalog/platform-catalog';
const platform = catalogPort(platformCatalog());

/** Every design the app builds itself: units and presets, the golden and welcome designs, Auto design by width. */
function* build(): Generator<[string, EditorDesign]> {
  for (const [name, design] of constructionCases) yield [name, design];
  for (const [name, design] of goldenWardrobes()) yield [name, design];
  for (const [name, input] of welcomeSpaces()) for (const [n, p] of input.pieces.entries()) yield [`${name} piece ${n + 1}`, p.design];
  for (const w of [80, 120, 180, 240, 300]) {
    const blank = () => Object.assign(createEditorState(platform), { w, h: 236, d: 60, doors: 'none' as const });
    for (const [n, p] of generateDesignedLayouts(createWardrobeGeometry(() => blank()).plannerConfig()).slice(0, 3).entries()) {
      const s = blank();
      createDesignCommands(() => s, {}, { fittings: undefined, items: platform, limits: platform.limits }).applyProposal(p as never);
      yield [`Auto design ${w} cm, proposal ${n + 1}`, s];
    }
  }
}
let all: [string, EditorDesign][] | undefined;
/** Built once, for every test file of the run (built-once.ts): Auto design takes a while. */
export const everyDesign = (): [string, EditorDesign][] => all ??= builtOnce('every-design', () => [...build()]);
