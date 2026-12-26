/**
 * Whether the editor's panels lie over the room, as a phone's sheets do: then a touch in the room puts them away, and what
 * they would hide waits. In a wider window they stand beside the room in the left bar (`data-left-bar` on the editor's root,
 * left-bar.ts), which alone says what is open there.
 */
export const panelsOverRoom = (app: HTMLElement): boolean => app.dataset.leftBar === undefined;

/** Whether the settings or the Add sheet lie over the room now. */
export const panelOverRoom = (app: HTMLElement): boolean => panelsOverRoom(app) && app.matches('.props-open,.adding');

/** Whether `part` of a panel stands beside the room, in the left bar. */
export const besideRoom = (part: Element): boolean => part.closest('[data-left-bar]') !== null;

/** The window is wide enough for the left bar (the same width as in the style sheets). */
export const WIDE_VIEW = '(min-width:901px)';
