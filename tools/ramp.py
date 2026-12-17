"""Regenerate Shuffle from the published measurements and editorial metadata.

Each ramp-input.json row contains the batch, topic, family and shortest visible
art dimension divided by the marked span. Run with NumPy and SciPy installed.
By default check all twelve shipped decks. Use --write only when preparing a
new version of the deck. Saved row indices must be migrated when decks change.
"""
import json, math, random, itertools, collections, sys
from pathlib import Path
import numpy as np
from scipy.optimize import milp, Bounds, LinearConstraint, linear_sum_assignment
from scipy.sparse import csc_matrix
base=Path(__file__).resolve().parent
bank=base.parent/'docs/wib/bank/index.json'
data=json.loads(bank.read_text())
d={int(i):r for i,r in data['records'].items()}
info={int(i):r for i,r in json.loads((base/'ramp-input.json').read_text()).items()}
groups={n:v[2] for n,v in info.items()}
assert set(d)==set(info)
batch={n:v[0] for n,v in info.items()}
cat={n:v[1] for n,v in info.items()}
m={n:r[2] for n,r in d.items()}
fam={n:r[8] for n,r in d.items()}
grade={n:r[5] for n,r in d.items()}
cap={n:{'A':3,'B':1,'C':0}[v] for n,v in grade.items()}
lo={n:r[6] or r[2] for n,r in d.items()}
hi={n:r[7] or r[2] for n,r in d.items()}
size=len(d)//2
assert size*2==len(d) and all(0<lo[n]<=m[n]<=hi[n] for n in d)
def key(a,b):return (a,b) if a<b else (b,a)
def ratio(a,b):return max(m[a]/m[b],m[b]/m[a])
def level(r):return 0 if r>=4 else 1 if r>=1.35 else 2 if r>=1.1 else 3
def tier(p):return level(ratio(*p))
family=[
 (0,1272,423,235,432),(27,172,547,1228,1811,1876,2509,3836,8598),
 (194,571),(109,487),(98,469),(186,527),(404,513,137),(30,377),(526,104),(65,562),
 (169,440),(56,330),(15,43,68,458),(320,309),(315,126),(238,239),(18,17),(91,481),
 (265,303),(106,298),(232,253,274),(53,42),(380,655),(314,334),(54,398),(310,300),
 (44,217),(177,486),(1716,7991),(219,1276,1925,2004,4016),(672,178,209,34),
 (1664,4105),(769,2897,2037,1188),(599,5598,4625),(1966,1619,2313,2595,5801),
 (221,248,84),(5174,4911,7511,7681,4075),(438,132,286),(783,1931),
 (63,117),(204,2520),(378,7205),(756,245,5075),(839,7100)]
near={n:set(g) for g in family for n in g}
# Mirror the question painter in a 360 by 350 plot. Check actual ink bounds,
# not the whole viewBox: several skinny objects have large transparent gutters.
assert all(not row[12] for row in d.values())
aspect={n:v[13]/v[14]/v[11] for n,v in d.items()}
extra={n:v[10]/v[11] for n,v in d.items()}
foot={n:max(0,(1-v[10]-v[11])/v[11]) for n,v in d.items()}
ink={n:v[3] for n,v in info.items()}
def extent(a,b,H=350):
 height=min(H*.55,192/max(aspect[a],aspect[b]),275/(aspect[a]+aspect[b]),
            (H-118)/(1+max(extra[a],extra[b])+max(foot[a],foot[b])))
 return height*min(ink[a],ink[b])
def valid(a,b):
 if a==b or not (fam[a] or fam[b]) or b in near.get(a,()):return False
 if m[a]>m[b]:a,b=b,a
 r=m[b]/m[a]
 if hi[a]>=lo[b] or (r>3000 and b!=189):return False
 if r>=4 and (cap[a]==0 or cap[b]==0) and lo[b]<3*hi[a]:return False
 return level(r)<=min(cap[a],cap[b]) and extent(a,b)>=3.2

