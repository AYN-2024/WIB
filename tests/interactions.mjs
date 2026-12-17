// Run with Node 20+: node tests/interactions.mjs [path/to/docs/index.html]
// Exercise the shipped round logic and painter. No browser, network or real timers.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { Script } from 'node:vm';

const entry = process.argv[2] ? pathToFileURL(process.argv[2]) : new URL('../docs/index.html', import.meta.url);
const read = (path) => readFileSync(new URL(path, entry), 'utf8');
const html = read(entry);
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
const end = script.indexOf('\n});', script.indexOf('const transit=AynShell.create('));
assert.ok(end > 0, 'Game configuration not found');
// Skip asset loading when exercising the actual settings screen and both round implementations.
const gameCode = new Script(script.slice(0, end + 4).replace('    boot();','    applySettings();') + `
  Math.random = () => .75;
  warm = k => {
    const {w,h,rotation}=images[k];
    return {width:rotation?h:w,height:rotation?w:h,key:k};
  };
  ahead = () => {};
  soundBank = audioSpy;
  const draw = paint;
  paint = (...args) => { recordPaint(...args); return draw(...args); };
  return {transit, mm, equation, REVEAL_MS};
}
startWIB(testPack,testReview)
`, {filename:entry.pathname});
const {createDeck} = await import('data:text/javascript;base64,' + Buffer.from(read('wib/bank/shuffle.js')).toString('base64'));
const data = JSON.parse(read('wib/bank/index.json'));
const deckSize = data.decks[0].length;
const noop = () => {};
const flush = () => new Promise(setImmediate);
const near = (actual, expected, message) => assert.ok(Math.abs(actual - expected) < 1e-6,
  message + ' (expected ' + expected + ', got ' + actual + ')');

