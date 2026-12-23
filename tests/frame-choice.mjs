import test from 'node:test';
import assert from 'node:assert/strict';
import { FRAMES, frameInstruction, frameName, framePrompt, frameSlots } from '../frame-clothing.js';
import { experimentalDirectorPrompt, parseExperimentalDirector } from '../experimental-director.js';

const BOOTS = 'white cotton shirt with rolled sleeves, blue jeans, black leather boots';
const person = (view, extra = {}) => ({ subject: 'girl', name: 'Rita', appearance: view ? '[[NESS_VIS:rita:' + view + ']]' : 'short brown hair', wardrobe: BOOTS, action: 'smiling', ...extra });
const slots = extra => frameSlots({ opening: 'single illustration', scene: 'sunlit cafe', characters: [person('')], ...extra });
const booted = got => got.characters.map(one => /boots/.test(one.wardrobe));

test('the framing is recognised in the own words of a model', () => {
    for (const name of Object.keys(FRAMES)) assert.equal(frameName(name), name);
    for (const [said, name] of [['Full-body', 'full body'], ['waist-up', 'upper body'], ['medium shot', 'upper body'], ['medium full shot', 'cowboy shot'], ['head and shoulders', 'portrait'], ['close-up', 'portrait'], ['wide shot', 'full body'], ['Detail of hands', 'detail'], ['', ''], ['dreamy', '']]) assert.equal(frameName(said), name, said);
    for (const odd of [undefined, null, 4, {}, ['upper body']]) assert.equal(frameName(odd), '');
});

test('the named framing works where plain words said nothing', () => {
    assert.deepEqual(booted(slots()), [true], 'as before without the field');
    for (const frame of ['portrait', 'upper body', 'cowboy shot']) {
        const got = slots({ frame }); assert.deepEqual(booted(got), [false], frame); assert.equal(got.opening, 'single illustration, ' + frame);
    }
    assert.equal(slots({ frame: 'full body' }).opening, 'single illustration, full body'); assert.deepEqual(booted(slots({ frame: 'full body' })), [true]);
    const detail = slots({ frame: 'detail', opening: 'close-up of a hand' }); assert.deepEqual(booted(detail), [true]); assert.equal(detail.opening, 'close-up of a hand');
});

test('everybody may have an own framing', () => {
    assert.deepEqual(booted(slots({ frame: 'full body', characters: [person(''), person('', { name: 'Alex', frame: 'upper body' })] })), [true, false]);
    assert.deepEqual(booted(slots({ frame: 'upper body', characters: [person(''), person('', { name: 'Alex', frame: 'full body' })] })), [false, true]);
});

test('a director who contradicts itself loses nothing', () => {
    assert.deepEqual(booted(slots({ frame: 'upper body', scene: 'wide shot of a cafe' })), [true]);
    const marked = slots({ frame: 'upper body', characters: [person('full_front')] }); assert.deepEqual(booted(marked), [true]); assert.equal(marked.opening, 'single illustration');
    assert.match(slots({ frame: 'upper body', characters: [person('', { action: 'lacing her boots' })] }).characters[0].wardrobe, /boots/);
});

test('pages and the scrapbook keep their own rules', () => {
    const page = slots({ single: false, frame: 'upper body', chosen: 'upper body' }); assert.deepEqual(booted(page), [true]); assert.equal(page.opening, 'single illustration');
    assert.equal(slots({ strict: true, frame: 'full body', characters: [person('head')] }).opening, 'single illustration');
});

test('the choice of the player wins over the director', () => {
    const got = slots({ chosen: 'upper body', frame: 'full body', opening: 'cinematic illustration, full body, wide shot', scene: 'a wide shot of the old bridge', characters: [person('full_back')] });
    assert.deepEqual(booted(got), [false]); assert.equal(got.opening, 'cinematic illustration, waist-up shot, upper body'); assert.equal(got.scene, 'a waist-up shot of the old bridge');
    assert.equal(got.characters[0].appearance, '[[NESS_VIS:rita:upper_back]]');
    const face = slots({ chosen: 'portrait', opening: 'close-up portrait', scene: 'head-and-shoulders shot at a window', characters: [person('upper_front')] });
    assert.equal(face.characters[0].appearance, '[[NESS_VIS:rita:head]]'); assert.equal(face.scene, 'head-and-shoulders shot at a window'); assert.equal(face.opening, 'close-up portrait');
    const whole = slots({ chosen: 'full body', opening: 'close-up illustration', scene: 'eye-level medium shot, cafe', characters: [person('upper_front')] });
    assert.deepEqual(booted(whole), [true]); assert.equal(whole.opening, 'full-body shot illustration'); assert.equal(whole.scene, 'eye-level full-body shot, cafe');
    const words = JSON.stringify(slots({ chosen: 'odd' })); assert.equal(words, JSON.stringify(slots()));
});

