/**
 * Handles: every kind of handle a front can take, the sizes each comes in, and the finishes.
 *
 * Declared in the domain hardware registry (`HANDLE_ENTRY`, `HANDLE_FINISH_CATALOG` in `src/catalogue/domain/hardware/handles-hardware.ts`).
 * Saved materials, the Fronts panel, the 3D view, the hardware list and Make ask it; never copy its keys or sizes into
 * another file.
 */
import { HANDLE_ENTRY, HANDLE_FINISH_CATALOG, type HandleFinishDef } from '../hardware/handles-hardware';
import type { HardwareVariantSpec } from '../hardware/hardware-types';
import type { StudioContext } from '../studio-context';

export const HANDLE_SOURCE = HANDLE_ENTRY.source;

/** The platform's handle finishes, and how the 3D view draws each. Push-to-open has no handle at all: a latch opens the front. */
export const HANDLE_FINISH_DEFS = HANDLE_FINISH_CATALOG;
/** A handle finish's id: a platform key or a business's own (`b:<business>:<id>`, B82). */
export type HandleFinish = string;
/** The finish with no handle: fronts open on a push latch. */
export const PUSH_TO_OPEN: HandleFinish = 'handleless_tip_on';
/** A handle finish by its id: `known`'s when given (a server request's catalog, B90), else the installed catalog's (own
 * finishes too); undefined when unknown. */
export const findHandleFinish = (studioCtx: StudioContext, key: string | undefined): HandleFinishDef | undefined =>
  key === undefined ? undefined : studioCtx.get('handle-finishes', key)?.item;
/** A handle finish to draw: an unknown id draws as the platform's first finish, never throws. */
export const handleFinishDef = (studioCtx: StudioContext, key: string | undefined): HandleFinishDef =>
  findHandleFinish(studioCtx, key) ?? HANDLE_FINISH_DEFS[0]!;

export type HandleSize = number | 'full';
/** How a handle is fixed: two screws through the front, one, two into the back of the front near its edge, or none (a
 * pocket routed into the front, or a profile set into its edge). */
export type HandleFixing = 'through' | 'single' | 'back' | 'none';
export interface HandleDef {
  readonly key: string;
  /** The platform kind whose placement, fixing and art this handle takes. */
  readonly role: HandleKind;
  readonly name: string;
  readonly code?: string;
  readonly supplier?: string;
  readonly picture?: string;
  /** What one costs, euros before VAT, where it states a price. */
  readonly priceEur?: number;
  /** Sizes it comes in, smallest first; an empty list for a knob (one screw). */
  readonly sizes: readonly HandleSize[];
  readonly fixing: HandleFixing;
  /** How far it stands proud of the front's face, mm. */
  readonly projectionMm: number;
}

export type HandleKind = 'bar' | 'knob' | 'edge' | 'recessed' | 'profile' | 'full' | 'bridge' | 'bow' | 'tbar';

export function handleFromVariant(v: HardwareVariantSpec): HandleDef {
  return {
    key: v.key,
    role: (v.role ?? v.key) as HandleKind,
    name: v.name,
    ...(v.code ? { code: v.code } : {}),
    ...(v.supplier ? { supplier: v.supplier } : {}),
    ...(v.picture ? { picture: v.picture } : {}),
    ...(v.priceEur !== undefined ? { priceEur: v.priceEur } : {}),
    sizes: v.fullSpan ? (['full'] as const) : (v.sizesMm ?? []),
    fixing: v.fixing ?? 'through',
    projectionMm: v.projectionMm ?? 0,
  };
}

export function variantFromHandle(h: HandleDef): HardwareVariantSpec {
  const fullSpan = h.sizes.includes('full');
  const sizesMm = h.sizes.filter((s): s is number => typeof s === 'number');
  return {
    key: h.key,
    role: h.role,
    name: h.name,
    ...(h.code ? { code: h.code } : {}),
    ...(h.supplier ? { supplier: h.supplier } : {}),
    ...(h.picture ? { picture: h.picture } : {}),
    ...(h.priceEur !== undefined ? { priceEur: h.priceEur } : {}),
    sizeLabel: fullSpan ? 'full' : sizesMm.length ? `${sizesMm[0]} mm` : 'single',
    sizesMm,
    ...(fullSpan ? { fullSpan: true } : {}),
    fixing: h.fixing,
    projectionMm: h.projectionMm,
  };
}

export const HANDLES: readonly (HandleDef & { readonly key: HandleKind })[] = (HANDLE_ENTRY.variants ?? []).map(
  v => handleFromVariant(v) as HandleDef & { readonly key: HandleKind },
);

