import type { MountEditorBindingsPorts } from './mount-editor-bindings.ports';
import type { ToolbarTitle } from '../../kit/presentation/toolbar-head';
import { lengthText, lengthWithUnit, unitSuffix } from '../../kit/presentation/length-unit-state';
import { createDoorsTitle } from '../../doors/presentation/door-titles';
import { MODS } from '../../furniture/domain/wardrobe/catalog.js';
import { fitting } from '../../design/domain/wardrobe/fittings';
import { standsInRuns } from '../../design/domain/furniture/furniture-traits';
import { kitchenAlong } from '../../furniture/domain/kitchen/kitchen-runs';
import { studioBounds, wallFace } from '../../design/domain/studio/studio';
import type { Studio } from '../../design/domain/studio/studio';
import { builtInKind, builtInName, builtInSize } from '../../room/domain/room-part-tools';
import { wallUtilitySpec } from '../../design/domain/studio/wall-utilities';
import { fixtureKind } from '../../design/domain/studio/fixtures/fixture-kinds';
import { furnishingKind } from '../../design/domain/studio/furnishings/furnishing-kinds';
import { createRunFit } from '../../layout/application/commands/run-fit';
import type { PlacingBoard } from '../../doors/presentation/door-mode.ports';
import { requireStudioCtx, type StudioContext } from '../../catalogue/domain/studio-context';

type Ports = Pick<MountEditorBindingsPorts, 'model' | 'selectionState' | 'inspector' | 'geometry'> & {
  /** Select several (editor-tools.ts): the pieces picked, null while it is off, and the way out of it. */
  readonly tools: { several(): readonly number[] | null; leave(): void };
  /** The board being placed for doors (door-mode.ts), and the step back out of it. */
  readonly doors: { placing(): PlacingBoard | null; back(): boolean };
};

/** "220 × 230 × 60 cm": sizes in the person's unit, the unit said once. */
const sizes = (...cm: number[]) => cm.map(lengthText).join(' × ') + unitSuffix();
const capital = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);

/**
 * What a selection is called: on a phone in the toolbar's name line (toolbar-head.ts), beside the left bar as the steps of
 * the switch at the top (view-modes.ts). And its size, what the bar is when nothing is selected, and the way back from a
 * part to what it is part of: the same steps Escape takes.
 */
