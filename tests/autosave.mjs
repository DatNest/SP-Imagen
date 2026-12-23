import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../library-runtime.js', import.meta.url), 'utf8');
const from = source.indexOf(' function saveSoon(delay=1200)'), to = source.indexOf(' const onHide=()=>', from);
const helpers = source.match(/ const samePart=[^\n]+\n const savedNow=[^\n]+\n/)[0], code = helpers + source.slice(from, to);

/** The real code of the library with everything around it replaced. */
function harness(options = {}) {
    const h = { saves: [], states: [], timers: [], text: 'Не сохранено', revealed: 0, fail: null, gate: null, ...options };
    const make = new Function('h', `
        let done=false,dirty=true,saveFailed=false,held=false,pendingEntryTransfer=false,recoveryPending=false,busy=false,edits=1,quiet=null,quietTimer=null,amend=false,copied=0,took=0,baseline='old',draft={v:1};
        const uploads=new Map(),overlay={inert:false},search={},panel={querySelector:()=>h.child||null,contains:()=>true};
        const document={querySelector:()=>h.tour||null,get activeElement(){return h.focus||null;}};
        const setTimeout=(run,delay)=>{h.timers.push({run,delay});return h.timers.length;},clearTimeout=id=>{if(id)h.timers[id-1]=null;};
        const flushEditor=()=>{if(h.unfinished)throw Error('no name');},keepDraftPhotos=()=>'',dropUnsavedPhotos=()=>{h.dropped=true;};
        const view={saveState:state=>h.states.push(state),revealActions:()=>{h.revealed++;}},message={get textContent(){return h.text;},querySelector:()=>h.undo||null,get firstChild(){return h.undo;}};
        const status=text=>{h.text=text;};
        const saveMasterLibrary=async(value,expected,extra)=>{h.saves.push({expected,amend:extra.amend});if(h.gate)await h.gate;if(h.fail)throw Error(h.fail);return{raw:'raw'+h.saves.length,data:{savedAt:'t',catalogRevision:h.saves.length}};};
        ${code}
        return{saveQuietly,saveSoon,edit(){edits++;dirty=true;saveFailed=false;},close(){done=true;},set(name,value){eval(name+'=value');},get:name=>eval(name)};`);
    return Object.assign(h, make(h));
}
const waiting = h => h.timers.filter(Boolean).length;

test('A change is written without a click, the second write does not push out older copies', async () => {
    const h = harness();
    await h.saveQuietly();
    assert.deepEqual([h.saves, h.states, h.text, h.get('dirty'), h.get('baseline')], [[{ expected: 'old', amend: false }], ['saved'], 'Все изменения сохранены', false, 'raw1']);
    h.edit(); await h.saveQuietly();
    assert.deepEqual(h.saves[1], { expected: 'raw1', amend: true });
    await h.saveQuietly();
    assert.equal(h.saves.length, 2, 'nothing new, nothing written');
});

test('A long sitting gets a copy every ten minutes, a slow library is written less often', async () => {
    const h = harness(); await h.saveQuietly(); h.edit(); h.set('copied', Date.now() - 601000); await h.saveQuietly(); h.edit(); await h.saveQuietly();
    assert.deepEqual(h.saves.map(save => save.amend), [false, false, true]);
    h.timers.length = 0; h.set('took', 2000); h.saveSoon(300); assert.equal(h.timers[0].delay, 6000);
    h.set('took', 10); h.saveSoon(); assert.equal(h.timers.at(-1).delay, 1200);
});

test('What the player has to confirm or finish is left alone', async () => {
    for (const name of ['held', 'pendingEntryTransfer', 'recoveryPending', 'saveFailed', 'done']) {
        const h = harness(); h.set(name, true); await h.saveQuietly();
        assert.deepEqual([h.saves.length, waiting(h)], [0, 0], name);
    }
    for (const extra of [{ tour: {} }, { unfinished: true }]) { const h = harness(extra); await h.saveQuietly(); assert.equal(h.saves.length, 0); assert.equal(h.text, 'Не сохранено'); }
});

