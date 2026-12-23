import type { SceneLook } from '../../../view-3d/presentation/scene-looks';
import type { ExperienceDocument, ExperienceLifetime } from './lifetime.ports';
import { mountMobileSheet } from '../../../kit/presentation/mobile-sheet.js';

/** How the scene is drawn and lit, for this viewer: the look, the hour on the day dial (day-dial.ts), the room's lamp
 * (room-light.ts ROOM_LAMPS), sounds, and the workshop's take-apart and flat elevation. */
export interface Mood { look: SceneLook; hour: number; lamp: string; sounds: boolean; apart: number; flat: boolean }

export interface MoodControlPorts {
  /** The menu item the panel opens from goes before this element (the editor's ⋮ menu). */
  readonly menuAnchor: HTMLElement;
  /** The editor's own element: the panel belongs to it, as the menu does, whatever the screen width. */
  readonly container: HTMLElement;
  readonly document: ExperienceDocument;
  readonly lifetime: ExperienceLifetime;
  /** Matches while panels are docked beside the view (desktop). */
  readonly docked: { readonly matches: boolean };
  mood(): Mood;
  change(next: Partial<Mood>): void;
  drawings?: (() => void) | undefined;
  closeMenu(): void;
}

const LOOKS: readonly { id: SceneLook; name: string; hint: string }[] = [
  { id: 'living', name: 'Living', hint: 'As it will look at home' },
  { id: 'maquette', name: 'Maquette', hint: 'A white card model' },
  { id: 'workshop', name: 'Workshop', hint: 'Blueprint and parts' },
];
const BLUEPRINT = 'M4 4h16v16H4zM4 9h16M9 9v11M13 13h4M13 16h4';
const MAQUETTE = 'M12 3 4 7.5v9L12 21l8-4.5v-9zM4 7.5 12 12l8-4.5M12 12v9';
const svg = (d: string) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;

/** The scene's look (living, maquette, workshop), the workshop's tools and Sounds: a panel opened from the ⋮ menu. The
 * light has its own control, the day dial. */
export function createMoodControl(ports: MoodControlPorts) {
  const { document: doc, lifetime } = ports;
  const item = doc.createElement('button');
  item.type = 'button'; item.className = 'mi'; item.setAttribute('role', 'menuitem'); item.setAttribute('aria-haspopup', 'dialog');
  ports.menuAnchor.before(item);
  const panel = doc.createElement('div');
  panel.className = 'dd r xp-mood';
  panel.hidden = true;
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', 'Look');
  panel.innerHTML = `<section><h2>Look</h2><div class="xp-looks" role="radiogroup" aria-label="Look">${LOOKS.map(l => `<button type="button" role="radio" data-look="${l.id}">
      <i class="xp-swatch look-${l.id}" aria-hidden="true"></i><b>${l.name}</b><small>${l.hint}</small></button>`).join('')}</div></section>
    <section class="xp-workshop-tools"><h2>Workshop</h2>
      <label class="xp-apart"><span>Take apart</span><input type="range" min="0" max="100" value="0" aria-label="Take the wardrobe apart"></label>
      <label class="xp-switch"><input type="checkbox" class="xp-flat"><span>Flat front elevation</span></label>
      ${ports.drawings ? `<button type="button" class="xp-drawings">${svg(BLUEPRINT)}Open shop drawings</button>` : ''}</section>
    <footer><label class="xp-switch"><input type="checkbox" class="xp-sounds"><span>Sounds</span></label></footer>`;
  ports.container.append(panel);
  // The same dropdown as the menu: on phones it closes with its handle, a pull down or a tap.
  mountMobileSheet({ document: doc, lifetime, panel, name: 'Look', close: () => toggle(false), docked: ports.docked });
  const $ = <T extends Element = HTMLElement>(s: string) => panel.querySelector(s) as T;

  function render() {
    const m = ports.mood(), look = LOOKS.find(l => l.id === m.look) ?? LOOKS[0]!;
    item.innerHTML = svg(m.look === 'workshop' ? BLUEPRINT : MAQUETTE) + `<span>Look: ${look.name}</span>`;
    for (const b of panel.querySelectorAll<HTMLElement>('[data-look]')) b.setAttribute('aria-checked', String(b.dataset.look === m.look));
    panel.dataset.shows = m.look;
    $<HTMLInputElement>('.xp-apart input').value = String(Math.round(m.apart * 100));
    $<HTMLInputElement>('.xp-flat').checked = m.flat;
    $<HTMLInputElement>('.xp-sounds').checked = m.sounds;
  }
  function toggle(show: boolean = panel.hidden === true) {
    panel.hidden = !show;
    item.setAttribute('aria-expanded', String(show));
    if (show) { render(); (panel.querySelector<HTMLElement>('[aria-checked="true"]') ?? panel).focus?.({ preventScroll: true }); }
  }
  lifetime.listen(item, 'click', () => { ports.closeMenu(); toggle(true); });
  lifetime.listen(panel, 'click', e => {
    const t = e.target as HTMLElement, look = t.closest<HTMLElement>('[data-look]');
    if (look) ports.change({ look: look.dataset.look as SceneLook });
    else if (t.closest('.xp-drawings') && ports.drawings) { toggle(false); ports.drawings(); return; }
    else return;
    render();
  });
  lifetime.listen(panel, 'input', e => {
    const t = e.target as HTMLInputElement;
    if (t.matches('.xp-apart input')) ports.change({ apart: Number(t.value) / 100 });
  });
  lifetime.listen(panel, 'change', e => {
    const t = e.target as HTMLInputElement;
    if (t.matches('.xp-flat')) ports.change({ flat: t.checked });
    if (t.matches('.xp-sounds')) ports.change({ sounds: t.checked });
  });
  // Closes on a tap elsewhere, and on Escape.
  lifetime.listen(doc, 'pointerdown', e => {
    if (panel.hidden) return;
    const path = e.composedPath();
    if (!path.includes(panel) && !path.includes(item)) toggle(false);
  });
  lifetime.listen(panel, 'keydown', e => { if ((e as KeyboardEvent).key === 'Escape') toggle(false); });
  render();
  return { render, close: () => toggle(false), dispose() { item.remove(); panel.remove(); } };
}
