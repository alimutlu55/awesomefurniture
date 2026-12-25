import { isSlidingStage } from '../../../build/domain/sliding-film';
import { PAX_CHAPTERS } from '../../../build/domain/pax-assembly';
import { paxGuidance, paxOverview } from './pax-assembly-studio';
import type { AssemblyPlan, PlanStep } from '../../../build/domain/assembly-plan';
import type { MakePiece } from '../../../build/domain/make-parts';
import { PLAYBACK_SPEEDS, type MakePlayer } from './make-player';
import { fittingIcon, createMakePanelTabs } from './make-panel-tabs';
import { overviewMarkup, createAssemblyPlanText } from './assembly-plan-text';
import { chapterPreview } from './assembly-preview';
import { createAssemblyNotes, partText } from './assembly-notes';
import { DRAWER_STAGES, stageName, stepCaption, stepInstruction, stepMoment, type StepMoment } from './assembly-step-words';
import { stepNotes } from '../../../build/domain/make-instructions';
import { unitSuffix } from '../../../kit/presentation/length-unit-state';
import { requireStudioCtx, type StudioContext } from '../../../catalogue/domain/studio-context';

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
const time = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const paths = {
  back: 'm14 5-7 7 7 7M7 12h14', play: 'm9 5 10 7-10 7z', pause: 'M8 5v14M16 5v14',
  prev: 'M6 5v14m13-14-10 7 10 7z', next: 'M18 5v14M5 5l10 7-10 7z',
  reverse: 'm12 6-8 6 8 6V6m8 0-8 6 8 6V6', chapters: 'M4 5h16M4 12h16M4 19h16',
  explore: 'm12 3 9 5v8l-9 5-9-5V8l9-5zm0 9 9-4m-9 4L3 8m9 4v9',
  speed: 'M5.3 19a9 9 0 1 1 13.4 0M12 13l4-4M12 12a1 1 0 1 0 0 2 1 1 0 0 0 0-2',
  fit: 'M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5', info: 'M12 11v6m0-10v1M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20', close: 'm6 6 12 12M6 18 18 6',
};
const icon = (key: keyof typeof paths) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[key]}"/></svg>`;
const button = (action: string, label: string, key: keyof typeof paths, extra = '') => `<button type="button" data-studio="${action}" aria-label="${label}" title="${label}" ${extra}>${icon(key)}</button>`;

/** The studio's page: its elements by selector, and text written only where it changed. */
interface StudioPage {
  readonly root: HTMLElement;
  q<T extends HTMLElement = HTMLElement>(selector: string): T;
  text(selector: string, value: string): void;
}
/** Shows whether the assembly is explored or played, and which way. */
function showMode({ root, q, text }: StudioPage, player: MakePlayer, explore: boolean) {
  root.classList.toggle('as-exploring', explore);
  text('.as-mode-label', explore ? 'Explore' : !player.playing ? 'Paused' : player.rate < 0 ? 'Reverse' : 'Playback');
  q('.as-explore-hint').hidden = !explore;
  const mode = q('[data-studio="mode"]'), modeLabel = explore ? 'Playback' : 'Explore';
  mode.setAttribute('aria-pressed', String(explore));
  mode.setAttribute('aria-label', modeLabel);
  text('[data-studio="mode"] span', modeLabel);
  q('[data-studio="reverse"]').setAttribute('aria-pressed', String(player.rate < 0));
}
/** Shows where the film stands: the play button, the timeline, the step called `title` of `steps`, and its chapter. */
function showPlayback({ root, q, text }: StudioPage, player: MakePlayer, title: string, steps: number) {
  const play = q('[data-studio="play"]'), paused = !player.playing;
  if (play.dataset.playing !== String(player.playing)) { play.dataset.playing = String(player.playing); play.innerHTML = icon(paused ? 'play' : 'pause');
    play.setAttribute('aria-label', paused ? 'Play' : 'Pause'); play.title = paused ? 'Play' : 'Pause'; }
  q<HTMLInputElement>('.as-scrub').value = String(player.time / (player.duration || 1) * 1000);
  q('.as-scrub').setAttribute('aria-valuetext', `${time(player.time)} of ${time(player.duration)}, ${title}`);
  q('.as-track').style.setProperty('--played', `${player.time / (player.duration || 1) * 100}%`);
  text('.as-time', time(player.time));
  text('.as-step-count', `${player.head.step + 1} / ${steps}`);
  text('.as-step-title', `${String(player.head.step + 1).padStart(2, '0')}. ${title}`);
  root.querySelectorAll<HTMLElement>('.as-chapter').forEach(el => el.setAttribute('aria-current', String(Number(el.dataset.value) === player.head.step)));
}

