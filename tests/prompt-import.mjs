import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { createPhoneConnect } from '../phone-adapter.js';
import { normalizeNovelAISettings, defaultNovelAISettings } from '../novelai.js';
import { normalizeNaisteraSettings } from '../naistera.js';
import { normalizeStylePresets } from '../generation-presets.js';
import { extBlocksTransfer, fillPromptMacros, isExtBlocks, isYoung, personEntry, profilePeople, profileWithLibrary, promptPeople, promptWithoutPeople, readExtBlocks, readTransferText } from '../prompt-import.js';
import { applyEntryImport, validateEntryData } from '../library-entry-transfer.js';
import { SP_IMAGEN_PROMPTS } from '../official-prompts.js';
import { scrapbookDirectorPrompt } from '../experimental-director.js';
import { normalizeProfile, parseCustomProfileImport, createCustomProfileExport } from '../profiles.js';
import { parseImageHtml } from '../image-transport.js';
import { collectLettering, normalizeImagePrompt, validateImagePromptLayout } from '../image-prompt.js';

const TEMPLATE = `<naicom>
<div style="max-width: 740px; font-family: 'Helvetica Neue', serif;">
  <img data-iig-instruction='{"prompt":"[prompt]", "aspect_ratio":"[CHOOSE: 2:3 or 9:16]", "image_size":"1K"}' src="[IMG:GEN]" style="width: 100%;" alt="Comic Page" />
  <div style="font-style: italic;">
    [Короткая подпись]
  </div>
</div>
</naicom>`;
const NORA = '[Nora]1girl, female, pale skin, green eyes, long red hair, slim build, freckles';
const OLEG = '[Oleg Stone]male, tan skin, short black hair, grey eyes, muscular, tall';
const PROMPT = `Create one comic page with two to four panels.

DIALOGUE AND TEXT
Use no more than three short lines.

${NORA}

${OLEG}

[ООС: add tiny inserts, soft light, neat frames, warm colours]

${TEMPLATE}`;
const text = (role, value, disabled = false) => ({ id: 'x', name: 'n', role, type: 'text', text: value, disabled });
const messages = (count, offset, disabled = false) => ({ id: 'x', name: 'n', role: 'user', type: 'last_messages', messages_count: count, messages_offset: offset, disabled });
const block = (extra = {}) => ({
    id: 'b1', name: 'my comic', block_type: 'generated', disabled: false, prompt: PROMPT, template: TEMPLATE, api_preset: 'big',
    context: [
        text('system', '[LOOKS: {{user}}]\n\n{{persona}}'), text('system', 'switched off piece', true),
        messages(2, 2), { type: 'previous_block', role: 'assistant', name: 'n', block_name: 'my comic', block_count: 1, disabled: false }, messages(2, 0), text('assistant', 'fake answer'),
    ],
    ...extra,
});
const answer = (prompt, { frame = true, attrs = {}, quote = value => value.replaceAll("'", '&#39;') } = {}) => {
    const image = `<img data-iig-instruction='${quote(JSON.stringify({ prompt, aspect_ratio: '2:3', image_size: '1K', ...attrs }))}' src="[IMG:GEN]" style="width: 100%;" alt="Comic Page" />`;
    return frame ? `<naicom>\n<div style="font-family: 'Helvetica Neue', serif;">\n  ${image}\n  <div style="font-style: italic;">\n    Вечер, дождь за окном.\n  </div>\n</div>\n</naicom>` : `<naicom>${image}</naicom>`;
};