async function round(shuffle, {level=0, timed=true, custom=null, preferences=null, review=null}={}) {
  let now=10000, serial=0, next=0, complete=0, session, primary, lastPair;
  const frames=new Map(), sounds=[], paints=[], blends=[], errors=[], spends=[];
  const remaining=()=>({mix:0,free:data.decks[0].map((_,i)=>i).slice(level),cycle:1});
  const pack=shuffle ? createDeck(data, remaining, state=>spends.push(state.free.length), () => .75) : null;
  const audioSpy=new Proxy({}, {get:(_,name)=>(...args)=>sounds.push({name,args,now})});
  const sound=name=>sounds.filter(s=>s.name===name);
  function tick(ms) {
    assert.ok(ms>=0,'Synthetic time cannot run backwards');
    now+=ms;
    for(const id of [...frames.keys()]){
      const f=frames.get(id);
      if(f){ frames.delete(id); f(now); }
    }
  }
  // The normal reveal limits progress to 80 ms per animation frame. The
  // countdown and the 200 ms crossfade both use unmodified elapsed time.
  function motion(ms) {
    while(ms>=50){tick(50);ms-=50}
    if(ms>0)tick(ms);
  }
  function ctx2D(canvas) {
    const stack=[];
    return new Proxy({
      canvas,globalAlpha:1,globalCompositeOperation:'source-over',
      save(){stack.push([this.globalAlpha,this.globalCompositeOperation])},
      restore(){[this.globalAlpha,this.globalCompositeOperation]=stack.pop()},
      measureText:t=>({width:String(t).length*7}),
      drawImage(img,...args){
        assert.ok(img && args.every(Number.isFinite),'Expected finite drawImage coordinates');
        if(img.tagName==='CANVAS'){
          blends.push({time:now,src:img,dest:canvas,alpha:this.globalAlpha,progress:img.progress,op:this.globalCompositeOperation});
          if(this.globalAlpha===1)canvas.progress=img.progress;
        }
      }
    },{get:(target,key)=>target[key]??noop});
  }
  function el(name='div'){
    let content='',children=new Map(),ctx;
    const attrs=new Map(),listeners=new Map(),classes=new Set();
    const element={
      tagName:name.toUpperCase(),dataset:{},isConnected:true,hidden:false,disabled:false,
      style:{setProperty(k,v){this[k]=v},getPropertyValue(k){return this[k]??''},removeProperty(k){delete this[k]}},
      classList:{add(...ks){ks.forEach(k=>classes.add(k))},remove(...ks){ks.forEach(k=>classes.delete(k))},
        contains:k=>classes.has(k),toggle(k,v){if(v??!classes.has(k))classes.add(k);else classes.delete(k)}},
      get innerHTML(){return content},
      set innerHTML(s){content=s;for(const child of children.values())child.isConnected=false;children.clear()},
      textContent:'',offsetHeight:460,clientWidth:360,clientHeight:390,
      getBoundingClientRect:()=>({width:360,height:390,top:0,left:0}),
      toggleAttribute:noop,replaceChildren(){this.innerHTML=''},
      getContext(){return ctx??=ctx2D(this)},
      setAttribute:(k,v)=>attrs.set(k,String(v)),getAttribute:k=>attrs.get(k)??null,removeAttribute:k=>attrs.delete(k),
      remove(){this.isConnected=false},appendChild(child){children.set(++serial,child);child.isConnected=true;return child},
      focus:noop,addEventListener(k,f){listeners.set(k,f)},removeEventListener(k){listeners.delete(k)},
      matches(sel){return sel===name},closest(){return root},
      fire(type){
        const event={type,target:this,currentTarget:this,button:0,isPrimary:true,pointerId:1,pointerType:'touch',detail:1,
          preventDefault:noop,stopPropagation:noop};
        this['on'+type]?.(event);listeners.get(type)?.(event);
      },
      querySelector(k){
        if(!children.has(k)){
          const child=el(k==='canvas'?'canvas':/answer|fast|info|button/.test(k)?'button':'div');
          if(k==='.detail')child.hidden=true;
          children.set(k,child);
        }
        return children.get(k)
      },
      querySelectorAll(k){return k==='[data-answer]'?[0,1].map(j=>this.querySelector('[data-answer="'+j+'"]')):[]}
    };
    return element;
  }
  const root=el(),stage=el(), $=k=>stage.querySelector(k);
  const matchMedia=q=>({matches:!!preferences?.reduce&&q.includes('prefers-reduced-motion')});
  const window={matchMedia,addEventListener:noop};
  let shellRoot;
  const {transit,mm,equation,REVEAL_MS}=gameCode.runInNewContext({
    window,matchMedia,AynShell:{create:cfg=>cfg},testPack:pack,testReview:review,audioSpy,
    localStorage:{getItem:()=>JSON.stringify({settings:preferences?.saved}),setItem:noop},
    document:{createElement:el,body:{appendChild:node=>{shellRoot=node}},addEventListener:noop},
    location:{hostname:'localhost',search:''},URLSearchParams,getComputedStyle:()=>({}),
    performance:{now:()=>now},devicePixelRatio:2,
    ResizeObserver:class {observe(){}disconnect(){}},
    requestAnimationFrame:f=>{frames.set(++serial,f);return serial},cancelAnimationFrame:id=>frames.delete(id),
    console:{error:e=>errors.push(e),warn:noop,log:noop},
    recordPaint(ctx,h,pair,units,p){
      assert.ok(Number.isFinite(p)&&p>=0&&p<=1,'Invalid reveal progress');
      ctx.canvas.progress=p;lastPair=Array.from(pair);paints.push({p,canvas:ctx.canvas,time:now});
    }
  });
  let shellContext={};
  if(preferences){
    // Keep the real storage migration, controls and round options. Substitute only the display.
    const shell=window.AynShell.create({...transit,game:{start:(_,ctx)=>{shellContext=ctx}}});
    shell.show('settings');
    const controls=shellRoot.querySelector('.ayn-ui').querySelector('#stage').innerHTML;
    assert.match(controls,/data-pref="timed"/);
    assert.doesNotMatch(controls,/data-pref="calm"|calm motion/i,'No switch for held poses');
    shell.show('game');
    assert.equal(shellContext.settings.haptics,false,'Restore other saved settings');
    assert.ok(!('calm' in shellContext.settings || 'motionChosen' in shellContext.settings));
  }
  session=transit.game.start(stage,{
    ...shellContext,levelIndex:level,store:{},practice:!!custom,lengthTest:custom,settings:{...transit.defaults,...shellContext.settings,timed},
    primary:(label,fn)=>{primary={label,fn}},complete:()=>complete++,save:noop,haptic:noop,
    next:()=>{next++;session.destroy()}
  });
  await flush();
  if(errors.length)throw errors[0];
  assert.equal(stage.dataset.phase,'ask');
  function tap(element) {
    assert.ok(!element.hidden&&!element.disabled&&element.isConnected,'Cannot tap a hidden or disabled button');
    element.fire('pointerdown');element.fire('pointerup');element.fire('click');
  }
  const answer=(correct=true)=>{
    const winner=Number(mm(lastPair[1])>mm(lastPair[0]));
    tap(stage.querySelectorAll('[data-answer]')[correct?winner:1-winner]);
  };
  const key=key=>session.key({key,target:stage,preventDefault:noop});
  return {tick,motion,duration:REVEAL_MS,elapseWithoutFrame:ms=>{now+=ms},session,stage,root,$,sound,answer,tap,key,frames,spends,paints,blends,pack,
    get phase(){return stage.dataset.phase},get pair(){return lastPair},get fast(){return $('.fast')},
    get primary(){return primary},get finalText(){return equation(lastPair,1)},
    get advanced(){return next},get completed(){return complete},get at(){return now}};
}

