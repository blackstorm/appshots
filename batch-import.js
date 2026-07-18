// Batch import: screenshots folder + copy YAML for automation-friendly workflows.
// Works in browser (webkitdirectory) and Tauri when available.

const BAOBAO_APP_LOCALES = [
    'en', 'de-DE', 'fr-FR', 'es-ES', 'ja', 'ko', 'pt-BR', 'it-IT', 'nl-NL',
    'zh-TW', 'zh-CN', 'tr-TR', 'ru-RU', 'pl-PL', 'sv-SE', 'da-DK', 'nb-NO', 'fi-FI'
];

/** Map baobaorili / folder locale codes → appshots project language codes */
const LOCALE_TO_PROJECT = {
    'en': 'en',
    'en-us': 'en',
    'en-US': 'en',
    'zh': 'zh',
    'zh-cn': 'zh',
    'zh-CN': 'zh',
    'zh-hans': 'zh',
    'zh-tw': 'zh-tw',
    'zh-TW': 'zh-tw',
    'zh-hant': 'zh-tw',
    'de': 'de',
    'de-de': 'de',
    'de-DE': 'de',
    'fr': 'fr',
    'fr-fr': 'fr',
    'fr-FR': 'fr',
    'es': 'es',
    'es-es': 'es',
    'es-ES': 'es',
    'ja': 'ja',
    'ko': 'ko',
    'pt': 'pt',
    'pt-br': 'pt-br',
    'pt-BR': 'pt-br',
    'it': 'it',
    'it-it': 'it',
    'it-IT': 'it',
    'nl': 'nl',
    'nl-nl': 'nl',
    'nl-NL': 'nl',
    'tr': 'tr',
    'tr-tr': 'tr',
    'tr-TR': 'tr',
    'ru': 'ru',
    'ru-ru': 'ru',
    'ru-RU': 'ru',
    'pl': 'pl',
    'pl-pl': 'pl',
    'pl-PL': 'pl',
    'sv': 'sv',
    'sv-se': 'sv',
    'sv-SE': 'sv',
    'da': 'da',
    'da-dk': 'da',
    'da-DK': 'da',
    'no': 'no',
    'nb': 'no',
    'nb-no': 'no',
    'nb-NO': 'no',
    'fi': 'fi',
    'fi-fi': 'fi',
    'fi-FI': 'fi'
};

const SIZE_FOLDER_RE = /^(5\.5|6\.5|6\.7|6\.9|5_5|6_5|6_7|6_9)$/;
const SCREENSHOT_INDEX_RE = /(?:^|[_\-\s.])(?:screenshot[-_]?|shot[-_]?|screen[-_]?)?0*(\d+)(?:\.[a-z0-9]+)?$/i;
const IMAGE_EXT_RE = /\.(png|jpe?g|webp|gif)$/i;

/**
 * Minimal YAML subset parser for copy files (maps + nested maps + quoted strings).
 * Enough for tooling/screenshots/copy/*.yml — not a full YAML implementation.
 */
function parseCopyYaml(text) {
    const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/);
    const root = {};
    const stack = [{ indent: -1, value: root }];

    const unquote = (raw) => {
        const s = raw.trim();
        if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
            return s.slice(1, -1).replace(/\\"/g, '"').replace(/\\n/g, '\n');
        }
        return s;
    };

    for (let raw of lines) {
        if (!raw.trim() || raw.trim().startsWith('#')) continue;
        // strip inline comments only when not inside quotes (simple)
        const indent = raw.match(/^ */)[0].length;
        let line = raw.trim();
        if (line.startsWith('- ')) {
            // list item: "- id: foo" or "- foo"
            const item = line.slice(2).trim();
            while (stack.length > 1 && indent <= stack[stack.length - 1].indent) {
                stack.pop();
            }
            const parent = stack[stack.length - 1].value;
            if (!Array.isArray(parent)) {
                // ignore unexpected list under non-array
                continue;
            }
            if (item.includes(':')) {
                const [k, ...rest] = item.split(':');
                const obj = {};
                obj[k.trim()] = unquote(rest.join(':').trim() || '');
                parent.push(obj);
                stack.push({ indent, value: obj });
            } else {
                parent.push(unquote(item));
            }
            continue;
        }

        if (!line.includes(':')) continue;
        const colon = line.indexOf(':');
        const key = line.slice(0, colon).trim();
        const valRaw = line.slice(colon + 1).trim();

        while (stack.length > 1 && indent <= stack[stack.length - 1].indent) {
            stack.pop();
        }
        const parent = stack[stack.length - 1].value;
        if (Array.isArray(parent)) continue;

        if (valRaw === '' || valRaw === '|' || valRaw === '>') {
            // nested map or list — peek next non-empty
            let nextIndent = null;
            let nextIsList = false;
            for (let j = lines.indexOf(raw) + 1; j < lines.length; j++) {
                const n = lines[j];
                if (!n.trim() || n.trim().startsWith('#')) continue;
                nextIndent = n.match(/^ */)[0].length;
                nextIsList = n.trim().startsWith('- ');
                break;
            }
            if (nextIsList && nextIndent !== null && nextIndent > indent) {
                parent[key] = [];
                stack.push({ indent, value: parent[key] });
            } else {
                parent[key] = {};
                stack.push({ indent, value: parent[key] });
            }
        } else {
            parent[key] = unquote(valRaw);
        }
    }

    return root;
}

