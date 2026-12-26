/** TRIAL, not for merging: `?bench` times the 3D view on the device it is opened on, today's way and the tried way by turns, and shows
 * the numbers on the page. Nothing is sent anywhere. */
import type { PerspectiveCamera, Scene, WebGLRenderer } from 'three';

interface Port {
  readonly resources: { readonly R: WebGLRenderer; readonly scene: Scene; readonly cam: PerspectiveCamera; readonly ambientShade: { readonly on: boolean; set(on: boolean): void }; draw(): void };
  readonly model: { readonly scene: { readonly wardrobes: readonly unknown[] }; activeCabinet(): { readonly name?: string; readonly state: { readonly w: number } } };
  readonly rendering: { frame(now: number, dt: number, calm: boolean): unknown };
  readonly root: ShadowRoot | Document;
}
const wait = (ms: number) => new Promise(r => setTimeout(r, ms)), nextFrame = () => new Promise(r => requestAnimationFrame(r));
const middle = (a: number[]) => a.sort((x, y) => x - y)[a.length >> 1] ?? 0, one = (n: number) => +n.toFixed(1);

export async function runBench({ resources, model, rendering, root }: Port) {
  const trial = (globalThis as Record<string, unknown>).__trial as { batch: boolean; hits: boolean; step: boolean }, { R, cam } = resources, gl = R.getContext(), pixel = new Uint8Array(4);
  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;inset:auto 8px 8px 8px;z-index:99999;background:#fff;color:#111;font:15px/1.5 -apple-system,sans-serif;padding:14px;border-radius:14px;box-shadow:0 4px 30px #0005;white-space:pre-wrap;user-select:text;-webkit-user-select:text';
  document.body.append(box); box.textContent = 'Measuring, about 25 seconds. Please do not touch the screen.';
  await wait(4000);
  const way = async (tried: boolean) => { trial.batch = trial.hits = tried; for (let i = 0; i < 3; i++) { await nextFrame(); rendering.frame(performance.now(), 0, true); } await wait(350); for (let i = 0; i < 3; i++) { await nextFrame(); rendering.frame(performance.now(), 0, true); } };
  /** Milliseconds for one picture, the graphics card's part too (it is waited for), and the page's own part of it. */
  const pictures = (n: number, shadows: boolean) => {
    const at = cam.position.clone(); let page = 0;
    const run = (count: number) => { page = 0; const t = performance.now(); for (let i = 0; i < count; i++) { cam.position.x = at.x + i % 9; R.shadowMap.needsUpdate = shadows; const s = performance.now(); resources.draw(); page += performance.now() - s; } gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel); return (performance.now() - t) / count; };
    run(Math.min(4, n)); const whole = run(n); cam.position.copy(at); return { whole, page: page / n };
  };
  const N = Number(new URLSearchParams(location.search).get('bench')) || 24;
  const out: Record<string, Record<string, number[]>> = {}, put = (what: string, tried: boolean, ms: number) => ((out[what] ??= {})[tried ? 'tried' : 'today'] ??= []).push(ms);
  let calls = 0; const count = { today: 0, tried: 0 };
  const wrap = gl as unknown as Record<string, (...a: unknown[]) => unknown>;
  for (const name of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) { const draw = wrap[name]!.bind(gl); wrap[name] = (...a) => { calls++; return draw(...a); }; }
  const shade = resources.ambientShade.on;
  for (let turn = 0; turn < 6; turn++) {
    const tried = turn % 2 === 1; await way(tried);
    calls = 0; R.shadowMap.needsUpdate = false; R.render(resources.scene, cam); count[tried ? 'tried' : 'today'] = calls;
    const orbit = pictures(N, false), moving = pictures(N, true);
    put('orbit', tried, orbit.whole); put('orbit, page only', tried, orbit.page); put('moving', tried, moving.whole); put('moving, page only', tried, moving.page);
    if (shade) { resources.ambientShade.set(false); put('orbit, no corner shade', tried, pictures(N, false).whole); put('moving, no corner shade', tried, pictures(N, true).whole); resources.ambientShade.set(true); }
  }
  const range = root.querySelector<HTMLInputElement>('[data-dimension="w"]'), start = model.activeCabinet().state.w;
  if (range) {
    const say = (t: string) => range.dispatchEvent(new Event(t, { bubbles: true, composed: true }));
    range.min = String(start - 40); range.max = String(start + 40); say('pointerdown');
    for (let turn = 0; turn < 6; turn++) { const tried = turn % 2 === 1; trial.step = tried; trial.batch = trial.hits = tried;
      for (let k = 0; k < 10; k++) { await nextFrame(); range.value = String(start - (k % 8) * .7 - .3); const t = performance.now(); say('input'); if (k > 1) put('resize step', tried, performance.now() - t); } }
    say('pointerup'); say('change');
  }
  trial.batch = trial.hits = trial.step = true;
  const lines = Object.entries(out).map(([what, { today = [], tried = [] }]) => `${what}: ${one(middle(today))} → ${one(middle(tried))} ms`);
  const text = `Today → tried, ${model.scene.wardrobes.length} pieces\ndrawing commands: ${count.today} → ${count.tried}\n${lines.join('\n')}\ncanvas ${R.domElement.width}×${R.domElement.height}, frame ${navigator.userAgent.replace(/^.*?\(([^)]*)\).*?(Version\/[\d.]+|Chrome\/[\d.]+).*$/, '$1 $2')}`;
  box.textContent = text; document.title = 'bench done'; console.log('BENCH ' + JSON.stringify(text));
}
