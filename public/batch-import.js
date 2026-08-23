// Batch import: match folder languages → project languages (screenshots + copy YAML).
// Project has N languages selected → auto-match N language dirs / locale YAML files in the folder.
// Device size folders (5.5 / 6.9 / …) are optional path noise only — never a match key.
//
// Matcher version (shown in plan UI so you can confirm the app loaded this file):
const BATCH_IMPORT_MATCHER_VERSION = '2026-08-23-cap-to-project-slots';

function isTauriRuntime() {
    return Boolean(window.__TAURI__?.dialog?.open && window.__TAURI__?.fs);
}

/**
 * Map folder / YAML locale tokens → comparable canonical form.
 * Portuguese: App Store / capture use pt-BR; project UI often has short `pt` — both → `pt`.
 * Chinese: zh-CN → zh, zh-TW → zh-tw (must stay distinct).
 */
const LOCALE_TO_PROJECT = {
    'en': 'en',
    'en-us': 'en',
    'en-US': 'en',
    'en-gb': 'en-gb',
    'en-GB': 'en-gb',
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
    // pt / pt-BR / pt-br all compare as `pt` (one Portuguese in store capture tree)
    'pt': 'pt',
    'pt-br': 'pt',
    'pt-BR': 'pt',
    'pt-pt': 'pt',
    'pt-PT': 'pt',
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
    'nn': 'no',
    'nn-no': 'no',
    'fi': 'fi',
    'fi-fi': 'fi',
    'fi-FI': 'fi'
};

const SIZE_FOLDER_RE = /^(5\.5|6\.1|6\.3|6\.5|6\.7|6\.9|5_5|6_1|6_3|6_5|6_7|6_9)$/;
/** Optional numeric order in filename only (screenshot-1.png, 01-home.png) — not product-specific. */
const SCREENSHOT_INDEX_RE = /(?:^|[_\-\s.])(?:screenshot[-_]?|shot[-_]?|screen[-_]?)?0*(\d+)(?:\.[a-z0-9]+)?$/i;
const IMAGE_EXT_RE = /\.(png|jpe?g|webp|gif)$/i;
const YAML_EXT_RE = /\.(ya?ml)$/i;

/** Basename without extension, lowercased — the generic slot key. */
function imageStem(filename) {
    return String(filename || '')
        .replace(/^.*\//, '')
        .replace(IMAGE_EXT_RE, '')
        .toLowerCase();
}

function naturalCompare(a, b) {
    return String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: 'base' });
}

