export type HandleSize = number | 'full';

export type HandleKind = 'bar' | 'knob' | 'edge' | 'recessed' | 'profile' | 'full' | 'bridge' | 'bow' | 'tbar';

/** An accessory finish's id: a platform key or a business's own (`b:<business>:<id>`, B82). */
export type AccessoryFinish = string;

export type TargetZone = 'carcass' | 'fronts' | 'worktop' | 'backing' | 'drawers' | 'backsplash';

/** A handle finish's id: a platform key or a business's own (`b:<business>:<id>`, B82). */
export type HandleFinish = string;

export interface ConfiguredMaterialsState {
  carcassDecorId: string;
  frontDecorId: string;
  handleFinish: HandleFinish;
  /** The handle's kind and size (handles.ts); absent: a 128 mm bar, as every design saved before handles had a kind. */
  handleKind?: string | undefined;
  handleSize?: HandleSize | undefined;
  internalAccessoryFinish: AccessoryFinish;
  worktopDecorId?: string | undefined;
  backingDecorId?: string | undefined;
  /** The drawers' bottom stock: the backing family's 6 mm stock (the backing itself where the family has none), saved with
   * the backing (`withBacking`, B72). Absent on designs saved before, which keep the read-time pick (`legacyDrawerBottomStock`). */
  drawerBottomDecorId?: string | undefined;
  drawerDecorId?: string | undefined;
  shelfDecorId?: string | undefined;
  backsplashDecorId?: string | undefined;
  frontProfile?: 'slab' | 'micro_shaker' | undefined;
  integratedLed?: boolean | undefined;
  linkedDecors?: boolean | undefined;
}
