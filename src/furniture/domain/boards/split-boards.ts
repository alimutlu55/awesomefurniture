import type { StudioContext } from '../../../catalogue/domain/studio-context';
import { fitsStock, type StockSheetSize } from '../make/stock-sheet';
import { wardrobePanelThickness } from '../wardrobe/carcass';
import { partitionPositions, type SectionDesign } from '../wardrobe/shape/wardrobe-shape';
import type { Board, MountedBoard } from './cabinet-boards';

/** Two partitions as far from the middle to within this are as far: sums of widths differ in their last digits. */
const EVEN = 1e-6;
/** The centre lines of the partitions between bays, from the left face. */
export const partitionLines = (studioCtx: StudioContext, design: SectionDesign): number[] =>
  partitionPositions(studioCtx, design).map(x => x + wardrobePanelThickness(studioCtx, design) / 2);

/**
 * A board across the piece from `x0` to `x1` (`make` builds it): one board, or, when that is larger than a stock sheet
 * (D9), split over the partition nearest the middle of the span (the left one of two as near), and again, until each piece
 * fits. A span with no partition left to split over, or only one at its end (under a step of the top), stays whole (the
 * manufacturing check refuses it). `sheet` is the piece's own (`stockSheetOf`).
 *
 * `gap` is how far each piece stops short of the partition's centre line. The back and the plinth rails meet on it
 * (0): the back is nailed or grooved into the partition as into the sides, and each rail end has its own bearer. The
 * top and the base stop at the partition's faces (half a board): it runs through between them, so each piece is joined
 * into its face like a shelf. Two boards sharing its 18 mm edge would leave 9 mm for each, and a connector 1 mm from a face.
 */
export function overPartitions(studioCtx: StudioContext, x0: number, x1: number, lines: readonly number[], decor: string, sheet: StockSheetSize, make: (x0: number, x1: number) => MountedBoard, gap = 0): MountedBoard[] {
  // No piece shorter than 5 cm is left at an end: any riser is thinner.
  const whole = make(x0, x1), inside = lines.filter(x => x - gap > x0 + 5 && x + gap < x1 - 5);
  if (!inside.length || fitsStock(studioCtx, Math.round(whole.cut.length * 10), Math.round(whole.cut.width * 10), decor, sheet)) return [whole];
  const middle = (x0 + x1) / 2, at = inside.reduce((a, b) => Math.abs(b - middle) < Math.abs(a - middle) - EVEN ? b : a);
  return [...overPartitions(studioCtx, x0, at - gap, lines, decor, sheet, make, gap), ...overPartitions(studioCtx, at + gap, x1, lines, decor, sheet, make, gap)];
}
/** The partition lines a run of split boards meets at: between each board and the next. */
export const seamsOf = (boards: readonly Board[]) => boards.slice(0, -1).map((b, i) => (b.x1 + boards[i + 1]!.x0) / 2);
export const near = (lines: readonly number[], x: number) => lines.some(v => Math.abs(v - x) < .01);
