import { PLATFORM_STUDIO } from './platform-catalog';
import { withHandleFinish } from '../../src/catalogue/domain/materials/configured-materials';
import { PUSH_TO_OPEN } from '../../src/catalogue/domain/wardrobe/handles';

/** A design whose fronts are pushed open: nothing stands out of them, so a corner needs only its 40 mm (cornerLeast). */
export const handleless = <D extends Parameters<typeof withHandleFinish>[1]>(design: D): D => withHandleFinish(PLATFORM_STUDIO, design, PUSH_TO_OPEN)!;
