import * as T from 'three';

/** Panels that shade a cabinet, at the most: it bounds the work at each point, even for very dense layouts. Every program has room
 * for all of them and is told how many there are, so a cabinet with another number of boards is drawn by the one there is:
 * making one holds the view up. */
const MOST_PANELS = 20;

/** Local diffuse occlusion from nearby panels. Only use thin rectangular
 * panels aligned to the studio axes. A rotated door's bounding box would
 * otherwise darken the entire space swept by the door. Units are cm. */
export function productContact(subject: T.Group, stage: T.Group | null, centre: T.Vector3, span: number) {
  const boxes: T.Box3[] = [];
  subject.updateWorldMatrix(true,true);
  const inverse = subject.matrixWorld.clone().invert();
  subject.traverse(o => {
    if (!(o instanceof T.Mesh) || !(o.material instanceof T.MeshStandardMaterial) || !o.material.userData.board || o.material.transparent) return;
    for (let parent = o.parent; parent && parent !== subject; parent = parent.parent) {
      if (parent.userData.frontMotion) return;
    }
    const local = new T.Matrix4().multiplyMatrices(inverse, o.matrixWorld);
    if (!local.elements.slice(0, 12).every(n => Math.abs(n - Math.round(n)) < .0001)) return;
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    const box = o.geometry.boundingBox.clone().applyMatrix4(local), size = box.getSize(new T.Vector3());
    if (Math.min(size.x, size.y, size.z) < 5) boxes.push(box);
  });
  const count = Math.min(boxes.length, MOST_PANELS);
  if (!count) return;
  const list = (corner: 'min' | 'max') => Array.from({ length: MOST_PANELS }, (_, i) => boxes[i]?.[corner] ?? new T.Vector3());
  const min = list('min'), max = list('max');
  const seen = new Set<T.Material>();
  const position = 'uniform mat4 studioFrame;\nvarying vec3 studioPoint;\n';
  const apply = (object: T.Object3D) => {
    if (!(object instanceof T.Mesh) || !(object.material instanceof T.MeshStandardMaterial)) return;
    const mat = object.material as T.MeshStandardMaterial;
    if (!mat.userData.board && object.parent !== stage) return;
    if (seen.has(mat)) return;
    seen.add(mat);
    const previous = mat.onBeforeCompile, key = mat.customProgramCacheKey();
    mat.customProgramCacheKey = () => key + '|studio-contact' + (mat.userData.solidFinish ? '|solid' : '');
    mat.onBeforeCompile = (shader, renderer) => {
      previous.call(mat, shader, renderer);
      // Three updates this matrix in place during room moves and rotations.
      shader.uniforms.studioFrame = { value: subject.matrixWorld };
      Object.assign(shader.uniforms, { panelCount: { value: count }, panelMin: { value: min }, panelMax: { value: max },
        studioCentre: { value: centre }, span: { value: span } });
      shader.vertexShader = position + shader.vertexShader.replace('#include <project_vertex>',
        'studioPoint = ((modelMatrix * vec4(transformed, 1.)).xyz - studioFrame[3].xyz) * mat3(studioFrame);\n#include <project_vertex>');
      shader.fragmentShader = position + `
        uniform int panelCount;
        uniform vec3 panelMin[${MOST_PANELS}], panelMax[${MOST_PANELS}], studioCentre;
        uniform float span;
      ` + shader.fragmentShader.replace('#include <aomap_fragment>', `
        #include <aomap_fragment>
        vec3 N = inverseTransformDirection(normal, viewMatrix) * mat3(studioFrame);
        float contact = 0.;
        for (int i=0; i<panelCount; i++) {
          vec3 lo = panelMin[i], hi = panelMax[i];
          vec3 delta = clamp(studioPoint, lo, hi) - studioPoint;
          // Only count blockers extending above the tangent plane.
          float reach = dot(mix(lo, hi, step(vec3(0.), N)) - studioPoint, N);
          float d = length(delta);
          contact += smoothstep(.2, 4., reach) * (.44 * exp(-d * .8) + .29 * exp(-d * .073));
        }
        float shade = min(.83, contact);
        reflectedLight.indirectDiffuse *= 1. - shade * vec3(.83,.94,1.);
        reflectedLight.directDiffuse *= 1. - shade * .32;
        // Subtle studio light falloff without darkening lower drawer fronts.
        vec3 offset = (studioPoint - studioCentre) / span - vec3(-.38,.26,0.);
        reflectedLight.directDiffuse *= 1. / (1. + dot(offset,offset) * .06);
      `);
      // Bright room exposure can compress even a deeply shaded joint.
      // Keep a small part of the contact contrast after the swatch response.
      if (mat.userData.solidFinish) shader.fragmentShader = shader.fragmentShader.replace('#include <tonemapping_fragment>',
        'gl_FragColor.rgb *= 1. - .18 * shade;\n#include <tonemapping_fragment>');
    };
  };
  subject.traverse(apply);
  stage?.traverse(apply);
}
