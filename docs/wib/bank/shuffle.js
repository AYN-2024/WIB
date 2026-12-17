// The shuffle is compiled separately from the campaign. All pairs share the same renderer.
export function createDeck(data, read, write, random=Math.random) {
  const {records,decks}=data;
  const key=n=>'W'+String(n).padStart(5,'0');
  const ids=Object.keys(records).map(Number), size=ids.length/2;
  if(!size || !Number.isInteger(size) || !decks.length)throw Error('Incomplete pack');
  for(const deck of decks){
    const seen=new Set();
    for(const [a,b,t] of deck){
      const x=records[a],y=records[b];
      if(!x||!y||!(x[2]>0&&y[2]>0)||x[2]===y[2]||!(x[8]||y[8])||t<0||t>3)throw Error('Invalid comparison');
      const [s,l]=x[2]<y[2]?[x,y]:[y,x];
      if((s[7]??s[2])>=(l[6]??l[2]))throw Error('Overlapping measurements');
      for(const n of [a,b]){
        if(seen.has(n)||!({A:4,B:2,C:1}[records[n][5]]>t))throw Error('Repeated or ineligible object');
        seen.add(n);
      }
    }
    if(seen.size!==ids.length)throw Error('Incomplete pass');
  }
  const list=n=>Array.from({length:n},(_,i)=>i);
  let state=read();
  if(state?.legacy)state=migrate(data,state);
  if(!validFree(state,decks[state?.mix]))state={mix:0,free:list(size),cycle:1};
  let deck=decks[state.mix];
  if(state.patches?.length){
    deck=deck.slice();
    for(const [i,a,b,t] of state.patches)deck[i]=[a,b,t];
  }
  function peek(level,repeatTier) {
    if(!state.free.length){
      const previous=state.mix, mix=decks.length===1?0:(previous+1+Math.floor(random()*(decks.length-1)))%decks.length;
      state={mix,free:list(size),cycle:state.cycle+1};
      deck=decks[mix];
    }
    const goal=repeatTier??decks[state.mix][level%size][2],check=level%5===4;
    // Keep checkpoint rows for checkpoints, even after retries. Looking
    // ahead to warm an image must never spend a question.
    let index=state.free.find(i=>i===level&&deck[i][2]===goal);
    if(index==null)index=state.free.find(i=>(i%5===4)===check&&deck[i][2]===goal);
    if(index==null)index=state.free.find(i=>deck[i][2]===goal);
    if(index==null){
      for(const t of [1,0,2,3]){
        index=state.free.find(i=>deck[i][2]===t);
        if(index!=null)break;
      }
    }
    const [a,b,tier]=deck[index];const pair=[key(a),key(b)];
    if(random()<.5)pair.reverse();
    return {index,tier,pair,mix:state.mix,cycle:state.cycle};
  }
  function spend(draw){
    const pos=state.free.indexOf(draw.index);
    if(pos<0||draw.cycle!==state.cycle||draw.mix!==state.mix)throw Error('Stale draw');
    state.free.splice(pos,1);write(state);
  }
  function install(catalog,images,metrics,format){
    for(const id of ids){
      const [name,measure,mm,example,source,grade,low,high,familiar,asset,from,span,rotation,w,h,bytes]=records[id];
      if(!(from>=0&&span>0&&from+span<=1.00001&&w>0&&h>0&&[0,-90,90].includes(rotation)))throw Error('Invalid endpoints '+id);
      const k=key(id);
      catalog.O[k]={id:k,name,measure,mm,example,source,grade,low,high,familiar,axis:1,
        unit:id===189?'100,000 ly':format(mm)};
      images[k]={src:'bank/'+asset,w,h,rotation,bytes};metrics[k]={from,span};
    }
  }
  const sample=decks[0].map(([a,b])=>[key(a),key(b)]);
  return {install,peek,spend,sample,ids:ids.map(key),get remaining(){return state.free.length},get unseen(){return state.free.length*2},get cycle(){return state.cycle}};
}