function normalizeProjectLang(code) {
    if (!code) return null;
    const raw = String(code).trim();
    if (LOCALE_TO_PROJECT[raw]) return LOCALE_TO_PROJECT[raw];
    const lower = raw.toLowerCase();
    if (LOCALE_TO_PROJECT[lower]) return LOCALE_TO_PROJECT[lower];
    // try replacing underscore
    const dashed = lower.replace(/_/g, '-');
    if (LOCALE_TO_PROJECT[dashed]) return LOCALE_TO_PROJECT[dashed];
    return lower;
}

function ensureAppLocalesInLanguageTables() {
    // Extend global languageFlags / languageNames when present
    if (typeof languageFlags === 'undefined' || typeof languageNames === 'undefined') return;

    const extras = {
        'en': { flag: '🇺🇸', name: 'English (US)' },
        'de': { flag: '🇩🇪', name: 'German' },
        'de-de': { flag: '🇩🇪', name: 'German' },
        'fr': { flag: '🇫🇷', name: 'French' },
        'es': { flag: '🇪🇸', name: 'Spanish' },
        'ja': { flag: '🇯🇵', name: 'Japanese' },
        'ko': { flag: '🇰🇷', name: 'Korean' },
        'pt-br': { flag: '🇧🇷', name: 'Portuguese (BR)' },
        'it': { flag: '🇮🇹', name: 'Italian' },
        'nl': { flag: '🇳🇱', name: 'Dutch' },
        'zh': { flag: '🇨🇳', name: 'Chinese (Simplified)' },
        'zh-tw': { flag: '🇹🇼', name: 'Chinese (Traditional)' },
        'tr': { flag: '🇹🇷', name: 'Turkish' },
        'ru': { flag: '🇷🇺', name: 'Russian' },
        'pl': { flag: '🇵🇱', name: 'Polish' },
        'sv': { flag: '🇸🇪', name: 'Swedish' },
        'da': { flag: '🇩🇰', name: 'Danish' },
        'no': { flag: '🇳🇴', name: 'Norwegian' },
        'fi': { flag: '🇫🇮', name: 'Finnish' }
    };

    // Prefer short project codes; also accept dotted long forms as aliases via LOCALE_TO_PROJECT
    Object.entries(extras).forEach(([code, meta]) => {
        if (!languageFlags[code]) languageFlags[code] = meta.flag;
        if (!languageNames[code]) languageNames[code] = meta.name;
    });

    // Map long codes to flags for display if user adds them directly
    ['de-DE', 'fr-FR', 'es-ES', 'pt-BR', 'it-IT', 'nl-NL', 'zh-CN', 'zh-TW',
        'tr-TR', 'ru-RU', 'pl-PL', 'sv-SE', 'da-DK', 'nb-NO', 'fi-FI'].forEach((code) => {
        const short = normalizeProjectLang(code);
        if (short && languageFlags[short]) {
            languageFlags[code] = languageFlags[short];
            languageNames[code] = languageNames[short] || code;
        }
    });
}

function detectPreferredSizeFolder(topLevelDirs) {
    const sizes = topLevelDirs.filter((d) => SIZE_FOLDER_RE.test(d));
    if (sizes.length === 0) return null;
    const preferred = ['6.9', '6.7', '6.5', '5.5'];
    for (const p of preferred) {
        if (sizes.includes(p)) return p;
        const alt = p.replace('.', '_');
        if (sizes.includes(alt)) return alt;
    }
    return sizes.sort()[0];
}

/**
 * Parse FileList (webkitdirectory) into:
 * { byLang: { en: [{index, name, file}], ... }, sizeUsed, warnings }
 */
