import * as THREE from 'three';
import './three-compat';
import { disposeSceneAssets } from './render-disposal';
import { createSceneLighting } from './scene-lighting';
import { oakMaps } from './wood-textures';
import { fabricTexture } from './fabric';
import { DRAPE } from './garment-types';
import { createStageFloor } from './stage-floor';
import { createDecorTextureLoader } from './decor-textures';
import { createWebGLContext } from './webgl-context';
import { createAmbientShade } from './ambient-shade';
import { createPicturesUnderway } from './pictures-underway';
/** Three.js owns its renderer, lights, materials and reusable textures here. */
export function createViewportResources(cv) {
    const context = createWebGLContext(cv);
    const R = new THREE.WebGLRenderer({ canvas: cv, context, antialias: context.getContextAttributes()?.antialias ?? false, alpha: true });
    R.outputColorSpace = THREE.SRGBColorSpace;
    R.toneMapping = THREE.ACESFilmicToneMapping;
    // Use the same exposure as the clothing reference.
    R.toneMappingExposure = DRAPE.exposure;
    R.shadowMap.enabled = true;
    R.shadowMap.type = THREE.PCFShadowMap;
    R.setPixelRatio(Math.min(devicePixelRatio, 2));
    const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(35, 1, 5, 50000);
    // A photographed-interior light: soft environment, a warm sun with real shadows, a quiet sky fill.
    const lighting = createSceneLighting(R, scene);
    // Without a room, wardrobes stand on oak boards against a studio wall.
    const stage = createStageFloor(scene);
    const contactCanvas = cv.ownerDocument.createElement('canvas');
    contactCanvas.width = contactCanvas.height = 128;
    const contactCtx = contactCanvas.getContext('2d'), n = contactCanvas.width;
    const mask = contactCtx.createImageData(n, n);
    // Plane size matches addFloorShadow. At a shared edge adjacent weights
    // sum to one. Alpha blending multiplies transmission, so split optical
    // depth before converting to opacity to keep the run evenly shaded.
    for (let y = 0; y < n; y++) {
        const distance = Math.max(0, Math.abs((y + .5) / n - .5) * 2.7 - .5);
        const density = .58 * Math.exp(-distance * 24) + .4 * Math.exp(-distance * 7);
        for (let x = 0; x < n; x++) {
            const edge = Math.abs((x + .5) / n - .5) * 1.45 - .5;
            const weight = 1 - THREE.MathUtils.smoothstep(edge, -.14, .14);
            mask.data[4 * (y * n + x) + 3] = 255 * (1 - Math.exp(-density * weight));
        }
    }
    contactCtx.putImageData(mask, 0, 0);
    const contact = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(contactCanvas), toneMapped: false, transparent: true, depthWrite: false }));
    contact.rotation.x = -Math.PI / 2;
    contact.position.y = .12;
    scene.add(contact);
    const aoCanvas = cv.ownerDocument.createElement('canvas');
    aoCanvas.width = aoCanvas.height = 128;
    const aoCtx = aoCanvas.getContext('2d');
    const aoH = aoCtx.createLinearGradient(0, 0, 128, 0);
    aoH.addColorStop(0, 'rgba(40,28,12,.30)');
    aoH.addColorStop(.13, 'rgba(40,28,12,0)');
    aoH.addColorStop(.87, 'rgba(40,28,12,0)');
    aoH.addColorStop(1, 'rgba(40,28,12,.30)');
    aoCtx.fillStyle = aoH;
    aoCtx.fillRect(0, 0, 128, 128);
    const aoV = aoCtx.createLinearGradient(0, 0, 0, 128);
    aoV.addColorStop(0, 'rgba(40,28,12,.3)');
    aoV.addColorStop(.17, 'rgba(40,28,12,0)');
    aoV.addColorStop(.9, 'rgba(40,28,12,0)');
    aoV.addColorStop(1, 'rgba(40,28,12,.2)');
    aoCtx.fillStyle = aoV;
    aoCtx.fillRect(0, 0, 128, 128);
    const aoTexture = new THREE.CanvasTexture(aoCanvas);
    const HM = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });
    // Photographed oak veneer, one set of maps shared by every board of every wardrobe in this editor.
    const veneer = oakMaps(cv.ownerDocument, 'veneer', Math.min(8, R.capabilities.getMaxAnisotropy()));
    // Phones and tablets filter the grain of slanted boards less finely.
    const coarse = !!cv.ownerDocument.defaultView?.matchMedia?.('(pointer: coarse)')?.matches;
    const decorTexture = createDecorTextureLoader(cv.ownerDocument, Math.min(coarse ? 4 : 8, R.capabilities.getMaxAnisotropy()));
    const M = (c, o) => {
        const m = new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: .82 }, o));
        m.color.convertSRGBToLinear();
        return m;
    };
    // Lacquered veneer: the finish colour tints the photographed grain; the pores show in the normal map and
    // the satin coat in the roughness map. Boards get true-scale UVs and eased edges (board-geometry.ts).
    const wood = c => {
        const m = M(c, { ...veneer, normalScale: new THREE.Vector2(.3, .3), roughness: 1, envMapIntensity: .45 });
        m.userData.board = true;
        return m;
    };
    // Matte woven cloth for the clothes on the rails.
    const cloth = fabricTexture(cv.ownerDocument);
    cloth.repeat.set(1 / 30, 1 / 45);
    const fabric = c => M(c, { map: cloth, roughness: .95, envMapIntensity: .25 });
    const softArea = (w, h, d, opacity) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: 0xfff3d9, transparent: true, opacity, depthWrite: false }));
    const shade = (c, f) => '#' + new THREE.Color(c).multiplyScalar(f).getHexString();
    /** Per-frame work of the scene's moods (light, looks, assembly): run after the camera moves, before the frame is drawn. Each
     * answers whether what it moves goes on moving, or the view would rest before it stands (draw-pace.ts).
     * @type {Set<(camera: THREE.PerspectiveCamera, dt: number) => boolean>} */
    const frameHooks = new Set();
    /** @type {Set<Parameters<import('../../kit/presentation/view-followers').ViewFollowers['add']>[0]>} */
    const followers = new Set();
    // The soft shade of corners and contacts, laid over each frame once the scene is drawn.
    const ambientShade = createAmbientShade(R, scene, cam);
    // Not yet on phones and tablets (their graphics chips are untried with it), nor where the shade cannot be drawn.
    ambientShade.set(!coarse
        && (R.extensions.has('EXT_color_buffer_float') || R.extensions.has('EXT_color_buffer_half_float')));
    // Whatever else is drawn with this renderer (a picture of the design, the first cloth) leaves its own picture on the canvas,
    // or none: whoever draws the view hears of it and draws it again.
    /** @type {Set<() => void>} */
    const hearing = new Set(), render = R.render;
    R.render = (shown, eye) => { render.call(R, shown, eye); for (const heard of hearing) heard(); };
    const renders = { /** @param {() => void} heard */ listen(heard) { hearing.add(heard); return () => { hearing.delete(heard); }; } };
    const underway = createPicturesUnderway(context);
    /** Draws the scene as the editor shows it. */
    const draw = () => {
        // A shadow redrawn means something in the scene moved: the shade is found again with it.
        const changed = R.shadowMap.needsUpdate;
        R.render(scene, cam);
        ambientShade.draw(changed);
        underway.given();
    };
    function dispose() {
        frameHooks.clear();
        ambientShade.dispose();
        lighting.dispose();
        stage.dispose();
        disposeSceneAssets(scene, [veneer.map, veneer.roughnessMap, veneer.normalMap, cloth, aoTexture], [HM]);
        scene.clear();
        R.dispose();
        R.forceContextLoss();
    }
    return { cv, R, scene, cam, draw, ambientShade, contact, aoTexture, HM, M, wood, decorTexture, boardLight: lighting.boardLight, fabric, softArea, shade, lighting, ground: stage.mesh, stage, frameHooks, followers, renders, underway, dispose };
}
