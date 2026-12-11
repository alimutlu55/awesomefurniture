import { rememberEndPanels } from '../../domain/kitchen/end-panels';
import { reconcileInstallation } from './installation-reconciliation';
import type {EditorCabinet, EditorScene} from './editor-scene';
import { createEditorState, emptyCabinet } from './editor-state';
import type { CatalogPort } from '../../domain/catalog/catalog-port';
import { kitchenStartingScene } from './build-starter-design';
import type { FurnitureKind } from '../../domain/furniture/furniture';
import { ensureEditorIdentities } from './editor-identities';
import type { BuiltInStudioId } from '../../domain/studio/studio-templates';
import { createSceneCommands } from '../commands/scene-commands';
/** Working model shared by commands and the viewport. Snapshots are detached;
 * replacing one restores every cabinet and the active editing context together. */


/** What a session with nothing in it starts with: one new piece of its first kind (B24: the first the business offers),
 * made as that kind's own creator makes it, in the business's starting room when it names one (B81). The record is typed
 * by the registry's kinds, so a new kind must say how. */
const FIRST_PIECES: Record<FurnitureKind, (catalog: CatalogPort, room?: BuiltInStudioId) => EditorScene | null> = {
    wardrobe: (catalog, room) => {
        const scene: EditorScene = { wardrobes: [{ id: 1, name: 'Wardrobe 1', x: 0, y: 0, z: 0, angle: 0, state: createEditorState(catalog) }], activeWardrobe: 1, nextWardrobeId: 2 };
        // The room is placed as a person places one: its wardrobe wall behind the piece. A room it does not fit leaves it on the floor.
        if (room) createSceneCommands(() => scene, { catalog }).placeStudio(room);
        return scene;
    },
    kitchen: kitchenStartingScene,
};

/** `catalog`: the business's, which a first piece and the spare shown with none are made under (B78). `startingRoom`: the
 * business's (B81), which a session with nothing in it starts in. */
export function createEditorModel(catalog: CatalogPort, initialScene?:EditorScene, newId = () => crypto.randomUUID(), firstKind: FurnitureKind = 'wardrobe',
    startingRoom?: BuiltInStudioId) {
    let scene:EditorScene = initialScene ? structuredClone(initialScene) : FIRST_PIECES[firstKind](catalog, startingRoom) ?? FIRST_PIECES.wardrobe(catalog, startingRoom)!;
    reconcileInstallation(scene);
    rememberEndPanels(scene.wardrobes);
    let spare: EditorCabinet | null = null;
    return {
        get scene() {
            return scene;
        },
        activeCabinet() {
            if (!scene.wardrobes.length) return spare ??= emptyCabinet(catalog);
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
