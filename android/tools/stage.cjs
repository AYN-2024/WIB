// Only the reviewed manifest and its referenced files are bundled. Never copy docs/ wholesale.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const WIB=require('../app/src/main/assets/wib/session.js');
const [variant,dest]=process.argv.slice(2);
const check=(pass,why)=>{if(!pass)throw Error(why)};
const debug=variant==='debug';
check(debug||variant==='release','Invalid build');
const src=process.env.WIB_PACK;
check(src && path.isAbsolute(src),'Set WIB_PACK to the absolute path of the external catalogue');
const raw=fs.readFileSync(path.join(src,'index.json'));
const digest=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
const pack=JSON.parse(raw);
check(pack.private===debug,'Private fixture and target disagree');
if(!debug)check(pack.ownerApproved===true && process.env.WIB_APPROVED_SHA256===digest(raw),
  'Owner-approved catalogue digest required for release');
const pool=WIB.pool(pack);
check(pool.length && WIB.plan(pool,WIB.rules.tiers,[],1,'',false),'No exact A01 route');
const out=path.resolve(dest,'wib');
check(out.startsWith(path.resolve(__dirname,'../app/build')+path.sep),'Use disposable app/build directory');
const art=new Map();
for(const x of pack.records){
  const data=fs.readFileSync(path.join(src,'art',x.art));
  check(digest(data)===x.sha256,'Stale art '+x.art);
  art.set(x.art,data);
}
fs.rmSync(out,{recursive:true,force:true});
fs.mkdirSync(path.join(out,'bank/art'),{recursive:true});
fs.writeFileSync(path.join(out,'bank/index.json'),raw);
for(const [name,data] of art)fs.writeFileSync(path.join(out,'bank/art',name),data);
for(const name of ['font-110828.ttf','font-109912.ttf','licenses.txt'])
  fs.copyFileSync(path.resolve(__dirname,'../../docs/wib',name),path.join(out,name));
console.log(variant,pack.revision,digest(raw),pool.length,'eligible comparisons');
