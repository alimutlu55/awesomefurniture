import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWebGLContext, WebGLContextError } from '../../src/presentation/viewport/webgl-context';
import { startupFailureProperties } from '../../src/app/startup-failure';
import { cleanProperties } from '../../src/domain/analytics/analytics-validation';

function canvasContext(accept: (api: string, attributes: WebGLContextAttributes) => boolean, statusMessage = '') {
  const listeners = new Set<EventListener>();
  const attempts: { api: string; attributes: WebGLContextAttributes }[] = [];
  const context = {} as WebGLRenderingContext;
  const canvas = {
    addEventListener(_type: string, listener: EventListener) { listeners.add(listener); },
    removeEventListener(_type: string, listener: EventListener) { listeners.delete(listener); },
    getContext(api: string, attributes: WebGLContextAttributes) {
      attempts.push({ api, attributes });
      if (accept(api, attributes)) return context;
      for (const listener of listeners) listener({ statusMessage } as WebGLContextEvent);
      return null;
    },
  } as unknown as HTMLCanvasElement;
  return { canvas, context, attempts, listeners };
}

test('normal startup uses its WebGL2 context without probing additional contexts', () => {
  const fixture = canvasContext(api => api === 'webgl2');
  assert.equal(createWebGLContext(fixture.canvas), fixture.context);
  assert.equal(fixture.attempts.length, 1);
  assert.equal(fixture.attempts[0]!.attributes.antialias, true);
  assert.equal(fixture.attempts[0]!.attributes.stencil, true);
  assert.equal(fixture.listeners.size, 0);
});

test('startup keeps WebGL1 compatibility and retries contexts that reject antialiasing', () => {
  const fixture = canvasContext((api, attributes) => api === 'webgl' && attributes.antialias === false);
  assert.equal(createWebGLContext(fixture.canvas), fixture.context);
  assert.deepEqual(fixture.attempts.map(({ api, attributes }) => [api, attributes.antialias]), [
    ['webgl2', true], ['webgl', true], ['experimental-webgl', true], ['webgl2', false], ['webgl', false],
  ]);
  assert.equal(fixture.listeners.size, 0);
});

test('failed startup records a specific category and removes its diagnostic listener', () => {
  const fixture = canvasContext(() => false, 'disabled by enterprise policy or commandline switch');
  assert.throws(() => createWebGLContext(fixture.canvas), error => {
    assert.ok(error instanceof WebGLContextError);
    assert.equal(error.status, 'disabled');
    assert.equal(error.attempts, 6);
    assert.equal(fixture.listeners.size, 0);
    return true;
  });
});

test('software fallback failures have their own category without storing raw driver details', () => {
  const fixture = canvasContext(() => false, 'SwiftShader fallback disabled, VENDOR = private-device-data');
  assert.throws(() => createWebGLContext(fixture.canvas), error => {
    assert.ok(error instanceof WebGLContextError);
    assert.equal(error.status, 'software_renderer_unavailable');
    assert.ok(!JSON.stringify(error).includes('private-device-data'));
    return true;
  });
});

test('startup diagnostics distinguish a missing context from other WebGL errors and survive analytics cleaning', () => {
  const nav = { userAgent: 'Mozilla/5.0 Chrome/150.0.0.0 Safari/537.36 Edg/150.0.0.0', webdriver: false };
  const properties = startupFailureProperties(new WebGLContextError('disabled', 6), nav);
  assert.deepEqual(cleanProperties(properties), {
    reason: 'webgl_unavailable', automation: false, browser_family: 'edge', browser_major: 150,
    webgl_status: 'disabled', webgl_attempts: 6,
  });
  assert.equal(startupFailureProperties(new Error('WebGL shader initialization failed'), nav).webgl_status, 'other_webgl_error');
  assert.equal(startupFailureProperties(new Error('storage quota exceeded'), nav).reason, 'storage_error');
  assert.equal(startupFailureProperties(new Error('unrelated startup failure'), nav).reason, 'unknown');
  const headless = startupFailureProperties(new WebGLContextError('disabled', 6), { userAgent: 'HeadlessChrome/156.0.0.0', webdriver: true });
  assert.equal(headless.browser_family, 'chrome');
  assert.equal(headless.browser_major, 156);
  assert.equal(headless.automation, true);
});
