import type { EditorItem } from '../../domain/wardrobe/editor-design';
import type { ItemKind, StoragePurpose } from '../../domain/wardrobe/wardrobe';
export interface ItemEdit {
    kind?: ItemKind;
    fullWidth?: boolean;
    align?: 'l' | 'c' | 'r';
    stretch?: boolean;
    finish?: EditorItem['f'];
    decor?: string | null;
    purpose?: StoragePurpose;
    hinge?: 'left' | 'right' | null;
    tiers?: number;
    basketStyle?: 'wire' | 'solid';
    cargoMount?: 'left' | 'right' | 'bottom';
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
