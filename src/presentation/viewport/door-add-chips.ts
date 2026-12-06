import { CanvasTexture, Color, Group, Mesh, MeshBasicMaterial, PlaneGeometry, ShapeGeometry, Shape, sRGBEncoding } from 'three';
import type { Material, Object3D, Texture } from 'three';
import type { EditorState } from '../../application/projects/editor-scene';
import { cabinetDoors, doorFit } from '../../domain/wardrobe/door-layout';
import { leafKey } from '../../domain/wardrobe/front-styles';
import { furnitureModule } from '../../domain/furniture/furniture';

/** The chip's width at most, and its height to width. Centimetres. */
const WIDTH = 22, ASPECT = .34;

/** "+ Door" drawn once for every chip; nothing where no canvas can be drawn (tests). */
let label: Texture | null | undefined;
function doorLabel(): Texture | null {
    if (label !== undefined) return label;
    const canvas = typeof document === 'undefined' ? null : document.createElement('canvas'), g = canvas?.getContext('2d');
    if (!canvas || !g) return (label = null);
    canvas.width = 256; canvas.height = Math.round(256 * ASPECT);
    g.fillStyle = '#fffaf0';
    g.font = '700 50px system-ui, -apple-system, "Segoe UI", sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('+ Door', canvas.width / 2, canvas.height / 2 + 2);
    const texture = new CanvasTexture(canvas);
    texture.anisotropy = 4;
    texture.encoding = sRGBEncoding;
    return (label = texture);
}

/** A pill's outline, `w` by `h`, centred. */
function pill(w: number, h: number): Shape {
    const r = h / 2, s = new Shape();
    s.moveTo(-w / 2 + r, -r); s.lineTo(w / 2 - r, -r); s.absarc(w / 2 - r, 0, r, -Math.PI / 2, Math.PI / 2, false);
    s.lineTo(-w / 2 + r, r); s.absarc(-w / 2 + r, 0, r, Math.PI / 2, Math.PI * 1.5, false);
    return s;
}

/**
 * A "+ Door" chip on each open space of the chosen piece (a door opening without a door), low on its front so it stays
 * clear of the Add item pill: a tap on it puts a door there (front-commands `putDoorOn`). Each chip's group names the
 * opening (`leaf`: bay.row, no leaf; `addDoor`) as a leaf's pivot does, so the same picking finds it. Shown only while the
 * piece is chosen and its doors are shut, in furniture that takes whole doors; the space's Add item and rulers stand aside
 * meanwhile (cabinet-layout-renderer).
 */
export function renderAddDoorChips(design: EditorState, widths: readonly number[], group: Object3D): Object3D[] {
    if (design.open || !furnitureModule(design).wholeDoors) return [];
    // A piece without doors is open everywhere; else the doors taken off, or never put on.
    const open = cabinetDoors(design, widths).filter(d => design.doors === 'none' || d.of === 0);
    if (!open.length) return [];
    // Drawn as an overlay, as the editor's guides are: true to its colour under any light.
    const back = new MeshBasicMaterial({ color: new Color('#2a2520').convertSRGBToLinear(), toneMapped: false, transparent: true, opacity: .9, depthWrite: false, depthTest: false });
    const text = doorLabel(), face = text && new MeshBasicMaterial({ map: text, toneMapped: false, transparent: true, depthWrite: false, depthTest: false });
    ((group.userData.ownedMaterials ??= []) as Material[]).push(back, ...(face ? [face] : []));
    const z = design.d / 2 + Math.max(doorFit(design).standoff, 0) + 1.5;
    return open.map(door => {
        const top = Number.isFinite(door.y1) ? door.y1 : design.h, w = door.x1 - door.x0, h = top - door.y0;
        const cw = Math.max(9, Math.min(WIDTH, w * .6, h / ASPECT * .45)), ch = cw * ASPECT, chip = new Group();
        chip.position.set((door.x0 + door.x1) / 2 - design.w / 2, door.y0 + Math.min(h / 2, Math.max(ch, h * .22)), z);
        const plate = new Mesh(new ShapeGeometry(pill(cw, ch), 12), back);
        plate.renderOrder = 20; chip.add(plate);
        if (face) {
            const words = new Mesh(new PlaneGeometry(cw, ch), face);
            words.position.z = .05; words.renderOrder = 21; chip.add(words);
        }
        Object.assign(chip.userData, { leaf: leafKey(door.bay, door.row), bay: door.bay, addDoor: true, t: 0 });
        group.add(chip);
        return chip;
    });
}
