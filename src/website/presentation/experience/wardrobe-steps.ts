import { esc } from '../../../kit/presentation/editor-format.js';
import { lengthWithUnit } from '../../../kit/presentation/length-unit-state';
import { fitSummary } from './reveal';
import type { SceneReport } from '../../../spec/application/describe-scene';

const steps = ['Your space', 'Your clothes', 'Your wardrobe'];
const titles = ['Where will it go?', 'What goes inside?', 'Your wardrobe'];
const copy = ['Choose a space and check the wardrobe measurements.', 'Start with an example, then adjust the counts to match what you own.', ''];
const next = ['Next', 'Preview in 3D', 'Open in studio'];

/**
 * Plan my wardrobe: the welcome (`root`) in steps, beside the room as it will be. Until they are closed they have the whole
 * view of the editor (`app`): they stand over it and not in the left bar, which would cut them to its width and makes way
 * for them (left-bar.ts).
 */
export function wardrobeSteps(root: HTMLElement, app: HTMLElement, brand: string, turn: (angle: number) => void) {
  const panels = root.parentElement!;
  const panel = root.ownerDocument.createElement('div');
  panel.className = 'wp-panel';
  panel.innerHTML = `<div class="wp-top"><strong>${esc(brand)}</strong><span>Plan my wardrobe</span>
      <button class="xp-close" aria-label="Close">×</button></div>
    <ol class="wp-progress">${steps.map(s => `<li><i></i>${s}</li>`).join('')}</ol>
    <div class="wp-body" data-sheet-scroll><h1></h1><p class="wp-copy"></p>
      <div class="xp-step wp-result" data-step="review" hidden></div></div>`;
  const body = panel.querySelector<HTMLElement>('.wp-body')!;
  const fields = [...root.querySelectorAll<HTMLElement>('.xp-step,.xp-problem,.xp-foot')];
  for (const field of fields) (field.classList.contains('xp-foot') ? panel : body).append(field);
  const surface = root.ownerDocument.createElement('div');
  surface.className = 'wp-surface';
  surface.dataset.sheetScroll = '';
  surface.innerHTML = '<button aria-label="Rotate left">↶</button><span>Drag to rotate</span><button aria-label="Rotate right">↷</button>';
  surface.querySelectorAll('button').forEach((b,i) => { b.onclick = () => turn(i ? .24 : -.24); });
  let x = 0;
  surface.onpointerdown = e => {
    if ((e.target as Element).closest('button')) return;
    surface.setPointerCapture(e.pointerId); x = e.clientX;
  };
  surface.onpointermove = e => {
    if (!surface.hasPointerCapture(e.pointerId)) return;
    turn((x - e.clientX) * .007); x = e.clientX;
  };
  const oldClass = root.className;
  root.className = 'xp-welcome wp-planner';
  root.setAttribute('aria-label','Plan my wardrobe');
  root.setAttribute('aria-modal','true');
  root.append(panel, surface);
  app.append(root);
  app.classList.add('wardrobe-steps-on');
  return {
    panel,
    render(step: string) {
      const i = step === 'space' ? 0 : step === 'things' ? 1 : 2;
      panel.querySelectorAll('.wp-progress li').forEach((el,k) => {
        el.querySelector('i')!.textContent = k < i ? '✓' : String(k+1);
        el.toggleAttribute('data-done', k < i);
        if (k === i) el.setAttribute('aria-current','step'); else el.removeAttribute('aria-current');
      });
      panel.querySelector('h1')!.textContent = step === 'building' ? 'Planning your wardrobe…' : titles[i]!;
      panel.querySelector('.wp-copy')!.textContent = copy[i]!;
      panel.querySelector('.xp-next')!.textContent = next[i]!;
      panel.querySelector<HTMLButtonElement>('.xp-close')!.disabled = step === 'building';
    },
    summary(report: SceneReport) {
      const fit = fitSummary(report);
      const sizes = report.wardrobes.map(w => [w.width,w.height,w.depth].map(n => lengthWithUnit(n)).join(' × '));
      panel.querySelector('.wp-result')!.innerHTML = `<p>${sizes.map(esc).join('<br>')}</p>
        <div class="wp-fit" ${fit.all ? '' : 'data-short'} role="status"><b>${fit.all ? 'Everything fits' : 'Some items need more space'}</b>
        <span>Space for ${fit.placed} of ${fit.asked} items</span></div>
        <details ${fit.all ? '' : 'open'}><summary>Storage breakdown</summary>
        ${fit.rows.map(r => `<div class="wp-row"><span>${esc(r.possession.label)}</span><b>${Math.min(r.holds,r.asked)} / ${r.asked}</b></div>`).join('')}</details>`;
    },
    reset() {
      body.scrollTop = 0;
      root.setAttribute('aria-label', 'Plan my wardrobe, ' + panel.querySelector('h1')!.textContent);
      root.focus({ preventScroll: true });
    },
    dispose() {
      root.append(...fields);
      panel.remove(); surface.remove();
      root.className = oldClass;
      root.setAttribute('aria-label','New design');
      root.removeAttribute('aria-modal');
      panels.append(root);
      app.classList.remove('wardrobe-steps-on');
    },
  };
}
