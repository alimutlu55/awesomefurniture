import { starterLayouts } from '../../application/projects/starter-layouts';
import type { SpecOffer } from '../../application/spec/build-from-spec';
import type { ProjectDocument } from '../../domain/project/project';
import type { FeaturesPort } from '../../domain/features/feature-on';
import { buildInBackground } from '../experience/spec-worker-client';
import type { TrackEvent } from '../../application/analytics/analytics-port';
import { BUILT_IN_LAYOUTS } from '../../application/projects/built-in-layouts';

interface Ports {
  offer: SpecOffer;
  features: FeaturesPort;
  snapshot(): string;
  /** The person the project is for: a room opened in its place is for them too. */
  person(): { readonly personHeight?: number | undefined; readonly maxReach?: number | undefined };
  replace(project: ProjectDocument): void;
  active(): boolean;
  toast(message: string): void;
  track: TrackEvent;
}

export function createReadyMade({ offer, features, snapshot, person, replace, active, toast, track }: Ports) {
  const auto = features.on('auto-design');
  const rooms = features.on('room-templates') ? starterLayouts(offer, auto).filter(r => Object.hasOwn(BUILT_IN_LAYOUTS, r.id)) : [];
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
      const { personHeight, maxReach } = person();
      const result = await buildInBackground({ ...room.item.spec, name: room.label, personHeight, maxReach }, offer);
      if (!active() || !button.isConnected || !button.closest('.pop.show')) return;
      if (!result?.ok || before !== snapshot()) return failed();
      replace(result.project);
      note(id, 'placed');
    } catch { if (active()) failed(); }
    finally { busy = button.disabled = false; }
  }
  return { rooms, place, note };
}
