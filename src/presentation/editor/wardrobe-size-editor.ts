import { resizeRecovery } from './resize-recovery';
import { createSurfaceShapeEditor } from './surface-shape-editor';
import { createWardrobeSizeBackend, type WardrobeSizeBackendPorts } from './wardrobe-size-backend';
import type { SurfaceShapeEditorPorts } from './surface-shape-editor.ports';
import { furnitureTraits } from '../../domain/furniture/furniture-traits';

export function createWardrobeSizeEditor({ dom, model, sceneCommands, history, listen, callbacks, offer, allowed, studioCtx: known }: Omit<WardrobeSizeBackendPorts, 'rebuild' | 'report'> & {
  dom: ReturnType<typeof import('./editor-dom').createEditorDom>;
  sceneCommands: WardrobeSizeBackendPorts['sceneCommands'] & SurfaceShapeEditorPorts['sceneCommands'];
  offer: import('../../application/spec/build-from-spec').SpecOffer;
  allowed(state: import('../../application/projects/editor-scene').EditorState): boolean;
  listen: SurfaceShapeEditorPorts['listen'];
  callbacks: SurfaceShapeEditorPorts['callbacks'];
}) {
  const backend = createWardrobeSizeBackend({ studioCtx: known, model, sceneCommands, history, rebuild: callbacks.rebuild, report: callbacks.report,
    blocked: (width,bay) => recovery.blocked(width,bay) });
  const drawing = createSurfaceShapeEditor({ studioCtx: offer.studioCtx, document: dom.document as Document, model, sceneCommands, history, listen, callbacks, backend });
  // Put exact dimensions first in the furniture inspector. Room surfaces keep the drawing-first layout.
  const fields = drawing.root.querySelector('.surface-shape-fields')!;
  const hint = drawing.root.querySelector('.surface-shape-hint')!;
  drawing.root.prepend(fields);
  const placement = dom.document.createElement('div');
  placement.className = 'surface-shape-placement';
  drawing.root.querySelector('.surface-shape-stage')!.after(hint,placement);
  const recovery = resizeRecovery(drawing.root, { model, history, listen, callbacks, offer, allowed });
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