async function timerTest(shuffle){
  const r=await round(shuffle),pair=r.pair;
  r.tick(2137);
  const clock=r.root.querySelector('#timer').querySelector('b');
  assert.equal(clock.textContent,'5s');
  r.session.pause();assert.equal(r.frames.size,0);
  r.tick(30000);r.session.resume();
  assert.equal(clock.textContent,'5s','Pause preserves countdown');
  r.tick(4862);assert.equal(r.phase,'ask');assert.equal(clock.textContent,'1s');
  r.tick(1);assert.equal(r.phase,'timeout');
  assert.match(r.stage.innerHTML,/class="obj late"/,'The clock snail appears when time runs out');
  r.session.pause();r.tick(5000);r.session.resume();
  assert.equal(r.phase,'timeout');assert.match(r.stage.innerHTML,/class="obj late"/);
  assert.equal(r.completed,0);assert.equal(r.advanced,0);
  r.primary.fn();await flush();assert.equal(r.phase,'ask');
  assert.ok(!r.pair.some(k=>pair.includes(k)),'Timeout brought back an old object');
  if(shuffle)assert.deepEqual(r.spends,[deckSize-1,deckSize-2],'Pause or retry spent a duplicate pair');
  r.session.destroy();assert.equal(r.frames.size,0);
  const untimed=await round(shuffle,{timed:false});
  untimed.tick(50000);assert.equal(untimed.phase,'ask');untimed.session.destroy();
  const late=await round(shuffle);
  late.elapseWithoutFrame(7000);late.answer();
  assert.equal(late.phase,'timeout','Do not accept clicks at the deadline between rendered frames');
  assert.equal(late.completed,0);late.session.destroy();
}

async function naturalTest(shuffle){
  const r=await round(shuffle);
  r.answer();assert.equal(r.phase,'move');
  assert.equal(r.duration,3000);
  r.tick(350);near(r.paints.at(-1).p,80/r.duration,'A stalled frame advances at most 80 ms');
  r.motion(270);
  const p=r.paints.at(-1).p;
  near(p,350/r.duration,'Cumulative visible motion');
  r.session.pause();assert.equal(r.frames.size,0);r.tick(30000);
  r.session.resume();near(r.paints.at(-1).p,p,'Resuming changed reveal progress');
  r.motion(r.duration-351);assert.equal(r.phase,'move');
  const held=r.fast;
  held.fire('pointerdown');
  r.tick(2);assert.equal(r.phase,'done');assert.equal(r.advanced,0);
  held.fire('pointerup');held.fire('click');
  assert.equal(r.advanced,0,'A tap beginning before completion must not dismiss the result');
  assert.equal(r.$('.formula').textContent,r.finalText);
  r.tick(20000);assert.equal(r.advanced,0,'No automatic advance after natural reveal');
  r.tap(r.fast);assert.equal(r.advanced,1);
}