function parseScreenshotFolderFiles(fileList) {
    const files = Array.from(fileList || []).filter((f) => IMAGE_EXT_RE.test(f.name));
    const warnings = [];
    if (files.length === 0) {
        return { byLang: {}, sizeUsed: null, warnings: ['No image files found in the selected folder.'] };
    }

    // Detect structure from webkitRelativePath
    const paths = files.map((f) => ({
        file: f,
        rel: (f.webkitRelativePath || f.name).replace(/\\/g, '/')
    }));

    const firstParts = paths.map((p) => p.rel.split('/').filter(Boolean));
    // Drop root folder name (always first segment from webkitdirectory)
    const stripped = firstParts.map((parts) => (parts.length > 1 ? parts.slice(1) : parts));

    const topDirs = [...new Set(stripped.map((p) => p[0]).filter(Boolean))];
    const sizeUsed = detectPreferredSizeFolder(topDirs);

    const byLang = {};

    for (let i = 0; i < paths.length; i++) {
        const { file } = paths[i];
        let parts = stripped[i];
        if (!parts || parts.length === 0) continue;

        // If size folders at top, only take preferred size
        if (sizeUsed && SIZE_FOLDER_RE.test(parts[0])) {
            if (parts[0] !== sizeUsed) continue;
            parts = parts.slice(1);
        }

        // Expect: <lang>/<file> or <lang>/<...>/<file>
        if (parts.length < 2) {
            warnings.push(`Skipped (need language folder): ${file.name}`);
            continue;
        }

        const langRaw = parts[0];
        const lang = normalizeProjectLang(langRaw);
        if (!lang) {
            warnings.push(`Unknown language folder: ${langRaw}`);
            continue;
        }

        const base = parts[parts.length - 1];
        const index = resolveScreenshotIndex(base, parts);
        if (index == null) {
            warnings.push(`Could not map order for: ${langRaw}/${base}`);
            continue;
        }

        if (!byLang[lang]) byLang[lang] = [];
        byLang[lang].push({ index, name: base, file, lang });
    }

    // Sort each language by index
    Object.keys(byLang).forEach((lang) => {
        byLang[lang].sort((a, b) => a.index - b.index);
    });

    return { byLang, sizeUsed, warnings };
}

function resolveScreenshotIndex(filename, pathParts) {
    // screenshot-1.png, 01.png, 1-home.png
    const m = filename.match(SCREENSHOT_INDEX_RE);
    if (m) return Math.max(0, parseInt(m[1], 10) - 1);

    // Leading digits: 01-home-timeline.png
    const lead = filename.match(/^0*(\d+)/);
    if (lead) return Math.max(0, parseInt(lead[1], 10) - 1);

    // Page id stem match against known order from window.BATCH_PAGE_ORDER if set
    const stem = filename.replace(IMAGE_EXT_RE, '').toLowerCase();
    const order = window.BATCH_PAGE_ORDER || [];
    const byId = order.findIndex((id) => id.toLowerCase() === stem || stem.endsWith(id.toLowerCase()));
    if (byId >= 0) return byId;

    // path contains page id
    for (let i = 0; i < order.length; i++) {
        if (pathParts.some((p) => p.toLowerCase() === order[i].toLowerCase())) return i;
    }

    return null;
}

/**
 * Parse copy YAML file(s) into:
 * { locales: { zh: { brand, pages: { id: {title, subtitle} } } }, pageOrder: [], warnings }
 */
