import { emptyCarcass, type PiecePreset } from '../../domain/furniture/piece-presets';
import { presetPiece } from '../../domain/furniture/new-storage-piece';
import { cabinetBoards } from '../../domain/drawings/cabinet-boards';
import { esc } from './editor-format.js';
import { requireStudioCtx, type StudioContext } from '../../domain/catalog/studio-context';

const f1 = (n: number) => n.toFixed(1);

/** The cards of the studio's storage pieces. */
export function createPiecePresetArt({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createPiecePresetArt');

  /** A preset's card: the front of a new piece of it to scale, drawn from the piece as it opens (the one preset builder,
   * new-storage-piece.ts `presetPiece`): its carcass boards, then its doors and drawer fronts over them, each front with its
   * handle (a drawer's across its middle, a door's on the edge nearer the piece's middle), in the Add sheet's product style,
   * at `size` (the size it starts at; default: the preset's own). Pieces up to 130 cm tall share one scale, so a chest reads
   * lower than a cabinet; a taller one (a dressing unit) is drawn to the card's height, never past it. */
  function piecePresetArt(preset: PiecePreset, size: { readonly w: number; readonly h: number } = preset.size): string {
    const W = 146, H = 110, pad = 14, { w, h } = size, scale = Math.min((W - 2 * pad - 10) / w, (H - 2 * pad) / Math.max(130, h));
    const fw = w * scale, fh = h * scale, x = (W - fw) / 2 - 5, y = H - pad - fh;
    const X = (cm: number) => x + cm * scale, Y = (cm: number) => y + fh - cm * scale;
    const built = cabinetBoards(studioCtx, presetPiece(studioCtx, preset, size)), isBack = (b: typeof built[number]) => b.stock === 'back' || b.role === 'back';
    const boards = built.filter(b => !isBack(b)), backs = built.filter(isBack);
    const face = (b: typeof boards[number], fill: string, stroke: string) =>
      `<rect x="${f1(X(b.x0))}" y="${f1(Y(b.y1))}" width="${f1((b.x1 - b.x0) * scale)}" height="${f1((b.y1 - b.y0) * scale)}" fill="${fill}" stroke="${stroke}" stroke-width=".6"/>`;
    const fronts = boards.filter(b => b.stock === 'front' || b.stock === 'door').sort((a, b) => a.z1 - b.z1);
    const carcass = boards.filter(b => !fronts.includes(b)).map(b => face(b, '#d9bd91', '#9c7b52')).join('');
    const handles = fronts.map(b => {
      if (b.behindDoor) return '';
      if (b.stock === 'front') return `<path d="M${f1(X((b.x0 + b.x1) / 2) - 5)} ${f1(Y((b.y0 + b.y1) / 2))}h10" stroke="#7d6040" stroke-width="1.6" stroke-linecap="round"/>`;
      const edge = Math.abs(b.x0 - w / 2) < Math.abs(b.x1 - w / 2) ? b.x0 + 3 : b.x1 - 3, mid = Math.min(b.y1 - 6, (b.y0 + b.y1) / 2 + 8);
      return `<path d="M${f1(X(edge))} ${f1(Y(mid))}v7" stroke="#7d6040" stroke-width="1.6" stroke-linecap="round"/>`;
    }).join('');
    const side = `<path d="M${f1(x + fw)} ${f1(y + fh)}l10 -6V${f1(y - 6)}L${f1(x + fw)} ${f1(y)}Z" fill="#ad8a5e"/>`;
    const top = `<path d="M${f1(x)} ${f1(y)}l10 -6h${f1(fw)}l-10 6Z" fill="#e0c49b"/>`;
    // One back behind it all, or, over a bay open to the floor, down to where the back stops (open-floor.ts).
    const back = (backs.some(b => b.overFeet) ? backs : [{ x0: 0, x1: w, y0: 0, overFeet: undefined }]).map(b => {
      const low = b.overFeet ? b.y0 : 0;
      return `<rect x="${f1(X(b.x0))}" y="${f1(y)}" width="${f1((b.x1 - b.x0) * scale)}" height="${f1((h - low) * scale)}" fill="#c9a97a"/>`;
    }).join('');
    return `<svg class="product-art shape-art" viewBox="0 0 ${W} ${H}" aria-hidden="true">${side}${top}${back}${carcass}`
      + `${fronts.map(b => face(b, '#e3c89f', '#9c7b52')).join('')}${handles}</svg>`;
  }

  /** Each card's picture, drawn once: its piece is built for it, and the sheet opens often. */
  const pictures = new Map<string, string>();
  function picture(p: PiecePreset, size: ReturnType<PresetStartOf>, empty: boolean): string {
    const key = [p.id, empty, size.w, size.h].join();
    if (!pictures.has(key)) pictures.set(key, piecePresetArt(empty ? emptyCarcass(p) : p, size));
    return pictures.get(key)!;
  }

  const card = (p: PiecePreset, startOf: PresetStartOf, empty: boolean) =>
    `<button type="button" class="shape-product" data-add-piece="${esc(p.id)}"${empty ? ' data-add-empty' : ''} data-product-category="${esc(p.category)}" hidden`
    + ` title="${esc(empty ? 'An empty carcass, nothing fitted' : p.name + ' · ' + p.description)}">${picture(p, startOf(p.id), empty)}`
    + `<span>${esc(empty ? 'Empty carcass' : p.name)}</span></button>`;

  /** One Add-sheet card per storage piece the business offers (the offer's `storagePresets`, its own ones included, B63),
   * tagged with its category (furniture-taxonomy.ts) and drawn at the size it starts at as it is built; after each category's
   * pieces, its empty carcass: its first piece with nothing fitted (C5). */
  const piecePresetButtons = (presets: readonly PiecePreset[], startOf: PresetStartOf) => presets
    .map((p, i) => card(p, startOf, false) + (presets.slice(i + 1).some(q => q.category === p.category) ? ''
      : card(presets.find(q => q.category === p.category)!, startOf, true))).join('');
  return { piecePresetArt, piecePresetButtons };
}

/** The outer size (cm) a new storage piece of a preset starts at (`storagePieceSize`, catalog/stamp.ts). */
export type PresetStartOf = (id: string) => { readonly w: number; readonly h: number; readonly d: number };
