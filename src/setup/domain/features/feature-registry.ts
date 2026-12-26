import { MAX_LEAVES } from '../../../design/domain/wardrobe/front-settings';
import { creditFeature, type CreditFeatureKey } from '../../../catalogue/domain/credits/credit-catalog';
import { type FurnitureDesign, furnitureTraits } from '../../../design/domain/furniture/furniture-traits';

/**
 * The feature registry: every switchable capability of the platform, declared once with every surface that reaches it.
 * Toolbar actions, panels, deep links, agent tools, shortcuts and server endpoints read this registry through
 * `featureOn`. Anything not belonging to a switchable feature is listed in `CORE_ACTIONS` or `CORE_PANELS` with why.
 */

export type FeaturePiece = Pick<FurnitureDesign, 'product'>;

export interface FeatureSurfaces {
  readonly actions?: readonly string[];
  readonly panels?: readonly string[];
  readonly links?: readonly string[];
  readonly agentTools?: readonly string[];
  readonly shortcuts?: readonly string[];
  readonly endpoints?: readonly string[];
}

export interface FeatureDefinition<Key extends string = string> {
  readonly key: Key;
  readonly label: string;
  readonly help: string;
  readonly requires?: readonly string[];
  readonly appliesTo?: (piece: FeaturePiece) => boolean;
  readonly paidAs?: CreditFeatureKey;
  /** True for features only the operator grants: agreed only when an agreement lists them by name (or when there is no agreement). */
  readonly operatorGrant?: true;
  /** True for features that need per-business credits (B61) and cannot be agreed for a pilot record yet. Since B38 that is
   * `credits` only: designs, sharing, accounts and analytics belong to their business. */
  readonly requiresBusinessId?: true;
  readonly defaultFor: { readonly clients: boolean; readonly staff: boolean };
  readonly surfaces: FeatureSurfaces;
}

export type Feature<Key extends string = string> = Readonly<Omit<FeatureDefinition<Key>, 'requires' | 'surfaces'>> & {
  readonly requires: readonly string[];
  readonly surfaces: Readonly<Required<FeatureSurfaces>>;
};

const KEY_PATTERN = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;
const SURFACE_KINDS = ['actions', 'panels', 'links', 'agentTools', 'shortcuts', 'endpoints'] as const;

export function defineFeature<const Key extends string>(definition: FeatureDefinition<Key>): Feature<Key> {
  const { key, label, help, paidAs, defaultFor, surfaces } = definition;
  if (!KEY_PATTERN.test(key)) throw new Error(`Feature ${key}: its key must be kebab-case`);
  if (!label.trim()) throw new Error(`Feature ${key}: it needs a label`);
  if (!help.trim()) throw new Error(`Feature ${key}: it needs help text`);
  if (paidAs !== undefined && !creditFeature(paidAs)) throw new Error(`Feature ${key}: unknown credit feature ${paidAs}`);

  const frozenSurfaces = Object.freeze({
    actions: Object.freeze([...(surfaces.actions ?? [])]),
    panels: Object.freeze([...(surfaces.panels ?? [])]),
    links: Object.freeze([...(surfaces.links ?? [])]),
    agentTools: Object.freeze([...(surfaces.agentTools ?? [])]),
    shortcuts: Object.freeze([...(surfaces.shortcuts ?? [])]),
    endpoints: Object.freeze([...(surfaces.endpoints ?? [])]),
  });

  return Object.freeze({
    ...definition,
    requires: Object.freeze([...(definition.requires ?? [])]),
    defaultFor: Object.freeze({ clients: defaultFor.clients, staff: defaultFor.staff }),
    surfaces: frozenSurfaces,
  });
}

function checkRequirements(list: readonly Feature[]) {
  const byKey = new Map(list.map(entry => [entry.key, entry]));
  for (const entry of list) {
    for (const req of entry.requires) {
      if (!byKey.has(req)) throw new Error(`Feature ${entry.key}: unknown required feature ${req}`);
    }
  }
  const state = new Map<string, 'visiting' | 'done'>();
  function visit(key: string, trail: string[]) {
    if (state.get(key) === 'done') return;
    if (state.get(key) === 'visiting') throw new Error(`Feature requirements contain a cycle: ${[...trail, key].join(' -> ')}`);
    state.set(key, 'visiting');
    for (const req of byKey.get(key)!.requires) visit(req, [...trail, key]);
    state.set(key, 'done');
  }
  for (const entry of list) visit(entry.key, []);
}

