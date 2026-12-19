// WS01 A01 trial settings. No question order or winners are stored in the catalogue.
(function (root) {
'use strict';
const rules = {revision:'A01-0.2', tiers:'OONONNHONN', ms:7000, stakes:{O:2,N:2,H:5,E:5},
  timeout:-1, change:-1, motion:3000, fade:200, fallback:true};
const id = s => typeof s==='string' && /^[a-zA-Z0-9_-]+$/.test(s);
const valid = x => x && id(x.parent) && id(x.feature) && id(x.revision) && id(x.artRevision)
  && typeof x.name==='string' && x.name.trim() && typeof x.span==='string' && x.span.trim()
  && /^[A-Za-z0-9_-]+\.(svg|webp|png)$/.test(x.art) && typeof x.familiar==='boolean'
  && ['A','B','C'].includes(x.grade) && [x.lo,x.mm,x.hi,x.top,x.bottom].every(Number.isFinite)
  && x.lo>0 && x.lo<=x.mm && x.mm<=x.hi && (x.lo<x.hi || x.exact===true)
  && x.top>=0 && x.bottom<=1 && x.top<x.bottom && x.vertical===true
  && ['measurement','endpoints','identity','rights','visual','owner'].every(k=>x.checks && x.checks[k]===true);
const key=x=>[x.parent,x.feature,x.revision,x.artRevision].join('/');
function tier(a,b){
  if(!valid(a)||!valid(b)||a.parent===b.parent||!(a.familiar||b.familiar)) return null;
  const [s,l]=a.mm<b.mm?[a,b]:[b,a];
  if(s.hi>=l.lo) return null;
  const ratio=l.mm/s.mm;
  const t=ratio>=4?'O':ratio>=1.35?'N':ratio>=1.1?'H':'E';
  if([s,l].some(x=>x.grade==='C' && (t!=='O'||l.lo<3*s.hi)))return null;
  if((t==='H'||t==='E') && (s.grade!=='A'||l.grade!=='A'))return null;
  return t;
}
function pool(pack){
  if(!pack||!id(pack.revision)||!Array.isArray(pack.records)||!Array.isArray(pack.edges)) throw Error('Missing catalogue');
  const map=new Map(pack.records.map(x=>[key(x),x]));
  if(map.size!==pack.records.length||!pack.records.every(valid))throw Error('Invalid measurement');
  const edges=[], seen=new Set();
  for(const e of pack.edges){
    const a=map.get(e.a), b=map.get(e.b), t=tier(a,b);
    const hash=[e.a,e.b].sort().join('|');
    if(!t || seen.has(hash) || e.approved!==true || e.artChecked!==true || e.catalogue!==pack.revision)
      throw Error('Uncleared comparison');
    seen.add(hash); edges.push({a,b,t});
  }
  return edges;
}
function random(seed){
  let n=seed>>>0;
  return ()=>((n=(Math.imul(n,1664525)+1013904223)>>>0)/4294967296);
}
function plan(edges, sequence, used, seed, avoid, fallback=rules.fallback){
  const rng=random(seed), taken=new Set(used), picks=[];
  let budget=50000;
  const candidates=edges.filter(e=>!taken.has(e.a.parent)&&!taken.has(e.b.parent));
  for(let j=candidates.length-1;j>0;j--){
    const k=Math.floor(rng()*(j+1));
    [candidates[j],candidates[k]]=[candidates[k],candidates[j]];
  }
  const opening=e=>[e.a.parent,e.b.parent].sort().join('|');
  const dead=new Set();
  function solve(i,relax){
    if(i===sequence.length)return true;
    if(--budget<0)return false;
    const memo=i+':'+Array.from(taken).sort().join(',');
    if(dead.has(memo))return false;
    const target=sequence[i], allowed=relax?'EHNO'.slice('EHNO'.indexOf(target)):target;
    for(const t of allowed)for(const e of candidates){
      if(t!==e.t||taken.has(e.a.parent)||taken.has(e.b.parent)||(!i&&avoid===opening(e)))continue;
      const pair=rng()<.5?[e.a,e.b]:[e.b,e.a];
      taken.add(e.a.parent);taken.add(e.b.parent);
      picks.push({pair:pair.map(key),requested:target,t,win:Number(pair[1].mm>pair[0].mm)});
      if(solve(i+1,relax))return true;
      picks.pop();taken.delete(e.a.parent);taken.delete(e.b.parent);
      if(budget<0)return false;
    }
    dead.add(memo);return false;
  }
  if(solve(0,false))return picks;
  if(fallback){dead.clear();budget=50000;if(solve(0,true))return picks}
  return null;
}
function run(pack,seed,avoid='',cfg=rules){
  const edges=pool(pack), seq=cfg.tiers;
  if(!/^[ONHE]+$/.test(seq))throw Error('Missing tiers');
  const path=plan(edges,seq,[],seed,avoid,cfg.fallback) ||
    (avoid && plan(edges,seq,[],seed,null,cfg.fallback));
  if(!path)throw Error('No complete run');
  return {revision:pack.revision,rules:cfg.revision,seed,path,ledger:[],i:0,score:0,left:cfg.ms,phase:'ask'};
}
function resolve(s,pick,left,canChange=true,cfg=rules){
  if(s.phase!=='ask')return false;
  const row=s.path[s.i];
  if(left<=0)pick='timeout';
  if(pick==='change'){
    if(!canChange||s.i+1>=s.path.length)return false;
  }else if(![0,1,'timeout'].includes(pick))return false;
  const delta=pick==='timeout'?cfg.timeout:pick==='change'?cfg.change:(pick===row.win?1:-1)*cfg.stakes[row.t];
  s.score+=delta;s.left=Math.max(0,left);
  s.ledger.push({...row,pick,delta,score:s.score});
  s.phase=pick==='timeout'?'timeout':pick==='change'?'changed':'move';
  return true;
}
const api={rules,tier,pool,key,plan,run,resolve};
if(typeof module!=='undefined')module.exports=api;else root.WIB=api;
})(this);
