import type { FieldProblem } from '../../catalogue/domain/construction/field-descriptors';
import type { ParameterMerges } from '../../catalogue/domain/construction/parameter-types';
import type { ProfileRenames } from './profile-renames';
import { isProfileRecord } from './profile-shape';

/**
 * A profile written before kinds merged (C4: the cutlery and pan drawers into the drawer, the open shelf into the shelf),
 * read as it is meant now. Parameters: a merged key's choice folds into its parameter's (`merges`); collections: a merged
 * item's id becomes its item's in every list (`mergedIdsOf`). A clash, two choices that cannot both hold, is a problem.
 */

type Choice = Record<string, unknown>;
const record = (value: unknown): Choice | undefined => isProfileRecord(value) ? value as Choice : undefined;
const numbers = (value: unknown): number[] | undefined =>
  Array.isArray(value) && value.every(v => typeof v === 'number') ? value as number[] : undefined;

/** One choice from the parameter's and its merged keys' (`parts`, its own first). */
function fold(key: string, parts: readonly [string, Choice][], merges: ParameterMerges, problems: FieldProblem[]): Choice {
  const out: Choice = { ...parts[0]![1] };
  const lists = parts.map(([, c]) => numbers(c['values'])).filter(Boolean) as number[][];
  const ranged = parts.filter(([, c]) => typeof c['min'] === 'number' || typeof c['max'] === 'number');
  if (lists.length && ranged.length) problems.push({ path: key, message: `${parts.map(([k]) => k).join(', ')} merge into ${key}: a list and a range cannot join; keep one form` });
  else if (lists.length) out['values'] = [...new Set(lists.flat())].sort((a, b) => a - b);
  else {
    const mins = ranged.map(([, c]) => c['min']).filter((v): v is number => typeof v === 'number');
    const maxes = ranged.map(([, c]) => c['max']).filter((v): v is number => typeof v === 'number');
    if (mins.length) out['min'] = Math.min(...mins);
    if (maxes.length) out['max'] = Math.max(...maxes);
  }
  // Each kind keeps the default the parameter states for it; one it states none for takes the merged keys' least or most.
  const own = record(parts[0]![1]['defaults']) ?? {}, defaults: Choice = { ...own };
  const kinds = new Set(parts.slice(1).flatMap(([, c]) => Object.keys(record(c['defaults']) ?? {})));
  for (const kind of kinds) {
    const stated = parts.slice(1).map(([k, c]) => [k, record(c['defaults'])?.[kind]] as const).filter(([, v]) => v !== undefined);
    const values = stated.map(([, v]) => v).filter((v): v is number => typeof v === 'number');
    if (Object.hasOwn(own, kind)) {
      if (values.some(v => v !== own[kind])) problems.push({ path: `${key}.defaults.${kind}`, message: `${stated.map(([k]) => k).join(', ')} merge into ${key}, which states its own ${kind} default; keep one` });
      continue;
    }
    if (values.length !== stated.length) { problems.push({ path: `${key}.defaults.${kind}`, message: `${stated.map(([k]) => k).join(', ')} merge into ${key}: their ${kind} defaults are not all numbers; keep one` }); continue; }
    defaults[kind] = merges.defaults === 'least' ? Math.min(...values) : Math.max(...values);
  }
  if (Object.keys(defaults).length) out['defaults'] = defaults;
  return out;
}

/** A kind the parameter newly applies to takes another kind's default where the profile states none (`merges.from`), in
 * a profile written before the merge. */
function fillFrom(choice: Choice, merges: ParameterMerges): Choice {
  const defaults = record(choice['defaults']);
  if (!defaults || !merges.from) return choice;
  const filled = { ...defaults };
  for (const [kind, from] of Object.entries(merges.from)) if (!Object.hasOwn(filled, kind) && Object.hasOwn(filled, from)) filled[kind] = filled[from];
  return Object.keys(filled).length === Object.keys(defaults).length ? choice : { ...choice, defaults: filled };
}