async function shortcutTest(shuffle,position,{pause=false,via='board',level=0}={}){
  const r=await round(shuffle,{level});
  r.answer();assert.equal(r.phase,'move');
  const delay=position==='late'?r.duration-1:position;
  r.motion(delay);
  assert.equal(r.phase,'move');
  const from=r.paints.at(-1).p,prevText=r.$('.formula').textContent;
  near(from,delay/r.duration,'Crossfade starts from the last visible pose');
  if(delay>=300)r.elapseWithoutFrame(7);
  if(via==='key')r.key('Enter');else r.tap(r.fast);
  assert.equal(r.phase,'fade','A reveal tap must start a crossfade');
  assert.equal(r.advanced,0);
  const checkBlend=f=>{
    const layers=r.blends.filter(b=>b.time===r.at&&b.dest===r.$('canvas')).slice(-2);
    assert.equal(layers.length,2);
    const [current,result]=layers;
    near(current.progress,from,'Keep the exact frame the user tapped');
    near(result.progress,1,'Blend directly to the final pose');
    near(current.alpha,1-f,'Current frame opacity');
    near(result.alpha,f,'Final frame opacity');
    assert.equal(result.op,'lighter','Common pixels must retain their opacity');
    assert.equal(r.$('.formula').textContent,prevText);
    assert.equal(r.$('.nextFormula').textContent,r.finalText);
    near(+r.$('.formula').style.opacity,1-f,'Current formula opacity');
    near(+r.$('.nextFormula').style.opacity,f,'Result formula opacity');
  };
  checkBlend(0);
  r.tick(50);
  checkBlend(.25);
  assert.equal(r.phase,'fade');
  assert.ok(!r.primary.fn,'Next must be unavailable while fading');
  if(pause){
    r.session.pause();assert.equal(r.frames.size,0);
    r.tick(30000);assert.equal(r.phase,'fade');
    r.session.resume();assert.equal(r.phase,'fade');
    checkBlend(.25);
  }
  r.tick(50);
  checkBlend(.5);
  r.tap(r.fast);assert.equal(r.phase,'fade');assert.equal(r.advanced,0);
  r.key('Enter');assert.equal(r.phase,'fade');assert.equal(r.advanced,0);
  r.tick(99);assert.equal(r.phase,'fade','Shortcut ended before 200 ms');
  checkBlend(.995);
  const held=r.fast;held.fire('pointerdown');
  r.tick(1);assert.equal(r.phase,'done','Shortcut must finish at 200 ms');
  held.fire('pointerup');held.fire('click');
  assert.equal(r.advanced,0,'Presses starting during the fade must not dismiss the result');
  assert.equal(r.$('.nextFormula').hidden,true);
  assert.equal(r.sound('celebrate').length,Number((level+1)%5===0),'A shortcut must not replay applause');
  assert.equal(r.$('.formula').textContent,r.finalText);
  assert.equal(r.completed,1);assert.equal(r.advanced,0);
  r.tick(8000);assert.equal(r.advanced,0,'Final frame must stay on screen until a new tap');
  r.tap(r.$('.info'));assert.equal(r.$('.detail').hidden,false);assert.equal(r.advanced,0);
  r.key('Enter');assert.equal(r.advanced,0);
  if(pause){
    r.$('.detail').scrollTop=57;
    r.session.pause();r.tick(5000);r.session.resume();
    assert.equal(r.$('.detail').hidden,false);
    assert.equal(r.$('.detail').scrollTop,57);
    assert.equal(r.$('.formula').textContent,r.finalText);
  }
  r.tap(r.$('.detail button'));assert.equal(r.$('.detail').hidden,true);
  r.tap(r.$('.info'));r.tap(r.fast);
  assert.equal(r.$('.detail').hidden,true);assert.equal(r.advanced,0,'Outside tap should only close details');
  if(shuffle)assert.deepEqual(r.spends,[deckSize-level-1],'A pause, detail view or shortcut spent another pair');
  if(via==='key')r.key('Enter');else if(via==='primary')r.primary.fn();else r.tap(r.fast);
  assert.equal(r.advanced,1);assert.equal(r.sound('verdict').length,1);
  assert.equal(r.frames.size,0,'Animation frames survived the handoff');
}

