import { leafKey, parseLeafKey } from '../../domain/wardrobe/front-styles';
import { FRONT_TYPES, type FrontTypeKey } from '../../domain/wardrobe/front-types';
import { hungFrontAt, itemFrontTools, opensAFront } from '../../domain/drawings/fronts';
import { fittingHingeSide } from '../../domain/kitchen/fitting-fronts';
import type { EditorItem } from '../../domain/wardrobe/editor-design';
import { chosenLeaf, type createSelectionState } from './selection-state.js';
import type { createEditorModel } from '../../application/projects/editor-model.js';
import type { createDesignCommands } from '../../application/commands/design-commands';
import { doorFacts, doorFactsHtml } from './door-facts';
import { drawerMaterialPopover, leafHandlePopover, leafMaterialPopover, leafStylePopover } from './leaf-popovers';
import { doorFrontKey, type FrontMotionState } from '../viewport/front-motion-state';
import { drawingInputOf } from '../../application/engine/scene-input';
import type { CatalogPort } from '../../domain/catalog/catalog-port';
import { boardCapabilities, fittingCapabilities, frontCapabilities, frontLeafCount, pieceCapabilities, type PartCapabilities } from '../../domain/furniture/part-capabilities';
import { furnitureContexts } from '../../domain/wardrobe/contextual-actions.js';
import { itemShelves, shelfSpanOf, type ShelfHold } from '../../domain/kitchen/cupboard-shelves';
import { pinsRefusal } from '../../domain/interior/shelf-hold';

type Model = Pick<ReturnType<typeof createEditorModel>, 'scene' | 'activeCabinet'>;
type SelectionState = ReturnType<typeof createSelectionState>;
export interface LeafActionPorts {
    readonly selectionState: SelectionState;
    readonly model: Model;
    readonly commands: Pick<ReturnType<typeof createDesignCommands>, 'flipLeafHinge' | 'setOpeningLeaves' | 'setFrontType' | 'setLeafStyle' | 'setLeafHandle' | 'setLeafDecor' | 'separateDoors' | 'takeDoorOff'>
        & Partial<Pick<ReturnType<typeof createDesignCommands>, 'editItem'>>;
    /** Opens a section of the settings panel, as the toolbar's own tools do. */
    readonly openControls: (key: string) => void;
    readonly $: (selector: string) => HTMLElement | null;
    readonly frontMotion: FrontMotionState;
    /** Draws the piece again once the chosen leaf has changed after a command (the command drew it before). */
    readonly redraw?: () => void;
    /** What the business offers: the leaf and drawer popovers list it (B68). */
    readonly catalog: CatalogPort;
}

/** The chosen leaf's key in the active wardrobe, or null. */
const chosen = ({ selectionState, model }: Pick<LeafActionPorts, 'selectionState' | 'model'>) =>
    model.scene.wardrobes.length ? chosenLeaf(selectionState, model.scene.activeWardrobe, model.activeCabinet().state) : null;
/** The toolbar's context while a door leaf is chosen ('leaf'), else undefined. */
export const leafContext = (selectionState: SelectionState, model: Model) => chosen({ selectionState, model }) ? 'leaf' as const : undefined;

/**
 * Runs a chosen leaf's tool (contextual-actions `leaf` and its Leaves menu): hang it on its other side, split its opening
 * into that many leaves (the leaf stays chosen, or the last one left when it is gone), or open the handle choice in
 * Doors & handles. False when `key` is not a leaf tool or no leaf is chosen.
 */
