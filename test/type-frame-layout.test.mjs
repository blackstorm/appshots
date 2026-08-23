import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';

const root = dirname(fileURLToPath(import.meta.url));
const code = readFileSync(join(root, '../public/type-frame-layout.js'), 'utf8');
const context = vm.createContext({});
vm.runInContext(code, context);
const {
    screenshotLayoutBox,
    layoutTypeFrame,
    coverSourceRect,
    TEXT_WRAP_SIDE_INSET,
    textBlockMaxWidth,
    wrapLines
} = context.TypeFrameLayout;

const EPS = 1e-9;

function almostEqual(a, b, eps = EPS) {
    assert.ok(Math.abs(a - b) <= eps, `expected ${a} ≈ ${b} (eps ${eps})`);
}

function aspect(w, h) {
    return h === 0 ? 0 : w / h;
}

// 17 Pro Cosmic Orange (and 16 Pro) measured cutout — matches iPhone 6.3" 1206×2622 shots.
const GEO_17_PRO = { x: 100, y: 100, w: 1206, h: 2622 };
const FRAME_17_PRO = { w: 1406, h: 2822 };
const SHOT_6_3 = { w: 1206, h: 2622 };
const CANVAS_6_9 = { width: 1320, height: 2868 };

test('screenshotLayoutBox preserves content aspect', () => {
    const box = screenshotLayoutBox(CANVAS_6_9, SHOT_6_3.w, SHOT_6_3.h, { scale: 70, x: 50, y: 50 });
    almostEqual(aspect(box.w, box.h), aspect(SHOT_6_3.w, SHOT_6_3.h));
    assert.ok(box.w <= CANVAS_6_9.width * 0.7 + EPS);
    assert.ok(box.h <= CANVAS_6_9.height * 0.7 + EPS);
});

test('layoutTypeFrame uses one scale for both axes', () => {
    const box = screenshotLayoutBox(CANVAS_6_9, GEO_17_PRO.w, GEO_17_PRO.h, { scale: 70, x: 50, y: 50 });
    const laid = layoutTypeFrame(box, GEO_17_PRO, FRAME_17_PRO.w, FRAME_17_PRO.h);
    almostEqual(laid.frame.w / FRAME_17_PRO.w, laid.frame.h / FRAME_17_PRO.h);
    almostEqual(laid.cutout.w / GEO_17_PRO.w, laid.cutout.h / GEO_17_PRO.h);
    almostEqual(laid.frame.w / FRAME_17_PRO.w, laid.scale);
});

test('layoutTypeFrame maps cutout onto the laid-out screen rect', () => {
    const box = screenshotLayoutBox(CANVAS_6_9, GEO_17_PRO.w, GEO_17_PRO.h, { scale: 70, x: 50, y: 60 });
    const laid = layoutTypeFrame(box, GEO_17_PRO, FRAME_17_PRO.w, FRAME_17_PRO.h);
    const s = laid.scale;
    almostEqual(laid.frame.x + GEO_17_PRO.x * s, laid.cutout.x);
    almostEqual(laid.frame.y + GEO_17_PRO.y * s, laid.cutout.y);
    almostEqual(laid.cutout.w, GEO_17_PRO.w * s);
    almostEqual(laid.cutout.h, GEO_17_PRO.h * s);
});

test('matched 6.3" shot fills the 17 Pro cutout with no crop', () => {
    const box = screenshotLayoutBox(CANVAS_6_9, GEO_17_PRO.w, GEO_17_PRO.h, { scale: 70, x: 50, y: 50 });
    const laid = layoutTypeFrame(box, GEO_17_PRO, FRAME_17_PRO.w, FRAME_17_PRO.h);
    const crop = coverSourceRect(SHOT_6_3.w, SHOT_6_3.h, laid.cutout.w, laid.cutout.h);
    almostEqual(crop.sx, 0);
    almostEqual(crop.sy, 0);
    almostEqual(crop.sw, SHOT_6_3.w);
    almostEqual(crop.sh, SHOT_6_3.h);
});

test('mismatched screenshot aspect does not stretch the shell', () => {
    const ipad = { w: 2048, h: 2732 };
    // Frame mode sizes the box to the cutout, not the iPad bitmap.
    const box = screenshotLayoutBox(CANVAS_6_9, GEO_17_PRO.w, GEO_17_PRO.h, { scale: 70, x: 50, y: 50 });
    const laid = layoutTypeFrame(box, GEO_17_PRO, FRAME_17_PRO.w, FRAME_17_PRO.h);
    almostEqual(aspect(laid.frame.w, laid.frame.h), aspect(FRAME_17_PRO.w, FRAME_17_PRO.h));
    almostEqual(aspect(laid.cutout.w, laid.cutout.h), aspect(GEO_17_PRO.w, GEO_17_PRO.h));

    const crop = coverSourceRect(ipad.w, ipad.h, laid.cutout.w, laid.cutout.h);
    almostEqual(aspect(crop.sw, crop.sh), aspect(laid.cutout.w, laid.cutout.h));
    assert.ok(crop.sx >= -EPS && crop.sy >= -EPS);
    assert.ok(crop.sx + crop.sw <= ipad.w + EPS);
    assert.ok(crop.sy + crop.sh <= ipad.h + EPS);
});

test('coverSourceRect crop aspect equals destination aspect', () => {
    const crop = coverSourceRect(1000, 500, 100, 100);
    almostEqual(aspect(crop.sw, crop.sh), 1);
    almostEqual(crop.sh, 500);
    almostEqual(crop.sw, 500);
    almostEqual(crop.sx, 250);
    almostEqual(crop.sy, 0);
});

test('wide box still yields a uniform shell (no per-axis scale)', () => {
    const wideBox = { x: 0, y: 0, w: 900, h: 400 };
    const laid = layoutTypeFrame(wideBox, GEO_17_PRO, FRAME_17_PRO.w, FRAME_17_PRO.h);
    almostEqual(laid.frame.w / FRAME_17_PRO.w, laid.frame.h / FRAME_17_PRO.h);
    assert.ok(laid.cutout.w <= wideBox.w + EPS);
    assert.ok(laid.cutout.h <= wideBox.h + EPS);
});

test('text wrap inset leaves most of the canvas usable', () => {
    almostEqual(TEXT_WRAP_SIDE_INSET, 0.03);
    almostEqual(textBlockMaxWidth(1320), 1320 * 0.94);
});

test('Latin subtitle stays one line at the marketing wrap width', () => {
    const sentence = 'Le cose importanti non si dimenticano';
    const pxPerChar = 33.4;
    const measure = (s) => s.length * pxPerChar;
    const maxWidth = textBlockMaxWidth(1320);
    const lines = wrapLines(measure, sentence, maxWidth);
    assert.equal(lines.length, 1);
    assert.equal(lines[0], sentence);
});

test('wrapLines still breaks when a line exceeds maxWidth', () => {
    const measure = (s) => s.length * 10;
    const lines = wrapLines(measure, 'Le cose importanti non si dimenticano', 200);
    assert.ok(lines.length > 1);
    assert.equal(lines.join(' '), 'Le cose importanti non si dimenticano');
});
