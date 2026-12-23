import { mountEditor } from '../src/editor/presentation/mount-editor';
import { studioSettings } from '../src/setup/domain/business-profile';
import { nothingChosen } from '../src/editing/application/projects/editor-scene';
import { createEditorState } from '../src/furniture/application/projects/editor-state';
import { createKitchenDesign } from '../src/furniture/domain/kitchen/kitchen-design';
import { defaultMaterials } from '../src/catalogue/domain/materials/configured-materials';
import { studioContext } from '../src/catalogue/domain/studio-context';
import { platformCatalog } from '../src/setup/domain/platform-catalog';
import { BACKGROUND_WORK } from '../src/app/background-work';
import { readBusinessCatalogSource } from '../src/app/business-entry';
import { specOffer } from '../src/spec/application/spec-offer';
import { featuresPort } from '../src/setup/domain/features/feature-on';

const platform = studioContext(platformCatalog());

const kitchen = new URLSearchParams(location.search).get('cabinet') === 'kitchen-drawers';
const state = kitchen ? { ...createEditorState(platform), ...createKitchenDesign(platform, 'base', 'drawers'), fin: 'Oak' as const, materials: defaultMaterials('Oak') }
  : { ...createEditorState(platform), w: 80, h: 220, d: 60, n: 1, wt: [1], doors: 'none' as const,
    secs: [[{ k: 'drawer' as const, h: 30 }, { k: 'drawer' as const, h: 30 }, { k: 'drawer' as const, h: 30 }, { k: 'shelf' as const, h: 70 }]] };

/** Isolated mobile QA fixture. No cloud session, account, persistence or changes to the user's design. */
const editor = mountEditor({ features: featuresPort(platformCatalog(), 'clients'), specOffer: specOffer(platformCatalog()), backgroundWork: BACKGROUND_WORK, studio: studioSettings(readBusinessCatalogSource(document).profile.studio!), root: document.querySelector<HTMLElement>('#editor')!, initialScene: {
  activeWardrobe: 1, nextWardrobeId: 2, wardrobes: [{
    id: 1, name: 'Drawer camera review', x: 0, y: 0, z: 0, angle: 0,
    state, chosen: nothingChosen(),
  }],
} });
window.addEventListener('pagehide', () => editor.dispose(), { once: true });
import.meta.hot?.dispose(() => editor.dispose());
