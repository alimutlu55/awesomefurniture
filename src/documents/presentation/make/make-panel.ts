import { partRoute } from '../../../build/domain/contour-parts';
import type { AssemblyGate } from '../../../checks/domain/assembly-gate';
import type { Quote } from '../../../build/domain/cost/quote';
import { hours, money } from '../../../checks/presentation/insight-markup';
import type { CutLayout } from '../../../build/domain/make-cut-layout';
import { cutOnSite, cutWithBand, type MakePiece } from '../../../build/domain/make-parts';
import type { LengthText } from './make-marks';
import type { MakePlayer } from './make-player';
import { stockSheetOf } from '../../../furniture/domain/make/stock-sheet';
import { cuttingTab, createMakePanelTabs, fittingIcon, type OfferedMethods, type PanelTab, tabsHtml } from './make-panel-tabs';
import { paxKitPicker } from './pax-assembly-studio';
import { drillingSummary, holeSize, partDrilling, createMakeSheet, partTileSvg } from './make-sheet';
import { lowCard } from '../../../kit/presentation/section-parts';
import type { StudioContext } from '../../../catalogue/domain/studio-context';

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
/** The sign of Assembly Studio in its low row beside the room. */
const PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/></svg>';
const BANDS = ['catalog', 0, .4, 1, 2] as const;

/** What the panel shows: every part, or one part with its drawing. */
export interface PanelView {
  /** The studio's items, by id: what the lookups read. */
  readonly studioCtx: StudioContext;
  readonly piece: MakePiece;
  readonly selected: number | null;
  readonly band: number | 'catalog';
  readonly length: LengthText;
  readonly material: (decorId: string) => string;
  readonly tab: PanelTab;
  /** The assembly film's player. */
  readonly player: MakePlayer;
  /** The cut layout, made when the Cutting tab is first shown. */
  readonly cut: () => CutLayout;
  /** What the piece costs to have built, per builder profile (Design check's quotes for this piece); empty when unknown. */
  readonly estimate?: (() => readonly Quote[]) | undefined;
  readonly assembly?: boolean;
  readonly drawings?: boolean;
  readonly designCheck?: boolean;
  /** The methods the business offers in each family (Joints, Back); every method when absent. */
  readonly methods?: OfferedMethods | undefined;
}

/** The piece as a whole, by tab: its parts, its hardware, how it goes together, how it is cut. */
export function pieceTabs(view: PanelView) {
  const allowAssembly = view.assembly !== false, allowDrawings = view.drawings !== false;
  const hasMachining = view.piece.holes.length > 0 || view.piece.grooves.length > 0
    || view.piece.parts.some(p => partRoute(p.boards[0]!) === 'cnc' || !!p.boards[0]!.form);
  const body = view.tab === 'hardware' ? createMakePanelTabs({ studioCtx: view.studioCtx }).hardwareTab(view.piece, allowAssembly, view.methods)
    : view.tab === 'cutting' ? cuttingTab(view.cut(), stockSheetOf(view.piece.piece.design), view.material, allowDrawings, hasMachining) : partsList(view);
  // The film and the guide are about the parts: over the hardware and the sheets they would only stand in the way.
  const studioShortcut = allowAssembly && view.tab === 'parts'
    ? lowCard({ attributes: 'data-assembly', art: PLAY, title: 'Assembly Studio', text: 'Watch and explore, step by step.' })
      + '<button type="button" class="make-studio-shortcut sheet-only" data-assembly><span class="make-studio-symbol">▷</span>'
      + '<span><b>Assembly Studio</b><small>Watch and explore, step by step.</small></span><span>›</span></button>'
      + paxKitPicker(view.piece)
    : '';
  return tabsHtml(view.tab) + studioShortcut + body;
}

/** The parts of the piece, one row each: its shape to scale, number, name, how many, and its size. */
function partsList(ports: PanelView) {
  const { piece, length, estimate, assembly = true, drawings = true, designCheck = true, studioCtx } = ports;
  const { hardwareDisplay } = createMakePanelTabs({ studioCtx });
  const partsRows = `<div class="make-rows">${piece.parts.map(p => `<button type="button" class="make-row" data-n="${p.n}">${partTileSvg(p, 28)}`
    + `<span class="make-n">${p.n}</span><span class="make-name" data-i18n-sense="board">${esc(p.name)}${p.boards.length > 1 ? ` <small>×${p.boards.length}</small>` : ''}</span>`
    + `<b>${length(p.cut.length)} × ${length(p.cut.width)}</b></button>`).join('')}</div>`;

  const hardwareRows = piece.buy.length
    ? `<div class="make-line make-title-line"><span>Hardware &amp; Components</span><span class="sheet-only"><b>${piece.buy.reduce((s, b) => s + b.qty, 0)} items</b></span></div>`
      + `<div class="make-rows">${piece.buy.map(b => {
        const disp = hardwareDisplay(b);
        const inner = `${fittingIcon(b.kind)}<span class="make-name">${esc(disp.name)}`
          + `${disp.size ? ` <small>${esc(disp.size)}</small>` : ''}</span><b>×${b.qty}</b>`;
        return assembly
          ? `<button type="button" class="make-row make-buy" data-hardware="${b.kind}" data-size="${esc(b.size ?? '')}" title="View assembly stages">${inner}</button>`
          : `<div class="make-row make-buy">${inner}</div>`;
      }).join('')}</div>`
    : '';

  const drawingButtons = drawings
    ? '<button type="button" data-save="pdf">Drawings</button><button type="button" data-set>Full drawing set</button>'
    : '';
  return estimateCard(estimate?.() ?? [], designCheck) + partsRows + hardwareRows
    + '<div class="make-line make-steps"><button type="button" data-save="parts" title="Every part with its size and material, as a spreadsheet">Parts list · free</button>'
    + drawingButtons + '</div>';
}

