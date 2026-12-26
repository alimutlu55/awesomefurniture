import type { FurnitureDesign } from '../../design/domain/furniture/furniture-traits';
import { furnitureModule } from '../../furniture/domain/furniture';
import { resolveShape } from '../../furniture/domain/wardrobe/shape/wardrobe-shape';
import { decorateMeasurementBadge } from '../../kit/presentation/components/measurement-badge';
import { requireStudioCtx, type StudioContext } from '../../catalogue/domain/studio-context';
/** A dimension label that can be dragged, within the studio's limits. */
export function createDimensionScrubberLabel({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createDimensionScrubberLabel');
  /** The label of one of a piece's own sizes becomes the shared measurement control, within the limits of the furniture it
   * measures (a wall cabinet's width is not a wardrobe's). Depth only reads, so taps reach the model: seen from the front
   * its label lies across the fittings, and it is set in Size. */
  function decorateDimensionScrubber(el: HTMLElement, design: FurnitureDesign & { d: number }) {
      const key = ['w', 'd', 'h', 'h-left', 'h-right'].find(k => el.classList.contains('scrub-' + k));
      if (!key) return;
      const { top } = resolveShape(studioCtx, design), ends: Partial<Record<string, number>> = { 'h-left': top[0]!.y, 'h-right': top[top.length - 1]!.y };
      const size = key.charAt(0) as 'w' | 'h' | 'd', value = ends[key] ?? design[size];
      const module = furnitureModule(design), [min, max] = module.sizes(studioCtx, design)[size];
      const noun = module.noun.charAt(0).toUpperCase() + module.noun.slice(1);
      el.dataset.scrubDimension = key;
      decorateMeasurementBadge(el, { id: key, value, orientation: size === 'h' ? 'vertical' : 'horizontal',
          label: key === 'w' ? noun + ' width' : key === 'd' ? noun + ' depth'
              : key === 'h-left' ? noun + ' left height' : key === 'h-right' ? noun + ' right height' : noun + ' height',
          min, max, readOnly: key === 'd' });
  }
  return { decorateDimensionScrubber };
}

/** Interactive pills must remain above the toolbar even after zooming. */
export function scrubberBottom(el: HTMLElement, canvas: { top: number; height: number }, toolbar: () => { top: number; height: number }) {
    if (!el.classList.contains('measurement-badge')) return 56;
    const bar = toolbar();
    return bar.height ? Math.max(8, canvas.top + canvas.height - bar.top + 8) : 8;
}
