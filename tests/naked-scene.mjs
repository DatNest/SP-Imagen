import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { anchorNow } from '../wardrobe-story.js';
import { applyClosetToWardrobe, dressedPeople, ensureCloset, normalizeOutfit } from '../wardrobe-closet.js';
import { wardrobeCoverage } from '../wardrobe-state.js';
import { paintedNames, stripped } from '../wardrobe-paint.js';
import { stripped as fromBare } from '../wardrobe-bare.js';

// Everything of an outfit taken off: the picture of the scene draws the person undressed (decision of Sasha and the author, 30.12.2026).
const read = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8');
const towel = { id: 't', slot: 'full', text: 'white bath towel', label: 'банное полотенце' };
const nails = { id: 'n', slot: 'nails', text: 'cherry red fingernails', label: 'cherry gold gradient' };
const bath = normalizeOutfit({ id: 'bath', owner: 'c1', name: 'Банное полотенце', pieces: [towel, nails] });
const closet = ensureCloset({ closet: { outfits: [bath] } });
const mira = { key: 'c1', name: 'Mira', aliases: [], active: true, inLibrary: true };
let clock = 0;
const post = mes => ({ name: 'Mira', mes, send_date: '2026-01-01T00:00:' + String(clock++).padStart(4, '0') });
const scene = (chat, at = anchorNow(chat)) => dressedPeople({ closet, people: [mira], worn: { c1: { id: 'bath', off: [], at } }, story: { chat, follow: true } });
const old = 'black sweatshirt, plaid lounge shorts';

test('The story takes the towel off: the old tag of the chat does not dress her again', () => {
    const chat = [post('Утро.')], at = anchorNow(chat);
    assert.equal(scene(chat, at)[0].naked, undefined, 'the towel is on');
    chat.push(post('Она уронила полотенце.\n<!--[wear: Mira | банное полотенце | off]-->'));
    const rows = scene(chat, at);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].naked, true);
    const wardrobe = new Map([['Mira', old]]);
    const used = applyClosetToWardrobe(wardrobe, rows, { priority: 'closet', keepRecords: true });
    assert.equal(wardrobe.get('Mira'), 'no clothing, cherry red fingernails');
    assert.deepEqual(used, [{ name: 'Mira', outfit: 'Банное полотенце' }], 'the old tag is not sent as the condition of the clothes either');
    assert.deepEqual(wardrobeCoverage(wardrobe.get('Mira')), { upper: 'uncovered', lower: 'uncovered' });
    assert.deepEqual(paintedNames(wardrobe), [], 'not "only make-up, the clothes are simply not recorded"');
    // The same with "$$" instead of the spaces.
    const again = [post('Утро.')], from = anchorNow(again);
    again.push(post('Снова.\n<!--[wear:$$Mira$$|$$банное$$полотенце$$|$$off]-->'));
    assert.equal(scene(again, from)[0].naked, true);
});

test('Nothing at all is left, a young person, «Метки» first, the towel still on', () => {
    const plain = normalizeOutfit({ id: 'bath', owner: 'c1', name: 'Полотенце', pieces: [towel] });
    const empty = new Map([['Mira', old]]);
    applyClosetToWardrobe(empty, [{ person: mira, outfit: plain, pieces: [], naked: true }]);
    assert.equal(empty.get('Mira'), 'no clothing');
    const young = new Map([['Kid', old]]);
    applyClosetToWardrobe(young, [{ person: { name: 'Kid', young: true }, outfit: bath, pieces: [nails], naked: true }]);
    assert.equal(young.get('Kid'), 'plain white tank top, plain knee-length shorts, cherry red fingernails');
    // «Метки» first: a tag of the post wins; without a tag the wardrobe says it.
    const tagged = new Map([['Mira', old]]);
    applyClosetToWardrobe(tagged, [{ person: mira, outfit: bath, pieces: [nails], naked: true }], { priority: 'chat' });
    assert.equal(tagged.get('Mira'), old);
    const untagged = new Map();
    applyClosetToWardrobe(untagged, [{ person: mira, outfit: bath, pieces: [nails], naked: true }], { priority: 'chat' });
    assert.equal(untagged.get('Mira'), 'no clothing, cherry red fingernails');
    const dressed = new Map([['Mira', old]]);
    applyClosetToWardrobe(dressed, scene([post('Утро.')]));
    assert.equal(dressed.get('Mira'), 'white bath towel, cherry red fingernails');
    // A look of the table alone had no clothes to take off: the chat still dresses the person.
    assert.equal(stripped([nails], [nails]), false);
    assert.equal(stripped([{ slot: 'shoes', text: 'boots' }], []), false);
    assert.equal(fromBare, stripped, 'one rule for «Нарисовать» and for the scene');
    assert.deepEqual(wardrobeCoverage('red nails'), { upper: 'unknown', lower: 'unknown' });
});

test('The director follows the posts when they undress somebody, the hand of the player stays final', () => {
    const director = read('experimental-director.js'), runtime = read('runtime.js');
    assert.match(director, /when the RP posts of this moment clearly show a character taking garments off or already undressed, follow the posts/);
    assert.match(director, /Never undress a minor: dress them in plain clothes instead\./);
    assert.doesNotMatch(runtime, /CURRENT WARDROBE alone decides/);
    assert.doesNotMatch(runtime, /These confirmed states override/);
    assert.match(runtime, /The user has set these states: they override conflicting wardrobe assumptions/);
    assert.match(read('wardrobe-window.js'), /на картинке герой будет без одежды/);
});
