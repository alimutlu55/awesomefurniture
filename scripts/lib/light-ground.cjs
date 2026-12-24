/** The product studio's code (product-studio.ts, as Vite serves it) with a plain light ground in place of the wall and the
 * floor: the pictures of the catalogue. Seen from a little above, or from `window.shownFrom` where that is set. */
exports.isStudio=url=>/product-studio\.ts$/.test(url.pathname);
exports.onLightGround=body=>body
  .replace(/const maps = oakMaps\([\s\S]*?(?=productContact\()/,`const maps = {}, stage = new T.Group(); scene.add(stage);
  scene.background = new T.Color().setRGB(.922,.868,.785);
  const ground = new T.Mesh(new T.PlaneGeometry(span*40,span*40), new T.ShadowMaterial({color:0x3a2510,opacity:.3}));
  ground.rotation.x = -Math.PI/2; ground.position.set(centre.x,-.05,0); ground.receiveShadow = true; ground.material.toneMapped = false;
  stage.add(ground);
  `)
  .replace(/(["']angle["'] \? )\.43/,'$1.52').replace('/ (.36 * .82)','/ (.36 * .78)')
  .replace('productCamera(bounds, view, aspect, elevation = 0) {','productCamera(bounds, view, aspect, elevation) { elevation ||= window.shownFrom ?? .19;');
