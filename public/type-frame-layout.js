/**
 * Uniform (no-stretch) layout for 2D screenshots and Frame-mode device shells.
 * Classic script: assigns global TypeFrameLayout. Also importable from Node tests
 * via vm.runInContext.
 */
(function (global) {
    'use strict';

    /**
     * Contain-fit a content rect into scale% of the canvas and apply x/y sliders.
     * Aspect of (contentWidth, contentHeight) is preserved.
     */
    function screenshotLayoutBox(dims, contentWidth, contentHeight, settings) {
        const scale = (Number(settings && settings.scale) || 0) / 100;
        const maxW = dims.width * scale;
        const maxH = dims.height * scale;
        const cw = Number(contentWidth) || 0;
        const ch = Number(contentHeight) || 0;

        let w = maxW;
        let h = cw > 0 ? (ch / cw) * w : maxH;
        if (h > maxH && ch > 0) {
            h = maxH;
            w = (cw / ch) * h;
        }
        if (w < 0) w = 0;
        if (h < 0) h = 0;

        const moveX = Math.max(dims.width - w, dims.width * 0.15);
        const moveY = Math.max(dims.height - h, dims.height * 0.15);
        const xPct = (settings && settings.x != null) ? settings.x : 50;
        const yPct = (settings && settings.y != null) ? settings.y : 50;
        const x = (dims.width - w) / 2 + (xPct / 100 - 0.5) * moveX;
        const y = (dims.height - h) / 2 + (yPct / 100 - 0.5) * moveY;
        return { x, y, w, h, moveX, moveY };
    }

    /**
     * Place a device-shell PNG so its screen cutout sits inside `box`, using one
     * scale for both axes. Never stretches the shell.
     *
     * `geo` is the transparent cutout in shell-source pixels: {x, y, w, h}.
     */
    function layoutTypeFrame(box, geo, frameWidth, frameHeight) {
        const fw = Number(frameWidth) || 0;
        const fh = Number(frameHeight) || 0;
        const gw = geo && geo.w > 0 ? geo.w : fw;
        const gh = geo && geo.h > 0 ? geo.h : fh;
        const gx = geo && Number.isFinite(geo.x) ? geo.x : 0;
        const gy = geo && Number.isFinite(geo.y) ? geo.y : 0;
        const s = (gw > 0 && gh > 0) ? Math.min(box.w / gw, box.h / gh) : 0;
        const cutW = gw * s;
        const cutH = gh * s;
        const cutX = box.x + (box.w - cutW) / 2;
        const cutY = box.y + (box.h - cutH) / 2;
        return {
            scale: s,
            cutout: { x: cutX, y: cutY, w: cutW, h: cutH },
            frame: {
                x: cutX - gx * s,
                y: cutY - gy * s,
                w: fw * s,
                h: fh * s
            }
        };
    }

    /**
     * Source crop that cover-fits (srcW×srcH) onto (destW×destH) without stretching.
     * The crop's aspect equals the destination's aspect.
     */
    function coverSourceRect(srcW, srcH, destW, destH) {
        if (srcW <= 0 || srcH <= 0 || destW <= 0 || destH <= 0) {
            return { sx: 0, sy: 0, sw: Math.max(0, srcW), sh: Math.max(0, srcH) };
        }
        const scale = Math.max(destW / srcW, destH / srcH);
        const sw = destW / scale;
        const sh = destH / scale;
        return {
            sx: (srcW - sw) / 2,
            sy: (srcH - sh) / 2,
            sw,
            sh
        };
    }

    /**
     * Side inset for headline/subheadline wrapping, as a fraction of canvas width.
     * 0.08 (16% total) left Latin lines looking empty: greedy wrap breaks before
     * a long last word, so the first line only used ~63% while 8% sat unused
     * on each side. 0.03 still clears the canvas edge.
     */
    const TEXT_WRAP_SIDE_INSET = 0.03;

    function textBlockMaxWidth(canvasWidth) {
        const w = Number(canvasWidth) || 0;
        return Math.max(0, w * (1 - 2 * TEXT_WRAP_SIDE_INSET));
    }

    function wrapLines(measureWidth, text, maxWidth) {
        const lines = [];
        const rawLines = String(text).split(/\r?\n/);
        const measure = typeof measureWidth === 'function' ? measureWidth : () => 0;

        rawLines.forEach((rawLine) => {
            if (rawLine === '') {
                lines.push('');
                return;
            }

            const words = rawLine.split(' ');
            let currentLine = '';

            words.forEach((word) => {
                const testLine = currentLine + (currentLine ? ' ' : '') + word;
                if (measure(testLine) > maxWidth && currentLine) {
                    lines.push(currentLine);
                    currentLine = word;
                } else {
                    currentLine = testLine;
                }
            });

            if (currentLine) lines.push(currentLine);
        });

        return lines;
    }

    /**
     * Vertical breathing room between the marketing text block and the device
     * top edge, as a fraction of canvas height.
     */
    const TEXT_DEVICE_GAP_RATIO = 0.015;

    /**
     * Shrink-to-fit for the marketing text block (headline + subheadline) that
     * sits above the device mockup. Wraps at `maxWidth`, then uniformly scales
     * both font sizes down until the block's visual bottom clears
     * `availableHeight` and the widest line fits `maxWidth`. Never scales up.
     *
     * `measureHeadline(text, fontSize)` / `measureSubheadline(text, fontSize)`
     * return pixel widths — inject canvas measureText so this stays DOM-free.
     *
     * The height math mirrors drawTextToContext (top baseline): the
     * subheadline starts a full headline line-height after the first headline
     * line; without a subheadline the block ends at the last glyph line.
     * `subPaddingTop` is canvas-relative spacing and is NOT scaled.
     *
     * Returns { scale, headlineLines, subLines, blockHeight, fits }.
     * `fits: false` means even `minScale` overflows — surface that as a
     * warning instead of silently clipping.
     */
    function fitTextBlock({
        measureHeadline,
        measureSubheadline,
        headline = '',
        subheadline = '',
        maxWidth,
        availableHeight,
        baseHeadlineSize,
        baseSubSize,
        headlineLineHeightRatio = 1.1,
        subLineHeightRatio = 1.4,
        subPaddingTop = 0,
        minScale = 0.6,
        maxIterations = 24
    }) {
        const hasHeadline = String(headline).length > 0;
        const hasSub = String(subheadline).length > 0;
        if (!hasHeadline && !hasSub) {
            return { scale: 1, headlineLines: [], subLines: [], blockHeight: 0, fits: true };
        }

        const safeMaxWidth = Math.max(Number(maxWidth) || 0, 1);
        const safeAvailable = Math.max(Number(availableHeight) || 0, 1);
        const wrapAt = (measure, size, text) =>
            wrapLines((line) => measure(line, size), text, safeMaxWidth);

        let scale = 1;
        let last = null;
        for (let i = 0; i < maxIterations; i++) {
            const headSize = baseHeadlineSize * scale;
            const subSize = baseSubSize * scale;
            const headLines = hasHeadline ? wrapAt(measureHeadline, headSize, headline) : [];
            const subLines = hasSub ? wrapAt(measureSubheadline, subSize, subheadline) : [];

            const headLineHeight = headSize * headlineLineHeightRatio;
            const subLineHeight = subSize * subLineHeightRatio;

            let blockHeight = 0;
            if (hasHeadline) {
                blockHeight += headLines.length * headLineHeight;
                if (!hasSub) blockHeight -= headLineHeight - headSize;
            }
            if (hasSub) {
                blockHeight += subPaddingTop + (subLines.length - 1) * subLineHeight + subSize;
            }

            let widest = 0;
            headLines.forEach((line) => { widest = Math.max(widest, measureHeadline(line, headSize)); });
            subLines.forEach((line) => { widest = Math.max(widest, measureSubheadline(line, subSize)); });

            last = {
                scale,
                headlineLines: headLines,
                subLines: subLines,
                blockHeight,
                fits: blockHeight <= safeAvailable && widest <= safeMaxWidth
            };
            if (last.fits) return last;
            if (scale <= minScale) return { ...last, scale: minScale };

            const shrink = Math.max(blockHeight / safeAvailable, widest / safeMaxWidth, 1.02);
            scale = Math.max(minScale, (scale / shrink) * 0.995);
        }
        return last;
    }

    global.TypeFrameLayout = {
        screenshotLayoutBox,
        layoutTypeFrame,
        coverSourceRect,
        TEXT_WRAP_SIDE_INSET,
        textBlockMaxWidth,
        wrapLines,
        TEXT_DEVICE_GAP_RATIO,
        fitTextBlock
    };
})(typeof globalThis !== 'undefined' ? globalThis : this);