test('An ExtBlocks block becomes an ordinary custom profile, word for word', () => {
    const { items, skipped } = readExtBlocks(block());
    assert.equal(skipped.length, 0);
    const [{ profile, people, extra, lost }] = items;
    assert.ok(profile.directorPrompt.startsWith(PROMPT));
    assert.ok(profile.directorPrompt.endsWith('[LOOKS: {{user}}]\n\n{{persona}}'));
    assert.equal(profile.directorPrompt.split('data-iig-instruction').length, 2, 'the template is already inside the prompt');
    assert.ok(!profile.directorPrompt.includes('switched off piece') && !profile.directorPrompt.includes('fake answer'));
    assert.equal(profile.parser.posts, 4);
    assert.equal(profile.kind, 'comic');
    assert.deepEqual(people, ['Nora', 'Oleg Stone']);
    assert.equal(extra, 1);
    assert.equal(lost.length, 3);
    const [stored] = parseCustomProfileImport(extBlocksTransfer(items, ['My Comic']), [], () => 'custom_new1');
    assert.equal(stored.name, 'my comic 2');
    assert.deepEqual(Object.entries(stored.parser.options).filter(([, on]) => !on).map(([key]) => key).sort(), ['checkCast', 'includeCharacters', 'includeWardrobe', 'useDialogueSettings']);
    assert.equal(createCustomProfileExport([stored]).profiles[0].parser.options.checkCast, false);
});

test('Old profiles keep the check of the participants', () => {
    const old = normalizeProfile({ id: 'custom_old1', name: 'Old', kind: 'snapshot', directorPrompt: 'Draw.', parser: { posts: null, options: { includeWardrobe: false } } });
    assert.equal(old.parser.options.checkCast, true);
});

test('A template that the prompt lacks is added; an own caption of the posts is limited to 20', () => {
    const [{ profile, lost }] = readExtBlocks(block({ prompt: 'Draw one portrait.', context: [messages(30, 0)] })).items;
    assert.ok(profile.directorPrompt.startsWith('Draw one portrait.\n\nOUTPUT TEMPLATE'));
    assert.ok(profile.directorPrompt.endsWith(TEMPLATE));
    assert.equal(profile.kind, 'snapshot', 'the alt of the frame does not make a comic');
    assert.equal(profile.parser.posts, 20);
    assert.ok(lost.some(line => line.includes('20 постов')));
    assert.equal(readExtBlocks(block({ context: undefined })).items[0].profile.parser.posts, null);
});

test('Sets, lists and settings are read; blocks that draw nothing are named with a reason', () => {
    const set = { name: 'Default', global_blocks: [block(), block({ name: 'mood', prompt: 'Write the mood.', template: '<mood></mood>' }), { id: 's', name: 'run', block_type: 'script', script: '/echo' }, null, 5, block({ name: 'empty', prompt: '', template: '' })] };
    for (const input of [set, { sets: [set, set] }, { ExtBlocks: { sets: [set] } }, [set], set.global_blocks.slice(0, 3)]) {
        const { items, skipped } = readExtBlocks(input);
        assert.equal(items.length, 1);
        assert.ok(skipped.length >= 2 && skipped.every(row => row.name && row.reason));
    }
    for (const input of [null, 1, 'x', [], {}, { name: 'only a name' }, { format: 'sp-imagen-custom-profiles', version: 1, profiles: [] }, [1, block()]]) assert.equal(isExtBlocks(input), false);
    assert.throws(() => readExtBlocks({}), /Это не блок/);
    const long = 'a'.repeat(300001) + TEMPLATE;
    assert.ok(readExtBlocks(block({ prompt: long })).items[0].profile.directorPrompt.startsWith(long));
});

test('Pasted text: every kind of a wrong file is explained', () => {
    assert.equal(readTransferText('\uFEFF' + JSON.stringify(block())).source, 'extblocks');
    assert.equal(readTransferText('{"format":"sp-imagen-custom-profiles"}').source, 'sp-imagen');
    assert.throws(() => readTransferText('  '), /Сначала/);
    assert.throws(() => readTransferText('Draw a comic'), /обычный текст/);
    assert.throws(() => readTransferText('{"name":"x"'), /повреждён/);
    assert.throws(() => readTransferText('{"fullPrompt":[]}'), /сам блок/);
    assert.throws(() => readTransferText('{"items":[{"role":"user","type":"text"}]}'), /только контекст/);
});

