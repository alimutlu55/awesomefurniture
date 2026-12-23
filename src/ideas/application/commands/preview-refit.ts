import { createSceneCommands } from '../../../layout/application/commands/scene-commands';
import { createDesignCommands } from '../../../planner/application/commands/design-commands';
import type { SpecOffer } from '../../../spec/application/spec-offer';
import type { EditorScene } from '../../../editing/application/projects/editor-scene';
import { createWardrobeGeometry } from '../../../furniture/domain/geometry/wardrobe-geometry';
import { withoutFittingFrontSettings } from '../../../furniture/domain/kitchen/fitting-fronts';
import { furnitureTraits } from '../../../design/domain/furniture/furniture-traits';
import { hangOnBays } from '../../../furniture/domain/wardrobe/bay-fronts';
import { frontsKept } from '../../../furniture/domain/wardrobe/fronts-kept';
import { isRegularShape } from '../../../furniture/domain/wardrobe/shape/wardrobe-shape';
import type { PlannerConfig } from '../../../furniture/domain/planner/planner-types';
import type { PlannerProposal } from '../../../planner/domain/planner-proposal';

/** Replan on a detached scene. Preserve the room, placement constraints, stock,
 * clothing inventory and all other pieces. A rejected candidate never becomes live. */
export async function previewRefit(source: EditorScene, width: number, offer: SpecOffer,
  plan: (config: PlannerConfig) => Promise<PlannerProposal[]>) {
  const scene = structuredClone(source);
  const piece = scene.wardrobes.find(w => w.id === scene.activeWardrobe);
  if (!piece || !Number.isFinite(width) || width <= 0 || !isRegularShape(piece.state.shape)
      || !furnitureTraits(piece.state).autoDesign || width >= piece.state.w) return null;
  const design = piece.state = withoutFittingFrontSettings(offer.studioCtx, piece.state);
  const was = { ...structuredClone(design), w: width };
  design.secs = design.secs.map(() => []);
  design.n = 1;
  delete design.openFloors;
  design.sel = 0;
  design.dividers = [];
  design.divider = design.item = -1;
  design.space = design.proposal = null;
  const commands = createSceneCommands(() => scene, { studioCtx: offer.studioCtx });
  if (!commands.setCabinetSize('w', width, false) || Math.abs(design.w - width) > .001) return null;
  const fittings = { fittings: offer.fittingLimit };
  const geometry = createWardrobeGeometry(offer.studioCtx, () => design, undefined, fittings);
  const [best] = await plan(geometry.plannerConfig());
  if (!best || !best.metrics.valid) return null;
  createDesignCommands(offer.studioCtx, () => design, {}, { ...fittings, items: offer.studioCtx, limits: offer.limits }).applyProposal(best);
  // The doors go by the sections the piece had: it was planned as one, whose door every section would take.
  design.fronts = was.n === design.n ? frontsKept(offer.studioCtx, was, { ...design, fronts: was.fronts }).fronts : was.fronts;
  hangOnBays(offer.studioCtx, was, design, 'anew');
  if (!design.proposal || !design.secs.slice(0,design.n).every((_,i) => geometry.sectionLayoutValid(i))
    || !design.dividers.every((d,i) => geometry.dividerValid(d,i))) return null;
  return scene;
}
