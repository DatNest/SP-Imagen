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
