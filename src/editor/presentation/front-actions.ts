import { frontCapabilities, frontLeafCount, type PartCapabilities } from '../../doors/domain/front-capabilities';
import type { FrontTypeKey } from '../../design/domain/wardrobe/front-settings';
import { leafKey, parseLeafKey } from '../../furniture/domain/wardrobe/front-styles';
import type { DoorSide } from '../../furniture/domain/wardrobe/door-groups';
import { hungFrontAt, itemFrontTools, opensAFront } from '../../furniture/domain/drawings/fronts';
import { slidingLeaves, slidingOpener } from '../../furniture/domain/wardrobe/sliding-doors';
import { fittingHingeSide } from '../../furniture/domain/kitchen/fitting-fronts';
import type { EditorItem } from '../../design/domain/wardrobe/editor-design';
import type { Changes } from '../../editing/application/changes';
import type { Selection } from '../../editing/application/selection';
import type { EditorModel } from '../../editing/application/projects/editor-model.js';
import type { createDesignCommands } from '../../planner/application/commands/design-commands';
import { doorFacts } from '../../checks/domain/drawings/door-facts';
import { doorFactsHtml } from '../../checks/presentation/door-facts';
import { createFrontPanels } from '../../doors/presentation/front-panel';
import { createLeafPopovers } from '../../doors/presentation/leaf-popovers';
import { doorFrontKey, type FrontMotionState } from '../../view-3d/presentation/front-motion-state';
import { drawingInputOf } from '../../layout/application/scene-input';
import { type StudioContext, requireStudioCtx } from '../../catalogue/domain/studio-context';
import { boardCapabilities, fittingCapabilities, pieceCapabilities } from '../../furniture/domain/part-capabilities';
import { furnitureContexts, roomPieceContexts } from '../../layout/domain/pieces/contextual-actions.js';
import type { Capabilities } from '../../layout/domain/pieces/piece-model';
import { cabinetPiece, selectedPiece } from '../../layout/domain/pieces/pieces';
import type { ShelfHold } from '../../furniture/domain/interior/shelf-hold';
import { pinsRefusal } from '../../furniture/domain/interior/shelf-hold';

type Model = Pick<EditorModel, 'scene' | 'activeCabinet'>;
export interface LeafActionPorts {
    readonly selectionState: Selection;
    readonly changes: Pick<Changes, 'together'>;
    readonly model: Model;
    readonly commands: Pick<ReturnType<typeof createDesignCommands>, 'flipLeafHinge' | 'setOpeningLeaves' | 'setFrontType' | 'setLeafStyle' | 'setLeafHandle' | 'setLeafDecor' | 'joinDoor' | 'separateDoors' | 'takeDoorOff'>
        & Partial<Pick<ReturnType<typeof createDesignCommands>, 'editItem'>>;
    /** Opens a section of the settings panel, as the toolbar's own tools do. */
    readonly openControls: (key: string) => void;
    readonly $: (selector: string) => HTMLElement | null;
    readonly frontMotion: FrontMotionState;
    /** What the business offers: the leaf and drawer popovers list it (B68). */
    readonly studioCtx: StudioContext;
}

/** The chosen leaf's key in the active wardrobe, or null. */
const chosen = ({ selectionState }: { selectionState: Pick<Selection, 'leaf'> }) => selectionState.leaf?.key ?? null;
/** The front that moves when the chosen leaf is opened: its own, or the sliding leaf that slides over one that stays. */
const opensWith = (wardrobe: number, key: string, sliding: ReturnType<typeof slidingLeaves>) =>
    doorFrontKey(wardrobe, parseLeafKey(key) ? key : 'sliding:' + slidingOpener(sliding, Number(key.split(':')[1])));
/** The toolbar's context while a door leaf is chosen ('leaf'), else undefined. */
export const leafContext = (selectionState: Pick<Selection, 'leaf'>) => selectionState.leaf ? 'leaf' as const : undefined;

/**
 * Runs a chosen leaf's tool (contextual-actions `leaf`): hang it on its other side, split its opening into that many leaves
 * (the leaf stays chosen, or the last one left when it is gone), join it with the door beside it, part it again, take it
 * off, or open its Front (style and handle) or Finish panel. False when `key` is not a leaf tool or no leaf is chosen.
 */
