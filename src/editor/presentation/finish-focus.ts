import { EdgesGeometry, Group, LineBasicMaterial, LineSegments, Mesh, type Object3D } from 'three';
import type { MountEditorBindingsPorts } from './mount-editor-bindings.ports';
import { enterFinish } from '../../doors/presentation/decor-picker';

type Ports = Pick<MountEditorBindingsPorts, 'dom' | 'renderState' | 'resources' | 'model' | 'lifetime'>;

/** Finish shows which boards it colours with an outline that fades. The view stays the user's own: opening Finish, choosing
 * a part or closing it never moves the camera. The outlines belong to the editor, never to the cabinet or the exported mesh. */
export function bindFinishFocus({dom,renderState,resources,model,lifetime}: Ports) {
  const app = dom.$('#app'), left = dom.$('#left'), root = dom.$('#fins');
  const panel = root?.querySelector<HTMLElement>('.mp');
  if (!panel || !resources.frameHooks) return;
  const lines = new Group();
  const ink = new LineBasicMaterial({ color:0x438abb, transparent:true, depthWrite:false, toneMapped:false });
  const targets = new Map<LineSegments, Object3D>();
  let active: number | undefined, previous = '', age = 0, stamp = -1;
  function clear() {
    for (const edge of targets.keys()) edge.geometry.dispose();
    targets.clear(); lines.clear(); lines.parent?.remove(lines);
  }
  function mark(id: number, part: string) {
    clear();
    function outline(o: Object3D) {
      if (!(o instanceof Mesh) || !o.geometry?.attributes.position || !o.material.visible) return;
      const span = o.userData.kitchenSpan;
      if (span && !o.userData.finishUnits?.includes(id)) return;
      const target = span === 'plinth' ? 'carcass' : span ?? o.material.userData?.finishZone;
      if (part === 'whole' ? !['carcass','fronts','drawers','backing'].includes(target) : target !== part) return;
      const edge = new LineSegments(new EdgesGeometry(o.geometry,28), ink);
      edge.matrixAutoUpdate = false;
      edge.raycast = () => {};
      edge.renderOrder = 4;
      lines.add(edge); targets.set(edge,o);
    }
    const groups: Object3D[] = renderState.wardrobeGroups;
    groups.find(g => g.userData.wardrobe === id)?.traverseVisible(outline);
    resources.scene.getObjectByName('kitchen-runs')?.traverseVisible(outline);
    if (targets.size) resources.scene.add(lines);
    age = 0;
  }
  /** Answers whether the outline is still fading. */
  function frame(_cam: unknown, dt: number) {
    const open = app.classList.contains('props-open') && left.dataset.contextSection === 'fronts';
    if (!open || !model.scene.wardrobes.length) {
      if (active !== undefined) { clear(); active = undefined; previous = ''; }
      return false;
    }
    const id = model.scene.activeWardrobe;
    if (active !== id) {
      active = id; previous = '';
      enterFinish(root);
    }
    const part = panel!.dataset.zone ?? 'carcass', pulse = panel!.dataset.pulse ?? '';
    if (previous !== pulse || stamp !== renderState.buildStamp) {
      previous = pulse; stamp = renderState.buildStamp;
      mark(id,part);
    }
    if (!targets.size) return false;
    age += dt;
    ink.opacity = .44 * Math.min(1,Math.max(0,(1.5-age)/.65));
    if (age >= 1.5) { clear(); return true; }
    for (const [edge,target] of targets) {
      target.updateWorldMatrix(true,false);
      edge.matrix.copy(target.matrixWorld); edge.matrixWorldNeedsUpdate = true;
    }
    return true;
  }
  resources.frameHooks.add(frame);
  lifetime.cleanup(() => { resources.frameHooks.delete(frame); clear(); ink.dispose(); });
}
