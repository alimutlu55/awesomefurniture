/**
 * Installs the platform's catalog for a test (B87): `{ business: PUBLIC_BUSINESS, profile: registryProfile() }`, the
 * profile `platformCatalog()` resolves (B91: the registries' own complete profile), so every lookup answers with the
 * registries' items. Nothing falls back to the
 * platform any more: a test that builds, draws or looks up items imports this first, one line:
 *
 *   import './helpers/install-platform';       (tests/architecture/*.test.ts: '../helpers/install-platform')
 *   require('./helpers/install-platform.cjs'); (tests/*.test.cjs)
 *
 * Not a preload in `npm test`: a test that installs its own catalog (a business) or proves the server needs none
 * (`server-without-catalog.test.ts`) must not get one, and a single file run alone must install what it reads.
 */
import { installCatalog, type CatalogSource } from '../../src/domain/catalog/active-catalog';
import { PUBLIC_BUSINESS } from '../../src/domain/catalog/platform-catalog';
import { registryProfile } from '../../src/domain/catalog/registry-profile';

export const PLATFORM_SOURCE: CatalogSource = { business: PUBLIC_BUSINESS, profile: registryProfile() };

installCatalog(PLATFORM_SOURCE);
