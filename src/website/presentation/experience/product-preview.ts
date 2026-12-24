import { standsInRuns } from '../../../design/domain/furniture/furniture-traits';
import { productStudio, SAMPLES, type ProductView } from '../viewport/product-studio';
import type { ExperiencePorts } from './experience';

export function mountProductPreview(ports: ExperiencePorts, neutral: <T>(fn: () => T) => T) {
  const { dom, lifetime, renderState, resources } = ports;
  const doc = dom.host.ownerDocument, item = doc.createElement('button');
  item.className = 'mi product-open';
  item.type = 'button';
  item.setAttribute('role','menuitem');
  item.setAttribute('aria-haspopup','dialog');
  item.innerHTML = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7h4l2-3h6l2 3h4v13H3z"/><circle cx="12" cy="13" r="4"/></svg><span>Export images &amp; 3D</span>';
  dom.$('#fitchip').before(item);
  const dialog = doc.createElement('dialog');
  dialog.className = 'product-preview';
  dialog.setAttribute('aria-label','Export images & 3D');
  dialog.innerHTML = `<header><strong>Export images &amp; 3D</strong><button type="button" class="product-close">Done</button></header>
    <canvas aria-label="Furniture in studio daylight"></canvas>
    <footer><div role="group" aria-label="Camera">
    <button type="button" data-shot="front">Front</button><button type="button" data-shot="angle">Angle</button><button type="button" data-shot="detail">Detail</button></div>
    <button type="button" class="product-save">Save image</button></footer>
    <div class="product-meta"><small role="status"></small><button type="button" class="product-model">Export GLB</button></div>`;
  dom.$('#app').append(dialog);
  const canvas = dialog.querySelector('canvas')!, save = dialog.querySelector<HTMLButtonElement>('.product-save')!;
  const status = dialog.querySelector('small')!, views = dialog.querySelectorAll<HTMLButtonElement>('[data-shot]');
  const model = dialog.querySelector<HTMLButtonElement>('.product-model')!;
  let studio: ReturnType<typeof productStudio> | undefined, frame: unknown, stamp = 0;
  function cancel() {
    if (frame !== undefined) lifetime.cancelFrame(frame);
    frame = undefined;
  }
  function release() {
    delete resources.scene.userData.productPreview;
    model.disabled = true;
    cancel(); studio?.dispose(); studio = undefined;
    canvas.width = canvas.height = 1;
  }
  function fail() {
    release();
    save.disabled = true;
    status.textContent = 'Preview unavailable. Close and reopen to try again.';
  }
  function step() {
    frame = undefined;
    if (!studio || !dialog.open) return;
    if (stamp !== renderState.buildStamp) return fail();
    try {
      const n = studio.sample();
      if (n < SAMPLES) {
        if (n % 4 === 0) status.textContent = 'Refining light · ' + Math.round(100*n/SAMPLES) + '%';
        frame = lifetime.frame(step);
      } else {
        status.textContent = 'Studio daylight · ' + canvas.width + ' × ' + canvas.height;
        save.disabled = false;
        model.disabled = false;
      }
    } catch { fail(); }
  }
  function shot(view: ProductView) {
    if (!studio) return;
    cancel();
    views.forEach(b => b.setAttribute('aria-pressed',String(b.dataset.shot === view)));
    save.disabled = true;
    model.disabled = true;
    status.textContent = 'Refining light…';
    studio.setView(view);
    frame = lifetime.frame(step);
  }
  function open() {
    ports.closeMenu();
    const scene = ports.scene(), active = scene.wardrobes.find(w => w.id === scene.activeWardrobe) ?? scene.wardrobes[0];
    const groupOf = (id: number) => renderState.wardrobeGroups.find(g => g.userData.wardrobe === id);
    const group = (active && groupOf(active.id)) ?? renderState.wardrobeGroups[0];
    if (!group || dialog.open) return;
    // A unit that stands in runs is pictured with the kitchen it stands in: the other units and what they share.
    const company = active && standsInRuns(active.state)
      ? [...scene.wardrobes.filter(w => w !== active && standsInRuns(w.state)).flatMap(w => groupOf(w.id) ?? []), ...renderState.sharedGroups]
      : [];
    dialog.showModal();
    resources.scene.userData.productPreview = true;
    stamp = renderState.buildStamp;
    canvas.width = 960; canvas.height = 1200;
    try {
      studio = neutral(() => productStudio(resources.R, resources.scene.environment, group, canvas, 0, company));
      shot('front');
    } catch { fail(); }
  }
  lifetime.listen(item,'click',open);
  lifetime.listen(dialog,'keydown', e => e.stopPropagation());
  lifetime.listen(dialog.querySelector('.product-close')!,'click',() => dialog.close());
  lifetime.listen(dialog,'close',release);
  for (const b of views) lifetime.listen(b,'click',() => shot(b.dataset.shot as ProductView));
  lifetime.listen(model,'click',async () => {
    const current = studio;
    if (!current) return;
    model.disabled = true;
    try {
      const { productGLB } = await import('../../../view-3d/presentation/product-glb');
      if (studio !== current) return;
      const blob = await productGLB(current.subject);
      if (studio !== current) return;
      const link = doc.createElement('a');
      link.download = 'FurniDraw.glb';
      const url = URL.createObjectURL(blob);
      link.href = url;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    } catch {
      if (studio === current) status.textContent = '3D export unavailable';
    } finally { if (studio === current) model.disabled = save.disabled; }
  });
  lifetime.listen(save,'click',() => {
    const link = doc.createElement('a');
    link.download = 'FurniDraw.png';
    link.href = canvas.toDataURL('image/png');
    link.click();
  });
  lifetime.cleanup(() => { release(); dialog.remove(); item.remove(); });
  return { open };
}
