import { DAY_END, DAY_START, clampHour, litLamp, nextLamp, roomLamp } from '../../../room/domain/lighting/room-light';
import { kelvinToHex } from '../../../room/domain/lighting/colour-temperature';
import { clockTime } from '../../../view-3d/presentation/daylight';
import type { Mood } from './mood-control';
import type { ExperienceDocument, ExperienceLifetime } from './lifetime.ports';

export interface DayDialPorts {
  /** Where its button goes (the top bar's right group). */
  readonly bar: HTMLElement;
  /** The item of the ⋮ menu it goes before, and the menu's button: on phones the bar has no room for its own. */
  readonly menuAnchor: HTMLElement;
  readonly menuButton: HTMLElement;
  closeMenu(): void;
  /** The editor's own element: the dial floats in it, above the toolbar. */
  readonly container: HTMLElement;
  readonly document: ExperienceDocument;
  readonly lifetime: ExperienceLifetime;
  /** The page, for its size changing. */
  readonly view: { addEventListener: ExperienceDocument['addEventListener']; removeEventListener: ExperienceDocument['removeEventListener'] } | null;
  /** The editor's bottom toolbar: the dial sits just above it. */
  toolbar(): HTMLElement | null;
  mood(): Mood;
  /** `commit` false while the sun is dragged: the light follows, nothing is saved or counted until it is let go. */
  change(next: Partial<Mood>, commit?: boolean): void;
  /** The viewer's local time, in hours. */
  now(): number;
}

const MINUTES = (hour: number) => Math.round(hour * 60);
const SUN = 'M12 4V2M12 22v-2M4 12H2M22 12h-2M5.6 5.6 4.2 4.2M19.8 19.8l-1.4-1.4M5.6 18.4l-1.4 1.4M19.8 4.2l-1.4 1.4M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10z';
const MOON = 'M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z';
/** The sun's rays on the knob. */
const RAYS = 'M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8';
const icon = (d: string) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
/** The knob's picture for the hour: the sun high, the sun setting, the moon. */
const knob = (hour: number) => {
  const art = hour >= 20.5 ? `<path d='${MOON}' fill='%23c9d3f0' stroke='%235a6696' stroke-width='1.5'/>`
    : hour >= 18 || hour < 7 ? "<path d='M3 17h18' stroke='%23c46a2c' stroke-width='1.8' stroke-linecap='round'/><path d='M7 17a5 5 0 0 1 10 0z' fill='%23f29a4a' stroke='%23c46a2c' stroke-width='1.5'/>"
    : "<circle cx='12' cy='12' r='4.5' fill='%23f5b83d' stroke='%23e39a1c' stroke-width='1.5'/>"
      + `<path d='${RAYS}' stroke='%23e39a1c' stroke-width='1.6' stroke-linecap='round'/>`;
  return `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E${art}%3C/svg%3E")`;
};

/**
 * The day dial: one slim bar over the view, above the toolbar. Drag the sun through the day (6:00 to 23:00) and the room's
 * light follows live: the sun through the window, the sky, and after sunset the lamps. The bulb changes the room's lamp
 * (automatic, a colour temperature, or off); the dot is the viewer's time now. The sun button in the top bar, on phones the
 * item of the ⋮ menu, opens and closes it and shows the time.
 */