test('Macros: known ones are filled, unknown and changing ones are not', () => {
    const values = { '{{user}}': 'Nora', '{{persona}}': 'red $& hair', '{{getvar::mood}}': 'calm' };
    const seen = [];
    const result = fillPromptMacros('{{user}} / {{persona}} / {{getvar::mood}} / {{setvar::a::b}} / {{lines}} / {{char}}', macro => { seen.push(macro); return values[macro] ?? macro; });
    assert.equal(result, 'Nora / red $& hair / calm / {{setvar::a::b}} / {{lines}} / ');
    assert.ok(!seen.includes('{{setvar::a::b}}'));
    assert.equal(fillPromptMacros('{{user}}!', () => { throw Error('x'); }), '!');
    assert.equal(fillPromptMacros('plain', undefined), 'plain');
    assert.ok(readExtBlocks(block({ prompt: '{{mainPrompt}} ' + PROMPT })).items[0].lost.some(line => line.includes('{{mainPrompt}}')));
});

test('People are found in the usual notations, headings and rules are not people', () => {
    const looks = '1girl, long red hair, green eyes, pale skin, slim build';
    const names = value => promptPeople(value).map(person => person.name);
    assert.deepEqual(names(PROMPT), ['Nora', 'Oleg Stone']);
    for (const head of ['[Nora] ', '**Nora**: ', '**Nora:** ', '- Nora: ', 'Nora — ', '1. Nora: ', 'Nora (Норочка, Nor): ', '### Nora\n', 'Nora ', 'Nora nora_stone, ', 'Name: Nora\nAppearance: ', '[Nora]\n']) assert.deepEqual(names('Rules.\n\n' + head + looks + '\n\nEnd.'), ['Nora'], head);
    const [nora] = promptPeople('Nora (Норочка, Nor): ' + looks);
    assert.deepEqual(nora.aliases, ['Норочка', 'Nor']);
    assert.equal(nora.subject, 'girl');
    assert.equal(nora.description, looks);
    const guided = '[Nora] ' + looks + '\nAlways keep her hair loose.\n\nEnd.';
    assert.equal(promptPeople(guided)[0].description, looks);
    assert.equal(promptWithoutPeople(guided), 'Always keep her hair loose.\n\nEnd.');
    assert.deepEqual(names('Мира: девушка, длинные русые волосы, серые глаза, светлая кожа'), ['Мира']);
    assert.deepEqual(names('Nora: long_red_hair, green_eyes, pale_skin, slim_build'), ['Nora']);
    for (const other of ['HAIR: long red hair, green eyes, pale skin, slim', 'Appearance: 1girl, red hair, green eyes, pale skin', 'Example: 1girl, red hair, green eyes, pale skin, slim', 'Nora: keep her red hair, green eyes, pale skin, slim build', 'Always: describe hair, eyes, skin, build', '[CHOOSE: hair, eyes, skin, build, face]', 'Nora: walks, talks, sings, dances', '[LOOKS: {{user}}] red hair, green eyes, pale skin, slim', 'NSFW:\n- Preserve the face, lips, eyes, skin, body of the woman, always', 'GOOD: looking at her, one raised eyebrow, wide eyes, parted lips.', 'PALETTE: tan skin, red hair, green eyes, blue sky'])
        assert.deepEqual(names(other), [], other);
    for (const broken of [null, undefined, 5, '', '\n\n', '[', '[]', '::::', '— — —']) assert.deepEqual(promptPeople(broken), []);
});

test('Prompts shipped with SP Imagen describe nobody', () => {
    const folder = new URL('../directors/', import.meta.url);
    for (const text of [...Object.values(SP_IMAGEN_PROMPTS), scrapbookDirectorPrompt(), ...readdirSync(folder).map(file => readFileSync(new URL(file, folder), 'utf8'))]) assert.deepEqual(promptPeople(text).map(person => person.name), []);
});

