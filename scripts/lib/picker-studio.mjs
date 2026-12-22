import { platformStudio } from '../../src/domain/catalog/studio-context';
import { bookRun } from '../../src/presentation/viewport/book-run';
import { shelfPossession } from '../../src/domain/wardrobe/possessions';
// Small products and architectural cutaways for the Add sheet, in the furniture studio.
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { productStudio } from '../../src/presentation/viewport/product-studio';
import { oakMaps, preloadOakTextures } from '../../src/presentation/viewport/wood-textures';
import { furnishingModelOf, veneerUv } from '../../src/presentation/viewport/furnishing-views';
import { modelOf } from '../../src/presentation/viewport/fixture-views';
import { FIXTURES } from '../../src/domain/studio/fixtures/fixture-kinds';
import { FURNISHINGS } from '../../src/domain/studio/furnishings/furnishing-kinds';
import { STUDIO_TEMPLATES, createStudio } from '../../src/domain/studio/studio-templates';
import { wallLine } from '../../src/domain/studio/studio';
import { shoe } from '../../src/presentation/viewport/fabric';
import { createHandbagRenderer } from '../../src/presentation/viewport/handbag-renderer';
import { createGarmentRenderer } from '../../src/presentation/viewport/garment-renderer';
import { wasteBins3d } from '../../src/presentation/viewport/waste-bins-3d';
import { nearestSet } from '../../src/domain/wardrobe/fitting-sets';
import { createTrouserRenderer } from '../../src/presentation/viewport/trouser-renderer';

const renderer = new T.WebGLRenderer();
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFShadowMap;
const canvas = document.createElement('canvas');
canvas.width = 360;
canvas.height = 270;
preloadOakTextures(document);
const mat = (hex, options = {}) => new T.MeshStandardMaterial({ color: new T.Color(hex).convertSRGBToLinear(), ...options });
const wood = mat('#e6c690', {...oakMaps(document,'veneer'),normalScale:new T.Vector2(.4,.4)});
const white = mat('#f4f1ed'), stone = mat('#b8aca0'), dark = mat('#433a34');
const metal = mat('#95887a',{metalness:.28,roughness:.36}), fabric = mat('#84918a');
// Soft window reflection for the glass in the static product studio.
const reflection = document.createElement('canvas');
reflection.width = reflection.height = 256;
const ctx = reflection.getContext('2d');
const gradient = ctx.createLinearGradient(0,0,256,256);
for (const [stop,colour] of [[0,'#a4b2b9'],[.32,'#d7e1e4'],[.33,'#f6fafb'],[.46,'#e7edef'],[.47,'#c7d2d7'],[.8,'#abb8c0'],[1,'#e6e2dc']])
  gradient.addColorStop(stop,colour);
