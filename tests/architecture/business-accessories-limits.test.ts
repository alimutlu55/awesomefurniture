import { catalogFromSource } from '../../src/domain/catalog/catalog-source';
import { studioContext } from '../../src/domain/catalog/studio-context';
import assert from 'node:assert/strict';
import test from 'node:test';
import { createSceneCommands } from '../../src/application/commands/scene-commands';
import type { EditorScene } from '../../src/application/projects/editor-scene';
import type { BusinessProfile } from '../../src/domain/catalog/business-profile';
import { hardwareThicknessLimits } from '../../src/domain/construction/parameter-limits';
import { pieceHardwareLimits } from '../../src/domain/hardware/piece-hardware';
import { catalogPort } from '../../src/domain/catalog/catalog-port';
import { completeProfile } from '../helpers/complete-profile';
const installedPort = () => catalogPort(testCatalog);

/**
 * Verifies two limit edge cases under an installed business catalog:
 * 1. End-hinged leaves count the `by-a-wall` (`wide`) slot's hinge so tighter door limits apply before placement.
 * 2. Two distinct own hinges that share the same display name do not merge into one limit record.
 */
const profile: BusinessProfile = completeProfile({
  collections: {
    hinges: {
      own: [
        {
          id: 'std-24',
          name: 'Studio Hinge',
          code: 'SH-110',
          supplier: 'Studio Hardware',
          role: 'standard',
          angleDeg: 110,
          loadKg: 4,
          softClose: 'yes',
          cupDiameterMm: 35,
          cupDepthMm: 13,
          cupRimMm: 5,
          boardMinMm: 16,
          boardMaxMm: 24,
        },
        {
          id: 'wide-20',
          name: 'Studio Hinge',
          code: 'SH-155',
          supplier: 'Studio Hardware',
          role: 'wide',
          angleDeg: 155,
          loadKg: 4,
          softClose: 'yes',
          cupDiameterMm: 35,
          cupDepthMm: 13,
          cupRimMm: 5,
          boardMinMm: 16,
          boardMaxMm: 20,
        },
      ],
      defaults: {
        doors: { wardrobe: 'b:limits-biz:std-24' },
        'by-a-wall': { wardrobe: 'b:limits-biz:wide-20' },
      },
    },
  },
});

const testCatalog = catalogFromSource({ business: 'limits-biz', profile });
const testKnown = studioContext(testCatalog);

test('pieceHardwareLimits includes by-a-wall hinge for end leaves and keeps distinct same-name own hinges separate', () => {
  const scene: EditorScene = { wardrobes: [], activeWardrobe: 0, nextWardrobeId: 1 };
  const wardrobe = createSceneCommands(() => scene, { studioCtx: installedPort() }).addCabinet();
  assert.ok(wardrobe);
  wardrobe.state.doors = 'hinged';

  const records = pieceHardwareLimits(testKnown, wardrobe.state);
  const hingeRecords = records.filter(r => r.key === 'Studio Hinge');
  assert.equal(hingeRecords.length, 2, 'two own hinges sharing a name must not merge into one record');

  const limits = hardwareThicknessLimits(records, ['door', 'front']);
  assert.equal(limits.min, 16);
  assert.equal(limits.max, 20, 'by-a-wall hinge narrows max thickness to 20 mm');
  assert.equal(limits.upper?.key, 'Studio Hinge');
});
