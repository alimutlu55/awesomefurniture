import type { RenderStyle } from '../../application/projects/design-image';

export type ImageStyle = RenderStyle;

export const IMAGE_STYLES: ReadonlyArray<{
  value: ImageStyle;
  title: string;
  description: string;
  thumbnail: string;
}> = [
  {
    value: 'realistic',
    title: 'Realistic photo',
    description: 'Natural lighting, realistic materials and textures.',
    thumbnail: '/assets/realistic-photo.jpg',
  },
  {
    value: 'studio',
    title: 'Studio look',
    description: 'Clean lighting and minimal styling.',
    thumbnail: '/assets/studio-look.jpg',
  },
  {
    value: 'concept',
    title: 'Concept render',
    description: 'A clean, illustrative render.',
    thumbnail: '/assets/concept-render.jpg',
  },
];

export const SPARKLE_ICON = '<svg viewBox="0 0 28 28" aria-hidden="true" fill="none">'
  + '<path d="M13.5 2.5c.75 6.7 2.7 8.65 9.4 9.4-6.7.75-8.65 2.7-9.4 9.4-.75-6.7-2.7-8.65-9.4-9.4 6.7-.75 8.65-2.7 9.4-9.4Z" fill="currentColor"/>'
  + '<path d="M22.3 18.6c.28 2.3 1.03 3.05 3.33 3.33-2.3.28-3.05 1.03-3.33 3.33-.28-2.3-1.03-3.05-3.33-3.33 2.3-.28 3.05-1.03 3.33-3.33Z" fill="currentColor"/>'
  + '</svg>';

export const ARROW_ICON = '<svg class="ai-arrow" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h16m-7-7 7 7-7 7"/></svg>';

export const CLOSE_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6 18 18M18 6 6 18"/></svg>';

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
