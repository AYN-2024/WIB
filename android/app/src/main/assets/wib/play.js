'use strict';
const $=id=>document.getElementById(id), body=$('body'), action=$('action'), pause=$('pause');
const cfg=WIB.rules, store='wib-e02-session', assets=new Map();
let pack,edges,game,paused=false,deadline=0,frame=0,epoch=0,loading=0;
function seed(){
  // Optional first-draw trace on a clean closed-test install. Replays use new entropy.
  if(Number.isSafeInteger(pack.firstSeed)){
    const k='wib-first-'+pack.revision;
    try{if(!localStorage.getItem(k)){localStorage.setItem(k,'1');return pack.firstSeed}}catch(e){}
  }
  return crypto.getRandomValues(new Uint32Array(1))[0];
}
const current=()=>game.path[game.i];
const remaining=()=>Math.max(0,deadline-performance.now());
const shown=()=>game.path.slice(0,game.i+1).flatMap(row=>row.pair.map(k=>assets.get(k).parent));
const opening=()=>game.path[0].pair.map(k=>assets.get(k).parent).sort().join('|');
const tierName={O:'Obvious',N:'Normal',H:'Hard',E:'Extreme'};
// Local feedback, never start or resume audio without the host grant.
let soundOn=true,hostAudio=location.hostname!=='appassets.androidplatform.net',context;
try{soundOn=localStorage.getItem('wib-sound')!=='off'}catch(e){}
function audioButton(){
  $('sound').textContent=soundOn?'Sound':'Muted';
  $('sound').setAttribute('aria-pressed',String(soundOn));
}
audioButton();
$('sound').onclick=()=>{
  soundOn=!soundOn;audioButton();
  try{localStorage.setItem('wib-sound',soundOn?'on':'off')}catch(e){}
  if(!soundOn&&context)context.suspend();
};
window.setHostAudioFocus=focused=>{
  hostAudio=focused;
  if(!focused){
    if(context)context.suspend();
    window.pauseWib();
  }
};
function cue(delta){
  if(!hostAudio||!soundOn||!window.AudioContext)return;
  try{
    if(!context)context=new AudioContext();
    if(context.state==='suspended')context.resume().catch(()=>{});
    const time=context.currentTime,osc=context.createOscillator(),gain=context.createGain();
    osc.frequency.value=delta>0?523:294;
    osc.frequency.setValueAtTime(delta>0?784:196,time+.08);
    gain.gain.value=.065;gain.gain.exponentialRampToValueAtTime(.001,time+.27);
    osc.connect(gain);gain.connect(context.destination);osc.start();osc.stop(time+.28);
  }catch(e){/* Sound cannot block play. */}
}
let pointerEpoch=-1,lastAction=-Infinity;
document.addEventListener('pointerdown',()=>{pointerEpoch=epoch},true);
function save(){
  try{localStorage.setItem(store,JSON.stringify(game))}catch(e){$('build').textContent='Progress cannot be saved'}
}
function screen(name,html,label,fn){
  cancelAnimationFrame(frame);
  epoch++;
  body.dataset.state=name;body.innerHTML=html;
  pause.hidden=!['ask','move','done','timeout'].includes(name);
  $('score').textContent=game?'Score '+game.score:'';
  $('time').firstElementChild.style.transform='scaleX(0)';
  action.hidden=!label;action.textContent=label||'';action.onclick=fn?event=>{
    if(event.detail && (pointerEpoch!==epoch||performance.now()-lastAction<260))return;
    lastAction=performance.now();fn();
  }:null;
}
function home(){
  paused=false;game=null;save();
  screen('home','<div class="measure"></div><h1 class="hero">Which is<br><em>bigger?</em></h1><p>Choose the taller marked span.</p><div class="tag">'+cfg.tiers.length+' pairs · '+cfg.ms/1000+' seconds each</div><button class="secondary" id="privacy">Privacy</button>','Play',()=>start(''));
  $('privacy').onclick=()=>screen('privacy','<h1>Privacy</h1><p>This game saves your run on this device. It uses no accounts, ads or analytics. Clear app storage to erase progress.</p><p>AYN Beirut · Which Is Bigger?</p>','Back',home);
}
function stop(){
  paused=true;
  screen('blocked','<h1>Unable to load this run</h1><p>No valid comparison is available. Your score is unchanged.</p><button class="secondary" id="home">Home</button>','Retry',load);
  $('home').onclick=()=>{game=null;save();load()};
}
function start(last){
  try{game=WIB.run(pack,seed(),last);paused=false;render()}catch(e){stop()}
}
function transition(){
  if(game.i+1>=game.path.length){start(opening());return}
  game.i++;game.left=cfg.ms;game.phase='ask';render();
}
function replace(){
  const seq=current().t+game.path.slice(game.i+1,-1).map(x=>x.requested).join('');
  const path=WIB.plan(edges,seq,shown(),game.seed+game.i+1,null,false);
  if(!path)return false;
  game.path.splice(game.i+1,path.length,...path);
  return true;
}
function choose(pick){
  if(paused||!game||game.phase!=='ask')return;
  const left=remaining();
  if(pick==='change'&&left>0){
    if(game.i===game.path.length-1)return;
    if(!replace()){$('feedback').textContent='No replacement available';return}
  }
  if(!WIB.resolve(game,pick,left))return;
  cue(game.ledger[game.ledger.length-1].delta);
  if(game.phase==='changed'){transition();return}
  render();
}
function toggle(){
  if(!game||body.dataset.state==='blocked')return;
  if(!paused&&game.phase==='ask'){
    if(remaining()<=0)choose('timeout');else game.left=remaining();
  }
  paused=!paused;
  render();
}
pause.onclick=toggle;
window.pauseWib=()=>{if(!paused&&game)toggle()};
window.backWib=()=>{
  if(body.dataset.state==='privacy'){home();return true}
  if(!game||paused)return false;
  toggle();return true;
};
document.addEventListener('visibilitychange',()=>{if(document.hidden)window.pauseWib()});
window.addEventListener('pagehide',window.pauseWib);
function tick(){
  if(paused||!game||game.phase!=='ask'||!$('seconds'))return;
  const left=remaining();
  if(!left){choose('timeout');return}
  $('time').firstElementChild.style.transform='scaleX('+(left/cfg.ms)+')';
  $('seconds').textContent=Math.ceil(left/1000)+'s';
  frame=requestAnimationFrame(tick);
}
function layout(progress){
  const pair=current().pair.map(k=>assets.get(k));
  const dims=pair.map((o,i)=>{
    const slot=$('slot'+i),w=slot.clientWidth,h=slot.clientHeight;
    const span=o.bottom-o.top, aspect=o.image.naturalWidth/o.image.naturalHeight;
    return {w,h,aspect,span,limit:Math.min(h*.94,(w-17)/aspect)*span};
  });
  const scale=Math.min(...pair.map((o,i)=>dims[i].limit/o.mm));
  const baseline=Math.max(...pair.map((o,i)=>(1-o.bottom)*dims[i].limit/dims[i].span));
  const factor=Math.min(...pair.map((o,i)=>(dims[i].h-2)/(baseline+o.bottom*dims[i].limit/dims[i].span)),1);
  const gap=$('gap');
  if(gap){
    gap.style.bottom=baseline*factor+Math.min(...pair.map(o=>o.mm))*scale*factor+'px';
    gap.style.height=Math.abs(pair[0].mm-pair[1].mm)*scale*factor+'px';
  }
  pair.forEach((o,i)=>{
    const {w,span,limit,aspect}=dims[i];
    const height=(limit*(1-progress)+scale*o.mm*progress)*factor;
    const im=$('pic'+i), arrow=$('arrow'+i);
    im.style.height=height/span+'px';im.style.width=height/span*aspect+'px';
    im.style.left=(w+14-height/span*aspect)/2+'px';
    im.style.bottom=(baseline*factor-(1-o.bottom)*height/span)+'px';
    arrow.style.bottom=baseline*factor+'px';arrow.style.height=height+'px';
  });
}
let progress=0;
window.addEventListener('resize',()=>{if($('board'))layout(progress)});
function motion(){
  const token=epoch;
  let from=0,start=performance.now(),duration=cfg.motion,fade=false;
  const skip=$('skip');
  skip.onclick=()=>{
    if(fade||paused)return;
    fade=true;start=performance.now();from=progress;duration=cfg.fade;
    const ghost=$('board').cloneNode(true);
    ghost.removeAttribute('id');ghost.querySelectorAll('[id]').forEach(el=>el.removeAttribute('id'));
    ghost.setAttribute('aria-hidden','true');
    ghost.style.cssText='display:flex;gap:3%;position:absolute;inset:0;pointer-events:none;background:#fcf7ec';
    $('board').appendChild(ghost);
    ghost.animate([{opacity:1},{opacity:0}],{duration,fill:'forwards'});
    progress=1;layout(1);
  };
  function step(now){
    if(token!==epoch)return;
    const f=Math.max(0,Math.min(1,(now-start)/duration));
    if(!fade){progress=from+(1-from)*f*f*(3-2*f);layout(progress)}
    if(f>=1){game.phase='done';render()}else frame=requestAnimationFrame(step);
  }
  frame=requestAnimationFrame(step);
}
function render(){
  save();
  const state=game.phase,row=current(),last=game.i===game.path.length-1;
  if(paused){
    screen('paused','<h1>Paused</h1><p>Your run is saved.</p><button class="secondary" id="quit">End run</button>','Resume',toggle);
    $('quit').onclick=home;return;
  }
  const ask=state==='ask', moving=state==='move',result=game.ledger[game.ledger.length-1];
  const next=last?'Play again':'Next';
  if(state==='timeout'){
    screen(state,'<h1>Time’s up!</h1><p>−1 point</p><div class="tag">'+(last?'Final score '+game.score:'Pair '+(game.i+1))+'</div>',next,transition);return;
  }
  const tag='Pair '+(game.i+1)+' / '+game.path.length+' · '+tierName[row.t]+' · ±'+cfg.stakes[row.t];
  const title=ask?'Which is bigger?':result.delta>0?'Correct! +'+result.delta:'Missed · −'+Math.abs(result.delta);
  screen(state,'<div class="tag">'+tag+' <span id="seconds"></span></div><h1>'+title+'</h1><div id="board"></div><div id="feedback" aria-live="polite"></div>',
    ask?(last?null:'Change · −1'):moving?null:next,ask?()=>choose('change'):transition);
  const board=$('board'),token=epoch;
  if(!ask)board.className='reveal';
  const pair=row.pair.map(k=>assets.get(k));
  pair.forEach((o,i)=>{
    const btn=document.createElement('button');btn.className='choice';btn.disabled=!ask;
    btn.innerHTML='<b></b><small></small><span class="slot" id="slot'+i+'"><i class="arrow" id="arrow'+i+'"></i></span><span class="value"></span>';
    btn.querySelector('b').textContent=o.name;btn.querySelector('small').textContent=o.span;
    const im=o.image;im.id='pic'+i;im.alt='';btn.querySelector('.slot').appendChild(im);
    if(!ask){
      if(i===row.win)btn.classList.add('hit');
      if(i===result.pick)btn.insertAdjacentHTML('beforeend','<span class="mark">'+(i===row.win?'✓':'×')+'</span>');
      btn.querySelector('.value').textContent=o.mm+' mm';
    }
    btn.onclick=e=>{if(epoch===token&&(!e.detail||pointerEpoch===token))choose(i)};
    board.appendChild(btn);
  });
  if(state==='done'){
    if(pair[row.win].mm/pair[1-row.win].mm<1.35)board.insertAdjacentHTML('beforeend','<i id="gap"></i>');
    board.onclick=e=>{if(epoch===token&&pointerEpoch===token)transition()};
    board.querySelectorAll('.choice').forEach(btn=>btn.style.pointerEvents='none');
  }
  progress=state==='done'?1:0;layout(progress);
  if(ask){
    $('feedback').textContent='Compare the arrows';
    deadline=performance.now()+game.left;tick();
    if(document.hidden)window.pauseWib();
  }else{
    const ratio=pair[row.win].mm/pair[1-row.win].mm;
    $('feedback').textContent=(last?'Final score '+game.score+' · ':'')+(+ratio.toPrecision(4))+'× as tall';
    if(moving){
      board.insertAdjacentHTML('beforeend','<button aria-label="Skip animation" id="skip"></button>');motion();
    }
  }
}
async function load(){
  const serial=++loading;
  try{
    const r=await fetch('wib/bank/index.json');if(!r.ok)throw Error('Missing');
    const data=await r.json(),pool=WIB.pool(data);
    if(!pool.length||!WIB.plan(pool,cfg.tiers,[],1,null,cfg.fallback))throw Error('No playable run');
    await Promise.all(data.records.map(async o=>{
      const im=new Image();if(im.decode){im.src='wib/bank/art/'+o.art;await im.decode()}
      else await new Promise((ok,fail)=>{im.onload=ok;im.onerror=fail;im.src='wib/bank/art/'+o.art});
      if(!im.naturalHeight)throw Error('Invalid art');
      o.image=im;
    }));
    if(serial!==loading)return;
    assets.clear();data.records.forEach(o=>assets.set(WIB.key(o),o));pack=data;edges=pool;
    $('build').textContent='AYN BEIRUT · '+(pack.private?'PRIVATE TEST · ':'')+'0.10.0';
    let saved=null;
    try{saved=JSON.parse(localStorage.getItem(store))}catch(e){}
    if(saved){
      game=saved;
      if(!['ask','move','done','timeout'].includes(game.phase)||!Array.isArray(game.ledger)||
        !Array.isArray(game.path)||!Number.isInteger(game.i)||game.left<0||game.left>cfg.ms||
        game.ledger.length!==game.i+Number(game.phase!=='ask'))throw Error('Invalid progress');
      if(game.revision!==pack.revision||game.rules!==cfg.revision||game.path.length!==cfg.tiers.length||
        !current()||!Number.isFinite(game.left)||!Number.isFinite(game.score)||
        new Set(game.path.flatMap(d=>d.pair.map(k=>assets.get(k).parent))).size!==game.path.length*2||
        game.path.some(d=>!edges.some(e=>d.pair.includes(WIB.key(e.a))&&d.pair.includes(WIB.key(e.b))&&e.t===d.t)||
          d.win!==Number(assets.get(d.pair[1]).mm>assets.get(d.pair[0]).mm)))throw Error('Invalid save');
      paused=true;if(game.phase==='move')game.phase='done';render();
    }else home();
  }catch(e){if(serial===loading)stop()}
}
load();
