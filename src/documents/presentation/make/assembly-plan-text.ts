import type { EditorScene } from '../../../editing/application/projects/editor-scene';
import { type AssemblyPlan, assemblyPlan, standsUpOnLegs, type PlanCheck, type PlanFix, type PlanStep } from '../../../build/domain/assembly-plan';
import type { MakePiece } from '../../../build/domain/make-parts';
import { skirtingTakenOff } from '../../../layout/domain/pieces/piece-skirting';
import { roomHeight } from '../../../design/domain/studio/studio';
import { createMakePanelTabs } from './make-panel-tabs';
import { requireStudioCtx, type StudioContext } from '../../../catalogue/domain/studio-context';
import { hardwareWords } from './hardware-words';
import { translate } from '../../../kit/presentation/i18n/language';

/**
 * The assembly plan (build/domain/assembly-plan.ts) in words and markup: what Assembly Studio's guidance shows for the
 * step on screen, the card before the first step, and the lines the PDF prints. One wording for all three.
 */

/** The ceiling over a piece as it stands in the scene, when it is in a room. */
function ceilingOver({ piece: { wall: at } }: MakePiece, { studio: room }: EditorScene): number | undefined {
  const wall = at ? room?.walls.find(w => w.id === at) : undefined, height = room ? wall?.height ?? roomHeight(room) : undefined;
  return height !== undefined && Number.isFinite(height) ? height : undefined;
}

