const { PLATFORM_STUDIO } = require('./helpers/platform-catalog.cjs');
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {contextualActions,overflowActions,hasOwnMore,MAX_BAR_TOOLS,MAX_WIDE_BAR_TOOLS,removeTool,moreActionsFor,TOOL_ACTIONS,wardrobeMoreActions,itemMoreActions,furnitureMoreActions,furnitureMenus,furnitureMoreFor}=require('../src/domain/wardrobe/contextual-actions.js');
const {fixturePiece,furnishingPiece}=require('../src/domain/pieces/pieces');
const toilet=fixturePiece(PLATFORM_STUDIO, {id:'f1',kind:'toilet',type:'wall-hung'}).capabilities;
// Every bar is ranked by use: a wide bar holds eight tools, a phone's five, the rest lead More. Taking a selection out is
// the bin beside its name (removeTool), not a tool of the bar. Auto design and Sketch are a wardrobe's, not a kitchen cabinet's.
const FURNITURE_TOOLS=['add-item','resize','make','fronts','handles','quality','open-fronts','more'];
for(const [selection,expected] of [['none',['add','more']],['studio',['new','room-size','room-paint']],['room-fixture',['fixture-type','fixture-size','fixture-finish','duplicate']],['wardrobe',['add-item','resize','make','fronts','handles','quality','auto','sketch','more']],['kitchen',FURNITURE_TOOLS],['item',['resize','drawer-front','drawer-material','open-drawer','stores','item-hinge','duplicate']],['divider',['resize','duplicate']]]) {
 test(selection+' exposes its editing commands with persistent history',()=>assert.deepEqual(contextualActions(selection,selection==='room-fixture'?toilet:undefined).map(([key])=>key),[...expected,'undo','redo']));
}
test('a wardrobe on a phone keeps Fittings, Size, Make, Finish and Fronts on its bar; Quality, Auto design, Sketch and Open / close lead More',()=>{
 assert.deepEqual(overflowActions('wardrobe').map(([key])=>key),['open-fronts']);
 assert.deepEqual(contextualActions('wardrobe',undefined,true).map(([key])=>key),['add-item','resize','make','fronts','handles','more','undo','redo']);
 assert.deepEqual(overflowActions('wardrobe',undefined,true).map(([key])=>key),['quality','auto','sketch','open-fronts']);
 assert.deepEqual(furnitureMoreFor('wardrobe',true),wardrobeMoreActions);
 assert.deepEqual(furnitureMoreFor('wardrobe'),wardrobeMoreActions);
 assert.deepEqual(furnitureMoreFor('kitchen',true),furnitureMoreActions.kitchen);
 assert.equal(furnitureMoreFor('item',true),undefined);
});
test('Make holds the toolbar while it is open: Done first, then its own tools; View lists the views, looks, opening the doors and part numbers',()=>{
 const {makeViewActions}=require('../src/domain/wardrobe/contextual-actions.js');
 assert.deepEqual(contextualActions('make').map(([key])=>key),['make-done','make-assembly','make-fronts','make-measures','make-view','make-parts','undo','redo']);
 assert.deepEqual(makeViewActions.map(([key])=>key),['view-iso','view-front','view-side','view-top','look-lines','look-material','look-xray','make-open','make-numbers','make-apart']);
});
test('selected furniture offers Add fitting directly',()=>{for(const kind of ['wardrobe','kitchen'])assert.ok(contextualActions(kind).some(action=>action[0]==='add-item'&&action[1]==='Fittings'));});
test('every kind of furniture has Duplicate, Drawings and Reset in More; Remove is its bin',()=>{
 for(const [kind,more] of Object.entries(furnitureMoreActions)){
  assert.deepEqual(more.map(([key])=>key),['duplicate','drawings','reset','remove'],kind);
  assert.equal(removeTool(kind)[0],'remove',kind);
 }
 assert.deepEqual(wardrobeMoreActions,furnitureMoreActions.wardrobe);
});
test('no toolbar offers Move: furniture, an item or a divider is dragged where it goes',()=>{for(const s of ['wardrobe','kitchen','item','divider'])assert.ok(!contextualActions(s).some(([key])=>key==='move'),s);});
test('a fitting has no More of its own: what it stores is on its bar',()=>{assert.deepEqual(itemMoreActions,[]);assert.ok(contextualActions('item').some(([key,label])=>key==='stores'&&label==='Stores'));});
const {studioMoreActions,fieldActions}=require('../src/domain/wardrobe/contextual-actions.js');
test('a selected wall offers Add, Size, Paint and Split on its bar, Remove on the bin; every room part its own tools',()=>{
 assert.deepEqual(contextualActions('wall').map(([key])=>key),['new','wall-size','wall-paint','split','undo','redo']);
 assert.equal(contextualActions('wall')[0][1],'Add');
 assert.deepEqual(contextualActions('studio').map(([key])=>key),['new','room-size','room-paint','undo','redo']);
 assert.deepEqual(contextualActions('opening').map(([key])=>key),['opening-size','duplicate','undo','redo']);
 assert.deepEqual(contextualActions('door').map(([key])=>key),['opening-size','door-opens','duplicate','undo','redo']);
 assert.deepEqual(contextualActions('stairs').map(([key])=>key),['ceiling-size','flip','undo','redo']);
 assert.deepEqual(contextualActions('slope').map(([key])=>key),['ceiling-size','slope-wall','undo','redo']);
 assert.deepEqual(['wall','opening','door','ceiling','stairs','slope'].map(s=>removeTool(s)[0]),Array(6).fill('remove'),'each is removed by the bin beside its name');
 // A ceiling's drawing and dimensions share Size.
 assert.deepEqual(contextualActions('ceiling').map(([key])=>key),['ceiling-size','duplicate','undo','redo']);
 assert.ok(fieldActions.every(key=>['studio','wall','opening','ceiling','leaf','item'].some(s=>[...contextualActions(s),...overflowActions(s)].some(([k])=>k===key))));
});

