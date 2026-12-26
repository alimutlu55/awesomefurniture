import { lengthText as measureNumber, unitSuffix } from '../../../kit/presentation/length-unit-state';
import { POSSESSIONS, possessionIcon } from '../../../design/domain/wardrobe/possessions';
import type { SceneReport } from '../../../spec/application/describe-scene';
import type { ExperienceDocument, ExperienceLifetime } from './lifetime.ports';
import { mountMobileSheet } from '../../../kit/presentation/mobile-sheet.js';
import { animateMobileSheetClose } from '../../../kit/presentation/mobile-sheet-motion.js';
import { createPageHead, pageTop } from '../../../kit/presentation/page-head';
import { besideRoom } from '../../../kit/presentation/panel-over-room';

/** What a design holds of what was asked, summed over its wardrobes, possession by possession. Pure. */
export function fitSummary(report: Pick<SceneReport, 'wardrobes'>) {
  const rows = POSSESSIONS.map(p => {
    let asked = 0, holds = 0;
    for (const w of report.wardrobes) { asked += w.holds[p.key]?.asked ?? 0; holds += w.holds[p.key]?.holds ?? 0; }
    return { possession: p, asked, holds };
  }).filter(r => r.asked > 0);
  const asked = rows.reduce((s, r) => s + r.asked, 0), placed = rows.reduce((s, r) => s + Math.min(r.asked, r.holds), 0);
  const spare = rows.reduce((s, r) => s + Math.max(0, r.holds - r.asked), 0), short = rows.filter(r => r.holds < r.asked);
  return { rows, asked, placed, spare, short, all: !short.length };
}

export interface RevealPorts {
  /** The editor's own element. */
  readonly container: HTMLElement;
  /** What the editor's panels stand in. */
  readonly panels: HTMLElement;
  readonly document: ExperienceDocument;
  readonly lifetime: ExperienceLifetime;
  /** Matches while panels are docked beside the view (desktop). */
  readonly docked: { readonly matches: boolean };
  edit(size: boolean): void;
  night?(): void;
  workshop?(): void;
  autoDesign?(): void;
  drawings?(): void;
}

const MOON = 'M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z', PLAN = 'M4 4h16v16H4zM4 9h16M9 9v11M13 13h4M13 16h4', SPARK = 'M5 19 17 7M14 4l1 2 2 1-2 1-1 2-1-2-2-1 2-1z';
const svg = (d: string) => `<svg class="xp-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;

/** The moment a built design lands, in one of the editor's panels: how much of what was counted has a place,
 * and where to go next. */
export function createReveal(ports: RevealPorts) {
  const { document: doc, lifetime } = ports;
  const card = doc.createElement('div');
  card.className = 'pop editor-panel xp-reveal';
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-label', 'Your plan');
  card.innerHTML = '<div class="ph"><b class="xp-title"></b><span class="pbtns"><button type="button" class="xp-reveal-close" aria-label="Close" title="Close">×</button></span></div>'
    + '<div class="xp-reveal-body" role="status" aria-live="polite"></div>';
  const page = createPageHead(doc, () => { hide(); });
  card.prepend(pageTop(doc, page.host));
  ports.panels.append(card);
  mountMobileSheet({ document: doc, lifetime, panel: card, name: 'Your plan', close: () => hide(), bottom: true, scene: ports.container, docked: ports.docked });

  function show(report: Pick<SceneReport, 'wardrobes'>) {
    const s = fitSummary(report);
    if (!s.rows.length) return;
    const title = `${s.placed} of ${s.asked} items fit`;
    const sizes = report.wardrobes.map(w => [w.width,w.height,w.depth].map(n => measureNumber(n)).join(' × ') + unitSuffix());
    const note = s.all ? 'Check these sizes against your room.' : `${s.asked - s.placed} left to place`;
    card.querySelector('.xp-title')!.textContent = 'Your plan';
    card.querySelector('.xp-reveal-body')!.innerHTML = `<h2>${title}</h2><p class="xp-line">${sizes.join(' · ')} · <span>${note}</span></p>
      <ul>${s.rows.map((r, k) => `<li style="--d:${k * 70}ms" class="${r.holds < r.asked ? 'short' : ''}">${svg(possessionIcon(r.possession))}<span>${r.possession.label}</span>
        <b>${Math.min(r.holds, r.asked)}<small>/${r.asked}</small></b><i><i style="width:${Math.min(100, r.holds / r.asked * 100)}%"></i></i></li>`).join('')}</ul>
      <div class="xp-options">
        ${ports.night ? `<button type="button" data-go="night">${svg(MOON)}Night</button>` : ''}${ports.workshop ? `<button type="button" data-go="workshop">Workshop</button>` : ''}
        ${ports.drawings ? `<button type="button" data-go="drawings">${svg(PLAN)}Drawings</button>` : ''}</div>
      <div class="xp-reveal-actions">
        <button type="button" data-go="edit">Edit layout</button>
        ${!s.all && ports.autoDesign ? `<button type="button" class="xp-primary" data-go="auto">${svg(SPARK)}Other layouts</button>`
          : '<button type="button" class="xp-primary" data-go="size">Check size</button>'}</div>`;
    card.classList.toggle('all', s.all);
    page.show('Your plan');
    card.dataset.sheetPosition = 'expanded';
    card.classList.add('show');
  }
  function hide() {
    if (!card.classList.contains('show')) return;
    animateMobileSheetClose(card);
    card.classList.remove('show');
  }
  lifetime.listen(card, 'click', e => {
    const go = (e.target as HTMLElement).closest<HTMLElement>('[data-go],.xp-reveal-close');
    if (!go) return;
    const where = go.dataset.go;
    hide();
    if (where === 'edit' || where === 'size') ports.edit(where === 'size');
    if (where === 'night') ports.night?.();
    if (where === 'workshop') ports.workshop?.();
    if (where === 'auto') ports.autoDesign?.();
    if (where === 'drawings') ports.drawings?.();
  });
  /** Gives keyboard focus to the primary action after the welcome closes. */
  const focus = () => card.querySelector<HTMLElement>('.xp-primary')?.focus({ preventScroll: true });
  lifetime.listen(card, 'keydown', e => { if ((e as KeyboardEvent).key === 'Escape' && !besideRoom(card)) hide(); });
  return { show, hide, focus, isOpen: () => card.classList.contains('show'), dispose() { card.remove(); } };
}