export const HANDLE_KINDS = HANDLES.map(h => h.key) as readonly HandleKind[];
/** A handle by id: `known`'s when given (a server request's catalog, B90), else the installed catalog's. */
export const findHandleKind = (studioCtx: StudioContext, key: string | undefined): HandleDef | undefined =>
  key === undefined ? undefined : studioCtx.get('handles', key)?.item;
/** A handle by id; throws for an id the catalog does not know (B87: never the first handle instead). */
export const handleKind = (studioCtx: StudioContext, key: string | undefined): HandleDef => {
  const def = findHandleKind(studioCtx, key);
  if (!def) throw new Error(`Unknown handle: ${key}`);
  return def;
};
export const handleDisplayName = (def: HandleDef): string => def.code ? `${def.name} · ${def.code}` : def.name;

/** What a design without a handle choice has: today's 128 mm bar. */
export const DEFAULT_HANDLE = Object.freeze({ kind: 'bar', size: 128 } as const satisfies { kind: HandleKind; size: HandleSize });

/** Whether `size` is one `kind` comes in (a knob takes none). */
export const handleSizeFits = (studioCtx: StudioContext, kind: string | HandleDef, size: HandleSize | undefined) => {
  const sizes = (typeof kind === 'string' ? handleKind(studioCtx, kind) : kind).sizes as readonly HandleSize[];
  return sizes.length === 0 ? size === undefined : size !== undefined && sizes.includes(size);
};

/** A design's handle: its kind, size and finish, with the defaults (128 mm bar) for designs saved before handles had a
 * kind. A size the kind does not come in falls back to the kind's nearest. */
export function resolveHandle(studioCtx: StudioContext,
  materials: { handleKind?: string | undefined; handleSize?: HandleSize | undefined; handleFinish: HandleFinish } | undefined) {
  const kind = handleKind(studioCtx, materials?.handleKind ?? DEFAULT_HANDLE.kind), sizes = kind.sizes as readonly HandleSize[];
  const asked = materials?.handleKind ? materials.handleSize : DEFAULT_HANDLE.size;
  const size: HandleSize | undefined = sizes.length === 0 ? undefined : asked !== undefined && sizes.includes(asked) ? asked : sizes[0];
  const finish = materials?.handleFinish ?? 'brushed_brass';
  return { kind, size, finish, none: finish === PUSH_TO_OPEN };
}

/** Resolve a single door leaf's handle, merging any per-leaf override over the cabinet's default handle. */
export function resolveLeafHandle(
  studioCtx: StudioContext,
  materials: { handleKind?: string | undefined; handleSize?: HandleSize | undefined; handleFinish: HandleFinish } | undefined,
  override?: { readonly kind?: string | undefined; readonly size?: HandleSize | undefined; readonly finish?: HandleFinish | undefined } | undefined,
) {
  if (!override) return resolveHandle(studioCtx, materials);
  // The default bar is implicit in a saved design. An explicit leaf size still belongs to that bar.
  const kind = override.kind ?? materials?.handleKind ?? (override.size !== undefined ? DEFAULT_HANDLE.kind : undefined);
  const sameKind = !override.kind || override.kind === materials?.handleKind;
  return resolveHandle(studioCtx, {
    handleKind: kind,
    handleSize: override.size ?? (sameKind ? materials?.handleSize : undefined),
    handleFinish: override.finish ?? materials?.handleFinish ?? 'brushed_brass',
  });
}

/** A front's own handle with `change` made to it: a size the new handle does not come in is dropped. */
export function withHandleOverride<T extends { readonly kind?: string | undefined; readonly size?: HandleSize | undefined; readonly finish?: HandleFinish | undefined }>(
  studioCtx: StudioContext, own: T | undefined, change: T): T {
  const { size, ...rest } = { ...own, ...change };
  return (size === undefined || rest.kind && !handleSizeFits(studioCtx, rest.kind, size) ? rest : { ...rest, size }) as T;
}

const FULL_END_SHORT_CM = (HANDLE_ENTRY.rules.clearanceMm.endCutShort ?? 100) / 10;

/** The screw centres along the front, from the handle's centre, in centimetres; `length` is the run of the front the
 * handle lies along (a door's height for a vertical handle). A full-height handle stops 5 cm short of each end. */
export function handleCentres(kind: HandleDef, size: HandleSize | undefined, length: number): number[] {
  if (kind.fixing === 'none') return [];
  if (kind.fixing === 'single' || size === undefined) return [0];
  const span = size === 'full' ? Math.max(0, length - FULL_END_SHORT_CM) : size / 10;
  return [-span / 2, span / 2];
}

