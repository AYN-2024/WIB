// Loaded only by Shuffle's review link. No analytics, network writes or new game state.
const prefix='ayn:wib:review:1:';
const ratings=['Obvious','Had to think','Tough but fair','Pure guess'];
const reasons=['Jumped up','Dropped down','Huge size gap','Too close','Unfamiliar object','Unclear arrow','Misleading art','Size seems off'];
const tiers=['Obvious','Normal','Hard','Extreme'];
const pairName=a=>a.pair.map(o=>o.name).join(' vs ');
const roundName=a=>a.practice?'Practice':'Level '+a.level;
const resultName=a=>({wrong:'Wrong',correct:'Correct',timeout:'Time’s up'})[a.outcome];

// One storage key per note so editing a note doesn't rebuild a whole log.
// The short list of recent, unannotated results lives only in this tab.
export function createBook(storage){
 const notes=new Map(),recent=[];
 let available=true;
 try{
  const db=storage();
  for(let i=0;i<db.length;i++){
   const key=db.key(i);
   if(!key?.startsWith(prefix))continue;
   try{
    const note=JSON.parse(db.getItem(key));
    if(note?.pair?.length===2&&note.id&&Array.isArray(note.tags))notes.set(note.id,note)
   }catch{available=false}
  }
 }catch{available=false}
 return {
  get available(){return available},
  get size(){return notes.size},
  saved:()=>[...notes.values()].sort((a,b)=>b.at.localeCompare(a.at)),
  get:id=>notes.get(id),
  recent:()=>recent.slice(),
  seen(attempt){
   if(recent[0]?.id===attempt.id)return recent[0];
   const last=recent[0];
   const previous=last&&!last.practice&&!attempt.practice?{
     id:last.id,level:last.level,pair:last.pair,ratio:last.ratio,tier:last.tier,outcome:last.outcome
   }:null;
   const item={...attempt,previous};
   recent.unshift(item);
   if(recent.length>12)recent.pop();
   return item
  },
  save(item,rating,tags,text){
   const note={...item,rating,tags:[...tags],text:text.trim()};
   if(!rating&&!tags.length&&!note.text)return false;
   storage().setItem(prefix+item.id,JSON.stringify(note));
   notes.set(item.id,note);
   return true
  }
 }
}

export function notesCSV(rows){
 const fields=['Played (UTC)','Mode','Level','Difficulty felt','Flags','Comment','Outcome','Pick','Answer ms','Timer','Size ratio','Size tier','Mix','Pass','Deck row'];
 const details=['ID','Object','Measurement','Size','Millimetres','Example','Familiar','Grade'];
 for(const side of ['Left','Right'])fields.push(...details.map(f=>side+' '+f));
 fields.push('Previous level','Previous left ID','Previous right ID','Previous pair','Previous ratio','Previous tier','Previous outcome','Attempt ID','Previous ID');
 const table=[fields];
 for(const a of rows){
  const p=a.previous;
  const row=[a.at,a.practice?'Practice':'Shuffle',a.practice?'':a.level,a.rating,a.tags.join(' | '),a.text,a.outcome,a.pair[a.choice]?.name,
   a.elapsedMs,a.timed,a.ratio,tiers[a.tier],a.mix==null?'':a.mix+1,a.cycle,a.row==null?'':a.row+1];
  for(const o of a.pair)row.push(o.id,o.name,o.measure,o.unit,o.mm,o.example,o.familiar,o.grade);
  row.push(p?.level,p?.pair[0].id,p?.pair[1].id,p&&pairName(p),p?.ratio,tiers[p?.tier],p?.outcome,a.id,p?.id);
  table.push(row)
 }
 const cell=v=>{
  let s=String(v??'');
  // Keep spreadsheet applications from interpreting typed comments as formulas.
  if(/^\s*[=+\-@]/.test(s))s="'"+s;
  return '"'+s.replaceAll('"','""')+'"'
 };
 return '\uFEFF'+table.map(row=>row.map(cell).join(',')).join('\r\n')+'\r\n'
}

function download(rows){
 const a=document.createElement('a');
 const url=URL.createObjectURL(new Blob([notesCSV(rows)],{type:'text/csv;charset=utf-8'}));
 a.href=url;a.download='WIB-notes-'+new Date().toISOString().slice(0,10)+'.csv';
 document.body.append(a);a.click();a.remove();
 setTimeout(()=>URL.revokeObjectURL(url),30000)
}

