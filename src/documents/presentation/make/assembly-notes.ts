import type { PlacedKind } from '../../../catalogue/domain/hardware/hardware-registry';
import { TOOLS } from '../../../catalogue/domain/hardware/tools';
import { drawerHand, type StepNotes } from '../../../build/domain/make-instructions';
import type { MakePart, MakePiece } from '../../../build/domain/make-parts';
import { createMakePanelTabs } from './make-panel-tabs';
import { requireStudioCtx, type StudioContext } from '../../../catalogue/domain/studio-context';
import { hardwareWords } from './hardware-words';

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));

/** The notes of an assembly step, naming the studio's hardware. */
export function createAssemblyNotes({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createAssemblyNotes');
  const { hardwareDisplay } = createMakePanelTabs({ studioCtx });

  /** A hardware count as a step lists it, in the page's language: name, size, how many. */
  const countText = (c: { kind: PlacedKind; size?: string; item?: string; qty: number }) => `${hardwareWords(hardwareDisplay(c))} ×${c.qty}`;

  /**
   * The step's notes as the Studio's guidance shows them, the way a flat-pack manual frames each step: the tools first,
   * what one drawer takes (and for how many), where each runner goes, and what not to do, crossed out.
   */
  function notesHtml(notes: StepNotes): { tools: string; rest: string } {
    const tools = notes.tools.map(t => `<span title="${esc(TOOLS[t].name)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${TOOLS[t].icon}"/></svg>${esc(TOOLS[t].name)}</span>`).join('');
    const kits = notes.kits.map(k => `<p class="as-kit"><b>${k.drawers > 1 ? `Each of ${k.drawers} drawers` : 'One drawer'}:</b> <span translate="no">${k.each.map(c => esc(countText(c))).join(' · ')}</span></p>`).join('');
    const runners = notes.runners.length ? `<ul class="as-places">${notes.runners.map(r => `<li>${esc(runnerText(r))}</li>`).join('')}</ul>` : '';
    const avoid = notes.avoid.length ? `<ul class="as-avoid">${notes.avoid.map(a => `<li><span aria-hidden="true">✕</span>${esc(a)}</li>`).join('')}</ul>` : '';
    return { tools: tools ? `<div class="as-tools" aria-label="Tools">${tools}</div>` : '', rest: kits + runners + avoid };
  }
  return { countText, notesHtml };
}
/** A part as a step names it: its number, its name, and which side of its drawer it is. */
export function partText(piece: MakePiece, part: MakePart) {
  const hand = drawerHand(piece, part);
  return `${part.n} · ${part.name}${hand ? ` (${hand === 'both' ? 'left or right' : hand})` : ''}`;
}
/** A runner's place, as its step writes it. */
export function runnerText({ part, face, up, screws, peg }: StepNotes['runners'][number]) {
  const all = screws.length > 2 ? `${screws.slice(0, -1).join(', ')} and ${screws.at(-1)}` : screws.join(' and ');
  return `Part ${part}, ${face} face: holes ${up} mm up from its lower end; screws ${all} mm ${peg === undefined ? '' : `and the peg ${peg} mm `}back from its front edge.`;
}
