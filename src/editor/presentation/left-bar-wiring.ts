import type { MountEditorBindingsPorts } from './mount-editor-bindings.ports';
import type { ToolbarTitle } from '../../kit/presentation/toolbar-head';
import { createLeftBar } from './left-bar';
import { createLeftBarChoice, type LeftBarChoicePorts } from './left-bar-choice';
import { createLeftBarHead } from './left-bar-head';
import { createLeftBarPanels } from './left-bar-panels';
import { openAddSheet } from './shell-bindings.js';

/** What the Add sheet shows for a tool that nobody pressed: it opens beside the room and changes nothing there, where the
 * tool itself lets go of what is chosen (Add) or opens the doors in front of it (Fittings). */
const BESIDE: Readonly<Record<string, string>> = { add: 'furniture', 'add-item': 'beside' };

const KEY = 'wardrobeForge.leftBarHidden';
/** Whether the person hid the left bar's panel, kept in the browser for every design. */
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

export interface LeftBarWiringPorts extends Pick<MountEditorBindingsPorts, 'dom' | 'model' | 'selectionState' | 'history' | 'changes' | 'lifetime' | 'inspector' | 'make' | 'shell'>,
  Pick<LeftBarChoicePorts, 'selection' | 'wholePiece' | 'capabilities' | 'allowed'> {
  readonly viewModes: Pick<ReturnType<typeof import('./view-modes').createViewModes>, 'change'>;
  readonly tools: Pick<ReturnType<typeof import('./editor-tools').createEditorTools>, 'several' | 'leave'>;
  readonly allowStudio: boolean;
  /** What the panel of a tool changes, in words and as a picture. */
  describe(tool: string): ToolbarTitle;
  picture(tool: string): string;
  /** Runs a tool of what is chosen, as the toolbar does. */
  runTool(tool: string, trigger?: HTMLElement): void;
  /** Ends a tool whose bar stands in the toolbar's place (Measure, Copy finish, a board being placed). */
  endTools(): void;
  /** Another section is open now, or none is. */
  turned(): void;
}

/** The left bar as this editor has it: its places on the page, what is chosen, and what the sections open. */
export function bindLeftBar({ dom, model, selectionState, history, changes, lifetime, viewModes, inspector, tools, make, allowStudio, shell, describe, picture, runTool, endTools, turned, ...ofChoice }: LeftBarWiringPorts) {
  const { $ } = dom, app = $('#app'), leaveMake = () => { if (make?.active) make.act('make-done'); };
  const choice = createLeftBarChoice({ model, selectionState, several: tools.several, ...ofChoice });
  const bar = createLeftBar({
    document: dom.document, app, hide: $('#left-bar-hide'), show: $('#left-bar-show'), wide: dom.matchMedia('(min-width:901px)'),
    panels: createLeftBarPanels({ app, frame: $('#left-panel'), settings: $('#left'), add: $('#pop2'), lifetime }),
    head: createLeftBarHead({ document: dom.document, root: $('#left-head'), describe, picture, choice, pieces: () => model.scene.wardrobes,
      choosePiece: id => { inspector.selectCabinet(id); }, chooseAll: () => { inspector.clearFocus(); } }),
    choice,
    changes, edits: () => history.edits, lifetime, remembered: rememberedHidden(), endTools,
    has: section => section !== 'room' || allowStudio,
    run(tool, asked) {
      const sheet = asked ? undefined : BESIDE[tool];
      if (sheet) openAddSheet({ dom, inspector }, sheet); else runTool(tool);
    },
    toDesign(section) {
      leaveMake();
      if (tools.several()) tools.leave();
      viewModes.change(section === 'room' ? 'studio' : 'furniture');
      if (section === 'room') selectionState.change({ room: null }); else inspector.clearFocus();
    },
    toPiece() { leaveMake(); inspector.selectCabinet(model.scene.activeWardrobe); },
    report: message => { shell.toast(message); }, turned,
  });
  // A button in a section that opens one of the editor's tools says which: a tool of a section opens that section.
  lifetime.listen($('#left-panel'), 'click', (event: Event) => {
    const button = (event.target as HTMLElement).closest<HTMLElement>('[data-tool]'), tool = button?.dataset.tool;
    if (tool && !bar.open(tool)) runTool(tool, button);
  });
  return bar;
}
