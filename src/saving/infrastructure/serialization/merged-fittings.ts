import { FITTINGS, type FittingDef } from '../../../design/domain/wardrobe/fittings';
import { createRetiredFixtures } from './retired-fixtures';
import { withoutRetiredSettings } from './retired-settings';
import { readCupboards, type ReadDocument } from './retired-shelves';
import type { StudioContext } from '../../../catalogue/domain/studio-context';
import { requireStudioCtx } from '../../../catalogue/domain/studio-context';

/**
 * Reads designs saved before kinds that were one thing under two names merged (C4, D4): a kitchen's cutlery and pan drawers
 * are drawers, its open shelf (`niche`) a shelf. Each fitting entry names the kinds merged into it (`mergedKeys`); a saved
 * item of a former kind opens as its kind, with its height, purpose and everything else as saved, so it is built the same.
 * A piece's own heights for a former kind join its kind's: the lowest least height and the highest most height of those
 * saved. Runs on the document as read, before it is checked, so a design saved in the older form opens. Running it again
 * changes nothing.
 */
type Raw = Record<string, unknown>;
const object = (v: unknown): v is Raw => v !== null && typeof v === 'object' && !Array.isArray(v);
const RENAMED = new Map((FITTINGS as readonly FittingDef[]).flatMap(f => (f.mergedKeys ?? []).map(former => [former, f.key] as const)));
const now = (kind: unknown) => typeof kind === 'string' ? RENAMED.get(kind) : undefined;

function heights(saved: Raw): Raw {
  const out: Raw = { ...saved };
  for (const [former, kind] of RENAMED) {
    const was = saved[former];
    if (!object(was)) continue;
    delete out[former];
    const into = object(out[kind]) ? out[kind] as Raw : {};
    const pick = (side: 'min' | 'max', choose: (a: number, b: number) => number) => {
      const values = [into[side], was[side]].filter((v): v is number => typeof v === 'number');
      return values.length ? values.reduce((a, b) => choose(a, b)) : undefined;
    };
    const min = pick('min', Math.min), max = pick('max', Math.max);
    out[kind] = { ...into, ...(min !== undefined ? { min } : {}), ...(max !== undefined ? { max } : {}) };
  }
  return out;
}

export function withMergedFittings(document: unknown): unknown {
  if (!object(document) || !Array.isArray(document.wardrobes)) return document;
  const older = JSON.stringify(document.wardrobes).match(/"(?:kind|k)":"([^"]+)"/g)?.some(m => now(m.split(':')[1]!.replace(/"/g, '')))
    || document.wardrobes.some(w => object(w) && object(w.construction) && object(w.construction.fittingHeightsMm)
      && Object.keys(w.construction.fittingHeightsMm).some(k => RENAMED.has(k)));
  if (!older) return document;
  return { ...document, wardrobes: document.wardrobes.map(w => {
    if (!object(w)) return w;
    const sections = Array.isArray(w.sections) ? w.sections.map(s => !object(s) || !Array.isArray(s.items) ? s : { ...s, items: s.items.map(it => {
      if (!object(it)) return it;
      const editorItem = object(it.editorItem) && now(it.editorItem.k) ? { ...it.editorItem, k: now(it.editorItem.k) } : it.editorItem;
      return { ...it, ...(now(it.kind) ? { kind: now(it.kind) } : {}), ...(editorItem !== undefined ? { editorItem } : {}) };
    }) }) : w.sections;
    const construction = object(w.construction) && object(w.construction.fittingHeightsMm)
      ? { ...w.construction, fittingHeightsMm: heights(w.construction.fittingHeightsMm) } : w.construction;
    return { ...w, sections, ...(construction !== undefined ? { construction } : {}) };
  }) };
}

/** A saved document read as this editor keeps fittings, under the studio's items. */
export function createMergedFittings({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createMergedFittings');
  const { withoutRetiredFixtures } = createRetiredFixtures({ studioCtx });

  /** A document as it is read, before it is checked: designs saved with a setting that is gone (retired-settings.ts), by the
   * reverted fixtures build (retired-fixtures.ts), with a cupboard (retired-shelves.ts) and before kinds merged, in this form;
   * with the cupboards taken out of each piece, which the migration after the check gives their doors and shelves back
   * (project-migrations.ts). A setting that is gone goes first: what reads a room after it takes one as it is checked. */
  function readSaved(document: unknown): ReadDocument {
    const read = readCupboards(withoutRetiredFixtures(withoutRetiredSettings(document)));
    return { ...read, document: withMergedFittings(read.document) };
  }
  const asRead = (document: unknown): unknown => readSaved(document).document;
  return { readSaved, asRead };
}