/**
 * What this piece costs to build, three ways, before its parts: people open Make to see how a piece is made, and the price
 * of making it is the next question. The same quotes as Design check's Price tab, which "Every line" opens.
 */
function estimateCard(quotes: readonly Quote[], designCheck = true) {
  if (!quotes.length) return '';
  const currency = quotes[0]!.currency;
  return '<section class="make-estimate" aria-label="What it costs to build"><div class="make-line make-title-line"><span>What it costs to build</span>'
    + (designCheck ? '<button type="button" class="make-estimate-more" data-price>Every line ›</button>' : '')
    + '</div><div class="make-estimate-ways">'
    + quotes.map(q => `<div class="make-estimate-way"><span>${esc(q.profile.label)}</span><b>${money(q.total, currency)}</b>`
      + `<small>${q.ownMinutes ? 'about ' + hours(q.ownMinutes) + ' of your time' : 'no time of yours'}</small></div>`).join('')
    + `</div><p class="make-estimate-note">Estimate before VAT, prices of ${esc(quotes[0]!.asOf)}.</p></section>`;
}

/** One part: its size, its cut size after edge banding and its decor, its flat drawing, and the banding to take off. */
export function partDetail(ports: PanelView) {
  const { piece, selected, band, length, material, assembly = true, studioCtx } = ports;
  const { partSheetSvg } = createMakeSheet({ studioCtx });
  const part = piece.parts.find(p => p.n === selected);
  if (!part) return '';
  const cut = cutWithBand(studioCtx, part, band), decor = material(part.decorId), banded = part.edges !== '—', drilling = partDrilling(piece, part);
  const deducted = cut.length !== part.cut.length || cut.width !== part.cut.width, onSite = cutOnSite(part);
  const holes = drillingSummary(drilling);
  const studioShortcut = assembly
    ? lowCard({ attributes: `data-assembly-part="${part.n}"`, art: PLAY, title: 'View this assembly stage' })
      + `<button type="button" class="make-studio-shortcut sheet-only" data-assembly-part="${part.n}">View this assembly stage <span>→</span></button>`
    : '';
  return studioShortcut
    + `<div class="make-size" translate="no">${length(part.cut.length)} × ${length(part.cut.width)} × ${length(part.cut.thickness)}</div>`
    + `<p class="make-sub">${part.boards.length > 1 ? `×${part.boards.length} · ` : ''}${esc(decor)}${banded && deducted ? ` · cut ${length(cut.length)} × ${length(cut.width)}` : ''}</p>`
    + (onSite ? `<p class="make-sub">${esc(onSite)}</p>` : '')
    + (part.boards[0]!.profile ? `<p class="make-sub make-edge">${esc(part.boards[0]!.profile.note)}</p>` : '')
    + partSheetSvg(part, length, decor, band, true, drilling)
    + (holes.length ? `<div class="make-chips">${holes.map(h => `<span class="make-chip"><svg class="make-ico" viewBox="0 0 24 24" aria-hidden="true">`
      + (h.slot ? '<rect x="3" y="9" width="18" height="6" rx="3"/>' : `<circle cx="12" cy="12" r="6"${h.depth ? '' : ' class="through"'}/>`) + `</svg><span><span>${holeSize(h)}</span> ×${h.qty}</span></span>`).join('')}</div>` : '')
    + (banded ? `<div class="make-line bar-setting"><span>Edge banding</span><span class="unit-seg bar-options" role="group" aria-label="Edge banding taken off the cut size">`
      + BANDS.map(v => `<button type="button" data-band="${v}" aria-pressed="${band === v}">${v === 'catalog' ? 'Auto' : v}</button>`).join('') + '</span></div>' : '')
    + '<div class="make-line make-steps"><button type="button" data-step="-1">Previous</button><button type="button" data-step="1">Next</button></div>';
}

/**
 * The gate, closed: what stands in the way of building this piece, each with the rule it breaks. Only a piece that can
 * be built is opened in Assembly or saved as drawings; a row with a part goes to that part, Design check to the fixes.
 */
export function gateView(gate: AssemblyGate, piece: MakePiece, wanted: 'assembly' | 'drawings', designCheck = true) {
  const n = gate.blockers.length, rows = gate.blockers.map((f, k) => {
    const part = f.board === undefined ? undefined : piece.parts.find(p => p.ids.includes(f.board!));
    return `<button type="button" class="make-row make-check make-gate-row bad" data-gate="${k}"${part ? ` data-n="${part.n}"` : ''}>`
      + `<span class="make-mark" aria-hidden="true">!</span><span class="make-n">${part ? part.n : ''}</span>`
      + `<span class="make-name">${esc(f.title)}<small>${esc(f.why)}</small></span><b>${part ? 'Show' : ''}</b></button>`;
  }).join('');
  return `<div class="make-gate" role="alert"><b>Not ready ${wanted === 'assembly' ? 'to assemble' : 'to save'}</b>`
    + `<p>${n === 1 ? 'One thing' : n + ' things'} must be fixed first. Only a piece that can be built exactly as set out `
    + `${wanted === 'assembly' ? 'opens in Assembly' : 'is saved as drawings or a cut list'}, so nothing is cut, drilled or ordered wrongly.</p></div>`
    + `<div class="make-rows">${rows}</div>`
    + `<div class="make-line make-steps">${designCheck ? '<button type="button" data-gate-check>Design check</button>' : ''}<button type="button" data-gate-retry>Check again</button></div>`;
}