export function featureRegistry<const List extends readonly Feature[]>(list: List) {
  const keys = list.map(entry => entry.key);
  if (new Set(keys).size !== keys.length) throw new Error('Two features share a key');
  checkRequirements(list);

  const bySurface = new Map<typeof SURFACE_KINDS[number], Map<string, Feature>>();
  for (const kind of SURFACE_KINDS) {
    const owners = new Map<string, Feature>();
    for (const entry of list) {
      for (const value of entry.surfaces[kind]) {
        const existing = owners.get(value);
        if (existing) throw new Error(`Surface ${kind}:${value} belongs to both ${existing.key} and ${entry.key}`);
        owners.set(value, entry);
      }
    }
    bySurface.set(kind, owners);
  }

  type Key = List[number]['key'];
  const feature = (key: Key): Extract<List[number], { key: Key }> => {
    const found = list.find(entry => entry.key === key);
    if (!found) throw new Error(`Unknown feature ${key}`);
    return found as Extract<List[number], { key: Key }>;
  };

  return {
    FEATURES: list,
    feature,
    featureForAction: (actionKey: string) => bySurface.get('actions')!.get(actionKey),
    featureForPanel: (panelId: string) => bySurface.get('panels')!.get(panelId),
    featureForLink: (linkKey: string) => bySurface.get('links')!.get(linkKey),
    featureForAgentTool: (toolName: string) => bySurface.get('agentTools')!.get(toolName),
    featureForShortcut: (shortcut: string) => bySurface.get('shortcuts')!.get(shortcut),
    /** The feature an API path belongs to (B90): the one listing the path, or a listed path it lies under
     * (`/api/credits/orders/<id>` is under `/api/credits/orders`). */
    featureForEndpoint: (path: string) => {
      const endpoints = bySurface.get('endpoints')!;
      for (let at = path; at; at = at.slice(0, at.lastIndexOf('/'))) {
        const owner = endpoints.get(at);
        if (owner) return owner;
      }
      return undefined;
    },
  };
}

/** Core toolbar and menu actions that are always on, with the reason each cannot be switched off. */
export const CORE_ACTIONS: Readonly<Record<string, string>> = Object.freeze({
  add: 'Open Add furniture when nothing is selected; the editor has no furniture without it',
  'all-finish': 'Finish for every piece, or for the pieces picked with Select; the Finish panel itself is core',
  'all-doors': 'Fronts for every piece, or for the pieces picked with Select',
  'line-up': 'Put the fronts of the picked pieces in one line',
  'several-duplicate': 'Copy each of the picked pieces',
  measure: 'Measure between two points of the room: press, drag, let go; every measure stays until Done; read only',
  'copy-finish': "Give the selected piece's whole finish to the pieces tapped",
  'select-several': 'Pick several pieces to change together',
  'several-done': 'Stop picking pieces with Select',
  'open-all': 'Open or close every front in the room (doors, flaps, drawers); a preview, never saved',
  'add-item': 'Add fittings into the selected section; basic interior editing needs it',
  resize: 'Size the selected piece, fitting or divider; dimensions are core to every design',
  more: 'Open the secondary actions menu for the current selection',
  fronts: 'Choose board materials and finishes for the selected piece',
  handles: 'Choose door type, front style and handles for the selected piece',
  'legs-top': 'Choose what the selected piece stands on, its top board and the filler strips beside it',
  duplicate: 'Copy the selected piece, fitting, divider or room item',
  'turn-piece': 'Turn the selected piece a quarter, as the R key does',
  reset: 'Reset the selected piece back to its defaults',
  remove: 'Remove the selected piece, fitting, divider, opening, ceiling or room item',
  new: 'Open the Add sheet from an installation, fixture, wall or room selection',
  replace: 'Replace a selected fitting with another fitting kind',
  stores: 'Set the storage purpose of a selected fitting',
  'open-fronts': 'Open or close every front of the selected piece (doors, flaps, drawers); a preview, never saved',
  'open-drawer': "Open or close the selected fitting's front: a pull-out drawer, or a kitchen cupboard's door",
  'item-hinge': "Hang the selected fitting's door, or its pull-out's handle, on the other side",
  'drawer-material': "Choose the material finish for the selected fitting's front: a drawer's, or a kitchen front's",
  'leaf-open': 'Swing the selected door leaf open or closed',
  'leaf-hinge': 'Flip the hinge side of a selected door leaf',
  'shelf-held': 'Hold the chosen shelf on four pins, adjusted up and down, or fix it between the boards beside it',
  'leaf-front': 'Choose the type, front style and handle of the selected door leaf',
  'drawer-front': "Choose the front style and handle of the selected fitting's front: a drawer's, a pull-out's",
  'leaf-divide': 'Place a divider in the opening of a door grown too wide',
  'leaf-shelf': 'Place a shelf in the opening of a door grown too tall',
  'leaf-join-up': 'Make one door of the selected door and the one above it',
  'leaf-join-down': 'Make one door of the selected door and the one below it',
  'leaf-join-left': 'Make one door of the selected door and the one left of it',
  'leaf-join-right': 'Make one door of the selected door and the one right of it',
  'leaf-material': 'Choose the material finish for the selected door leaf',
  'leaf-facts': 'Show hardware and size facts for the selected door leaf',
  'leaf-remove': 'Take the selected door off its opening',
  'leaf-separate': 'Separate a joined door back into one door per space',
  ...Object.fromEntries(Array.from({ length: MAX_LEAVES + 1 }, (_, n) => [
    `leaves-${n}`, n === 0 ? 'Take a door off its opening' : `Set a door opening to ${n} ${n === 1 ? 'leaf' : 'leaves'}`,
  ])),
  undo: 'Undo the last design change',
  redo: 'Redo the last undone design change',
});