test('A person becomes a valid library card, intimate details only for a bare body', () => {
    const { entry, hidden, dropped } = personEntry({ name: 'Nora', aliases: ['Nor'], subject: 'girl', description: 'nora_stone, 1girl, long red hair; green_eyes | slim, pink nipples, pubic hair' });
    validateEntryData(entry);
    assert.deepEqual(entry, { name: 'Nora', aliases: ['Nor'], subject: 'girl', base: 'nora_stone, long red hair, green_eyes, slim', outfit: '', appearanceFormat: 'tags', nsfwChest: 'pink nipples', nsfwLowerFront: 'pubic hair' });
    assert.deepEqual([hidden, dropped], [2, 0]);
    const prose = personEntry({ name: 'Oleg', subject: 'boy', description: 'A tall man with grey eyes, tan skin. He has short hair, a scar, broad shoulders.' }).entry;
    assert.equal(prose.appearanceFormat, 'prose');
    assert.equal(prose.base, 'A tall man with grey eyes, tan skin. He has short hair, a scar, broad shoulders.');
    for (const age of ['16 years old', '9-year-old', 'teenage', 'child', '15 лет', 'школьница', '17yo']) {
        const young = personEntry({ name: 'Mira', subject: 'girl', description: age + ', red hair, green eyes, small nipples' });
        assert.deepEqual([young.hidden, young.dropped, 'nsfwChest' in young.entry], [0, 1, false], age);
        assert.ok(!young.entry.base.includes('nipples'), age);
    }
    for (const age of ['young adult', '26 years old', '27 лет', 'mature']) assert.equal(personEntry({ name: 'Mira', subject: 'girl', description: age + ', red hair, pink nipples' }).hidden, 1, age);
});

test('The copy of a profile takes the moved people from the library, the original stays', () => {
    const [{ profile }] = readExtBlocks(block()).items, before = JSON.stringify(profile), all = profilePeople(profile);
    const copy = profileWithLibrary(profile, all);
    assert.equal(JSON.stringify(profile), before);
    assert.ok(!copy.directorPrompt.includes('Nora') && copy.directorPrompt.includes('DIALOGUE AND TEXT'));
    assert.deepEqual([copy.parser.options.includeCharacters, copy.parser.options.includeWardrobe, copy.parser.options.checkCast, copy.parser.options.useDialogueSettings], [true, true, true, false]);
    const part = profileWithLibrary(profile, all.slice(0, 1), all);
    assert.ok(!part.directorPrompt.includes('[Nora]') && part.directorPrompt.includes('[Oleg Stone]'));
    assert.equal(part.parser.options.checkCast, false, 'whoever stays in the text may still be drawn');
    assert.equal(parseCustomProfileImport(extBlocksTransfer([{ profile: copy }]), []).length, 1);
    assert.deepEqual(profilePeople({ directorPrompt: 'sp-imagen-slots-v1 ' + NORA }), []);
    assert.deepEqual(profilePeople(null), []);
    const draft = { version: 1, personas: {}, characters: {}, organizer: { characters: {} } };
    for (const [index, person] of all.entries()) applyEntryImport(draft, { group: 'characters', entry: personEntry(person).entry }, { newId: 'character_' + index });
    assert.deepEqual(Object.values(draft.characters).map(entry => entry.name), ['Nora', 'Oleg Stone']);
});

test('People are cut out of the prompt without touching the rest', () => {
    const rest = promptWithoutPeople(PROMPT);
    assert.ok(!rest.includes('Nora') && !rest.includes('Oleg'));
    assert.ok(rest.includes('[ООС: add tiny inserts') && rest.includes(TEMPLATE) && rest.startsWith('Create one comic page'));
    assert.equal(promptPeople(rest).length, 0);
});

