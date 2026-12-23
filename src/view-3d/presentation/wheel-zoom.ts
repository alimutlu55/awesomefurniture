/** Fine pixel scrolling gets a stronger, faster response that fades smoothly into a normal wheel step.
 * Line/page wheel input and browser pinch (Ctrl + wheel) retain their existing sensitivity and easing. */
export function wheelZoom(event: Pick<WheelEvent, 'deltaY' | 'deltaMode' | 'ctrlKey'>, height: number) {
  const pixels = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? height : 1);
  if (!Number.isFinite(pixels) || pixels === 0) return null;
  const fine = event.deltaMode === 0 && !event.ctrlKey ? Math.max(0, 1 - Math.abs(pixels) / 100) : 0;
  const gain = 1 + 2 * fine * fine;
  return { factor: Math.exp(Math.max(-.35, Math.min(.35, pixels * .0015 * gain))), response: 18 * gain };
}
