/** What a control does and to what, as its attributes say it: the same before and after it is drawn again. */
const deed = (control: Element) => [control.localName, ...[...control.attributes].filter(({ name }) => name === 'id' || name.startsWith('data-')).map(({ name, value }) => `${name}=${value}`)].join();

/**
 * Draws something in `host` again and leaves the keyboard where it was: on the control that does what the one before did, else
 * on `host` itself, from where the next Tab goes on. Without it a press that draws its own button again loses its place.
 */
export function keepFocus(host: HTMLElement, draw: () => void): void {
  const page = () => host.getRootNode() as Document | ShadowRoot, before = page().activeElement;
  const at = before && before !== host && host.contains(before) ? deed(before) : undefined;
  draw();
  if (at === undefined || host.contains(page().activeElement)) return;
  const same = [...host.querySelectorAll<HTMLElement>(before!.localName)].find(control => deed(control) === at && !control.closest('[hidden]'));
  if (!same) host.tabIndex = -1;
  (same ?? host).focus({ preventScroll: true });
}