test('without fitted clothes only the camera follows the choice', () => {
    const got = slots({ chosen: 'upper body', fit: false }); assert.deepEqual(booted(got), [true]); assert.match(got.opening, /upper body$/);
});

test('the parser reads the field, survives anything in it and never prints it', () => {
    const raw = extra => JSON.stringify({ schema: 'sp-imagen-slots-v1', aspect_ratio: '2:3', opening: 'single illustration', scene: 'sunlit cafe', borders: '', bubbles: [], characters: [person('')], lettering: [], ...extra });
    const read = (extra, options) => parseExperimentalDirector(raw(extra), { kind: 'snapshot', fitClothes: true, ...options }).config.prompt;
    assert.match(read({ frame: 'upper body' }), /upper body/); assert.doesNotMatch(read({ frame: 'upper body' }), /boots/);
    for (const frame of [null, 7, [], {}, 'whatever | girl, x']) { const prompt = read({ frame }); assert.match(prompt, /boots/); assert.doesNotMatch(prompt, /whatever/); }
    assert.match(read({ frame: 'upper body' }, { fitClothes: false }), /boots/); assert.doesNotMatch(read({ frame: 'upper body' }, { fitClothes: false }), /upper body/);
    assert.match(read({}, { fitClothes: false, chosenFrame: 'cowboy shot' }), /cowboy shot[\s\S]*boots/);
    assert.match(parseExperimentalDirector(raw({ frame: 'upper body', opening: 'comic page; 2 panels', borders: 'ink' }), { kind: 'comic', fitClothes: true }).config.prompt, /boots/);
});

test('a prompt without slots follows the choice too', () => {
    const prompt = '1girl, sunlit cafe, full body | girl, Rita, [[NESS_VIS:rita:full_front]]; ' + BOOTS + '; smiling';
    const got = framePrompt(prompt, { wardrobe: [BOOTS], chosen: 'upper body' });
    assert.match(got, /^1girl, sunlit cafe, waist-up shot, upper body \| girl, Rita, \[\[NESS_VIS:rita:upper_front\]\]; /); assert.doesNotMatch(got, /boots/);
    assert.match(framePrompt(prompt, { wardrobe: [BOOTS], chosen: 'upper body', fit: false }), /boots/);
    assert.equal(framePrompt(prompt, { wardrobe: [BOOTS] }), prompt);
});

test('the director hears about the field, a page and the shipped prompts do not change', () => {
    const asked = frameInstruction({ markers: true });
    for (const name of [...Object.keys(FRAMES), 'detail']) assert.ok(asked.includes('"' + name + '"'));
    assert.match(asked, /NESS_VIS/); assert.doesNotMatch(frameInstruction(), /NESS_VIS/);
    assert.match(frameInstruction({ chosen: 'upper body' }), /CHOSEN BY THE USER: "upper body"[\s\S]*"frame"/);
    assert.doesNotMatch(frameInstruction({ chosen: 'upper body', slots: false }), /JSON|"frame"/);
    assert.equal(frameInstruction({ slots: false }), ''); assert.equal(frameInstruction({ chosen: 'odd', slots: false }), '');
    assert.doesNotMatch(experimentalDirectorPrompt('snapshot'), /"frame"/);
});

const page = (frame, { view = '', scene = 'cafe; Panel 1: splash panel, two-shot; Panel 2: inset panel, face', action = 'Panel 1: smiling; Panel 2: laughing' } = {}) => frameSlots({ opening: 'comic page; 2 panels', scene, single: false, characters: [person(view, { frame, action })] });
const kept = (...args) => booted(page(...args))[0];

test('a page loses shoes only when no panel can show them', () => {
    assert.equal(kept({ 1: 'cowboy shot', 2: 'portrait' }), false); assert.equal(kept({ 1: 'full body', 2: 'portrait' }), true);
    assert.equal(kept({ 1: 'detail', 2: 'portrait' }), true, 'hands may rest on a lap');
    assert.equal(kept([{ panel: 1, frame: 'upper body' }, { panel: 2, frame: 'portrait' }]), false); assert.equal(kept(['upper body', 'full body']), true); assert.equal(kept('upper body'), false);
    assert.equal(page({ 1: 'cowboy shot', 2: 'portrait' }).opening, 'comic page; 2 panels', 'every panel names its own framing');
});