ctx.fillStyle = gradient;
ctx.fillRect(0,0,256,256);
const glass = new T.MeshStandardMaterial({map:new T.CanvasTexture(reflection),roughness:.18});
const group = new T.Group();
function add(mesh,x,y,z) {
  mesh.position.set(x,y,z);
  group.add(mesh);
  return mesh;
}
function box(material,w,h,d,x,y,z,r=.35) {
  return add(new T.Mesh(new RoundedBoxGeometry(w,h,d,2,Math.min(r,w/2,h/2,d/2)),material),x,y,z);
}
function rod(material,r,length,x,y,z,axis='x') {
  const part = add(new T.Mesh(new T.CylinderGeometry(r,r,length,32),material),x,y,z);
  if (axis==='x') part.rotation.z=Math.PI/2;
  if (axis==='z') part.rotation.x=Math.PI/2;
  return part;
}
const pair = [-1,1];
function fitting(k) {
  if(k==='wine') {
    // Integrated under-counter cooler shown open so the shallow bottle racks read at card size.
    const lining=mat('#373837'), glass=mat('#36433a',{roughness:.22}), foil=mat('#944c3d');
    box(lining,56,80,48,0,42,-2);
    for(const side of pair) box(white,2,82,55,side*29,41,0);
    box(white,56,2,55,0,81,0);
    box(dark,56,7,5,0,3.5,24);
    for(let i=0;i<4;i++) box(metal,50,.28,.5,0,1.5+i*1.25,26.6);
    box(metal,55,5,3,0,77,25);
    for(const x of [-4,0,4]) box(lining,2,1.5,.4,x,77,26.6);
    for(let row=0;row<5;row++) {
      const y=9+row*13;
      box(wood,54,1.7,6,0,y,24);
      for(let j=0;j<6;j++) {
        const x=(j-2.5)*8.6;
        rod(glass,3.6,18,x,y+4.6,16,'z');
        rod((j+row)%3===0?foil:dark,1.65,4,x,y+4.6,27,'z');
      }
    }
    const panel=box(white,59,80,2,-29,41,29);
    const pivot=add(new T.Group(),-29,41,29);
    pivot.add(panel);
    panel.position.set(29.5,0,0);
    const pull=rod(dark,.8,25,0,0,0,'y');
    pivot.add(pull);
    pull.position.set(54,20,3);
    pivot.rotation.y=-1.52;
    return;
  }
  if(k==='bins') {
    // The set of a 60 cm cabinet as the editor draws it, pulled out of its cabinet: its frame and bins, the lid left behind.
    const {set}=nearestSet('bins',56.4), slide=wasteBins3d(group,(w,h,d,x,y,z,m,on=group)=>{
      const part=new T.Mesh(new T.BoxGeometry(w,h,d),m);
      part.position.set(x,y,z);
      on.add(part);
      return part;
    },set,{cx:0,sw:56.4,floor:0,d:set.depthMm/10},{steel:metal,plastic:mat});
    for(const part of [...group.children]) if(part!==slide) group.remove(part);
    return;
  }
  if(k==='books') {
    const {unit,pitch}=shelfPossession(k).holder;
    box(wood,66,3,33,0,1.5,0);
    for(let i=0;i<3;i++) bookRun(unit.width,unit.height,unit.depth,i,(colour,w,h,d,x,y,z)=>
      box(mat(colour),w,h,d,x+(i-1)*pitch,y+3,z+2,.13));
    return;
  }
  if (k==='divider') return box(wood,2,72,48,0,36,0);
  if (k==='cable-hole') {
    // A top's back corner with the grommet in it, a lamp's cable coming up through it.
    box(wood,66,4,41,0,2,0);
    add(new T.Mesh(new T.TorusGeometry(6,1.3,16,48),dark),6,4.2,-5).rotation.x=Math.PI/2;
    rod(mat('#171412'),5.6,.5,6,4.1,-5,'y');
    const path=new T.CatmullRomCurve3([[6,-1,-5],[6.4,7,-5],[9,15,-4],[16,20,-1],[21,27,1],[19,37,0]].map(p=>new T.Vector3(...p)));
    add(new T.Mesh(new T.TubeGeometry(path,60,1.15,12),dark),0,0,0);
    return;
  }
  if (k==='knee-space') {
    // A desk: drawers either side, the section between them open to the floor.
    box(wood,140,3,58,0,73.5,0);
    for(const s of pair) {
      box(wood,38,72,54,s*50,36,-1);
      for(let i=0;i<3;i++) {
        box(wood,37,22.6,2,s*50,12.2+i*23.6,27.5);
        rod(dark,.9,14,s*50,16+i*23.6,30);
      }
    }
    box(wood,62,46,2,0,49,-20);
    return;
  }
  if (k==='cover') return box(wood,18,80,2,0,40,0);
  if (k==='flap') {
    box(wood,65,33,2,0,38,12).rotation.x=-.96;
    for (const i of pair) box(metal,2,32,2,i*30,20,1).rotation.x=.4;
    return;
  }
  if (k==='drawer'||k==='sdrawer') {
    const h=k==='drawer'?21:11;
    box(wood,64,h,2,0,h/2,23);
    box(wood,60,2,44,0,1,0);
    box(wood,60,h-3,2,0,(h-3)/2,-21);
    for(const i of pair) {
      box(wood,2,h-3,42,i*29,(h-3)/2,1);
      rod(metal,.55,3,i*9,h*.66,25,'z');
      box(metal,1,3,41,i*30.5,4,0);
    }
    rod(dark,.68,23,0,h*.66,27);
    if(k==='sdrawer') {
      for(const x of [-14,0,14]) box(wood,1,8,42,x,4,0);
      box(wood,56,8,1,0,4,0);
    }
    return;
  }
  if(k==='basket'||k==='shoepull') {
    const h=k==='basket'?18:7;
    for(let i=-30;i<=30;i+=3) {
      rod(metal,.32,40,i,.4,0,'z');
      for(const s of pair) rod(metal,.32,h,i,h/2,s*20,'y');
    }
    for(const s of pair) {
      for(let z=-20;z<=20;z+=4) rod(metal,.32,h,s*30,h/2,z,'y');
      for(const y of [1,h/2,h]) {
        rod(dark,.45,60,0,y,s*20);
        rod(dark,.45,40,s*30,y,0,'z');
      }
    }
    if(k==='basket') return;
  } else if(k==='short'||k==='long'||k==='lift') {
    const h=k==='long'?140:88;
    rod(metal,1.4,86,0,h,0);
    if(k==='lift') {
      for(const i of pair) box(dark,4,h,4,i*41,h/2,0);
      rod(dark,1,70,0,h-35,0,'y');
      rod(dark,2,18,0,h-70,0);
    } else {
      const {garment}=createGarmentRenderer({renderState:{Gr:group}});
      ['#f5eddf','#75818a','#c7aa91','#414244','#adb3a7'].forEach((c,i)=>garment(i*13-26,h-3,0,h-4,50,c,false,k==='long'?'coat':'shirt'));
    }
    return;
  } else if(k==='pants') {
    createTrouserRenderer(platformStudio(), document).trouserPullOut(group,0,72,0,65,48,66,6);
    return;
  } else {
    box(wood,66,3,41,0,1.5,0);
  }
  if(k==='shoe'||k==='shoepull') {
    for(const x of [-21,-9,9,21]) add(shoe(11,13,31,x>0?dark:stone,white),x,3,0);
  }
  for(const s of pair) {
    if(k==='seasonal') {
      box(stone,29,23,35,s*15.5,15,0,1);
      box(white,30,3,36,s*15.5,26,0);
      box(dark,8,2,1,s*15.5,17,17.5);
    }
    if(k==='handbags') createHandbagRenderer().handbag(group,s*15,3,0,28,23,14,s>0?'#543932':'#b38760');
    if(k==='folded') [fabric,white,stone,dark].forEach((m,i)=>box(m,28,5,34,s*15,5.5+5*i,0,2.4));
  }
}