export function leafAction(key: string, ports: LeafActionPorts): boolean {
    const key0 = chosen(ports);
    if (key === 'leaf-open' && key0) return ports.frontMotion.start([doorFrontKey(ports.model.scene.activeWardrobe, key0)]);
    const leaf = key0 ? parseLeafKey(key0) : undefined;
    if (!key0 || !leaf || !(key.startsWith('leaf-') || key.startsWith('leaves-') || key.startsWith('type-'))) return false;
    if (key.startsWith('type-')) {
        // The door made another type stays chosen, as its opening's one leaf.
        const was = ports.selectionState.leaf, next = ports.commands.setFrontType(key0, key.slice('type-'.length) as FrontTypeKey);
        if (was && next && next !== key0) { ports.selectionState.leaf = { ...was, key: next }; ports.redraw?.(); }
    }
    else if (key === 'leaf-hinge') ports.commands.flipLeafHinge(key0);
    else if (key === 'leaf-separate' || key === 'leaves-0') {
        // The door keeps being chosen under its first space's name, or lets go when it was taken off.
        const was = ports.selectionState.leaf, next = key === 'leaves-0' ? ports.commands.takeDoorOff(key0) : ports.commands.separateDoors(key0);
        if (was && next) {
            const at = parseLeafKey(next)!;
            ports.selectionState.leaf = key === 'leaves-0' ? null : { ...was, bay: at.bay, key: next };
            if (key !== 'leaves-0') ports.model.activeCabinet().state.sel = at.bay;
            ports.redraw?.();
        }
    } else if (key.startsWith('leaves-')) {
        // The leaf that stays chosen is set before the command redraws the doors (as the last one left when it goes).
        const count = Number(key.slice('leaves-'.length)), was = ports.selectionState.leaf;
        if (was && (leaf.leaf ?? 0) >= count) ports.selectionState.leaf = { ...was, key: leafKey(leaf.bay, leaf.row, Math.max(0, count - 1)) };
        if (!ports.commands.setOpeningLeaves(key0, count)) ports.selectionState.leaf = was;
    } else if (key === 'leaf-style' || key === 'leaf-handle' || key === 'leaf-material') {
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
            const doc = host.ownerDocument;
            const design = ports.model.activeCabinet().state;
            const panel = key === 'leaf-style' ? leafStylePopover(doc, design, key0, ports.commands.setLeafStyle, ports.commands.setLeafDecor, ports.catalog)
                : key === 'leaf-handle' ? leafHandlePopover(doc, design, key0, ports.commands.setLeafHandle, ports.catalog)
                : leafMaterialPopover(doc, design, key0, ports.commands.setLeafDecor, ports.catalog);
            host.appendChild(panel);
        }
        ports.openControls(key);
    }
    return true;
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
 * A door or front tool from the toolbar: a chosen leaf's (leafAction), or the chosen fitting's: its front's Material, its
 * door's or handle's side (`item-hinge`), or Open/Close (openAction).
 */
export function doorToolAction(key: string, ports: LeafActionPorts): boolean {
    if (key === 'drawer-material' || key === 'item-hinge') {
        const state = ports.model.scene.wardrobes.length ? ports.model.activeCabinet().state : undefined;
        const item = state ? selectedItem(ports.model) : undefined;
        if (!state || !item) return false;
        const bay = state.sel, idx = state.item, tools = itemFrontTools(state, item);
        if (key === 'item-hinge') return !!tools.side && !!ports.commands.editItem?.(bay, idx, { hinge: fittingHingeSide(state, bay, idx) === 'left' ? 'right' : 'left' });
        if (!tools.ownDecor) return false;
        mountLeftPanel(ports, key, doc => drawerMaterialPopover(doc, state, bay, idx, (b, i, decor) => !!ports.commands.editItem?.(b, i, { decor }), ports.catalog));
        return true;
    }
    return leafAction(key, ports) || openAction(key, ports);
}

