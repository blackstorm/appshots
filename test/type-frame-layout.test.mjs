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
    wrapLines,
    fitTextBlock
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

// —— fitTextBlock: shrink-to-fit of the marketing text block above the device ——

// Deterministic fake metrics: average glyph ≈ K em, so width scales with fontSize.
function linearMeasure(k = 0.5) {
    return (text, fontSize) => text.length * k * fontSize;
}

const DE_STATS = {
    headline: 'Der Rhythmus deines Babys',
    subheadline: 'Immer im Bilde'
};

function fit(opts) {
    return fitTextBlock({
        measureHeadline: linearMeasure(),
        measureSubheadline: linearMeasure(),
        baseHeadlineSize: 120,
        baseSubSize: 60,
        headlineLineHeightRatio: 1.1,
        subLineHeightRatio: 1.4,
        ...opts
    });
}

test('fitTextBlock is a no-op when the block already fits', () => {
    const result = fit({ ...DE_STATS, maxWidth: 1240, availableHeight: 600 });
    assert.equal(result.fits, true);
    almostEqual(result.scale, 1);
    // Lines match an unscaled wrap of the same copy.
    const expected = wrapLines((s) => linearMeasure()(s, 120), DE_STATS.headline, 1240);
    assert.deepEqual(result.headlineLines, expected);
});

test('fitTextBlock shrinks a two-line title until it clears the device zone', () => {
    // 25 chars × 0.5 × 120px = 1500px > 1240px → wraps; block then overflows 300px.
    const availableHeight = 300;
    const result = fit({ ...DE_STATS, maxWidth: 1240, availableHeight });
    assert.equal(result.fits, true);
    assert.ok(result.scale < 1, `expected shrink, got ${result.scale}`);
    assert.ok(result.scale >= 0.6);
    assert.ok(result.blockHeight <= availableHeight + EPS);

    // Pin the block-height formula (subPaddingTop stays unscaled).
    const pad = 40;
    const padded = fit({ ...DE_STATS, maxWidth: 1240, availableHeight, subPaddingTop: pad });
    const h = 120 * padded.scale;
    const s = 60 * padded.scale;
    const expectedHeight = padded.headlineLines.length * h * 1.1
        + pad
        + (padded.subLines.length - 1) * s * 1.4
        + s;
    almostEqual(padded.blockHeight, expectedHeight);
});

test('the same copy fits every canvas width, narrower canvas shrinks harder', () => {
    // 6.9" (1320×2868) vs 6.1" (1170×2532) — same absolute px font sizes,
    // device top sits at ~24% height, offsetY at 12%.
    const wide = fit({ ...DE_STATS, maxWidth: textBlockMaxWidth(1320), availableHeight: 346 });
    const narrow = fit({ ...DE_STATS, maxWidth: textBlockMaxWidth(1170), availableHeight: 295 });
    assert.equal(wide.fits, true);
    assert.equal(narrow.fits, true);
    assert.ok(narrow.scale < wide.scale);
});

test('fitTextBlock clamps at minScale and reports fits:false for absurd copy', () => {
    const result = fit({
        headline: 'Ein viel zu langer Titel der niemals passen wird',
        subheadline: 'Und eine noch laengere Untertitelzeile dazu',
        maxWidth: 400,
        availableHeight: 120
    });
    assert.equal(result.fits, false);
    almostEqual(result.scale, 0.6);
});

test('fitTextBlock shrinks a single long word that can never wrap', () => {
    // 20 chars × 0.5 × 120px = 1200px wide; wrapLines cannot break one word,
    // so only a font shrink can bring the line under maxWidth.
    const result = fit({
        headline: 'Wachstumsentwicklung',
        subheadline: '',
        maxWidth: 750,
        availableHeight: 2000
    });
    assert.equal(result.fits, true);
    const widest = linearMeasure()(result.headlineLines[0], 120 * result.scale);
    assert.ok(widest <= 750 + EPS);
});

test('fitTextBlock with no text is a no-op', () => {
    const result = fit({ headline: '', subheadline: '', maxWidth: 500, availableHeight: 100 });
    assert.equal(result.fits, true);
    almostEqual(result.scale, 1);
    assert.equal(result.headlineLines.length, 0);
    assert.equal(result.subLines.length, 0);
});
