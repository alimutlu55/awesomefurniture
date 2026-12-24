import { requireStudioCtx, type StudioContext } from '../../catalogue/domain/studio-context';
import type { EditorDesign } from '../../design/domain/wardrobe/editor-design';
import type { DesignerPalette } from '../../catalogue/domain/materials/designer-palettes';
import { paletteMaterials } from '../../catalogue/domain/material-items';
import { resolveMaterials } from '../../catalogue/domain/materials/configured-materials';
import { getDecor, swatchPicture } from '../../catalogue/domain/materials/decor-catalog';
import { handleFinishDef } from '../../catalogue/domain/wardrobe/handles';
import { createCardRail } from '../../kit/presentation/card-rail';
import { esc } from '../../kit/presentation/editor-format.js';
import { card, framed } from '../../kit/presentation/section-parts';

export interface PaletteRailPorts {
  readonly studioCtx: StudioContext;
  readonly document: Document;
  /** The palettes the business can make. */
  readonly palettes: readonly DesignerPalette[];
  use(id: string): void;
}

/** The boards and the metal of a piece that are chosen to go together, in one row of cards: beside the room. */
export function createPaletteRail({ studioCtx, document, palettes, use }: PaletteRailPorts) {
  requireStudioCtx(studioCtx, 'createPaletteRail');
  const host = document.createElement('div');
  host.className = 'palette-rail bar-only';
  let drawn: string | undefined;
  const half = (id: string) => {
    const sku = getDecor(studioCtx, id), picture = swatchPicture(sku);
    return `<span style="background-color:${esc(sku.pbr.baseHex)}">${picture ? `<img src="${esc(picture)}" alt="" loading="lazy" decoding="async">` : ''}</span>`;
  };
  const board = (materials: ReturnType<typeof paletteMaterials>) => [materials.carcassDecorId, materials.frontDecorId];
  function has(piece: EditorDesign, palette: DesignerPalette) {
    const now = resolveMaterials(piece), its = paletteMaterials(palette, piece);
    return board(its).join() === board(now).join() && its.handleFinish === now.handleFinish;
  }
  function draw(design: EditorDesign) {
    host.replaceChildren(createCardRail(document, { title: 'Palettes', about: 'Body, fronts and metal chosen to go together', cards: palettes.map(palette => {
      const materials = paletteMaterials(palette, design);
      return card({ attributes: `data-palette="${esc(palette.id)}"`, name: palette.name, note: handleFinishDef(studioCtx, materials.handleFinish).name, on: false,
        art: framed(`<span class="palette-boards">${board(materials).map(id => id ? half(id) : '').join('')}</span>`), press: { icon: 'brush', label: 'Use palette' } });
    }) }));
  }
  host.addEventListener('click', event => {
    const id = (event.target as HTMLElement).closest<HTMLElement>('[data-palette]')?.dataset.palette;
    if (id) use(id);
  });
  return {
    host,
    /** The palettes as this piece takes them, with the one marked that all of `pieces` have: those a press goes to. */
    render(design: EditorDesign, pieces: readonly EditorDesign[], wanted: boolean) {
      host.hidden = !wanted || !palettes.length;
      if (host.hidden) return;
      if (drawn !== (design.product ?? '')) { drawn = design.product ?? ''; draw(design); }
      for (const shown of host.querySelectorAll<HTMLElement>('[data-palette]')) {
        const palette = palettes.find(({ id }) => id === shown.dataset.palette)!;
        shown.setAttribute('aria-pressed', String(pieces.length > 0 && pieces.every(piece => has(piece, palette))));
      }
    },
  };
}
