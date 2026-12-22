import { CARGO_MECHANISM_ENTRY, hardware } from '../../domain/hardware/hardware-registry';
import { BISCUIT_ENTRY, DOMINO_ENTRY } from '../../domain/hardware/joiner-hardware';
import { CABINEO_ENTRY, CLAMEX_ENTRY } from '../../domain/hardware/knockdown-hardware';
import type { FittingKind } from '../../domain/make/make-joints';
import type { CutLayout } from '../../domain/make/make-cut-layout';
import type { StockSheetSize } from '../../domain/make/stock-sheet';
import { METHODS } from '../../domain/construction/methods';
import { familyBuilds, type Method } from '../../domain/construction/method-registry';
import { choiceRefusal } from '../../domain/construction/method-choice';
import { pieceMethods } from '../../domain/construction/piece-methods';
import type { MakePiece } from '../../domain/make/make-parts';
import type { Stage } from '../../domain/make/make-assembly';
import { findHandleKind, handleDisplayName } from '../../domain/wardrobe/handles';
import { findHinge, hingeDisplayName } from '../../domain/wardrobe/hinges';
import { legLineName } from '../../domain/hardware/leg-line';
import type { LegFinishKey } from '../../domain/hardware/leg-finishes';
import { hardwareVariantName, ownHardwareItem, sheetNotes } from '../../domain/hardware/piece-variants';
import { requireStudioCtx, type StudioContext } from '../../domain/catalog/studio-context';

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));

/** Hardware by what it is called and drawn as: a small line icon (24 × 24) beside its name. */
export const FITTING_NAMES: Record<FittingKind, string> = {
  confirmat: 'Connector screw', cam: 'Cam connector', bolt: 'Cam bolt', dowel: 'Dowel',
  domino: DOMINO_ENTRY.display.listLine.label, biscuit: BISCUIT_ENTRY.display.listLine.label,
  cabineo: CABINEO_ENTRY.display.listLine.label, clamex: CLAMEX_ENTRY.display.listLine.label, screw: 'Screw', nail: 'Nail', pin: 'Shelf pin', hinge: 'Hinge',
  plate: 'Hinge plate', runner: 'Runners, pair', handle: 'Handle', rail: 'Hanging rail', support: 'Rail support', leg: 'Leg', furnitureLeg: 'Furniture leg', plinthClip: 'Plinth clip',
  hanger: 'Hangers, pair', bracket: 'Wall bracket', drawerLock: 'Drawer lock', drawerCatch: 'Locking device',
  pullDownRail: 'Pull-down rail', trouserRack: 'Trouser rack', basket: 'Pull-out basket', wasteBins: 'Waste bins', liftFitting: 'Flap lift, set', cornerMechanism: 'Corner mechanism',
  applianceKit: 'Appliance door kit', shelfBracket: 'Shelf bracket',
  slidingTrack: 'Sliding door gear', slidingDamper: 'Soft-close damper', slidingProfile: 'Aluminium profile',
  cableGrommet: 'Cable grommet',
};
const ICONS: Record<FittingKind, string> = {
  confirmat: 'M8 4h8M12 4v14l-2 2M12 7l3 1-6 2 6 2-6 2 6 2', screw: 'M8 4h8M12 4v14l-2 2M12 7l3 1-6 2 6 2-6 2 6 2',
  cam: 'M12 4a8 8 0 1 0 .01 0zM8 12h8', bolt: 'M9 3h6M12 3v18M10 8l4 1M10 11l4 1M10 14l4 1M10 17l4 1', dowel: 'M5 10h14v4H5zM8 10v4M11 10v4M14 10v4',
  domino: 'M4 9h16v6H4zM7 9v6M17 9v6', biscuit: 'M4 12a8 4 0 1 0 16 0a8 4 0 1 0-16 0',
  cabineo: 'M5 8h14v8H5zM8 12h11M17 10v4', clamex: 'M3 9h8v6H3zM13 9h8v6h-8zM11 12h2M7 12a1 1 0 1 0 0.1 0', nail: 'M8 4h8M12 4v16', pin: 'M9 6h6v5H9zM12 11v8',
  hinge: 'M7 12a4 4 0 1 0 .01 0zM11 12h9M16 9v6', plate: 'M5 8h14v8H5zM9 12h.01M15 12h.01', runner: 'M3 9h18v6H3zM3 12h18',
  handle: 'M5 9h14M7 9v6M17 9v6', rail: 'M3 10h18v4H3z', support: 'M8 6v8a4 4 0 0 0 8 0V6', leg: 'M9 4h6v13H9zM8 20h8', furnitureLeg: 'M5 4h14v2H5zM8 6h7L13 21h-2z', plinthClip: 'M6 8h12v8H6zM10 8V5h4v3',
  hanger: 'M5 6h14v5H5zM9 11l3 6 3-6', bracket: 'M7 4v16h10', drawerLock: 'M4 10h16v3H4zM12 13v4M9 17h7', drawerCatch: 'M4 6h16v3H4zM7 9h10v9H9l-2-3zM12 12v3',
  pullDownRail: 'M4 6h16M6 6v9a3 3 0 0 0 3 3h6a3 3 0 0 0 3-3V6', trouserRack: 'M4 7h16M7 7v10M11 7v10M15 7v10M19 7v10', basket: 'M4 8h16l-2 10H6zM9 8v10M15 8v10', wasteBins: 'M4 9h7v11H4zM13 9h7v11h-7zM3 9h18M3 5h18',
  liftFitting: 'M5 19 17 7M17 7h-5M17 7v5M5 19h4', cornerMechanism: 'M12 4a8 8 0 1 0 8 8h-8z', applianceKit: 'M6 4h12v16H6zM9 8h6M9 12h6', shelfBracket: 'M6 5v14h12M6 19 16 9',
  slidingTrack: 'M3 6h18M3 18h18M7 6v12M13 8v10M10 9l-3 3 3 3M17 9l3 3-3 3', slidingDamper: 'M4 10h11v4H4zM15 12h5M18 9v6', slidingProfile: 'M7 3h4v18H7zM11 6h6M11 18h6',
  cableGrommet: 'M12 3a9 9 0 1 0 .01 0zM12 8a4 4 0 1 0 .01 0zM12 16v5',
};
export const fittingIcon = (kind: FittingKind) => `<svg class="make-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[kind]}"/></svg>`;
/** A size as sold: millimetres when it is a bare number ("550 mm"), as written otherwise ("7 × 50", "110°"). */
export const sold = (size?: string) => !size ? '' : /^\d+$/.test(size) ? size + ' mm' : size.replace(/^(\d[\d ×.]*)$/, '$1 mm');

