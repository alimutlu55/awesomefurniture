import { icon } from './editor-format.js';
import type { Suggestion } from './toolbar-suggestion';

/** What a person would do next with what is selected, as one tool that the selection has. */
export interface NextStep {
  /** Its name in the counts of what is used. */
  readonly step: string;
  readonly tool: string;
  /** What its button says, and its icon by name (editor-format.js). */
  readonly label: string;
  readonly icon: string;
  /** Said in place of the button while what it opens is open already, where nothing else follows. */
  readonly hint?: string;
  /** How a phone offers it, over its bar (toolbar-suggestion.ts); a step without it is not offered there. */
  readonly offer?: Pick<Suggestion, 'key' | 'text' | 'action'>;
}

/** The end of the bar beside the left bar: one dark button, always at the same place, that does what comes next. */
export function createToolbarNextStep(document: Document, { take }: { take(step: NextStep, trigger: HTMLElement): void }) {
  const element = document.createElement('div');
  element.className = 'contextual-next'; element.hidden = true;
  const button = document.createElement('button');
  button.type = 'button'; button.className = 'tn-step';
  button.innerHTML = '<span class="tn-icon"></span><span><small>Next step</small><b></b></span>';
  const hint = document.createElement('p');
  hint.className = 'tn-hint';
  element.append(button, hint);
  const picture = button.querySelector<HTMLElement>('.tn-icon')!, label = button.querySelector('b')!;
  let shown: NextStep | undefined;
  button.onclick = () => { if (shown) take(shown, button); };
  return {
    element,
    /** Shows the first of `steps` that is not open already, else what the first one says of itself then. */
    render(steps: readonly NextStep[], isOpen: (tool: string) => boolean) {
      const next = steps.find(step => !isOpen(step.tool)), said = next ? undefined : steps[0]?.hint;
      element.hidden = !next && !said;
      button.hidden = !next; hint.hidden = !said;
      if (said && hint.textContent !== said) hint.textContent = said;
      if (next && (next.step !== shown?.step || next.label !== shown.label)) {
        button.dataset.step = next.step;
        picture.innerHTML = icon(next.icon);
        label.textContent = next.label;
      }
      shown = next;
    },
  };
}