/** How the chosen shelf is held (a loose shelf board, or a Shelves fitting's shelf: cupboard-shelves.ts), or undefined. */
export function chosenShelfHold({ selectionState, model }: Pick<LeafActionPorts, 'selectionState' | 'model'>): ShelfHold | undefined {
    if (!model.scene.wardrobes.length) return undefined;
    const state = model.activeCabinet().state, d = state.dividers?.[state.divider];
    if (d) return d.orientation === 'horizontal' ? d.held ?? 'fixed' : undefined;
    const board = selectionState.board;
    if (!board || board.shelf === undefined || state.item !== board.item) return undefined;
    const it = state.secs[board.bay]?.[board.item], span = shelfSpanOf(state, board.bay, board.item);
    return it && span ? itemShelves(it, span.y0, span.from, span.to)[board.shelf]?.held : undefined;
}
/** Holds the chosen shelf the other way: on pins, or fixed (one undo step). */
export function flipShelfHold(ports: Pick<LeafActionPorts, 'selectionState' | 'model'> & { readonly commands: Pick<ReturnType<typeof createDesignCommands>, 'setShelfHold' | 'setDividerHold'> }) {
    const held = chosenShelfHold(ports), state = ports.model.activeCabinet().state, board = ports.selectionState.board, next = held === 'pins' ? 'fixed' : 'pins';
    if (!held) return false;
    if (state.divider >= 0) return ports.commands.setDividerHold(state.divider, next);
    return !!board && board.shelf !== undefined && !!ports.commands.setShelfHold({ bay: board.bay, item: board.item, shelf: board.shelf }, next);
}
/** The chosen fitting of the active piece, or undefined. */
function selectedItem(model: Model): EditorItem | undefined {
    if (!model.scene.wardrobes.length) return undefined;
    const state = model.activeCabinet().state;
    return state.item >= 0 ? state.secs[state.sel]?.[state.item] : undefined;
}

/** The chosen fitting's fronts that open in the editor (a drawer, a door's leaves): none for a fitting with no moving front. */
function selectedFronts(model: Model, frontMotion: FrontMotionState) {
    const item = selectedItem(model);
    return item ? frontMotion.itemFronts(model.scene.activeWardrobe, item) : [];
}

/** Opens every front of the active piece, or closes them all when none is shut (More › Open / close, and the button in
 * Doors & handles): a preview in the view, never an undo step and never saved. False when nothing of it opens. */
export function openPiece({ model, frontMotion }: Pick<LeafActionPorts, 'model' | 'frontMotion'>): boolean {
    return model.scene.wardrobes.length > 0 && opensAFront(model.activeCabinet().state) && frontMotion.toggleCabinet(model.scene.activeWardrobe);
}

/** Opens or closes the chosen fitting's front: its drawer, or its door's leaves together; or the whole piece (`open-fronts`). */
export function openAction(key: string, { model, frontMotion }: Pick<LeafActionPorts, 'model' | 'frontMotion'>): boolean {
    if (key === 'open-fronts') return openPiece({ model, frontMotion });
    if (key !== 'open-drawer') return false;
    const keys = selectedFronts(model, frontMotion);
    // Leaves move together: open when any is shut, else close them all.
    return keys.length > 0 && frontMotion.start(keys, keys.some(k => frontMotion.label(k) === 'Open') ? 1 : 0);
}

/** What the selected part of the active piece can do (part-capabilities.ts, D7): the piece, its chosen front, fitting or
 * board. The toolbar builds its tools from it. Undefined for anything else (a room part, Make). */
export function partCapabilitiesFor(selection: string, ports: Pick<LeafActionPorts, 'selectionState' | 'model'>): PartCapabilities | undefined {
    if (!ports.model.scene.wardrobes.length) return undefined;
    const state = ports.model.activeCabinet().state;
    if ((furnitureContexts as readonly string[]).includes(selection)) return pieceCapabilities(state);
    if (selection === 'leaf') { const key = chosen(ports); return key ? frontCapabilities(state, key) : undefined; }
    if (selection === 'item') return fittingCapabilities(state, state.sel, state.item);
    if (selection === 'divider') {
        const shelf = state.dividers[state.divider]?.orientation === 'horizontal';
        // A fixed shelf with something standing on it stays fixed (shelf-hold.ts); one on pins can always be fixed.
        return boardCapabilities('divider', shelf, shelf && state.dividers[state.divider]!.held !== 'pins' ? pinsRefusal(state, state.divider) : null);
    }
    return selection === 'shelf' ? boardCapabilities('shelf', ports.selectionState.board?.shelf !== undefined) : undefined;
}

