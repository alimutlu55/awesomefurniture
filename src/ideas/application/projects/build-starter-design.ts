import { roomSpecs, starterLayouts } from './starter-layouts';
import { createProject } from '../../../design/domain/project/project';
import type { StarterDesign } from '../../domain/project/starter-design';
import { DESIGN_SPEC_VERSION } from '../../../spec/domain/design-spec';
import { createSceneCommands } from '../../../layout/application/commands/scene-commands';
import { buildFromSpec } from '../../../spec/application/build-from-spec';
import type { SpecOffer } from '../../../spec/application/spec-offer';
import { createEditorMapper } from '../../../saving/application/editor-mapper';
import { DEFAULT_STARTING_ROOM } from '../../../design/domain/studio/studio-templates';
import { piecePreset, presetChoice } from '../../../furniture/domain/piece-presets';
import { nothingChosen, type EditorScene, startingScene } from '../../../editing/application/projects/editor-scene';
import { startingKitchenPreset } from '../../../furniture/domain/kitchen/kitchen-collections';
import type { BuiltInStudioId } from '../../../design/domain/studio/studio-templates';
import type { DesignSpec } from '../../../spec/domain/design-spec';
import { layoutSet, setFootprint } from '../../../spec/domain/sets/set-layout';
import { setSizes } from '../../../spec/application/build-spec-sets';
import type { StudioContext } from '../../../catalogue/domain/studio-context';
import type { FurnitureKind } from '../../../furniture/domain/furniture';
import { furnitureOffer } from '../../../furniture/domain/furniture-offer';
import { createEditorState } from '../../../furniture/application/projects/editor-state';

/** `offer`: what the business offers (B23), which the wardrobe's spec is held to. `startingRoom`: the business's (B81), which
 * a storage piece's and a kitchen's starter is made in. */
export function buildStarterDesign(starter: StarterDesign, id: string, offer: SpecOffer, startingRoom?: BuiltInStudioId, autoDesign = true) {
  if (starter.kind === 'room') {
    const template = starterLayouts(offer, autoDesign).find(entry => entry.id === starter.room);
    for (const spec of template ? roomSpecs(template) : []) {
      const result = buildFromSpec(spec, id, { offer });
      if (result.ok) return result.project;
    }
    return null;
  }
  if (starter.kind === 'set') return setStarter(starter.set, id, offer, startingRoom);
  if (starter.kind === 'wardrobe') {
    const result = buildFromSpec({
      specVersion: DESIGN_SPEC_VERSION, name: 'My wardrobe',
      wardrobes: [{ width: starter.width, shape: starter.shape }],
    }, id, { offer });
    if (!result.ok) return null;
    const built = startingRoom && createEditorMapper({ studioCtx: offer.studioCtx }).projectToScene(result.project);
    // In the business's starting room (B81), placed as a person places one; a room it does not fit leaves it as built.
    return built && createSceneCommands(() => built, { studioCtx: offer.studioCtx }).placeStudio(startingRoom)
      ? createEditorMapper({ studioCtx: offer.studioCtx }).sceneToProject(result.project, built) : result.project;
  }
  const scene = startingScene(startingRoom);
  if (starter.kind === 'piece') {
    const piece = createSceneCommands(() => scene, { studioCtx: offer.studioCtx }).addCabinet(false, 'regular', undefined, presetChoice(offer.studioCtx, starter.preset));
    return piece ? createEditorMapper({ studioCtx: offer.studioCtx }).sceneToProject(createProject(id, 'My ' + (piecePreset(offer.studioCtx, starter.preset)?.name ?? 'piece').toLowerCase()), scene) : null;
  }
  const kitchen = createFirstPieces({ studioCtx: offer.studioCtx }).kitchen(startingRoom);
  return kitchen ? createEditorMapper({ studioCtx: offer.studioCtx }).sceneToProject(createProject(id, 'My kitchen'), kitchen) : null;
}

/** What a session with nothing in it starts with: one new piece of its first kind (B24: the first the business offers),
 * made as that kind's own creator makes it, in the business's starting room when it names one (B81). The record is typed
 * by the registry's kinds, so a new kind must say how. */
export function createFirstPieces({ studioCtx }: { readonly studioCtx: StudioContext }): Record<FurnitureKind, (room?: BuiltInStudioId) => EditorScene | null> {
  return {
    wardrobe: room => {
      // A business that offers no plain wardrobe but storage pieces starts with the first of them (B81: minimal's dressings).
      const preset = furnitureOffer(studioCtx).firstPreset;
      const scene: EditorScene = { wardrobes: [{ id: 1, name: `${preset?.name ?? 'Wardrobe'} 1`, x: 0, y: 0, z: 0, angle: 0, state: createEditorState(studioCtx, preset?.id), chosen: nothingChosen() }],
        activeWardrobe: 1, nextWardrobeId: 2 };
      // The room is placed as a person places one: its wardrobe wall behind the piece. A room it does not fit leaves it on the floor.
      if (room) createSceneCommands(() => scene, { studioCtx }).placeStudio(room);
      return scene;
    },
    // A kitchen: one unit of the starting preset (a base cabinet) against the wall that furniture stands on in the starting
    // room (the business's, B81, else the bedroom), as a starter link or a session that starts with a kitchen makes it.
    kitchen: room => {
      const scene: EditorScene = { wardrobes: [], activeWardrobe: 0, nextWardrobeId: 1 };
      const preset = startingKitchenPreset(studioCtx), commands = createSceneCommands(() => scene, { studioCtx });
      if (preset === undefined || !commands.addKitchenUnit(preset)) return null;
      commands.placeStudio(room ?? DEFAULT_STARTING_ROOM);
      return scene;
    },
  };
}

/** A furniture set opened on its own: against the back wall of the starting room (the business's, B81) from its left
 * corner, or, where it does not fit there, in a plain room just large enough for it, with room to walk in front. */
function setStarter(setId: string, id: string, offer: SpecOffer, startingRoom?: BuiltInStudioId) {
  const entry = offer.furnitureSets.find(item => item.id === setId);
  if (!entry) return null;
  const spec = (room: DesignSpec['room']): DesignSpec => ({ specVersion: DESIGN_SPEC_VERSION, name: entry.label, room, sets: [{ set: setId, against: 1, from: 0 }] });
  const inRoom = buildFromSpec(spec({ template: startingRoom ?? DEFAULT_STARTING_ROOM }), id, { offer });
  if (inRoom.ok) return inRoom.project;
  const layout = layoutSet(entry.item, setSizes(offer));
  if ('problems' in layout) return null;
  const { width, depth } = setFootprint(layout.pieces), up = (n: number) => Math.ceil(n / 10) * 10;
  const sized = buildFromSpec(spec({ width: Math.max(300, up(width + 60)), depth: Math.max(300, up(depth + 150)) }), id, { offer });
  return sized.ok ? sized.project : null;
}
