/** The colours a wooden furniture leg is sold in: oiled oak and walnut, and painted black and white. A metal leg takes the
 * piece's handle metal instead. A wood shows the grain of a board finish the app has a photograph of. */
export interface LegFinish { readonly key: string; readonly label: string; readonly colour: string; readonly decor?: string }
export const LEG_FINISHES = [
  { key: 'oak', label: 'Oak', colour: '#c49960', decor: 'egger-h3368-st9' },
  { key: 'walnut', label: 'Walnut', colour: '#7d5334', decor: 'egger-h3734-st9' },
  { key: 'black', label: 'Black', colour: '#24221f' },
  { key: 'white', label: 'White', colour: '#efece5' },
] as const satisfies readonly LegFinish[];
export type LegFinishKey = typeof LEG_FINISHES[number]['key'];
export const DEFAULT_LEG_FINISH: LegFinishKey = 'oak';
export const LEG_FINISH_KEYS = LEG_FINISHES.map(finish => finish.key) as unknown as readonly [LegFinishKey, ...LegFinishKey[]];
export const isLegFinish = (key: unknown): key is LegFinishKey => LEG_FINISHES.some(finish => finish.key === key);
export const legFinish = (key: string | undefined): LegFinish => LEG_FINISHES.find(finish => finish.key === key) ?? LEG_FINISHES[0];