export function leafAction(key: string, ports: LeafActionPorts): boolean {
    const key0 = chosen(ports);
    if (key === 'leaf-open' && key0) return ports.frontMotion.start([opensWith(ports.model.scene.activeWardrobe, key0, slidingLeaves(ports.studioCtx, ports.model.activeCabinet().state))]);
    const leaf = key0 ? parseLeafKey(key0) : undefined;
    // A sliding leaf's style and finish are its piece's, in Fronts; Finish opens with this leaf picked there.
    if (key0 && !leaf && (key === 'leaf-front' || key === 'leaf-material')) {
        ports.openControls('handles');
        const left = ports.$('#left'), part = () => key === 'leaf-material' ? left?.querySelector<HTMLElement>(`[data-sd-leaf="${key0.split(':')[1]}"]`) : null;
        if (part()?.getAttribute('aria-pressed') === 'false') part()!.click();
        // The leaves stand under the door type and style: they are brought to the top, their finishes under them. Only the
        // panel scrolls (page-viewport.ts); picking a leaf draws them again, so the one there now is read.
        const drawn = part()?.closest<HTMLElement>('.sd-leaf')?.parentElement;
        if (left && drawn) left.scrollTop += drawn.getBoundingClientRect().top - left.getBoundingClientRect().top - 64;
        return true;
    }
    if (!key0 || !leaf || !(key.startsWith('leaf-') || key.startsWith('leaves-'))) return false;
    if (key === 'leaf-hinge') ports.commands.flipLeafHinge(key0);
    else if (key === 'leaf-remove') takeOffDoor(key0, ports);
    else if (key === 'leaf-separate' || key.startsWith('leaf-join-')) {
        // The door keeps being chosen under its first space's name.
        const was = ports.selectionState.leaf, next = key === 'leaf-separate' ? ports.commands.separateDoors(key0) : ports.commands.joinDoor(key0, key.slice('leaf-join-'.length) as DoorSide);
        if (was && next) {
            const { bay } = parseLeafKey(next)!;
            ports.selectionState.change({ leaf: { ...was, bay, key: next }, inside: { bay } });
        }
    } else if (key.startsWith('leaves-')) {
        // Where the chosen leaf goes, the last one left is chosen.
        const count = Number(key.slice('leaves-'.length)), was = ports.selectionState.leaf;
        ports.changes.together(() => {
            if (ports.commands.setOpeningLeaves(key0, count) && was && (leaf.leaf ?? 0) >= count) ports.selectionState.change({ leaf: { ...was, key: leafKey(leaf.bay, leaf.row, Math.max(0, count - 1)) } });
        });
    } else if (key === 'leaf-front' || key === 'leaf-material') {
        const design = ports.model.activeCabinet().state, { studioCtx, commands } = ports;
        // A door made another type stays chosen, as its opening's one leaf, and its toolbar follows the new type.
        const setFrontType = (at: string, type: FrontTypeKey) => {
            const was = ports.selectionState.leaf, next = commands.setFrontType(at, type);
            if (was && next) ports.selectionState.change({ leaf: { ...was, key: next } });
            return next;
        };
        const setLeafDecor = (at: string, id: string | null) => commands.setLeafDecor(at, id, true);
        mountLeftPanel(ports, key, doc => key === 'leaf-material' ? createLeafPopovers({ studioCtx }).leafMaterialPopover(doc, design, key0, setLeafDecor)
            : createFrontPanels({ studioCtx }).doorFrontPanel(doc, design, key0, { setLeafStyle: commands.setLeafStyle, setLeafHandle: commands.setLeafHandle, setLeafDecor, setFrontType }));
    }
    return true;
}

/** Takes the chosen door off, by its toolbar or a key. A sliding leaf stays: it goes with its piece's doors. */
export function takeOffDoor(key: string, { selectionState, changes, commands }: Pick<LeafActionPorts, 'changes'> & {
    readonly selectionState: Pick<Selection, 'change'>; readonly commands: Pick<LeafActionPorts['commands'], 'takeDoorOff'>;
}) {
    if (!parseLeafKey(key)) return;
    // The bar is the piece's again, not the door's that is gone.
    changes.together(() => { if (commands.takeDoorOff(key) !== null) selectionState.change({ leaf: null }); });
}

/** Mounts a contextual `#left` drawer panel for a selected leaf or drawer. */
function mountLeftPanel(ports: Pick<LeafActionPorts, '$' | 'openControls'>, key: string, build: (doc: Document) => HTMLElement) {
    const left = ports.$('#left');
    if (left) {
        let host = left.querySelector<HTMLElement>('[data-wardrobe-controls="leaf-panel"]');
        if (!host) {
            host = left.ownerDocument.createElement('div');
            host.className = 'sec';
            host.dataset.wardrobeControls = 'leaf-panel';
            left.appendChild(host);
        }
        host.innerHTML = '';
        host.appendChild(build(host.ownerDocument));
    }
    ports.openControls(key);
}

/**
 * A door or front tool from the toolbar: a chosen leaf's (leafAction), or the chosen fitting's: its Front (style and handle) or Finish, its
 * door's or handle's side (`item-hinge`), or Open/Close (openAction).
 */
