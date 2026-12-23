import type { UsageChoice } from '../../application/analytics/usage-consent';

/** The answer to the usage data banner (src/app/usage-consent.ts). */
export interface UsageConsentPort {
  /** The answer that holds; null when the banner has to ask. */
  choice(): UsageChoice | null;
  shown(): void;
  /** `worked`: the person had already changed the design when answering. */
  choose(choice: UsageChoice, from: 'banner' | 'menu', worked: boolean): void;
}

export interface UsageConsentPorts {
  readonly dom: Readonly<Pick<ReturnType<typeof import('../editor/editor-dom.js').createEditorDom>, '$'>>;
  readonly lifetime: Readonly<Pick<ReturnType<typeof import('../viewport/editor-lifetime.js').createEditorLifetime>, 'listen' | 'cleanup'>>;
  readonly usage: UsageConsentPort;
  readonly worked: () => boolean;
  readonly closeMenu: () => void;
  readonly toast: (message: string) => void;
}
