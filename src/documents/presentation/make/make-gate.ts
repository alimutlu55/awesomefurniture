import { findingRule, type AssemblyGate } from '../../../checks/domain/assembly-gate';
import type { CutLayout } from '../../../build/domain/make-cut-layout';
import type { MakePiece } from '../../../build/domain/make-parts';
import { saveFile } from '../../../kit/presentation/components/save-file';
import { createScenePlan } from './assembly-plan-text';
import { createMakeExport, partsListCsv } from './make-export';
import { pieceAllPartDxf } from '../../../build/domain/part-dxf';
import { compilePartProgram } from '../../../build/domain/factory/part-program';
import { partProgramToMpr } from '../../domain/factory/cam/mpr-post';
import { partProgramToCix } from '../../domain/factory/cam/cix-post';
import { compileFactoryJob, exportJobCutListCsv } from '../../domain/factory/compile-factory-job';
import { drawingInputOf } from '../../../layout/application/scene-input';
import { tapeMmOf } from '../../../build/domain/contour-parts';
import { dxfText } from './dxf-writer';
import { gateView } from './make-panel';
import type { StepPicture } from './make-pictures';
import type { MakeViewPorts } from './make-view.ports';
import { requireStudioCtx, type StudioContext } from '../../../catalogue/domain/studio-context';
import { translate, translateInSense } from '../../../kit/presentation/i18n/language';
import { fileNameOf } from '../file-name';
import { withLetters } from '../pdf-letters';

/**
 * What leaves Make: the assembly film and the paper. Both pass one gate (checks/domain/assembly-gate.ts): while
 * anything blocks building the piece, Assembly does not open and nothing is saved to cut or order from; the panel
 * lists what to fix instead, each with the rule it breaks.
 */
export type Wanted = 'assembly' | 'drawings';
type SaveOutcome = 'requested' | 'saved' | 'gate_blocked' | 'not_paid' | 'piece_changed' | 'failed';

interface Host {
  readonly ports: Pick<MakeViewPorts, 'gate' | 'openCheck' | 'pay' | 'note' | 'scene' | 'producer'>;
  /** The piece Make has open, and its id in the scene; null when Make is closed. */
  piece(): { readonly piece: MakePiece; readonly id: number } | null;
  /** Shows the panel's list, where the closed gate is drawn. */
  showList(): void;
  /** Takes the piece apart again from the design as it is now. */
  rebuild(): void;
  /** Opens Assembly Studio (which asks the gate itself). */
  assemble(): void;
}

/** What each saved list and drawing is called after the piece's name, in the page's language. */
const PAPER_NAME = { pdf: 'Make', parts: 'Parts', csv: 'Cut list' } as const;
const paperName = (title: string, kind: keyof typeof PAPER_NAME) =>
  `${fileNameOf(translate(title)) || 'piece'}-${fileNameOf(translateInSense(PAPER_NAME[kind], 'file'))}.${kind === 'pdf' ? 'pdf' : 'csv'}`;
/** A CSV file; marked as UTF-8 when it has letters beyond English, which a spreadsheet reads wrong otherwise. */
const csvFile = (text: string) => new Blob([...(/[^\P{L}A-Za-z]/u.test(text) ? ['\ufeff'] : []), text], { type: 'text/csv' });

