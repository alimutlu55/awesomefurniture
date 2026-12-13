const {test}=require('node:test');
const assert=require('node:assert/strict');
const {contextualActions,overflowActions,hasOwnMore,MAX_BAR_TOOLS,wardrobeMoreActions,itemMoreActions,furnitureMoreActions,furnitureMenus,furnitureMoreFor,roomPieceMoreActions}=require('../src/domain/wardrobe/contextual-actions.js');
const {fixturePiece,furnishingPiece}=require('../src/domain/pieces/pieces');
const toilet=fixturePiece({id:'f1',kind:'toilet',type:'wall-hung'}).capabilities;
// Auto design and Sketch (redrawing from the front) are available for wardrobes, but not kitchen cabinets.
const FURNITURE_TOOLS=['add-item','resize','make','drawings','more'];
for(const [selection,expected] of [['none',['add','more']],['studio',['new']],['room-fixture',['fixture-type','fixture-size','fixture-finish','more']],['wardrobe',['auto','add-item','resize','make','drawings','more']],['kitchen',FURNITURE_TOOLS],['item',['open-drawer','resize','drawer-material','duplicate','remove','more']],['divider',['resize','duplicate','remove']]]) {
 test(selection+' exposes its editing commands with persistent history',()=>assert.deepEqual(contextualActions(selection,selection==='room-fixture'?toilet:undefined).map(([key])=>key),[...expected,'undo','redo']));
}
test('a wide wardrobe has Sketch first in More; a compact one shows it and puts Auto design first in More',()=>{
 assert.deepEqual(overflowActions('wardrobe').map(([key])=>key),['sketch']);
 assert.deepEqual(contextualActions('wardrobe',undefined,true).map(([key])=>key),['add-item','resize','make','drawings','sketch','more','undo','redo']);
 assert.deepEqual(overflowActions('wardrobe',undefined,true),[]);
 assert.deepEqual(furnitureMoreFor('wardrobe',true),[['auto','Auto design'],...wardrobeMoreActions]);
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
test('every kind of furniture has Open / close, Finish and Doors & handles in More alongside duplicate, reset and remove',()=>{
 for(const [kind,more] of Object.entries(furnitureMoreActions))assert.deepEqual(more.map(([key])=>key),['open-fronts','fronts','handles','duplicate','reset','remove'],kind);
 assert.deepEqual(wardrobeMoreActions,furnitureMoreActions.wardrobe);
});
test('no toolbar offers Move: furniture, an item or a divider is dragged where it goes',()=>{for(const s of ['wardrobe','kitchen','item','divider'])assert.ok(!contextualActions(s).some(([key])=>key==='move'),s);});
test('item More exposes its storage purpose only (Open drawer is promoted to primary bar)',()=>assert.deepEqual(itemMoreActions,[['stores','Stores']]));
const {wallMoreActions,studioMoreActions,fieldActions}=require('../src/domain/wardrobe/contextual-actions.js');
test('a selected wall offers Add to wall, Size, Paint directly with Split and Remove in More',()=>{
 assert.deepEqual(contextualActions('wall').map(([key])=>key),['new','wall-size','wall-paint','more','undo','redo']);
 assert.equal(contextualActions('wall')[0][1],'Add to wall');
 assert.deepEqual(wallMoreActions.map(([key])=>key),['split','remove']);
 assert.deepEqual(contextualActions('opening').map(([key])=>key),['opening-size','remove','undo','redo']);
 // A ceiling's drawing and dimensions share Size.
 assert.deepEqual(contextualActions('ceiling').map(([key])=>key),['ceiling-size','flip','remove','undo','redo']);
 assert.ok(fieldActions.every(key=>['studio','wall','opening','ceiling','leaf'].some(s=>[...contextualActions(s),...overflowActions(s)].some(([k])=>k===key))||wallMoreActions.some(([k])=>k===key)));
});

test('every editable selection has exactly one Size entry and no separate Shape entry',()=>{
 for(const selection of ['wardrobe','kitchen','installation','fixture','item','divider','wall','ceiling','opening','room-fixture']) {
  const actions=contextualActions(selection,selection==='room-fixture'?toilet:undefined);
  assert.equal(actions.filter(([,label])=>label==='Size').length,1,selection);
  assert.ok(!actions.some(([,label])=>label==='Shape'),selection);
 }
});
test('a chosen door leaf offers its own Open, Hinge side, Style, Handle, Finish, Doors and Details; Doors lists one to MAX_LEAVES, Separate and Take door off',()=>{
 const {leafCountActions}=require('../src/domain/wardrobe/contextual-actions.js');
 const {MAX_LEAVES}=require('../src/domain/wardrobe/front-styles');
 assert.deepEqual(contextualActions('leaf').map(([key])=>key),['leaf-open','leaf-type','leaf-hinge','leaf-style','leaf-handle','more','undo','redo']);
 assert.deepEqual(overflowActions('leaf').map(([key])=>key),['leaf-material','leaf-leaves','leaf-facts','leaf-remove'],'what does not fit the bar leads More, in order');
 assert.equal(hasOwnMore('leaf'),false,'a door\'s More holds only what did not fit');
 assert.ok(fieldActions.includes('leaf-facts'),'Details opens the door\'s facts in the toolbar\'s own popover');
 assert.deepEqual(leafCountActions.map(([key])=>key),[...Array.from({length:MAX_LEAVES},(_,n)=>'leaves-'+(n+1)),
  'leaf-separate','leaves-0']);
 assert.deepEqual(leafCountActions.slice(0,MAX_LEAVES).map(([,label])=>label),['1 door','2 doors']);
 assert.equal(leafCountActions.at(-1)[1],'Take door off');
});

test('Studio pieces expose exactly the tools their capabilities support',()=>{
 const bed=furnishingPiece({id:'p1',kind:'bed'}).capabilities;
 const armchair=furnishingPiece({id:'p2',kind:'armchair'}).capabilities;
 const keys=actions=>actions.map(([key])=>key);
 assert.deepEqual(keys(contextualActions('room-furnishing',bed)),['furnishing-type','fixture-size','fixture-finish','more','undo','redo']);
 assert.deepEqual(keys(contextualActions('room-furnishing',armchair)),['fixture-size','fixture-finish','more','undo','redo']);
 assert.deepEqual(keys(roomPieceMoreActions(bed)),['turn','duplicate','remove']);
 assert.deepEqual(keys(roomPieceMoreActions(toilet)),['duplicate','remove']);
 assert.deepEqual(keys(roomPieceMoreActions({...armchair,duplicable:false})),['turn','remove']);
});
test('the same finish tool has one name for every selection and view',()=>{
 const {makeViewActions}=require('../src/domain/wardrobe/contextual-actions.js');
 for(const [selection,key] of [['wardrobe','fronts'],['kitchen','fronts'],['leaf','leaf-material'],['item','drawer-material'],['room-fixture','fixture-finish']]){
  const can=selection==='room-fixture'?toilet:undefined;
  assert.equal([...contextualActions(selection,can),...overflowActions(selection,can),...(furnitureMoreFor(selection)??[])].find(a=>a[0]===key)?.[1],'Finish');
 }
 assert.equal(makeViewActions.find(a=>a[0]==='look-material')[1],'Finish');
});

test('no selection shows more than MAX_BAR_TOOLS beside More, Undo and Redo; the rest lead More in priority order',()=>{
 const {FURNITURE}=require('../src/domain/furniture/furniture');
 const chrome=['more','undo','redo'];
 assert.equal(MAX_BAR_TOOLS,5);
 for(const selection of [...FURNITURE.map(m=>m.key),'leaf','item','divider','shelf','none','studio','installation','fixture','wall','opening','ceiling'])for(const compact of [false,true]){
  const bar=contextualActions(selection,undefined,compact).map(([key])=>key).filter(key=>!chrome.includes(key)),over=overflowActions(selection,undefined,compact).map(([key])=>key);
  assert.ok(bar.length<=MAX_BAR_TOOLS,selection+': '+bar.join(','));
  assert.ok(!over.length||bar.length===MAX_BAR_TOOLS,selection+': a tool is in More only when the bar is full');
  assert.ok(!over.length||contextualActions(selection,undefined,compact).some(([key])=>key==='more'),selection+': More is there for what did not fit');
  assert.ok(!over.some(key=>bar.includes(key)),selection+': a tool is on the bar or in More, never both');
 }
});
