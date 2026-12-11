import { createProject } from '../../domain/project/project';
import type { StarterDesign } from '../../domain/project/starter-design';
import { DESIGN_SPEC_VERSION } from '../../domain/spec/design-spec';
import { createSceneCommands } from '../commands/scene-commands';
import { buildFromSpec, type SpecOffer } from '../spec/build-from-spec';
import { projectToScene, sceneToProject, startingScene } from './editor-mapper';
import { piecePreset, presetChoice } from '../../domain/furniture/piece-presets';
import type { EditorScene } from './editor-scene';
import type { CatalogPort } from '../../domain/catalog/catalog-port';
import { startingKitchenPreset } from '../../domain/kitchen/kitchen-collections';
import type { BuiltInStudioId } from '../../domain/studio/studio-templates';

/** `offer`: what the business offers (B23), which the wardrobe's spec is held to. `startingRoom`: the business's (B81), which
 * a storage piece's and a kitchen's starter is made in. */
export function buildStarterDesign(starter: StarterDesign, id: string, offer: SpecOffer, startingRoom?: BuiltInStudioId) {
  if (starter.kind === 'wardrobe') {
    const result = buildFromSpec({
      specVersion: DESIGN_SPEC_VERSION, name: 'My wardrobe',
      wardrobes: [{ width: starter.width, shape: starter.shape }],
    }, id, { offer });
    if (!result.ok) return null;
    const built = startingRoom && projectToScene(result.project);
    // In the business's starting room (B81), placed as a person places one; a room it does not fit leaves it as built.
    return built && createSceneCommands(() => built, { catalog: offer.port }).placeStudio(startingRoom)
      ? sceneToProject(result.project, built) : result.project;
  }
  const scene = startingScene(startingRoom);
  if (starter.kind === 'piece') {
    const piece = createSceneCommands(() => scene, { catalog: offer.port }).addCabinet(false, 'regular', undefined, presetChoice(starter.preset));
    return piece ? sceneToProject(createProject(id, 'My ' + (piecePreset(starter.preset)?.name ?? 'piece').toLowerCase()), scene) : null;
  }
  const kitchen = kitchenStartingScene(offer.port, startingRoom);
  return kitchen ? sceneToProject(createProject(id, 'My kitchen'), kitchen) : null;
}

/** How a kitchen starts: the starting room (the business's, B81, else the bedroom) with one unit of the starting preset (a
 * base cabinet), as a starter link or a session that starts with a kitchen makes it. */
export function kitchenStartingScene(catalog: CatalogPort, startingRoom?: BuiltInStudioId): EditorScene | null {
  const scene = startingScene(startingRoom);
  const preset = startingKitchenPreset(catalog);
  return preset !== undefined && createSceneCommands(() => scene, { catalog }).addKitchenUnit(preset) ? scene : null;
}
