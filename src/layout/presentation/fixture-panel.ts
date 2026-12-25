import type { Studio, StudioFixture } from '../../design/domain/studio/studio';
import { FINISH_NAMES, TAPS, fixtureKind } from '../../design/domain/studio/fixtures/fixture-kinds';
import type { FinishGroup } from '../../design/domain/studio/fixtures/fixture-kinds';
import { currentSetup } from '../domain/studio/fixtures/fixture-setup';
import { fixturePiece } from '../domain/pieces/pieces';
import { setFixtureLook } from '../domain/studio/fixtures/fixture-edit';
import type { RoomSelection } from '../../editing/application/room-selection';
import { basinArt, fixtureTypeArt, setupArt } from './fixture-art';
import { choicesHeading, finishChoices, typeChoices } from './piece-choices';
import { requireStudioCtx, type StudioContext } from '../../catalogue/domain/studio-context';

interface FixturePanelPorts {
  /** The studio's items, by id: what the lookups read. */
  readonly studioCtx: StudioContext;
  document: Pick<Document, 'createElement'>;
  getStudio(): Studio | undefined;
  getSelection(): RoomSelection;
  sceneCommands: Readonly<Pick<ReturnType<typeof import('../application/commands/piece-commands').createPieceCommands>, 'editFixture' | 'setFixtureSetup' | 'commitPiece'>>;
  listen(target: EventTarget, event: string, handler: (e: Event) => void): void;
}
export type FixturePanelView = 'fixture-type' | 'fixture-finish';

/** A selected fixture's Type (how it is fitted: a toilet's setups with their boxing, a basin's type and its tap) and
 * Finish (ceramic, metal, cabinet fronts). Choices are pictures, as the wall paint is; a choice applies at once, as one
 * undo step, and the panel always shows what the room is now. */
export function createFixturePanel({ document, getStudio, getSelection, sceneCommands, listen, studioCtx }: FixturePanelPorts) {
  requireStudioCtx(studioCtx, 'createFixturePanel');
  const root = document.createElement('div');
  root.className = 'fixture-panel';
  let view: FixturePanelView = 'fixture-type';
  const selected = (): StudioFixture | undefined => {
    const s = getSelection();
    return s?.kind === 'fixture' ? getStudio()?.fixtures?.find(f => f.id === s.id) : undefined;
  };

  function typeMarkup(studio: Studio, f: StudioFixture) {
    const k = fixtureKind(f.kind)!;
    if (k.setups) {
      const now = currentSetup(studio, f)?.id;
      return '<p class="fixture-lead bar-head">How is it fitted?</p>'
        + typeChoices('How it is fitted', k.setups.map(s => ({ attributes: `data-fixture-setup="${s.id}"`, on: s.id === now, art: setupArt(s.type, s.boxing, s.name + ', ' + s.note), name: s.name, note: s.note })))
        + '<p class="fixture-note">A boxing is part of the room: select it to size, shape or paint it.</p>';
    }
    const tap = f.tap ?? 'deck';
    return typeChoices('Type', fixturePiece(studioCtx, f).types().map(t => ({ attributes: `data-fixture-type="${t.id}"`, on: t.id === f.type, art: fixtureTypeArt(f.kind, t.id, tap, t.name), name: t.name, note: t.note })))
      + (k.tap ? choicesHeading('Tap') + typeChoices('Tap', TAPS.map(t => ({ attributes: `data-fixture-tap="${t.id}"`, on: t.id === tap, art: basinArt(f.type, t.id, t.name), name: t.name, note: t.note })), ' two') : '');
  }
  const finishMarkup = (f: StudioFixture) => fixturePiece(studioCtx, f).finishGroups().map(({ id: group, choices }) => {
    const chosen = f[group] ?? choices[0]!.id;
    return finishChoices(FINISH_NAMES[group], choices.map(x => ({ attributes: `data-fixture-finish="${group}:${x.id}"`, on: x.id === chosen, name: x.name, color: x.color })), `finish-${group}`);
  }).join('');

  function render() {
    const studio = getStudio(), f = selected();
    if (!studio || !f || !fixtureKind(f.kind)) { root.innerHTML = ''; return; }
    const html = view === 'fixture-type' ? typeMarkup(studio, f) : finishMarkup(f);
    if (root.innerHTML !== html) root.innerHTML = html;
  }
  listen(root, 'click', e => {
    const b = (e.target as Element).closest<HTMLElement>('[data-fixture-setup],[data-fixture-type],[data-fixture-tap],[data-fixture-finish]'), f = selected();
    if (!b || !f) return;
    const { fixtureSetup: setup, fixtureType: type, fixtureTap: tap, fixtureFinish: look } = b.dataset;
    if (setup) sceneCommands.setFixtureSetup(f.id, setup);
    else if (type) sceneCommands.commitPiece({ family: 'fixture', id: f.id }, { action: 'type', id: type });
    else if (tap) sceneCommands.editFixture(f.id, r => setFixtureLook(r, f.id, { tap: tap === 'wall' ? 'wall' : undefined }));
    else if (look) {
      const [group, id] = look.split(':') as [FinishGroup, string];
      sceneCommands.commitPiece({ family: 'fixture', id: f.id }, { action: 'finish', group, id });
    }
  });
  return { root, render, show(next: FixturePanelView) { view = next; render(); }, view: () => view };
}
