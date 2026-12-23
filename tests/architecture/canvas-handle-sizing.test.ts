import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Group, PerspectiveCamera, Vector3 } from 'three';
import { CANVAS_HANDLES, HANDLE_FULL_AT, HANDLE_LEAST, handleScale, pixelsPerCm, sizeCanvasHandle } from '../../src/view-3d/presentation/canvas-handle-sizing';

const view = { width: 375, height: 812 };

function fixture(classes = 'lbl ground-rotate') {
    const camera = new PerspectiveCamera(50, view.width / view.height, 1, 10000);
    camera.position.set(0, 75, 300); camera.lookAt(0, 75, 0); camera.updateMatrixWorld();
    const set = new Set(classes.split(' ')), vars = new Map<string, string>();
    // The selector is a list of class groups: an element is a handle when it carries every class of one group.
    const matches = (selector: string) => selector.split(',').some(group => group.trim().split('.').filter(Boolean).every(name => set.has(name)));
    const el = { matches, classList: { contains: (name: string) => set.has(name) }, style: { setProperty: (key: string, value: string) => { vars.set(key, value); } } };
    const label = { p: new Vector3(0, 75, 0), el: el as unknown as HTMLElement, owner: undefined as Group | undefined, canvasScale: undefined as number | undefined };
    return { camera, label, set, vars, scale: () => { sizeCanvasHandle(label, camera, view); return label.canvasScale; } };
}

test('a handle keeps its size while the model is drawn large and shrinks with it, never under its least size', () => {
    assert.equal(handleScale(HANDLE_FULL_AT), 1);
    assert.equal(handleScale(HANDLE_FULL_AT * 4), 1, 'coming closer never makes a handle larger than it is drawn');
    assert.ok(Math.abs(handleScale(HANDLE_FULL_AT * .8) - .8) < 1e-9, 'in between it follows the model');
    assert.equal(handleScale(HANDLE_FULL_AT * HANDLE_LEAST / 3), HANDLE_LEAST);
    assert.equal(handleScale(0), HANDLE_LEAST);
    assert.equal(handleScale(NaN), 1, 'a point that cannot be measured keeps the handle as drawn');
    assert.ok(HANDLE_LEAST >= .5 && HANDLE_LEAST < 1);
});

test('how large a centimetre is drawn falls as the camera moves away, whichever way the camera faces', () => {
    const { camera } = fixture(), at = new Vector3(0, 75, 0), near = pixelsPerCm(at, camera, view);
    assert.ok(near > 0);
    camera.position.z = 600; camera.updateMatrixWorld();
    assert.ok(Math.abs(pixelsPerCm(at, camera, view) - near / 2) < 1e-6);
    camera.position.set(600, 75, 0); camera.lookAt(0, 75, 0); camera.updateMatrixWorld();
    assert.ok(Math.abs(pixelsPerCm(at, camera, view) - near / 2) < 1e-6, 'from the side the same distance draws the same size');
    camera.position.set(0, 675, 0); camera.lookAt(0, 75, 0); camera.updateMatrixWorld();
    assert.ok(Math.abs(pixelsPerCm(at, camera, view) - near / 2) < 1e-6, 'and from above');
});

test('the turn handle is its drawn size on a near piece and smaller on one the camera stands back from', () => {
    const { camera, vars, scale } = fixture();
    assert.equal(scale(), 1);
    assert.equal(vars.get('--handle-scale'), '1');
    camera.position.z = 900; camera.updateMatrixWorld();
    const far = scale()!;
    assert.ok(far < 1 && far > HANDLE_LEAST, `between its least and its drawn size: ${far}`);
    assert.equal(vars.get('--handle-scale'), String(far), 'the touch area reads the same number to stay a finger wide');
    camera.position.z = 6000; camera.updateMatrixWorld();
    assert.equal(scale(), HANDLE_LEAST);
});

test('of two pieces in one view the handle of the far one is drawn smaller: the size is read where the handle stands', () => {
    const { camera, label, scale } = fixture();
    camera.position.z = 700; camera.updateMatrixWorld();
    const here = scale()!;
    label.owner = new Group(); label.owner.position.set(0, 0, -500); label.owner.updateMatrixWorld();
    assert.ok(scale()! < here);
});

test('a handle that is held is its drawn size, so the angle or size it shows can be read', () => {
    for (const held of ['rotating', 'dragging', 'pulling']) {
        const { camera, set, scale } = fixture();
        camera.position.z = 6000; camera.updateMatrixWorld();
        assert.equal(scale(), HANDLE_LEAST);
        set.add(held);
        assert.equal(scale(), 1, held);
    }
});

test('every handle on the model follows the rule; names, measurements and Add item do not', () => {
    for (const classes of ['lbl ground-rotate', 'lbl ground-rotate room-handle piece-turn', 'lbl shape-handle room-handle room-grip', 'lbl shape-handle room-handle split-handle',
        'lbl shape-handle room-handle point', 'lbl shape-handle point', 'lbl array-grip', 'item-resize-handle']) {
        const { camera, scale } = fixture(classes);
        camera.position.z = 6000; camera.updateMatrixWorld();
        assert.equal(scale(), HANDLE_LEAST, classes);
    }
    // A handle that carries words (a shape handle with its measurement, a room pill) stays readable.
    for (const classes of ['lbl dim', 'lbl add', 'lbl wardrobe-name', 'lbl shape-handle', 'lbl shape-handle room-pill']) {
        const { camera, scale } = fixture(classes);
        camera.position.z = 6000; camera.updateMatrixWorld();
        assert.equal(scale(), undefined, classes);
    }
});

test('the handles share one drawn size and one touch area in the stylesheets', () => {
    const css = ['editor/presentation/editor', 'room/presentation/studio', 'furniture/presentation/shape', 'furniture/presentation/furniture'].map(sheet => readFileSync(new URL(`../../src/${sheet}.css`, import.meta.url), 'utf8')).join('\n');
    const size = /--canvas-handle:\s*(\d+)px/.exec(css);
    assert.ok(size, 'one size for the round handles, named once');
    assert.equal(css.match(/--canvas-handle:/g)!.length, 1);
    const touch = /--canvas-handle-touch:\s*(\d+)px/.exec(css);
    assert.ok(touch && Number(touch[1]) >= 44, 'the touch area is at least a finger wide');
    assert.match(css, /calc\(var\(--canvas-handle-touch\) \/ var\(--handle-scale, ?1\)\)/, 'and stays that wide on screen when the handle is drawn smaller');
    for (const selector of CANVAS_HANDLES.split(',')) assert.ok(css.includes(selector.trim().replace(/^\.lbl/, '')), `${selector} is styled`);
    // No handle keeps a size of its own beside the shared one.
    for (const own of [/\.ground-rotate\{[^}]*width:42px/, /\.lbl\.array-grip\{width:24px/, /:is\(\.room-grip,\.split-handle\)\{width:30px/]) assert.doesNotMatch(css, own);
});
