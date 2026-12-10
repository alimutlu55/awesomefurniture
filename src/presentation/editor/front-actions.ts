import { leafKey, parseLeafKey } from '../../domain/wardrobe/front-styles';
import { cabinetDoorLeaves } from '../../domain/wardrobe/door-layout';
import { fitting, hasTrait } from '../../domain/wardrobe/fittings';
import { doorAt } from '../../domain/wardrobe/door-shaping';
import { chosenLeaf, type createSelectionState } from './selection-state.js';
import type { createEditorModel } from '../../application/projects/editor-model.js';
import type { createDesignCommands } from '../../application/commands/design-commands';
import { doorFacts, doorFactsHtml } from './door-facts';
import { drawerMaterialPopover, leafHandlePopover, leafMaterialPopover, leafStylePopover } from './leaf-popovers';
import { doorFrontKey, type FrontMotionState } from '../viewport/front-motion-state';
import { drawingInputOf } from '../../application/engine/scene-input';
import type { CatalogPort } from '../../domain/catalog/catalog-port';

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
    if (!key0 || !leaf || !(key.startsWith('leaf-') || key.startsWith('leaves-'))) return false;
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

/** A door or drawer tool from the toolbar: a chosen leaf's (leafAction), drawer Material, or Open/Close (openAction). */
export function doorToolAction(key: string, ports: LeafActionPorts): boolean {
    if (key === 'drawer-material' && ports.model.scene.wardrobes.length) {
        const state = ports.model.activeCabinet().state;
        const item = state.item >= 0 ? state.secs[state.sel]?.[state.item] : undefined;
        if (!item) return false;
        const bay = state.sel, idx = state.item;
        mountLeftPanel(ports, key, doc => drawerMaterialPopover(doc, state, bay, idx, (b, i, decor) => !!ports.commands.editItem?.(b, i, { decor }), ports.catalog));
        return true;
    }
    return leafAction(key, ports) || openAction(key, ports);
}

function selectedPullout(model: Model) {
    if (!model.scene.wardrobes.length) return undefined;
    const state = model.activeCabinet().state;
    const item = state.secs[state.sel]?.[state.item];
    return item && hasTrait(item.k, 'pullout') ? item : undefined;
}

export function openAction(key: string, { model, frontMotion }: Pick<LeafActionPorts, 'model' | 'frontMotion'>): boolean {
    if (key !== 'open-drawer') return false;
    const item = selectedPullout(model);
    return !!item && frontMotion.start([frontMotion.itemKey(model.scene.activeWardrobe, item)]);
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
    const leaf = () => {
        const key = chosen(ports);
        return key ? cabinetDoorLeaves(ports.model.activeCabinet().state, ports.widths()).find(l => leafKey(l.bay, l.row, l.leaf) === key) : undefined;
    };
    const selectedDrawer = () => {
        const item = selectedPullout(ports.model);
        return item && (fitting(item.k)?.innerFront || item.k === 'cutlery' || item.k === 'pan');
    };
    return {
        label(key: string | undefined) {
            const cabinet = ports.model.scene.activeWardrobe;
            if (key === 'open-drawer') {
                const item = selectedPullout(ports.model);
                return item && ports.frontMotion.label(ports.frontMotion.itemKey(cabinet, item));
            }
            if (key === 'leaf-open') {
                const leaf = chosen(ports);
                return leaf ? ports.frontMotion.label(doorFrontKey(cabinet, leaf)) : undefined;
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
            if (key === 'open-drawer') return !!selectedPullout(ports.model);
            if (key === 'drawer-material') return !!selectedDrawer();
            const chosenKey = chosen(ports);
            if (!chosenKey) return undefined;
            if (!parseLeafKey(chosenKey)) return key === 'leaf-open' || key === 'more';
            if (key === 'leaf-hinge') return leaf()?.of === 1;
            if (key !== 'leaf-separate') return undefined;
            return (doorAt(ports.model.activeCabinet().state, ports.widths(), chosenKey)?.openings.length ?? 0) > 1;
        },
    };
}
