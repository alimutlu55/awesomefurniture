const { PLATFORM_STUDIO } = require('./helpers/platform-catalog.cjs');
const {test}=require('node:test');
const assert=require('node:assert/strict');

test('appearance and door commands change only their editor and publish one undoable change',()=>{
 const {createAppearanceCommands}=require('../src/furniture/application/commands/appearance-commands.js');
 const {createFrontCommands}=require('../src/doors/application/commands/front-commands.ts');
 const {sectionWidths}=require('../src/furniture/domain/wardrobe/shape/wardrobe-shape.ts');
 const {studioContext}=require('../src/catalogue/domain/studio-context.ts');
 const { platformCatalog }=require('../src/setup/domain/platform-catalog.ts');
 const platform=studioContext(platformCatalog());
 // A whole piece: putting doors on reads its spaces (what each holds decides whether it takes a door).
 const {createInitialDesign}=require('../src/furniture/domain/wardrobe/default-design.ts');
 const state={...createInitialDesign(),w:100,fin:'Oak',doors:'none',profile:{reach:185,reachStd:185},reachLine:false};
 let checkpoints=0,changed=0;
 const editor={studioCtx:PLATFORM_STUDIO,getDesign:()=>state,run:fn=>{checkpoints++;fn();changed++},items:platform,limits:platform.limits};
 const commands=createAppearanceCommands({...editor,effects:{checkpoint(){checkpoints++},changed(){changed++}}});
 const doors=createFrontCommands({...editor,step:editor.run,widths:()=>sectionWidths(PLATFORM_STUDIO,state),report(){}});
 commands.setFinish('White');doors.setDoors('hinged');commands.setReachLine(true);
 assert.equal(state.fin,'White');assert.equal(state.doors,'hinged');assert.equal(state.reachLine,true);
 assert.equal(checkpoints,3);assert.equal(changed,3);
});