/** What writes a step's hardware, notes and plan under the studio's items. */
interface GuideWriters {
  readonly hardwareDisplay: ReturnType<typeof createMakePanelTabs>['hardwareDisplay'];
  readonly notesHtml: ReturnType<typeof createAssemblyNotes>['notesHtml'];
  readonly stepMarkup: ReturnType<typeof createAssemblyPlanText>['stepMarkup'];
}
/** What a step's guide says besides its parts and notes. */
interface GuideWords { readonly title: string; readonly moment: StepMoment; readonly instruction: string; readonly planned: PlanStep | undefined }
/** A step's guide, as a flat-pack manual frames a step: what to do, the tools, the hardware and parts, then the notes. */
function guideMarkup({ hardwareDisplay, notesHtml, stepMarkup }: GuideWriters, piece: MakePiece, index: number, { title, moment, instruction, planned }: GuideWords): string {
  const step = piece.steps[index]!, parts = piece.parts.filter(p => p.ids.some(id => step.boards.includes(id)));
  const hardwareHtml = moment.hardware.map(f => {
    const disp = hardwareDisplay(f);
    return `<span title="${esc(disp.name)}">${fittingIcon(f.kind)}<span>${esc(disp.name)}`
      + `${disp.size ? ` · ${esc(disp.size)}` : ''}<b> ×${f.qty}</b></span></span>`;
  }).join('');
  const partsHtml = parts.map(p => `<button type="button" data-studio="part" data-value="${p.n}">${esc(partText(piece, p))}`
    + ` <b>×${p.ids.filter(id => step.boards.includes(id)).length}</b></button>`).join('');
  const notes = notesHtml(stepNotes(piece, index));
  return `<div class="as-section-title" data-i18n-sense="board"><b>${moment.phase === 'drill' ? 'Prepare' : moment.phase === 'fix' ? 'Connect' : 'Install'} · ${title}</b>`
    + `${button('connection', 'Close-up of connection', 'fit')}</div><p>${esc(instruction)}</p>${notes.tools}`
    + `<div class="as-required">${hardwareHtml}</div><div class="as-required">${partsHtml}</div>${notes.rest}`
    + (planned ? stepMarkup(planned) : '');
}

