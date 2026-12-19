import '../helpers/install-platform';
import { builtOnce } from '../helpers/built-once';
import { constructionCases } from './construction-cases';
import { goldenWardrobes, welcomeSpaces } from './rule-fixtures';
import type { EditorDesign } from '../../src/domain/wardrobe/editor-design';

/** Every design the app builds itself: units and presets, the golden and welcome designs. */
function* build(): Generator<[string, EditorDesign]> {
  for (const [name, design] of constructionCases) yield [name, design];
  for (const [name, design] of goldenWardrobes()) yield [name, design];
  for (const [name, input] of welcomeSpaces()) for (const [n, p] of input.pieces.entries()) yield [`${name} piece ${n + 1}`, p.design];
}
let all: [string, EditorDesign][] | undefined;
/** Built once, for every test file of the run (built-once.ts): Auto design takes a while. */
export const everyDesign = (): [string, EditorDesign][] => all ??= builtOnce('every-design', () => [...build()]);