/** Optional sort key from digits in the name; null if name is not number-based. */
function numericOrderFromFilename(filename) {
    const base = String(filename || '').replace(/^.*\//, '');
    const m = base.match(SCREENSHOT_INDEX_RE);
    if (m) return parseInt(m[1], 10);
    const lead = base.match(/^0*(\d+)(?:[_\-.]|$)/);
    if (lead) return parseInt(lead[1], 10);
    return null;
}

/** Stems known on an existing project screenshot (display name + localized file names). */
function screenshotStemKeys(shot) {
    const keys = new Set();
    if (!shot) return keys;
    if (shot.name) keys.add(imageStem(shot.name));
    if (shot.localizedImages) {
        Object.values(shot.localizedImages).forEach((li) => {
            if (li?.name) keys.add(imageStem(li.name));
        });
    }
    return keys;
}

/** Find existing project slot whose name matches this stem; -1 if none. */
function findProjectSlotByStem(stem) {
    if (typeof state === 'undefined' || !Array.isArray(state.screenshots)) return -1;
    const s = imageStem(stem);
    for (let i = 0; i < state.screenshots.length; i++) {
        if (screenshotStemKeys(state.screenshots[i]).has(s)) return i;
    }
    return -1;
}

function projectSlotCount() {
    return (typeof state !== 'undefined' && Array.isArray(state.screenshots))
        ? state.screenshots.length
        : 0;
}

/** Create new screenshot slots from import only when the project has none yet. */
function shouldCreateMissingSlots() {
    return projectSlotCount() === 0;
}

/**
 * Assign each unique filename stem a slot index.
 * 1) Prefer existing project screenshots with the same name
 * 2) Remaining stems: unused existing slots (numeric / natural order)
 * 3) If the project already has slots, extra stems are skipped — Appshots is
 *    the source of truth; import never grows the list.
 * Empty projects (0 slots) still assign indices 0..n-1 so first import can fill.
 */
function assignStemIndices(stems) {
    const unique = [...new Set(stems.map(imageStem).filter(Boolean))];
    const stemToIndex = {};
    const used = new Set();
    const skippedStems = [];
    const slotCap = projectSlotCount() > 0 ? projectSlotCount() : null;

    unique.forEach((stem) => {
        const existing = findProjectSlotByStem(stem);
        if (existing >= 0 && !used.has(existing)) {
            stemToIndex[stem] = existing;
            used.add(existing);
        }
    });

    const remaining = unique.filter((stem) => stemToIndex[stem] === undefined);
    remaining.sort((a, b) => {
        const na = numericOrderFromFilename(a);
        const nb = numericOrderFromFilename(b);
        if (na != null && nb != null && na !== nb) return na - nb;
        if (na != null && nb == null) return -1;
        if (na == null && nb != null) return 1;
        return naturalCompare(a, b);
    });

    let next = 0;
    remaining.forEach((stem) => {
        while (used.has(next)) next++;
        if (slotCap != null && next >= slotCap) {
            skippedStems.push(stem);
            return;
        }
        stemToIndex[stem] = next;
        used.add(next);
        next++;
    });

    return { stemToIndex, skippedStems };
}

/**
 * Minimal YAML subset parser for copy files (maps + nested maps + quoted strings).
 * Enough for artifacts/appstore/copys/*.yml — not a full YAML implementation.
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
        const indent = raw.match(/^ */)[0].length;
        let line = raw.trim();
        if (line.startsWith('- ')) {
            const item = line.slice(2).trim();
            while (stack.length > 1 && indent <= stack[stack.length - 1].indent) {
                stack.pop();
            }
            const parent = stack[stack.length - 1].value;
            if (!Array.isArray(parent)) continue;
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

/**
 * Languages where region/script changes meaning (must not collapse zh-TW → zh).
 * Portuguese is NOT here: pt-BR and pt are treated as the same store language.
 */
const MULTI_VARIANT_PRIMARY = new Set(['zh', 'en']);

/** Normalize unicode dashes/underscores to ASCII hyphen; strip ZWSP etc. */
function sanitizeLocaleToken(code) {
    return String(code || '')
        .replace(/[\u200B-\u200D\uFEFF]/g, '')
        .trim()
        .replace(/\\/g, '/')
        .replace(/[\u2010-\u2015\u2212\uFE58\uFE63\uFF0D]/g, '-')
        .replace(/_/g, '-');
}

/**
 * Normalize any locale token to a comparable form.
 * Examples: ru-RU → ru, pt-BR → pt, de-DE → de, zh-CN → zh, zh-TW → zh-tw, nb-NO → no.
 */
function normalizeProjectLang(code) {
    if (!code) return null;
    const raw = sanitizeLocaleToken(code);
    if (!raw) return null;
    if (LOCALE_TO_PROJECT[raw]) return LOCALE_TO_PROJECT[raw];

    const dashed = raw.toLowerCase();
    if (LOCALE_TO_PROJECT[dashed]) return LOCALE_TO_PROJECT[dashed];

    // Case variants of known keys (Pt-BR, RU-ru, …)
    for (const [k, v] of Object.entries(LOCALE_TO_PROJECT)) {
        if (k.toLowerCase() === dashed) return v;
    }

    const parts = dashed.split('-').filter(Boolean);
    const primary = parts[0] || dashed;

    // Known multi-variant with region/script: keep full dashed form unless mapped above
    if (parts.length > 1 && MULTI_VARIANT_PRIMARY.has(primary)) {
        return dashed;
    }

    // Primary mapped (nb → no, ru → ru, pt → pt)
    if (LOCALE_TO_PROJECT[primary]) return LOCALE_TO_PROJECT[primary];

    // Unknown single-variant region tag → primary (xx-YY → xx)
    if (parts.length > 1 && !MULTI_VARIANT_PRIMARY.has(primary)) {
        return primary;
    }
    return dashed;
}

/** Project language codes as selected in the app (preserve order & canonical form). */
function getProjectLanguages() {
    if (typeof state !== 'undefined' && Array.isArray(state.projectLanguages) && state.projectLanguages.length) {
        return state.projectLanguages.map((l) => sanitizeLocaleToken(l)).filter(Boolean);
    }
    return ['en'];
}

/**
 * Score how well a folder/file locale token matches a project language code.
 * Higher is better; 0 = no match.
 *
 * Explicitly supports: ru-RU ↔ ru, pt-BR ↔ pt, de-DE ↔ de, zh-CN ↔ zh
 * (not zh-TW ↔ zh).
 */
function localeMatchScore(token, projectLang) {
    if (!token || !projectLang) return 0;
    const raw = sanitizeLocaleToken(token);
    const pl = sanitizeLocaleToken(projectLang);
    const tokenLower = raw.toLowerCase();
    const plLower = pl.toLowerCase();
    const tokenNorm = normalizeProjectLang(raw);
    const plNorm = normalizeProjectLang(pl);

    if (!tokenNorm || !plNorm) return 0;

    // Exact string
    if (raw === pl || tokenLower === plLower) return 100;
    // Same canonical form (ru-RU↔ru, pt-BR↔pt, zh-CN↔zh)
    if (tokenNorm === plNorm) return 90;
    // Primary-only soft match for single-variant langs:
    // folder "pt-BR" / "ru-RU" vs project "pt" / "ru"
    const tokenPrimary = tokenNorm.split('-')[0];
    const plPrimary = plNorm.split('-')[0];
    if (
        tokenPrimary &&
        tokenPrimary === plPrimary &&
        !MULTI_VARIANT_PRIMARY.has(tokenPrimary)
    ) {
        return 70;
    }
    return 0;
}

/**
 * All project language codes that match a folder/YAML locale token.
 * If the project has BOTH `ru` and `ru-RU` (or `pt` and `pt-br`), a single
 * `ru-RU.yml` / `pt-BR/` source fills **every** equivalent project language.
 * zh vs zh-tw stay distinct (different canonical norms).
 */
function matchAllProjectLanguages(folderOrFileLocale) {
    if (!folderOrFileLocale) return [];
    const raw = sanitizeLocaleToken(folderOrFileLocale);
    if (!raw) return [];

    const hits = [];
    for (const pl of getProjectLanguages()) {
        const score = localeMatchScore(raw, pl);
        if (score > 0) hits.push({ pl, score });
    }
    hits.sort((a, b) => b.score - a.score || a.pl.length - b.pl.length);
    return hits.map((h) => h.pl);
}

/**
 * Best single project language for a token (first of matchAll).
 */
function matchToProjectLanguage(folderOrFileLocale) {
    const all = matchAllProjectLanguages(folderOrFileLocale);
    return all[0] || null;
}

/** Project langs that share the same canonical form (duplicates like ru + ru-RU). */
function findEquivalentProjectLanguageGroups() {
    const groups = new Map(); // norm → [project codes]
    for (const pl of getProjectLanguages()) {
        const n = normalizeProjectLang(pl);
        if (!n) continue;
        if (!groups.has(n)) groups.set(n, []);
        groups.get(n).push(pl);
    }
    return [...groups.values()].filter((g) => g.length > 1);
}

/**
 * Resolve path segments from a File (browser webkitdirectory or Tauri path).
 */
function getFilePathParts(file) {
    const relRaw =
        (file && (file.webkitRelativePath || file.relativePath || file.path || file.name)) || '';
    let rel = sanitizeLocaleToken(relRaw).replace(/\\/g, '/');
    // sanitizeLocaleToken lowercases? No - only dash fix. Good.
    rel = String(relRaw || '')
        .replace(/[\u200B-\u200D\uFEFF]/g, '')
        .replace(/\\/g, '/')
        .replace(/[\u2010-\u2015\u2212\uFE58\uFE63\uFF0D]/g, '-');
    let parts = rel.split('/').filter(Boolean);
    // Drop Windows drive "C:"
    if (parts[0] && /^[A-Za-z]:$/.test(parts[0])) parts = parts.slice(1);
    return parts;
}

/**
 * Find a locale directory segment in path parts.
 * Supports: en/a.png | 6.9/en/a.png | screenshots/ru-RU/a.png | abs paths
 * Returns all equivalent project languages for that folder token.
 */
function findLocaleSegment(parts) {
    if (!parts || parts.length < 2) return null;
    // Prefer deepest non-file segment that matches a project language
    for (let i = parts.length - 2; i >= 0; i--) {
        const seg = parts[i];
        if (!seg || SIZE_FOLDER_RE.test(seg)) continue;
        // Skip obvious non-locale path junk
        if (/^(users|home|artifacts|screenshots|appstore|storeshots|volumes|private|var|tmp)$/i.test(seg)) {
            continue;
        }
        const projectLangs = matchAllProjectLanguages(seg);
        if (projectLangs.length) {
            return {
                folderToken: seg,
                projectLangs,
                projectLang: projectLangs[0],
                name: parts[parts.length - 1]
            };
        }
    }
    return null;
}

/** Looks like a BCP47 locale folder name (en, pt-BR, zh-Hans, …). */
function looksLikeLocaleDir(seg) {
    if (!seg || SIZE_FOLDER_RE.test(seg)) return false;
    return /^[a-z]{2,3}([-_][a-zA-Z0-9]{2,8}){0,2}$/i.test(seg);
}

function ensureAppLocalesInLanguageTables() {
    if (typeof languageFlags === 'undefined' || typeof languageNames === 'undefined') return;

    const extras = {
        'en': { flag: '🇺🇸', name: 'English (US)' },
        'de': { flag: '🇩🇪', name: 'German' },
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

    Object.entries(extras).forEach(([code, meta]) => {
        if (!languageFlags[code]) languageFlags[code] = meta.flag;
        if (!languageNames[code]) languageNames[code] = meta.name;
    });

    ['de-DE', 'fr-FR', 'es-ES', 'pt-BR', 'it-IT', 'nl-NL', 'zh-CN', 'zh-TW',
        'tr-TR', 'ru-RU', 'pl-PL', 'sv-SE', 'da-DK', 'nb-NO', 'fi-FI'].forEach((code) => {
        const short = normalizeProjectLang(code);
        if (short && languageFlags[short]) {
            languageFlags[code] = languageFlags[short];
            languageNames[code] = languageNames[short] || code;
        }
    });
}

/**
 * Drop optional leading size segment (5.5 / 6.9 / …) so matching is language-only.
 * Path segments are after the webkitdirectory root name.
 */
function stripOptionalSizePrefix(parts) {
    if (!parts || !parts.length) return parts || [];
    if (SIZE_FOLDER_RE.test(parts[0])) return parts.slice(1);
    return parts;
}

/**
 * Parse FileList (webkitdirectory) into language-matched screenshot plan.
 *
 * Languages: only project-selected langs ↔ folder locale dirs.
 * Screenshots: same **filename** (stem) across langs → same slot.
 *   e.g. en/profile.png + zh-CN/profile.png → one screenshot, two locales.
 * Order: match existing project shot names when possible; else numeric
 *   prefix in filename if any; else natural sort of the name. No hardcoded page list.
 *
 * { byLang, stemOrder, projectLanguages, matched, missing, ignoredFolderLangs, warnings }
 */
function parseScreenshotFolderFiles(fileList) {
    const projectLanguages = getProjectLanguages();
    const files = Array.from(fileList || []).filter((f) => IMAGE_EXT_RE.test(f.name));
    const warnings = [];
    if (files.length === 0) {
        return {
            byLang: {},
            stemOrder: [],
            projectLanguages,
            matched: [],
            missing: projectLanguages.slice(),
            ignoredFolderLangs: [],
            skippedStems: [],
            warnings: ['No image files found in the selected folder.']
        };
    }

    // Pass 1: collect (lang, stem, file). Locale dir may sit anywhere in the path
    // (webkit root/en/…, screenshots/ru-RU/…, absolute Tauri paths, …).
    const collected = []; // { projectLang, folderLang, stem, name, file }
    const seenFolderLangs = new Set();
    let sampleRel = '';

    for (const file of files) {
        const parts = getFilePathParts(file);
        if (!sampleRel) {
            sampleRel =
                file.webkitRelativePath || file.relativePath || file.path || file.name || '';
        }
        if (parts.length < 2) continue; // need at least …/<lang>/<file>

        for (let s = 0; s < parts.length - 1; s++) {
            if (looksLikeLocaleDir(parts[s])) seenFolderLangs.add(parts[s]);
        }

        const hit = findLocaleSegment(parts);
        if (!hit) continue;

        const stem = imageStem(hit.name);
        if (!stem) continue;

        // Fan-out: ru-RU folder → both project `ru` and `ru-RU` if both selected
        for (const projectLang of hit.projectLangs) {
            collected.push({
                projectLang,
                folderLang: hit.folderToken,
                stem,
                name: hit.name,
                file
            });
        }
    }

    // Pass 2: same filename stem → same index (cross-language)
    const { stemToIndex, skippedStems } = assignStemIndices(collected.map((c) => c.stem));
    const stemOrder = Object.entries(stemToIndex)
        .sort((a, b) => a[1] - b[1])
        .map(([stem]) => stem);
    if (skippedStems.length) {
        warnings.push(
            `Ignored extra file(s) not in the project: ${skippedStems.join(', ')}.`
        );
    }

    const byLang = {};
    const duplicateKeys = new Set();

    for (const item of collected) {
        const index = stemToIndex[item.stem];
        if (index == null) continue;

        if (!byLang[item.projectLang]) byLang[item.projectLang] = [];
        const dup = byLang[item.projectLang].find((x) => x.index === index || x.stem === item.stem);
        if (dup) {
            const key = `${item.projectLang}#${item.stem}`;
            if (!duplicateKeys.has(key)) {
                duplicateKeys.add(key);
                warnings.push(`Duplicate ${item.folderLang}/${item.name}; keeping first.`);
            }
            continue;
        }
        byLang[item.projectLang].push({
            index,
            stem: item.stem,
            name: item.name,
            file: item.file,
            lang: item.projectLang,
            folderLang: item.folderLang
        });
    }

    Object.keys(byLang).forEach((lang) => {
        byLang[lang].sort((a, b) => a.index - b.index);
    });

    const matched = projectLanguages.filter((pl) => byLang[pl] && byLang[pl].length > 0);
    const missing = projectLanguages.filter((pl) => !byLang[pl] || byLang[pl].length === 0);
    const ignoredFolderLangs = [...seenFolderLangs].filter((token) => !matchToProjectLanguage(token));
    const equivGroups = findEquivalentProjectLanguageGroups();

    if (equivGroups.length) {
        warnings.push(
            `Project has equivalent language codes (import fills all): ${equivGroups.map((g) => g.join(' ≈ ')).join('; ')}.`
        );
    }

    if (matched.length === 0 && seenFolderLangs.size === 0) {
        warnings.push('No language folders found. Expected: <lang>/<name>.png under the selected root.');
        if (sampleRel) warnings.push(`Sample path: ${sampleRel}`);
    } else if (matched.length === 0) {
        warnings.push(
            `Folder languages (${[...seenFolderLangs].join(', ')}) did not match project languages (${projectLanguages.join(', ')}).`
        );
    }
    if (missing.length) {
        warnings.push(`No folder matched project language(s): ${missing.join(', ')}.`);
    }

    return {
        byLang,
        stemOrder,
        projectLanguages,
        matched,
        missing,
        ignoredFolderLangs,
        seenFolderLangs: [...seenFolderLangs],
        skippedStems,
        matcherVersion: BATCH_IMPORT_MATCHER_VERSION,
        warnings
    };
}

/**
 * Locale token from a copy filename: zh-CN.yml → zh-CN, en.yml → en.
 * index.yml is not a locale file.
 */
function localeTokenFromCopyFilename(name) {
    const base = String(name).replace(/^.*\//, '').replace(/\.(ya?ml|txt|md)$/i, '');
    if (!base || /^index$/i.test(base) || /^readme$/i.test(base)) return null;
    return base;
}

/**
 * Parse copy YAML file(s). Only locales matching project languages are kept.
 * { locales, pageOrder, projectLanguages, matched, missing, ignoredLocales, warnings }
 */
function parseCopyImportFiles(fileContents) {
    const projectLanguages = getProjectLanguages();
    const warnings = [];
    const locales = {};
    let pageOrder = [];
    const seenSourceLocales = new Set();

    for (const { name, text } of fileContents) {
        let data;
        try {
            data = parseCopyYaml(text);
        } catch (e) {
            warnings.push(`Failed to parse ${name}: ${e.message}`);
            continue;
        }

        // index.yml: pages list (order only)
        if (Array.isArray(data.pages) && data.pages[0] && (data.pages[0].id || typeof data.pages[0] === 'object')) {
            pageOrder = data.pages.map((p) => (typeof p === 'string' ? p : p.id)).filter(Boolean);
            continue;
        }

        // single locale file with pages map
        if (data.pages && typeof data.pages === 'object' && !Array.isArray(data.pages)) {
            const localeKey = data.locale || localeTokenFromCopyFilename(name);
            if (!localeKey) {
                warnings.push(`Could not determine locale for ${name}`);
                continue;
            }
            seenSourceLocales.add(localeKey);
            // Fan-out: ru-RU.yml → project `ru` AND `ru-RU` if both selected
            const projectLangs = matchAllProjectLanguages(localeKey);
            for (const projectLang of projectLangs) {
                locales[projectLang] = {
                    brand: data.brand || '',
                    pages: data.pages,
                    sourceLocale: localeKey
                };
            }
            if (!pageOrder.length) pageOrder = Object.keys(data.pages);
            continue;
        }

        // multi-locale map: { "zh-CN": { brand, pages }, en: {...} }
        let multiCount = 0;
        for (const [k, v] of Object.entries(data)) {
            if (v && typeof v === 'object' && v.pages && typeof v.pages === 'object' && !Array.isArray(v.pages)) {
                seenSourceLocales.add(k);
                const projectLangs = matchAllProjectLanguages(k);
                for (const projectLang of projectLangs) {
                    locales[projectLang] = { brand: v.brand || '', pages: v.pages, sourceLocale: k };
                    multiCount++;
                }
                if (!pageOrder.length) pageOrder = Object.keys(v.pages);
            }
        }
        if (multiCount === 0 && !data.pages) {
            warnings.push(`No pages found in ${name}`);
        }
    }

    const matched = projectLanguages.filter((pl) => locales[pl]);
    const missing = projectLanguages.filter((pl) => !locales[pl]);
    const ignoredLocales = [...seenSourceLocales].filter((token) => !matchToProjectLanguage(token));
    const ignoredPages = (projectSlotCount() > 0)
        ? pageOrder.filter((pageId) => findProjectSlotByStem(pageId) < 0)
        : [];
    if (ignoredPages.length) {
        warnings.push(
            `Ignored extra page key(s) not in the project: ${ignoredPages.join(', ')}.`
        );
    }
    const equivGroups = findEquivalentProjectLanguageGroups();

    if (equivGroups.length) {
        warnings.push(
            `Project has equivalent language codes (import fills all): ${equivGroups.map((g) => g.join(' ≈ ')).join('; ')}.`
        );
    }

    if (matched.length === 0 && seenSourceLocales.size === 0) {
        warnings.push('No locale YAML found. Expected files like en.yml, zh-CN.yml matching project languages.');
    } else if (matched.length === 0) {
        warnings.push(
            `YAML locales (${[...seenSourceLocales].join(', ')}) did not match project languages (${projectLanguages.join(', ')}).`
        );
    }
    if (missing.length) {
        warnings.push(`No YAML matched project language(s): ${missing.join(', ')}.`);
    }

    return {
        locales,
        pageOrder,
        projectLanguages,
        matched,
        missing,
        ignoredLocales,
        ignoredPages,
        matcherVersion: BATCH_IMPORT_MATCHER_VERSION,
        warnings
    };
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
 * Ensure screenshot slots exist for planned items; name each slot after the file stem.
 */
function ensureScreenshotSlotsFromPlan(byLang) {
    const byIndex = new Map(); // index → stem (prefer first name seen)
    Object.values(byLang).forEach((list) => {
        list.forEach((item) => {
            if (!byIndex.has(item.index)) {
                byIndex.set(item.index, item.stem || imageStem(item.name));
            }
        });
    });
    if (!byIndex.size) return;

    const maxIndex = Math.max(...byIndex.keys());
    while (state.screenshots.length <= maxIndex) {
        const idx = state.screenshots.length;
        const stem = byIndex.get(idx) || `screen-${idx + 1}`;
        createNewScreenshot(null, null, stem, state.projectLanguages[0] || 'en', 'iPhone');
    }
    // Rename existing empty/generic slots when we know the stem
    byIndex.forEach((stem, index) => {
        const shot = state.screenshots[index];
        if (!shot) return;
        if (!shot.name || /^Blank Screen$/i.test(shot.name) || /^Screen \d+$/i.test(shot.name)) {
            shot.name = stem;
        }
    });
}

/**
 * Apply parsed screenshots into state for matched project languages only.
 * Does not add new project languages. Slots are aligned by filename stem.
 */
async function applyBatchScreenshots(byLang, options = {}) {
    const { replaceExisting = true, createMissingSlots = shouldCreateMissingSlots() } = options;

    if (createMissingSlots) {
        ensureScreenshotSlotsFromPlan(byLang);
    }

    let applied = 0;
    for (const [lang, list] of Object.entries(byLang)) {
        if (!getProjectLanguages().includes(lang) && !matchToProjectLanguage(lang)) continue;
        for (const item of list) {
            if (item.index >= state.screenshots.length) continue;
            const dataUrl = await readFileAsDataURL(item.file);
            const img = await loadImageFromDataURL(dataUrl);
            const shot = state.screenshots[item.index];
            if (!shot.localizedImages) shot.localizedImages = {};
            if (!replaceExisting && shot.localizedImages[lang]?.image) continue;
            shot.localizedImages[lang] = { image: img, src: dataUrl, name: item.name };
            if (item.stem && (!shot.name || /^Blank Screen$/i.test(shot.name) || /^Screen \d+$/i.test(shot.name))) {
                shot.name = item.stem;
            }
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
 * Apply copy titles/subtitles by **page key name** → screenshot name (stem).
 * e.g. YAML pages.profile matches screenshot named profile / profile.png.
 * Does not use a hardcoded page list or positional order alone.
 */
function applyBatchCopy(localesMap, pageOrder, options = {}) {
    const { enableText = true, createMissingSlots = shouldCreateMissingSlots() } = options;
    if (!pageOrder || !pageOrder.length) {
        const first = Object.values(localesMap)[0];
        pageOrder = first ? Object.keys(first.pages) : [];
    }

    // Ensure a slot exists for each page key (named after the key) if missing
    if (createMissingSlots) {
        pageOrder.forEach((pageId) => {
            const stem = imageStem(pageId);
            if (findProjectSlotByStem(stem) >= 0) return;
            createNewScreenshot(null, null, stem, state.projectLanguages[0] || 'en', 'iPhone');
        });
    }

    let applied = 0;
    const unmatchedPages = new Set();
    for (const [lang, pack] of Object.entries(localesMap)) {
        if (!getProjectLanguages().includes(lang) && !matchToProjectLanguage(lang)) continue;
        pageOrder.forEach((pageId) => {
            const entry = pack.pages[pageId];
            if (!entry) return;
            const index = findProjectSlotByStem(pageId);
            if (index < 0) {
                unmatchedPages.add(pageId);
                return;
            }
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
        });
    }

    if (typeof loadTextUIFromScreenshot === 'function') loadTextUIFromScreenshot();
    if (typeof updateScreenshotList === 'function') updateScreenshotList();
    if (typeof updateLanguageMenu === 'function') updateLanguageMenu();
    if (typeof updateCanvas === 'function') updateCanvas();
    if (typeof saveState === 'function') saveState();
    return { applied, unmatched: unmatchedPages.size, unmatchedPages: [...unmatchedPages] };
}

function showBatchImportModal() {
    const modal = document.getElementById('batch-import-modal');
    if (modal) modal.classList.add('visible');
    const langs = getProjectLanguages();
    const log = document.getElementById('batch-import-log');
    if (log) {
        const runtime = isTauriRuntime() ? 'Tauri (native folder picker)' : 'Browser (webkitdirectory)';
        log.innerHTML =
            `<p class="batch-import-hint">matcher <code>${escapeHtml(BATCH_IMPORT_MATCHER_VERSION)}</code> · ${escapeHtml(runtime)}</p>` +
            `<p class="batch-import-hint">Project languages (${langs.length}): ` +
            `<strong>${langs.map((l) => `${languageFlags?.[l] || ''} ${l}`).join(', ')}</strong>. ` +
            `Pick a folder — we match language dirs / YAML files to these only.</p>`;
    }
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

window.__batchShotPlan = null;
window.__batchCopyPlan = null;

function formatLangList(langs) {
    if (!langs || !langs.length) return 'none';
    return langs.map((l) => `${languageFlags?.[l] || ''} ${l}`).join(', ');
}

/**
 * Recursively list files under a directory (Tauri fs).
 * relativePath includes the root folder name (same shape as webkitdirectory).
 */
async function tauriListFilesRecursive(rootPath, extensionRe) {
    const fsApi = window.__TAURI__.fs;
    const rootNorm = String(rootPath).replace(/\\/g, '/').replace(/\/+$/, '');
    const rootName = rootNorm.split('/').filter(Boolean).pop() || 'root';
    const out = [];

    async function walk(absDir, relDir) {
        let entries;
        try {
            entries = await fsApi.readDir(absDir);
        } catch (err) {
            throw new Error(`Cannot read directory ${absDir}: ${err?.message || err}`);
        }
        for (const entry of entries || []) {
            const name = entry.name;
            if (!name || name === '.' || name === '..') continue;
            const abs = `${absDir.replace(/\\/g, '/')}/${name}`;
            const rel = `${relDir}/${name}`;
            if (entry.isDirectory) {
                await walk(abs, rel);
            } else if (entry.isFile !== false) {
                if (extensionRe && !extensionRe.test(name)) continue;
                out.push({ absolutePath: abs, relativePath: rel, name });
            }
        }
    }

    await walk(rootNorm, rootName);
    return out;
}

/** Build browser File objects with relativePath for parseScreenshotFolderFiles. */
async function tauriEntriesToFiles(entries) {
    const fsApi = window.__TAURI__.fs;
    const files = [];
    for (const entry of entries) {
        const bytes = await fsApi.readFile(entry.absolutePath);
        const file = new File([bytes], entry.name);
        Object.defineProperty(file, 'relativePath', { value: entry.relativePath, enumerable: true });
        try {
            Object.defineProperty(file, 'webkitRelativePath', {
                value: entry.relativePath,
                enumerable: true
            });
        } catch (_) {
            // webkitRelativePath may be non-configurable on File
        }
        files.push(file);
    }
    return files;
}

async function pickBatchScreenshotsViaTauri() {
    setBatchLog('<p class="batch-import-hint">Opening folder picker…</p>');
    const selected = await window.__TAURI__.dialog.open({
        directory: true,
        multiple: false,
        title: 'Choose screenshots folder'
    });
    if (!selected) {
        setBatchLog('<p class="batch-import-hint">Folder selection cancelled.</p>');
        return;
    }
    const root = String(Array.isArray(selected) ? selected[0] : selected);
    setBatchLog(`<p class="batch-import-hint">Reading <code>${escapeHtml(root)}</code>…</p>`);
    const entries = await tauriListFilesRecursive(root, IMAGE_EXT_RE);
    if (!entries.length) {
        setBatchLog('<p class="batch-warn">No image files found under the selected folder.</p>');
        return;
    }
    const files = await tauriEntriesToFiles(entries);
    await onBatchScreenshotsFolderSelected(files);
}

async function pickBatchCopyViaTauri() {
    setBatchLog('<p class="batch-import-hint">Opening folder picker…</p>');
    const selected = await window.__TAURI__.dialog.open({
        directory: true,
        multiple: false,
        title: 'Choose copy / YAML folder'
    });
    if (!selected) {
        setBatchLog('<p class="batch-import-hint">Folder selection cancelled.</p>');
        return;
    }
    const root = String(Array.isArray(selected) ? selected[0] : selected);
    setBatchLog(`<p class="batch-import-hint">Reading <code>${escapeHtml(root)}</code>…</p>`);
    const entries = await tauriListFilesRecursive(root, YAML_EXT_RE);
    if (!entries.length) {
        setBatchLog(
            '<p class="batch-warn">No YAML files found. Expected e.g. <code>en.yml</code>, <code>zh-CN.yml</code>.</p>'
        );
        return;
    }
    const files = await tauriEntriesToFiles(entries);
    await onBatchCopyFilesSelected(files);
}

async function onBatchScreenshotsFolderSelected(fileList) {
    let plan;
    try {
        plan = parseScreenshotFolderFiles(fileList);
    } catch (err) {
        console.error('parseScreenshotFolderFiles failed', err);
        setBatchLog(
            `<p class="batch-warn">Failed to parse screenshots folder: ${escapeHtml(err?.message || String(err))}</p>`
        );
        return;
    }
    window.__batchShotPlan = plan;

    let total = 0;
    plan.matched.forEach((l) => {
        total += plan.byLang[l].length;
    });

    let html = `<p><strong>Screenshots plan</strong> — same filename → same slot across languages</p>`;
    html += `<p class="batch-import-hint">matcher ${escapeHtml(plan.matcherVersion || '?')}</p>`;
    html += `<p>Project (${plan.projectLanguages.length}): ${formatLangList(plan.projectLanguages)}</p>`;
    html += `<p>Matched langs (${plan.matched.length}): ${formatLangList(plan.matched) || 'none'}</p>`;
    if (plan.seenFolderLangs && plan.seenFolderLangs.length) {
        html += `<p class="batch-import-hint">Folder locale dirs seen: ${plan.seenFolderLangs.map((t) => `<code>${escapeHtml(t)}</code>`).join(', ')}</p>`;
    }
    if (plan.stemOrder && plan.stemOrder.length) {
        html += `<p>Files (by name): ${plan.stemOrder.map((s) => `<code>${escapeHtml(s)}</code>`).join(', ')}</p>`;
    }
    if (plan.missing.length) {
        html += `<p class="batch-warn">Missing dirs for: ${formatLangList(plan.missing)}</p>`;
    }
    if (plan.ignoredFolderLangs.length) {
        html += `<p class="batch-import-hint">Folder langs ignored (not in project): ${plan.ignoredFolderLangs.join(', ')}</p>`;
    }
    if (plan.skippedStems && plan.skippedStems.length) {
        html += `<p class="batch-import-hint">Extra files ignored (not in project): ${plan.skippedStems.map((s) => `<code>${escapeHtml(s)}</code>`).join(', ')}</p>`;
    }
    html += `<p>Images mapped: <strong>${total}</strong></p>`;
    plan.matched.forEach((l) => {
        const list = plan.byLang[l];
        const names = list.map((x) => x.stem || imageStem(x.name)).join(', ');
        html += `<p class="batch-import-hint">${languageFlags?.[l] || ''} ${l}: ${list.length} — ${escapeHtml(names)}</p>`;
    });
    if (plan.warnings.length) {
        html += `<p class="batch-warn">${plan.warnings.slice(0, 10).map((w) => escapeHtml(w)).join('<br>')}</p>`;
        if (plan.warnings.length > 10) {
            html += `<p class="batch-warn">…and ${plan.warnings.length - 10} more</p>`;
        }
    }
    setBatchLog(html);
}

async function onBatchCopyFilesSelected(fileList) {
    const all = Array.from(fileList || []);
    let ymlFiles = all.filter((f) => YAML_EXT_RE.test(f.name));
    if (!ymlFiles.length) {
        setBatchLog(
            '<p class="batch-warn">No YAML files found. Select the copy folder (e.g. <code>artifacts/appstore/copys/</code>) or multi-select locale <code>*.yml</code> files.</p>'
        );
        return;
    }

    const contents = [];
    try {
        for (const f of ymlFiles) {
            contents.push({ name: f.name, text: await readFileAsText(f) });
        }
    } catch (err) {
        console.error('read YAML failed', err);
        setBatchLog(
            `<p class="batch-warn">Failed to read YAML: ${escapeHtml(err?.message || String(err))}</p>`
        );
        return;
    }

    let plan;
    try {
        plan = parseCopyImportFiles(contents);
    } catch (err) {
        console.error('parseCopyImportFiles failed', err);
        setBatchLog(
            `<p class="batch-warn">Failed to parse YAML: ${escapeHtml(err?.message || String(err))}</p>`
        );
        return;
    }
    window.__batchCopyPlan = plan;

    let html = `<p><strong>Copy / titles plan</strong> (match project languages → YAML files)</p>`;
    html += `<p>Project (${plan.projectLanguages.length}): ${formatLangList(plan.projectLanguages)}</p>`;
    html += `<p>Matched (${plan.matched.length}): ${formatLangList(plan.matched) || 'none'}</p>`;
    if (plan.missing.length) {
        html += `<p class="batch-warn">Missing YAML for: ${formatLangList(plan.missing)}</p>`;
    }
    if (plan.ignoredLocales.length) {
        html += `<p class="batch-import-hint">YAML locales ignored (not in project): ${plan.ignoredLocales.join(', ')}</p>`;
    }
    if (plan.ignoredPages && plan.ignoredPages.length) {
        html += `<p class="batch-import-hint">Extra page keys ignored (not in project): ${plan.ignoredPages.map((p) => `<code>${escapeHtml(p)}</code>`).join(', ')}</p>`;
    }
    html += `<p>Pages: ${(plan.pageOrder || []).map((p) => `<code>${p}</code>`).join(', ') || '—'}</p>`;
    if (plan.warnings.length) {
        html += `<p class="batch-warn">${plan.warnings.map((w) => escapeHtml(w)).join('<br>')}</p>`;
    }

    const sampleLang =
        plan.matched.find((l) => l === 'zh' || normalizeProjectLang(l) === 'zh') ||
        plan.matched.find((l) => l === 'en' || normalizeProjectLang(l) === 'en') ||
        plan.matched[0];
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
        setBatchLog(
            '<p class="batch-warn">Nothing to apply. Select a screenshots folder and/or copy YAML first.</p>'
        );
        return;
    }

    let msg = '';
    // Screenshots first so copy can match titles onto named slots
    if (shot && shot.matched && shot.matched.length) {
        const filtered = {};
        shot.matched.forEach((l) => {
            filtered[l] = shot.byLang[l];
        });
        const n = await applyBatchScreenshots(filtered);
        msg += `Applied ${n} screenshot image(s) for ${shot.matched.length} language(s): ${shot.matched.join(', ')} (matched by filename).\n`;
    } else if (shot) {
        msg += 'Screenshots: no project languages matched folder dirs.\n';
    }

    if (copy && copy.matched && copy.matched.length) {
        const filtered = {};
        copy.matched.forEach((l) => {
            filtered[l] = copy.locales[l];
        });
        const { applied, unmatched, unmatchedPages } = applyBatchCopy(filtered, copy.pageOrder);
        msg += `Applied ${applied} title/subtitle fields for ${copy.matched.length} language(s): ${copy.matched.join(', ')} (matched by page name ↔ screenshot name).\n`;
        if (unmatched) {
            msg += `Ignored ${unmatched} extra page key(s) not in the project: ${(unmatchedPages || []).join(', ')}.\n`;
        }
    } else if (copy) {
        msg += 'Copy: no project languages matched YAML files.\n';
    }

    setBatchLog(`<p class="batch-ok">${escapeHtml(msg).replace(/\n/g, '<br>')}</p>`);
    if (typeof showAppAlert === 'function') {
        await showAppAlert(msg.trim() || 'Done', 'info');
    }
}

function initBatchImportUI() {
    if (typeof document === 'undefined' || typeof document.getElementById !== 'function') return;
    ensureAppLocalesInLanguageTables();

    const openBtn = document.getElementById('batch-import-btn');
    if (openBtn) openBtn.addEventListener('click', showBatchImportModal);

    const closeBtn = document.getElementById('batch-import-close');
    if (closeBtn) closeBtn.addEventListener('click', closeBatchImportModal);

    const cancelBtn = document.getElementById('batch-import-cancel');
    if (cancelBtn) cancelBtn.addEventListener('click', closeBatchImportModal);

    const applyBtn = document.getElementById('batch-import-apply');
    if (applyBtn) applyBtn.addEventListener('click', () => applyBatchImportPlans());

    const shotInput = document.getElementById('batch-screenshots-input');
    const shotPick = document.getElementById('batch-screenshots-pick');
    if (shotInput) {
        shotInput.addEventListener('change', (e) => {
            onBatchScreenshotsFolderSelected(e.target.files).catch((err) => {
                console.error(err);
                setBatchLog(
                    `<p class="batch-warn">${escapeHtml(err?.message || String(err))}</p>`
                );
            });
            e.target.value = '';
        });
    }
    if (shotPick) {
        shotPick.addEventListener('click', (e) => {
            e.preventDefault();
            if (isTauriRuntime()) {
                pickBatchScreenshotsViaTauri().catch((err) => {
                    console.error(err);
                    setBatchLog(
                        `<p class="batch-warn">Tauri folder pick failed: ${escapeHtml(err?.message || String(err))}</p>`
                    );
                });
                return;
            }
            shotInput?.click();
        });
    }

    const copyInput = document.getElementById('batch-copy-input');
    const copyPick = document.getElementById('batch-copy-pick');
    if (copyInput) {
        copyInput.addEventListener('change', (e) => {
            onBatchCopyFilesSelected(e.target.files).catch((err) => {
                console.error(err);
                setBatchLog(
                    `<p class="batch-warn">${escapeHtml(err?.message || String(err))}</p>`
                );
            });
            e.target.value = '';
        });
    }
    if (copyPick) {
        copyPick.addEventListener('click', (e) => {
            e.preventDefault();
            if (isTauriRuntime()) {
                pickBatchCopyViaTauri().catch((err) => {
                    console.error(err);
                    setBatchLog(
                        `<p class="batch-warn">Tauri folder pick failed: ${escapeHtml(err?.message || String(err))}</p>`
                    );
                });
                return;
            }
            copyInput?.click();
        });
    }
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initBatchImportUI);
} else {
    setTimeout(initBatchImportUI, 0);
}
