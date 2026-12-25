import type { EditorScene } from '../../editing/application/projects/editor-scene';
import type { Sheet } from '../../basics/domain/drawings/drawing';
import { furnitureTraits } from '../../design/domain/furniture/furniture-traits';
import { type SheetSetInfo, sheetMarks } from './sheet-marks';
import { marksToSvg } from './paper-marks';
import { type DrawingRelease, releaseCurrent, createDrawingRelease } from './drawing-release';
import { marksToPdf } from './pdf-writer';
import { withLetters } from './pdf-letters';
import { PAPER } from './sheet-layout';
import { paginateDrawingSheets } from './table-marks';
import { fileNameOf } from './file-name';
import { drawingGestures } from './drawing-gestures';
import type { AnnotationOffsets } from './annotation-layout';
import type { CreditFeatureKey } from '../../catalogue/domain/credits/credit-catalog';
import { createLoadingPlaceholder, createLoadingState, paintLoading } from '../../kit/presentation/components/loading-state';
import { saveFile } from '../../kit/presentation/components/save-file';
import { translate } from '../../kit/presentation/i18n/language';
import type { TrackEvent } from '../../usage/application/analytics-port';
import { sceneSummary } from '../../usage/application/scene-summary';
import type { StudioContext } from '../../catalogue/domain/studio-context';

interface Ports {
  /** The studio's items, by id: what the lookups read. */
  readonly studioCtx: StudioContext;
  /** The editor's controls, and the page it is mounted in (a download link belongs to the page). */
  dom: { $(selector: string): HTMLElement; document: { createElement: Document['createElement'] }; host: HTMLElement };
  lifetime: { listen(target: EventTarget, event: string, handler: (e: Event) => void): void; cleanup(callback: () => void): void };
  /** The scene the drawings are made from, read when they open. */
  scene(): EditorScene;
  closeMenu(): void;
  /** Pays for a drawing set (the first is free; a design stays open for its pass). Absent: drawings are free. */
  credits?: { badge(target: HTMLElement, feature: CreditFeatureKey): void; charge(feature: CreditFeatureKey): Promise<boolean> } | null;
  track?: TrackEvent | undefined;
  toast(message: string): void;
  /** Opens the Design check, where what blocks a set is fixed. Absent: the business has it switched off. */
  openCheck?(): void;
  /** PDF Producer metadata (studio name). */
  producer: string;
}
const FEATURE: CreditFeatureKey = 'technical-drawings';

const ZOOMS = [1, 1.6, 2.5, 4, 6] as const, MIN_ZOOM = 1, MAX_ZOOM = 6;
const ICON = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h16v16H4zM4 15h5v5M9 4v6h6M15 10v10"/></svg>';

/** What the title block calls the set: what is in it ("Cabinets and Wardrobe design"). */
function project(scene: EditorScene) {
  const labels = [...new Set(scene.wardrobes.map(c => furnitureTraits(c.state).label))];
  return translate((labels.length ? labels.join(' and ') : 'Room') + ' design');
}

/** What the file calls itself. */
const titleOf = (project: string) => translate(project + ' - technical drawings');
/** Every sheet as one page of an A3 landscape PDF, the same marks the screen shows. */
export function drawingsPdf(sheets: readonly Sheet[], info: SheetSetInfo, producer: string, offsets: AnnotationOffsets = {}) {
  const pages = paginateDrawingSheets(sheets), set = { ...info, total: pages.length };
  return marksToPdf(pages.map(s => sheetMarks(s, set, offsets)), { w: PAPER.w, h: PAPER.h }, titleOf(info.project), producer);
}
/** A file name for the set: "cabinets-design-technical-drawings.pdf". */
const fileName = (project: string) => fileNameOf(project + ' ' + translate('Technical drawings')) + '.pdf';

/** "Technical drawings" in the editor menu: the design as a carpenter's drawing set (plan and wall elevations, every
 * dimension in millimetres) on A3 sheets to read on screen, zoomed, and saved as a PDF file the app writes itself. */