async function missTest(shuffle){
  for(const skip of [false,true]){
    const r=await round(shuffle),initial=r.pair;
    r.answer(false);
    assert.equal(r.phase,'move','A wrong tap starts the same animated comparison');
    assert.doesNotMatch(r.stage.innerHTML,/missMark|late\.webp|Time.s up/i);
    r.motion(425);
    near(r.paints.at(-1).p,425/r.duration,'Continuous motion after a miss');
    r.session.pause();r.tick(5000);r.session.resume();
    near(r.paints.at(-1).p,425/r.duration,'Pause preserves the comparison');
    if(skip){
      r.tap(r.fast);r.tick(199);assert.equal(r.phase,'fade');
    }else{
      r.motion(r.duration-426);assert.equal(r.phase,'move');
    }
    r.tick(1);
    const checkResult=()=>{
      assert.equal(r.phase,'done');assert.equal(r.primary.label,'Try again');
      assert.equal(r.completed,0);assert.equal(r.advanced,0);
      assert.equal(r.sound('celebrate').length,0);
      assert.equal(r.$('.equation').hidden,false);assert.equal(r.$('.info').hidden,false);
      assert.equal(r.$('.formula').textContent,r.finalText,'Use the normal comparison formula');
      assert.doesNotMatch(r.stage.innerHTML,/missMark|late\.webp|Time.s up/i);
    };
    checkResult();
    r.tick(15000);checkResult();
    r.session.pause();r.tick(5000);r.session.resume();checkResult();
    if(shuffle)assert.deepEqual(r.spends,[deckSize-1],'Wait for a separate tap before retrying');
    if(skip)r.tap(r.fast);else r.primary.fn();
    await flush();assert.equal(r.phase,'ask');assert.equal(r.advanced,0);assert.equal(r.completed,0);
    assert.ok(!r.pair.some(k=>initial.includes(k)),'A wrong answer must draw a fresh pair');
    if(shuffle)assert.deepEqual(r.spends,[deckSize-1,deckSize-2]);
    r.session.destroy();
  }
}

async function reviewCases(){
  let serial=0;
  const results=[];
  const review={makeId:()=>String(++serial),clear:noop,open:false,
    result:(foot,attempt)=>results.push({foot,attempt})};
  const r=await round(true,{level:4,review});
  const first=r.pair;
  r.tick(1080);r.session.pause();r.tick(15000);r.session.resume();
  r.tick(410);r.elapseWithoutFrame(9);r.answer(false);
  r.motion(425);r.tap(r.fast);r.tick(199);
  assert.equal(results.length,0,'Wait for the final frame before offering feedback');
  r.tick(1);
  assert.equal(results.length,1);
  const {foot,attempt:miss}=results[0];
  assert.equal(foot,r.root.querySelector('#foot'));
  assert.equal(miss.level,5);assert.equal(miss.practice,false);
  assert.deepEqual([miss.mix,miss.cycle,miss.row,miss.timed],[0,1,4,true]);
  assert.equal(miss.tier,data.decks[0][4][2]);
  assert.equal(miss.outcome,'wrong');
  assert.equal(miss.elapsedMs,1499,'Measure the actual tap and exclude pause and reveal time');
  assert.deepEqual(Array.from(miss.pair,o=>o.id),first,'Keep the displayed order');
  for(const {id,name,measure,mm} of miss.pair){
    assert.deepEqual([name,measure,mm],data.records[Number(id.slice(1))].slice(0,3));
  }
  assert.ok(miss.pair[miss.choice].mm<miss.pair[1-miss.choice].mm);
  near(miss.ratio,miss.pair[1-miss.choice].mm/miss.pair[miss.choice].mm,'Record the actual size ratio');
  r.session.pause();r.tick(5000);r.session.resume();
  assert.equal(results.length,2);assert.equal(results[1].attempt,miss,'Reuse the same attempt on resume');
  assert.equal(r.primary.label,'Try again');r.primary.fn();await flush();
  r.tick(7000);
  const timeout=results[2].attempt;
  assert.equal(timeout.level,miss.level);assert.notEqual(timeout.id,miss.id);
  assert.equal(timeout.outcome,'timeout');assert.equal(timeout.choice,2);assert.equal(timeout.elapsedMs,7000);
  assert.deepEqual(Array.from(timeout.pair,o=>o.id),r.pair);
  assert.deepEqual(Array.from(miss.pair,o=>o.id),first,'A retry must not overwrite the prior pair');
  assert.notEqual(timeout.row,miss.row);
  r.session.pause();r.session.resume();assert.equal(results[3].attempt,timeout);
  assert.deepEqual(r.spends,[deckSize-5,deckSize-6]);assert.equal(r.completed,0);
  r.session.destroy();
  const custom=['W00317','W00256'],p=await round(true,{review,custom,timed:false});
  p.tick(8000);p.answer();p.motion(p.duration);
  const practice=results[4].attempt;
  assert.equal(practice.practice,true);assert.equal(practice.outcome,'correct');
  assert.equal(practice.elapsedMs,8000);assert.equal(practice.timed,false);assert.equal(practice.tier,null);
  assert.deepEqual(Array.from(practice.pair,o=>o.id),custom);
  assert.deepEqual(p.spends,[]);p.session.destroy();
}

