import type { AnalyticsProperties, AssemblyEntry, AssemblyExit, AssemblyVisitSummary, MakeExit, MakeVisitSummary } from '../../domain/analytics/analytics-events';
import type { TrackEvent } from './analytics-port';

type Product = AnalyticsProperties<'make_opened'>['product'];
type Wanted = 'assembly' | 'drawings';
export type MakeExportKind = 'pdf' | 'csv' | 'parts' | 'dxf';

/** Where the film stood when Assembly Studio closed (read from the player by the view). */
export interface FilmFacts {
  readonly steps: number;
  /** The step showing, and the furthest step played to, both counted from 0. */
  readonly atStep: number;
  readonly furthestStep: number;
  readonly finished: boolean;
  /** Seconds of film played (either way), and the film's length in seconds. */
  readonly watched: number;
  readonly duration: number;
}

/**
 * What happens in Make, as the view reports it: one note per thing the person does. The notes are summed up into one
 * event when Make closes (make_closed) and one when Assembly Studio closes (assembly_studio_closed); the steps that
 * matter on their own (a tab, the gate closing, a save and what stopped it) are events of their own as well.
 */
export type MakeNote =
  | { kind: 'opened'; parts: number; findings: number }
  | { kind: 'closed'; exit: MakeExit }
  /** The page was hidden (another tab, the phone locked, the page closing) or shown again while Make was open. */
  | { kind: 'hidden'; film: FilmFacts | null }
  | { kind: 'shown'; studio: boolean }
  /** A toolbar or View menu tool, by its action key ('make-apart', 'look-xray', 'view-front' ...). */
  | { kind: 'tool'; key: string }
  | { kind: 'panel'; mode: 'list' | 'part'; tab: 'parts' | 'hardware' | 'cutting' }
  | { kind: 'tab'; tab: 'parts' | 'hardware' | 'cutting' }
  | { kind: 'pick'; part: number; via: 'canvas' | 'list' | 'step' | 'finding' }
  | { kind: 'touch'; zoom: boolean }
  | { kind: 'finding' } | { kind: 'hardware' } | { kind: 'price' } | { kind: 'drawings' }
  /** `setting`: a method family a person chooses in Make (method-registry.ts `inMake`), or a number set there. */
  | { kind: 'construction'; setting: string; value: string }
  | { kind: 'gate'; wanted: Wanted; blockers: number; notes: number; packs: readonly string[]; rules: readonly string[] }
  | { kind: 'gate_action'; action: 'retry' | 'open_check'; wanted: Wanted; open: boolean }
  | { kind: 'export'; format: MakeExportKind; parts: number; outcome: 'requested' | 'saved' | 'gate_blocked' | 'not_paid' | 'piece_changed' | 'failed' }
  | { kind: 'studio_opened'; parts: number; entry: AssemblyEntry; direct: boolean; step: number }
  /** A control in Assembly Studio, by its action ('play', 'chapter', 'mode', 'part', 'seek', 'speed' ...). */
  | { kind: 'studio'; action: string; value?: number }
  | { kind: 'studio_closed'; exit: AssemblyExit; film: FilmFacts };

function visitOf(at: number, parts: number, resumed: boolean) {
  return { at, parts, resumed, tools: new Set<string>(), toolUses: 0, panel: false, tabs: new Set<string>(), picked: new Set<number>(), picks: 0,
    via: { canvas: 0, list: 0, step: 0, finding: 0 }, findings: 0, hardware: 0, band: false, construction: 0, touches: 0, zoomed: false,
    studioOpens: 0, studioMs: 0, gateBlocks: 0, price: false, drawings: false, check: false, requested: 0, saved: 0, last: resumed ? 'resumed' : 'open' };
}
type Visit = ReturnType<typeof visitOf>;
function assemblyStudioOf(at: number, parts: number, entry: AssemblyEntry | 'resumed') {
  return { at, parts, entry, plays: 0, pauses: 0, reversed: false, steps: 0, chapters: 0, scrubbed: false, speed: false, explore: false,
    inspected: new Set<number>(), connections: 0, chapterList: false, guide: false };
}
type StudioVisit = ReturnType<typeof assemblyStudioOf>;

/** Make as it is being used: the visit that is open, the Assembly Studio open in it, and where their events go. */
interface Usage {
  readonly track: TrackEvent;
  readonly product: () => Product;
  readonly now: () => number;
  visit: Visit | null;
  studio: StudioVisit | null;
  /** Set when the person leaves Make for something it opened (the price, Design check): the Done that follows says so. */
  leavingFor: MakeExit | null;
  /** What was open when the page was hidden, for when it is shown again. */
  suspended: { readonly parts: number; readonly studio: AssemblyEntry | 'resumed' | null } | null;
}
type Note<K extends MakeNote['kind']> = Extract<MakeNote, { kind: K }>;

