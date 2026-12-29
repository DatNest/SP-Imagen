// "$$" and blanks that only look like spaces, in the answers of the text model and in the rating of the scene.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spaced, unspaced } from '../spacer.js';
import { generateTextCompletion } from '../text-api.js';
import { parseReviewAssessment } from '../wardrobe-state.js';

const direct = { mode: 'direct', endpoint: 'https://example.com/v1', approvedOrigin: 'https://example.com', apiKey: 'k', model: 'm', jailbreak: true, jailbreakText: 'Write $$ instead of spaces.' };
const catalog = { 'Romance / Attraction': 'warm light', 'Calm': 'soft light' };

test('"$$" and the look-alike blanks become plain spaces; spaced keeps every place, the emoji joiner stays in an answer', () => {
    assert.equal(unspaced('Romance$$/$$Attraction'), 'Romance / Attraction');
    for (const gap of ['$$', '&nbsp;', '&#160;', '\u00a0', '\u2800', '\u3164', '\u200b']) assert.equal(unspaced('red' + gap + 'dress'), 'red dress', JSON.stringify(gap));
    assert.equal(spaced('a$$b&nbsp;c').length, 'a$$b&nbsp;c'.length);
    assert.equal(spaced('a$$b'), 'a  b');
    assert.equal(unspaced('Hi 👩\u200d🍳'), 'Hi 👩\u200d🍳');
    assert.equal(unspaced('plain text, $5 and $ 6'), 'plain text, $5 and $ 6');
    assert.equal(unspaced('A sign: $$$'), 'A sign: $$$');
    assert.equal(unspaced('two$$$$spaces'), 'two spaces');
});

test('The answer of the text model is read with plain spaces, the request itself goes out unchanged', async () => {
    const old = globalThis.fetch, sent = [];
    const answer = '{"mood":"Romance$$/$$Attraction","rating":"nsfw","coverage":[{"name":"Mira","upper":"uncovered","lower":"uncovered"}]}';
    globalThis.fetch = async (url, options) => { sent.push(options.body); return { ok: true, json: async () => ({ choices: [{ message: { content: answer }, finish_reason: 'stop' }] }) }; };
    try {
        const text = await generateTextCompletion(direct, [{ role: 'system', content: 'Rate.' }, { role: 'user', content: 'She$$undressed.' }], undefined, null);
        assert.equal(JSON.parse(text).mood, 'Romance / Attraction');
        assert.deepEqual(parseReviewAssessment(text, catalog), { mood: 'Romance / Attraction', rating: 'nsfw', coverage: [{ name: 'Mira', upper: 'uncovered', lower: 'uncovered' }] });
        const body = JSON.parse(sent[0]);
        assert.ok(body.messages.some(m => m.content === 'She$$undressed.'), 'the story text is not changed');
        assert.ok(body.messages.some(m => m.content.includes('Write $$ instead of spaces.')), 'the jailbreak still goes out');
    } finally { globalThis.fetch = old; }
});

test('A mood written otherwise or unknown does not throw away the rating and the coverage', () => {
    const coverage = [{ name: 'Mira', upper: 'uncovered', lower: 'covered' }];
    assert.equal(parseReviewAssessment(JSON.stringify({ mood: 'romance /  attraction', rating: 'NSFW', coverage }), catalog).mood, 'Romance / Attraction');
    assert.deepEqual(parseReviewAssessment(JSON.stringify({ mood: 'Lust', rating: 'nsfw', coverage }), catalog), { mood: '', rating: 'nsfw', coverage });
    assert.deepEqual(parseReviewAssessment('Here it is:\n' + JSON.stringify({ mood: 'NONE', rating: 'nsfw', coverage: [{ name: 'Mira', upper: 'Uncovered', lower: 'UNKNOWN' }] }) + '\nDone.', catalog),
        { mood: '', rating: 'nsfw', coverage: [{ name: 'Mira', upper: 'uncovered', lower: 'unknown' }] });
    assert.deepEqual(parseReviewAssessment('calm', catalog), { mood: 'Calm', rating: null, coverage: [] });
    assert.equal(parseReviewAssessment('invalid', catalog), null);
    assert.equal(parseReviewAssessment('{"note":"nothing"}', catalog), null);
    assert.equal(parseReviewAssessment(JSON.stringify({ mood: 'Calm', rating: 'maybe' }), catalog).rating, null);
});
