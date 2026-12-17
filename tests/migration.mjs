// Run with node tests/migration.mjs [path/to/bank/index.json]
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const bank=new URL('../docs/wib/bank/',import.meta.url);
const data=JSON.parse(readFileSync(process.argv[2]||new URL('index.json',bank)));
const source=readFileSync(new URL('shuffle.js',bank));
const {createDeck}=await import('data:text/javascript;base64,'+source.toString('base64'));
const {records,decks,legacy}=data,ids=Object.keys(records).map(Number);
const value=key=>Number(key.slice(1));
assert.equal(legacy.length,12);
let seed=23,cases=0,questions=0,odd=0;
const random=()=>((seed=seed*16807%2147483647)/2147483647);
function checkPair(draw){
  const [s,l]=draw.pair.map(k=>records[value(k)]).sort((a,b)=>a[2]-b[2]);
  const ratio=l[2]/s[2],gap=(l[6]??l[2])/(s[7]??s[2]);
  assert.ok(gap>1&&ratio>1,'The measured ranges must not overlap');
  assert.equal(draw.tier,ratio>=4?0:ratio>=1.35?1:ratio>=1.1?2:3);
  for(const item of [s,l]){
    assert.ok(draw.tier<={A:3,B:1,C:0}[item[5]]);
    if(item[5]==='C')assert.ok(gap>=3);
  }
}

for(const [mix,old] of legacy.entries()){
  assert.equal(old.length,227);
  for(const scrambled of [false,true])for(const depth of [0,1,9,20,77,130,205,226,227]){
    // A real save can have holes after a retry, opening another level, or a miss.
    const order=old.map((_,i)=>i);
    if(scrambled)for(let i=order.length-1;i>0;i--){
      const j=Math.floor(random()*(i+1));[order[i],order[j]]=[order[j],order[i]];
    }
    const free=order.slice(depth).sort((a,b)=>a-b);
    const seen=new Set(order.slice(0,depth).flatMap(i=>old[i].slice(0,2)).filter(id=>records[id]));
    if(seen.size%2){seen.add(0);odd++}
    let saved={mix,free,cycle:3,legacy:true},writes=0;
    const load=()=>createDeck(data,()=>JSON.parse(JSON.stringify(saved)),s=>{saved=s;writes++},random);
    let pack=load();
    const left=(ids.length-seen.size)/2;
    assert.equal(pack.unseen,left*2);
    for(let i=0;i<left;i++){
      if(i===3||i===left-1)pack=load();
      const level=depth+Math.floor(i*.8),draw=pack.peek(level);
      assert.equal(pack.peek(level).index,draw.index);
      assert.equal(pack.cycle,3);
      assert.equal(writes,i,'Prefetching must not consume a turn');
      checkPair(draw);
      for(const k of draw.pair){
        const id=value(k);
        assert.ok(!seen.has(id),'Migrated pass repeated '+k);seen.add(id);
      }
      pack.spend(draw);questions++;
      assert.equal(pack.unseen,2*(left-i-1));
    }
    assert.equal(seen.size,ids.length);
    assert.equal(pack.remaining,0);
    const next=load(),draw=next.peek(0);
    assert.equal(draw.cycle,4);
    assert.equal(next.unseen,ids.length);
    assert.deepEqual(draw.pair.map(value).sort(),decks[draw.mix][0].slice(0,2).sort());
    next.spend(draw);
    assert.ok(!saved.patches&&!saved.legacy,'A completed migration must return to the regular ramp');
    cases++;
  }
}
assert.ok(odd>0&&odd<cases);

// A retry on a regular level should not use the next checkpoint when an
// ordinary comparison of the same difficulty remains in the deck.
for(const [mix,deck] of decks.entries()){
  const state={mix,free:deck.map((_,i)=>i),cycle:1};
  const pack=createDeck(data,()=>state,()=>{},random);
  for(let i=0;i<4;i++)pack.spend(pack.peek(i));
  const retry=pack.peek(3,deck[3][2]);
  if(state.free.some(i=>i%5!==4&&deck[i][2]===retry.tier))assert.notEqual(retry.index%5,4);
  pack.spend(retry);
  assert.equal(pack.peek(4).index,4);
}
console.log({migratedSaves:cases,oddRemainders:odd,migratedQuestions:questions});
