require('./helpers/install-platform.cjs');
const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const {designFixture}=require('./helpers/editor-fixture.cjs');
const {FITTINGS,fitting}=require('../src/domain/wardrobe/fittings.ts');
const {edgeStopText}=require('../src/domain/geometry/wardrobe-rules/edge-resize.ts');

/** One bay, 100 cm wide inside, its interior 200 cm tall unless `design` says otherwise. */
function bay(items,design={}){
 const c=vm.createContext({S:{w:104,h:220,n:1,wt:[100],secs:[items],d:60,doors:'none',open:true,sel:0,item:0,dividers:[],profile:{longDrop:160},proposal:null,...design},update(){},hist:[],redoH:[],G:{}});
 designFixture(c);
 return c;
}
const near=(a,b,what)=>assert.ok(Math.abs(a-b)<1e-6,`${what}: ${a} is not ${b}`);
/** Move one edge of fitting `index` by `delta` cm, as a drag, the keys and a typed size all do. */
function moveEdge(c,index,edge,delta){
 const it=c.S.secs[0][index],g=c.itemGeom(0,index),layout=c.resizeObstacles(0);
 const target=c.itemEdgeSize(g,edge,delta,layout,index,c.itemMinW(it),c.effectiveMin(it.k),c.effectiveMax(it.k));
 const applied=c.applyItemEdgeSize({edge,g,section:0,index,original:c.S.secs[0],layout},target);
 return {target,applied};
}
/** Where each fitting stands: [bottom, top] above the base board. */
const spans=c=>c.computeLayout(0).map(q=>[Math.round(q.relY0*1000)/1000,Math.round(q.relY1*1000)/1000]);

test('a drawer under a shelf space grows into it: the edge between them moves, the space above gives way',()=>{
 const c=bay([{k:'drawer',h:22},{k:'shelf',h:30}]);
 const {target,applied}=moveEdge(c,0,'top',6);
 assert.equal(applied,true);
 assert.deepEqual(spans(c),[[0,28],[28,52]],'the drawer is 6 cm taller, the space above 6 cm lower, its top where it was');
 assert.equal(target.stop,undefined,'nothing stopped it');
});

test('what is above gives way down to its own least height, and the stop says which fitting and how much',()=>{
 const c=bay([{k:'shelf',h:22},{k:'drawer',h:30}]);
 const {target}=moveEdge(c,0,'top',100);
 assert.deepEqual(spans(c),[[0,37],[37,52]],'the drawer above keeps its least 15 cm');
 assert.deepEqual(target.stop,{why:'neighbour',index:1,limit:15});
 assert.match(edgeStopText(target.stop,'Shelf','Drawer'),/Drawer.*15 cm/);
});

test('a drawer under a shelf space stops at the most height set for it, and the stop says so',()=>{
 const c=bay([{k:'drawer',h:22},{k:'shelf',h:30}]);
 const {target}=moveEdge(c,0,'top',1000);
 assert.equal(c.S.secs[0][0].h,c.effectiveMax('drawer'),'the drawer is as tall as the piece allows a drawer');
 assert.equal(c.effectiveMax('drawer'),fitting('drawer').max,'which is the platform\'s where the piece sets none');
 assert.deepEqual(target.stop,{why:'most',limit:fitting('drawer').max});
 assert.match(edgeStopText(target.stop,'Drawer'),new RegExp('Drawer: '+fitting('drawer').max+' cm at most'));
 assert.deepEqual(spans(c)[1],[c.effectiveMax('drawer'),52],'the space above gave only what the drawer could take');
});

