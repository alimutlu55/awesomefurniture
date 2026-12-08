import { platformCatalog } from '../catalog/platform-catalog';
import type { ResolvedFeatures } from './features-section';
import {
  FEATURES, featureRegistry, type Feature, type FeatureKey, type FeaturePiece,
} from './feature-registry';

export type FeatureAudience = 'clients' | 'staff';

export interface FeatureCatalog {
  readonly features: ResolvedFeatures<string>;
}

export interface FeaturesPort {
  on(key: FeatureKey, piece?: FeaturePiece): boolean;
  action(actionKey: string, piece?: FeaturePiece): boolean;
  panel(panelId: string): boolean;
  link(linkKey: string): boolean;
  agentTool(toolName: string): boolean;
  shortcut(key: string): boolean;
  toolLabel(toolName: string): string;
}

function checkFeature(
  catalog: FeatureCatalog,
  key: string,
  audience: FeatureAudience,
  piece: FeaturePiece | undefined,
  registry: readonly Feature[],
  seen: Set<string>,
): boolean {
  if (seen.has(key)) return false;
  const entry = registry.find(item => item.key === key);
  if (!entry) return false;
  if (piece && entry.appliesTo && !entry.appliesTo(piece)) return false;
  const resolved = catalog.features.get(key);
  if (!resolved.agreed || !resolved[audience]) return false;
  seen.add(key);
  return entry.requires.every(req => checkFeature(catalog, req, audience, piece, registry, seen));
}

/** Whether a feature is on for this catalog, audience and (optional) furniture piece. Pure, Worker-safe. */
export function featureOn<Key extends string = FeatureKey>(
  catalog: FeatureCatalog,
  key: Key,
  audience: FeatureAudience,
  piece?: FeaturePiece,
  registry: readonly Feature[] = FEATURES,
): boolean {
  return checkFeature(catalog, key, audience, piece, registry, new Set());
}

/** The set of features switched on for this catalog, audience and (optional) furniture piece. */
export function featuresOn<Key extends string = FeatureKey>(
  catalog: FeatureCatalog,
  audience: FeatureAudience,
  piece?: FeaturePiece,
  registry: readonly Feature[] = FEATURES,
): ReadonlySet<Key> {
  const on = new Set<Key>();
  for (const entry of registry) {
    if (featureOn(catalog, entry.key, audience, piece, registry)) on.add(entry.key as Key);
  }
  return on;
}

/** Builds a feature query port over a resolved catalog, audience and registry. */
export function featuresPort(
  catalog: FeatureCatalog,
  audience: FeatureAudience,
  registry: readonly Feature[] = FEATURES,
): FeaturesPort {
  const lookups = featureRegistry(registry);
  const allowedOwner = (owner: Feature | undefined, piece?: FeaturePiece) =>
    !owner || featureOn(catalog, owner.key, audience, piece, registry);

  return Object.freeze({
    on: (key: FeatureKey, piece?: FeaturePiece) => featureOn(catalog, key, audience, piece, registry),
    action: (actionKey: string, piece?: FeaturePiece) => allowedOwner(lookups.featureForAction(actionKey), piece),
    panel: (panelId: string) => allowedOwner(lookups.featureForPanel(panelId)),
    link: (linkKey: string) => allowedOwner(lookups.featureForLink(linkKey)),
    agentTool: (toolName: string) => allowedOwner(lookups.featureForAgentTool(toolName)),
    shortcut: (key: string) => allowedOwner(lookups.featureForShortcut(key)),
    toolLabel: (toolName: string) => lookups.featureForAgentTool(toolName)?.label ?? toolName,
  });
}

let cachedDefault: FeaturesPort | undefined;
/** Public platform features for clients, used when a standalone mount omits `features`. */
export function defaultFeaturesPort(): FeaturesPort {
  cachedDefault ??= featuresPort(platformCatalog(), 'clients');
  return cachedDefault;
}