// v1 saved free row numbers in the old 454-object mix. First recover the IDs
// that were actually shown, then keep the intact comparisons in the new ramp.
// This runs just once. Only the repaired rows travel with the temporary pass.
function migrate({records,decks,legacy},saved) {
  const old=legacy?.[saved.mix];
  if(!validFree(saved,old))return null;
  const free=new Set(saved.free),seen=new Set();
  old.forEach(([a,b],i)=>{
    if(!free.has(i))for(const id of [a,b])if(records[id])seen.add(id);
  });
  // Retiring measured objects can leave an odd count. The extra metre stick
  // is optional for this pass only, so every remaining question has two new IDs.
  if(seen.size%2)seen.add(0);
  const mix=saved.mix%decks.length,original=decks[mix],loose=[];
  const rows=original.map((row,i)=>{
    const [a,b]=row;
    if(!seen.has(a)&&!seen.has(b))return row;
    if(seen.has(a)!==seen.has(b))loose.push([i,seen.has(a)?b:a]);
    return null;
  });
  const mm=id=>records[id][2];
  // Consume the most constrained sizes first. Swapping a partner with
  // another row repairs a stranded object without drawing anything twice.
  loose.sort((a,b)=>mm(a[1])-mm(b[1]));
  while(loose.length){
    const [i,a]=loose.pop();
    let best=Infinity,pick=0;
    for(let j=0;j<loose.length;j++){
      const cost=pairCost(records,a,loose[j][1]);
      if(cost<best){best=cost;pick=j}
    }
    const [,b]=loose.splice(pick,1)[0];
    let partner=b,swap=-1,other;
    if(best>=100){
      for(let k=rows.length-1;k>=0;k--){
        if(!rows[k])continue;
        const [u,v]=rows[k],prior=pairCost(records,u,v);
        for(const x of [u,v]){
          const y=x===u?v:u;
          const cost=pairCost(records,a,x)+pairCost(records,b,y)-prior+(k%5===4?20:5);
          if(cost<best){best=cost;partner=x;swap=k;other=y}
        }
      }
    }
    if(!Number.isFinite(best))throw Error('No eligible migration pair');
    rows[i]=[a,partner,tier(mm(a),mm(partner))];
    if(swap>=0)rows[swap]=[b,other,tier(mm(b),mm(other))];
  }
  const state={mix,cycle:saved.cycle,free:[],patches:[]};
  rows.forEach((row,i)=>{
    if(row)state.free.push(i);
    if(row&&row!==original[i])state.patches.push([i,...row]);
  });
  return state;
}

function validFree(state,deck){
  return Array.isArray(deck)&&Number.isInteger(state.mix)&&Number.isInteger(state.cycle)&&state.cycle>0&&
    Array.isArray(state.free)&&state.free.every(i=>Number.isInteger(i)&&deck[i])&&new Set(state.free).size===state.free.length;
}

function tier(a,b){
  const r=Math.max(a,b)/Math.min(a,b);
  return r>=4?0:r>=1.35?1:r>=1.1?2:3;
}

// Never allow a tie, an overlapping range or a comparison above the
// evidence ceiling. Late v1 saves can have fewer familiar IDs than pairs.
function pairCost(records,a,b){
  const x=records[a],y=records[b],s=x[2]<y[2]?x:y,l=s===x?y:x;
  const gap=(l[6]??l[2])/(s[7]??s[2]),ratio=l[2]/s[2];
  if(gap<=1||ratio<=1)return Infinity;
  if(x[5]==='C'||y[5]==='C'){if(ratio<4||gap<3)return Infinity}
  else if(ratio<1.35&&(x[5]!=='A'||y[5]!=='A'))return Infinity;
  return (ratio>3000&&a!==189&&b!==189?1e6:0)+(!x[8]&&!y[8]?1000:0)+
    (x[8]&&y[8]?10:0)+Math.min(9,Math.log2(ratio));
}
