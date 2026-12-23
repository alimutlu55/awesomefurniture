const { PLATFORM_STUDIO } = require('./helpers/platform-catalog.cjs');
const {test}=require('node:test');
const assert=require('node:assert/strict');

test('appearance commands change only their editor and publish one undoable change',()=>{
 const {createAppearanceCommands}=require('../src/furniture/application/commands/appearance-commands.js');
 const {studioContext}=require('../src/catalogue/domain/studio-context.ts');
 const { platformCatalog }=require('../src/setup/domain/platform-catalog.ts');
 const platform=studioContext(platformCatalog());
 // A whole piece: putting doors on reads its spaces (what each holds decides whether it takes a door).
 const {createInitialDesign}=require('../src/furniture/domain/wardrobe/default-design.ts');
 const state={...createInitialDesign(),w:100,fin:'Oak',doors:'none',open:false,profile:{reach:185,reachStd:185},reachLine:false};
 let checkpoints=0,changed=0;
 const commands=createAppearanceCommands({studioCtx:PLATFORM_STUDIO,getDesign:()=>state,effects:{checkpoint(){checkpoints++},changed(){changed++}},run:fn=>{checkpoints++;fn();changed++},items:platform,limits:platform.limits});
 commands.setFinish('White');commands.setDoors('hinged');commands.setReachLine(true);
 assert.equal(state.fin,'White');assert.equal(state.doors,'hinged');assert.equal(state.reachLine,true);
 assert.equal(checkpoints,3);assert.equal(changed,3);
});
