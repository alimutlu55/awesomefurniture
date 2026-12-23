/** The Add item pill on the open space of the chosen section (cabinet-layout-renderer.js): it sits at the centre of mass of
 * the clear area and opens Add item for that space. Nothing when the section has no such room of 15 cm or more. It shows
 * only while no shut front covers where it sits (`covered`, scene-picking.js frontBlocks): a door shut over the space is
 * what a tap there means, so the pill must not stand in front of it (with shelf boards a space is small, and the pill
 * would come up under the finger that chose the piece). A pair of leaves meets on the space's middle, a reveal apart
 * (`seam`): there the pill is covered when the leaves either side of the gap are both shut.
 * @param {{ dom: { $: (selector: string) => HTMLElement, document: Document };
 *   geometry: Pick<ReturnType<typeof import('../../furniture/domain/geometry/wardrobe-geometry.js').createWardrobeGeometry>, 'ceilingIn' | 'computeLayout' | 'sectionDividers' | 'sectionSpaceMeasurements' | 'sectionSpaces' | 'spaceCentre'>;
 *   space: import('../../editing/application/projects/editor-scene').ChosenInside['space'];
 *   chooseSpace: (space: { i: number, x: number, y: number }) => void;
 *   inspector: { openPillMenu: (button: HTMLElement) => void };
 *   renderState: { labs: object[], Gr: object };
 *   V: typeof import('three').Vector3;
 *   covered: (x: number, y: number) => boolean; seam: number;
 *   i: number; x: number; d: number; iy: number }} at Section `i`, its left inside face at `x`, the piece's depth `d` and
 *   interior floor `iy`; `space`: the point tapped in the piece, if any; `covered`: whether a shut front covers a point on the piece's front (its frame, centimetres);
 *   `seam`: the reveal between two leaves, centimetres. */
export function placeSpaceAddButton({ dom, geometry, space, chooseSpace, inspector, renderState, V, covered, seam, i, x, d, iy }) {
    const { $, document } = dom;
    /** @type {{ x0: number, x1: number, y0: number, y1: number, w: number, h: number } | undefined} */
    let addSpace = geometry.sectionSpaceMeasurements(i, space);
    let fallbackSpace = false;
    // A tapped roof sliver must not hide Add while usable space remains in this section.
    if (addSpace.h < 15) {
        addSpace = geometry.sectionSpaces(i).filter(q => q.h >= 15).sort((a, b) => b.y1 - a.y1 || b.w * b.h - a.w * a.h)[0];
        fallbackSpace = true;
    }
    if (!(addSpace?.h >= 15)) return;
    const ab = document.createElement('button');
    ab.type = 'button';
    ab.className = 'lbl add compact';
    ab.innerHTML = '<span class="add-plus">+</span>Add fitting<small>Shelf · Rail · Drawer</small>';
    ab.setAttribute('aria-label', 'Add fitting to section ' + (i + 1));
    let pressed = false;
    ab.onpointerdown = () => { pressed = true; };
    ab.onclick = ev => {
        ev.stopPropagation();
        // A selection release can create this button beneath the finger.
        // Only accept a pointer click that actually began on this button.
        if (ev.isTrusted && ev.detail > 0 && !pressed) return;
        pressed = false;
        if (fallbackSpace) {
            const c = geometry.spaceCentre(i, addSpace);
            chooseSpace({ i, x: c.x, y: c.y });
        }
        inspector.openPillMenu(ab);
    };
    $('#labels').appendChild(ab);
    // The pill sits at the centre of mass of the clear area, so it is in the middle of
    // the room the shape leaves, whatever the shape.
    const c = geometry.spaceCentre(i, addSpace);
    const top = Math.min(addSpace.y1, iy + geometry.ceilingIn(i, c.x, c.x + .01));
    // Half a millimetre past the gap a pair of leaves leaves between them, on each side.
    const px = x + c.x, past = seam / 2 + .05;
    const behindShutFront = () => covered(px, c.y) || (covered(px - past, c.y) && covered(px + past, c.y));
    renderState.labs.push({ p: new V(x + c.x, c.y, d / 2), el: ab, owner: renderState.Gr, addArea: {
        left: new V(x + addSpace.x0, c.y, d / 2), right: new V(x + addSpace.x1, c.y, d / 2),
        bottom: new V(x + c.x, addSpace.y0, d / 2), top: new V(x + c.x, top, d / 2) },
        // Read every frame (label-layout.js), so the pill comes back as the doors open and goes as they shut.
        get visible() { return !behindShutFront(); } });
}
