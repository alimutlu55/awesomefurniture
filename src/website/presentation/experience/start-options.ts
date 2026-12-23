import { sketchIcon } from '../../../ideas/presentation/sketch/sketch-icon';
import { esc } from '../../../kit/presentation/editor-format.js';

export type Actions = Partial<Record<'signIn' | 'sketch' | 'skip' | 'back' | 'choices', () => void>>;

export function startHeader(brand: string, actions: Actions, showSketch = true) {
  return `<header><strong><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M4 20h16M6 20V9l6-5 6 5v11M10 20v-6h4v6"/></svg>${esc(brand)}</strong>
    <div class="fv-actions">
      ${actions.signIn ? '<button data-start="signIn">Sign in</button>' : ''}
      ${showSketch && actions.sketch ? `<button data-start="sketch">${sketchIcon(true)}Sketch</button>` : ''}
      ${actions.skip ? '<button data-start="skip" title="Return to the studio">Skip</button>' : ''}
      ${actions.back ? '<button data-start="back">Back to design</button>' : ''}
    </div></header>`;
}

export function bindStarts(root: HTMLElement, actions: Actions & Partial<Record<'layouts' | 'plan', () => void>>) {
  root.querySelectorAll<HTMLButtonElement>('[data-start]').forEach(button => {
    button.onclick = actions[button.dataset.start as keyof typeof actions]!;
  });
}

export function startOptions(root: HTMLElement, actions: Actions & { layouts(): void; plan(): void }) {
  const tile = (key: string, art: string, title: string, description: string) =>
    `<button class="fv-option" data-start="${key}">
      <span class="fv-illustration">${art}</span>
      <span class="fv-copy"><b>${title}</b><small>${description}</small></span>
      <svg class="fv-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12h16m-7-7 7 7-7 7"/></svg>
    </button>`;
  root.className = 'fv-gallery fv-start';
  root.innerHTML = `<div class="fv-choice">
      <div class="fv-question"><h1>How would you like to start?</h1><button data-start="skip">Skip</button></div>
      <div class="fv-options-grid">
        ${actions.sketch ? tile('sketch', sketchIcon(true), 'Sketch your own', 'Draw your furniture and see it in 3D.') : ''}
        ${tile('layouts', '<img src="/onboarding/kitchen-corner.jpg" alt="">', 'Browse layouts', 'Adapt a furnished room to your space.')}
        ${tile('plan', '<img src="/onboarding/walk-in-dressing-room.jpg" alt="">', 'Plan my wardrobe', 'Get a design based on the clothes you own.')}
      </div>
    </div>`;
  bindStarts(root, actions);
}
