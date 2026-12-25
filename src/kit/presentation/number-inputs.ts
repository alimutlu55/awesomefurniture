import { fromCm, lengthUnit, stepIn, toCm } from '../../basics/domain/geometry/length-units';
import { decimalSign, plainNumber } from './figures';
import { onLanguageChange } from './i18n/language';
import { currentLengthUnit, onLengthUnitChange } from './length-unit-state';

/** The number fields of the editor. For the rest of the editor each stays one: `value` reads and writes "1.5", `valueAsNumber`
 * a number, `min`, `max` and `step` its limits. What a person sees and types follows what they chose, and this is the only
 * place a field meets either:
 * - the language: a browser writes a number field's decimal sign its own way, whatever language the page is in, so a field with
 *   decimals is a text field here that shows the language's sign and takes both;
 * - the unit: a field whose label shows a unit (`<small>cm</small>`) works in centimetres for the editor and shows the chosen
 *   one. Fields that take stock measurements in a fixed unit declare that with `data-fixed-unit`. */
const ADOPTED = Symbol('numberInput');
/** The browser's own `value`, `min`, `max` and `step`, under those a field gets here. */
const native = (name: string) => Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, name)!;
interface Adopted { /** Shows the same number again, in the unit and the language that are chosen now. */ show(): void }
type Field = HTMLInputElement & { [ADOPTED]?: Adopted };

/** Every number field, adopted or not. */
export const NUMBER_INPUT = 'input:is([type="number"],[data-number])';

const unitLabel = (input: HTMLInputElement) => {
  const tag = input.parentElement?.querySelector<HTMLElement>('small');
  return tag && /^(cm|mm|in)$/.test(tag.textContent?.trim() ?? '') ? tag : null;
};
const isLengthField = (input: HTMLInputElement) => !input.hasAttribute('data-fixed-unit') && !!unitLabel(input);

/** Makes one number field show the language's sign, and the chosen unit where it holds a length. The text already in it is
 * what the panel wrote: "1.5", in centimetres. */
export function adoptNumberInput(input: HTMLInputElement): void {
  const field = input as Field;
  if (field[ADOPTED] || input.type !== 'number') return;
  const length = isLengthField(input);
  if (!length && input.inputMode !== 'decimal') return;
  const write = (name: string, value: string) => native(name).set!.call(input, value);
  let unit = currentLengthUnit(), step = input.step, min = input.min, max = input.max;
  const ownStep = () => length ? Number(step) || 0.5 : step;
  /** The number in the unit the field shows. */
  const inUnit = (own: string) => !length || own === '' || !Number.isFinite(Number(own)) ? own : String(fromCm(Number(own), unit, true));
  const typed = () => plainNumber(native('value').get!.call(input) as string);
  const type = (shown: string) => write('value', shown.replace('.', decimalSign()));
  const read = () => { const shown = typed(); return !length || shown === '' ? shown : String(toCm(Number(shown), unit)); };
  const apply = () => {
    write('min', inUnit(min)); write('max', inUnit(max)); write('step', length ? stepIn(Number(ownStep()), unit) : step);
    const tag = length ? unitLabel(input) : null; if (tag) tag.textContent = lengthUnit(unit).short;
  };
  const initial = input.value;
  input.type = 'text'; input.inputMode = 'decimal'; input.autocomplete = 'off'; input.dataset.number = '';
  Object.defineProperties(input, {
    value: { configurable: true, get: read, set: (own: string) => type(inUnit(String(own))) },
    valueAsNumber: { configurable: true, get: () => { const own = read(); return own === '' ? NaN : Number(own); },
      set: (own: number) => type(Number.isNaN(own) ? '' : inUnit(String(own))) },
    min: { configurable: true, get: () => min, set: (own: string) => { min = String(own); apply(); } },
    max: { configurable: true, get: () => max, set: (own: string) => { max = String(own); apply(); } },
    step: { configurable: true, get: () => String(ownStep()), set: (own: string) => { step = String(own); apply(); } },
  });
  // What a number field does by itself: it takes no letters, and the arrow keys go one step up or down.
  input.addEventListener('beforeinput', event => { if (event.data && /[^\d.,\s-]/.test(event.data)) event.preventDefault(); });
  input.addEventListener('keydown', event => {
    const way = event.key === 'ArrowUp' ? 1 : event.key === 'ArrowDown' ? -1 : 0;
    if (!way || input.readOnly || input.disabled) return;
    event.preventDefault();
    const by = Number(input.getAttribute('step')) || 1, limit = (name: string, none: number) => { const text = input.getAttribute(name); return text ? Number(text) : none; };
    const next = Math.min(limit('max', Infinity), Math.max(limit('min', -Infinity), Number(typed()) + way * by));
    type(String(Math.round(next * 1000) / 1000));
    for (const name of ['input', 'change']) input.dispatchEvent(new Event(name, { bubbles: true }));
  });
  field[ADOPTED] = { show() { const own = read(); unit = currentLengthUnit(); type(inUnit(own)); apply(); } };
  type(inUnit(initial));
  apply();
}

/** Adopts every number field under `root` now and as panels build more; follows the unit and the language when they change.
 * `register` ties the observer and subscriptions to the editor's lifetime. */
export function bindNumberInputs(root: ParentNode & Node, register: (undo: () => void) => void): void {
  const adopt = (scope: ParentNode) => scope.querySelectorAll<HTMLInputElement>('input[type="number"]').forEach(adoptNumberInput);
  adopt(root);
  const observer = new MutationObserver(records => {
    for (const record of records) record.addedNodes.forEach(node => {
      if (node instanceof HTMLInputElement) adoptNumberInput(node); else if (node instanceof HTMLElement) adopt(node);
    });
  });
  observer.observe(root, { childList: true, subtree: true });
  register(() => observer.disconnect());
  const show = () => root.querySelectorAll<HTMLInputElement>(NUMBER_INPUT).forEach(input => (input as Field)[ADOPTED]?.show());
  register(onLengthUnitChange(show));
  register(onLanguageChange(show));
}
