# B64 handoff: the business directory test runs in worker containers

## Context

`tests/architecture/business-directory-build.test.ts` › "Vite dev middleware chain enforces business routing before API
and static handlers (D13)" fails with `TypeError: fetch failed` in every cloud worker container, while CI passes it, so
workers write the one red test off and a real failure there would be missed. The cause is name resolution, not the
proxy: the container cannot resolve `joinery.localhost`. This task makes the test (and `scripts/check-businesses.cjs`)
talk to the dev server they started, on the address it reports, with file watching off, through one small helper.

Read first, in this order:
1. `CLAUDE.md` ("How we work", "Guards that must stay green").
2. `docs/multi-tenant-tasks.md`: decision D13 and the B64 section.
3. `tests/architecture/business-directory-build.test.ts:194-246` and `scripts/check-businesses.cjs:1-20`.
4. `docs/handoffs/B35-studio-by-address.md` (g) (why the check runs on `<id>.localhost:4173`).

## Branch

- Branch: `claude/biz-B64-directory-test`, made from `origin/feature/business-studios`. The PR targets
  `feature/business-studios`.
- Base check before you start: `git merge-base --is-ancestor 3d278380 HEAD` succeeds (`3d278380` is "Start B65").
- B65 runs beside this task (Parallel pairs). B65 touches no file this task touches. When the orchestrator tells you B65
  merged, merge `origin/feature/business-studios` into your branch (never rebase) and post `Merged base <SHA>`.

## What must not change

- What the D13 test proves: every request and assertion in it today (the business host's `/api/design-images` is 404,
  the five raw studio files are 404, `server.fs.deny` keeps `.env` and `**/.git/**`, the two `/@fs/` paths are 403 or
  404, the business page is 200 with `<title>Atelier du Bois</title>` and no `/llms.txt`). Do not skip it, loosen an
  assertion, or catch the error.
- `vite.config.ts` and the business routing it installs (`resolveDevBusinessHost`, the middleware order). The fix is in
  how the checks start and reach the server, not in the server.
- The other tests in the file, every other test, golden output, baseline hashes.

## What exists today (verified by the orchestrator at `3d278380`, Node 22.23.5, Vite 8.3.3)

- The test starts Vite with `createServer({ configFile: resolve('vite.config.ts'), server: { port: 0, strictPort:
  false, hmr: false }, logLevel: 'silent' })` and `server.listen()` (lines 195-200), reads the port from
  `server.httpServer.address()` (202-204), then calls the global `fetch` on `http://joinery.localhost:<port>/…` (207,
  222 for three of the five URLs, 238) and `http://localhost:<port>/…` (the other two, and 233 for `/@fs/`).
- The failure, reproduced: `node --import tsx --test --test-name-pattern=D13 tests/architecture/business-directory-build.test.ts`
  → `not ok 1 … error: 'fetch failed'`. In the container `dns.lookup('localhost')` gives `127.0.0.1`, but
  `dns.lookup('joinery.localhost')` fails with `ENOTFOUND` (`getent hosts joinery.localhost` prints nothing). CI's
  Ubuntu runner resolves `*.localhost` to loopback through systemd-resolved; the container has no such resolver.
- It is **not** the proxy: `no_proxy` / `NO_PROXY` already hold `localhost,127.0.0.1,::1`, and Node 22's `fetch` does
  not read `HTTPS_PROXY` without `NODE_USE_ENV_PROXY` (unset).
- `fetch` cannot be pointed at `127.0.0.1` with a `Host: joinery.localhost:<port>` header: undici sends the URL's host
  (probe: a server echoing `req.headers.host` received `127.0.0.1:<port>`). `node:http`'s `request(url, { lookup })`
  keeps the URL's host in the `Host` header and lets the caller choose the address.
- Vite's dev server listens on `127.0.0.1` here (`server.httpServer.address()` → `{ address: '127.0.0.1', family:
  'IPv4' }`).
- `server.watch: null` turns Vite's file watcher off (`node_modules/vite/dist/node/index.d.ts:2383`, "or null to
  disable FS watching"); with it `Object.keys(server.watcher.getWatched()).length` is 0.
- `scripts/check-businesses.cjs` expects a dev server already running (`npx vite --port 4173`, line 5; port from
  `BUSINESS_TEST_PORT`, line 11) and opens `<id>.localhost:<port>` in Chromium, which maps `*.localhost` to loopback
  itself. Its ENOSPC (the B24 worker's report: Vite's watcher crawling `/proc`) did not reproduce in the orchestrator's
  container (`npx vite --port 4173` served `/editor.html` with 200, `fs.inotify.max_user_watches` 128408), so the fix is
  preventive: the check starts its own server with watching off.
- No other test or script starts a Vite dev server (`grep -rln createServer scripts tests`: only this test and
  `analytics.test.ts`, whose `createServerAnalytics` is unrelated). The test already imports a script module the same
  way (`../../scripts/check-business-build.mjs`, line 8), so an `.mjs` helper typechecks as that one does.
- Neither the test file nor `check-businesses.cjs` is on the architecture ratchet; `check-businesses.cjs` is not in
  `npm run check`.

Proof of the fix (orchestrator's probe at `3d278380`): Vite started as the test does plus `watch: null`, requests sent
with `node:http` and a `lookup` returning the server's address:

| Request | Status |
|---|---|
| `POST http://joinery.localhost:<p>/api/design-images` | 404 |
| `GET http://joinery.localhost:<p>/businesses/directory.json` | 404 |
| `GET http://localhost:<p>/businesses/directory.json` | 404 |
| `GET http://joinery.localhost:<p>/` | 200, title `Atelier du Bois` |
| `GET http://localhost:<p>/` | 200, not `Atelier du Bois` |
| watched paths | 0 |

