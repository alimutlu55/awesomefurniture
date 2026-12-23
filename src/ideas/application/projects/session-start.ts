import { rememberEndPanels } from '../../../layout/domain/kitchen/end-panels';
import { createInstallationReconciliation } from '../../../layout/application/projects/installation-reconciliation';
import type { EditorScene } from '../../../editing/application/projects/editor-scene';
import { createSceneModel, type EditorModel } from '../../../editing/application/projects/editor-model';
import { createEditorState, emptyCabinet } from '../../../furniture/application/projects/editor-state';
import { createFirstPieces } from './build-starter-design';
import type { FurnitureKind } from '../../../furniture/domain/furniture';
import type { BuiltInStudioId } from '../../../design/domain/studio/studio-templates';
import { furnitureOffer } from '../../../furniture/domain/furniture-offer';
import { createProject, type ProjectDocument } from '../../../design/domain/project/project';
import { createEditorMapper } from '../../../saving/application/editor-mapper';
import type { StudioContext } from '../../../catalogue/domain/studio-context';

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

/** The working model of a session: the design it opens, or a room with a first piece in it.
 * `studioCtx`: the business's, which a first piece and the spare shown with none are made under (B78). `startingRoom`: the
 * business's (B81), which a session with nothing in it starts in. */
export function createEditorModel(studioCtx: StudioContext, initialScene?: EditorScene, newId = () => crypto.randomUUID(), firstKind: FurnitureKind = 'wardrobe',
    startingRoom?: BuiltInStudioId): EditorModel {
    const { reconcileInstallation } = createInstallationReconciliation({ studioCtx });
    const firstPieces = createFirstPieces({ studioCtx });
    const scene = initialScene ? structuredClone(initialScene) : firstPieces[firstKind](startingRoom) ?? firstPieces.wardrobe(startingRoom)!;
    reconcileInstallation(scene);
    rememberEndPanels(studioCtx, scene.wardrobes);
    return createSceneModel(scene, { spare: () => emptyCabinet(createEditorState(studioCtx)), newId });
}
