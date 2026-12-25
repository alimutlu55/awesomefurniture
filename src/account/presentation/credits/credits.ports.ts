/** What the app gives the editor so it can show and use credits (src/app/credit-platform.ts). */
export interface CreditsPlatform {
  /** The signed-in person's access token (a guest identity has one too), or null when there is no session. */
  accessToken(): Promise<string | null>;
  /** The design that open passes belong to (technical drawings stay free for it for 24 hours). */
  designId(): string | null;
  /** Keeps the open design before a pass is tied to its ID, one that was not touched yet too. False when nothing could keep it. */
  saveDesignForPass?(): Promise<boolean>;
  /** Keeps the open design before the page is left for a hosted checkout. False when it would be lost. */
  saveDesignToLeave?(): Promise<boolean>;
  /** Leaves for a hosted checkout. */
  redirect(url: string): void;
  /** A checkout that just sent the person back to the editor, read once at start. */
  returned(): { orderId: string; outcome: 'success' | 'cancel' } | null;
}