# Hand-picked openings. Each first screen works at a glance. Each fifth is a real question.
first=[
 [(7179,39),(15,16),(26,104),(6060,1013),(4139,256),
  (32,63),(5801,3006),(8641,8884),(76,123),(6561,43)],
 [(32,63),(7179,39),(717,1145),(1013,6060),(104,3265),
  (1985,3485),(325,294),(8641,8884),(206,670),(304,99)],
 [(27,28),(16,31),(4139,256),(7179,39),(6561,43),
  (3237,1670),(104,3265),(34,32),(8641,7217),(1740,15)],
 [(7179,39),(15,16),(325,294),(8641,8884),(256,317),
  (6060,1013),(864,6717),(32,34),(76,123),(304,99)],
]
# Thematic and surprising comparisons to interleave throughout later passes.
ideas={
 (13,8271),(15,1740),(15,2625),(15,6561),(16,30),(16,31),(22,145),(23,24),
 (23,668),(23,1174),(24,80),(24,2122),(25,1353),(25,1505),(25,2020),(25,5333),
 (25,6084),(25,6486),(27,28),(30,319),(31,66),(32,63),(34,674),(34,757),
 (37,208),(37,1510),(39,127),(39,7179),(41,193),(43,1157),(43,6561),(50,198),
 (52,383),(52,7473),(55,560),(55,6783),(60,81),(60,280),(63,123),(66,319),
 (67,92),(77,111),(85,640),(99,304),(99,319),(104,317),(104,1053),(109,1740),
 (110,2041),(145,2683),(155,1610),(162,2270),(162,6224),(175,611),(178,787),(199,1157),
 (207,256),(207,294),(208,717),(209,729),(237,703),(251,256),(251,294),(251,885),
 (256,317),(256,694),(256,4139),(267,928),(280,404),(288,1985),(294,301),(294,325),
 (299,2773),(304,404),(304,1360),(308,316),(315,3486),(319,2905),(321,9069),(383,2505),
 (404,6047),(415,1716),(465,1353),(473,3265),(540,640),(700,734),(717,1145),(732,1225),
 (732,2085),(798,1896),(815,1792),(915,989),(925,5801),(947,1237),(954,1985),(971,2722),
 (1014,1797),(1055,4595),(1064,1306),(1081,1971),(1095,5786),(1145,2101),(1282,7902),(1291,3460),
 (1362,2270),(1362,2665),(1402,4139),(1505,3803),(1582,3336),(1740,5006),(1770,6783),(1966,3449),
 (1985,3485),(2085,8641),(2231,3097),(3006,5801),(3014,7930),(3161,4233),(3449,4266),(4083,4120),
 (5801,8641),(7217,8641),(8641,8884),
}
ideas={p for p in ideas if valid(*p)}
# Exact spans are scarce. Use a constrained matching to protect the rare close calls.
aa=[n for n in sorted(d) if cap[n]==3 and n!=0]
edges=[(a,b) for a,b in itertools.combinations(aa,2) if valid(a,b) and tier((a,b))>=2 and ratio(a,b)>1.004]
def rare(pool,rng,k,used):
 pairs=[p for p in edges if set(p)<=pool]
 A=[[i in p for p in pairs] for i in aa]+[[tier(p)==3 for p in pairs],[all(fam[n] for n in p) for p in pairs]]
 b=[1]*len(aa)+[4+k%2,10]
 obj=[-100 + .75*used[p] + rng.random()*2 + .4*(cat[p[0]]==cat[p[1]]) + (0.5 if tier(p)==3 else 0) for p in pairs]
 opt=milp(c=obj,integrality=1,bounds=Bounds(0,1),constraints=LinearConstraint(csc_matrix(A),[0]*len(aa)+[4,0],b))
 assert opt.success,opt
 return [p for p,x in zip(pairs,opt.x) if x>.5]

# Remaining discoveries each get a familiar benchmark. Restrict the four cross-
# scale moon reveals to large, easily identified features on Earth.
large={87,734,133,522}
D=sorted(n for n in d if not fam[n])
F=sorted(n for n in d if fam[n])
cost=np.full((len(D),len(F)),1e5)
di={n:i for i,n in enumerate(D)}
fi={n:i for i,n in enumerate(F)}
for i,a in enumerate(D):
 for j,b in enumerate(F):
  if not valid(a,b):continue
  r=ratio(a,b)
  if level(r)>=2:continue
  if m[a]>1e8 and m[b]<=1e8 and b not in large:continue
  if m[b]>1e8 and m[a]<=1e8:continue
  score=.45*(cat[a]==cat[b])+.55*(groups[a]==groups[b])
  if r>4:score+=.42+.40*math.log(r/4)+.7*math.log(max(1,r/50))
  if cap[a]==0 and cap[b]==0:score+=.06
  if r<4:score+=.1*abs(math.log(r/2))
  if key(a,b) in ideas:score-=.8
  cost[i,j]=score
