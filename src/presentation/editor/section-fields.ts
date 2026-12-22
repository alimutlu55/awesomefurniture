import { createBayFloorField } from './bay-floor-field';
import { createCableHoleField } from './cable-hole-field';
import { requireStudioCtx, type StudioContext } from '../../domain/catalog/studio-context';

/** What Size offers for the chosen section, under Sections: its floor, then its cable hole. */
export function createSectionFields({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createSectionFields');
  const { syncBayFloorField } = createBayFloorField({ studioCtx }), { syncCableHoleField } = createCableHoleField({ studioCtx });

  /** Shows the rows for the chosen section (inspector-presenter.js calls it with the section diagram). */
  function syncSectionFields(...section: Parameters<typeof syncBayFloorField>) {
    syncBayFloorField(...section);
    syncCableHoleField(...section);
  }
  return { syncSectionFields };
}
