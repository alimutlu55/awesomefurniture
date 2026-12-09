import { leafKey, parseLeafKey } from '../../domain/wardrobe/front-styles';
import { cabinetDoorLeaves } from '../../domain/wardrobe/door-layout';
import { fitting, hasTrait } from '../../domain/wardrobe/fittings';
import { doorAt } from '../../domain/wardrobe/door-shaping';
import { chosenLeaf, type createSelectionState } from './selection-state.js';
import type { createEditorModel } from '../../application/projects/editor-model.js';
import type { createDesignCommands } from '../../application/commands/design-commands';
import { doorFacts, doorFactsHtml } from './door-facts';
import { drawerMaterialPopover, leafHandlePopover, leafMaterialPopover, leafStylePopover } from './leaf-popovers';
import { drawingInputOf } from '../../application/engine/scene-input';

type Model = Pick<ReturnType<typeof createEditorModel>, 'scene' | 'activeCabinet'>;
type SelectionState = ReturnType<typeof createSelectionState>;
export interface LeafActionPorts {
    readonly selectionState: SelectionState;
    readonly model: Model;
    readonly commands: Pick<ReturnType<typeof createDesignCommands>, 'flipLeafHinge' | 'setOpeningLeaves' | 'setLeafStyle' | 'setLeafHandle' | 'setLeafDecor' | 'separateDoors' | 'takeDoorOff'>
        & Partial<Pick<ReturnType<typeof createDesignCommands>, 'editItem'>>;
    /** Opens a section of the settings panel, as the toolbar's own tools do. */
    readonly openControls: (key: string) => void;
    readonly $: (selector: string) => HTMLElement | null;
    readonly renderState?: OpenRenderState | undefined;
    /** Draws the piece again once the chosen leaf has changed after a command (the command drew it before). */
    readonly redraw?: () => void;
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
    const key0 = chosen(ports), leaf = key0 ? parseLeafKey(key0) : undefined;
    if (!key0 || !leaf || !(key.startsWith('leaf-') || key.startsWith('leaves-'))) return false;
    if (key === 'leaf-open') {
        if (!ports.renderState) return false;
        const state = ports.model.activeCabinet().state;
        toggleLeafOpen(state, key0, leaf.bay, ports.renderState);
        ports.redraw?.();
        return true;
    }
    if (key === 'leaf-hinge') ports.commands.flipLeafHinge(key0);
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
            const panel = key === 'leaf-style' ? leafStylePopover(doc, design, key0, ports.commands.setLeafStyle, ports.commands.setLeafDecor)
                : key === 'leaf-handle' ? leafHandlePopover(doc, design, key0, ports.commands.setLeafHandle)
                : leafMaterialPopover(doc, design, key0, ports.commands.setLeafDecor);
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

/** A door or drawer tool from the toolbar: a chosen leaf's (leafAction), drawer Material, or Open/Close (openAction). */
export function doorToolAction(key: string, ports: LeafActionPorts & Parameters<typeof openAction>[1]): boolean {
    if (key === 'drawer-material' && ports.model.scene.wardrobes.length) {
        const state = ports.model.activeCabinet().state;
        const item = state.item >= 0 ? state.secs[state.sel]?.[state.item] : undefined;
        if (!item) return false;
        const bay = state.sel, idx = state.item;
        mountLeftPanel(ports, key, doc => drawerMaterialPopover(doc, state, bay, idx, (b, i, decor) => !!ports.commands.editItem?.(b, i, { decor })));
        return true;
    }
    return leafAction(key, ports) || openAction(key, ports);
}

export interface OpenRenderState {
    showOpen: object | null;
    openItems?: WeakSet<object>;
    closedItems?: WeakSet<object>;
    openLeaves?: WeakMap<object, Set<string>>;
}

/** Whether one specific door leaf is currently open. */
export function isLeafOpen(state: { readonly open?: boolean }, leafKey0: string | undefined, renderState?: OpenRenderState): boolean {
    if (!leafKey0) return !!state.open;
    const set = renderState?.openLeaves?.get(state);
    if (set) return set.has(leafKey0);
    return !!state.open && renderState?.showOpen === state;
}

/** Toggles one specific door leaf open or closed. Closing a leaf also retracts any open pull-outs in its bay first. */
export function toggleLeafOpen(state: { open?: boolean; readonly secs?: readonly (readonly object[])[] }, leafKey0: string, bay: number, renderState: OpenRenderState): boolean {
    renderState.openLeaves ??= new WeakMap();
    let set = renderState.openLeaves.get(state);
    if (!set) { set = new Set(); renderState.openLeaves.set(state, set); }
    renderState.showOpen = null;
    if (set.has(leafKey0)) {
        set.delete(leafKey0);
        // Retract any open pull-outs in this bay so drawers retract before the door closes.
        for (const it of state.secs?.[bay] ?? []) renderState.openItems?.delete(it);
        if (set.size === 0 && !state.secs?.flat().some(it => renderState.openItems?.has(it))) state.open = false;
        return false;
    }
    set.add(leafKey0);
    state.open = true;
    return true;
}

/** Whether a pull-out item (drawer, basket, trouser rack) is currently slid open. */
export function isPulloutOpen(state: { readonly open?: boolean; readonly doors?: string }, item: object | undefined, renderState: OpenRenderState): boolean {
    if (!item) return false;
    if (state.doors && state.doors !== 'none' && !state.open && !(renderState.openItems?.has(item))) return false;
    if (state.open && renderState.showOpen === state) return !renderState.closedItems?.has(item);
    return !!renderState.openItems?.has(item);
}

/**
 * Shows the chosen piece open (`open-doors`: doors swing open and all drawers slide out, or close again), or toggles
 * the selected pull-out item (`open-drawer`) open/closed on its own. Not an undo step. False for any other key.
 */
export function openAction(key: string, { model, renderState }: { readonly model: Model; readonly renderState: OpenRenderState }): boolean {
    if (!model.scene.wardrobes.length) return false;
    const state = model.activeCabinet().state;
    if (key === 'open-doors') {
        const shown = !!state.open && renderState.showOpen === state;
        for (const it of state.secs.flat()) {
            renderState.openItems?.delete(it);
            renderState.closedItems?.delete(it);
        }
        state.open = !shown;
        renderState.showOpen = shown ? null : state;
        return true;
    }
    if (key === 'open-drawer') {
        const item = state.item >= 0 ? state.secs[state.sel]?.[state.item] : undefined;
        if (!item || !hasTrait(item.k, 'pullout')) return false;
        renderState.openItems ??= new WeakSet();
        renderState.closedItems ??= new WeakSet();
        if (state.open && renderState.showOpen === state) {
            if (renderState.closedItems.has(item)) {
                // Re-opening a specific drawer in a multi-bay hinged wardrobe focuses on its bay so
                // a neighbouring middle leaf on a shared partition can park closed out of its way.
                if (state.doors !== 'none' && state.n > 1) {
                    renderState.showOpen = null;
                    for (const it of state.secs.flat()) {
                        renderState.closedItems.delete(it);
                        renderState.openItems.delete(it);
                    }
                    renderState.openItems.add(item);
                } else {
                    renderState.closedItems.delete(item);
                }
            } else {
                renderState.closedItems.add(item);
            }
        } else if (renderState.openItems.has(item)) {
            renderState.openItems.delete(item);
            if (state.doors !== 'none' && !(renderState.openLeaves?.get(state)?.size) && !state.secs.flat().some(it => renderState.openItems?.has(it))) state.open = false;
        } else {
            renderState.openItems.add(item);
            if (state.doors !== 'none' && !state.open) state.open = true;
        }
        return true;
    }
    return false;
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
export function leafToolState(ports: Pick<LeafActionPorts, 'selectionState' | 'model'> & { readonly widths: () => readonly number[]; readonly renderState?: OpenRenderState }) {
    const leaf = () => {
        const key = chosen(ports);
        return key ? cabinetDoorLeaves(ports.model.activeCabinet().state, ports.widths()).find(l => leafKey(l.bay, l.row, l.leaf) === key) : undefined;
    };
    const selectedPullout = () => {
        if (!ports.model.scene.wardrobes.length) return undefined;
        const state = ports.model.activeCabinet().state;
        const item = state.item >= 0 ? state.secs[state.sel]?.[state.item] : undefined;
        return item && hasTrait(item.k, 'pullout') ? { state, item } : undefined;
    };
    const selectedDrawer = () => {
        const picked = selectedPullout();
        if (!picked) return undefined;
        return fitting(picked.item.k)?.innerFront || picked.item.k === 'cutlery' || picked.item.k === 'pan' ? picked : undefined;
    };
    return {
        label(key: string | undefined) {
            if (key === 'open-drawer') {
                const picked = selectedPullout();
                if (!picked) return undefined;
                const open = ports.renderState ? isPulloutOpen(picked.state, picked.item, ports.renderState) : false;
                return open ? 'Close' : 'Open';
            }
            if (key === 'open-doors' && ports.model.scene.wardrobes.length && ports.renderState) {
                const state = ports.model.activeCabinet().state;
                const shown = !!state.open && ports.renderState.showOpen === state;
                const hasPullouts = state.secs.some(sec => sec.some(it => hasTrait(it.k, 'pullout')));
                if (state.doors === 'none') return shown ? 'Close drawers' : 'Open drawers';
                if (hasPullouts) return shown ? 'Close all' : 'Open all';
                return shown ? 'Close doors' : 'Open doors';
            }
            if (key === 'leaf-open') {
                const key0 = chosen(ports);
                if (!key0) return undefined;
                const open = isLeafOpen(ports.model.activeCabinet().state, key0, ports.renderState);
                return open ? 'Close' : 'Open';
            }
            if (key !== 'leaf-hinge' && key !== 'leaf-leaves') return undefined;
            const l = leaf();
            return !l ? undefined : key === 'leaf-hinge' ? (l.hinge === 'left' ? 'Hinged left' : 'Hinged right') : l.of === 1 ? '1 door' : l.of + ' doors';
        },
        checked(key: string) {
            if (!key.startsWith('leaves-') || key === 'leaves-0') return undefined;
            return leaf()?.of === Number(key.slice('leaves-'.length));
        },
        /** Separate only on a door over several spaces. */
        offered(key: string) {
            if (key === 'open-drawer') return !!selectedPullout();
            if (key === 'drawer-material') return !!selectedDrawer();
            if (key === 'open-doors') {
                const state = ports.model.activeCabinet().state;
                return state.doors !== 'none' || state.secs.some(sec => sec.some(it => hasTrait(it.k, 'pullout')));
            }
            const chosenKey = chosen(ports);
            if (!chosenKey) return undefined;
            if (key === 'leaf-hinge') return leaf()?.of === 1;
            if (key !== 'leaf-separate') return undefined;
            return (doorAt(ports.model.activeCabinet().state, ports.widths(), chosenKey)?.openings.length ?? 0) > 1;
        },
    };
}