async function shuffleCases(){
  const bonusLevel=data.decks[0].findIndex(p=>p[2]===3);
  assert.ok(bonusLevel>=0);
  const b=await round(true,{level:bonusLevel});
  b.answer(false);b.tap(b.fast);b.tick(200);
  assert.equal(b.phase,'done');assert.equal(b.completed,1);
  assert.equal(b.advanced,0);b.tap(b.fast);assert.equal(b.advanced,1);
  const custom=['W00256','W00317'],r=await round(true,{custom});
  assert.deepEqual(r.pair,custom);
  r.answer();r.tap(r.fast);r.tick(200);
  assert.equal(r.primary.label,'Home');r.tap(r.fast);assert.equal(r.advanced,1);
  assert.deepEqual(r.spends,[],'Custom pair must not consume deck rows');
}

for(const shuffle of [true,false]){
  const idle=await round(shuffle);
  idle.tick(449);
  const settled=idle.paints.length;
  for(let n=0;n<60;n++)idle.tick(16);
  assert.equal(idle.paints.length,settled,'Do not redraw a still pair each timer tick');
  assert.equal(idle.root.querySelector('#timer').querySelector('b').textContent,'6s');
  idle.tick(125);
  assert.ok(idle.paints.length>settled,'Second bounce must still paint');
  idle.session.destroy();
  await timerTest(shuffle);
  await missTest(shuffle);
  await naturalTest(shuffle);
  const checkpoint=await round(shuffle,{level:4});
  checkpoint.answer();
  assert.deepEqual(checkpoint.sound('celebrate').map(s=>s.args),[[false]],'One round of applause at the moment of a tough win');
  assert.equal(checkpoint.frames.size,2,'Confetti should be running alongside the reveal');
  checkpoint.tap(checkpoint.fast);checkpoint.tick(200);checkpoint.tick(51);
  assert.equal(checkpoint.phase,'done');assert.equal(checkpoint.frames.size,1);
  checkpoint.session.pause();checkpoint.tick(7500);assert.equal(checkpoint.frames.size,0);
  checkpoint.session.resume();checkpoint.tick(20);
  assert.equal(checkpoint.frames.size,1);assert.equal(checkpoint.sound('celebrate').length,1);
  checkpoint.tap(checkpoint.fast);assert.equal(checkpoint.frames.size,0);
  await shortcutTest(shuffle,0);
  await shortcutTest(shuffle,417,{pause:true});
  await shortcutTest(shuffle,'late');
  for(const [hz,preferences] of [
    [30,{saved:{haptics:false,calm:true,motionChosen:true}}],
    [60,{saved:{haptics:false},reduce:true}],
    [120,{saved:{haptics:false,calm:true},reduce:true}]
  ]){
    const r=await round(shuffle,{preferences});
    const start=r.at,board=r.$('canvas'),width=board.width;
    r.answer();
    for(let frame=1;frame<=3*hz;frame++){
      const ms=frame*1000/hz;
      r.tick(start+ms-r.at);
      assert.equal(board.width,width,'Keep a stable canvas during motion');
      near(r.paints.at(-1).p,ms/3000,'Saved settings and OS preferences must leave reveal progress continuous');
    }
    assert.equal(r.phase,'done');r.session.destroy();
  }
  await shortcutTest(shuffle,135,{via:'primary'});
  await shortcutTest(shuffle,350,{via:'key'});
  await shortcutTest(shuffle,250,{level:1});
  if(shuffle){
    await shuffleCases();
    await reviewCases();
    await shortcutTest(true,355,{level:data.decks[0].findIndex(([a,b])=>a===189||b===189)});
  }
  console.log((shuffle?'Shuffle':'Classic')+' passed timer, retry, pause, reveal, 200 ms shortcut and separate advance checks.');
}