test('An answer with a frame and a caption is read, a second picture is not', () => {
    const prompt = '1girl, comic, two panels | girl, Nora, red hair, coat';
    assert.equal(parseImageHtml(answer(prompt)).config.prompt, prompt);
    assert.equal(parseImageHtml(answer(prompt, { frame: false })).config.prompt, prompt);
    assert.equal(parseImageHtml(answer(prompt).replaceAll('naicom>', 'my_block>')).config.prompt, prompt);
    assert.equal(parseImageHtml('<think>draft ' + answer('wrong') + '</think>\n' + answer(prompt)).config.prompt, prompt);
    assert.equal(parseImageHtml('```html\n' + answer(prompt) + '\n```').config.prompt, prompt);
    assert.throws(() => parseImageHtml(answer(prompt) + answer(prompt)));
    assert.equal(parseImageHtml(answer(prompt).replace('Вечер', 'слово '.repeat(2000))).config.prompt, prompt);
    assert.throws(() => parseImageHtml(answer(prompt).replace('Вечер', '<script>1</script>')));
    assert.throws(() => parseImageHtml(answer(prompt).replace('[IMG:GEN]', 'https://example.com/a.png')));
    assert.throws(() => parseImageHtml('<naicom><div>Only words</div></naicom>'));
});

test('An apostrophe in the prompt does not break the instruction, a cut answer is still refused', () => {
    const prompt = '1girl | girl, Nora, Oleg\'s coat, note "it\'s late"';
    assert.equal(parseImageHtml(answer(prompt, { quote: value => value })).config.prompt, prompt);
    assert.throws(() => parseImageHtml(answer(prompt, { quote: value => value }).slice(0, 120)));
});

test('Fields of other extensions are reduced to the three SP Imagen knows', () => {
    const { config } = parseImageHtml(answer('1girl | girl, Nora, coat', { attrs: { style: 'watercolor.', aspect_ratio: '4:5', image_size: '2K', seed: 5 } }));
    assert.deepEqual(config, { prompt: 'watercolor, 1girl | girl, Nora, coat', aspect_ratio: '2:3', image_size: '1K' });
    assert.equal(parseImageHtml(answer('x', { attrs: { aspect_ratio: '21:9' } })).config.aspect_ratio, '16:9');
    for (const attrs of [{ aspect_ratio: '[CHOOSE: 2:3 or 9:16]' }, { aspect_ratio: '0:0' }, { image_size: 'huge' }, { prompt: '' }, { prompt: 7 }]) assert.throws(() => parseImageHtml(answer('x', { attrs })), JSON.stringify(attrs));
});

test('Lines of every speaker are gathered at the very end, word for word and in order', () => {
    const check = prompt => validateImagePromptLayout(normalizeImagePrompt(collectLettering(prompt)));
    const two = '1girl, 1boy, comic; Nora has a speech bubble. Text in bubble: Привет | girl, Nora, coat, smiling, Text: Привет | boy, Oleg, scarf. Text: И тебе!';
    assert.equal(check(two), '1girl, 1boy, comic; Nora has a speech bubble. Text in bubble: Привет | girl, Nora, coat, smiling | boy, Oleg, scarf.\n\nText: Привет\n\nИ тебе!');
    assert.equal(check('1girl | girl, Nora, Text: Да | boy, Oleg, scarf'), '1girl | girl, Nora | boy, Oleg, scarf\n\nText: Да');
    assert.equal(check('1girl | girl, Nora, Text: "Да", red coat | boy, Oleg'), '1girl | girl, Nora, red coat | boy, Oleg\n\nText: Да');
    // The model wrote both its own lines and the common list.
    assert.equal(check('1girl | girl, Nora, Text: Да | boy, Oleg, Text: Нет\n\nText: Да\n\nНет'), '1girl | girl, Nora | boy, Oleg\n\nText: Да\n\nНет');
    // The same words of two people are two lines.
    assert.equal(check('1girl | girl, Nora, Text: Да | boy, Oleg, Text: Да'), '1girl | girl, Nora | boy, Oleg\n\nText: Да\n\nДа');
    for (const right of ['1girl | girl, Nora, coat', '1girl | girl, Nora\n\nText: Да', '1girl, sign saying "Text: open" | girl, Nora', '']) assert.equal(collectLettering(right), right);
    const lost = '1girl. Text: ' + 'long description '.repeat(40) + '| girl, Nora';
    assert.equal(collectLettering(lost), lost);
    assert.throws(() => validateImagePromptLayout(lost), /Text:/);
});