export function createDayDial(ports: DayDialPorts) {
  const { document: doc, lifetime } = ports;
  const button = doc.createElement('button');
  button.type = 'button'; button.className = 'tb xp-mood-button xp-day-button';
  button.title = 'Light';
  ports.bar.prepend(button);
  const item = doc.createElement('button');
  item.type = 'button'; item.className = 'mi xp-light-item'; item.setAttribute('role', 'menuitem');
  ports.menuAnchor.before(item);
  const openers = [button, item];
  for (const opener of openers) opener.setAttribute('aria-expanded', 'false');
  const dial = doc.createElement('div');
  dial.className = 'xp-dial'; dial.hidden = true;
  dial.setAttribute('role', 'group'); dial.setAttribute('aria-label', 'Time of day and room light');
  dial.innerHTML = `<output class="xp-dial-time"></output><div class="xp-dial-track">
      <input type="range" min="${DAY_START * 60}" max="${DAY_END * 60}" step="5" aria-label="Time of day">
      <button type="button" class="xp-dial-now" aria-label="Now" title="Now"></button></div>
    <button type="button" class="xp-dial-bulb"><i aria-hidden="true"></i><b aria-hidden="true"></b></button>`;
  ports.container.append(dial);
  const range = dial.querySelector<HTMLInputElement>('input')!, now = dial.querySelector<HTMLButtonElement>('.xp-dial-now')!;
  const bulb = dial.querySelector<HTMLButtonElement>('.xp-dial-bulb')!, time = dial.querySelector<HTMLOutputElement>('output')!;
  const percent = (hour: number) => (clampHour(hour) - DAY_START) / (DAY_END - DAY_START) * 100;

  function render() {
    const m = ports.mood(), hour = clampHour(m.hour), lamp = roomLamp(m.lamp), lit = litLamp(m.lamp, hour);
    const sky = icon(hour >= 20.5 ? MOON : SUN);
    button.innerHTML = sky + `<span>${clockTime(hour)}</span>`;
    item.innerHTML = sky + `<span data-i18n-sense="in the room">Light</span><b>${clockTime(hour)}</b>`;
    button.setAttribute('aria-label', `Light: ${clockTime(hour)}`);
    if (doc.activeElement !== range) range.value = String(MINUTES(hour));
    range.style.setProperty('--knob', knob(hour));
    range.setAttribute('aria-valuetext', clockTime(hour));
    time.textContent = clockTime(hour);
    const n = clampHour(ports.now());
    now.style.left = percent(n) + '%';
    now.hidden = ports.now() < DAY_START || ports.now() > DAY_END;
    // The bulb in the colour it gives; A when it switches itself.
    bulb.style.setProperty('--bulb', lamp.kelvin ? kelvinToHex(lamp.kelvin) : 'transparent');
    bulb.classList.toggle('off', !lit.dimmer);
    bulb.querySelector('b')!.textContent = lamp.id === 'auto' ? 'A' : lamp.id === 'off' ? '' : String(lamp.kelvin);
    bulb.setAttribute('aria-label', `Room lamp: ${lamp.id === 'auto' ? 'automatic' : lamp.id === 'off' ? 'off' : lamp.kelvin + ' K'}. Tap for the next.`);
  }
  /** Sits just above the toolbar, wherever the layout puts it. The toolbar's name line stands above its own box
   * (toolbar-layout.css), so the top is the highest of the bar and what it holds. */
  function place() {
    const bar = ports.toolbar(), box = ports.container.getBoundingClientRect(), r = bar?.getBoundingClientRect();
    const tops = bar && r?.height ? [r, ...[...(bar.children ?? [])].map(child => child.getBoundingClientRect())].filter(part => part.height > 0).map(part => part.top) : [];
    dial.style.bottom = (tops.length ? Math.max(12, box.bottom - Math.min(...tops) + 10) : 16) + 'px';
  }
  function toggle(show: boolean = dial.hidden === true) {
    dial.hidden = !show;
    for (const opener of openers) opener.setAttribute('aria-expanded', String(show));
    button.classList.toggle('on', show);
    if (show) { place(); render(); }
  }
  const hourOf = () => Number(range.value) / 60;
  lifetime.listen(button, 'click', () => toggle(dial.hidden === true));
  lifetime.listen(item, 'click', () => { ports.closeMenu(); toggle(dial.hidden === true); });
  lifetime.listen(range, 'input', () => { ports.change({ hour: hourOf() }, false); render(); });
  lifetime.listen(range, 'change', () => { ports.change({ hour: hourOf() }, true); render(); });
  lifetime.listen(now, 'click', () => { ports.change({ hour: clampHour(ports.now()) }, true); render(); });
  lifetime.listen(bulb, 'click', () => { ports.change({ lamp: nextLamp(ports.mood().lamp) }, true); render(); });
  lifetime.listen(dial, 'keydown', e => { if ((e as KeyboardEvent).key === 'Escape') { toggle(false); button.focus(); if (doc.activeElement !== button) ports.menuButton.focus(); } });
  if (ports.view) lifetime.listen(ports.view, 'resize', () => { if (!dial.hidden) place(); });
  render();
  return { render, toggle, open: () => !dial.hidden, dispose() { button.remove(); item.remove(); dial.remove(); } };
}
