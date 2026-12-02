import type { AnalyticsEventMap } from '../domain/analytics/analytics-events';
import { WebGLContextError } from '../presentation/viewport/webgl-context';

/** Bounded diagnostics distinguish a missing context from other WebGL startup exceptions. */
export function startupFailureProperties(error: unknown, nav: Pick<Navigator, 'userAgent' | 'webdriver'>): AnalyticsEventMap['editor_startup_failed'] {
  const message = error instanceof Error ? error.message : '';
  const browsers = [...nav.userAgent.matchAll(/\b(Edg|EdgA|EdgiOS|Firefox|FxiOS|Chrome|HeadlessChrome|CriOS|Version)\/(\d+)/g)];
  const browser = browsers.find(match => match[1]!.startsWith('Edg')) ?? browsers[0];
  const families: Record<string, string> = {
    Edg: 'edge', EdgA: 'edge', EdgiOS: 'edge', Firefox: 'firefox', FxiOS: 'firefox',
    Chrome: 'chrome', HeadlessChrome: 'chrome', CriOS: 'chrome', Version: 'safari',
  };
  const reason = /webgl/i.test(message) ? 'webgl_unavailable' : /storage|quota|indexeddb/i.test(message) ? 'storage_error' : 'unknown';
  return {
    reason, automation: nav.webdriver === true,
    browser_family: browser ? families[browser[1]!] ?? 'other' : 'other',
    browser_major: browser ? Number(browser[2]) : null,
    ...(error instanceof WebGLContextError ? { webgl_status: error.status, webgl_attempts: error.attempts }
      : reason === 'webgl_unavailable' ? { webgl_status: 'other_webgl_error' as const } : {}),
  };
}
