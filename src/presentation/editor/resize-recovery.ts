import { createWardrobeGeometry } from '../../domain/geometry/wardrobe-geometry';
import { esc, zoneColor, zoneText } from './editor-format';
import { previewRefit } from '../../application/commands/preview-refit';
import { createSceneDescriber } from '../../application/spec/describe-scene';
import type { SpecOffer } from '../../application/spec/build-from-spec';
import { generateDesignedLayouts } from '../../domain/planner/wardrobe-composer';
import { isRegularShape } from '../../domain/wardrobe/shape/wardrobe-shape';
import { furnitureModule } from '../../domain/furniture/furniture';
import type { EditorScene, EditorState } from '../../application/projects/editor-scene';
import type { WardrobeSizeBackendPorts } from './wardrobe-size-backend';
import type { SurfaceShapeEditorPorts } from './surface-shape-editor.ports';
import { fitSummary } from '../experience/reveal';
import { lengthWithUnit } from './length-unit-state';
import { planInBackground } from './planner-worker-client';
import type { StudioContext } from '../../domain/catalog/studio-context';

interface RecoveryPorts extends Pick<WardrobeSizeBackendPorts,'model'|'history'>, Pick<SurfaceShapeEditorPorts,'listen'|'callbacks'> {
  offer: SpecOffer;
  allowed(state: EditorState): boolean;
}

function capacity(studioCtx: StudioContext, scene: EditorScene) {
  const { describeScene } = createSceneDescriber({ studioCtx });
  const index = scene.wardrobes.findIndex(w => w.id === scene.activeWardrobe);
  return fitSummary({ wardrobes: [describeScene(scene).wardrobes[index]!] });
}

function diagram(studioCtx: StudioContext, state: EditorState) {
  const geometry = createWardrobeGeometry(studioCtx, () => state);
  const height = geometry.ih();
  return geometry.widths().map((width,i) => {
    const zones = geometry.computeLayout(i).map((box,j) => {
      const item = state.secs[i]![j]!;
      const position = `left:${100*box.x0/width}%;bottom:${100*box.relY0/height}%;width:${100*box.w/width}%;height:${100*box.h/height}%`;
      return `<i title="${esc(zoneText(item))}" style="${position};background:${zoneColor(item)}"></i>`;
    });
    return `<span style="flex:${width}">${zones.join('')}</span>`;
  }).join('');
}

/** A refused width stays visible beside the drawing. Only Apply can replace
 * the interior, and only while this is still the exact scene that was planned. */
export function resizeRecovery(root: HTMLElement, { model, history, callbacks, listen, offer, allowed }: RecoveryPorts) {
  const panel = root.ownerDocument.createElement('div');
  panel.className = 'resize-recovery';
  panel.hidden = true;
  panel.innerHTML = '<p role="status"></p><div class="refit-choices"><button type="button" class="refit-action"></button><button type="button" class="refit-cancel">Keep current</button></div>';
  const plan = root.ownerDocument.createElement('div');
  plan.className = 'refit-preview';
  panel.prepend(plan);
  root.querySelector('.surface-shape-fields')!.before(panel);
  const text = panel.querySelector('p')!, action = panel.querySelector('button')!;
  let source = '', requested = 0, proposal: EditorScene | null = null, version = 0;
  function reset() {
    version++;
    source = '';
    proposal = null;
    panel.hidden = true;
    plan.replaceChildren();
  }
  function check() { if (source && source !== model.snapshot()) reset(); }
  listen(root, 'input',reset);
  listen(panel.querySelector('.refit-cancel')!, 'click',reset);
  listen(action, 'click', async () => {
    check();
    if (!source) return;
    if (proposal) {
      history.checkpoint(source);
      model.restore(JSON.stringify(proposal));
      reset();
      callbacks.refresh();
      return;
    }
    const token = ++version;
    action.disabled = true;
    action.textContent = 'Planning…';
    const candidate = await previewRefit(model.scene, requested, offer,
      async cfg => (await planInBackground(cfg, offer.studioCtx.source)) ?? generateDesignedLayouts(offer.studioCtx, cfg)).catch(() => null);
    check();
    if (!source || token !== version) return;
    action.disabled = false;
    if (!candidate) {
      text.textContent = 'Try a wider size or move a divider.';
      action.hidden = true;
      return;
    }
    proposal = candidate;
    const before = capacity(offer.studioCtx, model.scene), after = capacity(offer.studioCtx, candidate);
    const piece = candidate.wardrobes.find(c => c.id === candidate.activeWardrobe)!;
    const line = (value: string) => {
      const row = root.ownerDocument.createElement('span');
      row.textContent = value;
      return row;
    };
    text.replaceChildren(line(lengthWithUnit(model.activeCabinet().state.w) + ' → ' + lengthWithUnit(requested)),
      line(`${after.placed} of ${after.asked} items fit`), line('Previously ' + before.placed),
      ...after.short.map(r => line(`${r.possession.label} −${r.asked - r.holds}`)));
    plan.innerHTML = diagram(offer.studioCtx, piece.state);
    action.textContent = 'Apply new layout';
    panel.scrollIntoView({block:'center'});
  });
  function blocked(width: number, bay?: number) {
    reset();
    const state = model.activeCabinet().state;
    if (!Number.isFinite(width) || width <= 0) return;
    source = model.snapshot();
    requested = width;
    panel.hidden = false;
    text.textContent = bay === undefined ? `Cannot resize to ${lengthWithUnit(width)} here.`
      : `Section ${bay + 1} needs more room.`;
    action.hidden = !(width < state.w && allowed(state) && furnitureModule(state).autoDesign && isRegularShape(state.shape)
      && state.profile.engaged && (state.dividers.length || state.secs.some(s => s.length)));
    action.disabled = false;
    action.textContent = 'Preview at ' + lengthWithUnit(width);
    panel.scrollIntoView({block:'center'});
  }
  return { check, blocked };
}