test('an unclear page keeps everything', () => {
    for (const frame of [undefined, null, '', {}, [], 5, { 1: 'upper body' }, { 1: 'upper body', 2: 'dreamy' }, { 1: null, 2: 'portrait' }]) assert.equal(kept(frame), true, JSON.stringify(frame));
    assert.equal(kept({ 1: 'upper body', 2: 'portrait' }, { scene: 'cafe; Panel 1: wide shot of the cafe; Panel 2: face' }), true, 'the words of the panel are wider');
    assert.equal(kept({ 1: 'upper body', 2: 'portrait' }, { action: 'Panel 1: lacing her boots; Panel 2: laughing' }), true, 'the pose needs them');
    assert.equal(kept({ 1: 'upper body', 2: 'portrait' }, { view: 'full_front' }), true); assert.equal(kept({ 1: 'full body', 2: 'portrait' }, { view: 'upper_front' }), true); assert.equal(kept({ 1: 'portrait', 2: 'portrait' }, { view: 'upper_front' }), false);
});

test('a wide panel without this person does not matter', () => {
    const got = frameSlots({ opening: 'comic page; 2 panels', scene: 'Panel 1: wide shot, Alex at the door; Panel 2: Rita, face', single: false, characters: [person('', { name: 'Alex', frame: { 1: 'full body' }, action: 'Panel 1: waving' }), person('', { frame: { 2: 'portrait' }, action: 'Panel 2: laughing' })] });
    assert.deepEqual(booted(got), [true, false]);
});

