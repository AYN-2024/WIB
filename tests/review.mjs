// Run with node tests/review.mjs. The playtest log needs no network or browser.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const src=readFileSync(new URL('../docs/wib/review.js',import.meta.url));
const {createBook,notesCSV}=await import('data:text/javascript;base64,'+src.toString('base64'));
const db=new Map([['ayn:wib:shuffle-bank:2','progress']]);
const storage=()=>({
 get length(){return db.size},
 key:i=>[...db.keys()][i],
 getItem:key=>db.get(key),
 setItem:(key,val)=>db.set(key,val)
});
const book=createBook(storage);
const a={id:'a',at:'2026-12-17T10:00:00Z',level:5,choice:0,timed:true,elapsedMs:3250,outcome:'wrong',
 pair:[{name:'Teddy bear',id:'1',mm:550},{name:'Mona Lisa',id:'2',mm:794}],tier:1,mix:0,cycle:1,row:4,ratio:794/550};
const b={...a,id:'b',at:'2026-12-17T10:02:00Z',choice:2,elapsedMs:7000,outcome:'timeout',
 pair:[{name:'Trumpet',id:'3',mm:480},{name:'Book',id:'4',mm:300}],ratio:1.6};
const first=book.seen(a);assert.equal(book.seen(a),first);
const second=book.seen(b);
assert.equal(second.previous.id,'a');
assert.equal(book.recent().length,2);
assert.equal(db.size,1);
assert.equal(book.save(first,'',[],'   '),false);
assert.ok(book.save(first,'Pure guess',['Unclear arrow'],'Size "varies", too much.\nصعب'));
assert.ok(book.save(second,'',[],'=1+2'));
assert.equal(book.size,2);
const loaded=createBook(storage);
assert.equal(loaded.size,2);
assert.equal(loaded.recent().length,0);
assert.equal(loaded.get('b').previous.pair[0].name,'Teddy bear');
assert.equal(loaded.get('a').rating,'Pure guess');
assert.equal(loaded.get('a').text,'Size "varies", too much.\nصعب');
assert.deepEqual(loaded.saved().map(r=>r.id),['b','a']);
const csv=notesCSV(loaded.saved());
assert.match(csv,/"'=1\+2"/);
assert.match(csv,/"Size ""varies"", too much\.\nصعب"/);
assert.match(csv,/"timeout","","7000"/);
assert.match(csv,/"Teddy bear vs Mona Lisa"/);
assert.ok(loaded.save(loaded.get('a'),'Had to think',[],''));
assert.equal(createBook(storage).get('a').rating,'Had to think');
assert.equal(db.size,3);assert.equal(db.get('ayn:wib:shuffle-bank:2'),'progress');
assert.equal(book.seen({...a,practice:true,id:'p'}).previous,null);
for(let i=0;i<24;i++)book.seen({...a,id:'play'+i});
assert.equal(book.recent().length,12);assert.equal(book.size,2);
const denied=createBook(()=>{throw Error('storage off')});
assert.equal(denied.available,false);
assert.throws(()=>denied.save(first,'Obvious',[],''),/storage off/);
assert.equal(denied.size,0);
console.log('Notes passed retry, previous pair, edits, reload, CSV, privacy and unavailable storage checks.');
