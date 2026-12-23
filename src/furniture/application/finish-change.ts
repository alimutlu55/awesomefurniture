import type { AccessoryFinish, HandleFinish, HandleSize, TargetZone } from '../../design/domain/wardrobe/material-choices';

/** One finish a person chose, to put on any piece: a board decor on one part, a designer palette, handles or fittings. */
export type PaintChange =
  | { readonly kind: 'decor'; readonly zone: TargetZone; readonly id: string }
  | { readonly kind: 'palette'; readonly id: string }
  | { readonly kind: 'handleFinish'; readonly finish: HandleFinish }
  | { readonly kind: 'handle'; readonly handle: string; readonly size?: HandleSize | undefined }
  | { readonly kind: 'accessory'; readonly finish: AccessoryFinish }
  /** A handle's finish and style together, as the Handles part shows them. */
  | { readonly kind: 'handles'; readonly finish: HandleFinish; readonly handle: string; readonly size?: HandleSize | undefined }
  /** The whole look of another piece (Copy finish): its boards, handles and fittings' finish. */
  | { readonly kind: 'match'; readonly from: number };
