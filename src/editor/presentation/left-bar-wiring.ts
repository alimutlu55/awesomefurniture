import { lowCard } from '../../kit/presentation/section-parts';
import { sketchIcon } from '../../ideas/presentation/sketch/sketch-icon';
import type { MountEditorBindingsPorts } from './mount-editor-bindings.ports';
import { createLeftBar, type LeftBarPorts } from './left-bar';
import { createLeftBarChoice, type LeftBarChoicePorts } from './left-bar-choice';
import { createLeftBarPanels } from './left-bar-panels';
import { openAddSheet } from './shell-bindings.js';
import { WIDE_VIEW } from '../../kit/presentation/panel-over-room';
import { requireStudioCtx } from '../../catalogue/domain/studio-context';

export interface LeftBarWiringPorts extends Pick<MountEditorBindingsPorts, 'studioCtx' | 'dom' | 'model' | 'selectionState' | 'history' | 'changes' | 'lifetime' | 'inspector' | 'make'>,
  Pick<LeftBarChoicePorts, 'selection' | 'wholePiece' | 'capabilities' | 'allowed' | 'several'>, Pick<LeftBarPorts, 'toFix'> {
  /** Runs a tool of what is chosen, as the toolbar does. */
  runTool(tool: string, trigger?: HTMLElement): void;
  /** Ends a tool whose bar stands in the toolbar's place (Measure, Copy finish, a board being placed). */
  endTools(): void;
}

/** Makes the left bar as this editor has it: its places on the page, what is chosen, and what the sections open. */
export function createEditorLeftBar({ studioCtx, dom, model, selectionState, history, changes, lifetime, inspector, make, toFix, runTool, endTools, ...ofChoice }: LeftBarWiringPorts) {
  requireStudioCtx(studioCtx, 'createEditorLeftBar');
  const { $ } = dom, choice = createLeftBarChoice({ model, selectionState, ...ofChoice });
  const bar = createLeftBar({
    document: dom.document, app: $('#app'), rail: $('#left-sections'), foot: $('#left-panel-turn'), wide: dom.matchMedia(WIDE_VIEW),
    panels: createLeftBarPanels({ app: $('#app'), frame: $('#left-panel'), settings: $('#left'), add: $('#pop2'), lifetime }),
    choice, toFix, changes, edits: () => history.edits, lifetime, endTools, endMake: () => { make?.act('make-done'); },
    run(tool, asked) {
      // Add furniture leaves what is chosen as it is; Fittings that nobody pressed does not open the doors in front of it.
      if (tool === 'add') openAddSheet({ dom, inspector }, 'furniture');
      else if (tool === 'add-item' && !asked) openAddSheet({ dom, inspector }, 'beside');
      else runTool(tool);
    },
  });
  // Size holds Sketch for a piece that can be drawn anew.
  const sketch = $('#size-sketch'), offerSketch = () => { sketch.hidden = !choice.now().tools.includes('sketch'); };
  sketch.innerHTML = lowCard({ attributes: 'data-tool="sketch"', art: sketchIcon(true), title: 'Sketch' });
  lifetime.cleanup(changes.listen(offerSketch));
  offerSketch();
  // A button in a section that opens one of the editor's tools says which: a tool of a section opens that section.
  lifetime.listen($('#left-panel'), 'click', (event: Event) => {
    const button = (event.target as HTMLElement).closest<HTMLElement>('[data-tool]'), tool = button?.dataset.tool;
    if (tool && !bar.open(tool)) runTool(tool, button);
  });
  return bar;
}
