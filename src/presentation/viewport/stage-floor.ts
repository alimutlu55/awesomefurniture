import * as THREE from 'three';
import { disposeMaps, PLANK_TILE, planks } from './studio-surfaces';

type Piece = { x: number; z: number; angle: number; y?: number | undefined; state: { w: number; h: number; d: number } };

/** A single piece stands against its back wall. Runs share a wall behind
 * their rearmost corner, even when individual pieces have turned. */
export function backdrop(pieces: readonly Piece[], x: number, z: number) {
  const yaw = (pieces[0]?.angle ?? 0) * Math.PI / 180;
  const s = Math.sin(yaw), c = Math.cos(yaw);
  const boxes = pieces.map(p => {
    const a = p.angle * Math.PI / 180 - yaw, u = Math.abs(Math.cos(a)), v = Math.abs(Math.sin(a));
    const dx = p.x - x, dz = p.z - z;
    return { centre: dx*c - dz*s, half: (p.state.w*u + p.state.d*v)/2,
      back: dx*s + dz*c - (p.state.d*u + p.state.w*v)/2, y: p.y ?? 0, h: p.state.h };
  });
  const back = boxes.length ? Math.min(...boxes.map(b => b.back)) - 2 : 0;
  return { yaw, x: x + back*s, z: z + back*c, back, boxes };
}

export function createStageFloor(scene: THREE.Scene) {
  const maps = planks(), boards = maps.map;
  const surface = (r: number, g: number, b: number) => new THREE.MeshStandardMaterial({
    color: new THREE.Color(r,g,b), toneMapped: false, roughness: .92, envMapIntensity: .23,
  });
  const material = surface(.86,.81,.76);
  Object.assign(material, maps);
  material.normalScale.set(.35,.35);
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2), material);
  mesh.receiveShadow = true;
  mesh.renderOrder = -1;
  const wall = new THREE.Group(), paint = surface(.55,.52,.49), trim = surface(.86,.81,.74);
  const plane = new THREE.PlaneGeometry(1,1);
  const plaster = new THREE.Mesh(plane, paint), skirting = new THREE.Mesh(plane, trim);
  skirting.position.set(0,4,.9);
  wall.add(plaster, skirting);

  wall.traverse(o => { o.userData.backdrop = true; o.raycast = () => {}; });
  scene.add(mesh, wall);

  // Approximate a broad window's shadow in wall space. Furniture further
  // from the wall casts a wider and weaker shadow. No extra render pass.
  const rects = Array.from({length: 12}, () => new THREE.Vector4());
  const gaps = new Float32Array(rects.length);
  const count = { value: 0 };
  for (const m of [paint,trim]) m.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, { pieces: count, silhouettes: { value: rects }, gaps: { value: gaps } });
    const pos = 'varying vec2 wallPoint;\n';
    shader.vertexShader = pos + shader.vertexShader.replace('#include <project_vertex>', `
      wallPoint = vec2(position.x * length(modelMatrix[0].xyz), position.y * length(modelMatrix[1].xyz) + modelMatrix[3].y);
      #include <project_vertex>`);
    shader.fragmentShader = pos + 'uniform int pieces; uniform vec4 silhouettes[12]; uniform float gaps[12];\n'
      + shader.fragmentShader.replace('#include <aomap_fragment>', `
        #include <aomap_fragment>
        float shade = 0.;
        for (int i=0; i<12; ++i) {
          if (i>=pieces) break;
          vec4 r = silhouettes[i];
          vec2 d = wallPoint - clamp(wallPoint, r.xy, r.zw);
          float gap = gaps[i];
          shade = max(shade, .38*exp(-length(d)*.15-gap*.07)
            + .44*exp(-length(d*vec2(.8,1.3))/(23.+gap*.5)-gap*.02));
        }
        reflectedLight.directDiffuse *= 1.-shade;
        reflectedLight.indirectDiffuse *= 1.-shade*.48;
      `);
  };

  function fit(x: number, z: number, size: number, pieces: readonly Piece[] = []) {
    const extent = Math.max(4000, size * 16);
    mesh.position.set(x, -.05, z);
    mesh.scale.set(extent, 1, extent);
    boards.repeat.set(extent / PLANK_TILE.long, extent / PLANK_TILE.wide);
    boards.offset.set((x - extent / 2) / PLANK_TILE.long, (z - extent / 2) / PLANK_TILE.wide);
    const set = backdrop(pieces,x,z);
    wall.position.set(set.x,0,set.z);
    wall.rotation.y = set.yaw;
    plaster.scale.set(extent,extent,1);
    skirting.scale.set(extent,8,1);
    count.value = Math.min(rects.length,set.boxes.length);
    set.boxes.slice(0,count.value).forEach(({centre,half,y,h,back},i) => {
      rects[i]!.set(centre-half,y,centre+half,y+h);
      gaps[i] = back-set.back;
    });
    frame();
  }
  function frame() {
    wall.visible = mesh.visible && count.value > 0 && !mesh.userData.hideStage;
  }
  fit(0, 0, 300);
  return {
    mesh, fit, frame,
    dispose() {
      scene.remove(mesh,wall);
      mesh.geometry.dispose(); plane.dispose(); paint.dispose(); trim.dispose(); material.dispose(); disposeMaps(maps);
    },
  };
}
