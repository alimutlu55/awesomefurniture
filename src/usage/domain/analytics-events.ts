import type { CreditCurrency } from '../../catalogue/domain/credits/credit-catalog';
import type { NextStep } from '../../design/domain/project/next-step';

/**
 * Product analytics: what is measured, and nothing that identifies a person or reveals a design. Each event is one
 * entry in ANALYTICS_EVENTS; its properties are typed in AnalyticsEventMap. Properties are summary values only: counts,
 * sizes, registry keys, outcomes. Never an email, a name, a prompt, a token or the design itself.
 */
type Product = 'wardrobe' | 'kitchen';
type Style = 'realistic' | 'studio' | 'concept';
type MakeExportFormat = 'pdf' | 'csv' | 'parts_csv' | 'dxf';
/** How Make was left: Done, Escape, Studio | Furniture, the price or Design check it opened, the page hidden or closed. */
export type MakeExit = 'done' | 'escape' | 'view_mode' | 'price' | 'design_check' | 'page_hidden' | 'piece_gone' | 'editor_closed';
/** Where Assembly Studio was opened from: the toolbar, the panel's shortcut, a part's stage link, a Hardware row, the
 * closed gate's Retry, or the browser's Forward. */
export type AssemblyEntry = 'toolbar' | 'panel' | 'part' | 'hardware' | 'gate_retry' | 'history';
export type AssemblyExit = 'exit' | 'escape' | 'history' | 'make_closed' | 'page_hidden';

/** One visit to Make, sent when it closes: how long, how it ended, and which of its tools were used (and how often). */
export interface MakeVisitSummary {
  duration_ms: number; exit: MakeExit; resumed: boolean; part_count: number;
  /** The toolbar and View menu tools used ('apart', 'open', 'fronts', 'measures', 'numbers', 'parts', 'assembly',
   * 'look-material', 'view-front' ...), each once; `tool_uses` counts every tap. */
  tools_used: readonly string[]; tool_uses: number;
  panel_opened: boolean; tabs_viewed: readonly string[];
  parts_picked: number; part_picks: number; picks_canvas: number; picks_list: number; picks_step: number;
  findings_opened: number; hardware_rows_opened: number; edge_band_changed: boolean; construction_changes: number;
  /** Touches and clicks on the 3D view (turning it, or tapping a part), and whether it was zoomed with the wheel. */
  canvas_touches: number; zoomed: boolean;
  assembly_opens: number; assembly_ms: number; gate_blocks: number;
  price_opened: boolean; drawings_opened: boolean; design_check_opened: boolean;
  exports_requested: number; exports_saved: number;
  /** The last thing done before leaving ('open', 'tool:apart', 'pick', 'tab:cutting', 'gate:drawings', 'export:pdf:not_paid' ...). */
  last_action: string;
}

/** One visit to Assembly Studio, sent when it closes: how far the film got, and which controls were used. */
export interface AssemblyVisitSummary {
  duration_ms: number; exit: AssemblyExit; entry: AssemblyEntry | 'resumed'; part_count: number;
  /** Steps in the film; the furthest step played to (1-based); the step showing when it closed; played to the end. */
  steps_total: number; furthest_step: number; at_step: number; finished: boolean;
  /** How much of the film was played, as a share of its length (1 = once through; more when replayed). */
  watched_ratio: number;
  play_presses: number; pauses: number; reversed: boolean; steps_stepped: number; chapters_jumped: number; scrubbed: boolean;
  speed_changed: boolean; explore_used: boolean; parts_inspected: number; connections_shown: number;
  chapter_list_opened: boolean; guide_opened: boolean;
}

