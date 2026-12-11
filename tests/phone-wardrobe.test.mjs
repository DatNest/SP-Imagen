import test from 'node:test';
import assert from 'node:assert/strict';
import {phoneWardrobeRows} from '../phone-wardrobe.js';
test('only pictured actors receive their own latest recorded outfits',()=>{
 const master={personas:{ji:{name:'Джи',aliases:['Ji']}},characters:{clark:{name:'Кларк',aliases:['Clark']}}};
 const clothes=new Map([['Джи','blue coat'],['Кларк','red sweater'],['NPC','hat']]);
 assert.deepEqual(phoneWardrobeRows(clothes,master,'Ji and Clark',[]),[{name:'Джи',outfit:'blue coat'},{name:'Кларк',outfit:'red sweater'}]);
 assert.deepEqual(phoneWardrobeRows(clothes,master,'a cup of tea',[]),[]);
 assert.deepEqual(phoneWardrobeRows(clothes,master,'selfie',['Джи']),[{name:'Джи',outfit:'blue coat'}]);
});

import {phoneWardrobeMode,phoneWardrobeCandidates,phoneOutfitFragments,resolvePhoneWardrobe} from '../phone-wardrobe.js';
test('Phone modes keep compatibility; only visible clothing references of the correct actor resolve',()=>{
 const rows=phoneWardrobeCandidates(new Map([['Джи','brown sweater, {striped cuffs, wool}, blue trousers'],['Кларк','red jacket']]),{personas:{ji:{name:'Джи',promptName:'Ji'}},characters:{clark:{name:'Кларк',aliases:['Clark']}}},'Ji and Clark');
 assert.equal(phoneWardrobeMode({useLatestOutfit:true}),'rp');
 assert.equal(phoneWardrobeMode({wardrobeMode:'description',useLatestOutfit:true}),'description');
 assert.equal(phoneWardrobeMode({wardrobeMode:'merge'}),'merge');
 assert.deepEqual(phoneOutfitFragments(rows[0].outfit),['brown sweater','{striped cuffs, wool}','blue trousers']);
 assert.equal(resolvePhoneWardrobe(rows,'Ji','[[PHONE_OUTFIT:1,2]]','rp'),'brown sweater, {striped cuffs, wool}');
 assert.equal(resolvePhoneWardrobe(rows,'Ji','[[PHONE_OUTFIT:none]]','rp'),'');
 assert.equal(resolvePhoneWardrobe(rows,'Ji','brown sweater','rp'),'brown sweater');
 assert.equal(resolvePhoneWardrobe(rows,'Ji','[[PHONE_OUTFIT:1]], red scarf','merge'),'brown sweater, red scarf');
 assert.throws(()=>resolvePhoneWardrobe(rows,'Clark','[[PHONE_OUTFIT:2]]','rp'),/неизвестный элемент/);
 assert.throws(()=>resolvePhoneWardrobe(rows,'Ji','red jacket','rp'),/нет в актуальной/);
 assert.throws(()=>resolvePhoneWardrobe(rows,'NPC','[[PHONE_OUTFIT:1]]','rp'),/однозначной/);
});
