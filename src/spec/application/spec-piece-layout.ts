import type { SpecProblem } from '../domain/design-spec';
import { createWardrobeGeometry } from '../../furniture/domain/geometry/wardrobe-geometry.js';
import { generateDesignedLayouts } from '../../planner/domain/wardrobe-composer';
import { SKETCH_VERSION, type Sketch, type SketchNode } from '../../design/domain/sketch/sketch';
import { sketchToDesign } from '../../furniture/domain/sketch/sketch-design';
import { sketchProblems } from '../../furniture/domain/sketch/sketch-rules';
import { fitting } from '../../design/domain/wardrobe/fittings';
import { POSSESSION_KEYS } from '../../design/domain/wardrobe/possessions';
import { isRegularShape } from '../../furniture/domain/wardrobe/shape/wardrobe-shape';
import { underCarcassTop } from '../../furniture/domain/wardrobe/top-change';
import { createDesignCommands } from '../../furniture/application/commands/design-commands';
import type { EditorCabinet } from '../../editing/application/projects/editor-scene';
import type { SpecOffer } from './spec-offer';
import type { AskedPiece } from './spec-piece-checks';

/**
 * What goes in a spec's piece: the layout it draws (ideas/domain/sketch), or the one Auto design plans for what it should hold,
 * or, with neither, what the piece opens with.
 */

/** Whether the app plans what is in it, not the spec by hand: it says what it should hold, or asks for Auto design. */
export const plannedByApp = ({ w }: Pick<AskedPiece, 'w'>): boolean => !w.layout && (w.autoDesign ?? !!w.for);

/** Sets a piece out for what it should hold, or why that cannot be. `sketch`: false where Sketch is not available. */
export function setOut(offer: SpecOffer, cabinet: EditorCabinet, { w, path }: Pick<AskedPiece, 'w' | 'path'>, sketch: boolean | undefined): readonly SpecProblem[] {
  // What it should hold, then Auto design plans for exactly that.
  if (w.for) cabinet.state.profile.needs = Object.fromEntries(POSSESSION_KEYS.map(key => [key, Math.max(0, Math.floor(w.for![key] ?? 0))])) as never;
  if (w.layout) return sketch === false ? [{ path: path + '.layout', message: 'Sketch is not available here.' }] : drawLayout(offer, cabinet, w.layout, path + '.layout');
  return plannedByApp({ w }) ? planContents(offer, cabinet, path + '.for') : [];
}

/** Drawn: the sketch's boards, fittings and doors, checked by the sketch's own rules (ideas/domain/sketch), then by what the
 * business offers. */
function drawLayout(offer: SpecOffer, cabinet: EditorCabinet, root: SketchNode, path: string): readonly SpecProblem[] {
  if (!isRegularShape(cabinet.state.shape)) return [{ path, message: 'A drawn layout needs a regular wardrobe: leave out "shape", or the ceiling over it.' }];
  const sketch: Sketch = { version: SKETCH_VERSION, w: cabinet.state.w, h: cabinet.state.h, d: cabinet.state.d, root };
  const materials = offer.studioCtx.offered('materials').map(entry => entry.item);
  // Drawn under a top as thick as the sides; a studio's own thickness is put back on it (sketch-commands.ts does the same).
  const plain = underCarcassTop(offer.studioCtx, cabinet.state), { design, leaves } = sketchToDesign(offer.studioCtx, sketch, offer.offersFitting, plain.design, materials);
  const wrong = sketchProblems(offer.studioCtx, sketch, design, offer.offersFitting, leaves);
  if (wrong.length) return wrong.map(p => ({ path: path + (p.path === 'frame' ? '' : [...p.path].map(step => '.' + step).join('')), message: p.message }));
  const unoffered = design.secs.slice(0, design.n).flat().find(item => !offer.offersFitting(item.k));
  if (unoffered) return [{ path, message: `${fitting(unoffered.k)?.name ?? unoffered.k} is not offered here.` }];
  const topped = plain.back(design);
  if ('refusal' in topped) return [{ path, message: topped.refusal }];
  Object.assign(cabinet.state, topped.design);
  return [];
}

/** Planned by Auto design, for exactly what the piece should hold: its best layout. */
function planContents(offer: SpecOffer, cabinet: EditorCabinet, path: string): readonly SpecProblem[] {
  const fittings = { fittings: offer.fittingLimit };
  const geometry = createWardrobeGeometry(offer.studioCtx, () => cabinet.state, undefined, fittings), best = generateDesignedLayouts(offer.studioCtx, geometry.plannerConfig())[0];
  if (!best) return [{ path, message: 'Auto design found no layout for this wardrobe. Make it larger or ask for less.' }];
  createDesignCommands(offer.studioCtx, () => cabinet.state, {}, { ...fittings, items: offer.studioCtx, limits: offer.limits }).applyProposal(best as never);
  return [];
}
