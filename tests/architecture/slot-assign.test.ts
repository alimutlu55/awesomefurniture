import type { ResolvedCollection } from '../../src/catalogue/domain/resolved-catalog';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import assert from 'node:assert/strict';
import test from 'node:test';
import { platformStudio } from '../../src/setup/domain/platform-catalog';
import type { AnyCollection } from '../../src/catalogue/domain/collection-registry';
import { COLLECTIONS } from '../../src/setup/domain/collections';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
import { resolveCatalog } from '../../src/setup/domain/resolve-catalog';
import { FURNITURE } from '../../src/furniture/domain/furniture';
import { DEFAULT_HINGE } from '../../src/furniture/domain/wardrobe/hinge-rules';
import { completeProfile } from '../helpers/complete-profile';

test('settable slots round-trip offered items and preserve new pieces at the platform defaults', () => {
  for (const collection of COLLECTIONS as readonly AnyCollection[]) {
    const { offered }: ResolvedCollection<unknown> = platformCatalog().collections.get(collection.key as typeof COLLECTIONS[number]['key']);
    for (const slot of collection.slots) {
      if (!slot.assign) continue;
      for (const module of FURNITURE.filter(module => slot.kinds(module.key))) {
        const design = module.newDesign(PLATFORM_STUDIO), before = structuredClone(design);
        const label = `${collection.key}.${slot.key}.${module.key}`;
        const platformId = slot.platformDefault(design, platformStudio());
        for (const { id, item } of offered) {
          if (slot.accepts && !slot.accepts(item)) continue;
          const changed = slot.assign(design, id, PLATFORM_STUDIO);
          assert.equal(slot.platformDefault(changed, platformStudio()), id, label);
          if (id === platformId) assert.deepEqual(changed, before, label);
        }
        assert.deepEqual(design, before, label);
      }
    }
  }
});

test('hinge slots accept matching roles and refuse mismatched roles', () => {
  const ok = resolveCatalog(completeProfile({ collections: { hinges: { defaults: { doors: { wardrobe: DEFAULT_HINGE } } } },
  }), { business: 'test-shop' });
  assert.equal(ok.ok, true);
  const bad = resolveCatalog(completeProfile({ collections: { hinges: { defaults: { doors: { wardrobe: 'wide' } } } },
  }), { business: 'test-shop' });
  assert.deepEqual(bad, { ok: false, problems: [{
    path: 'collections.hinges.defaults.doors.wardrobe', message: 'the doors slot does not accept "wide"',
  }] });
});
