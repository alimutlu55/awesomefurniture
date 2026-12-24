import { hardwareKeysOf } from '../../../design/domain/wardrobe/fittings';
import { requireHardware, type HardwareKey } from './hardware-registry';
import type { HardwareEntry } from './hardware-types';

/** The hardware a fitting kind is built with: its registry entries, in the order the kind names them. A kind that names
 * hardware the registry does not have does not compile here. */
export const fittingHardware = (kind: string | undefined): readonly HardwareEntry[] =>
  hardwareKeysOf(kind).map(key => requireHardware(key satisfies HardwareKey));
