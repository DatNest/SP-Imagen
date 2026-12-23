import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { hudSummary, hudSummaryOff, shortenHud, shortenHudMessages, shortenHudScene } from '../hud-summary.js';
import { generateTextCompletion } from '../text-api.js';

const data = { sc: { Dt: '25.10.2024', T: '16:35', Wt: '+8°C, rain' }, cs: [{ N: 'Nora', L: 'hall, by the lift', C: 'blue coat; black boots', Th: 'secret thoughts' }, { N: 'Oleg', L: 'nc' }], us: { L: 'street', C: 'grey [old] scarf | hat' }, dy: { tx: 'a long diary' } };
const hud = value => '[HUD]\n```json\n' + JSON.stringify(value, null, 1) + '\n```\n[/HUD]';
const line = '[HUD_SUMMARY] 25.10.2024 · 16:35 · +8°C, rain | Nora — hall, by the lift; Oleg; Alex — street | Одежда: Nora: blue coat; black boots; Alex: grey (old) scarf / hat [/HUD_SUMMARY]';

test('A HUD block becomes one line: when, who is where, who wears what', () => {
    assert.equal(shortenHud('Nora waits.\n\n' + hud(data) + '\n\nAfter.', { userName: 'Alex' }), 'Nora waits.\n\n' + line + '\n\nAfter.');
    const old = { scene: { Дата: '1 мая', Время: '10:00', Погода: 'ясно' }, characters: [{ Имя: 'Мира', Место: 'сад', Одежда: 'белое платье' }], user: {} };
    assert.equal(hudSummary(JSON.stringify(old)), '[HUD_SUMMARY] 1 мая · 10:00 · ясно | Мира — сад; User | Одежда: Мира: белое платье [/HUD_SUMMARY]');
    assert.match(hudSummary('{"scene":{"Dt":"1","T":"2","Wth":"sun"},"characters":[{"N":"Nora","C":"coat"}]}'), /1 · 2 · sun \| Nora \| Одежда: Nora: coat/);
    const long = 'silk '.repeat(3000) + 'dress';
    assert.ok(hudSummary(JSON.stringify({ cs: [{ N: 'Nora', C: long }] })).includes(long), 'the clothes are never cut');
});

test('Several blocks, a forgotten closing tag and loose tags are read', () => {
    const two = shortenHud(hud(data) + '\nmiddle\n' + hud(data), { userName: 'Alex' });
    assert.equal(two, line + '\nmiddle\n' + line);
    assert.equal(shortenHud(hud(data).replace('\n[/HUD]', '') + '\n\nThe story goes on.', { userName: 'Alex' }), line + '\n\nThe story goes on.');
    assert.equal(shortenHud(hud(data).replace('[HUD]', '[ HUD ]').replace('[/HUD]', '[\\HUD]'), { userName: 'Alex' }), line);
    assert.equal(shortenHud('[HUD] first, unfinished\n' + hud(data), { userName: 'Alex' }), '[HUD] first, unfinished\n' + line);
});

