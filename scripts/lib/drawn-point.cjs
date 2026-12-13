// Where a fitting is drawn on screen, for Playwright checks that tap or drag one: a tap takes a fitting only where it
// draws something (scene-picking.js drawnUnder), never its empty space.
//
//   const { drawnPoint } = require('./lib/drawn-point.cjs');
//   await drawnPoint(page, 'edgeFixture', { bay, item })
//
// drawnPoint reads window[name] for { THREE, camera, editor, rules } (the scene as drawn is kept at `scene`, from the
// next frame on) and answers the screen point { x, y } and the point of the piece's front `at` (cm: x centred, y from
// the floor) nearest the fitting's middle where what is seen is drawn by the fitting itself and is not a board (its
// clothes, a drawer front, an appliance), and no control is drawn over it on the page. It throws when there is none.

async function drawnPoint(page, name, { bay = 0, item }) {
  return page.evaluate(async ({ name, bay, item }) => {
    const f = window[name];
    if (!f.scene) {
      const update = f.THREE.Scene.prototype.updateMatrixWorld;
      f.THREE.Scene.prototype.updateMatrixWorld = function (force) { if (this.children.length > 3) f.scene = this; return update.call(this, force); };
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    }
    const { THREE, camera, scene, rules } = f, c = f.editor.scene().wardrobes[0], s = c.state, g = rules.itemGeom(bay, item);
    let parts;
    scene.traverse(o => { if (o.userData?.parts && o.userData.i === bay && o.userData.j === item) parts = o.userData.parts; });
    if (!parts) throw new Error(`no drawing for fitting ${bay}.${item}`);
    const shown = o => { for (let q = o; q; q = q.parent) if (!q.visible) return false; return o.isMesh && o.material?.opacity !== 0 && !o.userData.highlight && !o.userData.floorShadow; };
    const within = o => { for (let q = o; q; q = q.parent) if (q === parts) return true; return false; };
    const root = document.querySelector('#editor').shadowRoot ?? document, r = root.querySelector('canvas').getBoundingClientRect(), ray = new THREE.Raycaster();
    camera.updateMatrixWorld(true);
    const tries = [];
    for (let a = .05; a < 1; a += .05) for (let b = .05; b < 1; b += .05) tries.push([a, b]);
    tries.sort((p, q) => Math.hypot(p[0] - .5, p[1] - .5) - Math.hypot(q[0] - .5, q[1] - .5));
    for (const [a, b] of tries) {
      const p = new THREE.Vector3(g.x0 + (g.x1 - g.x0) * a - s.w / 2, c.y + g.y0 + (g.y1 - g.y0) * b, s.d / 2);
      ray.set(camera.position, p.clone().sub(camera.position).normalize());
      const seen = ray.intersectObject(scene, true).find(h => shown(h.object));
      if (!seen || !within(seen.object) || seen.object.material.userData?.board) continue;
      const q = p.clone().project(camera), x = r.x + (q.x + 1) * r.width / 2, y = r.y + (1 - q.y) * r.height / 2;
      if (root.elementFromPoint(x, y)?.tagName === 'CANVAS') return { x, y, at: [p.x, p.y - c.y, p.z] };
    }
    throw new Error(`fitting ${bay}.${item} draws nothing to take hold of`);
  }, { name, bay, item });
}

module.exports = { drawnPoint };