// The rule the whole editor stands on: the heights set for a piece (its business's, else the platform's) bind every
// way a fitting is sized. An edge, a typed size, a fitting that gives way and one that follows all stay inside them.
test('no edge, typed size or neighbour takes a fitting past the heights set for the piece',()=>{
 const kinds=FITTINGS.filter(f=>f.menu&&!f.kitchen&&!f.traits.includes('appliance'));
 assert.ok(kinds.length>5);
 for(const def of kinds) for(const own of [false,true]){
  // The piece's own heights, a little inside the platform's, or none.
  const set=own?{min:def.min*10+10,max:def.max*10-10}:null,least=set?set.min/10:def.min,most=set?set.max/10:def.max;
  const design={h:300,...(set?{construction:{fittingHeightsMm:{[def.key]:set}}}:{})},what=def.key+(own?' (the piece\'s own heights)':'');
  let c=bay([{k:def.key,h:def.height}],design);
  const start=Math.min(Math.max(def.height,c.effectiveMin(def.key)),most);
  c=bay([{k:def.key,h:start}],design);
  assert.equal(c.effectiveMax(def.key),most,what+': the piece reads its heights');
  // Its own top edge, dragged as far as it goes, up and down.
  let r=moveEdge(c,0,'top',1000);
  assert.equal(c.S.secs[0][0].h,most,what+' stops at its most');
  assert.deepEqual(r.target.stop,{why:'most',limit:most});
  // Its least is the set one, or more where a rule asks more (a long garment's drop under the rail).
  const low=c.effectiveMin(def.key);
  assert.ok(low>=least,what+': a rule only ever asks more than the set least');
  r=moveEdge(c,0,'top',-1000);
  assert.equal(c.S.secs[0][0].h,low,what+' stops at its least');
  assert.deepEqual(r.target.stop,{why:'least',limit:low});
  // A typed height.
  c.S.item=0;c.setItemH(9999);
  assert.equal(c.S.secs[0][0].h,most,what+': a typed height stops at its most');
  c.setItemH(.1);
  assert.equal(c.S.secs[0][0].h,low,what+': and at its least');
  // A fitting under it grows into it: it gives way no lower than its least.
  c=bay([{k:'void',h:20},{k:def.key,h:start}],design);
  moveEdge(c,0,'top',1000);
  assert.ok(c.S.secs[0][1].h>=least-1e-9,what+' gives way no lower than its least: '+c.S.secs[0][1].h);
  // The edge under it goes down: it follows no taller than its most.
  c=bay([{k:'void',h:150},{k:def.key,h:start}],design);
  moveEdge(c,0,'top',-1000);
  assert.ok(c.S.secs[0][1].h<=most+1e-9,what+' follows no taller than its most: '+c.S.secs[0][1].h);
  // The same from above, by a bottom edge.
  c=bay([{k:def.key,h:start},{k:'void',h:150}],design);
  moveEdge(c,1,'bottom',1000);
  assert.ok(c.S.secs[0][0].h<=most+1e-9,what+' follows a bottom edge no taller than its most: '+c.S.secs[0][0].h);
  moveEdge(c,1,'bottom',-1000);
  assert.ok(c.S.secs[0][0].h>=least-1e-9,what+' gives way to a bottom edge no lower than its least: '+c.S.secs[0][0].h);
 }
});

test('the edge between two fittings moves both ways: dragging it back gives the space back',()=>{
 const c=bay([{k:'drawer',h:22},{k:'shelf',h:30},{k:'short',h:100}]);
 moveEdge(c,0,'top',6);
 assert.deepEqual(spans(c),[[0,28],[28,52],[52,152]]);
 moveEdge(c,0,'top',-6);
 assert.deepEqual(spans(c),[[0,22],[22,52],[52,152]],'the space above follows the edge down: no gap, no second board');
 moveEdge(c,0,'top',-4);
 assert.deepEqual(spans(c),[[0,18],[18,52],[52,152]]);
});

test('a bottom edge moves the fitting under it the same way',()=>{
 const c=bay([{k:'drawer',h:22},{k:'shelf',h:30}]);
 moveEdge(c,1,'bottom',-5);
 assert.deepEqual(spans(c),[[0,17],[17,52]],'the drawer gives way from its top');
 const {target}=moveEdge(c,1,'bottom',-100);
 assert.deepEqual(spans(c),[[0,15],[15,52]]);
 assert.deepEqual(target.stop,{why:'neighbour',index:0,limit:15});
 moveEdge(c,1,'bottom',7);
 assert.deepEqual(spans(c),[[0,22],[22,52]],'and follows it back up');
});

test('a gap is used first, a board never moves, and a fitting beside the one that follows holds it',()=>{
 // A gap of 10 cm over the shelf space: it is used before the drawer above gives way.
 let c=bay([{k:'shelf',h:22,y:0},{k:'drawer',h:30,y:32}]);
 moveEdge(c,0,'top',8);
 assert.deepEqual(spans(c),[[0,30],[32,62]]);
 moveEdge(c,0,'top',6);
 assert.deepEqual(spans(c),[[0,36],[36,62]]);
 // A shelf board is fixed: the space stops under it and the stop says so.
 c=bay([{k:'shelf',h:22,y:0}],{dividers:[{i:0,orientation:'horizontal',x0:0,x1:100,y:30.9}]});
 const board=c.resizeObstacles(0).at(-1),{target}=moveEdge(c,0,'top',100);
 near(c.itemGeom(0,0).y1,board.y0,'the shelf space stops at the board');
 assert.deepEqual(target.stop,{why:'board'});
 // Two fittings side by side under one: lowering one of them cannot pull the one above through the other.
 c=bay([{k:'drawer',h:22,w:50,x:0,y:0},{k:'drawer',h:22,w:50,x:50,y:0},{k:'shelf',h:30,y:22}]);
 moveEdge(c,0,'top',-5);
 assert.deepEqual(spans(c),[[0,17],[0,22],[22,52]],'the space above rests on the other drawer and stays');
});

test('a typed height and the keys go through the same rule',()=>{
 const c=bay([{k:'drawer',h:22},{k:'shelf',h:30}]);
 c.S.item=0;
 c.setItemH(27);
 assert.deepEqual(spans(c),[[0,27],[27,52]]);
});