function closeVisit(use: Usage, exit: MakeExit) {
  if (!use.visit) return;
  const v = use.visit; use.visit = null;
  const summary: MakeVisitSummary = {
    duration_ms: Math.max(0, use.now() - v.at), exit: exit === 'done' && use.leavingFor ? use.leavingFor : exit, resumed: v.resumed, part_count: v.parts,
    tools_used: [...v.tools], tool_uses: v.toolUses, panel_opened: v.panel, tabs_viewed: [...v.tabs],
    parts_picked: v.picked.size, part_picks: v.picks, picks_canvas: v.via.canvas, picks_list: v.via.list, picks_step: v.via.step,
    findings_opened: v.findings, hardware_rows_opened: v.hardware, edge_band_changed: v.band, construction_changes: v.construction,
    canvas_touches: v.touches, zoomed: v.zoomed, assembly_opens: v.studioOpens, assembly_ms: v.studioMs, gate_blocks: v.gateBlocks,
    price_opened: v.price, drawings_opened: v.drawings, design_check_opened: v.check, exports_requested: v.requested, exports_saved: v.saved,
    last_action: v.last,
  };
  use.leavingFor = null;
  use.track('make_closed', summary);
}
function closeStudio(use: Usage, exit: AssemblyExit, film: FilmFacts) {
  if (!use.studio) return;
  const s = use.studio; use.studio = null;
  const ms = Math.max(0, use.now() - s.at);
  if (use.visit) use.visit.studioMs += ms;
  const summary: AssemblyVisitSummary = {
    duration_ms: ms, exit, entry: s.entry, part_count: s.parts, steps_total: film.steps, furthest_step: film.steps ? film.furthestStep + 1 : 0,
    at_step: film.steps ? film.atStep + 1 : 0, finished: film.finished, watched_ratio: film.duration > 0 ? film.watched / film.duration : 0,
    play_presses: s.plays, pauses: s.pauses, reversed: s.reversed, steps_stepped: s.steps, chapters_jumped: s.chapters, scrubbed: s.scrubbed,
    speed_changed: s.speed, explore_used: s.explore, parts_inspected: s.inspected.size, connections_shown: s.connections,
    chapter_list_opened: s.chapterList, guide_opened: s.guide,
  };
  use.track('assembly_studio_closed', summary);
}

const stepped = (s: StudioVisit) => { s.steps++; }, jumped = (s: StudioVisit) => { s.chapters++; }, explored = (s: StudioVisit) => { s.explore = true; };
/** What each control of Assembly Studio counts as, by its action; one that is not here counts for nothing. */
const CONTROLS = new Map<string, (s: StudioVisit) => void>([
  ['play', s => { s.plays++; }], ['reverse', s => { s.plays++; s.reversed = true; }], ['pause', s => { s.pauses++; }],
  ['previous', stepped], ['next', stepped], ['chapter', jumped], ['part-stage', jumped],
  ['seek', s => { s.scrubbed = true; }], ['speed', s => { s.speed = true; }], ['mode', explored], ['part', explored], ['fit', explored],
  ['connection', s => { s.connections++; }], ['chapters', s => { s.chapterList = true; }], ['guide', s => { s.guide = true; }],
]);
function studioAction(s: StudioVisit, { action, value }: Note<'studio'>) {
  if (action === 'part' && value !== undefined && value > 0) s.inspected.add(value);
  CONTROLS.get(action)?.(s);
}