export function doorToolAction(key: string, ports: LeafActionPorts): boolean {
    if (key === 'drawer-front' || key === 'drawer-material' || key === 'item-hinge') {
        const item = selectedItem(ports.model);
        if (!item) return false;
        const { state, chosen: { bay, item: idx } } = ports.model.activeCabinet(), tools = itemFrontTools(state, item);
        if (key === 'item-hinge') return !!tools.side && !!ports.commands.editItem?.(bay, idx, { hinge: fittingHingeSide(ports.studioCtx, state, bay, idx) === 'left' ? 'right' : 'left' });
        if (!tools.ownDecor) return false;
        if (key === 'drawer-front') mountLeftPanel(ports, key, doc => createFrontPanels({ studioCtx: ports.studioCtx }).fittingFrontPanel(doc, state, bay, idx, change => { ports.commands.editItem?.(bay, idx, change); }));
        else mountLeftPanel(ports, key, doc => createLeafPopovers({ studioCtx: ports.studioCtx }).drawerMaterialPopover(doc, state, bay, idx, (b, i, decor) => !!ports.commands.editItem?.(b, i, { decor })));
        return true;
    }
    return leafAction(key, ports) || openAction(key, ports);
}

/** How the chosen loose shelf board is held, or undefined. */
export function chosenShelfHold({ model }: Pick<LeafActionPorts, 'selectionState' | 'model'>): ShelfHold | undefined {
    if (!model.scene.wardrobes.length) return undefined;
    const { state, chosen } = model.activeCabinet(), d = state.dividers?.[chosen.divider];
    return d?.orientation === 'horizontal' ? d.held ?? 'fixed' : undefined;
}
/** Holds the chosen shelf board the other way: on pins, or fixed (one undo step). */
export function flipShelfHold(ports: Pick<LeafActionPorts, 'selectionState' | 'model'> & { readonly commands: Pick<ReturnType<typeof createDesignCommands>, 'setDividerHold'> }) {
    const held = chosenShelfHold(ports), { divider } = ports.model.activeCabinet().chosen;
    if (!held || !(divider >= 0)) return false;
    return ports.commands.setDividerHold(divider, held === 'pins' ? 'fixed' : 'pins');
}
/** The chosen fitting of the active piece, or undefined. */
function selectedItem(model: Model): EditorItem | undefined {
    if (!model.scene.wardrobes.length) return undefined;
    const { state, chosen } = model.activeCabinet();
    return chosen.item >= 0 ? state.secs[chosen.bay]?.[chosen.item] : undefined;
}

/** The chosen fitting's fronts that open in the editor (a drawer, a door's leaves): none for a fitting with no moving front. */
function selectedFronts(model: Model, frontMotion: FrontMotionState) {
    const item = selectedItem(model);
    return item ? frontMotion.itemFronts(model.scene.activeWardrobe, item) : [];
}

/** Opens every front of the active piece, or closes them all when none is shut (More › Open / close, and the button in
 * Fronts): a preview in the view, never an undo step and never saved. False when nothing of it opens. */
export function openPiece(ports: Pick<LeafActionPorts, 'model' | 'frontMotion'> & { readonly studioCtx: StudioContext }): boolean {
    const { studioCtx, model, frontMotion } = ports;
    return model.scene.wardrobes.length > 0 && opensAFront(studioCtx, model.activeCabinet().state) && frontMotion.toggleCabinet(model.scene.activeWardrobe);
}

/** Opens or closes the chosen fitting's front: its drawer, or its door's leaves together; or the whole piece (`open-fronts`);
 * or every piece in the room (`open-all`). */
export function openAction(key: string, ports: Pick<LeafActionPorts, 'model' | 'frontMotion'> & { readonly studioCtx: StudioContext }): boolean {
    const { model, frontMotion } = ports;
    if (key === 'open-fronts') return openPiece(ports);
    if (key === 'open-all') return frontMotion.toggleCabinets(model.scene.wardrobes.map(piece => piece.id));
    if (key !== 'open-drawer') return false;
    const keys = selectedFronts(model, frontMotion);
    // Leaves move together: open when any is shut, else close them all.
    return keys.length > 0 && frontMotion.start(keys, keys.some(k => frontMotion.label(k) === 'Open') ? 1 : 0);
}

