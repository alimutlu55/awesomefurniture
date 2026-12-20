import type { MountEditorBindingsPorts } from './mount-editor-bindings.ports';
import type { ToolbarTitle } from './toolbar-head';
import { lengthText, lengthWithUnit, unitSuffix } from './length-unit-state';
import { chosenLeaf } from './selection-state.js';
import { boardHeld } from './board-focus';
import { MODS } from '../../domain/wardrobe/catalog.js';
import { fitting } from '../../domain/wardrobe/fittings';
import { furnitureContexts } from '../../domain/wardrobe/contextual-actions.js';
import { standsInRuns } from '../../domain/furniture/furniture';
import { kitchenAlong } from '../../domain/kitchen/kitchen-runs';
import { selectedPiece } from '../../domain/pieces/pieces';
import { studioBounds, wallLine } from '../../domain/studio/studio';
import { runLength } from '../../application/commands/run-fit';
import { hungFrontAt } from '../../domain/drawings/fronts';

type Ports = Pick<MountEditorBindingsPorts, 'model' | 'selectionState' | 'inspector' | 'geometry'> & {
  /** Select several (editor-tools.ts): the pieces picked, null while it is off, and the way out of it. */
  readonly tools: { several(): readonly number[] | null; leave(): void };
};

/** "220 × 230 × 60 cm": sizes in the person's unit, the unit said once. */
const sizes = (...cm: number[]) => cm.map(lengthText).join(' × ') + unitSuffix();
const capital = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);
const isPiece = (selection: string) => (furnitureContexts as readonly string[]).includes(selection);

/**
 * What the toolbar's name line says of a selection (toolbar-head.ts), what its bar is when nothing is selected, the tool
 * it marks as the next thing to do, and the way back from a part to what it is part of: the same steps Escape takes.
 */
export function createSelectionTitle({ model, selectionState, inspector, geometry, tools }: Ports) {
  const pieces = () => model.scene.wardrobes;
  /** Nothing selected in Furniture: an empty room; one piece, whose bar stays; a kitchen, one item; or all furniture. */
  function unselected(pieceContext: () => string): string {
    const all = pieces();
    if (!all.length) return 'none';
    if (tools.several()) return 'several';
    if (all.length === 1) return pieceContext();
    return all.every(piece => standsInRuns(piece.state)) && kitchenAlong(all, all[0]!).length === all.length ? 'run' : 'all';
  }
  function room(): ToolbarTitle {
    // Inside, wall face to wall face: the walls stand half their thickness inside the outline the bounds give.
    const studio = model.scene.studio, bounds = studio && studioBounds(studio), thick = studio?.walls[0]?.thickness ?? 0;
    return bounds ? { name: 'Room', detail: sizes(bounds.x1 - bounds.x0 - 2 * thick, bounds.z1 - bounds.z0 - 2 * thick) } : { name: 'Room' };
  }
  function describe(selection: string): ToolbarTitle {
    const all = pieces(), studio = model.scene.studio, chosen = selectionState.room;
    if (selection === 'none') return { ...room(), name: 'Empty room' };
    if (selection === 'studio') return room();
    if (selection === 'all') { const size = room().detail; return { name: 'All furniture', detail: all.length + ' pieces' + (size ? ' in a ' + size + ' room' : '') }; }
    if (selection === 'run') {
      const run = runLength(model.scene);
      const length = run && lengthWithUnit(run.length);
      return { name: 'Kitchen', detail: !run ? all.length + ' pieces' : 'One item · ' + (!run.wall ? length : run.length > run.wall - .1 ? length + ', wall to wall' : length + ' on a ' + lengthWithUnit(run.wall) + ' wall') };
    }
    if (selection === 'several') {
      const ids = tools.several() ?? [], picked = ids.length, names = ids.map(id => all.find(piece => piece.id === id)?.name).filter(Boolean).join(', ');
      return { name: !picked ? 'Select pieces' : picked === 1 ? '1 piece' : picked + ' pieces', detail: names || 'Tap the furniture to pick it', up: true };
    }
    if (chosen && studio && selectionState.viewMode === 'studio') {
      if (chosen.kind === 'wall') {
        const wall = studio.walls.find(w => w.id === chosen.id), line = wall && wallLine(studio, wall);
        return { name: 'Wall', detail: wall && line ? sizes(line.length, wall.height) : undefined, up: true };
      }
      const piece = selectedPiece(studio, chosen) as { type?: { name?: string } } | undefined;
      return { name: piece?.type?.name ?? capital(chosen.kind === 'opening' ? studio.openings.find(o => o.id === chosen.id)?.kind ?? 'opening' : chosen.kind), up: true };
    }
    if (!all.length) return room();
    const piece = model.activeCabinet(), state = piece.state, focused = selectionState.focusOn;
    if (selection === 'make') return { name: 'Make', detail: piece.name };
    const inside = 'In ' + piece.name, bay = geometry.widths()[state.sel];
    if (selection === 'leaf') {
      const key = chosenLeaf(selectionState, model.scene.activeWardrobe, state), hinge = key ? hungFrontAt(state, key)?.hinge : undefined;
      return { name: 'Door', detail: hinge ? 'On ' + piece.name + ' · hinged ' + hinge : piece.name, up: true };
    }
    if (selection === 'divider') return { name: 'Divider', detail: piece.name, up: true };
    if (selection === 'shelf') return { name: 'Shelf', detail: bay ? inside + ' · ' + lengthWithUnit(bay) + ' wide' : piece.name, up: true };
    if (selection === 'item') {
      const item = state.secs[state.sel]?.[state.item], width = geometry.widths()[state.sel];
      const name = item ? fitting(item.k)?.menu?.label ?? (MODS as Record<string, { n: string }>)[item.k]?.n ?? 'Fitting' : 'Fitting';
      return { name, detail: item && width ? inside + ' · ' + sizes(width, item.h) : piece.name, up: true };
    }
    return { name: piece.name, detail: (!focused && all.length === 1 ? 'The only piece · ' : '') + sizes(state.w, state.h, state.d), up: focused };
  }
  /** Back to what the selection is part of: a door or a shelf board lets go first, then a fitting, then the piece. */
  function up() {
    if (selectionState.room && selectionState.viewMode === 'studio') { selectionState.room = null; inspector.update(true); return; }
    if (tools.several()) { tools.leave(); return; }
    if (!pieces().length) return;
    const state = model.activeCabinet().state, active = model.scene.activeWardrobe;
    if (chosenLeaf(selectionState, active, state)) { selectionState.leaf = null; inspector.update(); }
    else if (boardHeld(selectionState, active, state)) { selectionState.board = null; inspector.update(); }
    else if (state.item >= 0 || state.divider >= 0) inspector.goUp('section');
    else if (selectionState.deep && selectionState.focusOn) inspector.goUp('wardrobe');
    else inspector.clearFocus();
  }
  /** The tool marked as the next thing to do: a piece's inside while it is empty, Make once it holds something. */
  function main(selection: string): string | undefined {
    if (selection === 'all' || selection === 'run') return 'add';
    if (!isPiece(selection) || !pieces().length) return undefined;
    return model.activeCabinet().state.secs.every(items => !items.length) ? 'add-item' : 'make';
  }
  return { unselected, describe, up, main };
}