/** Core panels mounted by the editor that are always on, with the reason each cannot be switched off. */
export const CORE_PANELS: Readonly<Record<string, string>> = Object.freeze({
  'add-menu': 'Add furniture and Add item sheets (#pop2); nothing can be placed without them',
  'pill-menu': 'Add-to-section menu (#pill-menu) for interior fittings',
  'item-panel': 'Fitting size, alignment, purpose and finish popover (#pop3)',
  'divider-panel': 'Divider and shelf gap and height popover (#pop4)',
  'left-panel': 'Cabinet Size, Sections, Finish and Fronts sidebar (#left)',
  'plan-panel': 'Storage & fit summary and piece dimensions readout (#plan-panel)',
  menu: 'Main editor dropdown menu (#menu)',
  'help-panel': 'Keyboard shortcuts and help dialog (#help-panel)',
  'return-card': 'Welcome back summary card, unsaved-work pause reminder and the usage data question',
});

export const {
  FEATURES, feature, featureForAction, featureForPanel, featureForLink,
  featureForAgentTool, featureForShortcut, featureForEndpoint,
} = featureRegistry([
  defineFeature({
    key: 'auto-design', label: 'Auto design',
    help: 'Plans interior storage layouts for what the person owns inside a wardrobe or storage piece.',
    appliesTo: piece => furnitureTraits(piece).autoDesign,
    defaultFor: { clients: true, staff: true },
    surfaces: { actions: ['auto'], panels: ['auto-design'] },
  }),
  defineFeature({
    key: 'sketch', label: 'Sketch',
    help: 'Draws a wardrobe or storage piece from the front as boards and spaces, or builds a spec layout.',
    appliesTo: piece => furnitureTraits(piece).sketch,
    defaultFor: { clients: true, staff: true },
    surfaces: { actions: ['sketch'], panels: ['sketch'] },
  }),
  defineFeature({
    key: 'make', label: 'Make',
    help: 'Breaks a piece down into cut parts, joints, drilling, hardware, cut layouts and free parts export.',
    defaultFor: { clients: true, staff: true },
    surfaces: {
      actions: [
        'make', 'make-done', 'make-fronts', 'make-measures', 'make-view', 'make-parts',
        'view-iso', 'view-front', 'view-side', 'view-top', 'look-lines', 'look-material', 'look-xray',
        'make-open', 'make-numbers', 'make-apart',
      ],
      panels: ['make'],
      agentTools: ['make_design', 'make'],
    },
  }),
  defineFeature({
    key: 'assembly', label: 'Assembly Studio',
    help: 'Plays an interactive step-by-step 3D assembly guide for the open piece.',
    requires: ['make'],
    defaultFor: { clients: true, staff: true },
    surfaces: { actions: ['make-assembly'], panels: ['assembly'] },
  }),
  defineFeature({
    key: 'credits', label: 'Credits',
    help: 'Shows the credit balance, wallet, pack checkout and credit confirmation prompts.',
    requiresBusinessId: true,
    defaultFor: { clients: true, staff: true },
    surfaces: {
      panels: ['credits'],
      links: ['checkout', 'order'],
      endpoints: ['/api/credits', '/api/credits/checkout', '/api/credits/spend', '/api/credits/orders',
        '/api/payments/test/checkout', '/api/payments/test/complete'],
    },
  }),
  defineFeature({
    key: 'drawings', label: 'Technical drawings',
    help: 'Generates A3 technical drawing sets, PDF exports and Make cut-list exports.',
    requires: ['credits'],
    paidAs: 'technical-drawings',
    defaultFor: { clients: true, staff: true },
    surfaces: { actions: ['drawings'], panels: ['drawings'] },
  }),
  defineFeature({
    key: 'ai-images', label: 'AI images',
    help: 'Generates photorealistic 2K room visualizations of the design.',
    requires: ['credits'],
    paidAs: 'ai-image',
    defaultFor: { clients: true, staff: true },
    surfaces: { panels: ['ai-images'], endpoints: ['/api/design-images'] },
  }),
  defineFeature({
    key: 'studio', label: 'Studio rooms',
    help: 'Switches to Studio mode to add and edit walls, openings, ceilings, fixtures and furnishings.',
    defaultFor: { clients: true, staff: true },
    surfaces: {
      actions: [
        'wall-size', 'wall-paint', 'split', 'opening-size', 'ceiling-size', 'flip', 'room-size', 'room-paint', 'draw-wall', 'door-opens', 'slope-wall',
        'fixture-type', 'furnishing-type', 'fixture-size', 'fixture-finish', 'turn',
      ],
      panels: ['studio'],
    },
  }),
  defineFeature({
    key: 'furniture-sets', label: 'Ready-made furniture',
    help: 'Offers furniture sets (a whole kitchen, a laundry wall, a wardrobe wall...) in Add furniture and by ?starter=set links, placed whole and changed piece by piece.',
    defaultFor: { clients: true, staff: true },
    surfaces: { panels: ['furniture-sets'], links: ['set'] },
  }),
  defineFeature({
    key: 'room-templates', label: 'Ready-made rooms',
    help: 'Offers furnished rooms (the room with its furniture in it) in the Room panel and by ?starter=room links.',
    // A business's own room may place furniture sets.
    requires: ['furniture-sets', 'studio'],
    defaultFor: { clients: true, staff: true },
    surfaces: { panels: ['room-templates'], links: ['room'] },
  }),
  defineFeature({
    key: 'design-check', label: 'Design check',
    help: 'Opens the Design check panel (findings, passport and changes) and the agent inspect tool.',
    defaultFor: { clients: true, staff: true },
    surfaces: { panels: ['design-check'], agentTools: ['inspect_design', 'check'] },
  }),
  defineFeature({
    key: 'price-estimates', label: 'Price estimates',
    help: 'Shows indicative three-way price estimates in Design check (Price tab), Make and the agent inspect tool.',
    operatorGrant: true,
    defaultFor: { clients: true, staff: true },
    surfaces: { panels: ['price-estimates'] },
  }),
  defineFeature({
    key: 'marketing-site', label: 'Marketing site',
    help: 'Serves the public marketing pages, /llms.txt, the sitemap and an indexable robots.txt on this studio\'s address, and points agents to /llms.txt.',
    operatorGrant: true,
    defaultFor: { clients: true, staff: true },
    surfaces: {},
  }),
  defineFeature({
    key: 'welcome', label: 'Welcome',
    help: 'Greets empty designs with the guided room-and-belongings setup ("Plan from what I own") and fit reveal.',
    defaultFor: { clients: true, staff: true },
    surfaces: { panels: ['welcome'], links: ['welcome'] },
  }),
  defineFeature({
    key: 'moods', label: 'Moods and lighting',
    help: 'Offers scene looks (Living, Maquette, Workshop), sound effects and the time-of-day lighting dial.',
    defaultFor: { clients: true, staff: true },
    surfaces: { panels: ['moods'] },
  }),
  defineFeature({
    key: 'sharing', label: 'Sharing',
    help: 'Shares a design link from the menu, gives an assistant the same link (share_design) and opens shared #design= links.',
    defaultFor: { clients: true, staff: true },
    surfaces: { actions: ['share'], panels: ['share'], links: ['design'], agentTools: ['share_design', 'share'] },
  }),
  defineFeature({
    key: 'account', label: 'Accounts',
    help: 'Allows signing in, creating an account and keeping guest work in an account.',
    defaultFor: { clients: true, staff: true },
    surfaces: { panels: ['account'], endpoints: ['/api/account/merge'] },
  }),
  defineFeature({
    key: 'analytics', label: 'Product analytics',
    help: 'Sends first-party product analytics for this studio\'s visitors.',
    defaultFor: { clients: true, staff: true },
    surfaces: { endpoints: ['/api/analytics'] },
  }),
] as const);

export type FeatureKey = typeof FEATURES[number]['key'];
