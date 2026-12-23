import { chooseInside, type ChosenInside, type EditorCabinet, type EditorScene } from './editor-scene';
import { ensureEditorIdentities } from './editor-identities';

/** Working model shared by commands and the viewport. Snapshots are detached;
 * replacing one restores every cabinet and the active editing context together. */
export interface EditorModel {
    readonly scene: EditorScene;
    /** The piece being worked on; with none in the design, a spare one, so what is shown always has a piece to show. */
    activeCabinet(): EditorCabinet;
    select(id: number): boolean;
    /** Chooses inside the piece being worked on. */
    choose(change: Partial<ChosenInside>): void;
    snapshot(): string;
    restore(raw: string): void;
}

/** The model over a scene that is ready to be worked on. `spare` makes the piece shown while there is none. */
export function createSceneModel(initialScene: EditorScene, { spare: makeSpare, newId }: { readonly spare: () => EditorCabinet; readonly newId: () => string }): EditorModel {
    let scene = initialScene;
    let spare: EditorCabinet | null = null;
    return {
        get scene() {
            return scene;
        },
        activeCabinet() {
            if (!scene.wardrobes.length) return spare ??= makeSpare();
            const cabinet = scene.wardrobes.find(w => w.id === scene.activeWardrobe);
            if (!cabinet) throw new Error('Active wardrobe is missing.');
            return cabinet;
        },
        select(id: number) {
            if (!scene.wardrobes.some(w => w.id === id)) {
                return false;
            }
            scene.activeWardrobe = id;
            return true;
        },
        choose(change) { chooseInside(this.activeCabinet(), change); },
        snapshot() {
            ensureEditorIdentities(scene.wardrobes, newId);
            return JSON.stringify(scene);
        },
        restore(raw: string) {
            const next: EditorScene = JSON.parse(raw);
            if (next.wardrobes.length && !next.wardrobes.some(w => w.id === next.activeWardrobe)) {
                throw new Error('Active wardrobe is missing.');
            }
            scene = next;
        },
    };
}