test('The phone fills names in a moved prompt and reads an ExtBlocks answer', async () => {
    const state = normalizeStylePresets({ imageProvider: 'novelai', novelai: normalizeNovelAISettings({ ...defaultNovelAISettings(), apiKey: 'TEST' }), naistera: normalizeNaisteraSettings({}), customProfiles: [] });
    state.customProfiles = [{ id: 'custom_moved', name: 'Moved', kind: 'snapshot', directorPrompt: 'Draw {{user}} in {{setvar::a::b}} one picture.', visible: true }];
    const asked = [], chat = [];
    let sent = '';
    const api = createPhoneConnect({
        getState: () => state, getContext: () => ({ chat, chatId: 'a', substituteParams: macro => macro === '{{user}}' ? 'Nora' : 'WRONG' }),
        readLibrary: async () => ({}), readWardrobe: async () => ({ wardrobe: new Map() }),
        generateText: async (id, messages) => { asked.push(messages.map(message => message.content).join('\n')); return `<naicom><div><img data-iig-instruction='{"prompt":"1girl, cafe | girl, Nora, red hair, Text: Привет","aspect_ratio":"2:3","image_size":"1K"}' src="[IMG:GEN]"><p>Подпись</p></div></naicom>`; },
        generateImage: async config => { sent = config.prompt; return { src: 'ok' }; },
    });
    await api.generate('Nora waving', null, null, { providerSettings: { ...api.getSettings(), spiDirectorId: 'custom_moved' }, wardrobeMode: 'description' });
    assert.match(asked[0], /Draw Nora in \{\{setvar::a::b\}\} one picture/);
    assert.doesNotMatch(asked[0], /WRONG/);
    assert.match(sent, /girl, Nora, red hair/);
    assert.match(sent, /\n\nText: Привет/);
    assert.doesNotMatch(sent, /Подпись/);
});

test('Rules under a person stay in the prompt, lines about looks and clothes go with the person', () => {
    const looks = '1girl, long red hair, green eyes, pale skin, slim build';
    for (const rule of ['STYLE: soft watercolor, thick paper.', 'Output only one image per answer.', 'Camera: low angle.', 'Текст в пузырях только на русском.', '---\nRules of the page: wide']) {
        assert.equal(promptPeople('[Nora] ' + looks + '\n' + rule)[0].description, looks, rule);
        assert.equal(promptWithoutPeople('[Nora] ' + looks + '\n' + rule + '\n\nEnd.'), rule + '\n\nEnd.');
    }
    const fields = '### Nora\nGender: female\nAge: 25\nHair: long, red, wavy\nEyes: green\nHeight: 170 cm\nBuild: slim, pale skin\nOutfit: black coat\n\nEnd.', [nora, ...rest] = promptPeople(fields);
    assert.equal(rest.length, 0);
    assert.deepEqual([nora.name, nora.subject, nora.outfit, promptWithoutPeople(fields)], ['Nora', 'girl', 'black coat', 'End.']);
    for (const part of ['Age: 25', 'long, red, wavy', 'green', '170 cm', 'pale skin']) assert.ok(nora.description.includes(part), part);
    assert.equal(personEntry(nora).entry.outfit, 'black coat');
    const wrapped = promptPeople('[Nora] 1girl, long red hair,\ngreen eyes, pale skin,\nslim build');
    assert.equal(wrapped[0].description, looks);
    for (const head of ['### Nora\n\n', '**Nora**\n', '[Грифон] ']) assert.equal(promptPeople(head + looks).length, 1, head);
    assert.deepEqual(promptPeople('[Nora] ' + looks + ' [Rita] ' + looks), [], 'two people in one line are left alone');
    assert.equal(promptPeople(Array.from({ length: 60 }, (_, i) => '[Nora ' + 'abcdefghij'[i % 10] + 'abcdef'[Math.floor(i / 10)] + '] ' + looks).join('\n')).length, 60);
});