const fittings='drawer sdrawer shelf divider cable-hole knee-space folded seasonal basket bins shoe shoepull handbags books wine short long lift pants cover flap'.split(' ');
const parts='wall door window archway water gas radiator duct socket switch stairs landing slope box boxing stepped pillar'.split(' ');
export const keys=[...fittings,...parts,...FIXTURES.map(f=>f.key),...FURNISHINGS.map(f=>f.key),'plan-none',...STUDIO_TEMPLATES.map(t=>'plan-'+t.id)];
export function render(k) {
  group.clear();
  const fixture=FIXTURES.find(f=>f.key===k);
  const furnishing=FURNISHINGS.find(f=>f.key===k);
  if(fittings.includes(k)) fitting(k);
  else if(furnishing) {
    const size=furnishing.types.find(t=>t.id==='double')?.size ?? furnishing.types[0].size;
    for(const p of furnishingModelOf(k)(size,{wood,linen:white,metal,fabric})) box(p.material,...p.size,...p.at,p.round);
  } else if(fixture) {
    const first=fixture.types[0];
    const f=k==='basin'?{type:'vanity',width:70,height:85,depth:48}:k==='toilet'?{type:'close-coupled',width:38,height:43,depth:67}:{type:first.id,...first.size};
    for(const p of modelOf(k)({...f,kind:k},{ceramic:white,metal,front:wood,mirror:glass})) add(new T.Mesh(p.geometry,p.material),...p.at??[0,0,0]);
  } else if(k.startsWith('plan-')) plan(k.slice(5));
  else architecture(k);
  // The studio accepts single materials. Use the base fabric for tiny garment trim.
  group.traverse(o=>{
    if(Array.isArray(o.material)) o.material=o.material[0];
    if(o.material===wood) veneerUv(o.geometry);
  });
  const bounds=new T.Box3().setFromObject(group);
  for(const child of group.children) child.position.y+=(k==='coat-hooks'||k==='mirror'?50:0)-bounds.min.y;
  const angle=k==='plan-none'?.38:k.startsWith('plan-')?1.06:['dining-table','cable-hole','shelf','drawer','sdrawer','basket','bins','shoepull','rug'].includes(k)?.55:.22;
  const studio=productStudio(renderer,null,group,canvas,angle);
  studio.setView('angle');
  for(let i=0;i<(k==='cable-hole'?64:12);i++) studio.sample();
  studio.dispose();
  group.traverse(o=>o.geometry?.dispose());
  return canvas.toDataURL('image/webp',.9);
}