test('It waits while the player types, a photo is loading or another window is open', async () => {
    for (const focus of [{ tagName: 'TEXTAREA', value: 'long' }, { tagName: 'TEXTAREA', value: '' }, { tagName: 'INPUT', type: 'text', value: 'Nor' }]) {
        const h = harness({ focus }); await h.saveQuietly();
        assert.deepEqual([h.saves.length, waiting(h)], [0, 1]);
        h.focus = null; await h.saveQuietly(); assert.equal(h.saves.length, 1);
    }
    for (const focus of [{ tagName: 'INPUT', type: 'text', value: ' ' }, { tagName: 'INPUT', type: 'checkbox', value: 'on' }, { tagName: 'BUTTON', value: '' }]) { const h = harness({ focus }); await h.saveQuietly(); assert.equal(h.saves.length, 1); }
    const h = harness({ child: {} }); await h.saveQuietly(); assert.deepEqual([h.saves.length, waiting(h)], [0, 1]);
    const u = harness(); u.get('uploads').set('a', 1); await u.saveQuietly(); assert.deepEqual([u.saves.length, waiting(u)], [0, 1]);
});

test('An edit made during the write is written next, not lost', async () => {
    let open; const h = harness({ gate: new Promise(resolve => { open = resolve; }) }), saving = h.saveQuietly();
    h.edit(); open(); await saving;
    assert.equal(h.get('dirty'), true); assert.deepEqual(h.states, []); assert.equal(waiting(h), 1);
    h.gate = null; await h.saveQuietly(); assert.equal(h.get('dirty'), false);
});

test('A card deleted during a write gets a copy of its own', async () => {
    let open; const h = harness(); await h.saveQuietly(); h.edit();
    h.gate = new Promise(resolve => { open = resolve; }); const saving = h.saveQuietly();
    h.set('amend', false); h.edit(); open(); await saving; h.gate = null; await h.saveQuietly();
    assert.deepEqual(h.saves.map(save => save.amend), [false, true, false]);
    const f = harness({ fail: 'нет сети' }); await f.saveQuietly(); f.fail = null; f.edit(); await f.saveQuietly();
    assert.deepEqual(f.saves.map(save => save.amend), [false, false], 'a failed write has made no copy');
});

test('A failure is shown and is not repeated until the next change', async () => {
    const h = harness({ fail: 'другое окно' }); await h.saveQuietly();
    assert.match(h.text, /^Не удалось сохранить: другое окно/); assert.equal(h.revealed, 1); assert.equal(h.get('dirty'), true); assert.equal(h.get('quiet'), null);
    await h.saveQuietly(); assert.equal(h.saves.length, 1);
    h.edit(); h.fail = null; await h.saveQuietly(); assert.equal(h.get('dirty'), false);
});

test('Closed in the middle: the write ends, extra photos are dropped after it', async () => {
    let open; const h = harness({ gate: new Promise(resolve => { open = resolve; }) }), saving = h.saveQuietly();
    h.close(); assert.equal(h.dropped, undefined); open(); await saving;
    assert.equal(h.dropped, true); assert.deepEqual(h.states, []);
    h.saveSoon(); assert.equal(waiting(h), 0);
});

test('Text cut out and pasted back keeps its angles', () => {
    const start = source.indexOf('  let baseTyped=false'), end = source.indexOf('  visibility.setFormat(appearanceFormat.value);', start);
    const h = new Function('norm', 'move', `let appearanceState={base:'a, b',ranges:['r'],selections:{face:['f']}};const fields={base:{value:'a, b'}},markAppearanceEdited=()=>{},inlineBoard={refresh(){}};
        const normalizeAppearanceRanges=(base,list)=>base.trim()?list:[],moveBaseRanges=(from,to,list)=>list,normalizeAppearanceSelections=(base,rows)=>rows;
        ${source.slice(start, end)}
        return{type(text){fields.base.value=text;fields.base.oninput();commitBase();return appearanceState;}};`)();
    assert.deepEqual(h.type(''), { base: '', ranges: [], selections: { face: [] } });
    assert.deepEqual(h.type('a, b, c'), { base: 'a, b, c', ranges: ['r'], selections: { face: ['f'] } });
});

test('A copy or a file that replaces everything is confirmed by hand', () => {
    for (const rule of [/&&!done&&!held&&!pendingEntryTransfer/, /&&!held&&[^;]+return await publishDraft\(false\)/, /if\(dirty&&held\)\{if\(await askLeave\(/, /else if\(held\)status\(/]) assert.match(source, rule);
    assert.equal(source.split('held=true;').length, 3);
    assert.match(source, /quiet\)\{setBusy\(true\);await quiet;setBusy\(false\);\}/);
});
