// WIB • V16 sequencer, separated buses and original feedback. One context per session.
const score = (() => {
'use strict';
const {floor,max,min,PI,random}=Math;
const tracks=['Science mix','Science','Slow Orbit','Moon Pool','Orchestra'];
const opt={sound:true,music:true,effects:true,musicVolume:75,fxVolume:80,track:tracks[0],ticks:true,cheer:true};
const level=(v,ref)=>Math.pow(max(0,min(100,+v||0))/ref,1.55);
let ac,main,musicBus,fxBus,music,noise,feedback,missBuffer,orchestraBuffer,orchestraPlaying,decoding=false;
let paused=false,unlocked=false,scheduler=null,motif=0,songNo=-1,pulse=0,nextTime=0;
const firstCompanion=random()<.5?2:5;
const scoreGain=3.35,leadAmplitude=.071;
const wantsMusic=()=>opt.sound&&opt.music&&opt.musicVolume>0;
const audible=()=>ac&&!paused&&opt.sound&&opt.effects&&opt.fxVolume>0;
// 16 bars in D minor, 128 bpm. The companion scores share the downbeat
// and the original's pitch palette, but have their own lead lines and rests.
const songNames=['Science',null,'Slow Orbit',null,null,'Moon Pool'];
const harmony={
 d:[38,53,57,60,64],b:[34,53,57,62,65],f:[41,53,57,60,67],c:[36,52,55,60,62],
 g:[43,53,58,62,69],a:[33,52,55,60,64],s:[36,53,55,60,62]
};
const songs=[null,
 null,
 {ch:'dbfgbcdaffbcgbcd',rh:[0,7,12],echo:5,
 melody:[[69,65],[62],[60,65,69],[67],[],[67,64],[65,62],[60],[65,69],[72,67],[69,65],[64],[],[62,65,69],[67,64],[62]]},
 null,null,
 {ch:'gbdfgbcddbfcgbcd',rh:[0,6,9,13],echo:6,
 melody:[[67,62],[65,62,58],[57,62,65],[60],[],[58,62],[64,67,62],[65],[62,65,69,72],[70,65],[69,67,65],[],[62,58,55],[58,62,65],[64,60],[62]]}
];

function pickSong(n){
 if(n===songNo)return;
 songNo=n;
 const forced=songNames.indexOf(opt.track);
 motif=forced>=0?forced:n%3===2?(floor(n/3)%2?7-firstCompanion:firstCompanion):0;
}
function companion(v,b,i,t,hz){
 const a=songs[v],ch=harmony[a.ch[b]],orbit=v===2;
 const tone=(n,len,amp,attack=.02,wave='sine',delay=0)=>play(music,t+delay,hz(n),len,amp,wave,hz(n),attack);
 // Same syncopation as Science, following this song's own harmony.
 // Retain a rounded upper partial so smaller speakers carry the rhythm.
 if(i===0||i===6||i===10){
  const f=hz(ch[0]+(i===10?12:0));
  play(music,t,f,.56,.135,'sine',f*.999,.011);
  play(music,t,2*f,.35,.032,'triangle',2*f,.012);
  play(music,t,3*f,.23,.014,'sine',3*f,.014)
 }
 if(i===0||i===8&&b>2){
  play(music,t,123,.24,.115,'sine',42);
  hiss(music,t,.049,900,.017)
 }
 if(i===4||i===12){
  hiss(music,t,.105,1600,.023,2900);
  play(music,t,221,.106,.021,'sine',146)
 }
 if(i===0)for(let j=1;j<4;j++)tone(ch[j],orbit?2.35:1.83,.031,orbit?.32:.16,'sine',j*.019);
 let idx=a.rh.indexOf(i),n=a.melody[b][idx];
 if(n){
  const len=orbit?1.74:1.32,attack=orbit?.105:.093;
  tone(n,len,(idx===0?.085:.068)*(orbit?1.08:1),attack);
  tone(n+12,len*.48,.008,attack);
  if(b!==7&&b!==15)tone(n,len*.62,.013,.032,'sine',step*a.echo)
 }
 if(b===15||b===7)return;
 if(orbit&&i===10)tone(ch[3],1.18,.043,.11);
 if(!orbit&&[3,8,14].includes(i))tone(ch[i===3?2:i===8?3:1],.87,.034,.09);
 if(!orbit&&b>1&&b%2===0&&i===6)hiss(music,t,.47,560,.015,1100)
}

const step=30/256,root=[38,38,34,34,41,41,36,36,38,38,34,34,41,41,36,36],notes=[62,69,72,76,74,69,65,67,62,69,72,77,76,72,69,67];
function gain(dest,value){let gn=ac.createGain();gn.gain.value=value;gn.connect(dest);return gn}
const trim=[1,1.14,.768,1.25,1,.813];
function play(dest,t,f,len,amp,type='sine',to=f,attack=.008){
 if(!ac||!dest||!f||len<=0)return; if(dest===music)amp*=trim[motif];
 let o=ac.createOscillator(),e=gain(dest,0);o.type=type;o.frequency.setValueAtTime(f,t);o.frequency.exponentialRampToValueAtTime(to,t+len);
 e.gain.setValueAtTime(0,t);e.gain.linearRampToValueAtTime(amp,t+attack);e.gain.exponentialRampToValueAtTime(.00005,t+len);
 o.connect(e);o.start(t);o.stop(t+len+.02);o.onended=()=>e.disconnect()
}
function hiss(dest,t,d,f,db,endF=f){if(dest===music)db*=trim[motif];let o=ac.createBufferSource(),g=gain(dest,0),fl=ac.createBiquadFilter();o.buffer=noise;o.loop=true;fl.type='bandpass';fl.frequency.setValueAtTime(f,t);fl.frequency.exponentialRampToValueAtTime(endF,t+d);g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(db,t+d*.14);g.gain.exponentialRampToValueAtTime(.0001,t+d);o.connect(fl).connect(g);o.start(t);o.stop(t+d);o.onended=()=>g.disconnect()}

function schedule(){
 if(!ac||!music||paused||!wantsMusic()||orchestraPlaying)return;let now=ac.currentTime;
 if(nextTime<now-.3)nextTime=now+.02;
 while(nextTime<now+.22){
 pickSong(floor(pulse/256));let t=nextTime,b=floor(pulse/16)%16,i=pulse%16,j=pulse%32;
 let hz=n=>440*2**((n-69)/12),bass=root[b];
 if(motif){companion(motif,b,i,t,hz);pulse++;nextTime+=step;continue}
 if(i===0){for(let n of [[53,57,64],[53,57,62],[53,60,67],[52,55,62]][floor(b/2)%4])play(music,t,hz(n),2.16,.033,'triangle',hz(n),.27)}
 if([0,6,10].includes(i)){let f=hz(bass+(i===10?12:0));play(music,t,f,.54,.115,'sine',f*.999);play(music,t,2*f,.29,.019,'triangle')}
 if(i===0||i===8&&b>2){play(music,t,123,.24,.11,'sine',42);hiss(music,t,.041,960,.023)}
 if(b>=2&&b<14&&i%4===2)hiss(music,t,.077,5600,.014);
 if(b>3&&b<15&&(i===4||i===12)){hiss(music,t,.15,1900,.04,4300);play(music,t,222,.12,.036,'sine',132)}
 let phrase=[0,3,6,10,14,18,23,26].indexOf(j);
 if(phrase>=0&&[0,1,4,5,6].includes(floor(b/2))){let n=notes[phrase+(b>=8?8:0)];
 let f=hz(n);play(music,t,f,.60,leadAmplitude,'sine');play(music,t,2*f,.24,.016,'sine');play(music,t+step*3,f,.43,.017);play(music,t+step*6,f,.35,.008)}
 if(b>=4&&b<=13&&i%2===0){let f=hz(bass+[24,31,36,31,24,36,31,36][i/2]);play(music,t,f,.23,.024,'triangle')}
 pulse++;nextTime+=step
 }}

function currentChord(){
 // The sequencer schedules a little ahead of the audible beat.
 const audible=max(0,pulse-Math.ceil(max(0,nextTime-ac.currentTime)/step));
 const bar=floor(audible/16)%16;
 return motif?songs[motif].ch[bar]:'ddbbffccddbbffcc'[bar]
}
function feltWin(bus,t){
 const pitches=({d:[62,65,69],b:[62,65,70],f:[60,65,69],c:[60,64,67],g:[62,67,70],a:[60,64,69]})[currentChord()]||[62,65,69];
 pitches.forEach((m,j)=>{
  const f=440*2**((m-69)/12),when=t+step*j,v=[.048,.039,.052][j];
  play(bus,when,f,j===2?.87:.49,v,'sine',f,.009);
  play(bus,when,f*2.002,.18,v*.19,'sine',f*2,.005);
  play(bus,when,f*3.97,.094,v*.084,'sine',f*3.92,.003);
  play(bus,when+step*1.5,f,.51,v*.078,'sine',f,.016)
 })
}

function glide(bus,level,tau=.016) {
 if(!bus)return;
 const t=ac.currentTime;
 bus.gain.cancelScheduledValues(t);
 bus.gain.setTargetAtTime(level,t,tau)
}
function retire(bus){
 if(!bus)return;
 glide(bus,0,.005);
 setTimeout(()=>bus.disconnect(),55)
}
function stopMusic(){
 clearInterval(scheduler);scheduler=null;
 retire(music);music=null;
 if(orchestraPlaying){
  const {src,out}=orchestraPlaying;
  orchestraPlaying=null;retire(out);
  try{src.stop(ac.currentTime+.045)}catch{}
 }
}
function getOrchestra(){
 if(decoding||orchestraBuffer||!ac.decodeAudioData)return;
 decoding=true;
 const bytes=Uint8Array.from(atob(samples.orchestra),c=>c.charCodeAt(0));
 ac.decodeAudioData(bytes.buffer,b=>{orchestraBuffer=b;decoding=false;
  if(opt.track==='Orchestra'&&wantsMusic()&&!paused){stopMusic();sync()}
 },()=>{decoding=false});
}
function sync(){
 if(!unlocked||!ac||ac.state!=='running')return;
 if(paused)return;
 glide(main,opt.sound?1:0,.009);
 glide(musicBus,wantsMusic()?level(opt.musicVolume,75):0);
 glide(fxBus,audible()?level(opt.fxVolume,80):0);
 if(!audible())stop();
 if(!wantsMusic()){stopMusic();return}
 if(opt.track==='Orchestra'){
  if(!orchestraBuffer)getOrchestra();
  if(orchestraPlaying)return;
  if(orchestraBuffer){
   const src=ac.createBufferSource(),out=gain(musicBus,0);
   src.buffer=orchestraBuffer;src.loop=true;src.connect(out);
   orchestraPlaying={src,out};glide(out,.73,.033);src.start();return
  }
 }
 if(scheduler!=null)return;
 music=gain(musicBus,scoreGain);
 nextTime=ac.currentTime+.025;schedule();scheduler=setInterval(schedule,40);
}
function unlock(primed){
 unlocked=true;
 if(paused||!opt.sound)return;
 if(!ac||ac.state==='closed'){
  const Context=globalThis.AudioContext||globalThis.webkitAudioContext;
  if(!Context)return;
  try{
   ac=primed&&primed.state!=='closed'?primed:new Context();
   ac.onstatechange=()=>{
    if(ac.state==='running'&&!paused)sync();
    if(typeof window!=='undefined')window.dispatchEvent(new Event('wib-audio-state'));
   };
   // Soft ceiling catches simultaneous peaks. Nominal level is unaltered up to -4.4 dB.
   let dest=ac.destination;
   if(ac.createWaveShaper){
    const sh=ac.createWaveShaper(),curve=new Float32Array(4097);
    for(let i=0;i<curve.length;i++){
     const x=i/2048-1,v=Math.abs(x);
     curve[i]=Math.sign(x)*(v<=.60?v:.60+.30*Math.tanh((v-.60)/.30))
    }
    sh.curve=curve;sh.connect(dest);dest=sh
   }
   main=gain(dest,0);
   musicBus=gain(main,0);fxBus=gain(main,0);
   noise=ac.createBuffer(1,ac.sampleRate,ac.sampleRate);
   const raw=noise.getChannelData(0);
   for(let i=0;i<raw.length;i++)raw[i]=random()*2-1;
   scheduler=null
  }catch{ac=null;return}
 }
 if(ac.state!=='running')try{ac.resume()?.catch(()=>{})}catch{}
 sync()
}
function configure(s={}){
 const old=opt.track;
 for(const k of Object.keys(opt))if(s[k]!==undefined)opt[k]=s[k];
 if(!tracks.includes(opt.track))opt.track=tracks[0];
 if(old!==opt.track){
  stopMusic();songNo=-1;pulse=0;motif=0;
 }
 if(opt.sound&&unlocked)unlock();else sync()
}
function next(){
 if(opt.track!==tracks[0])return;
 const n=floor(pulse/256);
 pulse=256*(n+(n%3===0?2:1));stopMusic();sync()
}
function pause(){
 if(paused)return;
 paused=true;
 clearInterval(scheduler);scheduler=null;
 if(!ac)return;
 main.gain.cancelScheduledValues(ac.currentTime);main.gain.setValueAtTime(0,ac.currentTime);
 try{ac.suspend()?.catch(()=>{})}catch{}
}
function resume(){
 if(!paused)return;
 paused=false;
 if(ac&&music){music.disconnect();music=null}
 if(unlocked)unlock()
}
function miss(dest){
 if(!missBuffer){
  const bytes=atob(samples.miss),n=bytes.length/4;
  missBuffer=ac.createBuffer(2,n,32000);
  for(let j=0;j<2;j++){
   const out=missBuffer.getChannelData(j);
   for(let i=0,k=2*j;i<n;i++,k+=4)out[i]=((bytes.charCodeAt(k)|bytes.charCodeAt(k+1)<<8)<<16>>16)/32768
  }
 }
 const src=ac.createBufferSource();src.buffer=missBuffer;src.connect(dest);src.start(ac.currentTime+.006);
 src.onended=()=>src.disconnect()
}
function verdict(correct,tough=false){
 if(!audible())return;
 retire(feedback);
 feedback=gain(fxBus,correct?5.7:.415);
 if(correct)feltWin(feedback,ac.currentTime+.008);
 else miss(feedback)
}
function tick(){
 if(!audible()||!opt.ticks)return;
 const t=ac.currentTime+.004;
 play(fxBus,t,1040,.052,.088,'sine',810,.0018);
 play(fxBus,t,530,.06,.058,'sine',450,.003)
}
// Legacy reveal hooks are silent. Keep old screens compatible while they roll over.
function begin(){}
function frame(){}
function end(){}

// C and D, decoded from the approved two-second MP3 cuts into signed 16-bit
// mono PCM at 32 kHz. Keep the payload local so a first win needs no network
// fetch or async decoder. Dev previews do not consume the next celebration.
let samples;
function install(bank){
 // Validate each payload before making a partial download playable.
 const expected={"orchestra": 337404, "miss": 80216, "C": 170668, "D": 170668};
 for(const k of Object.keys(expected)){
  if(typeof bank[k]!=='string'||bank[k].length!==expected[k])throw Error('Incomplete sound bank');
  atob(bank[k]);
 }
 samples=bank;
}
const clapBuffers={};
let nextClap='C',activeClap;
function applauseBuffer(id){
 if(clapBuffers[id])return clapBuffers[id];
 const bytes=atob(samples[id]),n=bytes.length/2;
 const buf=ac.createBuffer(1,n,32000),out=buf.getChannelData(0);
 for(let i=0,j=0;i<n;i++,j+=2){
  const sample=bytes.charCodeAt(j)|(bytes.charCodeAt(j+1)<<8);
  out[i]=((sample<<16)>>16)/32768
 }
 return clapBuffers[id]=buf
}
function stopClap(){
 const item=activeClap;
 if(!item)return;
 activeClap=null;
 retire(item.bus);
 try{item.src.stop(ac.currentTime+.024)}catch{}
}
function playClap(id){
 if(!audible()||!opt.cheer)return;
 const buffer=applauseBuffer(id);
 const replacing=!!activeClap;
 stopClap();
 // -21.4 LUFS + (-11.8 dB) = -33.2 LUFS, matching the old three-second
 // reveal at default settings. The Effects bus handles all user adjustments.
 const src=ac.createBufferSource(),bus=gain(fxBus,10**(-11.8/20));
 src.buffer=buffer;src.connect(bus);
 const item=activeClap={src,bus};
 src.onended=()=>{
  src.disconnect();bus.disconnect();
  if(activeClap===item)activeClap=null
 };
 src.start(ac.currentTime+(replacing?.025:.006))
}
function celebrate(final=false){
 if(!audible()||!opt.cheer)return;
 const id=final?'D':nextClap;
 playClap(id);
 nextClap=id==='C'?'D':'C'
}
function stop(){
 retire(feedback);feedback=null;stopClap()
}
function preview(type='win'){
 unlock();
 if(['notes','scale','drop'].includes(type))return;
 if(type==='C'||type==='D'){playClap(type);return}
 if(type==='cheer'||type==='applause'||type==='tough'){playClap(nextClap);return}
 stop();
 if(type==='music'||!audible())return;
 if(type==='tick')tick();
 else verdict(!['miss','wrong','lose','loss'].includes(type))
}
return {tracks,install,get state(){return ac?.state||'idle'},configure,unlock,pause,resume,verdict,begin,frame,end,stop,tick,celebrate,preview,next,
 get track(){return orchestraPlaying?'Orchestra':songNames[motif]}
}
})();
