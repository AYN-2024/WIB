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
  if(!state||!decks[state.mix]||!Array.isArray(state.free)||state.free.some(i=>!decks[state.mix][i])||
     new Set(state.free).size!==state.free.length)state={mix:0,free:list(size),cycle:1};
  function peek(level,repeatTier) {
    if(!state.free.length){
      const previous=state.mix, mix=decks.length===1?0:(previous+1+Math.floor(random()*(decks.length-1)))%decks.length;
      state={mix,free:list(size),cycle:state.cycle+1};
    }
    const deck=decks[state.mix];
    const goal=repeatTier??deck[level%size][2];
    // Spend a fresh question at the requested difficulty first, without burning a prefetch.
    let index=state.free[0];
    if(index!==0 && deck[index][2]!==goal){
      for(const t of [goal,...[1,0,2,3].filter(t=>t!==goal)]){
        const candidate=state.free.find(n=>deck[n][2]===t);
        if(candidate!=null){index=candidate;break}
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
      const [name,measure,mm,example,source,grade,low,high,familiar,asset,from,span,rotation,w,h]=records[id];
      if(!(from>=0&&span>0&&from+span<=1.00001&&w>0&&h>0&&[0,-90,90].includes(rotation)))throw Error('Invalid endpoints '+id);
      const k=key(id);
      catalog.O[k]={id:k,name,measure,mm,example,source,grade,low,high,familiar,axis:1,
        unit:id===189?'100,000 ly':format(mm)};
      images[k]={src:'bank/'+asset,w,h,rotation};metrics[k]={from,span};
    }
  }
  const sample=decks[0].map(([a,b])=>[key(a),key(b)]);
  return {install,peek,spend,sample,ids:ids.map(key),get remaining(){return state.free.length},get cycle(){return state.cycle}};
}
