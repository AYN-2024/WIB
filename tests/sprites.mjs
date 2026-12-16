// Run with node tests/sprites.mjs. Exercise the real cache with mock image handles.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
const html=readFileSync(new URL('../docs/index.html',import.meta.url),'utf8');
const source=html.slice(html.indexOf('const sprites='),html.indexOf('function ahead('));
for(const supported of [true,false]){
 let draws=0,requests=0,decodes=0;
 const document={createElement:tag=>{
  assert.equal(tag,'canvas');
  return {getContext:()=>({drawImage(){draws++},translate(){},rotate(){}})}
 }};
 const images=Object.fromEntries(Array.from({length:12},(_,i)=>['k'+i,{src:'test.svg?i='+i,rotation:i===2?-90:0}]));
 const api=runInNewContext(source+';({warm,sprites,prepareSprite,texture,suspendPreparation,resumePreparation})',{
  document,images,Image:class{
   naturalWidth=360;naturalHeight=180;
   set src(v){requests++;this.url=v} get src(){return this.url}
   async decode(){decodes++}
  },
  createImageBitmap:async({width,height})=>{if(!supported)throw Error('Unsupported');return {width,height,bitmap:true}}
 });
 const ball=await api.prepareSprite({width:1000,height:1000},false);
 assert.equal(api.texture(ball,42).width,63);
 assert.equal(api.texture(ball,154).width,250);
 assert.equal(api.texture(ball,900),ball);
 assert.equal(!!api.texture(ball,42).bitmap,supported);
 const before=draws;
 for(let i=0;i<500;i++)api.texture(ball,42);
 assert.equal(draws,before,'Drawing a stack must reuse its cached art');
 api.suspendPreparation();
 const pending=api.warm('k0','low');
 await new Promise(setImmediate);
 assert.equal(requests,1,'The next pair may download during a reveal');
 assert.equal(decodes,0,'Wait before asking the browser to decode a future pair');
 assert.equal(draws,before,'No speculative sprite preparation during a reveal');
 api.resumePreparation();
 const img=await pending;
 assert.equal(decodes,1);
 assert.equal(img,await api.warm('k0'));
 const turned=await api.warm('k2');
 assert.deepEqual([turned.width,turned.height],[450,900]);
 for(let i=0;i<12;i++)await api.warm('k'+i);
 assert.equal(Object.keys(api.sprites).length,8);
 assert.equal(img.width,900,'Evicting a sprite must not break a live round');
}
const budget=runInNewContext(html.slice(html.indexOf('const renderBudget='),html.indexOf('function revealEase('))+';renderBudget');
budget.record({count:180,slow:1});
assert.equal(budget.limit,2,'One hitch should not change resolution');
budget.record({count:120,slow:40});
assert.equal(budget.limit,1.5);
for(let i=0;i<4;i++)budget.record({count:90,slow:90});
assert.equal(budget.limit,1.25,'Maintain the minimum resolution cap');
for(let i=0;i<2;i++)budget.record({count:180,slow:1});
assert.equal(budget.limit,1.25);
budget.record({count:180,slow:1});
assert.equal(budget.limit,1.5,'Recover gradually');
for(let i=0;i<10;i++)budget.record({count:360,slow:0});
assert.equal(budget.limit,2);
console.log('Bitmap cache, fallback, orientation, deferred preparation and adaptive resolution passed.');