test('Whatever cannot be read stays as it was', () => {
    for (const text of ['', 'Nora waits.', 'I return [HUD]...[/HUD] at the end.', '[HUD]{"sc":{"T":"1"},}[/HUD]', '[HUD]\n{"sc":{"T"', '[HUD][1,2][/HUD]', '[HUD]{"other":1}[/HUD]', '[HUD_SUMMARY] 16:35 | Nora [/HUD_SUMMARY]']) assert.equal(shortenHud(text), text);
    for (const other of [undefined, null, 5]) assert.equal(shortenHud(other), other);
    for (const odd of ['{"cs":[null,5,{"N":{}}],"us":[],"sc":{"T":"1"}}', '{"cs":{"N":"Nora"},"sc":null}']) assert.match(hudSummary(odd), /^\[HUD_SUMMARY\] (?:1|Nora) \[/);
});

test('The setting of the HUD «leave old blocks out» is respected', () => {
    assert.equal(hudSummaryOff({ hudSummaryCut: true }), true);
    assert.equal(hudSummaryOff({ summaryFields: [] }), true);
    for (const on of [undefined, null, {}, { summaryFields: null }, { summaryFields: ['sc.T'] }]) assert.equal(hudSummaryOff(on), false);
    const [message] = shortenHudMessages([{ role: 'user', content: 'Nora.\n' + hud(data) }], { extensionSettings: { tavernOS_hud: { hudSummaryCut: true } } });
    assert.equal(message.content, 'Nora.\n');
});

test('Only a direct request is shortened here, the given messages stay untouched', async () => {
    const messages = [{ role: 'system', content: 'Draw.' }, { role: 'user', content: 'Nora.\n' + hud(data) }, { role: 'user', content: [{ type: 'text', text: hud(data) }, { type: 'image_url', image_url: { url: 'data:,' } }] }], before = JSON.stringify(messages);
    const old = globalThis.fetch;
    let sent;
    globalThis.fetch = async (url, options) => { sent = JSON.parse(options.body).messages; return { ok: true, json: async () => ({ choices: [{ message: { content: 'ok' } }] }) }; };
    try { await generateTextCompletion({ mode: 'direct', endpoint: 'https://example.com/v1', approvedOrigin: 'https://example.com', apiKey: 'k', model: 'm' }, messages, undefined, { name1: 'Alex' }); }
    finally { globalThis.fetch = old; }
    assert.deepEqual([sent[0].content, sent[1].content, sent[2].content[0].text, sent[2].content[1].type], ['Draw.', 'Nora.\n' + line, line, 'image_url']);
    assert.equal(JSON.stringify(messages), before);
    let profile;
    await generateTextCompletion({ mode: 'st', profileId: 'p' }, messages, undefined, { ConnectionManagerRequestService: { getProfile: () => ({ id: 'p' }), validateProfile: () => ({ selected: 'openai' }), sendRequest: async (id, given) => { profile = given; return { content: 'ok' }; } } });
    assert.ok(profile[1].content.includes('"Th"'), 'the HUD makes its own summary there');
});

test('The prepared scene already has the summary, what the player keeps or replaces still works', async () => {
    const source = readFileSync(new URL('../runtime.js', import.meta.url), 'utf8');
    const piece = name => { const at = source.search(new RegExp('^(?:async )?function ' + name + '\\(', 'm')); return source.slice(at, source.indexOf('\n}', at) + 2); };
    const constants = source.split('\n').filter(line => /^\s*const RP_[A-Z_]+ *=/.test(line)).join('\n');
    const context = { name1: 'Alex', extensionSettings: {} };
    const make = protect => Function('shortenHudScene', 'SillyTavern', 'regexWardrobe', 'applyNessReplacements', constants + '\n' + ['normalizePhoneMessages', 'cleanRpVisualText', 'formatNessPreservedText', 'cleanConfiguredRp'].map(piece).join('\n') + '\nreturn cleanConfiguredRp;')(shortenHudScene, { getContext: () => context }, protect, async (value, rules) => rules.reduce((all, [from, to]) => all.replaceAll(from, to), value));
    const cleanup = { serviceTags: true, comments: true, html: true, mawsFooter: true, exceptions: [], customPatterns: [], replacements: [] }, post = 'Nora waits.\n\n' + hud(data);
    const clean = make();
    assert.equal(await clean(post, { cleanup }), 'Nora waits.\n\n' + line);
    assert.equal(await clean(post, { cleanup: { ...cleanup, replacements: [['blue coat', 'red coat']] } }), 'Nora waits.\n\n' + line.replace('blue coat', 'red coat'));
    assert.ok((await clean(post, { cleanup: { ...cleanup, serviceTags: false } })).includes('"Th"'), 'service tags are kept by the player');
    // A piece of the HUD kept by a rule of the player is not lost together with the block.
    const keep = make(async value => ({ text: value.replace('secret thoughts', 'TOKEN1'), items: [{ token: 'TOKEN1', content: 'secret thoughts', label: 'Мысли' }] }));
    assert.equal(await keep(post, { cleanup: { ...cleanup, exceptions: [{}] } }), 'Nora waits.\n\n' + line + '\nМысли: secret thoughts');
    context.extensionSettings.tavernOS_hud = { hudSummaryCut: true };
    assert.equal(await clean(post, { cleanup }), 'Nora waits.');
});
