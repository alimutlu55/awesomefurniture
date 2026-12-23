export function createSelectionState() {
    return { responsivePanel: null,
        /** @type {'studio' | 'furniture'} */
        viewMode: 'furniture',
        /** @type {'2d' | '3d'} */
        studioView: '3d',
        /** An opening or ceiling awaiting a wall chosen on the canvas. @type {string | null} */
        pendingStudioAction: null,
        showDimensions: true,
        /** The wardrobe size being slid or typed ('w', 'h' or 'd'): the model shows it with its gaps.
         * @type {false | 'w' | 'h' | 'd'} */
        editingSize: false,
        focusOn: false,
        pillOn: false,
        deep: false,
        itemBar: null,
        itemTypeMenu: null,
        ctxMenu: null,
        itemBarCache: null,
        addKey: null,
        popPos: null,
        popMin: false,
        /** Wardrobe skeleton handles and panel list are open. */
        shapeEditing: false,
        /** The selected wall or opening of the room, when a room part is selected instead of a wardrobe.
         * @type {import('../application/room-selection').RoomSelection} */
        room: null,
        /** The door leaf chosen by a tap on it ('bay.row.leaf'), with its wardrobe and bay. Not saved, not an undo step;
         * read it through chosenLeaf. @type {{ wardrobe: number, bay: number, key: string } | null} */
        leaf: null,
        /** The shelf board chosen by a tap on it: the opening it belongs to (its wardrobe, bay and fitting) and the edge it
         * lies on. Not saved, not an undo step; read it through chosenBoard (board-focus.ts).
         * @type {import('../application/board-selection').ChosenBoard | null} */
        board: null,
        /** Fronts on the chosen piece (door-mode.ts): its columns show, and a tap chooses one. Not saved. */
        placingDoors: false,
        /** The column of the piece's front its door is chosen for (door-choices.ts), by its first space; null: the whole
         * piece. Not saved. @type {string | null} */
        doorColumn: null
    };
}
/** The chosen door leaf's key while it stays chosen: its wardrobe is the one given and is focused, and its bay is
 * selected (deep) with no fitting or board inside it. Anything else chosen since lets it go.
 * @param {Pick<ReturnType<typeof createSelectionState>, 'leaf' | 'focusOn' | 'deep'>} selectionState @param {number | undefined} wardrobe
 * @param {import('../application/projects/editor-scene').ChosenInside} chosen */
export function chosenLeaf(selectionState, wardrobe, chosen) {
    const leaf = selectionState.leaf;
    return leaf && selectionState.focusOn && selectionState.deep && leaf.wardrobe === wardrobe && chosen.bay === leaf.bay && !(chosen.item >= 0) && !(chosen.divider >= 0) ? leaf.key : null;
}