export function createSelectionTitle({ studioCtx, model, selectionState, inspector, geometry, tools, doors }: Ports & { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createSelectionTitle');
  const { runLength } = createRunFit({ studioCtx }), doorsTitle = createDoorsTitle({ studioCtx });
  const pieces = () => model.scene.wardrobes;
  /** Nothing selected in Furniture: an empty room; a kitchen, one item; or all furniture, one piece as well as
   * several: the bar is the room's, with Add furniture first, and a piece's own only while it is selected. */
  function unselected(): string {
    const all = pieces();
    if (!all.length) return 'none';
    if (tools.several()) return 'several';
    return all.length > 1 && all.every(piece => standsInRuns(piece.state)) && kitchenAlong(all, all[0]!).length === all.length ? 'run' : 'all';
  }
  /** Inside, wall face to wall face: the walls stand half their thickness inside the outline the bounds give. */
  function roomSize(): readonly number[] {
    const studio = model.scene.studio, bounds = studio && studioBounds(studio), thick = studio?.walls[0]?.thickness ?? 0;
    return bounds ? [bounds.x1 - bounds.x0 - 2 * thick, bounds.z1 - bounds.z0 - 2 * thick] : [];
  }
  function room(): ToolbarTitle {
    const size = roomSize();
    return size.length ? { name: 'Room', detail: sizes(...size) } : { name: 'Room' };
  }
  /** A wall inside the room, a door's or window's leaf, a room piece's footprint; none for what is known by its height. */
  function roomPartSize(studio: Studio, chosen: { kind: string; id: string }): readonly number[] {
    const { kind, id } = chosen;
    if (kind === 'wall') {
      const wall = studio.walls.find(w => w.id === id), face = wall && wallFace(studio, wall);
      return wall && face ? [face.length, wall.height] : [];
    }
    if (kind === 'opening') {
      const opening = studio.openings.find(o => o.id === id);
      return opening && !wallUtilitySpec(opening.kind) ? [opening.width, opening.height] : [];
    }
    const piece = kind === 'fixture' ? studio.fixtures?.find(f => f.id === id) : kind === 'furnishing' ? studio.furnishings?.find(f => f.id === id) : undefined;
    return piece ? [piece.width, piece.depth] : [];
  }
  /** A part of the room by what it is and the size a person knows it by: a wall inside the room, a door's leaf, a
   * utility's height off the floor, a built-in's lowest point, a piece's type and footprint. */
  function roomPart(studio: Studio, chosen: { kind: string; id: string }): ToolbarTitle {
    const size = roomPartSize(studio, chosen);
    if (chosen.kind === 'wall') return { name: 'Wall', detail: size.length ? sizes(...size) : undefined };
    if (chosen.kind === 'opening') {
      const opening = studio.openings.find(o => o.id === chosen.id), utility = opening && wallUtilitySpec(opening.kind);
      if (!opening) return { name: 'Opening' };
      return utility ? { name: utility.name, detail: lengthWithUnit(opening.sill) + ' from the floor' } : { name: capital(opening.kind), detail: sizes(...size) };
    }
    if (chosen.kind === 'ceiling') {
      const ceiling = studio.ceilings?.find(c => c.id === chosen.id);
      if (!ceiling) return { name: 'Ceiling' };
      const kind = builtInKind(studio, ceiling), size = builtInSize(studio, ceiling), name = builtInName(kind);
      if (kind === 'slope') return { name, detail: lengthWithUnit(size.low) + ' high at the wall' };
      if (kind === 'stairs' || kind === 'landing') return { name, detail: lengthWithUnit(size.low) + ' high at the low end' };
      if (kind === 'pillar' || kind === 'boxing') return { name, detail: sizes(size.width, size.depth) };
      return { name, detail: lengthWithUnit(size.low) + ' from the floor' };
    }
    const piece = chosen.kind === 'fixture' ? studio.fixtures?.find(f => f.id === chosen.id) : studio.furnishings?.find(f => f.id === chosen.id);
    const kind = piece && (chosen.kind === 'fixture' ? fixtureKind(piece.kind) : furnishingKind(piece.kind));
    if (!piece || !kind) return { name: capital(chosen.kind) };
    const type = kind.types.length > 1 ? kind.types.find(t => t.id === piece.type)?.name : undefined;
    return { name: kind.name, detail: (type ? type + ' · ' : '') + sizes(...size) };
  }
  /** The sizes a person knows the selection by, in centimetres; none where it has none of its own. A door's are its piece's. */
  function size(selection: string): readonly number[] {
    const { scene: { studio } } = model, part = selectionState.room;
    if (selectionState.viewMode === 'studio') return part ? studio ? roomPartSize(studio, part) : [] : roomSize();
    if (!pieces().length || !selectionState.focusOn || selection === 'divider') return [];
    const { state, chosen } = model.activeCabinet(), bay = geometry.widths()[chosen.bay];
    if (selection === 'shelf') return bay ? [bay] : [];
    if (selection !== 'item') return [state.w, state.h, state.d];
    const item = state.secs[chosen.bay]?.[chosen.item];
    return item && bay ? [bay, item.h] : [];
  }
  /** What is chosen by its names, from the whole to the part; none: nothing is. */
  function path(selection: string): string[] {
    if (selectionState.room || tools.several()) return [describe(selection).name];
    if (selectionState.viewMode === 'studio' || !selectionState.focusOn || !pieces().length) return [];
    const { name } = model.activeCabinet();
    return selectionState.leaf || ['item', 'shelf', 'divider'].includes(selection) ? [name, describe(selection).name] : [name];
  }
  /** Goes back along those names: to the first of them, the piece that what is chosen is part of, or to nothing chosen. */
  function backTo(names: number) {
    if (names) inspector.selectCabinet(model.activeCabinet().id);
    else if (tools.several()) tools.leave();
    else if (selectionState.room) selectionState.change({ room: null });
    else inspector.clearFocus();
  }
  function describe(selection: string): ToolbarTitle {
    const all = pieces(), studio = model.scene.studio, chosen = selectionState.room;
    if (selection === 'none') return { ...room(), name: 'Empty room' };
    if (selection === 'studio') return room();
    if (selection === 'all') { const size = room().detail; return { name: 'All furniture', detail: (all.length === 1 ? '1 piece' : all.length + ' pieces') + (size ? ' in a ' + size + ' room' : '') }; }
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
      return { ...roomPart(studio, chosen), up: true };
    }
    if (!all.length) return room();
    const piece = model.activeCabinet(), { state, chosen: at } = piece, focused = selectionState.focusOn;
    if (selection === 'make') return { name: 'Make', detail: piece.name };
    const inside = 'In ' + piece.name, bay = geometry.widths()[at.bay];
    if (selection === 'placing' || selection === 'leaf') {
      return doorsTitle(state, geometry.widths(), selection, selectionState.leaf?.key ?? null, doors.placing());
    }
    if (selection === 'divider') return { name: 'Divider', detail: piece.name, up: true };
    if (selection === 'shelf') return { name: 'Shelf', detail: bay ? inside + ' · ' + lengthWithUnit(bay) + ' wide' : piece.name, up: true };
    if (selection === 'item') {
      const item = state.secs[at.bay]?.[at.item];
      const name = item ? fitting(item.k)?.menu?.label ?? (MODS as Record<string, { n: string }>)[item.k]?.n ?? 'Fitting' : 'Fitting';
      return { name, detail: item && bay ? inside + ' · ' + sizes(bay, item.h) : piece.name, up: true };
    }
    return { name: piece.name, detail: sizes(state.w, state.h, state.d), up: focused };
  }
  /** Back to what the selection is part of: a door or a shelf board lets go first, then a fitting, then the piece. */
  function up() {
    if (selectionState.room && selectionState.viewMode === 'studio') { selectionState.change({ room: null }); return; }
    if (tools.several()) { tools.leave(); return; }
    if (!pieces().length) return;
    const { chosen } = model.activeCabinet();
    if (doors.back()) return;
    if (selectionState.leaf) selectionState.toFurniture({ leaf: null });
    else if (selectionState.board) selectionState.toFurniture({ board: null });
    else if (chosen.item >= 0 || chosen.divider >= 0) inspector.goUp('section');
    else if (selectionState.deep && selectionState.focusOn) inspector.goUp('wardrobe');
    else inspector.clearFocus();
  }
  return { unselected, describe, size, path, backTo, up };
}
