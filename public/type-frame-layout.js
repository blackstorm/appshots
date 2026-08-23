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

    global.TypeFrameLayout = {
        screenshotLayoutBox,
        layoutTypeFrame,
        coverSourceRect,
        TEXT_WRAP_SIDE_INSET,
        textBlockMaxWidth,
        wrapLines
    };
})(typeof globalThis !== 'undefined' ? globalThis : this);
