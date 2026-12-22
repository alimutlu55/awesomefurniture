import { USUAL_TAPE_MM } from '../make/make-construction';
import type { PieceMaking } from './piece-making';

/** What someone gets, in a few short lines, and the trade's words for it. */
export interface QualityWords { readonly lines: readonly string[]; readonly trade: readonly string[] }

/** A card is read in a few seconds: no more lines than this. */
const MOST_LINES = 4;
const each = <T>(values: readonly T[]): T[] => [...new Set(values)];

type Share = 'all' | 'some' | 'none';
const share = (soft: number, count: number): Share => soft === count ? 'all' : soft ? 'some' : 'none';
/** How the drawers and the doors shut, in one line; undefined where the pieces have neither. */
function shutting(drawers: Share | undefined, doors: Share | undefined): string | undefined {
  if (!drawers && !doors) return undefined;
  const what = drawers && doors ? 'Drawers and doors' : drawers ? 'Drawers' : 'Doors', all = each([drawers, doors].filter(s => s !== undefined));
  if (all.length === 1 && all[0] !== 'some') return all[0] === 'all' ? `${what} close softly by themselves` : `You push the ${what.toLowerCase()} shut`;
  if (drawers === 'none' && doors === 'all') return 'Doors close softly, you push the drawers shut';
  if (drawers === 'all' && doors === 'none') return 'Drawers close softly, you push the doors shut';
  return `Some ${what.toLowerCase()} close softly by themselves`;
}

/**
 * How pieces are made, said for someone who does not build furniture: what a hand notices first, true of these pieces
 * and silent about what they do not have. The back, seen by nobody and in no price difference (quality-prices.ts), is said
 * only of pieces with no drawers to speak of. Then the same in trade words, the back always among them.
 */
export function qualityWords(pieces: readonly PieceMaking[]): QualityWords {
  const drawers = pieces.flatMap(p => p.drawers ?? []), doors = pieces.flatMap(p => p.doors ?? []), backs = pieces.flatMap(p => p.back ?? []);
  const sum = (of: 'count' | 'soft') => doors.reduce((total, d) => total + d[of], 0), thick = Math.max(0, ...pieces.map(p => p.edgesMm ?? 0));
  const loads = drawers.flatMap(d => d.loadKg ?? []), least = Math.min(...loads), most = Math.max(...loads), boxes = drawers.filter(d => d.ownBoard);
  const lines = [
    shutting(drawers.length ? share(drawers.filter(d => d.soft).length, drawers.length) : undefined, doors.length ? share(sum('soft'), sum('count')) : undefined),
    loads.length && loads.length === drawers.length ? least === most ? `Up to ${most} kg in each drawer` : `${least} to ${most} kg in each drawer` : undefined,
    boxes.length && boxes.length === drawers.length && each(boxes.map(d => d.board)).length === 1 ? `Drawers made of ${boxes[0]!.board}` : undefined,
    thick > USUAL_TAPE_MM ? 'Thicker edges that take knocks' : undefined,
    backs.length && !drawers.length ? backs.every(b => b.grooved) ? 'The back sits in a groove, no nails' : backs.some(b => b.grooved) ? 'Some backs sit in a groove, no nails' : 'The back is nailed on' : undefined,
  ].filter(line => line !== undefined);
  return {
    lines: lines.slice(0, MOST_LINES),
    trade: [
      ...each(drawers.map(d => d.runner)),
      ...each(drawers.map(d => `Drawer boxes: ${d.board}, ${d.wallsMm.join(' and ')} mm, ${d.built}`)),
      ...(thick > USUAL_TAPE_MM ? [`Edges people touch: ${thick} mm`] : thick ? [`Edges: ${thick} mm`] : []),
      ...each(backs.map(b => `Back: ${b.label.toLowerCase()}`)),
    ],
  };
}
