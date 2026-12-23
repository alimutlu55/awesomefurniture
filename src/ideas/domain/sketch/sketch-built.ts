import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';
import { interiorOf } from '../../../furniture/domain/interior/interior';
import { wardrobePanelThickness } from '../../../furniture/domain/wardrobe/carcass';
import type { SketchRect } from '../../../design/domain/sketch/sketch';
import { isShelf } from './sketch-objects';

import type { StudioContext } from '../../../catalogue/domain/studio-context';
const built = new WeakMap<EditorDesign, readonly SketchRect[]>();

/**
 * The boards a piece is built with that nobody drew: a fitting standing clear of any board is closed with its own (over a
 * stack of drawers, over a rail, under a rack). In the drawing's centimetres (`box`: its outer box), so the sheet shows the
 * piece as it will stand. A shelf's own board is the shelf, drawn already.
 */
export function builtBoards(studioCtx: StudioContext, design: EditorDesign, box: SketchRect): readonly SketchRect[] {
  const at = (r: SketchRect) => ({ x0: box.x0 + r.x0, x1: box.x0 + r.x1, y0: box.y0 + r.y0, y1: box.y0 + r.y1 });
  let boards = built.get(design);
  if (!boards) {
    const t = wardrobePanelThickness(studioCtx, design);
    let left = t;
    boards = interiorOf(studioCtx, design).flatMap(bay => {
      const x = left, items = design.secs[bay.index] ?? [];
      left += bay.width + t;
      return bay.boards.flatMap(b => 'item' in b.owner && !isShelf({ k: items[b.owner.item]!.k, w: undefined }) ? [{ x0: x + b.x0, x1: x + b.x1, y0: b.y0, y1: b.y1 }] : []);
    });
    built.set(design, boards);
  }
  return boards.map(at);
}
