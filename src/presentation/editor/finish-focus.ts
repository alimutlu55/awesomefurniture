import { EdgesGeometry, Group, LineBasicMaterial, LineSegments, Mesh, type Object3D } from 'three';
import type { MountEditorBindingsPorts } from './mount-editor-bindings.ports';
import { enterFinish } from './decor-picker';

type Ports = Pick<MountEditorBindingsPorts, 'dom' | 'camera' | 'cameraState' | 'renderState' | 'resources' | 'model' | 'lifetime'>;

/** Temporary outlines belong to the editor, never to the cabinet or the exported mesh. */
export function bindFinishFocus({dom,camera,cameraState,renderState,resources,model,lifetime}: Ports) {
  const app = dom.$('#app'), left = dom.$('#left'), root = dom.$('#fins');
  const panel = root?.querySelector<HTMLElement>('.mp');
  if (!panel || !resources.frameHooks) return;
  const lines = new Group();
  const ink = new LineBasicMaterial({ color:0x438abb, transparent:true, depthWrite:false, toneMapped:false });
  const targets = new Map<LineSegments, Object3D>();
  let active: number | undefined, previous = '', age = 0, zone = '', stamp = -1;
  let home: ReturnType<typeof camera.camNow> | undefined, height = 0;
  let manual = false, fittedHeight = 0, fittedWidth = 0;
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
  function focus(part: string, close: boolean) {
    fittedHeight = resources.cv.clientHeight; fittedWidth = resources.cv.clientWidth;
    const w = model.activeCabinet(), {h,d} = w.state;
    const top = part === 'worktop' || part === 'backsplash', front = part === 'fronts';
    const az = w.angle * Math.PI/180, angle = front ? .08 : .19;
    const y = (w.y ?? 0) + (top ? h : h/2);
    const goal = camera.fittedCamera(angle,top ? .56 : .075,close ? 1.01 : 1.09,{x:w.x,z:w.z,y,w:w.state.w,h:top ? Math.min(h,50) : h,d});
    goal.az += az;
    cameraState.vsT = camera.baseShift(goal);
    cameraState.vzT = 1;
    camera.cameraFlyTo(goal,true);
    manual = false;
  }
  function userView() { if (home) manual = true; }
  lifetime.listen(resources.cv,'pointerdown',userView);
  lifetime.listen(resources.cv,'wheel',userView);
  function frame(_cam: unknown, dt: number) {
    const open = app.classList.contains('props-open') && left.dataset.contextSection === 'fronts';
    if (!open || !model.scene.wardrobes.length) {
      if (home) {
        clear();
        if (!manual && !app.classList.contains('props-open') && active === model.scene.activeWardrobe && !app.classList.contains('inspecting')) {
          camera.cameraFlyTo({...home,dist:home.dist * (resources.cv.clientHeight || height)/height},true);
        }
        active = home = undefined; previous = zone = '';
      }
      return;
    }
    const id = model.scene.activeWardrobe;
    if (active !== id) {
      active = id; previous = zone = '';
      home = camera.camNow(); height = resources.cv.clientHeight || 1;
      enterFinish(root);
    }
    const part = panel!.dataset.zone ?? 'carcass', pulse = panel!.dataset.pulse ?? '';
    // Mobile sheets resize the canvas during their opening transition.
    const resized = fittedHeight !== resources.cv.clientHeight || fittedWidth !== resources.cv.clientWidth;
    if (previous !== pulse || (resized && !manual)) focus(part, zone === part && previous !== pulse);
    if (previous !== pulse || stamp !== renderState.buildStamp) {
      previous = pulse; zone = part; stamp = renderState.buildStamp;
      mark(id,part);
    }
    if (!targets.size) return;
    age += dt;
    ink.opacity = .44 * Math.min(1,Math.max(0,(1.5-age)/.65));
    if (age >= 1.5) { clear(); return; }
    for (const [edge,target] of targets) {
      target.updateWorldMatrix(true,false);
      edge.matrix.copy(target.matrixWorld); edge.matrixWorldNeedsUpdate = true;
    }
  }
  resources.frameHooks.add(frame);
  lifetime.cleanup(() => { resources.frameHooks.delete(frame); clear(); ink.dispose(); });
}
