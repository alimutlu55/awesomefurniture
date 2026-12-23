import { JOINT_SYSTEMS } from '../../src/catalogue/domain/construction/joint-methods';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import assert from 'node:assert/strict';
import { alone } from './rule-fixtures';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { createDesignCommands } from '../../src/planner/application/commands/design-commands';
import { createWardrobeGeometry } from '../../src/furniture/domain/geometry/wardrobe-geometry.js';
import { generateDesignedLayouts } from '../../src/planner/domain/wardrobe-composer';
import { createFromTemplate } from '../../src/furniture/domain/wardrobe/shape/shape-templates';
import { maxHeight } from '../../src/furniture/domain/wardrobe/shape/wardrobe-shape';
import { type MakePiece, makePiece } from '../../src/build/domain/make-parts';
import { verifyPiece } from '../../src/build/domain/make-verify';
import { buildModel } from '../../src/checks/domain/build-model';
import { evaluate } from '../../src/checks/domain/rules/rule-packs';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
import { worked } from '../helpers/worked';
const platform = studioContext(platformCatalog());

/** What the buildability tests share (buildability*.test.ts): a piece made, what verifyPiece says of it, Auto design's proposals. */

export const make = (design: EditorDesign) => makePiece(PLATFORM_STUDIO, alone(design), 1);
export const say = (mp: MakePiece) => verifyPiece(PLATFORM_STUDIO, mp).map(d => d.kind + ': ' + d.what);

/** Auto design's proposals for a wardrobe of this size and shape, applied as the editor applies them. */
export function proposals(w: number, h: number, d: number, template: 'regular' | 'sloped' | 'stepped', doors: 'none' | 'hinged'): EditorDesign[] {
  const blank = () => {
    const s = createEditorState(platform);
    Object.assign(s, { w, h, d, doors });
    if (template !== 'regular') { const start = createFromTemplate(template, { studioCtx: PLATFORM_STUDIO, w, h, maxN: 6 }); Object.assign(s, { shape: start.shape, n: start.n, wt: start.wt, h: maxHeight(start.shape) }); }
    return s;
  };
  return generateDesignedLayouts(PLATFORM_STUDIO, createWardrobeGeometry(PLATFORM_STUDIO, () => blank()).plannerConfig()).slice(0, 2).map(p => { const s = blank(); createDesignCommands(PLATFORM_STUDIO, worked(() => s), {}, { fittings: undefined, items: platform, limits: platform.limits }).applyProposal(p as never); return s; });
}

/** Auto design at 60 and at 300 cm under one shape of top, with and without doors: every proposal buildable in every joint system. */
export function autoDesignSweep(template: 'regular' | 'sloped' | 'stepped') {
  let pieces = 0;
  for (const [w, h, d] of [[60, 200, 45], [300, 250, 60]] as const)
    for (const doors of ['none', 'hinged'] as const)
      proposals(w, h, d, template, doors).forEach((design, k) => {
        // What Auto design proposes carries what it plans: the engine's load checks find nothing over a limit in it
        // (advice near a limit is allowed). The planner does not read the engine; this holds it to it.
        const over = evaluate(PLATFORM_STUDIO, buildModel(PLATFORM_STUDIO, alone(design))).findings.filter(f => f.pack === 'engineering' && f.severity !== 'advice');
        assert.deepEqual(over.map(f => f.title), [], `${w} × ${h} × ${d} ${template}, doors ${doors}, proposal ${k}: loads`);
        for (const joints of JOINT_SYSTEMS) {
          const mp = make({ ...design, construction: { joints, back: joints === 'dowel' ? 'grooved' : 'nailed' } })!;
          assert.deepEqual(say(mp), [], `${w} × ${h} × ${d} ${template}, doors ${doors}, proposal ${k}, ${joints}`);
          pieces++;
        }
      });
  assert.ok(pieces >= 6, `${pieces} pieces checked`);
}
