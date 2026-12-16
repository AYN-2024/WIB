// Isolated regression test. Run with node tests/startup.cjs, Playwright Chromium installed.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'../docs');
const testRoot=process.env.WIB_ASSETS||root;
const capture=async(p,file)=>{if(process.env.WIB_SCREENSHOTS)await p.screenshot({path:path.join(process.env.WIB_SCREENSHOTS,file+'.png')})};
const audioInfo=p=>p.evaluate(()=>({state:window.testAudio?.state,tone:window.testTones,level:window.peak,ui:document.querySelector('#audio')?.getAttribute('aria-label'),bar:window.timeline}));
const run=async()=>{
 let requests=0,slow=0,fail=false,holdFinal=true;
 const server=http.createServer((req,res)=>{
  const url=new URL(req.url,'http://localhost'),name=url.pathname==='/WIB/'?'index.html':url.pathname.slice(5);
  if(!url.pathname.startsWith('/WIB/')||!/^([a-zA-Z0-9._/-]+)$/.test(name)||name.includes('..')||!fs.existsSync(path.join(testRoot,name))){res.writeHead(404);res.end();return}
  const data=fs.readFileSync(path.join(testRoot,name));
  const ext=name.split('.').at(-1);
  const samples=name==='wib/samples.json';
  if(samples){requests++;if(fail){res.writeHead(503);res.end();return}}
  res.writeHead(200,{'Content-Type':({html:'text/html',js:'application/javascript',ttf:'font/ttf',json:'application/json',svg:'image/svg+xml',png:'image/png',webp:'image/webp'})[ext],'Content-Length':data.length,'Cache-Control':'no-store'});
  if(!slow||!samples){res.end(data);return}
  let i=0;const chunk=Math.ceil(data.length/12);
  const stream=setInterval(()=>{if(holdFinal&&i+chunk>=data.length)return;res.write(data.subarray(i,i+chunk));i+=chunk;if(i>=data.length){res.end();clearInterval(stream)}},slow);
  res.on('close',()=>clearInterval(stream))
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const home='http://127.0.0.1:'+server.address().port+'/WIB/';
 const origin=home+'?classic=1';
 const problems=[];
 const menu=async p=>p.waitForSelector('.ayn[data-screen=menu] .homePoster',{timeout:10000});
 const music=async p=>p.waitForFunction(()=>window.testTones>0&&window.testAudio?.state==='running'&&window.peak>0.00001,null,{timeout:4000});
 try{
 for(const allow of [true,false]){
 const browser=await chromium.launch({executablePath:process.env.WIB_CHROME||undefined,headless:true,args:['--autoplay-policy='+(allow?'no-user-gesture-required':'document-user-activation-required')]});
 try{
 const page=async(mute=false)=>{
  const p=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  p.on('pageerror',e=>problems.push(e.message));
  await p.addInitScript(mute=>{
   if(mute)localStorage.setItem('ayn:transit-wib-scale-100',JSON.stringify({settings:{sound:false}}));
   window.testTones=0;window.timeline=[];window.peak=0;
   const old=OscillatorNode.prototype.start;OscillatorNode.prototype.start=function(...args){testTones++;return old.apply(this,args)};
   const connect=AudioNode.prototype.connect;
   AudioNode.prototype.connect=function(dst,...args){
    if(dst===this.context.destination){
     window.testAudio=this.context;
     const analyser=this.context.createAnalyser();connect.call(this,analyser);
     const data=new Float32Array(analyser.fftSize);
     setInterval(()=>{analyser.getFloatTimeDomainData(data);window.peak=Math.max(window.peak,Math.max(...data))},40)
    }
    return connect.call(this,dst,...args)
   };
   new MutationObserver(muts=>{for(const m of muts)if(m.attributeName==='aria-valuenow'){const v=Number(m.target.getAttribute('aria-valuenow'));if(timeline.at(-1)!==v)timeline.push(v)}}).observe(document,{subtree:true,attributes:true,attributeFilter:['aria-valuenow']});
  },mute);return p;
 };
 slow=allow?400:0;
 const p=await page();await p.goto(origin);
 if(allow){
  await p.waitForSelector('.ayn-bar');
  await p.waitForFunction(()=>timeline.at(-1)>34);
  await capture(p,'loader');
  await p.waitForFunction(()=>timeline.at(-1)>=91);
  assert.equal(await p.locator('#mainAction').count(),0);
  assert.equal((await audioInfo(p)).tone,0);holdFinal=false;
 }
 await menu(p);await capture(p,allow?'home':'tap');
 if(!allow){
  const a=await audioInfo(p);assert.equal(a.state,'suspended',JSON.stringify(a));assert.equal(a.tone,0);assert.match(a.ui,/Tap to start/);
  await p.locator('#audio').tap();
 }
 await music(p);
 const info=await audioInfo(p);console.log('music',allow?'autoplay':'gesture',info);
 assert.equal(info.bar.at(-1),100);assert.ok(info.bar.every((v,i,arr)=>!i||v>arr[i-1]));
 if(allow)assert.ok(info.bar.length>=10);
 await p.locator('#audio').tap();
 assert.equal(await p.locator('#audio').getAttribute('aria-label'),'Enable sound');
 await p.locator('#audio').tap();
 assert.equal(await p.locator('#audio').getAttribute('aria-label'),'Mute sound');
 await p.evaluate(()=>window.setHostAudioFocus(false));await p.waitForFunction(()=>window.testAudio?.state==='suspended');
 await p.evaluate(()=>window.setHostAudioFocus(true));await music(p);
 await p.close();slow=0;
 if(allow){
  const q=await page(true);await q.goto(origin);await menu(q);assert.equal((await audioInfo(q)).tone,0);assert.equal((await audioInfo(q)).ui,'Enable sound');
  await q.locator('#audio').tap();await music(q);await q.close();
  fail=true;const z=await page();await z.goto(origin);await z.getByText('Retry loading').waitFor();assert.ok((await audioInfo(z)).bar.at(-1)<100);fail=false;await z.getByText('Retry loading').tap();await menu(z);await music(z);await z.close();
  console.log('PASS saved mute, sound toggle, host focus, failure, retry')
  const s=await page();await s.goto(home);
  await s.waitForSelector('.ayn[data-screen=menu] #mainAction',{timeout:10000});
  assert.match(await s.locator('#rail').innerText(),/shuffle/i);
  await s.locator('#mainAction').tap();
  await s.waitForSelector('#stage[data-phase=ask]');
  const answers=s.locator('[data-answer]:visible');
  const labels=()=>answers.evaluateAll(items=>items.map(b=>b.getAttribute('aria-label')));
  const first=await labels(),level=await s.locator('#rail').getAttribute('aria-label');
  assert.equal(first.length,2);
  const bank=JSON.parse(fs.readFileSync(path.join(testRoot,'wib/bank/index.json')));
  const spans=new Map(Object.values(bank.records).map(([name,measure,mm])=>[name+' · '+measure,mm]));
  const sizes=first.map(label=>spans.get(label));
  assert.ok(sizes.every(Number.isFinite)&&sizes[0]!==sizes[1]);
  await answers.nth(sizes[0]<sizes[1]?0:1).tap();
  await s.waitForSelector('#stage[data-phase=move] canvas');
  await s.locator('#stage .fast').tap();
  await s.waitForSelector('#stage[data-phase=done]');
  const result=async()=>{
    assert.equal(await s.locator('#stage img.late, #stage .missMark, #mainAction .ayn-mark-arrow').count(),0);
    assert.equal(await s.locator('#stage canvas').isVisible(),true);
    assert.equal(await s.locator('.equation .info').isVisible(),true);
    assert.match(await s.locator('#mainAction').innerText(),/try again/i);
    return s.locator('.equation .formula:visible').innerText();
  };
  const formula=await result();
  assert.match(formula,/×/);
  await s.getByRole('button',{name:'Pause',exact:true}).tap();
  await s.waitForSelector('#stage.pause');
  assert.equal(await s.locator('#stage canvas, #stage .equation').count(),0);
  await s.locator('#mainAction').tap();
  await s.waitForSelector('#stage[data-phase=done]');
  assert.equal(await result(),formula);
  await s.locator('#mainAction').tap();
  await s.waitForSelector('#stage[data-phase=ask]');
  assert.equal(await s.locator('#rail').getAttribute('aria-label'),level);
  const second=await labels();
  assert.equal(second.length,2);assert.ok(second.every(label=>!first.includes(label)));
  await s.close();
  console.log('PASS default Shuffle home, wrong tap and fresh retry')
 }else{
  const q=await page();await q.goto(origin);await menu(q);await q.locator('#mainAction').tap();await music(q);await q.waitForSelector('#stage[data-phase=ask]');await q.close();
  slow=170;const z=await page();await z.goto(origin);await z.locator('.ayn-bar').tap();await menu(z);await music(z);await z.close();
  console.log('PASS blocked autoplay, first Play tap and splash tap')
 }
 }finally{await browser.close()}
 }
 assert.deepEqual(problems,[]);console.log('PASS startup with',requests,'sample requests')
 }finally{server.closeAllConnections();server.close()}
};
run().catch(e=>{console.error(e);process.exitCode=1})
