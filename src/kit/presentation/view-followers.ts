/** What stands on the page beside the 3D view's picture and follows what it shows: a measure, the marks of Fronts, a tick on a
 * piece. Each is put in its place after every drawing of the view, not in frames of its own: it would come a frame late.
 * It answers whether it stands elsewhere than before, and the view is drawn on while one does. */
export type ViewFollowers = Pick<Set<() => boolean>, 'add' | 'delete'>;
