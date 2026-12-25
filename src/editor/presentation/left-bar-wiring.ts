import type { MountEditorBindingsPorts } from './mount-editor-bindings.ports';
import { createLeftBar } from './left-bar';
import { createLeftBarChoice, type LeftBarChoicePorts } from './left-bar-choice';
import { createLeftBarPanels } from './left-bar-panels';
import { createLeftBarValues, type LeftBarValuesPorts } from './left-bar-values';
import { stepSection, type NextStep } from './next-steps';
import { openAddSheet } from './shell-bindings.js';
import { requireStudioCtx } from '../../catalogue/domain/studio-context';
import { sectionsFor } from '../../layout/domain/pieces/left-bar-sections';

const KEY = 'wardrobeForge.leftBarHidden';
/** Whether the person hid the left bar's words, kept in the browser for every design. */
function rememberedHidden() {
  let hidden = false;
  try { hidden = globalThis.localStorage?.getItem(KEY) === '1'; } catch { /* storage is blocked: the bar opens as for the first time */ }
  return {
    get hidden() { return hidden; },
    set hidden(now: boolean) {
      hidden = now;
      try { if (now) globalThis.localStorage?.setItem(KEY, '1'); else globalThis.localStorage?.removeItem(KEY); } catch { /* storage is blocked: the choice lasts for this page */ }
    },
  };
}

export interface LeftBarWiringPorts extends Pick<MountEditorBindingsPorts, 'studioCtx' | 'dom' | 'model' | 'selectionState' | 'history' | 'changes' | 'lifetime' | 'inspector' | 'make'>,
  Pick<LeftBarChoicePorts, 'selection' | 'wholePiece' | 'capabilities' | 'allowed'>, Pick<LeftBarValuesPorts, 'several' | 'size' | 'paint' | 'toFix' | 'parts'> {
  /** The next things to do with a selection, most useful first (next-steps.ts), and who hears that a person took one. */
  suggest(selection: string): readonly NextStep[];
  suggested(step: string): void;
  /** Runs a tool of what is chosen, as the toolbar does. */
  runTool(tool: string, trigger?: HTMLElement): void;
  /** Ends a tool whose bar stands in the toolbar's place (Measure, Copy finish, a board being placed). */
  endTools(): void;
}

/** Makes the left bar as this editor has it: its places on the page, what is chosen, what is chosen in it, and what the sections open. */
export function createEditorLeftBar({ studioCtx, dom, model, selectionState, history, changes, lifetime, inspector, make, several, size, paint, toFix, parts, suggest, suggested, runTool, endTools, ...ofChoice }: LeftBarWiringPorts) {
  requireStudioCtx(studioCtx, 'createEditorLeftBar');
  const { $ } = dom, choice = createLeftBarChoice({ model, selectionState, several, ...ofChoice });
  /** The first step that has a section in the bar as it is now. */
  function next() {
    const { tools, also } = choice.now(), there = sectionsFor(tools, also);
    for (const step of suggest(ofChoice.selection())) {
      const section = stepSection(step);
      if (section && there.includes(section)) return { step: step.step, section };
    }
    return undefined;
  }
  const bar = createLeftBar({
    document: dom.document, app: $('#app'), rail: $('#left-sections'), hide: $('#left-bar-hide'), show: $('#left-bar-show'), wide: dom.matchMedia('(min-width:901px)'),
    panels: createLeftBarPanels({ app: $('#app'), frame: $('#left-panel'), settings: $('#left'), add: $('#pop2'), lifetime }),
    choice, value: createLeftBarValues({ studioCtx, model, selectionState, several, size, paint, toFix, parts }), next: () => next()?.section,
    changes, edits: () => history.edits, lifetime, remembered: rememberedHidden(), endTools, endMake: () => { make?.act('make-done'); },
    took: () => { const taken = next(); if (taken) suggested(taken.step); },
    run(tool, asked) {
      // Add furniture leaves what is chosen as it is; Fittings that nobody pressed does not open the doors in front of it.
      if (tool === 'add' || tool === 'new' && selectionState.viewMode !== 'studio') openAddSheet({ dom, inspector }, 'furniture');
      else if (tool === 'add-item' && !asked) openAddSheet({ dom, inspector }, 'beside');
      else runTool(tool);
    },
  });
  // Size holds Sketch for a piece that can be drawn anew.
  const sketch = $('#size-sketch'), offerSketch = () => { sketch.hidden = !choice.now().tools.includes('sketch'); };
  lifetime.cleanup(changes.listen(offerSketch));
  offerSketch();
  // A button in a section that opens one of the editor's tools says which: a tool of a section opens that section.
  lifetime.listen($('#left-panel'), 'click', (event: Event) => {
    const button = (event.target as HTMLElement).closest<HTMLElement>('[data-tool]'), tool = button?.dataset.tool;
    if (tool && !bar.open(tool)) runTool(tool, button);
  });
  return bar;
}
