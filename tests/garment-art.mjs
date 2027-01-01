import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { garmentColour, garmentLook, garmentOf, garmentPart } from '../garment-art.js';

const kind = (slot, label, text = '') => garmentOf({ slot, label, text });

test('The part of an outfit decides between two words of one name', () => {
    assert.equal(kind('top', '', 'white dress shirt'), 'shirt');
    assert.equal(kind('full', '', 'denim shirt dress with a belt'), 'shirtdress');
    assert.equal(kind('outer', '', 'black denim jacket'), 'denimjacket');
    assert.equal(kind('outer', '', 'beige trench coat with a belt'), 'coat');
    assert.equal(kind('head', '', 'black top hat'), 'tophat');
    assert.equal(kind('shoes', '', 'high-top sneakers'), 'sneakers');
    assert.equal(kind('acc', 'Шпилька'), 'hairclip');
    assert.equal(kind('shoes', 'Шпильки'), 'heels');
    assert.equal(kind('under', 'Ночная сорочка'), 'chemise');
});
test('The cut is told by any words, the name goes before the description', () => {
    for (const [slot, label, text, want] of [
        ['full', 'Вечернее платье в пол', '', 'gown'], ['full', '', 'ivory lace wedding dress', 'weddingdress'], ['full', 'Платье с коротким рукавом', '', 'dress'], ['full', 'Платье-рубашка', '', 'shirtdress'],
        ['full', 'Платье', 'short black cocktail dress', 'minidress'], ['bottom', 'Плиссированная мини-юбка', '', 'pleatedskirt'], ['bottom', '', 'black pencil skirt', 'pencilskirt'], ['full', 'Спортивный костюм', '', 'tracksuit'],
        ['full', 'Школьная форма', '', 'sailor'], ['full', 'Зимний комбинезон', '', 'snowsuit'], ['full', '', 'denim overalls', 'dungarees'], ['outer', 'Парка с меховым капюшоном', '', 'parka'], ['outer', 'Плащ', 'black wool cloak', 'cloak'],
        ['outer', '', 'grey jacket, buttoned down', 'jacket'], ['outer', '', 'down jacket', 'puffer'], ['shoes', 'Туфли', 'brown leather loafers', 'shoes'],
    ]) assert.equal(kind(slot, label, text), want, label + ' / ' + text);
});
test('The Middle Ages and the little ones have their own things', () => {
    for (const [slot, label, want] of [
        ['full', 'Средневековое платье', 'kirtle'], ['outer', 'Кольчуга', 'chainmail'], ['outer', 'Гамбезон', 'gambeson'], ['head', 'Рыцарский шлем', 'knighthelm'], ['acc', 'Латные перчатки', 'gauntlets'], ['shoes', 'Поножи', 'greaves'], ['acc', 'Меч', 'sword'], ['acc', 'Щит', 'shield'],
        ['full', 'Детское платье', 'kiddress'], ['full', 'Детский комбинезон', 'sleepsuit'], ['under', 'Детское боди', 'babybody'], ['head', 'Чепчик', 'bonnet'], ['shoes', 'Пинетки', 'booties'], ['acc', 'Слюнявчик', 'bib'], ['acc', 'Соска', 'pacifier'],
    ]) assert.equal(kind(slot, label), want, label);
    // "Baby" is not always about a child.
    assert.deepEqual([kind('full', '', 'baby blue dress'), kind('full', '', 'babydoll dress'), kind('top', '', 'white baby tee')], ['dress', 'minidress', 'tee']);
});
test('A thing on a wrong shelf is still drawn as itself', () => {
    assert.equal(kind('acc', 'Бархатное платье'), 'dress');
    assert.equal(kind('own_abcd', 'Кольцо'), 'ring');
});
test('Unknown words fall back to the part, unknown parts to a garment bag, odd data breaks nothing', () => {
    assert.equal(kind('top', 'Нечто'), 'tee');
    assert.equal(kind('bottom', ''), 'pants');
    for (const slot of ['own_abcd', 'toString', 'constructor', undefined, null]) assert.equal(kind(slot, 'Нечто'), 'cover');
    for (const piece of [undefined, null, {}, { slot: 'acc', label: null, text: 7 }]) assert.equal(typeof garmentLook(piece), 'string');
    assert.equal(kind('acc', 'x'.repeat(200000)), 'box');
});
test('The colour is told by the name first, then by the description', () => {
    assert.equal(garmentColour({ slot: 'bottom', label: 'Джинсы', text: 'black skinny jeans' }), '#34323b');
    assert.notEqual(garmentColour({ slot: 'full', label: 'Тёмно-синее платье' }), garmentColour({ slot: 'full', label: 'Синее платье' }));
    // "dark" belongs to the buttons, not to the shirt.
    assert.equal(garmentColour({ slot: 'top', label: 'Блузка', text: 'white shirt with dark buttons' }), garmentColour({ slot: 'top', label: 'Белая блузка' }));
    assert.equal(garmentColour({ slot: 'top', label: 'Топ' }), '');
    for (const label of ['Красный', 'Нежно-розовая', 'Светлая футболка', 'Тёмная кофта', 'Чёрный']) assert.match(garmentColour({ slot: 'top', label }), /^#[\da-f]{6}$/);
});
test('A new thing finds its part by its name', () => {
    assert.deepEqual(['белая шляпа', 'чулки', 'кроссовки', 'denim jacket', 'серьги', 'пижама', 'костюм', 'меч', 'мечта', 'ш', ''].map(garmentPart), ['head', 'under', 'shoes', 'outer', 'acc', 'full', 'full', 'acc', '', '', '']);
});
test('Every kind has a drawing and a sheet, and the words of the player never reach the markup', () => {
    const source = readFileSync(new URL('../garment-art.js', import.meta.url), 'utf8').replace(/\r/g, '');
    const part = (from, to) => source.slice(source.indexOf(from), source.indexOf(to));
    const drawings = new Set([...part('const DRAWINGS', 'const SHEET').matchAll(/^ {4}(\w+): \(\)/gm)].map(hit => hit[1]));
    const sheets = new Set([...part('const SHEET', 'const TILES').matchAll(/(\w+): '[\d. -]+'/g)].map(hit => hit[1]));
    const kinds = [...part('const NAMES', '.map(([kind').matchAll(/^ {4}\['(\w+)'/gm)].map(hit => hit[1]).concat('cover');
    const cuts = [...part('const STYLES', 'const cutOf').matchAll(/(\w+): (?:'|KID|OLD)/g)].map(hit => hit[1].replace('2', ''));
    kinds.push(...cuts, 'zipjacket'); assert.ok(cuts.length > 100);
    assert.deepEqual([...drawings].filter(name => !kinds.includes(name)), [], 'every drawing has its words');
    assert.ok(kinds.length > 45);
    for (const name of kinds) { assert.ok(drawings.has(name), name + ' drawing'); assert.ok(sheets.has(name), name + ' sheet'); }
    assert.ok(!/innerHTML[^\n]*(label|text)/.test(source));
});

test('A cloth named by an adjective does not decide what the thing is', () => {
    for (const [name, part] of Object.entries({ 'джинсовая куртка': 'outer', 'джинсовка': 'outer', 'джинсовая рубашка': 'top', 'джинсовый сарафан': 'full', 'трикотажное платье': 'full', 'трикотажный свитер': 'top', 'плюшевый халат': 'outer', 'костюмные брюки': 'bottom', 'пара джинсов': 'bottom', 'трико': 'bottom', 'плюшевый мишка': 'acc', 'брючный костюм': 'full' })) assert.equal(garmentPart(name), part, name);
    assert.match(kind('bottom', 'джинсовая юбка'), /skirt/); assert.match(kind('bottom', 'джинсовые шорты'), /shorts/); assert.match(kind('outer', 'джинсовка'), /jacket|denim/);
    assert.equal(kind('acc', 'старинная камея'), 'brooch'); assert.equal(kind('acc', '', 'cameo at the collar'), 'brooch'); assert.equal(kind('acc', 'бархатка с камеей'), 'choker');
});

test('The colour of a detail is not the colour of the garment', () => {
    const tint = (slot, label, text = '') => garmentColour({ slot, label, text }), white = tint('top', 'белая футболка'), black = tint('top', 'чёрная футболка'), red = tint('full', 'красное платье');
    assert.equal(tint('full', 'платье с красным поясом', 'white dress with a red belt'), white);
    assert.equal(tint('full', 'платье с белым воротничком', 'black dress with a white collar'), black);
    assert.equal(tint('shoes', 'кроссовки на белой подошве', 'black sneakers with white soles'), black);
    assert.notEqual(tint('acc', '', 'belt with golden buckle'), tint('acc', 'золотой пояс'));
    assert.equal(tint('full', 'платье в красном цвете'), red); assert.equal(tint('full', 'красное платье с белым поясом'), red);
});

test('padded shoulders, a quilted lining or a fur collar do not change the cut', () => {
    const cut = (label, text = '', slot = 'outer') => garmentOf({ label, text, slot });
    for (const text of ['black tailored blazer with sharp padded shoulders, satin lapels', 'black blazer, quilted lining', 'black wool blazer for winter', 'black jacket with leather elbow patches, knit cuffs', 'blazer padded at the shoulders']) assert.equal(cut('Чёрный пиджак', text), 'jacket', text);
    for (const label of ['Чёрный пиджак со стёганой подкладкой', 'Зимний пиджак', 'Серый оверсайз-пиджак']) assert.equal(cut(label), 'jacket', label);
    for (const text of ['black puffer jacket', 'quilted black jacket, zip', 'padded jacket with leather collar', 'quilted jacket with pockets', 'quilted, puffy jacket with pockets']) assert.equal(cut('Куртка', text), 'puffer', text);
    assert.equal(cut('Кожаная куртка', 'black leather jacket with quilted shoulders'), 'biker');
    assert.equal(cut('Пальто', 'long wool coat with fur collar, padded shoulders'), 'coat');
    assert.equal(cut('Меховое пальто', 'white fur coat'), 'furcoat');
    assert.equal(cut('Комбинезон', 'black jumpsuit with padded shoulders, leather belt', 'full'), 'jumpsuit');
    for (const text of ['shoulders are padded', 'lined with quilted satin', 'worn over a hoodie', 'black wool jacket for winter', 'collar of black fur', 'gold military buttons']) assert.equal(cut('Куртка', 'black jacket, ' + text), 'zipjacket', text);
    assert.equal(cut('Пальто', 'rain-soaked grey wool coat'), 'coat');
    assert.equal(cut('Плащ', 'yellow raincoat'), 'raincoat');
    for (const label of ['Пальто с отделкой из норки', 'Пальто с норковым воротником']) assert.equal(cut(label), 'coat', label);
    assert.equal(cut('Норковая шуба'), 'furcoat');
});

test('only a blazer itself stays a blazer', () => {
    const cut = (label, text = '') => garmentOf({ label, text, slot: 'outer' });
    assert.equal(cut('Верх', 'black leather jacket with blazer lapels'), 'biker');
    assert.equal(cut('Верх', 'black puffer jacket worn over a blazer'), 'puffer');
    assert.equal(cut('Кожаная куртка поверх пиджака'), 'biker');
    for (const text of ['black leather blazer jacket', 'black dinner jacket, quilted', 'black tailored, single-breasted blazer with padded shoulders']) assert.equal(cut('Верх', text), 'jacket', text);
});

test('a detail beside a garment does not take the cut of the garment away', () => {
    for (const [slot, want, label, text] of [
        ['outer', 'cardigan', 'Вязаный кардиган, крупные пуговицы'], ['outer', 'cardigan', 'Верх', 'knit cardigan, wooden buttons'], ['outer', 'biker', 'Кожаная косуха, вставки'], ['outer', 'kimono', 'Стёганый халат'],
        ['outer', 'puffer', 'Верх', 'quilted hooded jacket'], ['outer', 'biker', 'Верх', 'leather belted jacket'], ['outer', 'furcoat', 'Верх', 'fur hooded coat'], ['outer', 'bomber', 'Кожаный бомбер с карманами'],
        ['top', 'offshoulder', 'Вязаный свитер, открытые плечи'], ['top', 'hoodie', 'Вязаный свитер, капюшон'], ['top', 'turtleneck', 'Вязаная водолазка рукава'], ['bottom', 'miniskirt', 'Юбка', 'leather mini skirt, belt'],
    ]) assert.equal(kind(slot, label, text), want, label + ' ' + (text || ''));
});

test('a plain jacket has a zip, a denim one its own drawing, and a blazer keeps its lapels', () => {
    for (const [want, label, text = ''] of [
        ['zipjacket', 'Куртка'], ['zipjacket', 'Чёрная куртка', 'black jacket'], ['zipjacket', 'Верх', 'red cropped jacket'], ['zipjacket', 'Тёплая куртка поверх пиджака'], ['zipjacket', 'Куртка', 'black jacket, denim collar'],
        ['denimjacket', 'Джинсовка'], ['denimjacket', 'Джинсовая оверсайз куртка'], ['denimjacket', 'Верх', 'light blue denim jacket'], ['denimjacket', 'Куртка из денима'],
        ['jacket', 'Пиджак', 'black jacket'], ['jacket', 'Чёрный жакет', 'black jacket'], ['jacket', 'Верх', 'tweed jacket'], ['jacket', 'Двубортная куртка'], ['jacket', 'Верх', 'black jacket with notched lapels'], ['jacket', 'Пиджак поверх джинсовой куртки'], ['jacket', 'Фрак', 'black tailcoat jacket'],
        ['bomber', 'Джинсовый бомбер'], ['biker', 'Кожаная куртка'], ['puffer', 'Зимняя куртка'],
        ['zipjacket', 'Детская курточка'], ['jacket', 'Пиджачок'], ['denimjacket', 'Куртка джинсовая'], ['denimjacket', 'Верх', 'jacket made of denim'], ['biker', 'Куртка из чёрной экокожи'], ['zipjacket', 'Куртка с джинсовыми вставками'],
    ]) assert.equal(kind('outer', label, text), want, label + ' ' + text);
});
