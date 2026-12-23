/** Optional presentation effects around an application command. */
export interface CommandEffects {
    getBudget?: () => number;
    report?: (message: string, action?: {
        label: string;
        fn(): void;
    }) => void;
    /** Says what a person has to know of an edit that was taken. Not given: `report` says it, as in the editor, which says
     * every message the same way at every screen size (edit-notice.ts). */
    announce?: (message: string) => void;
    /** Why a choice in an open panel was not taken. Not given: `report` says it, as in the editor. */
    refused?: (reason: string) => void;
    changed?: (keepSelection?: boolean) => void;
    checkpoint?: () => void;
    discardCheckpoint?: () => void;
    closeInspector?: () => void;
    /** What was chosen is taken out of the piece: the panel about it closes, once the piece is shown without it. */
    takenOut?: () => void;
    milestone?: (key: 'cut' | 'tune' | 'paint') => void;
    /** What the command chose is inside the piece: the bay it is in is what is worked in. */
    workInside?: () => void;
    requestUndo?: () => void;
    /** Resizes the active piece as the size fields do (placement, ceiling and fitting rules included); false when refused. */
    resizeCabinet?: (axis: 'w' | 'h' | 'd', value: number) => boolean;
}
