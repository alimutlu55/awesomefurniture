import { esc } from './editor-format.js';
import { NUMBER_INPUT } from './number-inputs';
import { lengthWithUnit } from './length-unit-state';

const sliding = new WeakSet<HTMLInputElement>();
/** Keep the track stable for the entire gesture; its value always reflects the applied geometry. */
export function syncSizeRange(range: HTMLInputElement, min: string, max: string, value: string, disabled = false) {
  if (!sliding.has(range)) { range.min = min; range.max = max; }
  range.step = '0.1';
  range.value = value;
  range.disabled = disabled || Number(range.max) <= Number(range.min);
}

/** The app's numeric value and slider row. Domain-specific limits are supplied by the caller. */
export function sizeControlMarkup({ label, min, max, hint, hintKey, valueLabelId, inputAttributes = {}, rangeAttributes = {} }: {
  label: string; min: number; max: number; hint?: string | undefined; hintKey?: string; valueLabelId?: string;
  inputAttributes?: Record<string, string>; rangeAttributes?: Record<string, string>;
}) {
  const attrs = (values: Record<string, string>) => Object.entries(values).map(([key, value]) => ` ${key}="${esc(value)}"`).join('');
  const { inputmode = 'decimal', ...numberAttributes } = inputAttributes;
  const note = hint ? `<small class="room-field-hint small-note"${hintKey ? ` data-room-hint="${esc(hintKey)}"` : ''}>${esc(hint)}</small>` : '';
  const value = valueLabelId ? `<b id="${esc(valueLabelId)}"></b>` : '';
  return `<div class="size-control resize-field-control"><label class="size-row"${inputAttributes.id ? ` for="${esc(inputAttributes.id)}"` : ''}>`
    + `<span>${esc(label)}${value}${note}</span><span class="size-field"><input type="number" inputmode="${esc(inputmode)}" min="${min}" max="${max}" step="0.1"`
    + `${attrs(numberAttributes)}><small>cm</small></span></label><input class="size-range" type="range" min="${min}" max="${max}" step="0.1"${attrs(rangeAttributes)}></div>`;
}

/** The edit a slider holds open while a finger is on it (OpenEdit, `editing`). */
export interface SliderEdit { restart(): void; show(): void; keep(): boolean; cancel(): void }

/** Shared preview/commit/cancel lifecycle: an entire slider gesture is one undo step. `finished`: the slider is let go of,
 * its value taken (`commit`) or put back; the edit is kept after it. */
export function bindSizeSlider<Edit extends SliderEdit>({ range, lifetime, history, changes, preview, commit = () => {}, started = () => {}, finished = () => {} }: {
  range: HTMLInputElement; lifetime: { listen(target: EventTarget, event: string, handler: (e: Event) => void): void };
  history: { begin(): Edit }; changes: { together(deed: () => void): void };
  preview(value: number): void; commit?(): void; started?(edit: Edit): void; finished?(): void;
}) {
  let edit: Edit | null = null;
  const start = () => {
    if (edit) return edit;
    edit = history.begin(); sliding.add(range); (globalThis as Record<string, unknown>).__sliding = true; range.toggleAttribute?.('data-smart-guide-active', true); started(edit);
    return edit;
  };
  const finish = (cancel = false) => {
    const ending = edit;
    if (!ending) return;
    edit = null;
    (globalThis as Record<string, unknown>).__sliding = false;
    changes.together(() => {
      if (cancel) ending.cancel(); else commit();
      sliding.delete(range); range.toggleAttribute?.('data-smart-guide-active', false); finished();
      ending.keep();
    });
  };
  lifetime.listen(range, 'pointerdown', () => { start(); });
  lifetime.listen(range, 'input', () => {
    // Read before the start is told: whoever shows the size writes the one it still has into the slider.
    const value = range.valueAsNumber, open = start();
    // Every preview uses the same anchors and fittings. Changing direction or
    // returning to the start must not accumulate fitting or position changes.
    open.restart(); preview(value); open.show();
  });
  lifetime.listen(range, 'change', () => finish());
  lifetime.listen(range, 'pointerup', () => finish());
  lifetime.listen(range, 'blur', () => finish());
  lifetime.listen(range, 'pointercancel', () => finish(true));
  lifetime.listen(range, 'lostpointercapture', () => finish(true));
}

/** Numeric fields with either shared or legacy edit handlers participate in the same guide lifecycle. */
function bindGuideField(input: HTMLInputElement,
  lifetime: { listen(target: EventTarget, event: string, handler: (e: Event) => void): void }, started = () => {}, finished = () => {}) {
  lifetime.listen(input, 'focus', () => { input.toggleAttribute?.('data-smart-guide-active', true); started(); });
  lifetime.listen(input, 'blur', () => { input.toggleAttribute?.('data-smart-guide-active', false); finished(); });
}

/** Numeric entry commits on change; Enter leaves the input and runs the same commit path. */
export function bindSizeNumber({ input, lifetime, commit, started = () => {}, finished = () => {} }: {
  input: HTMLInputElement; lifetime: { listen(target: EventTarget, event: string, handler: (e: Event) => void): void };
  commit(value: number): void; started?(): void; finished?(): void;
}) {
  lifetime.listen(input, 'change', () => commit(input.valueAsNumber));
  bindGuideField(input, lifetime, started, finished);
  lifetime.listen(input, 'keydown', e => { if ((e as KeyboardEvent).key === 'Enter') input.blur(); });
}

export function syncResizeFields(container: ParentNode) {
    for (const control of container.querySelectorAll('.resize-field-control')) {
        const input = control.querySelector<HTMLInputElement>(NUMBER_INPUT)!, range = control.querySelector<HTMLInputElement>('input[type="range"]')!;
        syncSizeRange(range, input.min || '0', input.max || '400', input.value, input.disabled);
        range.setAttribute('aria-label', 'Adjust ' + input.getAttribute('aria-label')!.toLowerCase());
        range.setAttribute('aria-valuetext', lengthWithUnit(Number(input.value)));
    }
}

type SliderPorts = Parameters<typeof bindSizeSlider<SliderEdit>>[0];
/** Wraps number fields that are bound already in the shared value-and-slider layout; one with a slider keeps it. */
export function mountSizeControls({ dom, fields, preview, ...slider }: Omit<SliderPorts, 'range' | 'preview'> & {
  dom: { document: Pick<Document, 'createElement'> }; fields: readonly { input: HTMLInputElement; axis: string }[];
  preview(input: HTMLInputElement, value: number): void;
}) {
  for (const { input, axis } of fields) {
    bindGuideField(input, slider.lifetime);
    let range = input.closest('.resize-field-control')?.querySelector?.<HTMLInputElement>('input[type="range"]');
    if (!range) {
      const label = input.closest('label')!, control = dom.document.createElement('div');
      control.className = 'resize-field-control';
      control.dataset.axis = axis;
      label.classList.add('size-row');
      label.replaceWith(control);
      control.append(label);
      range = dom.document.createElement('input');
      range.type = 'range';
      range.className = 'size-range mobile-resize-range';
      control.append(range);
    }
    bindSizeSlider({ range, ...slider, preview: value => preview(input, value) });
  }
}