export function mergeParameterKeys(
  raw: unknown, entries: readonly { readonly key: string; readonly merges?: ParameterMerges | undefined }[],
): ProfileRenames {
  const problems: FieldProblem[] = [], values = record(raw);
  if (!values) return { value: raw, problems };
  // A profile written before the merge still states the merged keys (every profile states every parameter, B91): only
  // there does a kind a parameter newly applies to take another kind's default; elsewhere nothing is filled in.
  const before = entries.some(({ merges }) => merges?.keys.some(k => Object.hasOwn(values, k)));
  let out = values;
  for (const { key, merges } of entries) {
    if (!merges) continue;
    const merged = merges.keys.filter(k => Object.hasOwn(out, k));
    const own = record(out[key]);
    if (!merged.length && !own) continue;
    const parts = merged.map(k => [k, record(out[k])] as const);
    const bad = parts.find(([, c]) => !c);
    if (bad) { problems.push({ path: bad[0], message: `merges into ${key}; it must be an object` }); continue; }
    const next = merged.length ? fold(key, [[key, own ?? {}], ...parts as [string, Choice][]], merges, problems) : own!;
    const filled = before ? fillFrom(next, merges) : next;
    if (filled === own && !merged.length) continue;
    out = { ...out, [key]: filled };
    for (const k of merged) delete out[k];
  }
  return { value: out === values ? raw : out, problems };
}

const LISTS = ['allow', 'declined'] as const;

/** A collection choice with merged item ids (`renamed`: merged id → its item's) read as its items'. */
export function mergeCollectionIds(key: string, raw: unknown, renamed: ReadonlyMap<string, string>): ProfileRenames {
  const problems: FieldProblem[] = [], choice = record(raw);
  if (!choice || !renamed.size) return { value: raw, problems };
  const touches = (ids: unknown) => Array.isArray(ids) && ids.some(id => renamed.has(id as string));
  const labels = record(choice['labels']), defaults = record(choice['defaults']), own = Array.isArray(choice['own']) ? choice['own'] as unknown[] : [];
  const ownTouches = own.some(o => renamed.has(record(o)?.['basedOn'] as string));
  if (![...LISTS, 'retired'].some(l => touches(choice[l])) && !Object.keys(labels ?? {}).some(id => renamed.has(id)) && !ownTouches
    && !Object.values(defaults ?? {}).some(slot => Object.values(record(slot) ?? {}).some(id => renamed.has(id as string)))) return { value: raw, problems };
  const out: Choice = { ...choice };
  // Where an item lands, offered or declined: its own place if the profile lists it; else the one its merged ids share.
  const place = new Map<string, string>();
  for (const list of LISTS) for (const id of (Array.isArray(choice[list]) ? choice[list] as string[] : [])) if (!renamed.has(id)) place.set(id, list);
  const from = new Map<string, Map<string, string[]>>();
  for (const list of LISTS) for (const id of (Array.isArray(choice[list]) ? choice[list] as string[] : [])) {
    const to = renamed.get(id);
    if (!to) continue;
    const lists = from.get(to) ?? from.set(to, new Map()).get(to)!;
    lists.set(list, [...(lists.get(list) ?? []), id]);
  }
  for (const [to, lists] of from) {
    if (place.has(to)) continue;
    if (lists.size > 1) {
      problems.push({ path: `${key}`, message: `${[...lists.values()].flat().join(', ')} are ${to} now but are listed in ${[...lists.keys()].join(' and ')}; list ${to} once` });
      continue;
    }
    place.set(to, [...lists.keys()][0]!);
  }
  for (const list of LISTS) {
    if (!Array.isArray(choice[list])) continue;
    const ids: string[] = [];
    for (const id of choice[list] as string[]) {
      const to = renamed.get(id) ?? id;
      if (place.get(to) === list && !ids.includes(to)) ids.push(to);
    }
    out[list] = ids;
  }
  // Retired ids stay known whatever is offered: each merged one is its item's, once.
  if (Array.isArray(choice['retired'])) out['retired'] = [...new Set((choice['retired'] as string[]).map(id => renamed.get(id) ?? id))];
  if (labels) {
    const next: Choice = {};
    for (const [id, label] of Object.entries(labels)) {
      const to = renamed.get(id) ?? id;
      if (Object.hasOwn(next, to) && next[to] !== label) problems.push({ path: `${key}.labels.${id}`, message: `${id} is ${to} now, which has another label; keep one` });
      else if (!Object.hasOwn(next, to) || !renamed.has(id)) next[to] = label;
    }
    out['labels'] = next;
  }
  if (defaults) out['defaults'] = Object.fromEntries(Object.entries(defaults).map(([slot, kinds]) => [slot,
    record(kinds) ? Object.fromEntries(Object.entries(record(kinds)!).map(([kind, id]) => [kind, renamed.get(id as string) ?? id])) : kinds]));
  if (ownTouches) out['own'] = own.map(o => { const r = record(o); const to = renamed.get(r?.['basedOn'] as string); return r && to ? { ...r, basedOn: to } : o; });
  return { value: out, problems };
}
