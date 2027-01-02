import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { guideRoutes, makeGuideSteps } from '../onboarding.js';

const read = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8');

test('The guide tells about places, the copies of styles, the cleaning of the chat and an outfit out of own things', () => {
    const steps = makeGuideSteps(true), routes = guideRoutes(steps), by = id => routes.find(route => route.id === id).steps.map(step => step.title);
    assert.ok(by('library').includes('Места')); assert.ok(by('styles').includes('Почистить копии')); assert.ok(by('pictures').includes('Очистить чат от лишнего'));
    for (const title of ['Образ из своих вещей', 'Нарисовать образ']) assert.ok(by('wardrobe').includes(title), title);
    const step = title => steps.find(item => item.title === title);
    assert.equal(step('Места').selector, '[data-spi-action="places"]'); assert.match(read('index.js'), /hubMenuAction\(main,\{id:'places'/);
    assert.ok(by('library').includes('Студия')); assert.equal(step('Студия').selector, '[data-spi-action="studio"]'); assert.match(read('index.js'), /hubMenuAction\(main,\{id:'studio'/);
    assert.equal(step('Очистить чат от лишнего').selector, '[data-spi-action="diet"]'); assert.match(read('index.js'), /hubMenuAction\(section,\{id:'diet'/);
    assert.equal(step('Почистить копии').selector, '.spi-copies-line'); assert.match(read('style-copies-window.js'), /'menu_button spi-copies-line'/);
    assert.match(step('Нарисовать образ').selector, /draw-worn/); assert.match(read('wardrobe-window.js'), /key: 'draw-worn'/);
    for (const word of ['Из моих вещей', 'Взять из другого образа']) assert.ok(read('wardrobe-window.js').includes("'" + word + "'") || read('wardrobe-show.js').includes("'" + word + "'"), word);
});

test('The guide no longer sends to buttons that are gone, and a step fits a phone', () => {
    const steps = makeGuideSteps(true), text = steps.map(step => step.text).join('\n');
    assert.ok(!text.includes('Портрет на полку'), 'the picture of a card is changed by «На карточке» now');
    assert.ok(text.includes('«На карточке»')); assert.match(read('vanity-window.js'), /'На карточке'/);
    for (const step of steps) assert.ok(step.text.length <= 700, step.title + ': ' + step.text.length);
});

test('The frame of a step shows only the part of the target that can be seen', () => {
    const src = read('onboarding.js');
    assert.match(src, /function seenPart\(node\)/);
    assert.match(src, /const rect=seenPart\(target\)/);
    // The top of a tall target is brought out from under the edge of its list.
    assert.match(src, /if\(hidden>0\)list\.scrollTop-=hidden;/);
    // The buttons under a post live in a shadow root: the walk goes on through its host.
    assert.match(src, /const parentOf=node=>node\.parentElement\|\|node\.getRootNode\?\.\(\)\?\.host\|\|null;/);
});

test('A floating menu is not scrolled to, or it closes and the step under a post loses its frame', () => {
    const src = read('onboarding.js');
    assert.match(src, /function canScrollTo\(node\)/);
    assert.match(src, /if\(canScrollTo\(target\)\)target\.scrollIntoView/);
    assert.match(src, /let list=canScrollTo\(target\)\?parentOf\(target\):null;/);
    // media-slots closes the menu of formats on any scroll of the page: that is why the guide must not scroll it.
    assert.match(read('media-slots.js'), /function viewportChanged\(event\) \{\s*if \(openMenu && event\.target !== openMenu\.node\) closeToolsMenu\(\);/);
});

test('A step that waits for a press lets the player on when the card covers the button', () => {
    const src = read('onboarding.js');
    assert.match(src, /next\.disabled=true; next\.dataset\.wait='1';/);
    assert.match(src, /delete next\.dataset\.wait;/);
    assert.match(src, /if\(cut>rect\.width\*rect\.height\*\.5\)\{next\.disabled=false;/);
});