export function createReview(){
 const book=createBook(()=>localStorage);
 const sheet=document.createElement('dialog');
 sheet.id='noteSheet';sheet.setAttribute('aria-labelledby','noteTitle');
 const css=document.createElement('link');
 css.rel='stylesheet';css.href=new URL('review.css?v=1',document.baseURI).href;
 document.head.append(css);document.body.append(sheet);
 const $=s=>sheet.querySelector(s);
 let action,menu,current;
 function button(label,click,cls=''){
  const b=document.createElement('button');
  b.type='button';b.className=cls;b.textContent=label;b.onclick=click;return b
 }
 function update(){
  if(menu)menu.textContent='My notes · '+book.size;
  if(action)action.textContent=book.get(current.id)?'Edit note':'+ Note'
 }
 function show(){
  if(!sheet.open)sheet.showModal();
  $('#noteTitle').focus({preventScroll:true});sheet.scrollTop=0
 }
 function start(title){
  sheet.innerHTML='<div class="noteTop"><h2 id="noteTitle" tabindex="-1"></h2><button type="button" aria-label="Close notes">×</button></div>';
  $('#noteTitle').textContent=title;
  $('.noteTop button').onclick=()=>sheet.close()
 }
 function paragraph(text,cls=''){
  const p=document.createElement('p');p.textContent=text;p.className=cls;sheet.append(p);return p
 }
 function list(){
  start('My notes · '+book.size);
  paragraph('Saved in this browser only. Export your notes before clearing site data.');
  if(!book.available)paragraph('Some saved notes could not be read. Check browser storage.','noteError');
  if(book.size)sheet.append(button('Export CSV',()=>download(book.saved()),'noteGold full'));
  const recent=book.recent().filter(a=>!book.get(a.id));
  if(!book.size&&!recent.length)paragraph('Tap + Note after a result or timeout. You can also come back here to rate recent pairs.');
  function group(name,items){
   if(!items.length)return;
   paragraph(name,'noteLabel');
   for(const a of items){
    const row=button('',()=>edit(a,true),'noteRow');
    const info=document.createElement('strong');
    info.textContent=roundName(a)+' · '+resultName(a)+(a.rating?' · '+a.rating:'');
    row.append(info,document.createTextNode(pairName(a)));
    if(a.tags?.length||a.text){
     const preview=document.createElement('small');
     preview.textContent=[...a.tags,a.text].filter(Boolean).join(' · ');row.append(preview)
    }
    sheet.append(row)
   }
  }
  group('Saved notes',book.saved());
  group('Recent pairs · this tab only',recent);
  show()
 }
 function edit(item,fromList=false){
  const note=book.get(item.id),tags=new Set(note?.tags);
  let rating=note?.rating||'';
  start(roundName(item)+' · '+resultName(item));
  paragraph(pairName(item),'notePair');
  if(item.previous)paragraph('Previous · '+pairName(item.previous),'notePrevious');
  const addGroup=(title,opts,selected,toggle,cls)=>{
   const box=document.createElement('fieldset'),legend=document.createElement('legend');
   legend.textContent=title;box.append(legend);
   const grid=document.createElement('div');grid.className=cls;box.append(grid);
   const paint=()=>[...grid.children].forEach((b,i)=>b.setAttribute('aria-pressed',String(selected(opts[i]))));
   for(const opt of opts)grid.append(button(opt,()=>{toggle(opt);paint()}));
   paint();sheet.append(box)
  };
  addGroup('How did it feel?',ratings,r=>rating===r,r=>{rating=rating===r?'':r},'noteRatings');
  addGroup('What stood out?',reasons,r=>tags.has(r),r=>tags.has(r)?tags.delete(r):tags.add(r),'noteTags');
  const text=document.createElement('textarea');text.rows=2;text.maxLength=3000;
  text.setAttribute('aria-label','Comment');text.placeholder='Add a comment…';text.value=note?.text||'';
  sheet.append(text);
  const status=paragraph('Saved in this browser only.','noteStatus');status.setAttribute('role','status');
  const bar=document.createElement('div');bar.className='noteBar';
  const back=()=>fromList?list():sheet.close();
  const save=button('Save note',()=>{
   try{
    if(!book.save(item,rating,tags,text.value)){
     status.textContent='Choose a rating, flag something or write a comment.';return
    }
   }catch{
    status.className='noteError';status.textContent='Couldn’t save in this browser. Copy your comment before closing.';return
   }
   update();back()
  },'noteGold');
  bar.append(button(fromList?'Back':'Cancel',back),save);sheet.append(bar);
  show()
 }
 function clear(){action?.remove();action=null}
 return {
  get open(){return sheet.open},
  makeId:()=>globalThis.crypto?.randomUUID?.()??Date.now()+'-'+Math.random().toString(36).slice(2),
  clear,
  menu(center){
   menu=button('',list,'noteMenu');center.replaceChildren(menu);update()
  },
  result(foot,attempt){
   clear();current=book.seen(attempt);
   action=button('',()=>edit(current),'ayn-btn teal noteAction');
   foot.append(action);update()
  }
 }
}
