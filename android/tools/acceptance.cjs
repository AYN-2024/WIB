// Test only local files extracted from a private build. No device install or network.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const dir=path.resolve(process.argv[2]);
const game=require(path.join(dir,'wib/session.js'));
const pack=JSON.parse(fs.readFileSync(path.join(dir,'wib/bank/index.json')));
const {rules,run,tier,resolve,key,pool}=game;
const byId=new Map(pack.records.map(x=>[key(x),x]));
const sequence=rules.tiers;
const edges=pool(pack);
const row=run(pack,42).path[0];
const [a,b]=row.pair.map(k=>byId.get(k)).sort((x,y)=>x.mm-y.mm);
assert.equal(tier({...a,hi:b.lo},b),null);
assert.equal(tier({...a,parent:b.parent},b),null);
assert.equal(tier({...a,checks:{}},b),null);
assert.equal(tier({...a,familiar:false},{...b,familiar:false}),null);
assert.equal(tier({...a,grade:'D'},b),null);
assert.throws(()=>pool({...pack,edges:[{...pack.edges[0],catalogue:'stale'}]}));
assert.throws(()=>run({...pack,edges:[]},1));
assert.equal(game.plan(edges.filter(e=>e.t==='O'),'H',[],1,null,false),null);
assert.equal(game.plan(edges.filter(e=>e.t==='O'),'H',[],1)[0].t,'O');
for(let i=0;i<100;i++){
  const s=run(pack,i);
  assert.equal(s.path.map(x=>x.t).join(''),sequence);
  assert.equal(new Set(s.path.flatMap(x=>x.pair.map(id=>byId.get(id).parent))).size,20);
  assert.deepEqual(run(pack,i).path,s.path);
  for(const r of s.path){
    const [x,y]=r.pair.map(id=>byId.get(id));
    assert.equal(r.win,Number(x.mm<y.mm));
    assert.equal(tier(y,x),r.t);
  }
}
for(const ms of [6999,7000,7010]){
  const s=run(pack,7);
  assert(resolve(s,s.path[0].win,7000-ms));
  assert(!resolve(s,0,0));
  assert.equal(s.score,ms<7000?2:-1);
}
for(const [last,total] of [['wrong',5],['timeout',6],['right',9]]){
 const final=run(pack,42);final.i=9;final.score=7;
 assert(!resolve(final,'change',6100));
 resolve(final,last==='wrong'?1-final.path[9].win:final.path[9].win,last==='timeout'?0:500);
 assert.equal(final.score,total);
}
const s=run(pack,7);
assert(!resolve(s,'change',5900,false));assert.equal(s.score,0);
console.log('PASS eligibility, stale/empty, fallback, 100 seeds, 6999/7000/7010 ms, duplicate input');
const origin='https://appassets.androidplatform.net/';
async function check(browser,width,height){
  const page=await browser.newPage({viewport:{width,height},isMobile:true,hasTouch:true});
  const errors=[];page.on('pageerror',e=>errors.push(e.stack));
  let missing=false;
  await page.route('**/*',async r=>{
    const url=r.request().url();
    if(!url.startsWith(origin)){errors.push('External request');return r.abort()}
    const file=new URL(url).pathname.slice(1);
    if(!/^(index\.html|wib\/(bank\/(index\.json|art\/[\w.-]+)|[\w.-]+))$/.test(file) ||
        (missing&&file.endsWith('index.json')))return r.fulfill({status:404,body:'Missing'});
    return r.fulfill({path:path.join(dir,file)});
  });
  page.setDefaultTimeout(4000);
  await page.addInitScript(()=>{
    let n=42;crypto.getRandomValues=arr=>{arr[0]=n++;return arr};
  });
  const state=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('wib-e02-session')));
  const tap=selector=>page.locator(selector).tap();
  const phase=name=>page.waitForSelector('#body[data-state="'+name+'"]');
  const shot=async name=>{if(process.env.SHOTS)await page.screenshot({path:path.join(process.env.SHOTS,name+width+'.png')})};
  await page.clock.install({time:new Date('2026-12-19T12:00:00Z')});
  await page.goto(origin+'index.html');await phase('home');await shot('home');
  await page.clock.pauseAt(new Date('2026-12-19T12:01:00Z'));
  await page.evaluate(()=>document.getElementById('action').click());await phase('ask');await shot('ask');
  assert.equal(await page.locator('body').innerText().then(t=>/Classic|Levels|Purchase|Upgrade/.test(t)),false);
  const initial=await state();assert.deepEqual(initial.path,run(pack,42).path);
  await page.clock.runFor(3000);
  await page.evaluate(()=>{window.setHostAudioFocus(true);window.setHostAudioFocus(false)});
  await phase('paused');assert.equal(await page.locator('.choice').count(),0);
  assert.equal((await state()).left,4000);
  await page.clock.fastForward(10000);await page.clock.resume();
  await tap('#action');await phase('ask');assert.deepEqual((await state()).path,initial.path);
  assert((await page.evaluate(()=>remaining()))>3450);
  const scores=[-2,0,-1,1,3,1,6,8,7,9];
  for(let i=0;i<10;i++){
    await phase('ask');
    const now=await state();assert.equal(now.i,i);assert.equal(now.path[i].t,sequence[i]);
    if(i===8){await page.waitForTimeout(280);await tap('#action')}
    else if(i===2){
      await page.evaluate(()=>{deadline=performance.now();tick()});
      await phase('timeout');assert.equal(await page.locator('.choice').count(),0);
    }else{
      const pick=now.path[i].win^Number(i===0||i===5);
      await page.evaluate(j=>{const b=document.querySelectorAll('.choice')[j];b.click();b.click()},pick);
      await phase('move');
      if(i===0){
        await page.locator('#skip').tap();
        await page.mouse.move(width/2,height/2);await page.mouse.down();
        await phase('done');await page.mouse.up();await phase('done');
      } else if(i!==3)await page.evaluate(()=>{const b=document.querySelector('#skip');b.click();b.click()});
      await phase('done');assert.equal(await page.locator('.hit').count(),1);
      if(i===0)await shot('done');
      if(i===5){
        await page.reload();await phase('paused');await tap('#action');await phase('done');
      }
    }
    const after=await state();
    assert.equal(after.score,scores[i]);assert.equal(after.ledger.length,i+1);
    if(i===0)await tap('#board');
    else if(i!==8)await page.evaluate(()=>document.getElementById('action').click());
  }
  await phase('ask');const again=await state();
  assert.equal(again.score,0);assert.equal(again.i,0);
  assert.notDeepEqual(again.path[0].pair.slice().sort(),initial.path[0].pair.slice().sort());
  await page.evaluate(()=>{window.setHostAudioFocus(true);document.querySelector('#sound').click()});
  assert.equal(await page.locator('#sound').textContent(),'Muted');
  missing=true;await page.reload();await phase('blocked');
  assert.equal((await state()).score,0);assert.equal(await page.locator('.choice').count(),0);
  missing=false;await tap('#action');await phase('paused');
  assert.deepEqual(errors,[]);
  console.log('PASS',width,height,initial.path.slice(0,2),scores,'restore, replay and missing catalogue');
  await page.close();
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.WIB_CHROME});
 try{await Promise.all([check(browser,390,844),check(browser,800,1280)])}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