/** What a chosen front can do and its controls, under the studio's items. */
export function createFrontActions({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createFrontActions');

  /** What the selected part can do: of the active piece (part-capabilities.ts, D7) itself, its chosen front, fitting or
   * board, or a loose piece of the room. The left bar and the toolbar build their tools from it. Undefined for anything
   * else (a wall, a window, Make). */
  function partCapabilitiesFor(selection: string, ports: Pick<LeafActionPorts, 'selectionState' | 'model'>): PartCapabilities | Capabilities | undefined {
      if (roomPieceContexts.includes(selection)) return selectedPiece(studioCtx, ports.model.scene.studio, ports.selectionState.room)?.capabilities;
      if (!ports.model.scene.wardrobes.length) return undefined;
      const piece = ports.model.activeCabinet(), { state, chosen: { bay, item, divider } } = piece;
      if ((furnitureContexts as readonly string[]).includes(selection) || selection === 'installation' || selection === 'fixture') {
          return { ...pieceCapabilities(studioCtx, state), ...(cabinetPiece(studioCtx, piece).capabilities.turnable ? { turn: true } : {}) };
      }
      if (selection === 'leaf') { const key = chosen(ports); return key ? frontCapabilities(studioCtx, state, key) : undefined; }
      if (selection === 'item') return fittingCapabilities(studioCtx, state, bay, item);
      if (selection === 'divider') {
          const shelf = state.dividers[divider]?.orientation === 'horizontal';
          // A fixed shelf with something standing on it stays fixed (shelf-hold.ts); one on pins can always be fixed.
          return boardCapabilities('divider', shelf, shelf && state.dividers[divider]!.held !== 'pins' ? pinsRefusal(studioCtx, state, divider) : null);
      }
      return selection === 'shelf' ? boardCapabilities('shelf', false) : undefined;
  }

  /** Popover contents for the chosen door leaf's Details (`leaf-facts`). */
  function leafControls(
      key: string, { selectionState, model, document }: Pick<LeafActionPorts, 'selectionState' | 'model'> & {
          readonly document: Pick<Document, 'createElement'>;
      },
  ): HTMLElement[] {
      const key0 = key === 'leaf-facts' ? chosen({ selectionState }) : null;
      const facts = key0 ? doorFacts(studioCtx, drawingInputOf(model.scene), model.scene.activeWardrobe, key0) : null;
      if (!facts) return [];
      const box = document.createElement('div');
      box.innerHTML = doorFactsHtml(facts);
      return [box.firstElementChild as HTMLElement];
  }

  /**
   * What the tools of doors show now (the toolbar's `state`): Open or Close, and how many doors the chosen one's opening has
   * (that count is dark).
   */
  function leafToolState(ports: Pick<LeafActionPorts, 'selectionState' | 'model' | 'frontMotion'>) {
      /** The chosen front (a door leaf, a fitting's hung front) and how many leaves hang in its opening. */
      const leaf = () => {
          const key = chosen(ports), front = key ? hungFrontAt(studioCtx, ports.model.activeCabinet().state, key) : undefined;
          return front && key ? frontLeafCount(front, key) : undefined;
      };
      /** 'Open' while any front in the room is shut, else 'Close'; undefined when nothing in it opens. */
      const allPieces = () => {
          const labels = ports.model.scene.wardrobes.flatMap(piece => ports.frontMotion.cabinetLabel(piece.id) ?? []);
          return labels.find(label => label === 'Open') ?? labels[0];
      };
      return {
          label(key: string | undefined) {
              const cabinet = ports.model.scene.activeWardrobe;
              if (key === 'open-fronts') return ports.model.scene.wardrobes.length ? ports.frontMotion.cabinetLabel(cabinet) : undefined;
              if (key === 'open-all') return allPieces() === 'Close' ? 'Close doors' : 'Open doors';
              if (key === 'shelf-held') { const held = chosenShelfHold(ports); return held ? (held === 'pins' ? 'On pins' : 'Fixed') : undefined; }
              if (key === 'open-drawer') {
                  const keys = selectedFronts(ports.model, ports.frontMotion);
                  return keys.length ? keys.some(k => ports.frontMotion.label(k) === 'Open') ? 'Open' : 'Close' : undefined;
              }
              if (key === 'item-hinge') {
                  const item = selectedItem(ports.model), side = item ? itemFrontTools(ports.model.activeCabinet().state, item).side : undefined;
                  if (!item || !side) return undefined;
                  const { state, chosen: at } = ports.model.activeCabinet(), hinge = fittingHingeSide(studioCtx, state, at.bay, at.item);
                  // A door hangs on its hinges; a pull-out is pulled by its handle, on the side away from them.
                  return side === 'door' ? (hinge === 'left' ? 'Hinged left' : 'Hinged right') : (hinge === 'left' ? 'Handle right' : 'Handle left');
              }
              if (key === 'leaf-open') {
                  const leaf = chosen(ports);
                  return leaf ? ports.frontMotion.label(opensWith(cabinet, leaf, slidingLeaves(studioCtx, ports.model.activeCabinet().state))) : undefined;
              }
              return undefined;
          },
          /** Whether a tool has anything to work on now. */
          offered: (key: string) => key !== 'open-all' || allPieces() !== undefined,
          checked(key: string) {
              return key.startsWith('leaves-') ? leaf() === Number(key.slice('leaves-'.length)) : undefined;
          },
      };
  }
  return { partCapabilitiesFor, leafControls, leafToolState };
}
