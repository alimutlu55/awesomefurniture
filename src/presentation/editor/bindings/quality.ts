import { requireStudioCtx } from '../../../domain/catalog/studio-context';
import type { EditorScene } from '../../../application/projects/editor-scene';
import { pressed } from '../interaction-state.js';
import { createQualityPanel, type QualityPanelPorts } from '../quality-panel';
import { createQualityPeek, type QualityPeekPorts } from '../quality-peek';

export interface QualityToolPorts extends Pick<QualityPanelPorts, 'studioCtx' | 'body' | 'pieces' | 'currency'>, Pick<QualityPeekPorts, 'view' | 'frontMotion'> {
  readonly lifetime: QualityPanelPorts['lifetime'] & QualityPeekPorts['lifetime'];
  /** Whether the person asked for less motion. */
  readonly motion: { readonly matches: boolean };
  readonly model: { readonly scene: EditorScene };
  readonly sceneCommands: { setQuality(ids: readonly number[], level: string): number };
  readonly interactionState: Parameters<typeof pressed>[0];
  readonly rendering: { build(): void };
  readonly inspector: { update(keep?: boolean): void; histUI(): void };
}

/** The Quality tool's panel: a tap on a level puts it on the pieces, in one undo step, and one of their fronts shows itself. */
export function createQualityTool({ studioCtx, body, view, motion, model, sceneCommands, pieces, currency, frontMotion, interactionState, rendering, inspector, lifetime }: QualityToolPorts) {
  requireStudioCtx(studioCtx, 'createQualityTool');
  const peek = createQualityPeek({ studioCtx, frontMotion, view, lifetime, still: () => motion.matches || pressed(interactionState) });
  createQualityPanel({ studioCtx, body, lifetime, window: view.ownerDocument.defaultView, scene: () => model.scene, pieces, currency, take(ids, level) {
    if (!sceneCommands.setQuality(ids, level)) return false;
    peek.show(model.scene.wardrobes.filter(piece => ids.includes(piece.id)));
    rendering.build(); inspector.update(true); inspector.histUI();
    return true;
  } });
}
