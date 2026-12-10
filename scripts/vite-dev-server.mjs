import { request as httpRequest } from 'node:http';
import { resolve } from 'node:path';
import { createServer } from 'vite';

/**
 * @typedef {{ method?: string, headers?: Record<string, string>, body?: string }} DevRequestInit
 * @typedef {{ status: number, text: string }} DevResponse
 * @typedef {{
 *   server: import('vite').ViteDevServer,
 *   port: number,
 *   request: (url: string, init?: DevRequestInit) => Promise<DevResponse>,
 *   close: () => Promise<void>,
 * }} DevServerHandle
 */

/**
 * Starts the project's Vite dev server for a check: the real `vite.config.ts`, no file watching
 * (`server.watch: null`), no HMR.
 *
 * `request(url)` sends the request with `node:http` to the address the server reported, whatever
 * host the URL names. `*.localhost` (e.g. `joinery.localhost`) does not resolve in every container,
 * and `fetch` cannot set the `Host` header, so a lookup that answers every name with the server's
 * address keeps the URL's host as the `Host` header the business routing reads. It needs no DNS and
 * never goes through a proxy.
 *
 * @param {{ port?: number }} [options] A fixed port (strict: a busy port fails); a free one when left out.
 * @returns {Promise<DevServerHandle>}
 */
export async function startDevServer(options) {
  const fixedPort = options?.port;
  const server = await createServer({
    configFile: resolve('vite.config.ts'),
    server: { port: fixedPort ?? 0, strictPort: fixedPort !== undefined, hmr: false, watch: null },
    logLevel: 'silent',
  });
  try {
    await server.listen();
  } catch (error) {
    await server.close();
    throw error;
  }
  const address = server.httpServer?.address();
  if (!address || typeof address !== 'object') {
    await server.close();
    throw new Error('Vite dev server reported no address');
  }
  const { address: host, family: familyName, port } = address;
  const family = familyName === 'IPv6' ? 6 : 4;

  /** @type {import('node:net').LookupFunction} */
  const lookup = (_hostname, lookupOptions, callback) => {
    if (lookupOptions.all) callback(null, [{ address: host, family }]);
    else callback(null, host, family);
  };

  /** @type {DevServerHandle['request']} */
  const request = (url, init = {}) =>
    new Promise((resolveResponse, reject) => {
      const req = httpRequest(url, { method: init.method ?? 'GET', headers: init.headers ?? {}, lookup }, res => {
        const chunks = /** @type {Buffer[]} */ ([]);
        res.on('data', chunk => chunks.push(chunk));
        res.on('end', () => resolveResponse({ status: res.statusCode ?? 0, text: Buffer.concat(chunks).toString('utf8') }));
        res.on('error', reject);
      });
      req.on('error', reject);
      if (init.body !== undefined) req.write(init.body);
      req.end();
    });

  return { server, port, request, close: () => server.close() };
}