test('A heading is not a person, a doubtful name is left for the player to confirm', () => {
    for (const text of ['Quality: detailed eyes, detailed hair, soft skin, sharp focus.', 'Details: glossy hair, expressive eyes, natural skin, visible pores.', 'Women: long hair, big eyes, soft skin, slim waist.', 'Masterpiece, 1girl, long red hair, green eyes, pale skin']) assert.deepEqual(promptPeople(text), [], text);
    const sure = text => promptPeople(text).map(person => person.sure);
    assert.deepEqual(sure('Nora: long red hair, green eyes, pale skin, slim build'), [false]);
    assert.deepEqual(sure('Nora: 1girl, long red hair, green eyes, pale skin'), [true]);
    assert.deepEqual(sure('[Nora] long red hair, green eyes, pale skin, slim build'), [true]);
});

test('The age is understood in words and in both languages', () => {
    const dropped = age => personEntry({ name: 'Mira', subject: 'girl', description: age + ', red hair, green eyes, small nipples' }).dropped;
    for (const age of ['age 16', 'aged 16', 'Age: 16', '16-летняя', '16летняя', 'возраст 15', 'sixteen years old', 'шестнадцать лет', 'шестнадцатилетняя', 'high school student']) assert.equal(dropped(age), 1, age);
    for (const age of ['minor scars', 'age 25', 'возраст 26', '26-летняя', 'twenty-six years old', 'двадцать шесть лет', 'шестьдесят лет', 'school teacher']) assert.equal(dropped(age), 0, age);
});

test('Lettering: several quoted lines are kept, a guess is never printed', () => {
    const both = '\n\nText: Да\n\nНет', people = 'comic | girl, Nora | boy, Oleg';
    assert.equal(collectLettering('comic | girl, Nora, Text: "Да", "Пойдём" | boy, Oleg, Text: "Нет"'), people + '\n\nText: Да\n\nПойдём\n\nНет');
    assert.equal(collectLettering('comic | girl, Nora, Text: "Да" | boy, Oleg, Text: "Нет"\n\nText: "Да"\n\n"Нет"'), people + both);
    assert.equal(collectLettering('comic | girl, Nora, Text: Да | boy, Oleg, Text: Нет\n\nText: Да\nНет'), people + both);
    for (const unclear of ['1girl, 1boy, comic | Nora, red hair, Text: Да | Oleg, scarf, Text: Нет', 'Panel 1: Nora at the door. Text: Привет! Panel 2: Oleg on a sofa. Text: Заходи. | girl, Nora', 'comic | girl, Nora, Text: Да, red coat, smiling | boy, Oleg']) {
        assert.equal(collectLettering(unclear), unclear);
        assert.throws(() => validateImagePromptLayout(collectLettering(unclear)), /Text:/);
    }
});

test('Small things of a moved block: notes, unknown context, «not a comic», broken quotes', () => {
    assert.equal(fillPromptMacros('a {{// note}}b', () => 'x'), 'a b');
    assert.ok(readExtBlocks(block({ context: [{ type: 'last_messages_by_block' }] })).items[0].lost.some(line => line.includes('источники контекста: 1')));
    assert.equal(readExtBlocks(block({ prompt: 'One picture. No panels, not a comic.\n' + TEMPLATE })).items[0].profile.kind, 'snapshot');
    const config = parseImageHtml('<naicom><img data-iig-instruction=\'{"prompt":"a sign "open" here","aspect_ratio":"4:5","image_size":"2K"}\' src="[IMG:GEN]"></naicom>').config;
    assert.deepEqual([config.prompt, config.aspect_ratio, config.image_size], ['a sign "open" here', '2:3', '1K']);
});

