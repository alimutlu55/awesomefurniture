import type { FurnitureDesign } from '../../design/domain/furniture/furniture-traits';
import { MIN_CABINET_DEPTH } from '../../design/domain/wardrobe/cabinet-limits';
import { furnitureModule, type FurnitureModule } from '../../furniture/domain/furniture';
import { resolveShape } from '../../furniture/domain/wardrobe/shape/wardrobe-shape';
import { currentLengthUnit } from '../../kit/presentation/length-unit-state';
import { plainNumber } from '../../kit/presentation/figures';
import { toCm } from '../../basics/domain/geometry/length-units';
import { decorateMeasurementBadge } from '../../kit/presentation/components/measurement-badge';
import { requireStudioCtx, type StudioContext } from '../../catalogue/domain/studio-context';
/** A dimension label that can be dragged, within the studio's limits. */
export function createDimensionScrubberLabel({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createDimensionScrubberLabel');
  /** Cabinet metadata adapts its rulers to the shared measurement control, within the limits of the furniture it
   * measures (a wall cabinet's width is not a wardrobe's). Without a design: a wardrobe's. Depth only reads, so taps
   * reach the model: seen from the front its label lies across the fittings, and it is set in Size. */
  function decorateDimensionScrubber(el: HTMLElement, design?: FurnitureDesign & { d: number }) {
      if (!el.classList.contains('dimension-scrubber')) return;
      const key = ['w', 'd', 'h', 'h-left', 'h-right'].find(k => el.classList.contains('scrub-' + k));
      if (!key) return;
      const height = key.startsWith('h'), top = design && height ? resolveShape(studioCtx, design).top : null;
      const value = design ? key === 'h-left' ? top![0]!.y : key === 'h-right' ? top![top!.length - 1]!.y
          : design[key as 'w' | 'h' | 'd'] : toCm(Number(plainNumber(el.textContent?.match(/[\d.,]+/)?.[0] ?? '')), currentLengthUnit());
      const module: FurnitureModule | null = design ? furnitureModule(design) : null, sizes = design && module ? module.sizes(studioCtx, design) : null;
      const noun = module ? module.noun.charAt(0).toUpperCase() + module.noun.slice(1) : 'Wardrobe';
      const [min, max] = sizes ? sizes[height ? 'h' : key as 'w' | 'd'] : key === 'w' ? [80, 400] : key === 'd' ? [MIN_CABINET_DEPTH, 80] : [40, 280];
      el.dataset.scrubDimension = key;
      decorateMeasurementBadge(el, { id: key, value, orientation: height ? 'vertical' : 'horizontal',
          label: key === 'w' ? noun + ' width' : key === 'd' ? noun + ' depth'
              : key === 'h-left' ? noun + ' left height' : key === 'h-right' ? noun + ' right height' : noun + ' height',
          min: height && !sizes ? 40 : min, max, readOnly: key === 'd' });
  }
  return { decorateDimensionScrubber };
}

/** Interactive pills must remain above the toolbar even after zooming. */
export function scrubberBottom(el: HTMLElement, canvas: { top: number; height: number }, toolbar: () => { top: number; height: number }) {
    if (!el.classList.contains('measurement-badge')) return 56;
    const bar = toolbar();
    return bar.height ? Math.max(8, canvas.top + canvas.height - bar.top + 8) : 8;
}