/** Make's hardware tab, naming the studio's hardware. */
export function createMakePanelTabs({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createMakePanelTabs');

  /** Formats hardware items into readable titles and dimensions for buy lists, tables, and chips. */
  function hardwareDisplay(b: { kind: FittingKind; size?: string; item?: string; finish?: LegFinishKey }): { name: string; size: string } {
    const leg = legLineName(studioCtx, b);
    if (leg) return { name: leg, size: sold(b.size) };
    if (b.kind === 'hinge' && b.item) {
      const def = findHinge(studioCtx, b.item);
      if (def?.code) return { name: hingeDisplayName(def), size: sold(b.size) };
    }
    if (b.kind === 'handle' && b.item) {
      const def = findHandleKind(studioCtx, b.item);
      if (def?.code) return { name: handleDisplayName(def), size: sold(b.size) };
    }
    // An own product of an entry with a collection (an own leg, an own flap stay) by its name and code (B48).
    const own = ownHardwareItem(studioCtx, b.kind, b.item), pair = b.kind === 'runner' && b.size ? `${b.size} mm pair` : undefined;
    if (own) return { name: hardwareVariantName(own), size: pair ?? sold(b.size) };
    if (b.size?.includes('cargo frame') || (b.kind === 'support' && b.size?.includes('cargo'))) {
      const v = CARGO_MECHANISM_ENTRY.variants?.find(x => x.key === 'frame');
      return { name: v?.name ?? 'Cargo pull-out frame', size: 'steel chassis + 4 slide brackets (2–3 pręt)' };
    }
    if (b.size?.includes('cargo basket')) {
      const style = b.size.includes('solid') ? 'solid Arena' : 'wire';
      return { name: `Cargo ${style} basket`, size: 'clip-on basket + Separator divider' };
    }
    if ((b.kind === 'bracket' || b.kind === 'plate') && b.size?.includes('cargo')) {
      return { name: 'Cargo front bracket', size: '103.5×36.5 mm 3D + GTV move' };
    }
    if (b.kind === 'screw' && b.size === 'M4 × 6') {
      const v = CARGO_MECHANISM_ENTRY.variants?.find(x => x.key === 'slide-lock');
      return { name: v?.name ?? 'Slide locking screw', size: 'M4 × 6 mm machine screw' };
    }
    // A pair, left and right: the size is the rails' length. Nothing is said of the extension or a soft close the runner
    // registry does not give (bottom-mounted with a rear hook and front lock; a cargo pull-out's slides say theirs in its steps).
    if (pair) return { name: 'Drawer runners, left and right', size: pair };
    // A variant with a name of its own (a wooden or an expanding dowel, a drawer lock's plate or lever) is called that.
    const variant = b.size ? hardware(b.kind)?.variants?.find(v => v.sizeLabel === b.size && v.label) : undefined;
    if (variant) return { name: variant.label!, size: variant.sizeText ?? sold(b.size) };
    return { name: FITTING_NAMES[b.kind] ?? hardware(b.kind)?.display.listLine.label ?? b.kind, size: sold(b.size) };
  }

  /** How it goes together (joints, back), whether the drilling checks out, and everything to buy, counted. */
  function hardwareTab(piece: MakePiece, allowAssembly = true, offered: OfferedMethods = EVERY_METHOD) {
    // The business's methods in the family the piece saves in a field of its own, its own one kept when not offered.
    // A switch for every family a person chooses (`inMake`) on the piece, where it has a choice: the business's methods,
    // and the piece's own when the business does not offer it; none for a part the piece does not build. One its method cannot build here is shown, not offered.
    const design = piece.piece.design, chosen = pieceMethods(design);
    const switches = METHODS.families.filter(family => family.inMake && chosen[family.key] !== undefined && familyBuilds(family, design)).map(family => {
      const now = chosen[family.key]!, methods = [...offered(family.key)];
      if (!methods.some(method => method.key === now)) methods.push(METHODS.method(family.key, now));
      if (methods.length < 2) return '';
      return `<div class="make-line"><span>${family.label}</span><span class="unit-seg" role="group" aria-label="${family.label}">${methods.map(m => {
      const why = m.key === now ? undefined : choiceRefusal(studioCtx, design, family.key, m.key);
      return `<button type="button" data-family="${family.key}" data-method="${m.key}" aria-pressed="${now === m.key}"${why ? ' disabled' : ''}`
        + ` title="${esc(why ? `${m.label}: ${why}` : m.label)}">${esc(m.short ?? m.label)}</button>`;
    }).join('')}</span></div>`;
    }).join('');
    const partOf = (board: number) => piece.parts.find(p => p.ids.includes(board))!;
    const checks = piece.findings.length
      ? piece.findings.slice(0, 6).map((f, k) => { const p = partOf(f.board); return `<button type="button" class="make-row make-check bad" data-n="${p.n}" data-finding="${k}">`
        + `<span class="make-mark" aria-hidden="true">!</span><span class="make-n">${p.n}</span><span class="make-name" translate="no">${esc(p.name)}</span>`
        + `<b><span>${FINDINGS[f.kind]}</span> · ${Math.abs(f.gap)} mm</b></button>`; }).join('')
      : '<div class="make-row make-check ok"><span class="make-mark" aria-hidden="true">✓</span><span></span><span class="make-name">Drilling checked</span><b></b></div>';
    // A back over the thickness a nail holds is not nailed.
    return switches
      + `<div class="make-rows">${checks}</div>`
      + `<div class="make-rows">${piece.buy.map(b => {
      const disp = hardwareDisplay(b);
      const inner = `${fittingIcon(b.kind)}<span class="make-name">${esc(disp.name)}`
        + `${disp.size ? ` <small translate="no">${esc(disp.size)}</small>` : ''}</span><b>×${b.qty}</b>`;
      return allowAssembly
        ? `<button type="button" class="make-row make-buy" data-hardware="${b.kind}" data-size="${esc(b.size ?? '')}" title="View assembly stages">${inner}</button>`
        : `<div class="make-row make-buy">${inner}</div>`;
    }).join('')}</div>`
      + sheetNotes(studioCtx, piece.buy).map(note => `<p class="make-sub">${esc(note)}</p>`).join('');
  }
  return { hardwareDisplay, hardwareTab };
}

export const TABS = [['parts', 'Parts'], ['hardware', 'Hardware'], ['cutting', 'Cutting']] as const;
export type PanelTab = typeof TABS[number][0];
export const tabsHtml = (tab: PanelTab) => `<div class="unit-seg make-tabs" role="group" aria-label="Show">${TABS
  .map(([key, label]) => `<button type="button" data-tab="${key}" aria-pressed="${tab === key}">${label}</button>`).join('')}</div>`;

/** The methods a business offers in a family, as Make's switches show them (the catalog's `offeredMethods`). */
export type OfferedMethods = (family: string) => readonly Pick<Method, 'key' | 'label' | 'short'>[];
/** Every method of the family, when no business narrows them (a test, a page with no catalog). */
const EVERY_METHOD: OfferedMethods = family => METHODS.methodsOf(family);
/** What is wrong with the drilling, as a short label. */
const FINDINGS = { clash: 'Holes overlap', edge: 'Near the edge', breakout: 'Through the face', meet: 'Holes meet', groove: 'Into a track groove' } as const;

/** What each step does, as its chapter is called. */
export const STAGE_NAMES: Record<Stage, string> = {
  plinth: 'Plinth', carcass: 'Base and sides', partitions: 'Partitions', top: 'Top', back: 'Back', legs: 'Screw on the legs', inside: 'Inside',
  'drawer-boxes': 'Drawer fronts and bottoms', 'drawer-sides': 'Drawer sides', 'drawer-back': 'Drawer backs',
  'drawer-runners': 'Mount runners', 'cargo-frame': 'Prepare cargo frame', 'cargo-baskets': 'Hook on cargo baskets', drawers: 'Put drawers on', 'drawer-lock': 'Lock drawers', 'drawer-test': 'Test drawer travel',
  'drawer-inserts': 'Set the inserts in the drawers', fronts: 'Fronts', doors: 'Doors', wall: 'Fix to the wall', 'plinth-board': 'Clip on the plinth board',
  'sliding-tracks': 'Fit sliding tracks', 'sliding-leaves': 'Assemble sliding leaves', 'sliding-hang': 'Seat sliding leaves',
  'sliding-adjust': 'Align sliding leaves', 'sliding-test': 'Test sliding travel', 'wall-strips': 'Fit the filler strips',
  'cable-grommets': 'Press in cable grommets',
};
/** Every stock sheet, its parts drawn on it to scale and numbered, how much of it is used; then the banding to buy. The
 * caption names the piece's sheet (`stockSheetOf`); each sheet is drawn by its own size. */
/** `cnc`: the piece has parts cut on a CNC (rounded corners), whose files are saved beside the cut list. */
export function cuttingTab(layout: CutLayout, stock: StockSheetSize, material: (decorId: string) => string, allowDrawings = true, cnc = false) {
  const W = 360, count = new Map<string, number>();
  const sheets = layout.sheets.map(sheet => {
    const s = W / sheet.stock.length, H = sheet.stock.width * s;
    const key = sheet.decorId + sheet.thickness, k = (count.get(key) ?? 0) + 1, of = layout.sheets.filter(x => x.decorId + x.thickness === key).length;
    count.set(key, k);
    let g = `<svg class="make-stock" viewBox="0 0 ${W} ${H.toFixed(1)}" role="img" aria-label="${esc(material(sheet.decorId))}, ${sheet.thickness} mm, sheet ${k} of ${of}">`
      + `<rect class="make-stock-sheet" x="0" y="0" width="${W}" height="${H.toFixed(1)}"/>`;
    for (const p of sheet.parts) {
      const x = p.x * s, y = p.y * s, w = p.l * s, h = p.w * s;
      g += `<rect class="make-stock-part" data-n="${p.n}" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}"/>`;
      if (w > 14 && h > 10) g += `<text class="make-stock-n" x="${(x + w / 2).toFixed(1)}" y="${(y + h / 2 + 3.5).toFixed(1)}">${p.n}</text>`;
    }
    return `<div class="make-line"><span translate="no">${esc(material(sheet.decorId))} · ${sheet.thickness} mm</span><span>${k}/${of} · ${Math.round(sheet.used * 100)}%</span></div>${g}</svg>`;
  }).join('');
  const oversize = layout.oversize.length ? `<p class="make-sub">Longer than a sheet: ${[...new Set(layout.oversize)].join(', ')}</p>` : '';
  const tape = (b: CutLayout['band'][number]) => `<span translate="no">${esc(material(b.decorId))}${b.boardMm ? ` · ${b.boardMm} mm` : ''}</span>${b.mm ? ` · <span>${b.mm} mm thick</span>` : ''}`;
  const band = layout.band.map(b => `<div class="make-line"><span><span>Edge banding</span> · ${tape(b)}</span><b>${b.metres} m</b></div>`).join('');
  const exportButtons = allowDrawings
    ? '<div class="make-line make-steps"><button type="button" data-save="csv">Cut list</button><button type="button" data-save="pdf">Drawings</button>'
      + '<button type="button" data-save="job-csv" title="Order-level CutRite/Ardis CSV across all pieces in this design">Job CSV</button>'
      + (cnc ? '<button type="button" data-save="dxf" title="Layered CNC DXF files for every machined, drilled, grooved or shaped part">CNC DXF</button>'
        + '<button type="button" data-save="mpr" title="HOMAG WoodWOP (.mpr) CNC programs for every machined part">WoodWOP</button>'
        + '<button type="button" data-save="cix" title="BiesseWorks (.cix) CNC programs for every machined part">Biesse</button>' : '')
      + '</div>'
    : '';
  return `<p class="make-sub" translate="no">${stock.length} × ${stock.width} mm · ✂ ${stock.kerf} mm</p>${sheets}${oversize}${band}${exportButtons}`;
}
