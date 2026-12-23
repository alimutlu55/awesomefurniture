// Run with the Vite dev server. Reproduce bright indoor daylight on a moving drawer.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const base = process.env.MOBILE_TEST_URL || 'http://127.0.0.1:5173';
(async () => {
  const browser = await chromium.launch({ headless:true });
  try {
    const errors = [];
    for (const width of [1440,375]) {
      const page = await browser.newPage({viewport:{width,height:width===375?812:900},hasTouch:width===375});
      page.on('pageerror', e => errors.push(e.message));
      page.on('console', m => { if (/shader error|VALIDATE_STATUS|GL_INVALID/i.test(m.text())) errors.push(m.text()); });
      await page.route('**/*', route => new URL(route.request().url()).origin === new URL(base).origin ? route.continue() : route.abort());
      await page.route(base+'/drawer-light-test', route => route.fulfill({ contentType:'text/html', body:'<!doctype html><meta name="viewport" content="width=device-width">' }));
      await page.goto(base+'/drawer-light-test');
      const result = await page.evaluate(async () => {
        const {drawerMechanism} = await import('/src/furniture/domain/wardrobe/drawer-mechanism.ts');
        const {RUNNER_ENTRY} = await import('/src/catalogue/domain/hardware/drawer-hardware.ts');
        const {decorCatalog} = await import('/src/catalogue/domain/materials/decor-catalog.ts');
        const view = '/src/presentation/viewport/';
        const {drawerSlide} = await import(view+'drawer-slide.ts');
        const {boardBox} = await import(view+'board-geometry.ts');
        const {productContact} = await import(view+'product-contact.ts');
        const {createDecorMaterial} = await import(view+'cabinet-materials.ts');
        const {createViewportResources} = await import(view+'viewport-resources.js');
        const canvas = document.createElement('canvas'), size = Math.min(innerWidth,720);
        const res = createViewportResources(canvas), {R,scene,cam,lighting} = res;
        R.setPixelRatio(1); R.setSize(size,size); R.setClearColor(0xa6a098,1);
        res.ground.visible = res.contact.visible = false;
        lighting.setBoards(.25,1.65);
        lighting.set({direction:[-.55,1,.65],sun:[0xfff3e4,1.1],sky:[0xfff1de,0x6b5a46,.6],fill:[0xdfe8ff,.6],ambient:[0xffffff,.34]});
        const three = performance.getEntriesByType('resource').find(e => /\/three\.js\?/.test(e.name));
        const {Group, Mesh, Vector3} = await import(three.name);
        const group = new Group(); scene.add(group);
        const material = id => createDecorMaterial(res,decorCatalog.find(d=>d.id===id));
        const finish = material('egger-w1100-st9');
        const box = (w,h,d,x,y,z,m,g) => {
          const mesh = new Mesh(boardBox(w,h,d),m);
          mesh.position.set(x,y,z); g.add(mesh); return mesh;
        };
        box(60,2,58,0,-1,0,finish,group);
        const parts = drawerMechanism(RUNNER_ENTRY.variants[0].runner, {x0:-30,x1:30,floor:0,ceiling:22,frontY1:22,frontBack:29,rear:-29,applied:true});
        const slide = drawerSlide(group,box,parts,{box:finish,metal:res.M('#777777')});
        slide.userData.frontMotion = {travel:1};
        const vec = (x,y,z) => new Vector3(x,y,z);
        productContact(group,null,vec(0,40,0),90);
        const bottom = parts.box.find(p=>p.name==='Box bottom');
        const sample = travel => {
          slide.position.z=travel;
          const centre = vec(0,bottom.y+bottom.h/2,bottom.z+travel);
          cam.aspect=1; cam.updateProjectionMatrix(); cam.position.copy(centre).add(vec(49,151,69)); cam.lookAt(centre);
          R.render(scene,cam);
          const ctx = document.createElement('canvas').getContext('2d');
          ctx.canvas.width=ctx.canvas.height=size; ctx.drawImage(canvas,0,0);
          const pixel = (x,y,z) => {
            const p = centre.clone().add(vec(x,y,z)).project(cam);
            return ctx.getImageData((1+p.x)*size/2,(1-p.y)*size/2,1,1).data[1];
          };
          return {centre:pixel(0,0,0), edge:pixel(-25,0,0), side:pixel(-26.95,6,0)};
        };
        const values = [sample(parts.travel*.5),sample(parts.travel)];
        const png = canvas.toDataURL();
        const tones = ['egger-u702-st9','egger-u999-pm'].map(id => {
          const next = material(id);
          finish.color.copy(next.color);
          finish.roughness = next.roughness;
          next.dispose();
          return sample(parts.travel);
        });
        res.dispose();
        return {values,tones,png};
      });
      console.log(width,result.values,result.tones);
      if(result.tones.some(({centre,edge})=>centre<=edge)) errors.push('Lost grey or black drawer joint at '+width);
      if(process.env.DRAWER_OUTPUT) require('node:fs').writeFileSync(process.env.DRAWER_OUTPUT+'-'+width+'.png',Buffer.from(result.png.split(',')[1],'base64'));
      for(const {centre,edge,side} of result.values) {
        if(centre < 190 || centre-edge < 15 || Math.abs(centre-side)<10) errors.push('Lost white drawer depth at '+width);
      }
      await page.close();
    }
    assert.deepEqual(errors,[]);
  } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