/** The assembly plan of a piece in the scene. */
export function createScenePlan({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createScenePlan');
  /** The plan for a piece as it stands in the scene: under its room's ceiling and by its walls' skirting, when it is in a room. */
  const planFor = (piece: MakePiece, scene: EditorScene): AssemblyPlan =>
    assemblyPlan(piece, { ceiling: ceilingOver(piece, scene), skirting: skirtingTakenOff(studioCtx, scene.studio, piece.piece) });
  return { planFor };
}

/** Whether the plan builds the piece lying down and stands it up: the film then shows it that way. So is one, however low, whose
 * legs go on while it lies. */
export const buildsLying = (piece: MakePiece, scene: EditorScene) => { const { posture } = assemblyPlan(piece, { ceiling: ceilingOver(piece, scene) }).method; return posture === 'lying' || posture === 'bench' && standsUpOnLegs(piece); };

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
/** A time someone plans by: minutes under an hour, then hours and quarters. */
export const duration = (minutes: number) => minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h${minutes % 60 >= 8 ? ' ' + Math.round(minutes % 60 / 15) * 15 % 60 + ' min' : ''}`.replace(' 0 min', '');
const people = (n: number) => n === 1 ? '1 person' : n + ' people';
const figures = (values: readonly number[]) => values.map(v => String(v)).join(', ');

/** The written assembly plan, naming the studio's hardware. */
export function createAssemblyPlanText({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createAssemblyPlanText');
  const { hardwareDisplay } = createMakePanelTabs({ studioCtx });

  /** What a fix is, counted, in the page's language: "3 × Connector screw 7 × 50". */
  const fixName = (f: PlanFix) =>
    `${f.qty} × ${hardwareWords(hardwareDisplay({ kind: f.kind, ...(f.size ? { size: f.size } : {}), ...(f.item ? { item: f.item } : {}) }))}`;

  /** A step as plain lines, for paper, in the page's language: its heading, each board going in with what fixes it, the hardware, the checks. */
  function stepLines(step: PlanStep): { readonly text: string; readonly level: 0 | 1 | 2 }[] {
    const out: { text: string; level: 0 | 1 | 2 }[] = [{ text: [`${step.n}. ${translate(step.title)}`, ...[`about ${duration(step.minutes)}`, people(step.people)].map(translate)].join('  ·  '), level: 0 }];
    const fix = (f: PlanFix) => {
      out.push({ text: [fixName(f), ...[fixParts(f), fixSetOut(f)].filter(Boolean).map(translate)].join(' · '), level: 2 });
      const more = [fixHeld(f), f.note].flatMap(text => text ? [translate(text)] : []).join('. ');
      if (more) out.push({ text: more, level: 2 });
    };
    for (const p of step.places) { out.push({ text: translate(p.text), level: 1 }); step.fixes.filter(f => f.after === p.board).forEach(fix); }
    step.fixes.filter(f => f.after === undefined).forEach(fix);
    for (const c of step.checks) out.push({ text: translate('Check: ' + checkLine(c)), level: 1 });
    return out;
  }

  /** The step on screen, written out: each board in turn with the joints that fix it, the hardware fitted, what to check. */
  function stepMarkup(step: PlanStep): string {
    const fix = (f: PlanFix) => {
      const where = [fixParts(f), fixSetOut(f)].filter(Boolean).join(' · ');
      return `<li class="as-plan-fix"><b translate="no">${esc(fixName(f))}</b>${where ? `<span>${esc(where)}</span>` : ''}`
        + `${f.how ? `<small>${esc(f.how)}</small>` : ''}${fixHeld(f) ? `<small>${esc(fixHeld(f))}</small>` : ''}${f.note ? `<small>${esc(f.note)}</small>` : ''}</li>`;
    };
    const placed = step.places.map(p => {
      const mine = step.fixes.filter(f => f.after === p.board);
      return `<li>${esc(p.text)}${mine.length ? `<ul>${mine.map(fix).join('')}</ul>` : ''}</li>`;
    }).join('');
    const fitted = step.fixes.filter(f => f.after === undefined).map(fix).join('');
    const checks = step.checks.map(c => `<li>${esc(checkLine(c))}</li>`).join('');
    return `<div class="as-plan"><div class="as-plan-meta"><span>About ${duration(step.minutes)}</span><span>${people(step.people)}</span></div>`
      + (placed ? `<ol class="as-plan-places">${placed}</ol>` : '')
      + (fitted ? `<ul class="as-plan-fitted">${fitted}</ul>` : '')
      + (checks ? `<div class="as-plan-checks"><b>Check before going on</b><ul>${checks}</ul></div>` : '') + '</div>';
  }
  return { fixName, stepLines, stepMarkup };
}
/** Which parts it joins or sits on: "through part 2 into part 4", "on part 9". */
export function fixParts(f: PlanFix): string {
  if (!f.parts.length) return '';
  if (f.kind === 'nail') return 'through part ' + f.parts[0];
  if (f.parts.length !== 2) return 'on part' + (f.parts.length > 1 ? 's ' : ' ') + f.parts.join(', ');
  // A screw goes through the first part into the second; a dowel, a bolt or a cam sits between the two.
  return f.kind === 'confirmat' || f.kind === 'screw' ? `through part ${f.parts[0]} into part ${f.parts[1]}` : `between part ${f.parts[0]} and part ${f.parts[1]}`;
}
/** Where to put the tape: "50, 297.5, 545 mm from the back edge of part 2, on a line 89 mm from its bottom edge". */
export function fixSetOut(f: PlanFix): string {
  if (!f.at) return '';
  return `${figures(f.at.mm)} mm from the ${f.at.from} of part ${f.at.on}` + (f.at.line ? `, on a line ${f.at.line.mm} mm from its ${f.at.line.from}` : '');
}
export const fixHeld = (f: PlanFix) => f.with.length ? 'Held by ' + f.with.map(w => `${w.qty} × ${w.size}`).join(' and ') : '';
export const checkLine = (c: PlanCheck) => c.text + (c.value === undefined ? '' : `: ${c.value} mm` + (c.tolerance ? `, within ${c.tolerance} mm` : '')) + '.';

/** Before the first step: how it is built, how many hands, how long, the tools, and what to do in the room first. */
export function overviewMarkup(plan: AssemblyPlan): string {
  return `<div class="as-plan-start"><b>Before you start</b><span>${people(plan.people)} · about ${duration(plan.minutes)} · ${plan.steps.length} steps</span>`
    + `<p>${esc(plan.method.text)}</p><ul>${plan.tools.map(t => `<li>${esc(t)}</li>`).join('')}</ul>`
    + plan.before.map(b => `<b>${esc(b.title)}</b><p>${esc(b.text)}</p>`).join('') + '</div>';
}
