import type { FieldProblem } from '../../catalogue/domain/construction/field-descriptors';

export const ASSET_PREFIX = 'asset:';

export function normalizeAssetsPrefix(assets: string | undefined): string | undefined {
  if (!assets) return undefined;
  return assets.endsWith('/') ? assets : `${assets}/`;
}

export type AssetResolveResult =
  | { readonly ok: true; readonly url: string }
  | { readonly ok: false; readonly problem: FieldProblem };

/** Resolves an `asset:<rel>` reference against the catalog source's URL prefix, or reports the missing prefix. */
export function resolveAssetRef(ref: string, assets: string | undefined, path: string): AssetResolveResult {
  const prefix = normalizeAssetsPrefix(assets);
  if (!prefix) {
    return { ok: false, problem: { path, message: 'requires an assets prefix on the catalog source' } };
  }
  return { ok: true, url: `${prefix}${ref.slice(ASSET_PREFIX.length)}` };
}
