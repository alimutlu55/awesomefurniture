import { rememberEndPanels } from '../../../layout/domain/kitchen/end-panels';
import { createInstallationReconciliation } from '../../../layout/application/projects/installation-reconciliation';
import type {EditorCabinet, EditorScene} from './editor-scene';
import { createEditorState, emptyCabinet } from '../../../furniture/application/projects/editor-state';
import { createFirstPieces } from '../../../ideas/application/projects/build-starter-design';
import type { FurnitureKind } from '../../../furniture/domain/furniture';
import { ensureEditorIdentities } from './editor-identities';
import type { BuiltInStudioId } from '../../../design/domain/studio/studio-templates';
import { furnitureOffer } from '../../../furniture/domain/furniture-offer';
import { createProject, type ProjectDocument } from '../../../design/domain/project/project';
import { createEditorMapper } from '../../../saving/application/editor-mapper';
import type { StudioContext } from '../../../catalogue/domain/studio-context';
/** Working model shared by commands and the viewport. Snapshots are detached;
 * replacing one restores every cabinet and the active editing context together. */



/** How a session starts under a business's profile. */
export function createSessionStart({ studioCtx }: { readonly studioCtx: StudioContext }) {
    const { sceneToProject } = createEditorMapper({ studioCtx });
    return {
        /** What a session with nothing in it opens as under a business's starting room (B81), as a document: its room with
         * the first piece in it, untouched (`isUntouchedStart`, guest-work.ts). None without a starting room: an empty
         * project then opens as the empty starting room, which the fresh checks know already. */
        untouched(startingRoom: BuiltInStudioId | undefined): ProjectDocument | undefined {
            if (!startingRoom) return undefined;
            return sceneToProject(createProject('start', 'Untitled design'), createEditorModel(studioCtx, undefined, undefined, furnitureOffer(studioCtx).firstKind, startingRoom).scene);
        },
    };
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
            if (!scene.wardrobes.length) return spare ??= emptyCabinet(createEditorState(studioCtx));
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