test('the switches of the director window', async () => {
    const { namesFrame } = await import('../generation-presets.js');
    assert.deepEqual([{}, undefined, { frameOnPages: false }, { frameByDirector: false }].map(state => [namesFrame(state), namesFrame(state, true)]), [[true, true], [true, true], [true, false], [false, false]]);
    const raw = JSON.stringify({ schema: 'sp-imagen-slots-v1', aspect_ratio: '2:3', frame: 'upper body', opening: 'single illustration', scene: 'sunlit cafe', borders: '', bubbles: [], characters: [person('', { frame: 'portrait' })], lettering: [] });
    assert.match(parseExperimentalDirector(raw, { kind: 'snapshot', fitClothes: true, framing: false }).config.prompt, /single illustration; [\s\S]*boots/);
    const asked = frameInstruction({ page: true, markers: true }); assert.match(asked, /"frame":\{"1":/); assert.match(asked, /widest panel/); assert.equal(frameInstruction({ page: true, slots: false }), '');
});

const seen = (chosen, scene, extra = {}) => slots({ chosen, scene, ...extra }).scene;
const opened = (chosen, opening) => slots({ chosen, opening }).opening;

test('the choice changes the camera and nothing else', () => {
    for (const [chosen, scene, want] of [
        ['upper body', 'eye-level full body shot', 'eye-level waist-up shot'], ['upper body', 'an establishing shot of the harbor', 'a waist-up shot of the harbor'], ['upper body', 'full-body framing, rain', 'waist-up shot, rain'],
        ['full body', 'waist-up shot', 'full-body shot'], ['upper body', 'medium long shot', 'waist-up shot'], ['full body', 'framed from the waist up', 'framed as a full-body shot'], ['cowboy shot', 'medium two-shot, Rita and Alex', 'thighs-up two-shot, Rita and Alex'],
        ['full body', 'extreme close-up of her face, 85mm', 'full-body shot, 85mm'], ['full body', 'low-angle cowboy shot, feet out of frame', 'low-angle full-body shot'], ['upper body', 'A cafe. Wide shot. Rain', 'A cafe. Waist-up shot. Rain'],
    ]) assert.equal(seen(chosen, scene), want);
    for (const scene of ['soaked from head to toe', 'covered in mud head-to-toe, low angle', 'a full-body mirror', 'a full-length fur coat on a hanger', 'a sign reading "Full Body Gym"', 'a poster «full body»', "a poster 'full body', night", 'a long shot glass']) assert.equal(seen('upper body', scene), scene);
    for (const scene of ['close-up of the letter', 'mud on her upper body', 'a portrait on the wall', 'knees-up on the sofa']) assert.equal(seen('full body', scene), scene);
});

test('weights, brackets and other tags survive the choice', () => {
    assert.equal(opened('upper body', '1.2::soft light, film grain::, 1.1::warm light, film grain::'), '1.2::soft light, film grain::, 1.1::warm light, film grain::, upper body');
    assert.equal(opened('upper body', '{dramatic, moody}, {soft, moody}'), '{dramatic, moody}, {soft, moody}, upper body');
    assert.equal(opened('full body', '1.2::close-up::, dutch angle'), '1.2::full-body shot::, dutch angle'); assert.equal(opened('full body', 'upper body portrait'), 'full-body shot');
    assert.equal(opened('full body', 'a portrait of Rita'), 'a full-body shot of Rita'); assert.equal(opened('cowboy shot', 'cowboy shot, illustration'), 'cowboy shot, illustration');
    assert.equal(opened('upper body', 'poster "Upper Body Gym"'), 'poster "Upper Body Gym", upper body', 'printed words are not the tag');
    assert.equal(slots({ chosen: 'upper body', characters: [person('legs')] }).characters[0].appearance, '[[NESS_VIS:rita:upper_front]]');
});

test('a single picture that contradicts itself keeps the clothes', () => {
    assert.deepEqual(booted(slots({ frame: 'upper body', scene: 'wide shot of the cafe', characters: [person('', { frame: 'upper body' })] })), [true]);
    assert.deepEqual(booted(slots({ frame: 'upper body', scene: 'full body', characters: [person('full_front'), person('', { name: 'Alex' })] })), [true, true]);
    assert.equal(slots({ frame: 'upper body', characters: [person(''), person('', { name: 'Alex', frame: 'full body' })] }).opening, 'single illustration', 'no tag that crops Alex');
    for (const said of ['close-up of her legs', 'waist-down close-up', 'lower body']) { assert.equal(frameName(said), 'detail'); assert.deepEqual(booted(slots({ frame: said })), [true]); }
    assert.equal(frameName('from the middle of the thighs up'), 'cowboy shot');
});

test('a page is trimmed only when every panel is known', () => {
    const two = 'Panel 1: Rita; Panel 2: Rita, running', plain = { action: 'running' };
    for (const [frame, more] of [
        ['upper body', { scene: 'Panel 1: wide shot, Rita walks in; Panel 2: face' }], [{ 'Panel 1': 'upper body', 'Panel 2': 'portrait' }, { scene: 'Panel 1: wide shot; Panel 2: face', ...plain }],
        [{ 1: 'upper body' }, { scene: two, ...plain }], [{ 1: 'upper body' }, { scene: two, action: 'Panels 1 and 2: running' }], [{ 1: 'upper body' }, { scene: two, action: 'Panels 1-2: running' }], [{ 1: 'upper body' }, { scene: two, action: 'all panels: running' }],
        [['upper body'], { scene: two, ...plain }], [{ 1: 'upper body' }, { scene: 'a cafe', ...plain }], [{ 1: 'upper body', 2: 'portrait' }, { scene: 'full-body figure behind the page; Panel 1: a; Panel 2: b' }],
        [{ first: 'upper body', second: 'portrait' }, {}], [{ 1: 'upper body', 2: 'portrait' }, { scene: 'Panel 1: whole figure; Panel 2: b' }], [{ 1: 'upper body' }, { scene: two, action: 'Panel 1: smiling' }],
    ]) assert.equal(kept(frame, more), true, JSON.stringify([frame, more]));
    assert.equal(kept({ 'Panel 1': 'upper body', panel_2: 'portrait' }), false); assert.equal(kept({ 1: 'upper body', 2: 'portrait' }, { scene: two, ...plain }), false);
});

test('a prompt of plain tags follows the choice', () => {
    const go = (prompt, chosen, extra) => framePrompt(prompt, { wardrobe: [BOOTS], chosen, ...extra });
    assert.equal(go('1girl, full body shot, cafe, black leather boots', 'upper body'), '1girl, waist-up shot, cafe, upper body'); assert.equal(go('1girl, full body shot, black leather boots', 'upper body', { fit: false }), '1girl, waist-up shot, black leather boots, upper body');
    assert.match(go('1girl, close-up, cafe | girl, Rita; smiling', 'full body'), /^1girl, full-body shot, cafe \| girl/); assert.match(go('1girl, portrait, cafe | girl, Rita; smiling', 'cowboy shot'), /^1girl, thighs-up shot, cafe, cowboy shot \| girl/);
    assert.equal(framePrompt('1girl, full body shot, cafe', { wardrobe: [BOOTS] }), '1girl, full body shot, cafe');
});

test('a very long prompt stays fast', () => {
    const from = performance.now(), many = Array.from({ length: 8000 }, (_, i) => 'tag ' + i).join(', ');
    slots({ chosen: 'upper body', opening: many + ', full body', scene: many + ' '.repeat(50000) + '"'.repeat(20000) }); page({ 1: 'portrait' }, { scene: 'Panel 1: '.repeat(4000), action: 'Panels 1, '.repeat(4000) + '1, '.repeat(9000) });
    assert.ok(performance.now() - from < 1500, String(performance.now() - from));
});
