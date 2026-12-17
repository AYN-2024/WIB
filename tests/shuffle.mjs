// Run with Node 20+: node tests/shuffle.mjs
import {readFileSync,existsSync} from 'node:fs';
import assert from 'node:assert/strict';
import vm from 'node:vm';
const docs=new URL('../docs/',import.meta.url), assets=new URL('wib/',docs);
const read=name=>readFileSync(new URL(name,assets));
const {createDeck}=await import('data:text/javascript;base64,'+read('bank/shuffle.js').toString('base64'));
const source=readFileSync(new URL('index.html',docs),'utf8').split('<script>')[1].split('</script>')[0];
const body=source.slice(source.indexOf('const catalog='),source.indexOf('const transit=AynShell.create'));
const data=JSON.parse(read('bank/index.json'));
const pack=createDeck(data,()=>null,()=>{});
const game=pack=>vm.runInNewContext(body+';({sequence,paint,geometry,mm,images,equation,labels,pairFact,gapRatio,uprightException})',{pack});
const classic=game(null), shuffle=game(pack);
assert.equal(classic.sequence.length,100);
assert.equal(shuffle.sequence.length,624);
assert.equal(pack.ids.length,1248);
assert.equal(data.decks.length,12);
assert.equal(new Set(pack.ids).size,1248);
for(const id of pack.ids){
 const file=new URL(shuffle.images[id].src,assets);
 assert(existsSync(file),id+' has no artwork');
 assert.equal(readFileSync(file).length,shuffle.images[id].bytes,'Correct loading weight for '+id);
 assert(![270,302,342,382,396,402,427,436,443,451,459,463,466,541].includes(+id.slice(1)));
}
let maximum=0,total=0,dotted=0,grouped=0;
const noop=()=>{};
function verify(game,pair,H,t,expected){
 const sideways=pair.some(k=>game.uprightException.has(k));
 const units=pair.map(k=>{
   const im=game.images[k];return game.geometry(k,{id:k,width:im.rotation?im.h:im.w,height:im.rotation?im.w:im.h},sideways);
 });
 let count=0,dots=0,example=0,depth=0,drawn=[];
 const can=new Proxy({canvas:{width:900},save(){depth++},restore(){depth--},measureText:s=>({width:s.length*7}),
  fillText(s){if(s==='Enlarged')example++;assert(!s.includes('undefined'))},
  drawImage(img,...args){assert(args.every(Number.isFinite));drawn.push(img.id);count++},
  arc(x,y,r){assert([x,y,r].every(Number.isFinite));if(r<3)dots++},
  translate(x,y){assert(Number.isFinite(x)&&Number.isFinite(y))},
  lineTo(x,y){assert(Number.isFinite(x)&&Number.isFinite(y))}
 },{get:(o,k)=>o[k]??noop});
 const split=game.paint(can,H,pair,units,t,480,-1,0);total++;
 assert(split>0&&split<360);assert.equal(depth,0);
 if(t===0)assert.equal(drawn.length,2);
 // The Classic artwork can have small circular details of its own.
 if(game===classic)return;
 assert(dots<=512);
 assert.equal(example,dots?1:0);
 if(dots){
  const small=game.mm(pair[0])<game.mm(pair[1])?pair[0]:pair[1];
  assert.equal(drawn.filter(k=>k===small).length,1);
  dotted++;if(game.gapRatio(pair)>512)grouped++;
 }
 if(t===0)assert.equal(dots,0);
 if(expected)assert(dots>0);
 maximum=Math.max(maximum,count);
}
for(const pair of classic.sequence)for(const t of [0,.5,1])verify(classic,pair,360,t);
for(const [n,deck] of data.decks.entries()){
 assert.equal(deck.length,624);
 for(const [i,[a,b,t]] of deck.entries()){
  const [s,l]=[data.records[a],data.records[b]].sort((x,y)=>x[2]-y[2]);
  const ratio=l[2]/s[2];
  assert.equal(t,ratio>=4?0:ratio>=1.35?1:ratio>=1.1?2:3);
  if(s[5]==='C'||l[5]==='C')assert((l[6]??l[2])/(s[7]??s[2])>=3);
  if(i%5===4)assert(t===1||t===2,'Checkpoints should be normal or hard');
  if(i%5===0)assert.equal(t,0,'Start each block with a breather');
 }
 let state={mix:n,free:deck.map((_,k)=>k),cycle:1},seen=new Set();
 let q=createDeck(data,()=>state,o=>state=JSON.parse(JSON.stringify(o)));
 for(let i=0;i<deck.length;i++){
  if(i===31||i===160)q=createDeck(data,()=>state,o=>state=JSON.parse(JSON.stringify(o)));
  const idx=i-Math.floor(i/5),draw=q.peek(idx);assert.equal(q.peek(idx).index,draw.index);
  assert(draw.pair.every(k=>!seen.has(k)));draw.pair.forEach(k=>seen.add(k));q.spend(draw);
  const [x,y]=deck[i],pair=[x,y].map(n=>'W'+String(n).padStart(5,'0'));
  assert(!/NaN|undefined|Infinity/.test(shuffle.equation(pair,1)+shuffle.pairFact(pair)));
  for(const p of [pair,pair.slice().reverse()])for(const t of [0,.25,.5,.75,1])verify(shuffle,p,350,t);
 }
 assert.equal(seen.size,1248);assert.equal(q.remaining,0);assert.equal(q.peek(0).cycle,2)
}
for(const p of [['W00015','W00016'],['W00032','W00063'],['W00189','W00209']])for(const h of [280,350,470,690]){
 for(const t of [0,.2,.4,.6,.8,1])verify(shuffle,p,h,t,t===1);
}
console.log({total,dotted,grouped,maximum});