function parseCopyImportFiles(fileContents) {
    // fileContents: [{ name, text }]
    const warnings = [];
    const locales = {};
    let pageOrder = [];

    for (const { name, text } of fileContents) {
        let data;
        try {
            data = parseCopyYaml(text);
        } catch (e) {
            warnings.push(`Failed to parse ${name}: ${e.message}`);
            continue;
        }

        // index.yml: pages list
        if (Array.isArray(data.pages) && data.pages[0] && (data.pages[0].id || typeof data.pages[0] === 'object')) {
            pageOrder = data.pages.map((p) => (typeof p === 'string' ? p : p.id)).filter(Boolean);
            continue;
        }

        // multi-locale root: { "zh-CN": { brand, pages }, en: {...} }
        const looksMulti = Object.keys(data).some((k) => data[k] && typeof data[k] === 'object' && data[k].pages);
        if (looksMulti && !data.locale && !data.pages?.['home-timeline'] && !data.brand) {
            // careful: single-locale also has pages map
        }

        // single locale file
        if (data.pages && typeof data.pages === 'object' && !Array.isArray(data.pages)) {
            const localeKey = data.locale || name.replace(/\.(ya?ml|txt|md)$/i, '');
            const lang = normalizeProjectLang(localeKey);
            if (!lang) {
                warnings.push(`Unknown locale in ${name}: ${localeKey}`);
                continue;
            }
            locales[lang] = {
                brand: data.brand || '',
                pages: data.pages,
                sourceLocale: localeKey
            };
            if (!pageOrder.length) pageOrder = Object.keys(data.pages);
            continue;
        }

        // multi-locale map without array pages
        let multiCount = 0;
        for (const [k, v] of Object.entries(data)) {
            if (v && typeof v === 'object' && v.pages && typeof v.pages === 'object' && !Array.isArray(v.pages)) {
                const lang = normalizeProjectLang(k);
                if (!lang) continue;
                locales[lang] = { brand: v.brand || '', pages: v.pages, sourceLocale: k };
                if (!pageOrder.length) pageOrder = Object.keys(v.pages);
                multiCount++;
            }
        }
        if (multiCount === 0) {
            warnings.push(`No pages found in ${name}`);
        }
    }

    return { locales, pageOrder, warnings };
}

function readFileAsText(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsText(file);
    });
}

function readFileAsDataURL(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(file);
    });
}

function loadImageFromDataURL(dataUrl) {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src = dataUrl;
    });
}

/**
 * Apply parsed screenshots into state (replace by index + language).
 * Creates blank screenshots if needed.
 */
async function applyBatchScreenshots(byLang, options = {}) {
    const { replaceExisting = true, createMissingSlots = true } = options;
    let maxIndex = -1;
    Object.values(byLang).forEach((list) => {
        list.forEach((item) => {
            if (item.index > maxIndex) maxIndex = item.index;
        });
    });

    // Ensure languages exist
    Object.keys(byLang).forEach((lang) => {
        if (typeof addProjectLanguage === 'function' && !state.projectLanguages.includes(lang)) {
            addProjectLanguage(lang);
        }
    });

    // Ensure screenshot slots
    if (createMissingSlots) {
        while (state.screenshots.length <= maxIndex) {
            createNewScreenshot(null, null, `Screen ${state.screenshots.length + 1}`, state.projectLanguages[0] || 'en', 'iPhone');
        }
    }

    let applied = 0;
    for (const [lang, list] of Object.entries(byLang)) {
        for (const item of list) {
            if (item.index >= state.screenshots.length) continue;
            const dataUrl = await readFileAsDataURL(item.file);
            const img = await loadImageFromDataURL(dataUrl);
            const shot = state.screenshots[item.index];
            if (!shot.localizedImages) shot.localizedImages = {};
            if (!replaceExisting && shot.localizedImages[lang]?.image) continue;
            shot.localizedImages[lang] = { image: img, src: dataUrl, name: item.name };
            // legacy
            if (!shot.image) shot.image = img;
            applied++;
        }
    }

    if (typeof updateScreenshotList === 'function') updateScreenshotList();
    if (typeof loadTextUIFromScreenshot === 'function') loadTextUIFromScreenshot();
    if (typeof updateCanvas === 'function') updateCanvas();
    if (typeof saveState === 'function') saveState();
    return applied;
}

/**
 * Apply copy titles/subtitles by page order → screenshot index.
 */
