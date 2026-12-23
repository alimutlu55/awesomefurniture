import type { ClearanceProfile } from '../../checks/domain/drawings/walking-space';
/** Named drawing purposes. Visibility is explicit and shared by the viewer and PDF. */
export const DRAWING_PRESETS = [
  { key: 'layout', label: 'Layout', description: 'Room arrangement and main sizes. Overhead units are light outlines.' },
  { key: 'installation', label: 'Installation', description: 'Exact positioning, services and mounting levels.' },
  { key: 'clearances', label: 'Clearances', description: 'Walkways, working aisles and opening envelopes.' },
  { key: 'details', label: 'Cabinet details', description: 'Individual construction views, sections and schedules.' },
] as const;
export type DrawingPreset = typeof DRAWING_PRESETS[number]['key'];
export interface DrawingOptions { readonly preset?: DrawingPreset; readonly upperPlan?: boolean; readonly clearanceProfile?: ClearanceProfile }
