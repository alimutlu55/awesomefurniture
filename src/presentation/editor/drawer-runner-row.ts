import { requireStudioCtx, type StudioContext } from '../../domain/catalog/studio-context';
import type { HardwareVariantSpec } from '../../domain/hardware/hardware-types';
import { offeredRunners, runnerProduct } from '../../domain/hardware/piece-runner';
import { hardwareVariantName } from '../../domain/hardware/piece-variants';
import { hasDrawers } from '../../domain/make/board-values';
import type { EditorDesign } from '../../domain/wardrobe/editor-design';
import { keptFirst } from './kept-choice';
import { esc } from './leaf-popover-cards';

/** The row's name in Fronts, under how the drawer fronts share their height (drawer-sizing-row.ts). */
export const DRAWER_RUNNER_ROW = 'Drawer runners';
/** This many stand side by side; more are chips, which wrap. */
const SIDE_BY_SIDE = 3;

/** The row's buttons: each runner by its short name, with "soft close" under one that shuts itself. */
function buttons(runners: readonly HardwareVariantSpec[]): string {
  const chip = runners.length > SIDE_BY_SIDE ? ' class="mp-chip"' : '';
  return runners.map(r => `<button type="button"${chip} data-drawer-runner="${esc(r.key)}" title="${esc(`${hardwareVariantName(r)}, ${r.loadKg} kg a pair`)}">`
    + `<span>${esc(r.short ?? r.name)}</span>${r.softClose ? '<small>soft close</small>' : ''}</button>`).join('');
}

/** Drawer runners in Fronts: the ones the business offers, for a piece with drawers. A business with one has no row. */
export function createDrawerRunnerRow({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createDrawerRunnerRow');
  const offered = offeredRunners(studioCtx);

  /** The runners to choose from on a piece, the one it has first where it is no longer offered (kept-choice.ts), and that
   * one's id; undefined where there is nothing to choose. */
  function runnersShown(design: EditorDesign): { readonly runners: readonly HardwareVariantSpec[]; readonly chosen: string } | undefined {
    if (!hasDrawers(design)) return undefined;
    const now = runnerProduct(studioCtx, design), { items } = keptFirst(offered, now.key, r => r.key, () => now);
    return items.length > 1 ? { runners: items, chosen: now.key } : undefined;
  }

  function appendDrawerRunners(root: HTMLElement, choose: (id: string) => void) {
    const row = root.ownerDocument.createElement('div');
    row.className = 'door-hang drawer-runners'; row.hidden = true;
    row.setAttribute('role', 'group'); row.setAttribute('aria-label', DRAWER_RUNNER_ROW);
    row.innerHTML = `<span>${DRAWER_RUNNER_ROW}</span><div></div>`;
    draw(row, offered);
    row.onclick = e => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-drawer-runner]');
      if (b) choose(b.dataset.drawerRunner!);
    };
    root.appendChild(row);
  }

  function draw(row: HTMLElement, runners: readonly HardwareVariantSpec[]) {
    const seg = row.querySelector<HTMLElement>('div')!, key = runners.map(r => r.key).join();
    if (seg.dataset.choices === key) return;
    seg.dataset.choices = key;
    seg.className = runners.length > SIDE_BY_SIDE ? 'hp-chips' : 'door-hang-seg';
    seg.innerHTML = buttons(runners);
  }

  /** Shows the row for a piece with the runner it has pressed, or no row. */
  function syncDrawerRunners(root: HTMLElement, design: EditorDesign) {
    const row = root.querySelector<HTMLElement>('.drawer-runners');
    if (!row) return;
    const shown = runnersShown(design);
    row.hidden = !shown;
    if (!shown) return;
    draw(row, shown.runners);
    for (const b of row.querySelectorAll<HTMLElement>('[data-drawer-runner]')) {
      const on = b.dataset.drawerRunner === shown.chosen;
      b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on));
    }
  }

  return { runnersShown, appendDrawerRunners, syncDrawerRunners };
}
