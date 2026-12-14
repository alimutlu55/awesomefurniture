import * as T from 'three';

/** Local diffuse occlusion from nearby panels. Only use thin rectangular
 * panels aligned to the studio axes. A rotated door's bounding box would
 * otherwise darken the entire space swept by the door. Units are cm. */
export function productContact(subject: T.Group, stage: T.Group, centre: T.Vector3, span: number) {
  const boxes: T.Box3[] = [];
  subject.traverse(o => {
    if (!(o instanceof T.Mesh) || !o.material.userData.board || o.material.transparent) return;
    if (!o.matrix.elements.slice(0, 12).every(n => Math.abs(n - Math.round(n)) < .0001)) return;
    const box = new T.Box3().setFromObject(o), size = box.getSize(new T.Vector3());
    if (Math.min(size.x, size.y, size.z) < 5) boxes.push(box);
  });
  // Bound the fragment uniform count even for very dense layouts.
  const panels = boxes.slice(0, 20);
  if (!panels.length) return;
  const min = panels.map(b => b.min), max = panels.map(b => b.max);
  const position = 'varying vec3 studioPoint;\n';
  const apply = (object: T.Object3D) => {
    if (!(object instanceof T.Mesh)) return;
    const mat = object.material as T.MeshStandardMaterial;
    if (!mat.userData.board && object.parent !== stage) return;
    mat.customProgramCacheKey = () => 'studio-contact-' + panels.length;
    mat.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, { panelMin: { value: min }, panelMax: { value: max },
        studioCentre: { value: centre }, span: { value: span } });
      shader.vertexShader = position + shader.vertexShader.replace('#include <project_vertex>',
        'studioPoint = (modelMatrix * vec4(transformed, 1.)).xyz;\n#include <project_vertex>');
      shader.fragmentShader = position + `
        uniform vec3 panelMin[${panels.length}], panelMax[${panels.length}], studioCentre;
        uniform float span;
      ` + shader.fragmentShader.replace('#include <aomap_fragment>', `
        #include <aomap_fragment>
        vec3 N = inverseTransformDirection(normal, viewMatrix);
        float contact = 0.;
        for (int i=0; i<${panels.length}; i++) {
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
        // Feather the studio light towards the edges of the set.
        vec3 offset = (studioPoint - studioCentre) / span - vec3(-.38,.26,0.);
        reflectedLight.directDiffuse *= 1. / (1. + dot(offset,offset) * .32);
      `);
    };
  };
  subject.traverse(apply);
  stage.traverse(apply);
}
