import { resizeRecovery } from './resize-recovery';
import { createSurfaceShapeEditor } from '../../room/presentation/surface-shape-editor';
import { createWardrobeSizeBackend, type WardrobeSizeBackendPorts } from '../../layout/presentation/wardrobe-size-backend';
import type { SurfaceShapeEditorPorts } from '../../room/presentation/surface-shape-editor.ports';
import type { DesignHistory } from '../../editing/application/history/design-edits';
import { furnitureTraits } from '../../design/domain/furniture/furniture-traits';

export function createWardrobeSizeEditor({ dom, model, sceneCommands, history, redraws, changes, listen, callbacks, offer, planInBackground, allowed, studioCtx: known }: Omit<WardrobeSizeBackendPorts, 'report' | 'history'> & {
  history: Pick<DesignHistory, 'begin' | 'replaceWith'>;
  changes: SurfaceShapeEditorPorts['changes'];
  dom: ReturnType<typeof import('../../kit/presentation/editor-dom').createEditorDom>;
  sceneCommands: WardrobeSizeBackendPorts['sceneCommands'] & SurfaceShapeEditorPorts['sceneCommands'];
  offer: import('../../spec/application/spec-offer').SpecOffer;
  planInBackground: import('./background-work.ports').BackgroundWork['planInBackground'];
  allowed(state: import('../../design/domain/wardrobe/editor-design').EditorDesign): boolean;
  listen: SurfaceShapeEditorPorts['listen'];
  callbacks: SurfaceShapeEditorPorts['callbacks'];
}) {
  const backend = createWardrobeSizeBackend({ studioCtx: known, model, sceneCommands, history, redraws, report: callbacks.report,
    blocked: (width,bay) => recovery.blocked(width,bay) });
  const drawing = createSurfaceShapeEditor({ document: dom.document as Document, model, sceneCommands, history, redraws, changes, listen, callbacks, backend });
  // Put exact dimensions first in the furniture inspector. Room surfaces keep the drawing-first layout.
  const fields = drawing.root.querySelector('.surface-shape-fields')!;
  const hint = drawing.root.querySelector('.surface-shape-hint')!;
  drawing.root.prepend(fields);
  const placement = dom.document.createElement('div');
  placement.className = 'surface-shape-placement';
  drawing.root.querySelector('.surface-shape-stage')!.after(hint,placement);
  const recovery = resizeRecovery(drawing.root, { model, history, listen, offer, planInBackground, allowed });
  function render() {
    recovery.check();
    const panel = dom.$('#left');
    if (panel.dataset.roomResize !== undefined || panel.dataset.contextSection !== 'resize'
      || !dom.$('#app').classList.contains('props-open') || !furnitureTraits(model.activeCabinet().state).shaped) return;
    if (!drawing.root.isConnected) dom.$('#wardrobe-size-drawing').append(drawing.root);
    drawing.open({ kind: 'wall', id: 'wardrobe:' + model.activeCabinet().id });
  }
  return { render, view: drawing.view };
}