function applyBatchCopy(localesMap, pageOrder, options = {}) {
    const { enableText = true } = options;
    if (!pageOrder || !pageOrder.length) {
        // fallback to first locale page keys
        const first = Object.values(localesMap)[0];
        pageOrder = first ? Object.keys(first.pages) : [];
    }
    window.BATCH_PAGE_ORDER = pageOrder.slice();

    // Ensure languages + slots
    Object.keys(localesMap).forEach((lang) => {
        if (typeof addProjectLanguage === 'function' && !state.projectLanguages.includes(lang)) {
            addProjectLanguage(lang);
        }
    });

    while (state.screenshots.length < pageOrder.length) {
        createNewScreenshot(null, null, pageOrder[state.screenshots.length] || `Screen ${state.screenshots.length + 1}`, state.projectLanguages[0] || 'en', 'iPhone');
    }

    let applied = 0;
    for (const [lang, pack] of Object.entries(localesMap)) {
        pageOrder.forEach((pageId, index) => {
            if (index >= state.screenshots.length) return;
            const entry = pack.pages[pageId];
            if (!entry) return;
            const shot = state.screenshots[index];
            if (!shot.text) return;
            if (enableText) {
                shot.text.headlineEnabled = true;
                shot.text.subheadlineEnabled = true;
            }
            if (!shot.text.headlines) shot.text.headlines = {};
            if (!shot.text.subheadlines) shot.text.subheadlines = {};
            if (!shot.text.headlineLanguages.includes(lang)) shot.text.headlineLanguages.push(lang);
            if (!shot.text.subheadlineLanguages.includes(lang)) shot.text.subheadlineLanguages.push(lang);
            if (entry.title != null) {
                shot.text.headlines[lang] = String(entry.title);
                applied++;
            }
            if (entry.subtitle != null) {
                shot.text.subheadlines[lang] = String(entry.subtitle);
                applied++;
            }
            // optional: store brand on first screen only
            if (index === 0 && pack.brand && entry.title == null) {
                // no-op
            }
        });
    }

    if (typeof loadTextUIFromScreenshot === 'function') loadTextUIFromScreenshot();
    if (typeof updateScreenshotList === 'function') updateScreenshotList();
    if (typeof updateLanguageMenu === 'function') updateLanguageMenu();
    if (typeof updateCanvas === 'function') updateCanvas();
    if (typeof saveState === 'function') saveState();
    return applied;
}

function showBatchImportModal() {
    const modal = document.getElementById('batch-import-modal');
    if (modal) modal.classList.add('visible');
    const log = document.getElementById('batch-import-log');
    if (log) log.innerHTML = '<p class="batch-import-hint">Choose a screenshots folder and/or copy YAML files, review the plan, then apply.</p>';
}

function closeBatchImportModal() {
    const modal = document.getElementById('batch-import-modal');
    if (modal) modal.classList.remove('visible');
}

function setBatchLog(html) {
    const log = document.getElementById('batch-import-log');
    if (log) log.innerHTML = html;
}

function appendBatchLog(line, cls = '') {
    const log = document.getElementById('batch-import-log');
    if (!log) return;
    const p = document.createElement('p');
    if (cls) p.className = cls;
    p.textContent = line;
    log.appendChild(p);
}

// Pending plans stored for confirm
window.__batchShotPlan = null;
window.__batchCopyPlan = null;

async function onBatchScreenshotsFolderSelected(fileList) {
    const plan = parseScreenshotFolderFiles(fileList);
    window.__batchShotPlan = plan;
    const langs = Object.keys(plan.byLang);
    let total = 0;
    langs.forEach((l) => { total += plan.byLang[l].length; });

    let html = `<p><strong>Screenshots plan</strong></p>`;
    if (plan.sizeUsed) html += `<p>Using size folder: <code>${plan.sizeUsed}</code></p>`;
    html += `<p>Languages: ${langs.map((l) => `${languageFlags?.[l] || ''} ${l} (${plan.byLang[l].length})`).join(', ') || 'none'}</p>`;
    html += `<p>Images mapped: <strong>${total}</strong></p>`;
    if (plan.warnings.length) {
        html += `<p class="batch-warn">${plan.warnings.slice(0, 8).map((w) => escapeHtml(w)).join('<br>')}</p>`;
        if (plan.warnings.length > 8) html += `<p class="batch-warn">…and ${plan.warnings.length - 8} more</p>`;
    }
    setBatchLog(html);
}

