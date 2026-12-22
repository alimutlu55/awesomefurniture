/** Optional presentation effects around an application command. */
export interface CommandEffects {
    getBudget?: () => number;
    report?: (message: string, action?: {
        label: string;
        fn(): void;
    }) => void;
    /** Says what a person has to know of an edit that was taken, at every screen size (`report` is said on phones alone).
     * Not given: `report` says it. */
    announce?: (message: string) => void;
    /** Why a choice in an open panel was not taken: the editor says it over the panel, where `report` is not seen. Absent:
     * reported as anything else is. */
    refused?: (reason: string) => void;
    changed?: (keepSelection?: boolean) => void;
    checkpoint?: () => void;
    discardCheckpoint?: () => void;
    closeInspector?: () => void;
    milestone?: (key: 'cut' | 'tune' | 'paint') => void;
    selectionChanged?: (selection: {
        deep?: boolean;
        pillOn?: boolean;
    }) => void;
    requestUndo?: () => void;
    /** Resizes the active piece as the size fields do (placement, ceiling and fitting rules included); false when refused. */
    resizeCabinet?: (axis: 'w' | 'h' | 'd', value: number) => boolean;
}