/** A handle as Make sizes it on a fitting and the buy list: a bar by its centres ("128"), another by its name and size
 * ("Recessed pull 128", "Profile pull full height"). */
export const handleFittingSize = (handle: Pick<ReturnType<typeof resolveHandle>, 'kind' | 'size'>) => handle.kind.role === 'bar' ? String(handle.size)
  : handle.kind.name + (handle.size === undefined ? '' : handle.size === 'full' ? ' full height' : ' ' + handle.size);

/** How a handle is named on a list: "Bar handle 128 mm · brushed brass". */
export function handleLabel(studioCtx: StudioContext, handle: Pick<ReturnType<typeof resolveHandle>, 'kind' | 'size' | 'finish'>): string {
  const size = handle.size === undefined ? '' : handle.size === 'full' ? ' full height' : ` ${handle.size} mm`;
  return handleDisplayName(handle.kind) + size + ' · ' + finishWords(handleFinishDef(studioCtx, handle.finish));
}

/** How a finish is named in a line of text: its name in lower case ("brushed brass"), with an own finish's code. */
export const finishWords = (finish: { readonly name: string; readonly code?: string | undefined }): string =>
  finish.name.toLowerCase() + (finish.code ? ` (${finish.code})` : '');

/** Whether a handle stands on the front's edge (an edge or profile pull) rather than in from it. */
export const handleOnEdge = (kind: HandleDef) => kind.role === 'edge' || kind.role === 'profile';
/** How far in from the free edge a handle's centre stands on a door. Cm. */
const FROM_EDGE = (HANDLE_ENTRY.rules.edgeInsetMm ?? 40) / 10;
/** Stamped lip thickness of an edge/profile pull (from HANDLE_ENTRY), cm. */
export const EDGE_LIP_CM = (HANDLE_ENTRY.rules.clearanceMm.edgeLip ?? 1.5) / 10;
/** Half of the edge/profile pull lip: seats the pull flush with the door's edge so it never crosses into the reveal. Cm. */
const EDGE_LIP_INSET = EDGE_LIP_CM / 2;
/** How far below the top of a drawer front (>= 20 cm tall) a horizontal handle sits. Cm. */
const DRAWER_TOP_DROP = (HANDLE_ENTRY.rules.clearanceMm.topDrop ?? 60) / 10;
const [BAR, POST] = HANDLE_ENTRY.display.model3d.primitives;

/**
 * The room a handle takes on its front, cm: `along` the way it runs, `across` it, and how far it stands `proud` of the
 * face. `run` is the length of the front along it. The one size its placement, the fit proof and the 3D view read.
 */
export function handleExtent(handle: { readonly kind: HandleDef; readonly size: HandleSize | undefined }, run: number): { readonly along: number; readonly across: number; readonly proud: number } {
  const { kind, size } = handle, span = size === 'full' ? Math.max(4, run - FULL_END_SHORT_CM) : size === undefined ? 0 : size / 10;
  const proud = kind.projectionMm / 10;
  switch (kind.role) {
    case 'bar': case 'full': return { along: span + 3.2, across: Math.max(BAR!.sizeMm[0], POST!.sizeMm[0]) / 10, proud };
    case 'bridge': return { along: span + 1.05, across: 1.05, proud };
    case 'bow': return { along: span + 1, across: 1.44, proud };
    case 'tbar': return { along: 5.6, across: 1.56, proud };
    case 'knob': return { along: 3.04, across: 3.04, proud };
    case 'recessed': return { along: span + 1.6, across: 2.85, proud: .08 };
    case 'profile': return { along: run, across: 1.65, proud: .08 };
    case 'edge': return { along: span + 2, across: 1.52, proud };
  }
}
/** The handle a Make fitting is, read back from its kind and how it is listed (handleFittingSize). */
export function handleOfFitting(studioCtx: StudioContext, f: { readonly item?: string | undefined; readonly size?: string | undefined }): { readonly kind: HandleDef; readonly size: HandleSize | undefined } {
  const raw = f.size ?? '128', kind = f.item ? handleKind(studioCtx, f.item) : HANDLES.find(h => raw.startsWith(h.name)) ?? handleKind(studioCtx, 'bar'), end = /(\d+)$/.exec(raw);
  return { kind, size: !kind.sizes.length ? undefined : raw.endsWith('full height') ? 'full' : end ? Number(end[1]) : kind.sizes[0] };
}