export interface AnalyticsEventMap {
  // Acquisition and start-up
  editor_session_started: { entry_type: 'new' | 'wardrobe_starter' | 'kitchen_starter' | 'restored_draft' | 'restored_cloud' | 'shared_session' | 'design_hash' | 'spec_hash' | 'library';
    utm_source: string | null; utm_medium: string | null; utm_campaign: string | null;
    /** The other site the visit came from, by host alone (`referrerHost`, src/app/analytics-platform.ts). */
    referrer_host: string | null; cloud_available: boolean };
  editor_startup_failed: {
    reason: 'webgl_unavailable' | 'storage_error' | 'unknown';
    webgl_status?: 'disabled' | 'software_renderer_unavailable' | 'gpu_process_unavailable' | 'context_limit' | 'unknown' | 'other_webgl_error';
    webgl_attempts?: number; automation?: boolean; browser_family?: string; browser_major?: number | null;
  };
  starter_design_loaded: { product: Product };
  /** `made` on a spec link: who wrote it, read from its form (`specLinkMade`): the site's own pages, a tool (`link()`,
   * the MCP server), or JSON written by hand, as an assistant in a chat does. */
  shared_link_opened: { link_kind: 'session' | 'design_hash' | 'spec_hash'; status: 'opened' | 'invalid'; made?: 'site' | 'tool' | 'written' };
  agent_api_invoked: { method: 'help' | 'check' | 'build' | 'change' | 'save' | 'share' | 'link' | 'describe' | 'inspect' | 'make'; ok: boolean };
  /** A request the agents' MCP server (`/mcp`) answered, recorded by the Worker: what was asked, by which client. */
  agent_mcp_called: { method: 'connect' | 'tools' | 'guide' | 'catalog' | 'start' | 'view' | 'actions' | 'apply' | 'check' | 'inspect' | 'make' | 'share' | 'link'; ok: boolean; client: string; protocol: string };
  /** A page, the guide, robots.txt or the sitemap fetched by an AI assistant or crawler (`agent-visitors.ts`). */
  agent_page_fetched: { agent: string; kind: 'assistant' | 'crawler'; page: 'guide' | 'robots' | 'sitemap' | 'page'; path: string };
  /** A marketing page seen; on the wardrobe designer page, a size typed and a board drawn (once each a visit), the editor opened. */
  landing_viewed: { page: string; referrer_host: string | null };
  landing_size_changed: Record<string, never>;
  landing_sketch_drawn: Record<string, never>;
  landing_editor_opened: { from: 'hero' | 'header'; changed_size: boolean; drew: boolean };
  // Welcome and experience
  welcome_opened: { trigger: 'initial_empty_design' | 'menu_plan_from_owned' };
  welcome_space_selected: { space_id: string; previewed_spaces_count: number };
  welcome_built: { space_id: string; persona_id: string; total_belongings: number; build_ok: boolean; duration_ms: number };
  welcome_skipped: { abandoned_at_step: 'space' | 'things'; space_id: string; time_spent_ms: number; manual?: boolean };
  fit_reveal_shown: { everything_fits: boolean; placed_count: number; missing_count: number };
  fit_reveal_action_clicked: { action: string };
  scene_mood_changed: { setting: 'look' | 'time' | 'lamp' | 'lens' | 'sound'; value: string };
  // Designing
  design_first_work_committed: { time_to_first_work_ms: number; piece_count: number };
  ready_made_design: { design_id: string; action: 'impression' | 'selected' | 'placed' | 'blocked' };
  furniture_piece_added: { product: Product; preset_id: string | null; placement: 'wall' | 'beside' | 'duplicate'; total_pieces_in_scene: number };
  kitchen_array_committed: { copies_added: number };
  /** Fit to wall: a kitchen made as long as its wall has room for, from the suggestion over the room or the Size panel. */
  kitchen_fitted_to_wall: { from: 'suggestion' | 'size'; cabinets_resized: number; cabinets_added: number };
  /** A wardrobe or storage piece fitted between its walls, or up to the ceiling, with filler strips: from the suggestion over
   * the room or the Size panel. */
  piece_fitted_to_room: { to: 'walls' | 'ceiling'; from: 'suggestion' | 'size'; product: Product; strips_added: number };
  /** A kitchen made a typed length, its cabinets sharing the change (the kitchen's Size). */
  kitchen_length_set: { cabinets_resized: number };
  /** A tool of the toolbar used: which, on what part (the bar's context: wardrobe, leaf, item, all, run...), and whether
   * it was on the bar or in More. What decides the order of each bar. */
  tool_used: { tool: string; part: string; from: 'bar' | 'more' | 'suggestion' };
  /** A next-step suggestion over the room: shown, taken or closed. */
  next_step_suggested: { step: string; outcome: 'taken' | 'closed' };
  /** The sketch sheet opened: a new piece drawn from the front, or the selected one redrawn (ideas/domain/sketch). */
  sketch_opened: { mode: 'new' | 'redraw' };
  /** A sketch built into the scene: its bays, spaces, leaves and how long it took to draw. */
  sketch_built: { mode: 'new' | 'redraw'; bays: number; spaces: number; leaves: number; duration_ms: number };
  wardrobe_shape_changed: { shape_kind: string; method: 'preset' | 'handle_drag' | 'numeric_input' };
  studio_room_edited: { action: string; detail_kind: string };
  // Auto design
  auto_design_opened: { wardrobe_w_cm: number; wardrobe_h_cm: number; wardrobe_d_cm: number };
  auto_design_proposals_generated: { proposal_count: number; complete_fit: boolean; compute_ms: number };
  auto_design_proposal_applied: { chosen_rank: number; chosen_archetype: string | null };
  // Make (one visit: make_opened, what happened inside it, then make_closed with the whole visit summed up)
  make_opened: { product: Product; part_count: number; finding_count: number };
  make_closed: MakeVisitSummary;
  /** `setting`: a method family a person chooses in Make (`inMake`: joints, back, carcass...), or a number set there. */
  make_construction_changed: { setting: string; value: string };
  make_export_saved: { format: MakeExportFormat; part_count: number };
  make_export_stopped: { format: MakeExportFormat; reason: 'gate_blocked' | 'not_paid' | 'piece_changed' | 'failed' };
  make_tab_viewed: { tab: 'parts' | 'hardware' | 'cutting' };
  make_price_opened: { product: Product };
  make_gate_blocked: { wanted: 'assembly' | 'drawings'; blocker_count: number; note_count: number; blocking_packs: readonly string[];
    blocking_rules: readonly string[] };
  make_gate_action: { action: 'retry' | 'open_check'; wanted: 'assembly' | 'drawings'; now_open: boolean };
  assembly_studio_opened: { part_count: number; direct: boolean; entry: AssemblyEntry; start_step: number };
  assembly_studio_closed: AssemblyVisitSummary;
  // Technical drawings
  drawings_opened: { sheet_count: number; ready_for_manufacture: boolean; blocking_findings_count: number; blocking_rule_ids: readonly string[];
    review_issues_count: number; wardrobe_count: number; kitchen_unit_count: number };
  drawings_pdf_exported: { sheet_count: number; ready_for_manufacture: boolean; blocking_findings_count: number };
  // AI design images
  ai_image_dialog_opened: { category: Product; piece_count: number; has_previous_result: boolean };
  ai_image_generation_started: { style: Style; category: Product; is_retry: boolean };
  ai_image_generation_completed: { style: Style; category: Product; latency_ms: number };
  ai_image_generation_failed: { style: Style; outcome: string; elapsed_ms: number };
  ai_image_downloaded: { style: Style; category: Product };
  // Accounts and credits
  credit_gate_triggered: { feature: string; gate_outcome: 'free_or_pass' | 'paid_confirm_prompt' | 'insufficient_credits' | 'account_required';
    balance: number; cost: number };
  account_sheet_opened: { trigger: 'menu' | 'credits' | 'keep_work'; initial_view: string };
  account_auth_submitted: { method: string; outcome: 'success' | 'otp_sent' | 'error'; error_code: string | null };
  guest_work_handover_decided: { decision: 'adopted' | 'declined'; outcome: 'success' | 'failed' };
  wallet_opened: { trigger: 'menu' | 'insufficient_credits' | 'checkout_return'; needed_feature: string | null; balance: number };
  wallet_pack_selected: { pack_id: string };
  checkout_started: { pack_id: string; credits: number; amount_minor: number; currency: string; provider: string };
  payment_settled: { pack_id: string; credits: number; amount_minor: number; currency: string; settled_via: 'webhook' | 'return_poll' | 'cron_reconcile' };
  // Your designs and sharing
  design_library_action: { action: 'opened_library' | 'created_design' | 'switched_design' | 'renamed' | 'duplicated' | 'deleted'; local_only: boolean };
  design_shared: { product_mix: 'wardrobe' | 'kitchen' | 'both' | 'empty'; piece_count: number };
  // Coming back
  /** The return card: someone came back to a design with work in it. */
  return_card_shown: { next_step: NextStep; keep_safe: boolean };
  return_card_action: { action: 'next_step' | 'keep_safe' | 'not_now' | 'dismissed' | 'replaced';
    next_step: NextStep; keep_safe: boolean; elapsed_ms: number };
  /** A guest's first offer to keep their work in an account, in the visit they made it. */
  keep_work_offer_shown: { worked_s: number; pieces: number };
  keep_work_offer_action: { action: 'keep_safe' | 'not_now' | 'dismissed' | 'replaced'; elapsed_ms: number };
  /** May a visit's steps be kept together? (src/account/presentation/retention/usage-consent.ts): the question shown, and each
   * answer with where it was given, whether the person had changed the design by then, and the wording it answers. A yes is the first event of its session and the record of
   * the consent; a no carries no session. Shown without an answer is neither. */
  usage_consent_shown: Record<string, never>;
  usage_consent_changed: { choice: 'yes' | 'no'; from: 'banner' | 'menu'; worked: boolean; text_version: number };
}
export type AnalyticsEventName = keyof AnalyticsEventMap;
export type AnalyticsProperties<K extends AnalyticsEventName = AnalyticsEventName> = AnalyticsEventMap[K];

