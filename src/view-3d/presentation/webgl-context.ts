export type WebGLFailureStatus = 'disabled' | 'software_renderer_unavailable' | 'gpu_process_unavailable' | 'context_limit' | 'unknown';

/** Keep driver identifiers and raw browser messages out of product analytics. */
function failureStatus(message: string): WebGLFailureStatus {
  if (/swiftshader|software.*(?:disabled|deprecated|unavailable)/i.test(message)) return 'software_renderer_unavailable';
  if (/too many|context.*limit/i.test(message)) return 'context_limit';
  if (/gpu process|bindtocurrentsequence|gpu.*(?:crash|unavailable)/i.test(message)) return 'gpu_process_unavailable';
  if (/disabled|blocklist|blacklist|blocked|policy|not allowed/i.test(message)) return 'disabled';
  return 'unknown';
}

export class WebGLContextError extends Error {
  constructor(readonly status: WebGLFailureStatus, readonly attempts: number) {
    super('Could not create a WebGL context.');
    this.name = 'WebGLContextError';
  }
}

/** Try the normal renderer settings, then a context without multisample antialiasing. WebGL 2 only: three.js draws
 * with nothing older. */
export function createWebGLContext(canvas: HTMLCanvasElement): WebGL2RenderingContext {
  let status: WebGLFailureStatus = 'unknown';
  let attempts = 0;
  const creationError = (event: Event) => {
    const detected = failureStatus((event as WebGLContextEvent).statusMessage ?? '');
    if (detected !== 'unknown') status = detected;
  };
  canvas.addEventListener('webglcontextcreationerror', creationError);
  try {
    for (const antialias of [true, false]) {
      attempts++;
      const context = canvas.getContext('webgl2', {
        alpha: true, depth: true, stencil: true, antialias,
        premultipliedAlpha: true, preserveDrawingBuffer: false,
        powerPreference: 'default', failIfMajorPerformanceCaveat: false,
      });
      if (context) return context;
    }
    throw new WebGLContextError(status, attempts);
  } finally {
    canvas.removeEventListener('webglcontextcreationerror', creationError);
  }
}
