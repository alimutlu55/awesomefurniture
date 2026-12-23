import type { StudioSettings } from '../../setup/domain/business-profile';
import { firstVisit } from '../../website/presentation/experience/first-visit';
import type { createEditorDom } from '../../kit/presentation/editor-dom';
import type { createRoomWiring } from './room-wiring';
import type { bindAccount } from '../../account/presentation/account-sheet';
import type { FeaturesPort } from '../../setup/domain/features/feature-on';

type Options = Pick<Parameters<typeof firstVisit>[0], 'offer'|'spec'|'buildInBackground'|'lifetime'|'replace'|'snapshot'|'toast'|'sketch'|'designId'> & {
  studio: StudioSettings;
  dom: ReturnType<typeof createEditorDom>;
  room: ReturnType<typeof createRoomWiring> | null | undefined;
  account: ReturnType<typeof bindAccount> | null;
  features: FeaturesPort;
};

export function mountOnboarding({dom, studio, room, account, features, ...ports}: Options) {
  if (!room || !features.on('welcome') || !features.on('room-templates') || !features.on('furniture-sets')) return;
  return firstVisit({
    ...ports, brand: studio.name,
    app: dom.$('#app'), auto: features.on('auto-design'),
    signIn: account?.guest ? () => account.open() : undefined,
  });
}
