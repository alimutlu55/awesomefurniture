import type { LibraryPage } from '../saving/presentation/designs/library-tabs';

/** What the address calls each page of the library: `?view=designs`, or `?view=images` for the images beside them. */
const VIEWS = { designs: 'designs', beside: 'images' } as const satisfies Record<LibraryPage, string>;
export const libraryView = (page: LibraryPage): string => VIEWS[page];

/** The page of the library an address asks for; null when it is for a design. */
export function libraryPage(url: URL): LibraryPage | null {
  const view = url.searchParams.get('view');
  return view === VIEWS.designs ? 'designs' : view === VIEWS.beside ? 'beside' : null;
}