/** Name the pull that was actually fitted, including any per-door choice of metal and centres. */
export function handlePurchaseLabel(studioCtx: StudioContext, line: { readonly item?: string; readonly size?: string; readonly handleFinish?: HandleFinish }, pieceFinish: HandleFinish) {
  return handleLabel(studioCtx, { ...handleOfFitting(studioCtx, line), finish: line.handleFinish ?? pieceFinish });
}

/**
 * Where a front's handle is, and its screws: the one place the 3D view and Make read it from. A door's handle sits at
 * `heightCm` from the floor where the leaf spans it, so the handles of a piece line up: the piece's own handle height
 * (front-values.ts handleHeightOf).
 */
export function handlePlacement(front: { readonly x0: number; readonly x1: number; readonly y0: number; readonly y1: number; readonly door: boolean;
  readonly hinge?: 'left' | 'right' | undefined; readonly outline?: readonly { x: number; y: number }[] | undefined;
  /** Along its bottom edge (a lift-up flap, lifted from below) rather than its top. */
  readonly bottom?: boolean | undefined;
  /** Across its middle: a drawer's overlay front on a wardrobe or storage piece (C5), its handle at the same place on
   * every drawer whatever each front's height. */
  readonly centred?: boolean | undefined },
  handle: { readonly kind: HandleDef; readonly size: HandleSize | undefined }, heightCm: number) {
  const { x0, x1, y0, door } = front, onEdge = handleOnEdge(handle.kind), back = handle.kind.fixing === 'back';
  let y1 = front.y1;
  if (door && front.outline) {
    // The handle stands in the strip from the leaf's free edge to its inset: under a slope or a rounded corner the leaf
    // is as tall there as its lowest point over the strip, so the handle keeps to the edge's straight run.
    const right = front.hinge === 'right', inset = back ? 1 : onEdge ? 0 : FROM_EDGE;
    const topAt = (x: number) => Math.max(-Infinity, ...front.outline!.flatMap((p, i, points) => {
      const q = points[(i + 1) % points.length]!;
      return p.x !== q.x && x >= Math.min(p.x, q.x) && x <= Math.max(p.x, q.x)
        ? [p.y + (q.y - p.y) * (x - p.x) / (q.x - p.x)] : [];
    }));
    // Half a millimetre in from the edge: the edge itself is where the outline turns.
    for (const x of [right ? x0 + .05 : x1 - .05, right ? x0 + inset : x1 - inset]) if (Number.isFinite(topAt(x))) y1 = Math.min(y1, topAt(x));
  }
  const along = handleCentres(handle.kind, handle.size, door ? y1 - y0 : x1 - x0);
  if (door) {
    const right = front.hinge === 'right', inset = onEdge ? EDGE_LIP_INSET : FROM_EDGE, x = right ? x0 + inset : x1 - inset;
    const preferred = handle.size === 'full' ? (y0 + y1) / 2 : y0 >= heightCm + 20 ? y0 + 8 : y1 <= heightCm ? y1 - 8 : Math.min(y1 - 10, Math.max(y0 + 10, heightCm));
    // Bridge and bow pulls leave knuckle room by the worktop. Existing pulls keep their original drilling positions.
    const setback = handle.kind.role === 'bridge' || handle.kind.role === 'bow' ? 3 : 1;
    // Keep the whole handle on this leaf, and both mounting points at least 10 mm in from its ends: one past the edge would stand in
    // front of the door above or below and hold it shut. The usual grip line holds wherever the handle's length allows it.
    const insetY = Math.min((y1 - y0) / 2, Math.max(setback + Math.max(0, ...along.map(Math.abs)), handleExtent(handle, y1 - y0).along / 2));
    const y = Math.max(y0 + insetY, Math.min(preferred, y1 - insetY));
    const sx = back ? (right ? x0 + 1 : x1 - 1) : x;
    return { x, y, vertical: true, back, screws: along.map(t => [sx, y + t] as const) };
  }
  const x = (x0 + x1) / 2, short = y1 - y0 < 20;
  if (front.bottom) {
    const y = onEdge ? y0 + EDGE_LIP_INSET : short ? (y0 + y1) / 2 : y0 + DRAWER_TOP_DROP;
    return { x, y, vertical: false, back, screws: along.map(t => [x + t, back ? y0 + 1 : y] as const) };
  }
  const y = onEdge ? y1 - EDGE_LIP_INSET : short || front.centred ? (y0 + y1) / 2 : y1 - DRAWER_TOP_DROP;
  return { x, y, vertical: false, back, screws: along.map(t => [x + t, back ? y1 - 1 : y] as const) };
}