/** Popover contents for the chosen door leaf's Details (`leaf-facts`). */
export function leafControls(
    key: string,
    { selectionState, model, document }: Pick<LeafActionPorts, 'selectionState' | 'model'> & {
        readonly document: Pick<Document, 'createElement'>;
    },
): HTMLElement[] {
    const key0 = key === 'leaf-facts' ? chosen({ selectionState, model }) : null;
    const facts = key0 ? doorFacts(drawingInputOf(model.scene), model.scene.activeWardrobe, key0) : null;
    if (!facts) return [];
    const box = document.createElement('div');
    box.innerHTML = doorFactsHtml(facts);
    return [box.firstElementChild as HTMLElement];
}

/**
 * What the chosen leaf's tools show now (the toolbar's `state`): the side it hangs on ("Hinged left"), how many doors its
 * opening has ("2 doors"), and that count checked in the Doors menu. Nothing when no leaf is chosen.
 */
export function leafToolState(ports: Pick<LeafActionPorts, 'selectionState' | 'model' | 'frontMotion'> & { readonly widths: () => readonly number[] }) {
    /** The chosen front (a door leaf, a fitting's hung front) and how many leaves hang in its opening. */
    const leaf = () => {
        const key = chosen(ports), front = key ? hungFrontAt(ports.model.activeCabinet().state, key) : undefined;
        return front && key ? { hinge: front.hinge ?? 'left', of: frontLeafCount(front, key) } : undefined;
    };
    return {
        label(key: string | undefined) {
            const cabinet = ports.model.scene.activeWardrobe;
            if (key === 'open-fronts') return ports.model.scene.wardrobes.length ? ports.frontMotion.cabinetLabel(cabinet) : undefined;
            if (key === 'shelf-held') { const held = chosenShelfHold(ports); return held ? (held === 'pins' ? 'On pins' : 'Fixed') : undefined; }
            if (key === 'open-drawer') {
                const keys = selectedFronts(ports.model, ports.frontMotion);
                return keys.length ? keys.some(k => ports.frontMotion.label(k) === 'Open') ? 'Open' : 'Close' : undefined;
            }
            if (key === 'item-hinge') {
                const item = selectedItem(ports.model), side = item ? itemFrontTools(ports.model.activeCabinet().state, item).side : undefined;
                if (!item || !side) return undefined;
                const state = ports.model.activeCabinet().state, hinge = fittingHingeSide(state, state.sel, state.item);
                // A door hangs on its hinges; a pull-out is pulled by its handle, on the side away from them.
                return side === 'door' ? (hinge === 'left' ? 'Hinged left' : 'Hinged right') : (hinge === 'left' ? 'Handle right' : 'Handle left');
            }
            if (key === 'leaf-open') {
                const leaf = chosen(ports);
                return leaf ? ports.frontMotion.label(doorFrontKey(cabinet, leaf)) : undefined;
            }
            if (key === 'leaf-type') {
                const key0 = chosen(ports), front = key0 ? hungFrontAt(ports.model.activeCabinet().state, key0) : undefined;
                return front?.type ? FRONT_TYPES[front.type].name : undefined;
            }
            if (key !== 'leaf-hinge' && key !== 'leaf-leaves') return undefined;
            const l = leaf();
            return !l ? undefined : key === 'leaf-hinge' ? (l.hinge === 'left' ? 'Hinged left' : 'Hinged right') : l.of === 1 ? '1 door' : l.of + ' doors';
        },
        checked(key: string) {
            if (key.startsWith('type-')) {
                const key0 = chosen(ports), front = key0 ? hungFrontAt(ports.model.activeCabinet().state, key0) : undefined;
                return front ? front.type === key.slice('type-'.length) : undefined;
            }
            if (!key.startsWith('leaves-') || key === 'leaves-0') return undefined;
            return leaf()?.of === Number(key.slice('leaves-'.length));
        },
    };
}