export type AnalyticsPillar = 'acquisition' | 'activation' | 'engagement' | 'realization' | 'monetization' | 'retention';
interface EventDefinition {
  readonly pillar: AnalyticsPillar;
  /** Counts towards the North Star: a design that reached something a person can make, show or share (drawings only
   * when they pass the manufacturing check). `analytics.weekly_realized_designs` lists the same events. */
  readonly realizes?: true;
  /** Sent by the Worker, never accepted from a browser. */
  readonly server?: true;
}

/** Every event, once. The Worker accepts only these names (and none marked `server` from a browser). */
export const ANALYTICS_EVENTS = {
  editor_session_started: { pillar: 'acquisition' }, editor_startup_failed: { pillar: 'acquisition' }, starter_design_loaded: { pillar: 'activation' },
  shared_link_opened: { pillar: 'acquisition' }, agent_api_invoked: { pillar: 'acquisition' },
  agent_mcp_called: { pillar: 'acquisition', server: true }, agent_page_fetched: { pillar: 'acquisition', server: true },
  landing_viewed: { pillar: 'acquisition' }, landing_size_changed: { pillar: 'acquisition' }, landing_sketch_drawn: { pillar: 'acquisition' }, landing_editor_opened: { pillar: 'acquisition' },
  welcome_opened: { pillar: 'activation' }, welcome_space_selected: { pillar: 'activation' }, welcome_built: { pillar: 'activation' },
  welcome_skipped: { pillar: 'activation' }, fit_reveal_shown: { pillar: 'activation' }, fit_reveal_action_clicked: { pillar: 'activation' },
  scene_mood_changed: { pillar: 'engagement' }, design_first_work_committed: { pillar: 'activation' },
  ready_made_design: { pillar: 'engagement' },
  furniture_piece_added: { pillar: 'engagement' }, kitchen_array_committed: { pillar: 'engagement' }, kitchen_fitted_to_wall: { pillar: 'engagement' }, piece_fitted_to_room: { pillar: 'engagement' },
  kitchen_length_set: { pillar: 'engagement' },
  tool_used: { pillar: 'engagement' }, next_step_suggested: { pillar: 'engagement' },
  sketch_opened: { pillar: 'engagement' }, sketch_built: { pillar: 'activation' },
  wardrobe_shape_changed: { pillar: 'engagement' }, studio_room_edited: { pillar: 'engagement' },
  auto_design_opened: { pillar: 'engagement' }, auto_design_proposals_generated: { pillar: 'engagement' },
  auto_design_proposal_applied: { pillar: 'engagement' },
  make_opened: { pillar: 'engagement' }, make_closed: { pillar: 'engagement' }, make_construction_changed: { pillar: 'engagement' },
  make_export_saved: { pillar: 'realization', realizes: true }, make_export_stopped: { pillar: 'realization' },
  make_tab_viewed: { pillar: 'engagement' }, make_price_opened: { pillar: 'engagement' },
  make_gate_blocked: { pillar: 'engagement' }, make_gate_action: { pillar: 'engagement' },
  assembly_studio_opened: { pillar: 'engagement' }, assembly_studio_closed: { pillar: 'engagement' },
  drawings_opened: { pillar: 'realization', realizes: true }, drawings_pdf_exported: { pillar: 'realization', realizes: true },
  ai_image_dialog_opened: { pillar: 'realization' }, ai_image_generation_started: { pillar: 'realization' },
  ai_image_generation_completed: { pillar: 'realization', realizes: true },
  ai_image_generation_failed: { pillar: 'realization' }, ai_image_downloaded: { pillar: 'realization' },
  credit_gate_triggered: { pillar: 'monetization' }, account_sheet_opened: { pillar: 'monetization' },
  account_auth_submitted: { pillar: 'monetization' }, guest_work_handover_decided: { pillar: 'monetization' },
  wallet_opened: { pillar: 'monetization' }, wallet_pack_selected: { pillar: 'monetization' },
  checkout_started: { pillar: 'monetization', server: true }, payment_settled: { pillar: 'monetization', server: true },
  design_library_action: { pillar: 'retention' }, design_shared: { pillar: 'realization', realizes: true },
  return_card_shown: { pillar: 'retention' }, return_card_action: { pillar: 'retention' },
  keep_work_offer_shown: { pillar: 'retention' }, keep_work_offer_action: { pillar: 'retention' },
  usage_consent_shown: { pillar: 'engagement' }, usage_consent_changed: { pillar: 'engagement' },
} as const satisfies Record<AnalyticsEventName, EventDefinition>;

