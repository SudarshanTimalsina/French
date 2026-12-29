(()=>{
"use strict";
const api=window.frenchStudyHistory;
const $=id=>document.getElementById(id);
const e=(tag,attrs={},...children)=>{const n=document.createElement(tag);for(const [k,v] of Object.entries(attrs)){if(k==='class')n.className=v;else if(k==='text')n.textContent=v;else n.setAttribute(k,v);}for(const child of children.flat())if(child!=null)n.append(child.nodeType?child:document.createTextNode(String(child)));return n;};
const meta={
 writing:{title:'Writing portfolio',help:'Your submitted responses, revisions and completed writing mocks. Compare two attempts or add personal feedback.',link:'TCF_Writing.html',cta:'Start writing'},
 speaking:{title:'Speaking practice history',help:'Prompts, completion dates, measured duration and self-assessment. Audio stays on the device where you recorded it.',link:'TCF_Speaking.html',cta:'Start speaking'},
 grammar:{title:'Grammar mistake review',help:'See what you answered, the expected form and your recurring weak areas. Self-rated spoken practice is identified separately.',link:'Practice_Grammar.html',cta:'Practise grammar'},
 test:{title:'Reading and listening tests',help:'Completed practice and timed sessions: results, question positions and estimated points. These are practice results, not official scores.',link:'TCF_Reading.html',cta:'Practise reading'},
 study:{title:'Daily study history',help:'Explicit completed, skipped and undone tasks with their dates. Older records may not have a completion date.',link:'Learn_French.html',cta:'Open study plan'}
};
let kind='writing',entries=[],cursor=null,chosen=new Set(),loadToken=0,loading=false,offline=false;
const bankLevels={reading:new Map(),listening:new Map()};let bankLoading=null,writingBanks=null;
function loadLevels(){
 if(bankLoading)return bankLoading;
 bankLoading=Promise.all([['reading','data.json'],['listening','lisdata.json']].map(async([skill,file])=>{
  try{const rows=await fetch(file).then(r=>{if(!r.ok)throw Error();return r.json()});for(const q of rows)bankLevels[skill].set(Number(q.n),q.l);}catch{}
 })).then(()=>{if(kind==='test')metrics();});
 return bankLoading;
}
const readProgress=key=>{try{return JSON.parse(window.frenchProgressStorage.getItem(key)||'{}')||{}}catch{return {}}};
function loadScript(src){return new Promise((resolve,reject)=>{const tag=document.createElement('script');tag.src=src;tag.onload=resolve;tag.onerror=reject;document.head.append(tag);});}
async function renderDrafts(){
 const host=$('review-drafts-content');if(kind!=='writing')return;
 $('review-drafts').hidden=false;host.replaceChildren(e('p',{class:'review-meta'},'Your existing writing drafts are still saved at their original prompts. Earlier dates are not reconstructed. Save a snapshot to the portfolio if you want to keep this version.'));
 const draft=readProgress('french-tcf-writing-v1');
 const rows=Object.entries(draft).filter(([,v])=>typeof v?.draft==='string'&&v.draft.trim());
 if(!rows.length){host.append(e('p',{},'No current ordinary writing drafts.'));return;}
 try{writingBanks ||= loadScript('tcf-writing-bank.js');await writingBanks;}catch{}
 if(kind!=='writing')return;
 const lookup=new Map(Object.values(window.TcfBank||{}).flat().map(p=>[p.id,p]));
 for(const [id,v] of rows){
  const q=lookup.get(id),prompt=q?[q.prompt,...(q.documents||[]).map(d=>[d.title,d.text||d].filter(Boolean).join('\n'))].join('\n\n'):'';
  const name=q?.title||id,words=(v.draft.match(/[\p{L}\p{N}]+(?:[’'\-][\p{L}\p{N}]+)*/gu)||[]).length;
  const b=e('button',{type:'button'},'Save this version to portfolio');
  b.onclick=()=>{const at=Date.now();const key=api.record('writing',{title:name,mode:'practice',task:q?.task,promptId:id,prompt,response:v.draft,wordCount:words,legacy:true,finishReason:'Earlier draft archived; original date unknown'},{at,id:'legacy-draft-'+id+'-'+at});if(key){b.disabled=true;b.textContent='Saved to portfolio';void load(true);}else status('Could not save snapshot; your original draft remains available.');};
  host.append(e('details',{class:'review-entry'},e('summary',{},name+' · '+words+' words'+(v.done?' · previously practised':'')),e('div',{class:'review-text'},v.draft),e('div',{class:'review-actions'},b)));
 }
}
const fmt=at=>new Date(at).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'});
const day=at=>{const d=new Date(at);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')};
const plain=v=>typeof v==='string'?v:Array.isArray(v)?v.join(', '):v==null?'':String(v);
const duration=v=>Number.isFinite(v)?Math.floor(v/60)+'m '+Math.round(v%60)+'s':null;
function status(t){$('review-status').textContent=t;}
function textLine(label,v,cls=''){return v==null||v===''?null:e('p',{class:cls},e('strong',{},label+': '),plain(v));}
function resultLabel(p){if(typeof p.correct!=='boolean')return null;return p.selfAssessed?(p.correct?'Self-rated: got it':'Self-rated: needs review'):(p.correct?'Correct':'Incorrect');}
function writeText(p){
  const parts=[];
  if(Array.isArray(p.answers))p.answers.forEach(a=>parts.push(e('h4',{},'Task '+(a.task??'')+(a.wordCount!=null?' · '+a.wordCount+' words':'')),a.prompt?e('p',{class:'review-prompt'},a.prompt):null,e('div',{class:'review-text'},a.response||'No response submitted.')));
  else{if(p.prompt)parts.push(e('p',{class:'review-prompt'},p.prompt));parts.push(e('div',{class:'review-text'},p.response||'No response submitted.'));}
  return parts;
}
function entryBody(r){
 const p=r.payload,body=e('div',{});
 if(r.kind==='writing')body.append(...writeText(p).filter(Boolean));
 if(r.kind==='speaking'){if(p.prompt)body.append(e('p',{class:'review-prompt'},p.prompt));for(const x of [textLine('Confidence',p.confidence),textLine('Practice notes',p.notes),textLine('Finish',p.finishReason)])if(x)body.append(x);}
 if(r.kind==='grammar'){
  for(const x of [textLine('Topic',p.topic),textLine('Tense',p.tense),textLine('Verb',p.verb),textLine('Prompt',p.prompt),textLine('Your answer',p.answer),textLine('Expected',p.expected),textLine('Result',resultLabel(p),p.correct?'review-result-good':'review-result-bad'),textLine('Weak verbs',p.weakVerbs),textLine('Attempted',p.attempted),textLine('Correct',p.correctCount)])if(x)body.append(x);
 }
 if(r.kind==='test'){
  const stats=[['Correct',p.correctCount],['Incorrect',p.incorrectCount],['Blank',p.blankCount],['Total',p.total],['Estimated points',p.scorePoints],['Duration',duration(p.durationSec)]];
  for(const [l,v] of stats){const x=textLine(l,v);if(x)body.append(x);}
  if(p.keyVersion)body.append(textLine('Question bank version',p.keyVersion.slice(0,23)+'…','review-meta'));
  if(Array.isArray(p.questions)&&p.questions.length){
   const details=e('details',{},e('summary',{},'Question results ('+p.questions.length+')'));
   const ordered=e('ol',{});for(const q of p.questions){const where=q.test&&q.position?'Test '+q.test+' · Q'+q.position:'Question #'+q.id;const outcome=q.selected==null?'Blank / unrecorded':(q.correct===true?'Correct':q.correct===false?'Wrong':'Recorded')+' · '+('ABCD'[q.selected]??'');ordered.append(e('li',{},where+(q.level?' · '+q.level:'')+' · '+outcome));}
   details.append(ordered);body.append(details);
  }
 }
 if(r.kind==='study')for(const x of [textLine('Course',p.course),textLine('Day',p.day),textLine('Task',p.taskTitle||p.task),textLine('Status',p.status)])if(x)body.append(x);
 const note=e('textarea',{maxlength:'4000','aria-label':'Personal feedback or study notes',placeholder:'Add feedback or what to improve…'});note.value=r.note||'';
 let rating=null;
 if(r.kind==='speaking'){
  rating=e('select',{'aria-label':'Self-assessment'});
  for(const [value,label] of [['','Not rated'],['needs-work','Needs work'],['getting-there','Getting there'],['confident','Confident']])rating.append(e('option',{value},label));
  rating.value=r.selfRating||'';
 }
 const save=e('button',{type:'button'},'Save note');save.onclick=()=>{try{api.note(r,note.value,rating?.value);r.note=note.value;if(rating)r.selfRating=rating.value;status('Feedback saved; syncing to your account.');}catch(error){status(error.message);}};
 const remove=e('button',{type:'button',class:'review-remove'},'Remove history entry');remove.onclick=()=>{
  if(!confirm('Remove this saved review entry? This does not reset your practice progress.'))return;
  try{api.remove(r);entries=entries.filter(x=>x.id!==r.id);chosen.delete(r.id);render();status('Entry removed; syncing to your account.');}catch(error){status(error.message);}
 };
 body.append(e('div',{class:'review-note'},rating?e('label',{},'Self-assessment',rating):null,e('label',{},'Personal feedback / notes'),note,e('div',{class:'review-actions'},save,remove)));
 return body;
}
function card(r){
 const p=r.payload;const info=[fmt(r.at),p.mode,p.task!=null?'Task '+p.task:null,p.skill,p.tense||p.level,p.wordCount!=null?p.wordCount+' words':null,duration(p.durationSec),r.kind==='grammar'?resultLabel(p):null,p.status,p.legacy?'Earlier saved work':null].filter(Boolean);
 const detail=e('details',{class:'review-entry'},e('summary',{},e('span',{class:'review-title'},p.title)),e('p',{class:'review-meta'},info.join(' · ')));
 let loaded=false;detail.addEventListener('toggle',()=>{if(detail.open&&!loaded){loaded=true;detail.append(entryBody(r));}});
 const wrap=e('div',{},detail);
 if(kind==='writing'){
  const chk=e('input',{type:'checkbox','aria-label':'Select writing attempt for comparison'});chk.checked=chosen.has(r.id);chk.onchange=()=>{if(chk.checked&&chosen.size>=2){chk.checked=false;status('Select up to two writing entries.');return;}if(chk.checked)chosen.add(r.id);else chosen.delete(r.id);updateCompare();};
  wrap.prepend(e('label',{class:'review-meta'},chk,' Compare this entry '));
 }
 return wrap;
}
function updateCompare(){$('review-compare').textContent='Compare selected writing attempts ('+chosen.size+'/2)';$('review-compare').disabled=chosen.size!==2;}
$('review-compare').onclick=()=>{
 const items=entries.filter(r=>chosen.has(r.id)).sort((a,b)=>a.at-b.at);
 if(items.length!==2)return;
 const panel=$('review-comparison');panel.replaceChildren(e('h3',{},'Compare writing revisions'),e('div',{class:'review-compare-grid'},items.map(r=>e('article',{class:'review-compare-card'},e('h3',{},r.payload.title),e('p',{class:'review-meta'},fmt(r.at)),...writeText(r.payload).filter(Boolean)))));
 panel.hidden=false;
};
$('review-clear-compare').onclick=()=>{chosen.clear();$('review-comparison').hidden=true;render();};
function filterOptions(){const select=$('review-filter');select.replaceChildren(e('option',{value:'all'},'All entries'));const opts=kind==='writing'||kind==='speaking'?[['1','Task 1'],['2','Task 2'],['3','Task 3'],['timed','Timed mock']]:kind==='grammar'?[['incorrect','Incorrect / needs review'],['correct','Correct / got it'],['self','Self-assessed']]:kind==='test'?[['reading','Reading'],['listening','Listening'],['timed','Timed exams']]:[['completed','Completed'],['skipped','Skipped'],['undone','Undone']];for(const [v,l] of opts)select.append(e('option',{value:v},l));}
function matches(r){
 const p=r.payload,f=$('review-filter').value,t=$('review-search').value.trim().toLowerCase(),date=$('review-date').value;
 if(date&&day(r.at)<date)return false;
 if(t&&!JSON.stringify(p).toLowerCase().includes(t)&&!(r.note||'').toLowerCase().includes(t))return false;
 if(f==='all')return true;
 if(kind==='writing'||kind==='speaking')return f==='timed'?p.mode==='timed':String(p.task)===f||p.answers?.some(x=>String(x.task)===f);
 if(kind==='grammar')return f==='self'?p.selfAssessed===true:f==='incorrect'?p.correct===false:p.correct===true;
 if(kind==='test')return f==='timed'?p.mode==='timed':p.skill===f;
 return p.status===f;
}
function metric(label,value){return e('div',{class:'review-metric'},e('strong',{},String(value)),e('span',{},label));}
function metrics(){
 const box=$('review-metrics');box.replaceChildren();box.hidden=!entries.length;
 if(!entries.length)return;
 const ps=entries.map(r=>r.payload);
 const count=entries.length, prefix=cursor?'Loaded ':'';box.append(metric(prefix+'entries',count));
 if(kind==='writing'){
  let words=0;for(const p of ps){if(Array.isArray(p.answers))words+=p.answers.reduce((n,x)=>n+(Number(x.wordCount)||0),0);else words+=Number(p.wordCount)||0;}
  box.append(metric('Words in loaded attempts',words),metric('Timed mocks',ps.filter(p=>p.mode==='timed').length));
 }else if(kind==='speaking'){
  const secs=ps.reduce((n,p)=>n+(Number(p.durationSec)||0),0);box.append(metric('Measured speaking time',duration(secs)||'0m 0s'),metric('Timed practice',ps.filter(p=>p.mode==='timed').length));
 }else if(kind==='grammar'){
  const graded=ps.filter(p=>typeof p.correct==='boolean'&&!p.selfAssessed),wrong=graded.filter(p=>p.correct===false);box.append(metric('Graded accuracy',graded.length?Math.round(100*(graded.length-wrong.length)/graded.length)+'%':'—'),metric('Graded mistakes',wrong.length));
  const recurring={};for(const p of wrong){const k=[p.category||p.topic||'Grammar',p.verb,p.tense].filter(Boolean).join(' · ');recurring[k]=(recurring[k]||0)+1;}
  const top=Object.entries(recurring).sort((a,b)=>b[1]-a[1]).slice(0,6);if(top.length)box.append(e('div',{class:'review-weak'},e('strong',{},'Review these recurring mistakes'),e('ul',{},top.map(([k,n])=>e('li',{},k+' · '+n+' mistake'+(n===1?'':'s'))))));
  const latest=new Map();for(const r of entries){const p=r.payload,k=[p.verb,p.tense,p.prompt,p.category].join('|');if(typeof p.correct==='boolean'&&!latest.has(k))latest.set(k,p);}
  const queue=[...latest.values()].filter(p=>p.correct===false).slice(0,8);
  if(queue.length)box.append(e('div',{class:'review-weak'},e('strong',{},'Suggested review queue (from loaded practice)'),queue.map(p=>e('details',{class:'review-entry'},e('summary',{},p.prompt||p.verb||p.topic||'Grammar practice'),e('p',{class:'review-meta'},p.selfAssessed?'Self-rated needs work':'Last graded response incorrect'),textLine('Expected',p.expected),e('a',{class:'site-cta secondary',href:'Practice_Grammar.html'},'Practise grammar')))));
 }else if(kind==='test'){
  const correct=ps.reduce((n,p)=>n+(Number(p.correctCount)||0),0),total=ps.reduce((n,p)=>n+(Number(p.total)||0),0);box.append(metric('Loaded session accuracy',total?Math.round(100*correct/total)+'%':'—'),metric('Questions in loaded sessions',total));
  const all={reading:new Map(),listening:new Map()};
  // Detailed logs have exact attempt times, so first/latest accuracy uses
  // only recorded rows; older aggregate counts are not represented as first tries.
  const levelById={reading:new Map(),listening:new Map()},positions={reading:new Map(),listening:new Map()};
  for(const p of ps)if(all[p.skill]&&Array.isArray(p.questions))for(const q of p.questions){if(q.level)levelById[p.skill].set(q.id,q.level);if(q.position)positions[p.skill].set(q.id,q.position);}
  for(const skill of ['reading','listening'])for(let i=0;i<8;i++){
   let data={};try{data=JSON.parse(window.frenchProgressStorage.getItem('tcf-'+skill+'-attempts-v1-'+i)||'{}')||{};}catch{}
   for(const row of Object.values(data))if(Array.isArray(row)&&row.length>=4&&typeof row[1]==='number'&&(row[3]===0||row[3]===1)){
    const id=row[0];if(!all[skill].has(id))all[skill].set(id,[]);all[skill].get(id).push({at:row[1],ok:row[3],pos:row[6]});
   }
  }
  const weak={};for(const skill of ['reading','listening']){
   const rows=[...all[skill].values()].map(a=>a.sort((x,y)=>x.at-y.at));if(!rows.length)continue;
   const first=rows.filter(a=>a[0].ok).length,latest=rows.filter(a=>a.at(-1).ok).length;
   box.append(metric(skill+' first → latest (logged)',Math.round(100*first/rows.length)+'% → '+Math.round(100*latest/rows.length)+'%'));
   for(const [id,a] of all[skill])for(const x of a)if(!x.ok){const level=bankLevels[skill].get(Number(id))||levelById[skill].get(id)||null;const key=skill+' · '+(level||'Unknown level')+(x.pos?' · Q'+x.pos:'');weak[key]=(weak[key]||0)+1;}
  }
  const top=Object.entries(weak).sort((a,b)=>b[1]-a[1]).slice(0,6);if(top.length)box.append(e('div',{class:'review-weak'},e('strong',{},'Most recurring wrong answers in recorded attempts'),e('ul',{},top.map(([k,n])=>e('li',{},k+' · '+n)))));
 }else{
  const recent=new Map();for(const r of entries){const p=r.payload;const k=[p.course,p.day,p.task].join('|');if(!recent.has(k))recent.set(k,r);}
  const effective=[...recent.values()].filter(r=>r.payload.status==='completed');
  const days=new Set(effective.map(r=>day(r.at)));
  box.append(metric('Confirmed completed tasks',effective.length),metric('Active study days',days.size));
  const today=day(Date.now()),todayCount=effective.filter(r=>day(r.at)===today).length;
  box.append(metric('Completed today',todayCount));
 }
}
function render(){
 const results=$('review-results');results.replaceChildren();const filtered=entries.filter(matches);
 if(!filtered.length)results.append(e('div',{class:'review-empty'},entries.length?'No loaded entries match these filters.':offline?'Cloud history is unavailable right now. Your practice remains saved.':'No saved review entries yet. Complete a practice activity and return here.',e('p',{},e('a',{class:'site-cta secondary',href:meta[kind].link},meta[kind].cta))));
 else for(const r of filtered)results.append(card(r));
 $('review-more').hidden=!cursor;$('review-more').disabled=loading;
 $('review-compare-actions').hidden=kind!=='writing';updateCompare();metrics();
}
async function load(reset=false){
 const token=++loadToken;if(reset){entries=[];cursor=null;offline=false;}loading=true;$('review-more').disabled=true;status('Loading your '+meta[kind].title.toLowerCase()+'…');
 try{
  if(reset&&api.hasPending())await api.flush();
  const p=await api.list(kind,{cursor:reset?null:cursor,limit:25});if(token!==loadToken)return;
  const map=new Map(entries.map(r=>[r.id,r]));for(const r of p.entries)map.set(r.id,r);entries=[...map.values()].sort((a,b)=>b.at-a.at);cursor=p.cursor;offline=false;status(entries.length+' '+(cursor?'loaded entries · load more to see older work':'entries shown')+(api.hasPending()?' · syncing pending entries':''));
 }catch{if(token!==loadToken)return;offline=true;entries=api.localEntries(kind);cursor=null;status('Cloud history unavailable. Showing pending entries from this device. Try Refresh when online.');}
 finally{if(token===loadToken){loading=false;render();}}
}
async function dailyAcrossModules(){
 const box=$('daily-across-modules');box.hidden=false;box.replaceChildren(e('strong',{},'Today across your recent practice'),e('p',{class:'review-meta'},'Loading recent entries from each skill…'));
 const kinds=['writing','speaking','grammar','test'];
 const result=await Promise.all(kinds.map(async k=>{try{const {entries,cursor}=await api.list(k,{limit:25});return {k,count:entries.filter(r=>day(r.at)===day(Date.now())).length,partial:!!cursor&&entries.every(r=>day(r.at)===day(Date.now()))};}catch{return{k,count:null,partial:false};}}));
 if(kind!=='study')return;
 box.replaceChildren(e('strong',{},'Today across your recent practice'),e('div',{class:'review-metrics'},result.map(r=>metric(meta[r.k].title,(r.count===null?'—':String(r.count))+(r.partial?'+':'')))),e('p',{class:'review-meta'},'Based on each category’s latest 25 saved entries. Open a category to review older work.'));
}
function setKind(next){
 if(!meta[next])next='writing';kind=next;$('daily-across-modules').hidden=next!=='study';if(kind==='study')void dailyAcrossModules();$('review-drafts').hidden=next!=='writing';if(kind==='test')void loadLevels();if(kind==='writing')void renderDrafts();chosen.clear();$('review-comparison').hidden=true;$('review-title').textContent=meta[kind].title;$('review-help').textContent=meta[kind].help;$('review-search').value='';$('review-date').value='';filterOptions();
 for(const b of $('review-tabs').querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.kind===kind));load(true);
}
async function exportCategory(){
 const targetKind=kind,button=$('review-export');button.disabled=true;status('Preparing export…');
 try{const map=new Map();let c=null;do{const page=await api.list(targetKind,{cursor:c,limit:50});for(const r of page.entries)map.set(r.id,r);c=page.cursor;}while(c);
  const data=JSON.stringify({format:'french-study-history',version:1,kind:targetKind,entries:[...map.values()]},null,2);
  const url=URL.createObjectURL(new Blob([data],{type:'application/json'})),a=e('a',{href:url,download:'French-'+targetKind+'-history.json'});document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);status('Exported '+map.size+' '+targetKind+' entries.');
 }catch{status('Could not export cloud history. Please reconnect and try again.');}finally{button.disabled=false;}
}
$('review-tabs').addEventListener('click',ev=>{const b=ev.target.closest('button[data-kind]');if(!b)return;history.replaceState(null,'','#'+b.dataset.kind);setKind(b.dataset.kind);});
for(const id of ['review-search','review-filter','review-date'])$(id).addEventListener(id==='review-search'?'input':'change',render);
$('review-refresh').onclick=async()=>{await api.flush();load(true);};$('review-more').onclick=()=>{if(!loading&&cursor)load(false);};$('review-export').onclick=exportCategory;
window.addEventListener('french-study-history-status',ev=>{if(ev.detail==='offline')status('Pending review records are saved on this device; cloud sync will retry.');else if(ev.detail==='synced'&&!loading)status(entries.length+' entries shown · synced');});
if(api)setKind(location.hash.slice(1));else status('Study history is not available until you sign in.');
})();