test('every editable selection has exactly one Size entry and no separate Shape entry',()=>{
 for(const selection of ['wardrobe','kitchen','installation','fixture','item','divider','wall','ceiling','opening','room-fixture']) {
  const actions=contextualActions(selection,selection==='room-fixture'?toilet:undefined);
  assert.equal(actions.filter(([,label])=>label==='Size').length,1,selection);
  assert.ok(!actions.some(([,label])=>label==='Shape'),selection);
 }
});
test('a chosen door shows how many doors its opening has first, then its side, Open and Style; what does not fit a phone leads More',()=>{
 const {MAX_LEAVES}=require('../src/domain/wardrobe/front-styles');
 const counts=Array.from({length:MAX_LEAVES},(_,n)=>'leaves-'+(n+1));
 assert.deepEqual(contextualActions('leaf').slice(0,MAX_LEAVES).map(([,label])=>label),['1 door','2 doors']);
 assert.deepEqual(contextualActions('leaf').map(([key])=>key),[...counts,'leaf-hinge','leaf-open','leaf-front','leaf-material','leaf-facts','undo','redo']);
 assert.deepEqual(contextualActions('leaf',undefined,true).map(([key])=>key),[...counts,'leaf-hinge','leaf-open','leaf-front','more','undo','redo']);
 assert.deepEqual(overflowActions('leaf',undefined,true).map(([key])=>key),['leaf-material','leaf-facts'],'in order');
 assert.equal(contextualActions('leaf').find(([key])=>key==='leaf-front')[1],'Style');
 assert.equal(removeTool('leaf')[0],'leaf-remove','a door is taken off by the bin');
 assert.equal(hasOwnMore('leaf'),false,'a door\'s More holds only what did not fit');
 assert.ok(fieldActions.includes('leaf-facts'),'Details opens the door\'s facts in the toolbar\'s own popover');
});
test('placing a board has no tools: its own row holds Cancel, Middle and Place',()=>{
 assert.deepEqual(contextualActions('placing'),[],'nothing to undo while a board is being placed');
 assert.equal(removeTool('placing'),undefined);
});

