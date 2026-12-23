import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
import { resolveCatalog } from '../../src/setup/domain/resolve-catalog';
import { deserializeBusinessProfile, parseBusinessProfile } from '../../src/setup/infrastructure/serialization/business-profile-codec';
import { marksToPdf } from '../../src/documents/presentation/pdf-writer';
import { completeProfile } from '../helpers/complete-profile';

test('studio supportEmail is validated as an email address and studio.logo resolves through the assets prefix', () => {
  const valid = parseBusinessProfile(completeProfile({
    studio: { name: 'Atelier du Bois', logo: 'asset:studio/logo.png', supportEmail: 'hello@atelier.example' },
  }));
  assert.equal(valid.studio?.supportEmail, 'hello@atelier.example');

  assert.throws(
    () => parseBusinessProfile(completeProfile({ studio: { name: 'Bad Mail', supportEmail: 'not-an-email' } })),
    /must be a valid email address/,
  );

  const withoutAssets = resolveCatalog(valid, { business: 'atelier' });
  assert.equal(withoutAssets.ok, false);
  if (!withoutAssets.ok) {
    assert.deepEqual(withoutAssets.problems, [
      { path: 'studio.logo', message: 'requires an assets prefix on the catalog source' },
    ]);
  }

  const withAssets = resolveCatalog(valid, { business: 'atelier', assets: '/business-assets/' });
  assert.ok(withAssets.ok);
  assert.equal(withAssets.catalog.studio?.logo, '/business-assets/studio/logo.png');
});

test('a studio may name its page title: optional text up to 80 characters, kept by the codec and the catalog (B66)', () => {
  const titled = parseBusinessProfile(completeProfile({ studio: { name: 'Atelier du Bois', title: 'Atelier du Bois — Wardrobes' } }));
  assert.equal(titled.studio?.title, 'Atelier du Bois — Wardrobes');
  const resolved = resolveCatalog(titled, { business: 'atelier' });
  assert.ok(resolved.ok);
  assert.equal(resolved.catalog.studio?.title, 'Atelier du Bois — Wardrobes');
  assert.equal(parseBusinessProfile(completeProfile({ studio: { name: 'Atelier du Bois' } })).studio?.title, undefined);
  assert.throws(() => parseBusinessProfile(completeProfile({ studio: { name: 'Long', title: 'x'.repeat(81) } })), /title/);
  assert.throws(() => parseBusinessProfile(completeProfile({ studio: { name: 'Number', title: 42 } })), /title/);
});

test('the registries\' catalog has no studio, and a business\'s catalog carries its resolved studio (B66)', () => {
  assert.equal(platformCatalog().studio, undefined);

  const joineryProfile = deserializeBusinessProfile(readFileSync('tests/fixtures/businesses/joinery.json', 'utf8'));
  const resolved = resolveCatalog(joineryProfile, { business: 'joinery', assets: '/business-assets/' });
  assert.ok(resolved.ok);
  const studio = resolved.catalog.studio!;
  assert.equal(studio.name, 'Atelier du Bois');
  assert.equal(studio.logo, '/business-assets/studio/atelier-du-bois.png');
  assert.equal(studio.accent, '#315d49');
  assert.equal(studio.supportEmail, 'bonjour@atelier-du-bois.example');
});

test('marksToPdf writes the supplied studio name as PDF Producer, which every caller passes (B66)', () => {
  const decoder = new TextDecoder('latin1');
  const furnidrawPdf = decoder.decode(marksToPdf([[]], { w: 420, h: 297 }, 'Test Sheet', 'FurniDraw'));
  assert.match(furnidrawPdf, /\/Producer \(FurniDraw\)/);

  const studioPdf = decoder.decode(marksToPdf([[]], { w: 420, h: 297 }, 'Test Sheet', 'Atelier du Bois'));
  assert.match(studioPdf, /\/Producer \(Atelier du Bois\)/);
  assert.doesNotMatch(studioPdf, /\/Producer \(FurniDraw\)/);

  // Non-ASCII studio names (e.g. Łódź Joinery) are encoded as UTF-16BE PDF hex strings with BOM.
  const unicodeName = 'Łódź Joinery';
  const unicodePdf = decoder.decode(marksToPdf([[]], { w: 420, h: 297 }, 'Test Sheet', unicodeName));
  const match = unicodePdf.match(/\/Producer <FEFF([0-9A-F]+)>/);
  assert.ok(match, 'expected UTF-16BE hex string with FEFF BOM for non-ASCII producer');
  const decoded = Array.from(match[1]!.matchAll(/[0-9A-F]{4}/g), m => String.fromCharCode(parseInt(m[0], 16))).join('');
  assert.equal(decoded, unicodeName);
});