export function createMakeGate(studioCtx: StudioContext, host: Host) {
  requireStudioCtx(studioCtx, 'createMakeGate');
  const { planFor } = createScenePlan({ studioCtx });
  const { makePdf, cutListCsv } = createMakeExport({ studioCtx });
  let shut: { gate: AssemblyGate; wanted: Wanted } | null = null;
  /** True when nothing blocks building the piece; otherwise the panel shows what does. */
  function passes(wanted: Wanted): boolean {
    const open = host.piece(), gate = open ? host.ports.gate?.(open.id) : undefined;
    if (!gate || gate.open) { shut = null; return true; }
    shut = { gate, wanted };
    const rules = [...new Set(gate.blockers.map(findingRule))], packs = [...new Set(gate.blockers.map(f => f.pack))];
    host.ports.note?.({ kind: 'gate', wanted, blockers: gate.blockers.length, notes: gate.notes.length, packs, rules });
    host.showList();
    return false;
  }
  return {
    passes,
    get shut() { return shut; },
    clear() { shut = null; },
    /** The closed gate as the panel's body. */
    markup: (piece: MakePiece, designCheck = true) => shut ? gateView(shut.gate, piece, shut.wanted, designCheck) : '',
    /** A click in the closed gate; true when it was one of its buttons. */
    click(target: Element): boolean {
      if (target.closest('[data-gate-check]')) {
        host.ports.note?.({ kind: 'gate_action', action: 'open_check', wanted: shut?.wanted ?? 'assembly', open: false });
        host.ports.openCheck?.(); return true;
      }
      if (!target.closest('[data-gate-retry]')) return false;
      const wanted = shut?.wanted ?? 'assembly';
      host.rebuild();
      if (wanted === 'assembly') host.assemble(); else if (passes(wanted)) host.showList();
      host.ports.note?.({ kind: 'gate_action', action: 'retry', wanted, open: !shut });
      return true;
    },
    /** Saves the piece's drawings (PDF, with each step's pictures taken from the film) or cut list (CSV): part of the
     * paid drawing set, and only for a piece that can be built. */
    async save(kind: 'pdf' | 'csv' | 'parts' | 'dxf' | 'mpr' | 'cix' | 'job-csv', doc: Document, band: number | 'catalog', material: (decorId: string) => string, cut: () => CutLayout, pictures: () => readonly StepPicture[]) {
      const open = host.piece();
      if (!open) return;
      const format = kind === 'mpr' || kind === 'cix' ? 'dxf' : kind === 'job-csv' ? 'csv' : kind;
      const note = (outcome: SaveOutcome) => host.ports.note?.({ kind: 'export', format, parts: open.piece.parts.length, outcome });
      note('requested');
      // The parts list is free (no account, no credits); the cut list, CAM files and drawings are the paid set.
      if (!passes('drawings')) { note('gate_blocked'); return; }
      // The job cut list is every piece's: it is refused, before anything is charged, while any of them is blocked.
      const job = kind === 'job-csv'
        ? compileFactoryJob(studioCtx, drawingInputOf(host.ports.scene()), typeof band === 'number' ? { bandOverrideMm: band } : {})
        : null;
      if (job && !job.ready) {
        shut = { gate: { open: false, blockers: job.blockers, notes: [] }, wanted: 'drawings' };
        host.showList(); note('gate_blocked'); return;
      }
      if (kind !== 'parts' && !await host.ports.pay()) { note('not_paid'); return; }
      if (host.piece()?.piece !== open.piece) { note('piece_changed'); return; }
      const { piece, id } = open, own = host.ports.scene().wardrobes.find(c => c.id === id)?.name, title = own || 'Piece';
      // A machine's file keeps the piece's own name whatever the page's language; paper is named as the page writes it.
      const name = fileNameOf(own || '') || 'piece';
      const pdfFile = async () => {
        const info = { title, material, band, cut: cut(), pictures: pictures(), plan: planFor(piece, host.ports.scene()), producer: host.ports.producer };
        return new Blob([(await withLetters(letters => makePdf(piece, { ...info, letters }))).buffer as ArrayBuffer], { type: 'application/pdf' });
      };
      const tapeFn = (decorId: string) => (typeof band === 'number' ? band : tapeMmOf(studioCtx, decorId));
      try {
        if (kind === 'dxf') {
          for (const drawing of pieceAllPartDxf(studioCtx, piece, name, tapeFn)) {
            await saveFile(doc, drawing.file, new Blob([dxfText(drawing)], { type: 'application/dxf' }));
          }
          note('saved');
          return;
        }
        if (kind === 'mpr' || kind === 'cix') {
          const programFile = kind === 'mpr' ? partProgramToMpr : partProgramToCix;
          for (const part of piece.parts) {
            const prog = compilePartProgram(studioCtx, piece, part, {
              partCode: `${piece.piece.mark}-P${part.n}`, datum: 'pre-edge',
              ...(typeof band === 'number' ? { bandOverrideMm: band } : {}),
            });
            if (prog.route === 'saw') continue;
            const cam = programFile(prog, name);
            await saveFile(doc, cam.file, new Blob([cam.content], { type: 'text/plain' }));
          }
          note('saved');
          return;
        }
        if (job) {
          await saveFile(doc, `${job.jobId.toLowerCase()}-job-cut-list.csv`, new Blob([exportJobCutListCsv(studioCtx, job, material)], { type: 'text/csv' }));
          note('saved');
          return;
        }
        const paper = kind === 'pdf' || kind === 'parts' ? kind : 'csv';
        await saveFile(doc, paperName(title, paper), paper === 'pdf' ? await pdfFile()
          : csvFile(paper === 'parts' ? partsListCsv(piece, material) : cutListCsv(piece, material, band)));
      } catch (e) { note('failed'); throw e; }
      note('saved');
    },
  };
}
