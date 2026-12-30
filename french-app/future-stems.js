(()=>{
'use strict';
const {verbs,subjects,endings,form,phrase,normalize}=window.FutureStems;
const KEY='french-future-stems-v1', $=id=>document.getElementById(id), box=$('fs-content');
const by=Object.fromEntries(verbs.map(v=>[v.verb,v]));
const blank=()=>[0,0,0,0,0,0,0]; // attempts, correct, lastAt, spaced streak, dueAt, flag, flagAt
const intervals=[0,15*60000,12*3600000,24*3600000,3*86400000,6*86400000];
const options={deck:'core',mode:'stem',length:15,family:'all'};let state={cards:{}},tab='practice',round=null;
const el=(tag,attrs={},...kids)=>{const n=document.createElement(tag);for(const [k,v] of Object.entries(attrs)){if(v==null||v===false)continue;if(k==='class')n.className=v;else if(k.startsWith('on'))n.addEventListener(k.slice(2),v);else if(k==='value')n.value=v;else if(k==='disabled')n.disabled=!!v;else n.setAttribute(k,String(v));}for(const a of kids.flat())if(a!=null)n.append(a instanceof Node?a:document.createTextNode(String(a)));return n};
const btn=(label,fn,cls='ng-secondary',attrs={})=>el('button',{type:'button',class:cls,onclick:fn,...attrs},label);
const notice=s=>{$('fs-notice').hidden=!s;$('fs-notice').textContent=s||''};
function read(){try{const a=JSON.parse(window.frenchProgressStorage.getItem(KEY)||'{}');for(const [id,r] of Object.entries(a.cards||{})){const [mode,verb]=id.split(':');if(['stem','future','conditional'].includes(mode)&&by[verb]&&Array.isArray(r)&&r.length===7&&r.every(x=>Number.isSafeInteger(x)&&x>=0)&&r[1]<=r[0]&&r[3]<=5&&r[5]<=1)state.cards[id]=r}}catch{notice('Could not read your saved practice. Try Account → Sync now.');}}
function save(){try{window.frenchProgressStorage.setItem(KEY,JSON.stringify(state));return true}catch{notice('Could not save progress. Keep this page open and try Account → Sync now.');return false}}
const row=(v,m)=>state.cards[m+':'+v.verb]||blank();
const modes=['stem','future','conditional'];
const rows=v=>modes.map(m=>row(v,m));
const due=v=>rows(v).some(r=>r[0]>0&&r[4]<=Date.now());
const flagged=v=>rows(v).some(r=>r[5]);
const wrong=v=>rows(v).some(r=>r[0]>r[1]);
const strong=v=>row(v,'stem')[3]>=3;
const shuffle=a=>{a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
function paintStats(){const seen=verbs.filter(v=>row(v,'stem')[0]>0).length, attempts=Object.values(state.cards).reduce((n,r)=>n+r[0],0),correct=Object.values(state.cards).reduce((n,r)=>n+r[1],0);$('fs-stats').replaceChildren(...[['Stems tried',seen+'/'+verbs.length],['Strong stems',verbs.filter(strong).length],['Due now',verbs.filter(due).length],['Accuracy',attempts?Math.round(100*correct/attempts)+'%':'—']].map(([l,v])=>el('div',{class:'ng-stat'},el('small',{},l),el('b',{},v))));}
function tabTo(t){if(round&&!round.finished&&!confirm('End this round? Your completed answers are saved.'))return;round=null;tab=t;for(const b of $('fs-tabs').querySelectorAll('button'))b.dataset.tab===t?b.setAttribute('aria-current','page'):b.removeAttribute('aria-current');render()}
$('fs-tabs').addEventListener('click',e=>{const b=e.target.closest('[data-tab]');if(b)tabTo(b.dataset.tab)});
function pool(){return verbs.filter(v=>(options.deck==='core'?v.core:options.deck==='due'?due(v):options.deck==='flagged'?flagged(v):options.deck==='wrong'?wrong(v):true)&&(options.family==='all'||v.family===options.family))}
const selector=(label,items,value,fn)=>{const s=el('select',{'aria-label':label,onchange:e=>fn(e.target.value)},items.map(([v,l])=>el('option',{value:v},l)));s.value=String(value);return el('label',{},label,s)};
const panel=(...kids)=>el('section',{class:'ng-panel'},kids);
const futureLabel=m=>({stem:'Stem recall',future:'Futur simple',conditional:'Conditionnel présent',mixed:'Mixed future + conditional'}[m]);
function setup(){
 const decks=[['core','Essential verbs','Start with high-utility TCF verbs.'],['all','All '+verbs.length+' verbs','Core verbs, related families and spelling changes.'],['due','Due now','Review at spaced intervals.'],['flagged','Flagged verbs','Wrong answers stay flagged until you unflag.'],['wrong','Previously missed','Every verb you have missed.']];
 const cards=el('div',{class:'ng-decks'},decks.map(([id,title,desc])=>btn('',()=>{options.deck=id;options.family='all';setup()},'ng-deck',{'aria-pressed':String(options.deck===id)})));
 decks.forEach(([id,title,desc],i)=>{cards.children[i].append(el('b',{},title),el('span',{},desc))});
 const n=pool().length;
 box.replaceChildren(panel(el('h2',{},'Choose your drill'),el('p',{class:'ng-muted'},'Start with stem recall. Say the stem aloud, then type it without looking. Move to full conjugations when the stems are automatic.'),cards,
 el('div',{class:'ng-form'},
 selector('Mode',[['stem','Type the stem'],['future','Future conjugation'],['conditional','Conditional conjugation'],['mixed','Mixed future + conditional']],options.mode,v=>{options.mode=v;setup()}),
 selector('Verb family',[['all','All families'],...[...new Set(verbs.map(v=>v.family))].map(v=>[v,v])],options.family,v=>{options.family=v;setup()}),
 selector('Round size',[[10,'10 verbs'],[15,'15 verbs'],[25,'25 verbs'],[50,'All matching verbs']],options.length,v=>{options.length=Number(v);setup()})),
 el('p',{class:'ng-muted'},n+' matching verbs. Missed answers come back later in the same round (up to two retries). Review decks use the relevant saved mode.'),
 btn(n?'Start practice':'No matching verbs',()=>start(pool()),'ng-primary',{id:'fs-start',disabled:!n})));
}
function task(v,index){let m=options.mode==='mixed'?(index%2?'conditional':'future'):options.mode;const isReview=options.deck==='due'||options.deck==='flagged'||options.deck==='wrong';if(isReview){const matches=modes.filter(k=>{const r=row(v,k);return options.deck==='due'?r[0]>0&&r[4]<=Date.now():options.deck==='flagged'?r[5]:r[0]>r[1]});if(!matches.includes(m)&&matches.length)m=matches[0]}return {v,m,p:v.impersonal?2:Math.floor(Math.random()*6),repeat:0};}
function start(list){const selected=shuffle(list).sort((a,b)=>{if(options.deck==='due')return 0;return Number(flagged(b))+Number(due(b))-Number(flagged(a))-Number(due(a))}).slice(0,options.length);round={queue:selected.map(task),i:0,right:0,answered:0,missed:new Set(),graded:false,finished:false};question()}
function current(){return round.queue[round.i]}
function flagButton(v,m){return btn(row(v,m)[5]?'⚑ Unflag':'⚐ Flag',()=>{const k=m+':'+v.verb,r=row(v,m).slice();r[5]=r[5]?0:1;r[6]=Date.now();state.cards[k]=r;save();paintStats();const b=$('fs-flag');if(b){b.textContent=r[5]?'⚑ Unflag':'⚐ Flag';b.setAttribute('aria-pressed',String(!!r[5]))}},'ng-secondary ng-flag',{id:'fs-flag','aria-pressed':String(!!row(v,m)[5])})}
function question(){
 if(round.i>=round.queue.length){finish();return}
 round.graded=false;const {v,m,p,repeat}=current(), stem=m==='stem', answer=stem?v.stem:form(v,m,p);
 const top=el('div',{class:'ng-test-top'},el('span',{},round.i+1+' / '+round.queue.length+(repeat?' · Retry':'')),el('span',{},futureLabel(m)),flagButton(v,m));
 const input=el('input',{id:'fs-answer',class:'fs-answer',type:'text',autocomplete:'off',autocorrect:'off',autocapitalize:'none',spellcheck:'false','aria-label':stem?'Type the stem':'Type the conjugated verb',placeholder:stem?'Stem ending in r':'Conjugated verb'});
 const feedback=el('div',{id:'fs-feedback',role:'status'}),check=btn('Check',()=>grade(false),'ng-primary',{id:'fs-check'}),reveal=btn("I don't know",()=>grade(true),'ng-secondary',{id:'fs-reveal'});
 const accents=el('div',{class:'fs-spell'},['é','è','ê','à','â','î','ô','ù','ç'].map(char=>btn(char,()=>{const s=input.selectionStart??input.value.length,e=input.selectionEnd??s;input.setRangeText(char,s,e,'end');input.focus()},'ng-secondary',{'aria-label':'Insert '+char})));
 const controls=el('div',{class:'ng-row fs-centered'},check,reveal);
 function grade(skip){
   if(round.graded)return;
   const typed=input.value.trim();if(!skip&&!typed){input.focus();return}
   const ok=!skip&&normalize(typed)===answer;round.graded=true;round.answered++;if(ok)round.right++;else round.missed.add(v.verb);
   const now=Date.now(),key=m+':'+v.verb,r=row(v,m).slice();r[0]++;if(ok){r[1]++;if(!r[3]||r[4]<=now){r[3]=Math.min(5,r[3]+1);r[4]=now+intervals[r[3]]}}else{r[3]=0;r[4]=now;r[5]=1;r[6]=now;if(repeat<2)round.queue.splice(Math.min(round.queue.length,round.i+4),0,{v,m,p,repeat:repeat+1})}r[2]=now;state.cards[key]=r;save();paintStats();
   const f=$('fs-flag');f.textContent=r[5]?'⚑ Unflag':'⚐ Flag';f.setAttribute('aria-pressed',String(!!r[5]));
   if(!ok)window.GrammarCapture?.record({title:'Future & conditional stems',mode:futureLabel(m),verb:v.verb,tense:futureLabel(m),prompt:stem?'Stem of '+v.verb:subjects[p]+' '+v.verb,answer:typed||'(not recalled)',expected:answer,correct:false,category:'irregular-stem'});
   input.disabled=true;accents.querySelectorAll('button').forEach(b=>b.disabled=true);
   feedback.className='ng-feedback '+(ok?'good':'bad');
   const exP=v.impersonal?2:stem?0:p;
   feedback.replaceChildren(el('strong',{},ok?'Correct!':'Answer: '+answer+(stem?'-':'')),el('p',{},v.verb+' → '+v.stem+'- · '+v.en),el('div',{class:'fs-feedback-pair'},el('span',{},'Future: '+phrase(v,'future',exP)),el('span',{},'Conditional: '+phrase(v,'conditional',exP))),!ok?el('p',{},'Repeat the stem and both forms aloud.'):null);
   controls.replaceChildren(btn('Next →',()=>{round.i++;question()},'ng-primary',{id:'fs-next'}));$('fs-next').focus();
 }
 input.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();grade(false)}});
 const meter=el('div',{class:'ng-meter'},el('span'));meter.firstChild.style.width=(100*round.i/round.queue.length)+'%';
 box.replaceChildren(panel(el('div',{class:'ng-test'},top,meter,el('p',{class:'fs-prompt'},stem?'Recall the shared stem':futureLabel(m)+' · '+subjects[p]),el('div',{class:'ng-word',lang:'fr'},v.verb),el('div',{class:'ng-translation'},v.en),!stem?el('p',{class:'fs-prompt'},(m==='future'?'Future plan: ':'Hypothetical situation: ')+subjects[p]+' ___ '+v.tail):null,input,accents,controls,feedback,el('p',{class:'fs-round-hint'},'Type '+(stem?'the stem only, including its final r.':'only the verb, not the subject.')+' Press Enter to check.'),btn('End round',()=>{if(confirm('End this round? Your answers are saved.')){finish()}},'ng-secondary'))));
 input.focus();
}
function finish(){round.finished=true;const missed=[...round.missed].map(v=>by[v]);box.replaceChildren(panel(el('h2',{},'Round complete'),el('p',{class:'ng-muted'},round.right+' / '+round.answered+' correct, including retries.'),el('div',{class:'ng-row'},missed.length?btn('Practise missed verbs ('+missed.length+')',()=>start(missed),'ng-primary'):null,btn('New round',()=>{round=null;setup()})),missed.length?el('ul',{class:'fs-list'},missed.map(v=>el('li',{},el('b',{},v.verb+' → '+v.stem+'-'),el('span',{},v.en)))):el('p',{},'No missed verbs in this round!')))}
function formulas(){return el('div',{class:'fs-formulas'},el('div',{class:'fs-formula'},el('b',{},'Futur simple'),el('p',{},'stem + ai, as, a, ons, ez, ont'),el('small',{},'je pourrai · nous pourrons')),el('div',{class:'fs-formula'},el('b',{},'Conditionnel présent'),el('p',{},'stem + ais, ais, ait, ions, iez, aient'),el('small',{},'je pourrais · nous pourrions')))}
function reference(){
 const search=el('input',{class:'ng-search',type:'search',placeholder:'Search infinitive, stem or meaning','aria-label':'Search stem table'}),table=el('div',{class:'ng-table-wrap'});
 function refresh(){const q=normalize(search.value);table.replaceChildren(el('table',{class:'ng-table'},el('thead',{},el('tr',{},['Infinitive','Stem','Meaning','Futur simple','Conditionnel présent','Family'].map(x=>el('th',{scope:'col'},x)))),el('tbody',{},verbs.filter(v=>[v.verb,v.stem,v.en,v.family].some(x=>normalize(x).includes(q))).map(v=>el('tr',{},el('td',{},v.verb),el('td',{class:'fs-accent'},v.stem+'-'),el('td',{},v.en),el('td',{},phrase(v,'future',v.impersonal?2:0)),el('td',{},phrase(v,'conditional',v.impersonal?2:0)),el('td',{},v.family))))))}
 search.addEventListener('input',refresh);refresh();
 box.replaceChildren(panel(el('h2',{},'Same stem. Different endings.'),formulas(),el('p',{},'Regular -er and -ir verbs generally keep the infinitive (parler → parler-, finir → finir-). Regular -re verbs drop the final e (vendre → vendr-). Even many irregular present-tense verbs follow that rule in the future: prendre → prendr-, lire → lir-, écrire → écrir-.'),el('p',{},'Learn families together: venir → viendr-, revenir → reviendr-, devenir → deviendr-; tenir → tiendr-, obtenir → obtiendr-. In the conditional past, use the conditional of avoir or être plus the past participle: j’aurais fait, je serais venu(e).'),el('p',{class:'ng-muted'},'Use the future for a prediction or plan, and the conditional for a hypothetical result or polite request: Si j’ai le temps, je viendrai. Si j’avais le temps, je viendrais.'),search,table,el('p',{class:'ng-sources'},el('a',{href:'https://www.laits.utexas.edu/tex/gr/taf3.html'},'UT Austin: future stems'),' · ',el('a',{href:'https://laits.utexas.edu/tex/gr/tac1.html'},'Conditional formation'),' · ',el('a',{href:'https://vitrinelinguistique.oqlf.gouv.qc.ca/24655/la-grammaire/le-verbe/conjugaison/formes-du-futur-simple'},'OQLF: spelling rules'))))
}
function progress(){
 const list=verbs.filter(v=>rows(v).some(r=>r[0]||r[5]));
 const heading=el('tr',{},['Verb','Stem recall','Future','Conditional','Flags'].map(x=>el('th',{scope:'col'},x)));
 const body=list.map(v=>{
   const score=m=>{const r=row(v,m);return el('td',{},r[0]?r[1]+'/'+r[0]+' correct · '+(r[4]<=Date.now()?'Due':'Level '+r[3]):'Not tried')};
   const flags=modes.filter(m=>row(v,m)[5]).map(m=>btn('Unflag '+futureLabel(m),()=>{const r=row(v,m).slice();r[5]=0;r[6]=Date.now();state.cards[m+':'+v.verb]=r;save();paintStats();progress()}));
   return el('tr',{},el('td',{},v.verb),...modes.map(score),el('td',{},flags));
 });
 const table=el('div',{class:'ng-table-wrap'},el('table',{class:'ng-table'},el('thead',{},heading),el('tbody',{},body)));
 box.replaceChildren(panel(el('h2',{},'Your saved progress'),el('p',{class:'ng-muted'},'Strong means three correct recalls at increasing intervals. Each mode is tracked separately. Flags remain until you remove them.'),el('div',{class:'ng-row'},btn('Review due',()=>{options.deck='due';options.family='all';tabTo('practice')},'ng-primary'),btn('Review flagged',()=>{options.deck='flagged';options.family='all';tabTo('practice')})),list.length?table:el('p',{},'No practice yet. Start with essential stems.')));
}
function render(){paintStats();if(tab==='practice')setup();else if(tab==='reference')reference();else progress()}
$('fs-count').textContent=verbs.length+' verbs';read();render();
})();