/** A view over the existing player. It owns no renderer, geometry, playback clock or design state. */
export function createAssemblyStudio(studioCtx: StudioContext, doc: Document, act: (action: string, value?: number) => void) {
  requireStudioCtx(studioCtx, 'createAssemblyStudio');
  const { hardwareDisplay } = createMakePanelTabs({ studioCtx });
  const { stepMarkup } = createAssemblyPlanText({ studioCtx });
  const { notesHtml } = createAssemblyNotes({ studioCtx });
  const writers: GuideWriters = { hardwareDisplay, notesHtml, stepMarkup };
  const root = doc.createElement('section');
  root.className = 'assembly-studio'; root.dataset.fixedUnit = ''; root.hidden = true;
  root.setAttribute('aria-label', 'Assembly Studio');
  root.innerHTML = `<header class="as-header">${button('exit', 'Return to Furniture', 'back')}<div><b class="as-title">Assembly Studio</b><span class="as-mode-label">Playback</span></div>${button('fit', 'Frame assembly', 'fit')}</header>
    <div class="as-explore-hint" hidden>Drag to orbit · Pinch to zoom and pan · Tap a part</div>
    <div class="as-inspector" hidden></div>
    <div class="as-bottom">
      <section class="as-chapters" aria-label="Assembly chapters" hidden><div class="as-section-title"><b>Chapters</b>${button('chapters', 'Close chapters', 'close')}</div><div class="as-chapter-list"></div>
        <div class="as-plan-overview"></div></section>
      <section class="as-guide" aria-label="Step guidance" hidden><div class="as-guide-content"></div></section>
      <div class="as-console">
        <div class="as-caption"><button type="button" data-studio="chapters" aria-expanded="false"><span class="as-eyebrow">Assembly</span><strong class="as-step-title" data-i18n-sense="board"></strong></button>
          <span class="as-step-count"></span>${button('guide', 'Step guidance', 'info', 'aria-expanded="false"')}</div>
        <p class="as-drawer-caption" role="status" hidden></p>
        <div class="as-progress">
          <span class="as-time" translate="no">0:00</span>
          <div class="as-track"><input type="range" class="as-scrub" min="0" max="1000" step="0.01" value="0" aria-label="Assembly timeline"><div class="as-markers" aria-hidden="true"></div></div>
          <span class="as-duration" translate="no"></span>
        </div>
        <div class="as-transport">${button('previous', 'Previous step', 'prev')}${button('reverse', 'Reverse playback', 'reverse', 'aria-pressed="false"')}
          ${button('play', 'Play', 'play', 'class="as-play"')}${button('next', 'Next step', 'next')}
          <label class="as-speed">${icon('speed')}<span class="as-speed-label" aria-hidden="true">1×</span>
            <select aria-label="Playback speed" translate="no">${PLAYBACK_SPEEDS.map(speed => `<option value="${speed}">${speed}×</option>`).join('')}</select></label>
          <button type="button" class="as-explore" data-studio="mode" aria-label="Explore" aria-pressed="false">${icon('explore')}<span>Explore</span></button></div>
      </div>
    </div>`;
  const q = <T extends HTMLElement = HTMLElement>(s: string) => root.querySelector<T>(s)!;
  const text = (selector: string, value: string) => { const el = q(selector); if (el.textContent !== value) el.textContent = value; };
  const page: StudioPage = { root, q, text };
  let showing = '', selection = '', chapters = false, guide = false, touched = 0, plan: AssemblyPlan | null = null;
  const now = () => doc.defaultView!.performance.now();
  const wake = () => { touched = now(); root.classList.remove('as-quiet'); };
  const toggle = (which: 'chapters' | 'guide') => {
    if (which === 'chapters') { chapters = !chapters; guide = false; }
    else { guide = !guide; chapters = false; }
    q('.as-chapters').hidden = !chapters; q('.as-guide').hidden = !guide;
    q('[data-studio="chapters"]').setAttribute('aria-expanded', String(chapters));
    q('.as-caption [data-studio="chapters"]').setAttribute('aria-expanded', String(chapters));
    q('[data-studio="guide"]').setAttribute('aria-expanded', String(guide));
    wake();
    if (chapters || guide) act(chapters ? 'chapters' : 'guide');
  };
  root.addEventListener('click', e => {
    const target = (e.target as Element).closest<HTMLElement>('[data-studio]');
    if (!target) return;
    const action = target.dataset.studio!; wake();
    if (action === 'chapters' || action === 'guide') toggle(action);
    else { if (action === 'part' && guide) toggle('guide'); if (action === 'chapter') { chapters = true; toggle('chapters'); } act(action, Number(target.dataset.value)); }
  });
  root.addEventListener('input', e => { if (e.target === q('.as-scrub')) { wake(); act('seek', Number((e.target as HTMLInputElement).value) / 1000); } });
  const speed = q<HTMLSelectElement>('.as-speed select');
  const showSpeed = () => text('.as-speed-label', `${speed.value}×`);
  speed.addEventListener('change', () => { wake(); showSpeed(); act('speed', Number(speed.value)); });
  root.addEventListener('pointerdown', wake);
  root.addEventListener('focusin', wake);
  return {
    root, wake,
    /** `written` is the piece's assembly plan: the step on screen is written out from it in the guidance. */
    load(piece: MakePiece, player: MakePlayer, written: AssemblyPlan | null = null) {
      showing = ''; selection = ''; chapters = false; guide = false; plan = written;
      text('.as-title', piece.pax ? 'PAX sliding doors' : 'Assembly Studio');
      q('.as-plan-overview').innerHTML = piece.pax ? paxOverview(piece.pax) : plan ? overviewMarkup(plan) : '';
      q('.as-chapters').hidden = true; q('.as-guide').hidden = true; q('.as-inspector').hidden = true;
      root.querySelectorAll('[aria-expanded]').forEach(e => e.setAttribute('aria-expanded', 'false'));
      speed.value = String(player.speed);
      showSpeed();
      q('.as-duration').textContent = time(player.duration);
      q('.as-markers').innerHTML = player.starts.map(t => `<i style="left:${t / player.duration * 100}%"></i>`).join('');
      const isCargo = piece.fittings.some(f => f.size?.includes('cargo'));
      q('.as-chapter-list').innerHTML = piece.steps.map((step, k) => {
        const preview = piece.pax ? '' : chapterPreview(piece, k);
        const itemNames = step.fittings.map(f => hardwareDisplay(f).name);
        const extra = itemNames.length > 2 ? `<span> +${itemNames.length - 2}</span>` : '';
        const itemPill = itemNames.length
          ? `<span class="as-chapter-items" style="display:block;max-width:100%;font-size:10.5px;opacity:.8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(itemNames.slice(0, 2).join(', '))}${extra}</span>`
          : '';
        return `<button type="button" class="as-chapter" data-studio="chapter" data-value="${k}">${piece.pax ? '' : `<span class="as-preview">${preview}</span>`}
          <small>${String(k + 1).padStart(2, '0')} · ${time(player.starts[k] ?? 0)}</small><b data-i18n-sense="board">${piece.pax ? PAX_CHAPTERS[k]!.title : stageName(step.stage, isCargo)}</b>${itemPill}</button>`;
      }).join('');
      wake();
    },
    update(piece: MakePiece, player: MakePlayer, explore: boolean) {
      const step = piece.steps[player.head.step]; if (!step) return;
      const active = (root.getRootNode() as ShadowRoot).activeElement;
      const keep = active && root.contains(active) && active.matches(':focus-visible');
      root.classList.toggle('as-quiet', now() - touched > 4000 && player.playing && !explore && !chapters && !guide && !keep);
      showMode(page, player, explore);
      const isCargo = piece.fittings.some(f => f.size?.includes('cargo'));
      const title = piece.pax ? PAX_CHAPTERS[player.head.step]!.title : stageName(step.stage, isCargo);
      showPlayback(page, player, title, piece.steps.length);
      if (piece.pax) {
        q('.as-drawer-caption').hidden = true;
        if (showing !== title) { showing = title; q('.as-guide-content').innerHTML = paxGuidance(player.head.step); }
        return;
      }
      const moment = stepMoment(step, player);
      q('.as-drawer-caption').hidden = !DRAWER_STAGES.has(step.stage);
      text('.as-drawer-caption', stepCaption(step, moment, isCargo, piece));
      const key = `${step.n}:${moment.phase}:${JSON.stringify(moment.hardware)}`;
      if (key === showing) return;
      showing = key;
      // A sliding door's step says what its plan says of these doors, where there is one.
      const planned = plan?.steps[player.head.step], sliding = isSlidingStage(step.stage) ? planned?.summary : undefined;
      q('.as-guide-content').innerHTML = guideMarkup(writers, piece, player.head.step, { title, moment, instruction: sliding ?? stepInstruction(step, moment, isCargo, piece), planned });
    },
    inspect(piece: MakePiece, n: number | null, length: (cm: number) => string, material: (id: string) => string) {
      const part = piece.parts.find(p => p.n === n), box = q('.as-inspector'); box.hidden = !part;
      if (!part) { selection = ''; return; }
      const key = `${n}:${length(part.cut.length)}`; if (selection === key) return; selection = key;
      const connections = piece.fittings.filter(f => f.boards.some(b => part.ids.includes(b))).length;
      box.innerHTML = `<div class="as-section-title"><b data-i18n-sense="board">${part.n} · ${esc(part.name)}</b>${button('deselect', 'Clear selection', 'close')}</div>
        <p>${length(part.cut.length)} × ${length(part.cut.width)} × ${length(part.cut.thickness)}${unitSuffix()}</p>
        <small>${esc(material(part.decorId))} · ${connections} connections</small>
        <button type="button" class="as-part-stage" data-studio="part-stage" data-value="${part.n}">View assembly stage →</button>`;
    },
  };
}
