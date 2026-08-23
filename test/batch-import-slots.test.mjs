import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';

const root = dirname(fileURLToPath(import.meta.url));
const code = readFileSync(join(root, '../public/batch-import.js'), 'utf8');

function loadBatchImport(screenshots) {
    const state = {
        screenshots: screenshots.map((name) => ({
            name,
            localizedImages: {},
            text: {
                headlines: {},
                subheadlines: {},
                headlineLanguages: ['en'],
                subheadlineLanguages: ['en']
            }
        })),
        projectLanguages: ['en']
    };
    const created = [];
    const context = vm.createContext({
        window: {},
        document: {
            readyState: 'loading',
            addEventListener() {},
            getElementById() { return null; }
        },
        console,
        state,
        languageFlags: {},
        createNewScreenshot(img, src, name) {
            created.push(name);
            state.screenshots.push({
                name,
                localizedImages: {},
                text: { headlines: {}, subheadlines: {}, headlineLanguages: ['en'], subheadlineLanguages: ['en'] }
            });
        }
    });
    vm.runInContext(code, context);
    return { context, state, created };
}

test('extra import stem is ignored when the project already has slots', () => {
    const { context } = loadBatchImport([
        'home-timeline',
        'record-breastfeeding',
        'home-overview',
        'stats-7days',
        'profile'
    ]);
    const { stemToIndex, skippedStems } = context.assignStemIndices([
        'home-timeline',
        'record-breastfeeding',
        'home-overview',
        'home-overview-expanded',
        'stats-7days',
        'profile'
    ]);
    assert.equal(stemToIndex['home-timeline'], 0);
    assert.equal(stemToIndex['home-overview'], 2);
    assert.equal(stemToIndex['profile'], 4);
    assert.equal(stemToIndex['home-overview-expanded'], undefined);
    assert.deepEqual(JSON.parse(JSON.stringify(skippedStems)), ['home-overview-expanded']);
});

test('empty project still assigns indices for every import stem', () => {
    const { context } = loadBatchImport([]);
    const { stemToIndex, skippedStems } = context.assignStemIndices([
        'home-timeline',
        'home-overview-expanded'
    ]);
    assert.equal(Object.keys(stemToIndex).length, 2);
    assert.equal(new Set(Object.values(stemToIndex)).size, 2);
    assert.ok(stemToIndex['home-timeline'] === 0 || stemToIndex['home-timeline'] === 1);
    assert.ok(stemToIndex['home-overview-expanded'] === 0 || stemToIndex['home-overview-expanded'] === 1);
    assert.equal(JSON.parse(JSON.stringify(skippedStems)).length, 0);
});

test('applyBatchCopy does not create a slot for extra YAML pages', () => {
    const { context, state, created } = loadBatchImport([
        'home-timeline',
        'home-overview',
        'profile'
    ]);
    const result = context.applyBatchCopy(
        {
            en: {
                pages: {
                    'home-timeline': { title: 'A', subtitle: 'a' },
                    'home-overview': { title: 'B', subtitle: 'b' },
                    'home-overview-expanded': { title: 'C', subtitle: 'c' },
                    profile: { title: 'D', subtitle: 'd' }
                }
            }
        },
        ['home-timeline', 'home-overview', 'home-overview-expanded', 'profile']
    );
    assert.equal(state.screenshots.length, 3);
    assert.deepEqual(created, []);
    assert.equal(state.screenshots[0].text.headlines.en, 'A');
    assert.equal(state.screenshots[1].text.headlines.en, 'B');
    assert.equal(state.screenshots[2].text.headlines.en, 'D');
    assert.equal(result.unmatched, 1);
    assert.deepEqual(JSON.parse(JSON.stringify(result.unmatchedPages)), ['home-overview-expanded']);
});

test('shouldCreateMissingSlots is false when the project already has screenshots', () => {
    const filled = loadBatchImport(['home-timeline']);
    assert.equal(filled.context.shouldCreateMissingSlots(), false);
    const empty = loadBatchImport([]);
    assert.equal(empty.context.shouldCreateMissingSlots(), true);
});
