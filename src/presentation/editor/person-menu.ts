import { PERSON_HEIGHT } from '../../domain/ergonomics/working-heights';
import { DEFAULT_REACH, MAX_REACH, MIN_REACH } from '../../domain/wardrobe/max-reach';
import { lengthWithUnit, onLengthUnitChange } from './length-unit-state';

interface Ports {
  dom: { $(selector: string): HTMLElement; document: { createElement(tag: 'div'): HTMLElement } };
  lifetime: { listen(target: EventTarget, event: string, handler: (e: Event) => void): void; cleanup(callback: () => void): void };
  /** The project's own figures (cm), each undefined where it is not set. */
  current(): { readonly personHeight?: number | undefined; readonly maxReach?: number | undefined };
  /** The top of the worktop a new kitchen gets for a person that tall (cm). */
  worktopFor(person: number): number;
  setHeight(value: number | null): void;
  setReach(value: number | null): void;
}
interface Measure { icon: string; name: string; field: string; use: string; least: number; most: number; start: number; current(): number | undefined; set(value: number | null): void }

/** The person the home is for, in the editor menu (the three dots), each one figure for the whole project with a switch.
 * "Your height": new kitchens, desks and benches start at heights that suit it, and it sets the reach; the line under it
 * says what it comes to. "Max reach", the finer control: the highest a person comfortably reaches, which every wardrobe and
 * cabinet follows. Off, the editor uses the usual heights. The fields are length fields: they show the chosen unit. */
export function bindPersonMenu({ dom, lifetime, current, worktopFor, setHeight, setReach }: Ports) {
  const menu = dom.$('#menu'), group = menu.querySelector('[data-menu-group="preferences"]') ?? menu;
  const measure = ({ icon, name, field, use, least, most, start, current, set }: Measure) => {
    const row = dom.document.createElement('div');
    row.className = 'mi reach-menu-row'; row.setAttribute('role', 'group'); row.setAttribute('aria-label', name);
    row.innerHTML = `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="${icon}"/></svg><span>${name}</span>`
      + `<label class="reach-field"><input type="number" min="${least}" max="${most}" step="1" aria-label="${field}"><small>cm</small></label>`
      + `<button type="button" class="reach-switch" role="switch" aria-label="${use}"><i></i></button>`;
    group.append(row);
    const input = row.querySelector('input')!, toggle = row.querySelector<HTMLButtonElement>('.reach-switch')!;
    const show = () => {
      const value = current();
      toggle.setAttribute('aria-checked', String(value !== undefined));
      input.disabled = value === undefined;
      row.classList.toggle('is-off', value === undefined);
      if (document.activeElement !== input) input.value = String(value ?? start);
    };
    // Switching on starts at the usual figure; off clears it everywhere. The menu stays open to see the effect.
    lifetime.listen(toggle, 'click', e => { e.stopPropagation(); set(current() === undefined ? start : null); sync(); });
    const commit = () => { if (current() !== undefined && Number.isFinite(input.valueAsNumber)) set(input.valueAsNumber); sync(); };
    lifetime.listen(input, 'change', commit);
    lifetime.listen(input, 'keydown', e => {
      const key = (e as KeyboardEvent).key;
      if (key === 'Enter') { commit(); input.blur(); } else if (key === 'Escape') { e.stopPropagation(); sync(); input.blur(); }
    });
    lifetime.listen(row, 'click', e => e.stopPropagation());
    return { row, show, focus: () => { (input.disabled ? toggle : input).focus(); } };
  };
  const height = measure({ icon: 'M12 7a2 2 0 1 0 0-4 2 2 0 0 0 0 4M9 21v-6H7.5V11a2 2 0 0 1 2-2h5a2 2 0 0 1 2 2v4H15v6M20 3v18M18.5 3h3M18.5 21h3', name: 'Your height', field: 'Your height',
    use: 'Use heights that suit you in this project', least: PERSON_HEIGHT.least, most: PERSON_HEIGHT.most, start: PERSON_HEIGHT.usual, current: () => current().personHeight, set: setHeight });
  const reach = measure({ icon: 'M12 21V4M8 8l4-4 4 4M6 21h12', name: 'Max reach', field: 'Max reach height',
    use: 'Use a max reach for this project', least: MIN_REACH, most: MAX_REACH, start: DEFAULT_REACH, current: () => current().maxReach, set: setReach });
  const note = height.row.ownerDocument.createElement('small');
  note.className = 'reach-note'; note.setAttribute('aria-live', 'polite');
  height.row.append(note);
  // Each changes the other's figure: both are shown again after either.
  function sync() {
    const { personHeight, maxReach = DEFAULT_REACH } = current();
    height.show(); reach.show();
    note.textContent = personHeight === undefined ? 'For worktop, desk and shelf heights'
      : `Worktop ${lengthWithUnit(worktopFor(personHeight))}, highest shelf ${lengthWithUnit(maxReach)}`;
  }
  sync();
  lifetime.cleanup(onLengthUnitChange(sync));
  // Undo, redo and a loaded project change them behind the menu's back: show the truth each time the menu opens.
  const watch = new MutationObserver(sync);
  watch.observe(menu, { attributes: true, attributeFilter: ['hidden', 'class'] });
  lifetime.cleanup(() => { watch.disconnect(); height.row.remove(); reach.row.remove(); });
  /** Opens the menu at the person's height, ready to be typed or switched on: from what is worked out for them elsewhere. */
  function show() {
    if (menu.hidden) dom.$('#menu-btn').click();
    height.row.scrollIntoView({ block: 'center' });
    height.focus();
  }
  return { sync, show };
}