/** Make opens, over a visit that was not closed if there is one. */
function open(use: Usage, n: Note<'opened'>) {
  if (use.visit) closeVisit(use, 'editor_closed');
  use.visit = visitOf(use.now(), n.parts, false); use.leavingFor = null; use.suspended = null;
  use.track('make_opened', { product: use.product(), part_count: n.parts, finding_count: n.findings });
}
/** The page is hidden: what is open is summed up now, as it may never be shown again. */
function suspend(use: Usage, v: Visit, film: FilmFacts | null) {
  const entry = use.studio ? use.studio.entry : null;
  if (film) closeStudio(use, 'page_hidden', film);
  use.suspended = { parts: v.parts, studio: entry };
  closeVisit(use, 'page_hidden');
}
/** The page is shown again: what was open goes on, counted anew. */
function resume(use: Usage, studioShown: boolean) {
  if (!use.suspended || use.visit) return;
  use.visit = visitOf(use.now(), use.suspended.parts, true);
  if (studioShown && use.suspended.studio) use.studio = assemblyStudioOf(use.now(), use.suspended.parts, 'resumed');
  use.suspended = null;
}
function openStudio(use: Usage, v: Visit, n: Note<'studio_opened'>) {
  if (use.studio) return;
  use.studio = assemblyStudioOf(use.now(), n.parts, n.entry); v.studioOpens++; v.last = 'assembly';
  use.track('assembly_studio_opened', { part_count: n.parts, direct: n.direct, entry: n.entry, start_step: n.step + 1 });
}
/** A file asked for, and what came of it: saved, or what stopped it. */
function exported(use: Usage, v: Visit, n: Note<'export'>) {
  const format = n.format === 'parts' ? 'parts_csv' : n.format;
  if (n.outcome === 'requested') { v.requested++; v.last = 'export:' + format; return; }
  v.last = 'export:' + format + ':' + n.outcome;
  if (n.outcome === 'saved') { v.saved++; use.track('make_export_saved', { format, part_count: n.parts }); }
  else use.track('make_export_stopped', { format, reason: n.outcome });
}

/** What a note counts as while Make is open, and what is told of it at once. A new kind of note does not compile without
 * a line here, but for the three that are heard without a visit (`handle`). */
const IN_MAKE: { readonly [K in Exclude<MakeNote['kind'], 'opened' | 'shown' | 'studio_closed'>]: (use: Usage, v: Visit, n: Note<K>) => void } = {
  hidden: (use, v, n) => suspend(use, v, n.film),
  closed: (use, _v, n) => closeVisit(use, n.exit),
  tool: (_use, v, n) => { const tool = n.key.replace(/^make-/, ''); v.tools.add(tool); v.toolUses++; v.last = 'tool:' + tool; },
  panel: (_use, v, n) => { v.panel = true; if (n.mode === 'list') v.tabs.add(n.tab); },
  tab: (use, v, n) => { v.tabs.add(n.tab); v.last = 'tab:' + n.tab; use.track('make_tab_viewed', { tab: n.tab }); },
  pick: (_use, v, n) => { v.picked.add(n.part); v.picks++; v.via[n.via]++; v.last = 'pick'; },
  touch: (_use, v, n) => { if (n.zoom) v.zoomed = true; else v.touches++; },
  finding: (_use, v) => { v.findings++; v.last = 'finding'; },
  hardware: (_use, v) => { v.hardware++; v.last = 'hardware'; },
  price: (use, v) => { v.price = true; v.last = 'price'; use.leavingFor = 'price'; use.track('make_price_opened', { product: use.product() }); },
  drawings: (_use, v) => { v.drawings = true; v.last = 'drawings'; },
  construction: (use, v, n) => {
    if (n.setting === 'edge_band_mm') v.band = true; else v.construction++;
    v.last = 'construction:' + n.setting;
    use.track('make_construction_changed', { setting: n.setting, value: n.value });
  },
  gate: (use, v, n) => {
    v.gateBlocks++; v.last = 'gate:' + n.wanted;
    use.track('make_gate_blocked', { wanted: n.wanted, blocker_count: n.blockers, note_count: n.notes, blocking_packs: n.packs, blocking_rules: n.rules });
  },
  gate_action: (use, v, n) => {
    if (n.action === 'open_check') { v.check = true; use.leavingFor = 'design_check'; }
    v.last = 'gate:' + n.action;
    use.track('make_gate_action', { action: n.action, wanted: n.wanted, now_open: n.open });
  },
  export: exported,
  studio_opened: openStudio,
  studio: (use, _v, n) => { if (use.studio) studioAction(use.studio, n); },
};

function handle(use: Usage, n: MakeNote) {
  if (n.kind === 'opened') return open(use, n);
  if (n.kind === 'shown') return resume(use, n.studio);
  if (n.kind === 'studio_closed') { closeStudio(use, n.exit, n.film); if (use.visit) use.visit.last = 'assembly_closed'; return; }
  // The table's line for this kind takes this note, which the compiler cannot follow through the lookup.
  if (use.visit) (IN_MAKE[n.kind] as (use: Usage, v: Visit, n: MakeNote) => void)(use, use.visit, n);
}

export function createMakeUsage(deps: { readonly track: TrackEvent; product(): Product; now?: () => number }) {
  const use: Usage = { track: deps.track, product: () => deps.product(), now: deps.now ?? Date.now, visit: null, studio: null, leavingFor: null, suspended: null };
  return {
    /** Never throws: analytics must not break Make. */
    note(n: MakeNote) { try { handle(use, n); } catch { /* analytics only */ } },
  };
}
export type MakeUsage = ReturnType<typeof createMakeUsage>;
