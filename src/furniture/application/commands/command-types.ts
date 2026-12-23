import type { FrontStyle, LeafHandleOverride } from '../../../design/domain/wardrobe/front-settings';
import type { EditorItem } from '../../../design/domain/wardrobe/editor-design';
import type { ItemKind, StoragePurpose } from '../../../design/domain/wardrobe/wardrobe';
export interface ItemEdit {
    kind?: ItemKind;
    fullWidth?: boolean;
    align?: 'l' | 'c' | 'r';
    stretch?: boolean;
    finish?: EditorItem['f'];
    decor?: string | null;
    /** Its own front's style; null: the piece's. */
    style?: FrontStyle | null;
    /** What to change of its own front's handle; null: the piece's. */
    handle?: LeafHandleOverride | null;
    purpose?: StoragePurpose;
    hinge?: 'left' | 'right' | null;
    tiers?: number;
    basketStyle?: 'wire' | 'solid';
    cargoMount?: 'left' | 'right' | 'bottom';
    /** How a shoe pull-out's tray lies (shoe-tray.ts). */
    tray?: 'flat' | 'angled';
    /** The tall or the low set of a fitting bought in fixed sizes (fitting-sets.ts). */
    set?: 'tall' | 'low';
}
export interface ItemMovePlan {
    valid: boolean;
    unchanged?: boolean;
    secs: EditorItem[][];
    to: number;
    index: number;
}
export type ItemResizeTarget = {
    h: number;
    /** Where the bottom stands above the base board, when the bottom edge is what moved. */
    y?: number;
    /** The fittings the edge moved with it (furniture/domain/geometry/wardrobe-rules/edge-resize.ts). */
    others?: readonly import('../../domain/geometry/wardrobe-rules/edge-resize').EdgeMove[];
    /** What stopped the edge short of where it was asked to go. */
    stop?: import('../../domain/geometry/wardrobe-rules/edge-resize').EdgeStop;
} | {
    w: number;
    x: number;
};
export interface ItemResizeSession {
    edge: string;
    original: EditorItem[];
    index: number;
    section: number;
    g: {
        bw: number;
    };
    layout: {
        relY0?: number;
    }[];
}
