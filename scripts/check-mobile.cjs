// Current mobile interaction contract plus desktop regression coverage.
const {spawnSync}=require('node:child_process');
const scripts=['check-toolbar-layout.cjs','check-toolbar-fit.cjs','check-contextual-toolbar.cjs','check-mobile-sheets.cjs','check-panel-layers.cjs','check-fitting-tools.cjs','check-shelf-thickness.cjs','check-canvas-selection.cjs','check-size-drawer.cjs','check-dimension-anchors.cjs','check-item-edge-resize.cjs','check-item-shared-edge.cjs','check-shelf-board.cjs','check-door-cover.cjs','check-interior-drag.cjs','check-board-alignment.cjs','check-drawing-release.cjs',
 'check-desktop-regression.cjs','check-shape-editing.cjs','check-size-drawing-phone.cjs','check-studio-placement.cjs','check-viewed-wall-placement.cjs','check-tactile-canvas.cjs','check-measurement-badges.cjs','check-minimum-depth.cjs','check-minimum-width.cjs','check-first-wall.cjs','check-front-growth.cjs','check-roof-divider.cjs','check-canvas-add.cjs','check-label-entry.cjs','check-part-framing.cjs','check-label-overlap.cjs','check-make.cjs','check-make-camera.cjs','check-insight.cjs','check-studio-paint.mjs','check-sketch-build-refused.cjs','check-sketch-redraw-fittings.cjs','check-wardrobe-hero.cjs','check-wardrobe-ux.cjs'];
for(const script of scripts) {
 const args=[...(['check-studio-placement.cjs','check-canvas-add.cjs'].includes(script)?['--import','tsx']:[]),require('node:path').join(__dirname,script)];
 const result=spawnSync(process.execPath,args,{stdio:'inherit',env:process.env});
 if(result.status!==0) process.exit(result.status || 1);
}