test('The scene keeps the text under <thinking> that was never closed and the blocks of TavernOS HUD', () => {
    const source = readFileSync(new URL('../runtime.js', import.meta.url), 'utf8');
    const piece = name => { const at = source.indexOf('function ' + name + '('); return source.slice(at, source.indexOf('\n}', at) + 2); };
    const constants = source.split('\n').filter(line => /^\s*const RP_[A-Z_]+ *=/.test(line)).join('\n');
    const clean = Function(constants + '\n' + piece('normalizePhoneMessages') + '\n' + piece('cleanRpVisualText') + '\nreturn cleanRpVisualText;')();
    const hud = '[HUD]\n{"sc":{"T":"16:35"}}\n[/HUD]';
    assert.equal(clean('<thinking>Nora waits.\n\n' + hud), 'Nora waits.\n\n' + hud);
    assert.equal(clean('<thinking>plan</thinking>Nora waits.'), 'Nora waits.');
    assert.equal(clean('<thinking>only a plan</thinking>'), '');
    assert.equal(clean('<think>a</think><thinking>Nora waits.'), 'Nora waits.');
    assert.equal(clean('Nora waits.\n\n[HUD_OFF:ab12] 16:35 | Nora [/HUD_OFF]'), 'Nora waits.\n\n[HUD_SUMMARY] 16:35 | Nora [/HUD_SUMMARY]');
    assert.equal(clean('Nora waits.\n\n[HUD_OFF:ab12][/HUD_OFF]'), 'Nora waits.');
    assert.equal(clean('Nora waits.\n\n[HUD_SUMMARY] 16:35 | Nora [/HUD_SUMMARY]'), 'Nora waits.\n\n[HUD_SUMMARY] 16:35 | Nora [/HUD_SUMMARY]');
    assert.equal(clean('Nora waits.\n[MOOD] calm'), 'Nora waits.\n calm', 'other service tags are removed as before');
});

test('The past of a grown-up does not make the person young; a hint of youth without a grown age stays', () => {
    const grown = ['adult woman, 30, has loved music since her teenage years', 'взрослая, с подросткового возраста любит музыку', 'adult, 19 years old, in her late teens',
        'woman, 27, as a child she lived by the sea', 'взрослая, 25 лет, с 15 лет занимается танцами', 'мужчина, когда был подростком, сломал руку', 'adult man, since age 12 he plays guitar',
        'woman, 24, since she was 16 years old she paints', 'взрослая, будучи школьницей, увлекалась рисованием', 'adult woman, high school teacher', 'взрослая женщина, в детском возрасте переехала',
        'man, in his childhood he lived in a village', 'adult woman, petite, short, slim, flat chest', 'взрослая, миниатюрная, низкого роста, юное лицо'];
    const young = ['girl, 15 years old, since age 5 she dances', '15 лет, с 10 лет занимается танцами', 'girl, in her late teens', 'young woman in her late teens', 'woman in her teens',
        'adult woman, body like a teen', 'взрослая, тело как у подростка', 'adult woman, childlike figure', 'woman, 16 years old', 'girl, since her teenage years', 'мальчик, когда был ребёнком',
        'adult, 17 years old', 'взрослая, но ещё ребёнок', 'несовершеннолетняя, с 12 лет поёт', 'woman, 20s, schoolgirl', 'high school student', 'girl, since she was 6 she dances, 12 years old'];
    for (const base of grown) assert.equal(isYoung(base), false, base);
    for (const base of young) assert.equal(isYoung(base), true, base);
    // The card keeps its details for the bare body.
    const made = personEntry({ name: 'Mira', subject: 'girl', description: 'adult woman, 28 years old, has danced since her teenage years, red hair, pink nipples' });
    assert.deepEqual([made.hidden, made.dropped], [1, 0]);
});