export function bindDrawingsViewer(ports: Ports) {
  const { studioCtx, dom, lifetime, scene, closeMenu, credits = null, track = () => {}, producer, toast, openCheck } = ports;
  const { releaseDrawings } = createDrawingRelease({ studioCtx });
  const { document } = dom, page = dom.host.ownerDocument, menu = dom.$('#menu'), item = document.createElement('button');
  item.className = 'mi'; item.type = 'button'; item.setAttribute('role', 'menuitem');
  item.innerHTML = ICON + '<span>Technical drawings</span>';
  const group = menu.querySelector('[data-menu-group="design"]') ?? menu;
  group.insertBefore(item, group.querySelector('[data-editor-id="share-menu"]'));
  credits?.badge(item, FEATURE);

  const panel = document.createElement('div');
  panel.className = 'drawings'; panel.dataset.fixedUnit = ''; panel.hidden = true;
  panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-modal', 'true'); panel.setAttribute('aria-label', 'Technical drawings');
  panel.innerHTML = '<header class="drawings-bar"><div class="drawings-title"><h2>Technical drawings</h2><span class="drawings-count"></span></div>'
    + '<div class="drawings-tools"><select class="drawings-jump" aria-label="Go to sheet"></select><div class="drawings-zoom" role="group" aria-label="Zoom"><button type="button" data-zoom="-1" aria-label="Zoom out">−</button>'
    + '<button type="button" data-zoom="1" aria-label="Zoom in">+</button></div><button type="button" class="drawings-pdf">Save as PDF</button></div>'
    + '<button type="button" class="drawings-close" aria-label="Close technical drawings">×</button></header>'
    + '<div class="drawings-release" role="status" hidden><span></span><button type="button" hidden>Fix in Design check</button></div>'
    + '<div class="drawings-sheets" tabindex="0" aria-label="Sheets"></div>';
  dom.$('#app').append(panel);
  const list = panel.querySelector<HTMLElement>('.drawings-sheets')!, count = panel.querySelector<HTMLElement>('.drawings-count')!;
  const jump = panel.querySelector<HTMLSelectElement>('.drawings-jump')!;
  const release = panel.querySelector<HTMLElement>('.drawings-release')!, said = release.querySelector('span')!, toCheck = release.querySelector('button')!, save = panel.querySelector<HTMLButtonElement>('.drawings-pdf')!;
  let scale = 1, current: DrawingRelease | null = null;
  const saveLoading = createLoadingState(save);
  let disposed = false, generation = 0;

  /** Zooms to `level` (1: a sheet as wide as the view), keeping the point at `focus` (in the list's box) where it is. */
  const zoomTo = (level: number, focus = { x: list.clientWidth / 2, y: list.clientHeight / 2 }) => {
    const before = scale, next = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, level)), x = list.scrollLeft + focus.x, y = list.scrollTop + focus.y;
    scale = next;
    list.style.setProperty('--sheet-zoom', String(next));
    list.scrollLeft = x * next / before - focus.x;
    list.scrollTop = y * next / before - focus.y;
    panel.querySelector<HTMLButtonElement>('[data-zoom="-1"]')!.disabled = next <= MIN_ZOOM + .001;
    panel.querySelector<HTMLButtonElement>('[data-zoom="1"]')!.disabled = next >= MAX_ZOOM - .001;
  };
  const step = (dir: number) => zoomTo(dir > 0 ? ZOOMS.find(z => z > scale + .01) ?? MAX_ZOOM : [...ZOOMS].reverse().find(z => z < scale - .01) ?? MIN_ZOOM);
  /** The sheets as they lie in the list, and the one that is read: the last that starts in the upper half of the view. */
  const sheets = () => [...list.querySelectorAll<HTMLElement>('.drawings-sheet')];
  function markSheet() {
    const { top, height } = list.getBoundingClientRect();
    jump.selectedIndex = Math.max(0, sheets().filter(sheet => sheet.getBoundingClientRect().top <= top + height / 2).length - 1);
  }
  function goTo(sheet: number) {
    const to = sheets()[sheet];
    if (to) list.scrollTop += to.getBoundingClientRect().top - list.getBoundingClientRect().top - parseFloat(getComputedStyle(list).paddingTop || '0');
  }
  /** Makes the set from the scene as it is now, checked for manufacture (drawing-release.ts). */
  function build() {
    const s = scene();
    current = releaseDrawings(s, project(s), new Date().toLocaleDateString());
    const { pages, marks, validation } = current, blocking = validation.findings.filter(f => f.severity === 'critical');
    // Each sheet is its own SVG document, as it prints: its hatching and styles resolve inside it, not in the editor.
    list.innerHTML = pages.map((sheet, i) => '<figure class="drawings-sheet"><img alt="' + (sheet.number + ' ' + sheet.title).replace(/"/g, '') + '" src="data:image/svg+xml;charset=utf-8,'
      + encodeURIComponent(marksToSvg(marks[i]!, { w: PAPER.w, h: PAPER.h }, String(sheet.number), sheet.title)) + '"></figure>').join('');
    jump.replaceChildren(...pages.map(({ number, title }) => {
      const option = document.createElement('option');
      option.textContent = number + ' ' + title; option.translate = false; // A sheet's title is in the page's language already.
      return option;
    }));
    const checks = pages[0]?.issues?.length ?? 0;
    count.textContent = pages.length + (pages.length === 1 ? ' sheet' : ' sheets') + ' · A3 · mm' + (checks ? ' · ' + checks + (checks === 1 ? ' thing' : ' things') + ' to check' : '');
    count.classList.toggle('has-checks', checks > 0);
    // Fail closed: a set with blocking findings says so above the sheets, on every sheet and on the button.
    release.hidden = validation.ready;
    toCheck.hidden = !openCheck || blocking.every(f => f.area === 'drawing');
    const what = [...new Set(blocking.map(f => f.message))];
    said.textContent = validation.ready ? '' : 'Not for manufacture: ' + blocking.length + (blocking.length === 1 ? ' blocking finding' : ' blocking findings') + '. '
      + what.slice(0, 3).join('; ') + (what.length > 3 ? '; see the Manufacturing check sheet' : '') + '.';
    save.textContent = validation.ready ? 'Save as PDF' : 'Save review PDF';
    save.title = validation.ready ? 'Save the drawings, checked for manufacture' : 'Save the drawings marked NOT FOR MANUFACTURE';
    return { blocking: blocking.length, rules: [...new Set(blocking.map(f => f.rule))], checks, summary: sceneSummary(s) };
  }
  let opening = false, opener: HTMLElement = item;
  async function open(trigger: HTMLElement = item) {
    closeMenu();
    if (opening) return;
    // Before anything is paid: a set of an empty room is worth no one's free one.
    if (!scene().wardrobes.length) { toast('There is no furniture in the room yet. Add a piece first.'); return; }
    opening = true;
    opener = trigger;
    const token = ++generation;
    try {
      if (credits && !await credits.charge(FEATURE)) return;
      if (disposed || token !== generation) return;
      list.replaceChildren(createLoadingPlaceholder(page, 'Preparing your drawings…', 'canvas')); jump.replaceChildren();
      count.textContent = 'Preparing your drawings…'; panel.hidden = false; save.disabled = true;
      panel.querySelector<HTMLButtonElement>('.drawings-close')!.focus();
      await paintLoading(panel);
      if (disposed || panel.hidden || token !== generation) return;
      const built = build(); scale = 1; zoomTo(1); list.scrollTo(0, 0); jump.selectedIndex = 0;
      track('drawings_opened', { sheet_count: current!.pages.length, ready_for_manufacture: current!.validation.ready, blocking_findings_count: built.blocking,
        blocking_rule_ids: built.rules, review_issues_count: built.checks, wardrobe_count: built.summary.wardrobes, kitchen_unit_count: built.summary.kitchens });
    } catch {
      list.replaceChildren(); current = null;
      count.textContent = 'Drawings could not be prepared. Close and try again.';
    } finally { opening = false; save.disabled = !current; }
  }
  const close = () => { generation++; panel.hidden = true; list.innerHTML = ''; current = null; if (opener.isConnected) opener.focus(); };
  /** Writes the PDF and hands it over: through the share sheet on a phone (Save to Files, Mail), downloaded elsewhere.
   * The file is made from the sheets, not from the screen, so the zoom or scroll of the viewer never changes it; a set
   * made from an older model revision is made again first, so a file never shows stale geometry. */
  async function savePdf() {
    if (!current) return;
    if (!releaseCurrent(current, scene())) build();
    const { marks, info } = current;
    const bytes = await withLetters(letters => marksToPdf(marks, { w: PAPER.w, h: PAPER.h }, titleOf(info.project), producer, [], letters));
    await saveFile(page, fileName(info.project), new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' }));
    track('drawings_pdf_exported', { sheet_count: current.pages.length, ready_for_manufacture: current.validation.ready,
      blocking_findings_count: current.validation.findings.filter(f => f.severity === 'critical').length });
  }
  lifetime.listen(item, 'click', () => { void open(); });
  lifetime.listen(panel.querySelector('.drawings-close')!, 'click', close);
  lifetime.listen(toCheck, 'click', () => { close(); openCheck?.(); });
  lifetime.listen(jump, 'change', () => { goTo(jump.selectedIndex); });
  lifetime.listen(list, 'scroll', markSheet);
  lifetime.listen(save, 'click', () => {
    if (saveLoading.active || !current) return;
    saveLoading.start(); save.disabled = true;
    void paintLoading(save).then(savePdf).catch(() => {
      release.hidden = false; toCheck.hidden = true; said.textContent = 'The PDF could not be prepared. Please try again.';
    }).finally(() => { saveLoading.stop(); save.disabled = false; });
  });
  lifetime.listen(panel.querySelector('.drawings-zoom')!, 'click', e => {
    const dir = Number((e.target as HTMLElement).closest('button')?.dataset.zoom);
    if (dir) step(dir);
  });
  drawingGestures(list, lifetime, () => scale, zoomTo);
  lifetime.listen(panel, 'keydown', event => {
    const e = event as KeyboardEvent;
    if (e.key === 'Escape') { e.stopPropagation(); close(); }
    if (e.key !== 'Tab') return;
    const focusable = [...panel.querySelectorAll<HTMLElement>('button:not(:disabled):not([hidden]),select,[tabindex="0"]')];
    const edge = e.shiftKey ? focusable[0] : focusable.at(-1), next = e.shiftKey ? focusable.at(-1) : focusable[0];
    if (page.activeElement === edge) { e.preventDefault(); next?.focus(); }
  });
  lifetime.cleanup(() => { disposed = true; generation++; saveLoading.stop(); item.remove(); panel.remove(); });
  return { open: (trigger?: HTMLElement) => { void open(trigger); }, close };
}
