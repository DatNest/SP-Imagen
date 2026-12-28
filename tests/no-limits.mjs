// The rule of the project: a text of the player or of a model is never cut, a token limit is always a visible setting.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { generateTextCompletion, normalizeTextApiSettings, onCutAnswer, testSillyTavernProfile } from '../text-api.js';
import { visionSettings, visionTokens, parseVisionOutfit, visionMessages } from '../wardrobe-vision.js';
import { normalizeSkinTags, normalizeAppearanceCatalog } from '../appearance-board.js';
import { normalizeAppearanceRules } from '../appearance-visibility.js';
import { normalizeProfile, normalizeExtraRule } from '../profiles.js';
import { extractCardWardrobe } from '../wardrobe-card.js';
import { parseLabeledWardrobeRows } from '../wardrobe-literal.js';
import { cleanNote, cleanPieceText, wearIn } from '../wardrobe-story.js';
import { validateLibraryVersions } from '../library-versions.js';

const folder = new URL('../', import.meta.url), read = name => readFileSync(new URL(name, folder), 'utf8');
const say = [{ role: 'user', content: 'OK' }];
const direct = { mode: 'direct', endpoint: 'https://example.com/v1', approvedOrigin: 'https://example.com', apiKey: 'k', model: 'm' };

test('No field and no file is limited in length', () => {
    const files = readdirSync(folder).filter(name => name.endsWith('.js'));
    for (const name of files) {
        const text = read(name);
        assert.doesNotMatch(text, /\bmaxLength\s*=|setAttribute\('maxlength'/i, name);
        assert.doesNotMatch(text, /(?:до|длиннее|не больше) [\d  ]+ ?(?:символ|знак)/i, name);
    }
});

test('A token limit is what the player has written', () => {
    for (const number of [1, 500, 16500, 250000, '64000']) assert.equal(normalizeTextApiSettings({ maxTokens: number, reasoningBudget: number }).maxTokens, Number(number));
    assert.equal(normalizeTextApiSettings({ reasoningBudget: 200000 }).reasoningBudget, 200000);
    for (const nothing of [undefined, null, '', 0, -5, 'x', NaN]) assert.equal(normalizeTextApiSettings({ maxTokens: nothing }).maxTokens, 16000);
    // The photo: the director's own limit, or the visible number of a separate connection.
    assert.equal(visionSettings({ mode: 'director' }, { ...direct, maxTokens: 50000 }).maxTokens, 50000);
    assert.equal(visionSettings(null, { ...direct, maxTokens: 300 }).maxTokens, 300);
    assert.equal(visionSettings({ mode: 'st', profileId: 'p', maxTokens: 90000 }, direct).maxTokens, 90000);
    assert.equal(visionTokens({ mode: 'st' }, { maxTokens: 50000 }), 50000); assert.equal(visionTokens({}, { maxTokens: 4000 }), 4000);
    // The same model as the director's: the photo may still have its own number.
    assert.equal(visionSettings({ mode: 'director', maxTokens: 700 }, { ...direct, maxTokens: 50000 }).maxTokens, 700);
    assert.equal(visionSettings({ mode: 'direct', maxTokens: null }, { ...direct, maxTokens: 120 }).maxTokens, 120);
    // Every request to a model goes through one door and takes the number from the settings.
    for (const name of readdirSync(folder).filter(name => name.endsWith('.js') && name !== 'text-api.js')) assert.doesNotMatch(read(name), /max_(?:completion_)?tokens|maxTokens:\s*\d/, name);
    assert.match(read('index.js'), /formField\(grid, 'Токенов на ответ'/, 'the field is in sight, not in a folded part');
    assert.doesNotMatch(read('index.js'), /maxTokens:\s*Math\./);
});

test('A cut answer is used, and the player is told where the limit is', async () => {
    const old = globalThis.fetch, told = [];
    onCutAnswer(text => told.push(text));
    const reply = (content, finish_reason) => { globalThis.fetch = async () => ({ ok: true, json: async () => ({ choices: [{ message: { content }, finish_reason }] }) }); };
    try {
        reply('whole', 'stop'); assert.equal(await generateTextCompletion(direct, say, undefined, null), 'whole'); assert.equal(told.length, 0);
        reply('half', 'length'); assert.equal(await generateTextCompletion({ ...direct, maxTokens: 700 }, say, undefined, null), 'half');
        assert.match(told[0], /700 токенов.*Режиссёр.*Токенов на ответ/);
        reply('', 'length'); await assert.rejects(generateTextCompletion({ ...direct, maxTokens: 70 }, say, undefined, null), /весь лимит, 70 токенов/);
        const lines = ['{"choices":[{"delta":{"content":"ha"}}]}', '{"choices":[{"delta":{"content":"lf"},"finish_reason":"length"}]}', '[DONE]'].map(line => 'data: ' + line + '\n\n').join('');
        globalThis.fetch = async () => new Response(lines);
        assert.equal(await generateTextCompletion({ ...direct, streaming: true }, say, undefined, null), 'half'); assert.equal(told.length, 2);
        reply('{}', 'length'); await generateTextCompletion(visionSettings({ ...direct, maxTokens: 900 }, {}), say, undefined, null);
        assert.match(told[2], /900 токенов.*Настройки гардероба/);
    } finally { globalThis.fetch = old; onCutAnswer(null); }
});

test('A profile of SillyTavern reports a cut answer too, an older SillyTavern works as before', async () => {
    const told = [], asked = []; onCutAnswer(text => told.push(text));
    const make = (answer, extra = {}, selected = 'openai') => ({ ...extra, ConnectionManagerRequestService: { getProfile: () => ({ id: 'p', api: 'openai' }), validateProfile: () => ({ selected }), sendRequest: async (...args) => { asked.push(args); return answer; } } });
    const extract = { extractMessageFromData: data => data.choices[0].message.content }, settings = { mode: 'st', profileId: 'p', maxTokens: 321 };
    try {
        assert.equal(await generateTextCompletion(settings, say, undefined, make({ choices: [{ message: { content: ' half ' }, finish_reason: 'length' }] }, extract)), 'half');
        assert.equal(asked[0][2], 321); assert.equal(asked[0][3].extractData, false); assert.match(told[0], /321 токенов/);
        await assert.rejects(generateTextCompletion(settings, say, undefined, make({ choices: [{ message: { content: '' }, finish_reason: 'length' }] }, extract)), /весь лимит, 321/);
        assert.equal(await generateTextCompletion(settings, say, undefined, make({ content: 'old' })), 'old'); assert.equal(asked.at(-1)[3].extractData, true);
        assert.equal(await generateTextCompletion(settings, say, undefined, make({ content: 'text' }, extract, 'textgenerationwebui')), 'text'); assert.equal(asked.at(-1)[3].extractData, true);
        await testSillyTavernProfile(make({ content: 'OK' }), settings); assert.equal(asked.at(-1)[2], 321);
        assert.equal(told.length, 1);
    } finally { onCutAnswer(null); }
});

test('Long tags and many tags stay in the card', () => {
    const long = 'scar ' + 'very '.repeat(2000) + 'long', many = Array.from({ length: 3000 }, (_, i) => 'mark ' + i);
    const skin = normalizeSkinTags({ tags: [long, ...many].map((text, i) => ({ id: 't' + i, text })) });
    assert.equal(skin.tags.length, 3001); assert.equal(skin.tags[0].text, long);
    const start = performance.now(), { modes } = normalizeAppearanceCatalog(null, [long, ...many].join(', '), {});
    assert.equal(modes.base.tags.length, 3001); assert.equal(modes.base.tags[0].text, long); assert.ok(performance.now() - start < 3000);
    const id = Object.keys(normalizeAppearanceRules({ ...Object.fromEntries(Object.keys(normalizeAppearanceRules({})).map(key => [key, long])) }))[0];
    assert.equal(id, undefined); // the standard rules are not stored
    validateLibraryVersions({ name: 'a', base: 'b', versions: { v1: { label: 'x'.repeat(500), appearance: { base: 'c' } } } }, () => {});
});

test('Prompts, rules and clothes are stored whole', () => {
    const big = 'слово '.repeat(40000).trim();
    const profile = normalizeProfile({ id: 'custom_abc', name: 'n'.repeat(300), directorPrompt: big, parser: { instructions: big } });
    assert.equal(profile.directorPrompt, big); assert.equal(profile.parser.instructions, big); assert.equal(profile.name.length, 300);
    assert.equal(normalizeExtraRule({ id: 'rule_abc', name: 'x', prompt: big }).prompt, big);
    assert.equal(normalizeTextApiSettings({ jailbreakText: big }).jailbreakText, big);
    assert.equal(extractCardWardrobe('<<' + big + '>>', { enabled: true, start: '<<', end: '>>' }, 'Mira')[0][1], big);
    assert.equal(parseLabeledWardrobeRows('x\n'.repeat(2000) + 'Mira | Clothes: ' + big)[0][1], big);
    const items = Array.from({ length: 60 }, (_, i) => ({ slot: 'acc', en: 'ring number ' + i + ' ' + 'x'.repeat(600), ru: 'кольцо ' + i }));
    const outfit = parseVisionOutfit(JSON.stringify({ name: 'имя '.repeat(60), type: 'casual', items }));
    assert.equal(outfit.pieces.length, 60); assert.ok(outfit.pieces[59].text.length > 600);
    assert.ok(visionMessages('data:image/png;base64,', big)[0].content[0].text.endsWith(big));
    const note = 'порван '.repeat(100).trim(); assert.equal(cleanNote(note), note);
    const [event] = wearIn({ mes: '<!--[wear: Mira | shirt | ' + note + ']-->' }).events; assert.equal(event.note, note);
    // Without a cut a row of dots in the middle must not take minutes.
    const start = performance.now(); cleanPieceText('a' + ',.'.repeat(300000) + 'b'); cleanNote('a' + '.-'.repeat(300000) + 'b'); assert.ok(performance.now() - start < 1500);
});

test('OpenRouter is not allowed to drop the middle of a long request', async () => {
    const old = globalThis.fetch, sent = [];
    globalThis.fetch = async (url, options) => { sent.push(JSON.parse(options.body)); return { ok: true, json: async () => ({ choices: [{ message: { content: 'OK' } }] }) }; };
    try {
        await generateTextCompletion({ ...direct, endpoint: 'https://openrouter.ai/api/v1', approvedOrigin: 'https://openrouter.ai' }, say, undefined, null);
        await generateTextCompletion(direct, say, undefined, null);
    } finally { globalThis.fetch = old; }
    assert.deepEqual(sent[0].transforms, []); assert.equal('transforms' in sent[1], false);
    const asked = [], make = source => ({ ConnectionManagerRequestService: { getProfile: () => ({ id: 'p' }), validateProfile: () => ({ selected: 'openai', source }), sendRequest: async (...args) => { asked.push(args[4]); return { content: 'OK' }; } } });
    for (const source of ['openrouter', 'custom']) await generateTextCompletion({ mode: 'st', profileId: 'p' }, say, undefined, make(source));
    assert.equal(asked[0].middleout, 'off'); assert.equal('middleout' in asked[1], false);
});

test('How long to wait for an answer is decided by the player', async () => {
    for (const [given, kept] of [[undefined, 3], ['', 3], [0, 3], [-1, 3], ['x', 3], [null, null], [0.5, 0.5], ['25', 25], [100000, 100000]]) assert.equal(normalizeTextApiSettings({ waitMinutes: given }).waitMinutes, kept, String(given));
    assert.equal(normalizeTextApiSettings(JSON.parse(JSON.stringify(normalizeTextApiSettings({ waitMinutes: null })))).waitMinutes, null);
    for (const mode of ['director', 'st', 'direct']) assert.equal(visionSettings({ mode }, { ...direct, waitMinutes: 40 }).waitMinutes, 40);
    const old = globalThis.fetch, blink = 0.0005;
    // A server that never answers, but listens to the signal; a profile that does not even listen.
    globalThis.fetch = (url, { signal }) => new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason), { once: true }));
    const deaf = { ConnectionManagerRequestService: { getProfile: () => ({ id: 'p' }), validateProfile: () => ({ selected: 'openai' }), sendRequest: () => new Promise(() => {}) } };
    const all = [direct, { ...direct, streaming: true }, { mode: 'st', profileId: 'p' }];
    try {
        for (const settings of all) {
            await assert.rejects(generateTextCompletion({ ...settings, waitMinutes: blink }, say, undefined, deaf), error => error.code === 'SP_IMAGEN_WAIT' && /0,0005 мин.*Ждать ответ, минут/.test(error.message));
            // No end, and an end too far for a timer: only the player stops it, and at once.
            for (const waitMinutes of [null, 100000]) {
                const stop = new AbortController(), wait = generateTextCompletion({ ...settings, waitMinutes }, say, stop.signal, deaf);
                assert.equal(await Promise.race([wait.then(() => 'done', () => 'failed'), new Promise(done => setTimeout(done, 60, 'waiting'))]), 'waiting');
                stop.abort(new Error('stopped')); await assert.rejects(wait, /stopped/);
            }
            await assert.rejects(generateTextCompletion(settings, say, AbortSignal.abort(new Error('before')), deaf), /before/);
        }
        await assert.rejects(testSillyTavernProfile(deaf, { mode: 'st', profileId: 'p', waitMinutes: blink }), /Ждать ответ/);
        // The headers have come, the text has not.
        globalThis.fetch = async () => ({ ok: true, json: () => new Promise(() => {}) });
        await assert.rejects(generateTextCompletion({ ...direct, waitMinutes: blink }, say, undefined, null), /Ждать ответ/);
    } finally { globalThis.fetch = old; }
    for (const name of ['text-api.js', 'runtime.js', 'index.js']) assert.doesNotMatch(read(name), /180000|,45000\)|за 3 минуты/, name);
});

test('Every request of a picture can be stopped by hand, however long the wait is', () => {
    const runtime = read('runtime.js'), calls = runtime.split('await requestNessText(kind,').slice(1);
    // The signal is the last argument of each call.
    assert.equal(calls.length, 6);
    for (const call of calls) assert.match(call.slice(0, 700), /^(?:directorMessages,imageController\.signal|(?:sceneRequest|editRequest)\(prompt,\{[^}]*\}\),signal|\[[\s\S]*?\],signal)\)/);
    assert.match(runtime, /Подбор композиции', '[^']+'\);/);
    assert.match(runtime, /done=true;npcStop\?\.abort\(\);moodStop\?\.abort\(\);/);
});