export const isAnalyticsEvent = (name: unknown): name is AnalyticsEventName =>
  typeof name === 'string' && Object.hasOwn(ANALYTICS_EVENTS, name);
export const isServerEvent = (name: AnalyticsEventName): boolean => 'server' in ANALYTICS_EVENTS[name];
export const realizingEvents = (): AnalyticsEventName[] =>
  (Object.keys(ANALYTICS_EVENTS) as AnalyticsEventName[]).filter(name => 'realizes' in ANALYTICS_EVENTS[name]);

export type AnalyticsViewport = 'phone' | 'tablet' | 'desktop';
export type AnalyticsEntrySource = 'direct' | 'marketing_page' | 'shared_session' | 'design_link' | 'spec_link' | 'external';

/**
 * What a browser sends: what happened, never who did it. No visitor, account or design is named, so events can only be
 * counted. Where the person agreed (src/usage/application/usage-consent.ts), the events of one visit share a random
 * session id, which says nothing about them and is not used again. The country comes from the Worker.
 */
export interface AnalyticsEnvelope<K extends AnalyticsEventName = AnalyticsEventName> {
  /** New for every event: it only keeps a batch sent twice from being counted twice. */
  readonly eventId: string;
  /** Present only with the person's consent. */
  readonly sessionId?: string | undefined;
  readonly event: K;
  readonly occurredAt: string;
  readonly context: { readonly locale: string; readonly viewport: AnalyticsViewport; readonly entrySource: AnalyticsEntrySource;
    readonly referrerPath: string | null };
  readonly properties: AnalyticsProperties<K>;
}

/** The envelope as stored: with the country the Worker saw. */
export interface StoredAnalyticsEvent extends AnalyticsEnvelope {
  readonly country: string | null;
  readonly currency: CreditCurrency | null;
  readonly source: 'browser' | 'server';
  /** The business of the request the event came from (B90): the Worker's, from the request host's entry, never the
   * browser's. Absent on a server event no request business is known for (a payment settled by a webhook, whose order
   * records none): the table's default then applies. */
  readonly businessId?: string | undefined;
}

/** The viewport class the editor's own layout uses: phone below 600 px, tablet to 900 px. */
export function viewportClass(width: number): AnalyticsViewport {
  return width < 600 ? 'phone' : width < 901 ? 'tablet' : 'desktop';
}