## Decisions

- **One helper, used by both checks**: `scripts/vite-dev-server.mjs` (plain ESM so the `.ts` test imports it and the
  `.cjs` script loads it with `await import(…)`):

  ```ts
  // Starts the project's Vite dev server for a check: the real vite.config.ts, no file watching, no HMR.
  export async function startDevServer(options?: { port?: number }): Promise<{
    server: ViteDevServer;          // for server.config assertions
    port: number;                   // from server.httpServer.address()
    request(url: string, init?: { method?: string; headers?: Record<string, string>; body?: string }):
      Promise<{ status: number; text: string }>;
    close(): Promise<void>;
  }>;
  ```

  - `createServer({ configFile: resolve('vite.config.ts'), server: { port: options?.port ?? 0, strictPort:
    options?.port !== undefined, hmr: false, watch: null }, logLevel: 'silent' })`, then `listen()`.
  - `request` uses `node:http`'s `request(url, { method, headers, lookup })`, where `lookup` answers every name with
    the address `server.httpServer.address()` reported (honour `options.all`: return `[{ address, family }]` when it is
    set, else `(null, address, family)`), so the URL's host (`joinery.localhost:<port>`) is the `Host` header the
    business routing reads. It reads the body as UTF-8 text. It never goes through a proxy and needs no DNS.
  - Its JSDoc says why (`*.localhost` does not resolve in every container; `fetch` cannot set `Host`).
- **The D13 test** uses `startDevServer()` and `request(…)` for all nine requests in place of `fetch`, with the same URLs,
  methods, bodies and assertions. It adds one assertion: `Object.keys(server.watcher.getWatched()).length === 0` (the
  config it builds does not watch).
- **`scripts/check-businesses.cjs`** starts its own server through `startDevServer({ port })` (port from
  `BUSINESS_TEST_PORT`, else 4173, strict: a busy port fails with Vite's message) before launching Chromium, and closes it
  in the existing `finally`. Its header comment drops "Run with Vite dev server on port 4173" and says it starts its own.
  Chromium keeps opening `<id>.localhost:<port>` (it resolves `.localhost` itself). Playwright: in cloud sessions run
  it with `NODE_PATH=/opt/node-tools/node_modules` as `CLAUDE.md`'s known gaps say.
- No change to `vite.config.ts`, the routing, or any other check. Nothing about this goes in `CLAUDE.md` "Known gaps"
  (there is no entry for it today).

## Work, in ordered commits

1. **Add `scripts/vite-dev-server.mjs`** (above), with JSDoc on the export.
2. **The D13 test uses it**: the nine requests through `request`, the watcher assertion, nothing else in the file.
3. **`check-businesses.cjs` starts its own server** through `startDevServer`, header comment updated.

## Acceptance criteria

- [ ] `node --import tsx --test tests/architecture/business-directory-build.test.ts` passes in your cloud container (all
      tests in the file; today the D13 test fails there) and in CI `check`, with the same assertions as before plus the
      watcher assertion.
- [ ] Mutation proof, run once and reported (not committed): change `request`'s `lookup` to return `127.0.0.2` (nothing
      listens there) and the D13 test fails with a connection error; remove the business-host check from the dev
      middleware for `/api/design-images` (or point the URL at `localhost`) and the 404 assertion fails. Undo both.
- [ ] `NODE_PATH=/opt/node-tools/node_modules node scripts/check-businesses.cjs` runs to its end in your container with no
      server started by hand and no ENOSPC; it leaves no Vite process behind (`pgrep -f vite` is empty after it exits).
      If Chromium cannot run there, say so with the error and report the server half (it listens and serves
      `joinery.localhost:<port>/` with 200).
- [ ] `grep -n "fetch(" tests/architecture/business-directory-build.test.ts` shows no request to the dev server.
- [ ] `npm run check:boundaries`, `npm run check:architecture` and `npm run typecheck` pass.

## Tests to run

`node --import tsx --test tests/architecture/business-directory-build.test.ts`, the `check-businesses.cjs` run above,
`npm run check:boundaries`, `npm run check:architecture`, `npm run typecheck`. Not the full suite: CI runs it.

## What to report in the PR

- `Worker session: <your session id>` on its own line.
- Each acceptance criterion with its evidence (command and the lines of output that show it).
- The mutation results.
- What was not verified, and why.
