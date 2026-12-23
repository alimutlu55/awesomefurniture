/** Keeps Tab inside the dialog: from its last control back to its first, and Shift+Tab the other way; focus on the
 * dialog box itself or outside it goes to its first control (Shift+Tab: its last). The focused control is read from the
 * dialog's own root: the editor is mounted in a shadow root, where `document.activeElement` is only the shadow host. */
export function trapDialogFocus(dialog: HTMLElement, event: KeyboardEvent) {
  if (event.key !== 'Tab') return;
  const focusables = dialog.querySelectorAll<HTMLElement>(
    'button:not([disabled]),[href],input:not([disabled]),[tabindex]:not([tabindex="-1"])',
  );
  if (!focusables.length) return;
  const visibleFocusables = Array.from(focusables).filter(el => el.offsetParent !== null);
  if (!visibleFocusables.length) return;
  const first = visibleFocusables[0]!;
  const last = visibleFocusables[visibleFocusables.length - 1]!;
  const active = (dialog.getRootNode() as Document | ShadowRoot).activeElement;
  const onNoControl = !active || active === dialog || !dialog.contains(active);
  if (onNoControl || (event.shiftKey ? active === first : active === last)) {
    event.preventDefault();
    (event.shiftKey ? last : first).focus();
  }
}
