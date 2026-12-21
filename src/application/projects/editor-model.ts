import { rememberEndPanels } from '../../domain/kitchen/end-panels';
import { createInstallationReconciliation } from './installation-reconciliation';
import type {EditorCabinet, EditorScene} from './editor-scene';
import { createEditorState, createEmptyCabinet } from './editor-state';
import { createKitchenStartingScene } from './build-starter-design';
import type { FurnitureKind } from '../../domain/furniture/furniture';
import { ensureEditorIdentities } from './editor-identities';
import type { BuiltInStudioId } from '../../domain/studio/studio-templates';
import { createSceneCommands } from '../commands/scene-commands';
import { furnitureOffer } from '../../domain/furniture/furniture-offer';
import { createProject, type ProjectDocument } from '../../domain/project/project';
import { createEditorMapper } from './editor-mapper';
import type { StudioContext } from '../../domain/catalog/studio-context';
/** Working model shared by commands and the viewport. Snapshots are detached;
 * replacing one restores every cabinet and the active editing context together. */


/** What a session with nothing in it starts with: one new piece of its first kind (B24: the first the business offers),
 * made as that kind's own creator makes it, in the business's starting room when it names one (B81). The record is typed
 * by the registry's kinds, so a new kind must say how. */
function createFirstPieces({ studioCtx }: { readonly studioCtx: StudioContext }): Record<FurnitureKind, (room?: BuiltInStudioId) => EditorScene | null> {
    return {
    wardrobe: room => {
        // A business that offers no plain wardrobe but storage pieces starts with the first of them (B81: minimal's dressings).
        const preset = furnitureOffer(studioCtx).firstPreset;
        const scene: EditorScene = { wardrobes: [{ id: 1, name: `${preset?.name ?? 'Wardrobe'} 1`, x: 0, y: 0, z: 0, angle: 0, state: createEditorState(studioCtx, preset?.id) }],
            activeWardrobe: 1, nextWardrobeId: 2 };
        // The room is placed as a person places one: its wardrobe wall behind the piece. A room it does not fit leaves it on the floor.
        if (room) createSceneCommands(() => scene, { studioCtx }).placeStudio(room);
        return scene;
    },
    kitchen: room => createKitchenStartingScene(studioCtx, room),
    };
}

/** What a session with nothing in it opens as under a business's starting room (B81), as a document: its room with the
 * first piece in it, untouched (`isUntouchedStart`, guest-work.ts). None without a starting room: an empty project then
 * opens as the empty starting room, which the fresh checks know already. */
export function createUntouchedStart(studioCtx: StudioContext, startingRoom: BuiltInStudioId | undefined): ProjectDocument | undefined {
    const { sceneToProject } = createEditorMapper({ studioCtx });
    if (!startingRoom) return undefined;
    return sceneToProject(createProject('start', 'Untitled design'), createEditorModel(studioCtx, undefined, undefined, furnitureOffer(studioCtx).firstKind, startingRoom).scene);
}

/** `studioCtx`: the business's, which a first piece and the spare shown with none are made under (B78). `startingRoom`: the
 * business's (B81), which a session with nothing in it starts in. */
export function createEditorModel(studioCtx: StudioContext, initialScene?:EditorScene, newId = () => crypto.randomUUID(), firstKind: FurnitureKind = 'wardrobe',
    startingRoom?: BuiltInStudioId) {
    const { reconcileInstallation } = createInstallationReconciliation({ studioCtx });
    const firstPieces = createFirstPieces({ studioCtx });
    let scene:EditorScene = initialScene ? structuredClone(initialScene) : firstPieces[firstKind](startingRoom) ?? firstPieces.wardrobe(startingRoom)!;
    reconcileInstallation(scene);
    rememberEndPanels(studioCtx, scene.wardrobes);
    let spare: EditorCabinet | null = null;
    return {
        get scene() {
            return scene;
        },
        activeCabinet() {
            if (!scene.wardrobes.length) return spare ??= createEmptyCabinet(studioCtx);
            const cabinet=scene.wardrobes.find(w => w.id === scene.activeWardrobe);
            if(!cabinet)throw new Error('Active wardrobe is missing.');
            return cabinet;
        },
        select(id:number) {
            if (!scene.wardrobes.some(w => w.id === id)) {
                return false;
            }
            scene.activeWardrobe = id;
            return true;
        },
        snapshot() {
            ensureEditorIdentities(scene.wardrobes, newId);
            return JSON.stringify(scene);
        },
        restore(raw:string) {
            const next:EditorScene = JSON.parse(raw);
            if (next.wardrobes.length && !next.wardrobes.some(w => w.id === next.activeWardrobe)) {
                throw new Error('Active wardrobe is missing.');
            }
            scene = next;
        },
    };
}
