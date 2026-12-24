import { translate } from '../../kit/presentation/i18n/language';
import { starterLayouts } from '../application/projects/starter-layouts';
import type { SpecOffer } from '../../spec/application/spec-offer';
import type { ProjectDocument } from '../../design/domain/project/project';
import type { BuildInBackground } from '../../spec/presentation/spec-worker-client';
import type { TrackEvent } from '../../usage/application/analytics-port';
import { BUILT_IN_LAYOUTS } from '../application/projects/built-in-layouts';

interface Ports {
  offer: SpecOffer;
  buildInBackground: BuildInBackground;
  /** Whether the studio has ready-made rooms, and Auto design, which plans some of them. */
  roomsOn: boolean;
  autoDesignOn: boolean;
  snapshot(): string;
  replace(project: ProjectDocument): void;
  active(): boolean;
  toast(message: string): void;
  track: TrackEvent;
}

export function createReadyMade({ offer, buildInBackground, roomsOn, autoDesignOn, snapshot, replace, active, toast, track }: Ports) {
  const rooms = roomsOn ? starterLayouts(offer, autoDesignOn).filter(r => Object.hasOwn(BUILT_IN_LAYOUTS, r.id)) : [];
  let busy = false;
  const seen = new Set<string>();
  function note(id: string, action: 'impression' | 'selected' | 'placed' | 'blocked') {
    if (action === 'impression') {
      if (seen.has(id)) return;
      seen.add(id);
    }
    track('ready_made_design', { design_id: id, action });
  }
  async function place(id: string, button: HTMLButtonElement) {
    if (busy) return;
    const room = rooms.find(e => e.id === id);
    if (!room) return;
    const before = snapshot();
    busy = button.disabled = true;
    const failed = () => { note(id, 'blocked'); toast('Could not open this layout. Your current design is unchanged.'); };
    try {
      const result = await buildInBackground({ ...room.item.spec, name: translate(room.label) }, offer);
      if (!active() || !button.isConnected || !button.closest('.pop.show')) return;
      if (!result?.ok || before !== snapshot()) return failed();
      replace(result.project);
      note(id, 'placed');
    } catch { if (active()) failed(); }
    finally { busy = button.disabled = false; }
  }
  return { rooms, place, note };
}