function stairs(n) {
  for(let i=0;i<n;i++) {
    box(white,15,12,42,i*14-49,10*i+6,0);
    box(wood,15,2,43,i*14-49,10*i+13,0);
  }
  if(n<8) box(wood,43,4,43,35,54,0);
}
function architecture(k) {
  if(k==='stairs'||k==='landing') return stairs(k==='stairs'?8:5);
  if(['pillar','box','boxing','stepped','slope'].includes(k)) {
    box(stone,110,100,5,0,50,-23);
    if(k==='pillar') box(white,28,100,35,0,50,-3);
    if(k==='box') box(white,110,20,36,0,90,-3);
    if(k==='boxing') box(white,110,42,30,0,21,-5);
    if(k==='stepped') {
      box(white,60,32,36,-25,84,-3);
      box(white,50,16,36,30,92,-3);
    }
    if(k==='slope') box(white,118,7,60,0,77,8).rotation.z=.4;
    return;
  }
  if(k==='wall') return box(white,142,100,12,0,50,0);
  if(['door','window','archway'].includes(k)) {
    const win=k==='window', w=win?80:48;
    for(const s of pair) {
      box(stone,24,120,12,s*(w/2+12),60,0);
      box(white,4,104,16,s*w/2,52,0);
    }
    box(stone,w,16,12,0,112,0);
    box(white,w+4,4,16,0,104,0);
    if(win) {
      box(stone,w,36,12,0,18,0);
      box(white,w+10,4,22,0,36,2);
      box(mat('#acc3cf'),w-4,64,2,0,70,0);
      box(white,4,64,12,0,70,0);
    }
    if(k==='door') {
      box(wood,w-4,102,5,0,51,2);
      rod(dark,2,5,16,52,7,'z');
      rod(dark,1,11,12,52,10);
    }
    return;
  }
  if(k==='radiator') {
    box(stone,95,58,8,0,32,0);
    for(let i=-7;i<=7;i++) box(white,6,56,4,i*6.2,32,5,1.3);
    return;
  }
  if(k==='gas'||k==='water') {
    for(const x of k==='gas'?[0]:[-15,15]) {
      rod(metal,4,22,x,15,0,'z');
      rod(metal,4,15,x,8,8,'y');
      box(mat(k==='gas'?'#f7b719':x<0?'#ab4433':'#49779a'),14,3,5,x,21,6);
    }
    if(k==='water') rod(dark,6,13,0,6,-5,'z');
    return;
  }
  box(white,45,45,5,0,23,0,2);
  if(k==='duct') {
    box(dark,37,37,2,0,23,3);
    for(let i=-4;i<=4;i++) box(white,38,2,5,0,23+i*4,5).rotation.x=.45;
  } else if(k==='socket') {
    rod(stone,15,2,0,23,3,'z');
    for(const x of [-6,6]) rod(dark,2,2,x,23,4,'z');
    rod(metal,1.5,6,0,32,6,'z');
  } else box(white,31,31,5,0,23,5).rotation.x=.19;
}

function plan(id) {
  if(id==='none') {
    box(wood,200,190,4,0,95,0);
    for(const x of [-98,0,98]) box(wood,4,190,60,x,95,30);
    for(const y of [2,188]) box(wood,200,4,60,0,y,30);
    return;
  }
  const room=createStudio(id);
  for(const w of room.walls) {
    const {a,b,ux,uz}=wallLine(room,w);
    const length=Math.hypot(b.x-a.x,b.z-a.z);
    const segment=(start,end,h,y)=>{
      if(end>start) box(white,end-start+4,h,15,a.x+ux*(start+end)/2,y,a.z+uz*(start+end)/2).rotation.y=-Math.atan2(uz,ux);
    };
    const opening=room.openings.find(o=>o.wall===w.id);
    if(!opening) segment(0,length,85,42.5);
    else {
      const start=opening.offset-opening.width/2,end=start+opening.width;
      segment(0,start,85,42.5);
      segment(end,length,85,42.5);
      if(opening.kind==='window') segment(start,end,30,15);
    }
  }
  if(id==='under-stairs') {
    for(let i=0;i<9;i++) box(wood,32,12,85,140-i*31,12+i*13,52);
  } else box(wood,200,72,60,0,36,34);
}
