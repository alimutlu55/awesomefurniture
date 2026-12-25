import type { Space } from './spaces';
import type { WardrobeReport } from '../../../spec/application/describe-scene';
import { adoptNumberInput } from '../../../kit/presentation/number-inputs';

type Size = Pick<WardrobeReport, 'width' | 'height' | 'depth'>;
const axes = ['width', 'height', 'depth'] as const;

/** Start with the actual preview dimensions, including wall fills and ceiling cuts.
 * Only explicit edits override the template, so the other axes still follow the room. */
export function welcomeSize(root: HTMLElement) {
  let original: readonly Size[] = [];
  function show(sizes: readonly Size[]) {
    original = sizes;
    root.innerHTML = sizes.map((size, i) => `<fieldset><legend><b>Wardrobe</b>${sizes.length > 1 ? ' ' + (i + 1) : ''} · <span>Sample size</span></legend>
      ${axes.map(axis => `<label>${axis[0]!.toUpperCase()+axis.slice(1)}
        <span><input type="number" step="0.1" inputmode="decimal" data-axis="${axis}" value="${size[axis]}"><small>cm</small></span></label>`).join('')}</fieldset>`).join('');
    root.querySelectorAll('input').forEach(adoptNumberInput);
  }
  function read(space: Space) {
    const groups = root.querySelectorAll('fieldset');
    let valid = original.length === space.wardrobes.length;
    const wardrobes = space.wardrobes.map((w, i) => {
      const group = groups[i], start = original[i];
      if (!group || !start) return w;
      const changes: Partial<Record<typeof axes[number], number>> = {};
      for (const axis of axes) {
        const input = group.querySelector<HTMLInputElement>(`[data-axis="${axis}"]`)!;
        if (!input.hasAttribute('data-edited')) continue;
        const value = Number(input.value);
        if (!Number.isFinite(value) || value <= 0) valid = false;
        else if (Math.abs(value - start[axis]) > .01) changes[axis] = value;
      }
      group.querySelector('legend span')!.textContent = Object.keys(changes).length ? 'Custom size' : 'Sample size';
      return { ...w, ...changes };
    });
    return valid ? { ...space, wardrobes } : null;
  }
  // The roof or adjacent run can change untouched dimensions after an edit.
  function sync(sizes: readonly Size[]) {
    root.querySelectorAll('fieldset').forEach((group,i) => {
      const current = sizes[i];
      if (!current) return;
      for (const axis of axes) {
        const input = group.querySelector<HTMLInputElement>(`[data-axis="${axis}"]`)!;
        if (!input.hasAttribute('data-edited')) input.value = String(current[axis]);
      }
    });
  }
  // Keep each space's last valid measurements while trying other templates.
  function restore(space: Space) {
    root.querySelectorAll('fieldset').forEach((group,i) => {
      for (const axis of axes) {
        const value = space.wardrobes[i]?.[axis];
        if (value === undefined || value === original[i]?.[axis]) continue;
        const input = group.querySelector<HTMLInputElement>(`[data-axis="${axis}"]`)!;
        input.value = String(value);
        input.dataset.edited = '';
      }
    });
  }
  return { show, read, sync, restore };
}