async function onBatchCopyFilesSelected(fileList) {
    const files = Array.from(fileList || []).filter((f) => /\.(ya?ml|txt|md)$/i.test(f.name) || f.name === 'index.yml');
    if (!files.length) {
        setBatchLog('<p class="batch-warn">No YAML files found. Select a folder of <code>*.yml</code> or multi-select locale files.</p>');
        return;
    }
    const contents = [];
    for (const f of files) {
        // skip non-copy
        if (/index\.ya?ml$/i.test(f.name) || f.webkitRelativePath?.includes('/index.yml')) {
            contents.push({ name: f.name, text: await readFileAsText(f) });
            continue;
        }
        if (/\.ya?ml$/i.test(f.name) || /copy/i.test(f.webkitRelativePath || '')) {
            contents.push({ name: f.name, text: await readFileAsText(f) });
        }
    }
    // If directory pick included many files, prefer yml only
    if (!contents.length) {
        for (const f of Array.from(fileList)) {
            if (/\.ya?ml$/i.test(f.name)) contents.push({ name: f.name, text: await readFileAsText(f) });
        }
    }

    const plan = parseCopyImportFiles(contents);
    window.__batchCopyPlan = plan;

    const langs = Object.keys(plan.locales);
    let html = `<p><strong>Copy / titles plan</strong></p>`;
    html += `<p>Locales: ${langs.map((l) => `${languageFlags?.[l] || ''} ${l}`).join(', ') || 'none'}</p>`;
    html += `<p>Pages: ${(plan.pageOrder || []).map((p) => `<code>${p}</code>`).join(', ') || '—'}</p>`;
    if (plan.warnings.length) {
        html += `<p class="batch-warn">${plan.warnings.map((w) => escapeHtml(w)).join('<br>')}</p>`;
    }
    // sample zh or en
    const sampleLang = plan.locales.zh ? 'zh' : (plan.locales.en ? 'en' : langs[0]);
    if (sampleLang && plan.locales[sampleLang]) {
        html += `<p class="batch-sample">Sample (${sampleLang}):</p><ul class="batch-sample-list">`;
        (plan.pageOrder || Object.keys(plan.locales[sampleLang].pages)).slice(0, 4).forEach((pid) => {
            const e = plan.locales[sampleLang].pages[pid];
            if (!e) return;
            html += `<li><code>${pid}</code> — <b>${escapeHtml(e.title || '')}</b> / ${escapeHtml(e.subtitle || '')}</li>`;
        });
        html += '</ul>';
    }
    setBatchLog(html);
}

function escapeHtml(s) {
    return String(s)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

async function applyBatchImportPlans() {
    const shot = window.__batchShotPlan;
    const copy = window.__batchCopyPlan;
    if (!shot && !copy) {
        setBatchLog('<p class="batch-warn">Nothing to apply. Select a screenshots folder and/or copy YAML first.</p>');
        return;
    }

    let msg = '';
    if (copy && Object.keys(copy.locales).length) {
        const n = applyBatchCopy(copy.locales, copy.pageOrder);
        msg += `Applied ${n} title/subtitle fields across ${Object.keys(copy.locales).length} language(s).\n`;
    }
    if (shot && Object.keys(shot.byLang).length) {
        const n = await applyBatchScreenshots(shot.byLang);
        msg += `Applied ${n} screenshot image(s) across ${Object.keys(shot.byLang).length} language(s).`;
        if (shot.sizeUsed) msg += ` (size ${shot.sizeUsed})`;
        msg += '\n';
    }

    setBatchLog(`<p class="batch-ok">${escapeHtml(msg).replace(/\n/g, '<br>')}</p>`);
    if (typeof showAppAlert === 'function') {
        await showAppAlert(msg.trim() || 'Done', 'info');
    }
}

function ensureBaobaoProjectLanguages() {
    ensureAppLocalesInLanguageTables();
    // Optionally seed project with all app locales — do not force, only ensure tables support them
}

function initBatchImportUI() {
    if (typeof document === 'undefined' || typeof document.getElementById !== 'function') return;
    ensureBaobaoProjectLanguages();

    const openBtn = document.getElementById('batch-import-btn');
    if (openBtn) openBtn.addEventListener('click', showBatchImportModal);

    const closeBtn = document.getElementById('batch-import-close');
    if (closeBtn) closeBtn.addEventListener('click', closeBatchImportModal);

    const cancelBtn = document.getElementById('batch-import-cancel');
    if (cancelBtn) cancelBtn.addEventListener('click', closeBatchImportModal);

    const applyBtn = document.getElementById('batch-import-apply');
    if (applyBtn) applyBtn.addEventListener('click', () => applyBatchImportPlans());

    const shotInput = document.getElementById('batch-screenshots-input');
    if (shotInput) {
        shotInput.addEventListener('change', (e) => {
            onBatchScreenshotsFolderSelected(e.target.files);
            e.target.value = '';
        });
    }

    const copyInput = document.getElementById('batch-copy-input');
    if (copyInput) {
        copyInput.addEventListener('change', (e) => {
            onBatchCopyFilesSelected(e.target.files);
            e.target.value = '';
        });
    }

    // Default page order for name-based matching (baobaorili marketing set)
    window.BATCH_PAGE_ORDER = [
        'home-timeline',
        'record-breastfeeding',
        'home-overview',
        'home-overview-expanded',
        'stats-7days',
        'growth-curve',
        'todos',
        'family'
    ];
}

// Auto-init when DOM ready (app.js may load first)
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initBatchImportUI);
} else {
    // delay slightly so languageFlags exists
    setTimeout(initBatchImportUI, 0);
}