def pair(k,used):
 rng=random.Random(10343+775*k)
 nr=np.random.default_rng(1974324+k)
 pool=set(d);fixed={};loose=[]
 def take(a,b):
  assert a in pool and b in pool and valid(a,b),(a,b,d[a][0],d[b][0],ratio(a,b),k)
  pool.remove(a);pool.remove(b)
  return key(a,b)
 ops=first[k%len(first)].copy()
 if k>=4:
  if k%3:ops[0],ops[5]=ops[5],ops[0]
  if (k//2)%2:ops[4],ops[9]=ops[9],ops[4]
  if k%2:ops[2],ops[8]=ops[8],ops[2]
 for n,p in enumerate(ops,1):fixed[n]=take(*p)
 # A single metre stick makes a memorable benchmark in the later game.
 fixed[rng.choice(range(395,581,5))]=take(0,[6717,1682,580,655,1237,1015,2231,4139,1892,6341,1623,6104][k])
 rarepairs=rare(pool,rng,k,used)
 for p in rarepairs:loose.append(take(*p))
 # Fill the exact surplus of familiar-familiar pairs, conserving anchors for discoveries.
 excess=sum(fam[n] for n in pool)-len(pool)//2
 choices=sorted(ideas)
 rng.shuffle(choices);choices.sort(key=lambda p:used[p]+rng.random()*1.8)
 for a,b in choices:
  if a not in pool or b not in pool or a in large or b in large:continue
  if fam[a] and fam[b]:
   if not excess:continue
   excess-=1
  elif rng.random()>.5:continue
  loose.append(take(a,b))
 if excess:
  anchors=[n for n in sorted(pool) if fam[n] and n not in large and 40<=m[n]<18000]
  trials=sorted((a,b) for a,b in itertools.combinations(anchors,2) if valid(a,b) and cat[a]!=cat[b] and 1.35<=ratio(a,b)<=2)
  rng.shuffle(trials)
  for a,b in trials:
   if a not in pool or b not in pool:continue
   loose.append(take(a,b));excess-=1
   if excess==0:break
 assert excess==0,excess
 ii=[di[n] for n in sorted(pool) if not fam[n]]
 jj=[fi[n] for n in sorted(pool) if fam[n]]
 assert len(ii)==len(jj)
 sub=cost[np.ix_(ii,jj)]+nr.random((len(ii),len(jj)))*1.45
 rows,cols=linear_sum_assignment(sub)
 for i,j in zip(rows,cols):
  a,b=D[ii[i]],F[jj[j]]
  if sub[i,j]>1e4:raise ValueError(('impossible',a,b,d[a][0],d[b][0]))
  loose.append(take(a,b))
  cost[ii[i],jj[j]]+=2
 assert not pool
 return fixed,loose

def arrange(k,fixed,loose):
 rng=random.Random(11057+3852*k)
 gen=np.random.default_rng(7332+k)
 groups_by_tier=[[p for p in loose if tier(p)==t] for t in range(4)]
 slots={j:tier(p) for j,p in fixed.items()}
 # Exact comparisons get a little more frequent toward the end.
 tough=len(groups_by_tier[2])
 slots[size]=2
 checkpoints=[j for j in range(20,size,5) if j not in slots]
 chunks=np.array_split(checkpoints,tough-1)
 for chunk in chunks:slots[int(rng.choice(chunk))]=2
 # Bonus questions appear in the middle of a five-level block.
 for chunk in np.array_split(list(range(63,size-20,5)),len(groups_by_tier[3])):
  slots[int(rng.choice(chunk))+rng.randrange(2)]=3
 # Each recovery is obvious. Pick extra obvious slots independently in each
 # five, weighted toward earlier play. Preserve one regular question per group.
 candidates=[]
 for j in range(11,size,5):
  slots[j]=0
  if j+4<=size:slots.setdefault(j+4,1)
  opts=[i for i in (j+1,j+2,j+3) if i<=size and i not in slots]
  rng.shuffle(opts)
  for order,i in enumerate(opts[:min(2,len(opts)-1)]):
   candidates.append((rng.random()+1.15*(1-i/size)-.58*order,i))
 need=len(groups_by_tier[0])-sum(1 for j,t in slots.items() if j not in fixed and t==0)
 for _,i in sorted(candidates,reverse=True)[:need]:slots[i]=0
 for i in range(1,size+1):slots.setdefault(i,1)
 # Within each tier, soft targets move toward closer measurements over time.
 # Use a global assignment to avoid a tail full of leftover pairs.
 positions=dict(fixed)
 for t,pairs in enumerate(groups_by_tier):
  ids=[j for j in range(1,size+1) if j not in fixed and slots[j]==t]
  assert len(ids)==len(pairs)
  want=[]
  for j in ids:
   x=j/size
   if t==0:w=math.exp(rng.uniform(math.log(7-3*x),math.log(33-15*x)))
   elif t==1:w=rng.uniform(1.46-.1*x,1.95-.4*x) if j%5==0 else rng.uniform(2.4-1.03*x,3.89-.89*x)
   elif t==2:w=rng.uniform(1.21-.09*x,1.35-.07*x)
   else:w=rng.uniform(1.04,1.1)
   want.append(w)
  anchors=set()
  for j in range(10,size-5,10):
   choices=[i for i in ids if j<i<=j+10]
   if choices and rng.random()<.48:anchors.add(rng.choice(choices))
  r=np.array([ratio(*p) for p in pairs])
  err=np.abs(np.log(np.array(want)[:,None]/r[None,:]))
  costs=err*np.array([(3.4 if j%5==0 and t==1 else 1) for j in ids])[:,None]+gen.random(err.shape)*[.65,.48,.2,.06][t]
  featured=np.array([1 if p in ideas else 0 for p in pairs])
  costs-=np.array([.7 if j in anchors else 0 for j in ids])[:,None]*featured
  both=np.array([fam[a] and fam[b] for a,b in pairs])
  costs-=np.array([.64 if j<26 or j==size else .12 if j%5==0 else 0 for j in ids])[:,None]*both
  row,col=linear_sum_assignment(costs)
  for i,c in zip(row,col):positions[ids[i]]=pairs[c]
 # Refine order without changing the rhythm. Keep lookalikes, repeated topics
 # and high-magnification discoveries separated.
 cats={p:set(cat[a] for a in p) for p in positions.values()}
 names={p:set(groups[a] for a in p) for p in positions.values()}
 related={p:near.get(p[0],set())|near.get(p[1],set()) for p in positions.values()}
 broad={p:ratio(*p)>30 for p in positions.values()}
 cosmos={p:max(m[n] for n in p)>1e8 for p in positions.values()}
 def score(j):
  p=positions[j]; s=0
  for k2 in range(max(1,j-7),min(size,j+7)+1):
   dist=abs(k2-j)
   if not dist:continue
   q=positions[k2]
   if dist==1 and cats[p]&cats[q]:s+=.65
   if dist<=4 and names[p]&names[q]:s+=1.3
   if dist<=4 and broad[p] and broad[q]:s+=1
   if cosmos[p] and cosmos[q]:s+=7
  if related[p]:
   for k2 in range(max(1,j-22),min(size,j+22)+1):
    if k2!=j and related[p].intersection(positions[k2]):s+=10
  return s
 rank=lambda j:(slots[j],j%5==0)
 flex=[i for i in range(11,size) if i not in fixed]
 for iteration in range(3):
  rng.shuffle(flex)
  for j in flex:
   before=score(j)
   if not before:continue
   trial=[z for z in flex if rank(j)==rank(z) and 8<abs(z-j)<(65 if iteration==0 else 190)]
   for z in rng.sample(trial,min(len(trial),18)):
    cost=before+score(z)
    positions[j],positions[z]=positions[z],positions[j]
    if score(j)+score(z)<cost-.2:break
    positions[j],positions[z]=positions[z],positions[j]
 out=[]
 for j in range(1,size+1):
  a,b=positions[j]
  if rng.randrange(2):a,b=b,a
  out.append([a,b,level(ratio(a,b))])
 assert sorted(n for a,b,t in out for n in (a,b))==sorted(d)
 assert all(valid(a,b) and level(ratio(a,b))==t for a,b,t in out)
 assert all(out[j-1][2] in (1,2) for j in range(5,size+1,5))
 assert all(out[j-1][2]==0 for j in range(1,size+1,5))
 return out
if __name__=='__main__':
 used=collections.Counter()
 decks=[]
 for k in range(12):
  fixed,loose=pair(k,used)
  used.update(loose+list(fixed.values()))
  out=arrange(k,fixed,loose);decks.append(out)
  print(k,collections.Counter(t for a,b,t in out),sum(batch[n]>=16 for a,b,t in out[:10] for n in (a,b)),flush=True)
  if k==0:
   for j,(a,b,t) in enumerate(out,1):
    if j<=25 or j>614:print(j,d[a][0],d[b][0],round(ratio(a,b),2),t)
 if '--write' in sys.argv:
  data['decks']=decks
  bank.write_text(json.dumps(data,ensure_ascii=False,separators=(',',':')))
 else:
  assert decks==data['decks'],'The published ramp differs from the generated ramp'
