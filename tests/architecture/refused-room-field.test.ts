// A choice in the room's fields that the room refuses is not left standing: the field shows what the room has.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Window } from 'happy-dom';
import { createStudioFields } from '../../src/layout/presentation/studio-fields';
import type { Studio, StudioOpening } from '../../src/design/domain/studio/studio';
import { createChanges } from '../../src/editing/application/changes';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { room } from '../helpers/piece-in-room';

test('an installation status the room refuses goes back to what it was', () => {
  const window = new Window(), document = window.document as unknown as Document, plain = room(400), wall = plain.walls[0]!.id;
  const studio = { ...plain, openings: [{ id: 'o1', wall, kind: 'water', offset: 100, width: 10, height: 10, sill: 60 } as StudioOpening] } as Studio;
  const asked: unknown[] = [];
  const fields = createStudioFields({ studioCtx: PLATFORM_STUDIO, document, getStudio: () => studio, getSelection: () => ({ kind: 'opening', id: 'o1' }),
    editStudio: edit => { asked.push(edit(studio)); return false; }, editPiece: () => false, resizeWallLength: () => false, changes: createChanges(),
    listen: (target, type, handler) => { target.addEventListener(type, handler); } });
  document.body.append(fields.root);
  fields.render();
  const status = () => fields.root.querySelector<HTMLSelectElement>('[data-room-service]')!;
  status().value = 'existing';
  status().dispatchEvent(new window.Event('change', { bubbles: true }) as unknown as Event);
  assert.equal(asked.length, 1);
  assert.equal(status().value, '');
});
