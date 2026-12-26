import { PLATFORM_STUDIO } from './platform-catalog';
import { applyFix } from '../../src/checks/application/engine-fixes';
import { drawingInputOf } from '../../src/layout/application/scene-input';
import { createHeightFit } from '../../src/layout/application/commands/height-fit';
import { createDesignCommands } from '../../src/planner/application/commands/design-commands';
import { createSceneCommands } from '../../src/layout/application/commands/scene-commands';
import { createEditorMapper } from '../../src/saving/application/editor-mapper';
import { type EditorScene, startingScene } from '../../src/editing/application/projects/editor-scene';
import { buildFromSpec } from '../../src/spec/application/build-from-spec';
import { createSpecOffer } from '../../src/spec/application/spec-offer';
import { fixAsActions } from '../../src/spec/application/fix-actions';
import { changeSpec, type AgentAction } from '../../src/assistants/app/agent-apply';
import { createDesignSpecCodec } from '../../src/spec/infrastructure/serialization/design-spec-codec';
import { buildModel } from '../../src/build/domain/build-model';
import { comfortPack } from '../../src/checks/domain/rules/comfort-pack';
import type { EngineFinding, FixAction } from '../../src/checks/domain/rules/engine-rules';
import { evaluate } from '../../src/checks/domain/rules/rule-packs';

/** The Comfort check over a scene, and its fixes taken both ways: by a tap in the panel and as an agent's actions. */
const studioCtx = PLATFORM_STUDIO, offer = createSpecOffer(studioCtx), { projectToScene } = createEditorMapper({ studioCtx }), { parseDesignSpec } = createDesignSpecCodec({ studioCtx });

export const comfortOf = (scene: EditorScene): readonly EngineFinding[] => evaluate(studioCtx, buildModel(studioCtx, drawingInputOf(scene)), [comfortPack]).findings;

/** A scene with its commands, and what was said and how many undo steps were taken. */
export function editing(scene: EditorScene = startingScene()) {
  const said: string[] = [], undo: string[] = [], held = { scene }, report = (message: string) => { said.push(message); }, checkpoint = () => { undo.push(JSON.stringify(held.scene)); };
  const active = () => held.scene.wardrobes.find(piece => piece.id === held.scene.activeWardrobe)!;
  const scenes = createSceneCommands(() => held.scene, { studioCtx, report, checkpoint });
  const design = createDesignCommands(studioCtx, () => active(), { report, checkpoint }, { fittings: undefined, items: studioCtx, limits: studioCtx.limits });
  return { held, said, undo, scenes, design };
}

/** Takes a fix as the panel's button does; the scene after it, what was said, and how many undo steps it was. */
export function tap(source: EditorScene, action: FixAction) {
  const { held, said, undo, scenes, design } = editing(structuredClone(source)), { heightStep, fitHeight } = createHeightFit({ studioCtx });
  const refuse = () => { throw new Error('not a comfort fix'); };
  const done = applyFix(action, { scene: () => held.scene, select: id => { held.scene.activeWardrobe = id; }, splitSelectedBay: parts => design.splitBay(parts), thickerShelves: refuse, setConstruction: refuse,
    setSliding: refuse, raiseItem: refuse, setBayWidths: design.setBayWidths, setWallStrip: scenes.setWallStrip, hangDoor: design.hangLeaf,
    comfort: { lowerFittings: design.lowerFittings, toPullDownRail: design.toPullDownRail, setBayFloor: design.setBayFloor, hangAt: y => scenes.setCabinetPose('y', y) },
    fitBetweenWalls: () => scenes.fillSpace(),
    fitHeight: (id, to) => {
      const step = heightStep(held.scene, id, to), fit = step && fitHeight(held.scene, step);
      if (!fit || !fit.ok) return false;
      undo.push(JSON.stringify(held.scene)); held.scene = fit.scene;
      return true;
    } });
  return { done, scene: held.scene, said, undo: undo.length };
}

/** Takes a fix as an agent does: its actions, applied to the design. */
export function asAgent(source: EditorScene, action: FixAction): { readonly scene: EditorScene | null; readonly problems: readonly unknown[] } {
  const actions = fixAsActions(action, source.wardrobes.findIndex(piece => piece.id === action.piece) + 1);
  if (!actions) return { scene: null, problems: ['no action does it'] };
  const change = changeSpec(actions as readonly AgentAction[]);
  if ('problems' in change) return { scene: null, problems: change.problems };
  const built = buildFromSpec(parseDesignSpec(change.spec), 'agent', { offer, onto: structuredClone(source) });
  return built.ok ? { scene: projectToScene(built.project)!, problems: [] } : { scene: null, problems: built.problems };
}