test('Studio pieces expose exactly the tools their capabilities support',()=>{
 const bed=furnishingPiece(PLATFORM_STUDIO, {id:'p1',kind:'bed'}).capabilities;
 const armchair=furnishingPiece(PLATFORM_STUDIO, {id:'p2',kind:'armchair'}).capabilities;
 const keys=actions=>actions.map(([key])=>key);
 assert.deepEqual(keys(contextualActions('room-furnishing',bed)),['furnishing-type','fixture-size','fixture-finish','turn','duplicate','undo','redo']);
 assert.deepEqual(keys(contextualActions('room-furnishing',armchair)),['fixture-size','fixture-finish','turn','duplicate','undo','redo']);
 assert.deepEqual(keys(contextualActions('room-fixture',toilet)),['fixture-type','fixture-size','fixture-finish','duplicate','undo','redo']);
 assert.deepEqual(keys(contextualActions('room-furnishing',{...armchair,duplicable:false})),['fixture-size','fixture-finish','turn','undo','redo']);
});
test('the same finish tool has one name for every selection and view',()=>{
 const {makeViewActions}=require('../src/domain/wardrobe/contextual-actions.js');
 for(const [selection,key] of [['wardrobe','fronts'],['kitchen','fronts'],['leaf','leaf-material'],['item','drawer-material'],['room-fixture','fixture-finish']]){
  const can=selection==='room-fixture'?toilet:undefined;
  assert.equal([...contextualActions(selection,can),...overflowActions(selection,can),...(furnitureMoreFor(selection)??[])].find(a=>a[0]===key)?.[1],'Finish');
 }
 assert.equal(makeViewActions.find(a=>a[0]==='look-material')[1],'Finish');
});

test('nothing selected: an empty room adds furniture, a kitchen is one item, other furniture is all furniture; several picked pieces have their own bar',()=>{
 const keys=actions=>actions.map(([key])=>key);
 assert.deepEqual(keys(contextualActions('none')),['add','more','undo','redo']);
 assert.deepEqual(keys(contextualActions('all')),['add','all-finish','all-doors','all-quality','drawings','more','undo','redo']);
 assert.deepEqual(keys(contextualActions('run')),['add','all-finish','all-doors','all-quality','drawings','more','undo','redo']);
 assert.deepEqual(keys(contextualActions('several')),['line-up','several-duplicate','all-finish','all-doors','all-quality','all-user','undo','redo']);
 assert.deepEqual(['all','run','several'].map(s=>keys(moreActionsFor(s))),[['share'],['share'],[]]);
 for(const s of ['none','all','run','several','studio','make'])assert.equal(removeTool(s),undefined,s+' is not a thing to take away');
 assert.deepEqual(keys(TOOL_ACTIONS),['measure','copy-finish','select-several'],'the tools More offers whatever is selected');
});
test('no selection shows more than its bar holds (five tools on a phone, eight on a wide bar) beside More, Undo and Redo; the rest lead More in priority order',()=>{
 const {FURNITURE}=require('../src/domain/furniture/furniture');
 const chrome=['more','undo','redo'];
 assert.equal(MAX_BAR_TOOLS,5);
 assert.equal(MAX_WIDE_BAR_TOOLS,8);
 for(const selection of [...FURNITURE.map(m=>m.key),'leaf','item','divider','shelf','none','all','run','several','studio','installation','fixture','wall','opening','ceiling'])for(const compact of [false,true]){
  const most=compact?MAX_BAR_TOOLS:MAX_WIDE_BAR_TOOLS;
  const bar=contextualActions(selection,undefined,compact).map(([key])=>key).filter(key=>!chrome.includes(key)),over=overflowActions(selection,undefined,compact).map(([key])=>key);
  assert.ok(bar.length<=most,selection+': '+bar.join(','));
  assert.ok(!over.length||bar.length===most,selection+': a tool is in More only when the bar is full');
  assert.ok(!over.length||contextualActions(selection,undefined,compact).some(([key])=>key==='more'),selection+': More is there for what did not fit');
  assert.ok(!over.some(key=>bar.includes(key)),selection+': a tool is on the bar or in More, never both');
 }
});
