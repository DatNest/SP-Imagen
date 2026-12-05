import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {defaultTextApiSettings,normalizeTextApiSettings,samplingRequestOptions,generateTextCompletion,testSillyTavernProfile} from '../text-api.js';
const messages=[{role:'system',content:'Return OK.'},{role:'user',content:'OK'}];
const makeContext=(selected='openai')=>{
 const requests=[],profile={id:'p1',name:'Test',preset:'Chosen preset',api:selected==='openai'?'openai':'vllm'};
 const context={ConnectionManagerRequestService:{
  getProfile:id=>id===profile.id?profile:null,validateProfile:()=>({selected}),
  async sendRequest(...args){requests.push(args);return {content:'OK'};}
 }};
 return {context,requests,profile};
};
test('Old settings inherit ST sampling and retain direct temperature and token limits',()=>{
 const old={mode:'st',profileId:'p1',temperature:.7,maxTokens:4000};
 const s=normalizeTextApiSettings(old);
 assert.deepEqual(samplingRequestOptions(s,'openai'),{});
 assert.equal(s.maxTokens,4000);
 assert.deepEqual(samplingRequestOptions({...s,mode:'direct'}),{temperature:.7});
 assert.equal(defaultTextApiSettings().stTemperature,null);
});
test('Blank, zero, numeric strings and invalid overrides stay distinct',()=>{
 const s=normalizeTextApiSettings({stTemperature:'0',topP:' ',frequencyPenalty:'-0.5',presencePenalty:0});
 assert.deepEqual(samplingRequestOptions(s,'openai'),{temperature:0,frequency_penalty:-.5,presence_penalty:0});
 assert.deepEqual(samplingRequestOptions({stTemperature:3,topP:1.1,frequencyPenalty:NaN,presencePenalty:true},'openai'),{});
 assert.deepEqual(samplingRequestOptions({stTemperature:null,topP:'',frequencyPenalty:'',presencePenalty:undefined},'openai'),{});
 assert.deepEqual(normalizeTextApiSettings(s),s);
});
test('ST chat requests use chosen preset and only local explicit overrides',async()=>{
 const {context,requests,profile}=makeContext(),input={mode:'st',profileId:'p1',stTemperature:0,topP:.8,frequencyPenalty:-.2,presencePenalty:0,maxTokens:9000};
 const before=JSON.stringify(input),originalProfile=JSON.stringify(profile);
 assert.equal(await generateTextCompletion(input,messages,undefined,context),'OK');
 const [id,body,limit,options,overrides]=requests[0];
 assert.equal(id,'p1');assert.deepEqual(body,messages);assert.equal(limit,9000);assert.equal(options.includePreset,true);
 assert.deepEqual(overrides,{temperature:0,top_p:.8,frequency_penalty:-.2,presence_penalty:0});
 assert.equal(JSON.stringify(input),before);assert.equal(JSON.stringify(profile),originalProfile);
 await generateTextCompletion({mode:'st',profileId:'p1'},messages,undefined,context);
 assert.deepEqual(requests[1][4],{});
});
test('ST text completion accepts common samplers without sending incompatible chat penalties',async()=>{
 const {context,requests}=makeContext('textgenerationwebui');
 await generateTextCompletion({mode:'st',profileId:'p1',stTemperature:.35,topP:.9,frequencyPenalty:.5,presencePenalty:.5},messages,undefined,context);
 assert.deepEqual(requests[0][4],{temperature:.35,top_p:.9});
 assert.equal(requests[0][3].includeInstruct,true);
});
test('ST reasoning overrides coexist with explicitly selected sampling values',async()=>{
 const {context,requests}=makeContext();
 await generateTextCompletion({mode:'st',profileId:'p1',stTemperature:.4,reasoningMode:'effort',reasoningProtocol:'openai',reasoningEffort:'low',maxTokens:8000},messages,undefined,context);
 assert.equal(requests[0][4].temperature,.4);
 assert.equal(requests[0][4].reasoning_effort,'low');
 assert.equal(requests[0][4].max_completion_tokens,8000);
});
test('Connection test uses the same sampling overrides with short token limit',async()=>{
 const {context,requests}=makeContext();
 await testSillyTavernProfile(context,{mode:'st',profileId:'p1',stTemperature:0,topP:.8});
 assert.equal(requests[0][2],1024);
 assert.deepEqual(requests[0][4],{temperature:0,top_p:.8});
});
test('Direct API applies optional supported fields and preserves manual reasoning omission',async()=>{
 const old=globalThis.fetch,payloads=[];
 const input={mode:'direct',endpoint:'https://provider.example/v1',approvedOrigin:'https://provider.example',apiKey:'dummy',model:'test',temperature:0,topP:.6,frequencyPenalty:0,presencePenalty:-.3};
 globalThis.fetch=async(_,options)=>{payloads.push(JSON.parse(options.body));return {ok:true,json:async()=>({choices:[{message:{content:'OK'}}]})};};
 try{
  await generateTextCompletion(input,messages,undefined,null);
  assert.equal(payloads[0].temperature,0);assert.equal(payloads[0].top_p,.6);assert.equal(payloads[0].frequency_penalty,0);assert.equal(payloads[0].presence_penalty,-.3);
  await generateTextCompletion({...input,reasoningMode:'effort',reasoningProtocol:'openai'},messages,undefined,null);
  for(const key of ['temperature','top_p','frequency_penalty','presence_penalty'])assert.equal(payloads[1][key],undefined);
  assert.equal(payloads[1].reasoning_effort,'medium');
  await generateTextCompletion({...input,topP:null,frequencyPenalty:null,presencePenalty:null},messages,undefined,null);
  assert.equal(payloads[2].top_p,undefined);
 }finally{globalThis.fetch=old;}
});
test('Shared text API receives both ordinary director and phone calls; UI saves optional values',()=>{
 const source=readFileSync(new URL('../index.js',import.meta.url),'utf8');
 const phone=readFileSync(new URL('../phone-adapter.js',import.meta.url),'utf8');
 const runtime=readFileSync(new URL('../runtime.js',import.meta.url),'utf8');
 assert.match(source,/return await generateTextCompletion\(settings\(\)\.textApi, messages, signal, context\(\)\)/);
 assert.match(phone,/await generateText\(profile\.id,/);
 assert.match(runtime,/extension\.generateText\(kind,messages,controller\.signal\)/);
 assert.match(source,/sampling\.stTemperature\.parentElement\.hidden=mode\.value!=='st'/);
 assert.match(source,/overrides\[key\]=value===''?\?null:Number\(value\)/.source.replace("''?","''")); // validated below by literal
 assert.ok(source.includes("overrides[key]=value===''?null:Number(value)"));
});
