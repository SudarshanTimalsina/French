(()=>{
  'use strict';
  const KEY='french-noun-gender-v1';
  const $=id=>document.getElementById(id);
  const box=$('ng-content'),tabs=$('ng-tabs');
  const blank=()=>[0,0,0,0,0,0,0]; // attempts, correct, lastAt, spaced streak, dueAt, flagged, flagAt
  const tidy=(v='')=>String(v).normalize('NFD').replace(/\p{M}/gu,'').replace(/œ/g,'oe').replace(/[’]/g,"'").toLowerCase().trim();
  const el=(tag,attrs={},...kids)=>{
    const n=document.createElement(tag);
    for(const [k,v] of Object.entries(attrs)){if(v==null||v===false)continue;if(k==='class')n.className=v;else if(k==='text')n.textContent=v;else if(k==='onclick')n.addEventListener('click',v);else if(k==='onchange')n.addEventListener('change',v);else if(k==='oninput')n.addEventListener('input',v);else if(k==='disabled')n.disabled=!!v;else if(k==='value')n.value=v;else n.setAttribute(k,String(v));}
    for(const a of kids.flat())if(a!=null)n.append(a instanceof Node?a:document.createTextNode(String(a)));
    return n;
  };
  const button=(label,fn,cls='ng-secondary',attrs={})=>el('button',{class:cls,type:'button',onclick:fn,...attrs},label);
  const fmt=n=>n.toLocaleString('en-CA'), now=()=>Date.now();
  const intervals=[0,1000*60*15,1000*60*60*12,1000*60*60*24,1000*60*60*24*3,1000*60*60*24*6];
  const rLabel=['Not reviewed','Learning','Recalling','Strong','Strong','Strong'];
  let state={cards:{}}, words=[], meta={}, by={}, tab='practice', round=null;
  let options={deck:'core',length:20,mode:'quiz',topic:'all'}, bank={search:'',theme:'all',gender:'all',status:'all',page:0};
  let reportTimer;
  const row=id=>state.cards[id]||blank();
  const validRow=r=>Array.isArray(r)&&r.length===7&&r.every(v=>Number.isSafeInteger(v)&&v>=0)&&r[0]>=r[1]&&r[3]<=5&&(r[5]===0||r[5]===1);
  const notice=(s)=>{$('ng-notice').textContent=s||'';$('ng-notice').hidden=!s;};
  function read(){
    try{
      const raw=JSON.parse(window.frenchProgressStorage.getItem(KEY)||'{}');
      state={cards:{}};
      if(raw.cards&&typeof raw.cards==='object')for(const [id,v] of Object.entries(raw.cards))if(by[id]&&validRow(v))state.cards[id]=v;
    }catch{state={cards:{}};notice('Could not read saved practice history. Try Account → Sync now or reload before starting.');}
  }
  function save(){try{window.frenchProgressStorage.setItem(KEY,JSON.stringify(state));return true;}catch{notice('Your latest drill could not be saved. Keep this page open and try Account → Sync now.');return false;}}
  const isDue=w=>{const r=row(w.id);return r[0]>0&&r[4]<=now();};
  const everWrong=w=>{const r=row(w.id);return r[0]>r[1];};
  const isFlag=w=>!!row(w.id)[5];
  const isStrong=w=>row(w.id)[3]>=3;
  const isNew=w=>row(w.id)[0]===0;
  function stats(){
    let attempted=0,correct=0,seen=0,strong=0,due=0,flagged=0;
    for(const w of words){const r=row(w.id);attempted+=r[0];correct+=r[1];seen+=r[0]?1:0;strong+=isStrong(w)?1:0;due+=isDue(w)?1:0;flagged+=isFlag(w)?1:0;}
    return{attempted,correct,seen,strong,due,flagged};
  }
  function paintStats(){
    const a=stats();
    const cards=[['Practised',fmt(a.seen)+' / '+fmt(words.length),'unique words'],['Strong',fmt(a.strong),'3 spaced correct recalls'],['Due for review',fmt(a.due),'seen words to revisit'],['Flagged',fmt(a.flagged),'until you unflag']];
    $('ng-stats').replaceChildren(...cards.map(([label,v,desc])=>el('div',{class:'ng-stat'},el('small',{},label),el('b',{},v),el('small',{},desc))));
  }
  function deckPool(deck=options.deck,topic=options.topic){
    let pool=words;
    if(deck==='core')pool=pool.filter(w=>w.rank<=meta.core);
    if(deck==='due')pool=pool.filter(isDue);
    if(deck==='flagged')pool=pool.filter(isFlag);
    if(deck==='wrong')pool=pool.filter(everWrong);
    if(deck==='tricky')pool=pool.filter(w=>w.tricky);
    if(topic!=='all')pool=pool.filter(w=>w.themes.includes(topic));
    return pool;
  }
  function setTab(t){tab=t;round=null;tabs.querySelectorAll('button').forEach(b=>b.dataset.tab===t?b.setAttribute('aria-current','page'):b.removeAttribute('aria-current'));render();}
  tabs.addEventListener('click',e=>{const b=e.target.closest('[data-tab]');if(b)setTab(b.dataset.tab);});
  const selector=(name,values,value,fn)=>{const s=el('select',{'aria-label':name,onchange:e=>fn(e.target.value)});for(const [v,label] of values){const o=el('option',{value:v},label);s.append(o);}s.value=String(value);return s;};
  const gridLabel=(name,field)=>el('label',{},name,field);
  const shuffle=a=>{a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;};
  const topics=()=>[['all','All topics'],...meta.themes.map(t=>[t,t])];
  const decks=[
    ['core','Core 250','Priority vocabulary from your practice material.'],
    ['all','All words','Every noun and meaning in the trainer.'],
    ['due','Due now','Spaced review of words you already attempted.'],
    ['flagged','Flagged words','Mistakes stay flagged until you remove them.'],
    ['wrong','Previously missed','Every word you have answered incorrectly.'],
    ['tricky','Tricky articles','Elisions, exceptions and same-spelling traps.']
  ];
  function setup(){
    const n=el('section',{class:'ng-panel'},el('h2',{},'Choose your drill'),el('p',{class:'ng-muted'},'Start with Core 250. Say un or une + the noun out loud before clicking, then check. Incorrect answers return later in the round and become flagged.'));
    const cards=el('div',{class:'ng-decks'},decks.map(([id,title,desc])=>el('button',{type:'button',class:'ng-deck','aria-pressed':String(options.deck===id),onclick:()=>{options.deck=id;setup();}},el('b',{},title),el('span',{},desc),el('small',{},fmt(deckPool(id,'all').length)+' cards'))));
    const form=el('div',{class:'ng-form'},
      gridLabel('Topic',selector('Topic',topics(),options.topic,v=>{options.topic=v;setup();})),
      gridLabel('Round size',selector('Round size',[[10,'10 nouns'],[20,'20 nouns'],[40,'40 nouns'],[80,'80 nouns'],[150,'150 nouns']],options.length,v=>{options.length=Number(v);setup();})),
      gridLabel('Mode',selector('Mode',[['quiz','Gender quiz · un / une'],['oral','Speak, reveal & self-check']],options.mode,v=>{options.mode=v;setup();}))
    );
    const pool=deckPool();n.append(cards,form,el('div',{class:'ng-row'},button('Start '+Math.min(pool.length,options.length)+' cards',start,'ng-primary',{disabled:pool.length===0}),el('span',{class:'ng-muted'},pool.length?fmt(pool.length)+' available in this selection.':'No cards match. Choose another topic or deck.')));
    n.append(el('p',{class:'ng-muted'},'Strong = three correct recalls at separate review intervals. A correct answer during the same session does not artificially increase the spacing streak. Your flashcard progress syncs with your account.'));
    box.replaceChildren(n);
  }
  function start(){
    const pool=deckPool();
    if(!pool.length)return;
    // Return to overdue / flagged difficult items first, then move through unseen
    // high-priority blocks. Shuffle the selected block so gender isn't predictable.
    const overdue=pool.filter(isDue).sort((a,b)=>row(a.id)[4]-row(b.id)[4]||a.rank-b.rank);
    const flagged=pool.filter(w=>!isDue(w)&&isFlag(w)&&row(w.id)[3]===0&&row(w.id)[0]>0);
    const fresh=pool.filter(w=>!isDue(w)&&!flagged.includes(w)&&isNew(w)).sort((a,b)=>a.rank-b.rank);
    const remaining=shuffle(pool.filter(w=>!overdue.includes(w)&&!flagged.includes(w)&&!fresh.includes(w)));
    const picked=[...overdue,...flagged,...fresh,...remaining].slice(0,options.length);
    round={queue:shuffle(picked).map(w=>w.id),index:0,original:picked.length,correct:0,wrong:0,repeats:{},missed:new Set(),done:false,revealed:false,answer:null};
    showQuestion();box.scrollIntoView({block:'nearest',behavior:'smooth'});
  }
  function attempt(correct){
    if(!round||round.done||round.answer!==null)return;
    const id=round.queue[round.index],r=row(id).slice(),at=now();
    r[0]++;if(correct)r[1]++;
    if(!correct){r[3]=0;r[4]=at+5*60*1000;r[5]=1;r[6]=at;round.wrong++;round.missed.add(id);
      const n=round.repeats[id]||0;if(n<2){round.repeats[id]=n+1;round.queue.splice(Math.min(round.queue.length,round.index+4),0,id);}
    }else{round.correct++;if(r[3]===0||r[4]<=at){r[3]=Math.min(5,r[3]+1);r[4]=at+intervals[r[3]];}}
    r[2]=at;state.cards[id]=r;save();round.answer=correct;round.revealed=true;
    paintStats();showQuestion();
  }
  function flag(w){const r=row(w.id).slice();r[5]=r[5]?0:1;r[6]=now();state.cards[w.id]=r;save();paintStats();if(tab==='practice'&&round&&!round.done)showQuestion();else render();}
  function advance(){if(!round||round.done||round.answer===null)return;round.index++;round.revealed=false;round.answer=null;if(round.index>=round.queue.length){round.done=true;results();}else showQuestion();}
  function speak(w){if(!('speechSynthesis' in window)){notice('French audio is not available in this browser. Say the phrase out loud yourself.');return;}try{speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(w.article);u.lang='fr-FR';u.rate=.9;speechSynthesis.speak(u);}catch{notice('Could not play audio. Please say the phrase aloud.');}}
  function showQuestion(){
    if(!round||round.done){results();return;}
    const w=by[round.queue[round.index]],r=row(w.id),answered=round.answer!==null,retry=(round.repeats[w.id]||0)>0;
    const root=el('section',{class:'ng-panel ng-test'},el('div',{class:'ng-test-top'},button('Exit round',()=>{round=null;setup();}),el('span',{},'Card '+(round.index+1)+' / '+round.queue.length+(retry?' · recovery':'')),button(isFlag(w)?'⚑ Unflag':'⚐ Flag',()=>flag(w),'ng-secondary ng-flag',{'aria-pressed':String(isFlag(w))})));
    const meter=el('div',{class:'ng-meter',role:'progressbar','aria-label':'Round progress','aria-valuemin':0,'aria-valuemax':100,'aria-valuenow':Math.round(100*round.index/round.queue.length)},el('span',{style:'width:'+Math.round(100*round.index/round.queue.length)+'%'}));root.append(meter,el('p',{class:'ng-prompt'},options.mode==='oral'?'Say the article and noun without looking up the answer.':'Masculine or feminine? Say the article + noun.'),el('div',{class:'ng-word',lang:'fr'},w.word),el('div',{class:'ng-translation'},w.en),el('p',{class:'ng-prompt'},w.themes[0]));
    if(options.mode==='quiz'){
      const make=(g,label,hint)=>{let cls='ng-choice';if(answered){if(g===w.g)cls+=' selected-right';else if(round.selected===g)cls+=' selected-wrong';}
        const b=el('button',{type:'button',class:cls,disabled:answered,onclick:()=>{round.selected=g;attempt(g===w.g);}},label,el('span',{},hint));return b;};
      root.append(el('div',{class:'ng-options'},make('m','un','Masculin · 1 or M'),make('f','une','Féminin · 2 or F')));
    }else if(!round.revealed){root.append(el('div',{class:'ng-row',style:'justify-content:center;margin:22px 0'},button('Reveal answer',()=>{round.revealed=true;showQuestion();},'ng-primary')));}
    if(answered||round.revealed){
      const feedback=el('div',{class:'ng-feedback '+(answered?(round.answer?'good':'bad'):'')},el('strong',{lang:'fr'},w.article+' · '+(w.g==='m'?'masculin':'féminin')),el('p',{},answered?(round.answer?'Correct. Say it aloud once more.':'Not quite. Repeat the correct article and noun aloud; this card will come back.'):'Compare with what you said aloud.'));
      if(w.hint)feedback.append(el('p',{},w.hint));
      if(w.phrase)feedback.append(el('p',{},el('b',{},'Useful phrase: '),el('span',{lang:'fr'},w.phrase)));
      else feedback.append(el('p',{},'Make one short sentence with this noun. Say it without looking.'));
      feedback.append(button('🔊 Hear the noun',()=>speak(w),'ng-secondary'));
      root.append(feedback);
      if(options.mode==='oral'&&!answered)root.append(el('div',{class:'ng-options'},button('I got the gender wrong',()=>attempt(false),'ng-secondary'),button('I got the gender right',()=>attempt(true),'ng-primary')));
    }
    if(answered)root.append(el('div',{class:'ng-next-row'},el('span',{class:'ng-muted'},'Round: '+round.correct+' correct · '+round.wrong+' missed'),button(round.index===round.queue.length-1?'Finish round':'Next card',advance,'ng-primary')));
    box.replaceChildren(root);
  }
  function results(){
    if(!round)return setup();let total=round.correct+round.wrong;
    const n=el('section',{class:'ng-panel ng-test'},el('h2',{},'Round complete'),el('div',{class:'ng-word'},Math.round(100*round.correct/Math.max(1,total))+'%'),el('p',{class:'ng-muted',style:'text-align:center'},round.correct+' correct · '+round.wrong+' missed · '+round.original+' unique starting cards (includes recovery attempts in the score).'));
    if(round.missed.size){n.append(el('h3',{},'Review these words'),el('div',{class:'ng-list'},[...round.missed].map(id=>{const w=by[id];return el('div',{class:'ng-list-row'},el('b',{lang:'fr'},w.article),el('span',{},w.en),button('🔊 Hear',()=>speak(w)));})));}
    n.append(el('div',{class:'ng-row',style:'margin-top:18px'},button('Another round',()=>{round=null;start();},'ng-primary'),button('Choose another deck',()=>{round=null;setup();}),button('Review flagged',()=>{round=null;options.deck='flagged';options.topic='all';setup();})));box.replaceChildren(n);
  }
  document.addEventListener('keydown',e=>{
    if(tab!=='practice'||!round||round.done||e.altKey||e.ctrlKey||e.metaKey||e.repeat||['INPUT','TEXTAREA','SELECT','BUTTON'].includes(e.target.tagName))return;
    if(round.answer===null&&options.mode==='quiz'){
      const k=e.key.toLowerCase();if(['1','m','2','f'].includes(k)){e.preventDefault();round.selected=['1','m'].includes(k)?'m':'f';attempt(round.selected===by[round.queue[round.index]].g);}
    }else if(round.answer!==null&&e.key==='Enter'){e.preventDefault();advance();}
  });
  function bankPool(){
    const q=tidy(bank.search);
    return words.filter(w=>(!q||tidy(w.word+' '+w.en).includes(q))&&(bank.theme==='all'||w.themes.includes(bank.theme))&&(bank.gender==='all'||w.g===bank.gender)&&(bank.status==='all'||(bank.status==='wrong'?everWrong(w):bank.status==='flagged'?isFlag(w):bank.status==='new'?isNew(w):bank.status==='due'?isDue(w):isStrong(w))));
  }
  function csv(list){
    const enc=x=>'"'+String(x).replaceAll('"','""')+'"';
    const rows=[['French noun','Gender','Definite article','English','Topic','Useful phrase'],...list.map(w=>[w.word,w.g==='m'?'masculine':'feminine',w.article,w.en,w.themes.join(' / '),w.phrase])];
    const url=URL.createObjectURL(new Blob(['\uFEFF'+rows.map(r=>r.map(enc).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}));
    const a=el('a',{href:url,download:'TCF-noun-genders.csv'});a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
  }
  function showBank(){
    const n=el('section',{class:'ng-panel'},el('h2',{},'Browse & learn every noun'),el('p',{class:'ng-muted'},'Learn the article with each noun, especially when l’ hides whether it is masculine or feminine. Core words appear first.'));
    const search=el('input',{type:'search',class:'ng-search',placeholder:'Search French or English…',value:bank.search,'aria-label':'Search nouns',oninput:e=>{bank.search=e.target.value;bank.page=0;paintTable();}});
    const fields=el('div',{class:'ng-form'},gridLabel('Topic',selector('Bank topic',topics(),bank.theme,v=>{bank.theme=v;bank.page=0;paintTable();})),gridLabel('Gender',selector('Bank gender',[['all','Both'],['m','Masculine'],['f','Feminine']],bank.gender,v=>{bank.gender=v;bank.page=0;paintTable();})),gridLabel('Status',selector('Bank status',[['all','All'],['new','Not practised'],['wrong','Previously missed'],['flagged','Flagged'],['due','Due'],['strong','Strong']],bank.status,v=>{bank.status=v;bank.page=0;paintTable();})));
    const list=el('div');n.append(search,fields,list);box.replaceChildren(n);
    function paintTable(){
      const pool=bankPool(),pages=Math.max(1,Math.ceil(pool.length/50));bank.page=Math.min(bank.page,pages-1);
      list.replaceChildren(el('div',{class:'ng-row',style:'justify-content:space-between;margin-bottom:12px'},el('span',{class:'ng-muted'},fmt(pool.length)+' nouns · page '+(bank.page+1)+' / '+pages),button('Download filtered CSV',()=>csv(pool))));
      const table=el('table',{class:'ng-table'},el('thead',{},el('tr',{},['Noun & article','English','Topic / phrase','Review'].map(h=>el('th',{scope:'col'},h)))));
      const body=el('tbody');
      for(const w of pool.slice(bank.page*50,(bank.page+1)*50)){
        body.append(el('tr',{},el('td',{},el('span',{class:'ng-gender '+w.g},w.g==='m'?'M':'F'),el('b',{lang:'fr'},w.article),w.rank<=meta.core?el('div',{class:'ng-muted',style:'font-size:12px'},'Core 250'):null),
          el('td',{},w.en),el('td',{},w.themes[0],w.phrase?el('div',{class:'ng-muted',lang:'fr'},w.phrase):null),el('td',{},button('🔊',()=>speak(w),'ng-secondary',{'aria-label':'Hear '+w.word}),button(isFlag(w)?'⚑':'⚐',()=>{const r=row(w.id).slice();r[5]=r[5]?0:1;r[6]=now();state.cards[w.id]=r;save();paintStats();paintTable();},'ng-secondary ng-flag',{'aria-label':isFlag(w)?'Unflag '+w.word:'Flag '+w.word,'aria-pressed':String(isFlag(w)),style:'margin-left:4px'}))));
      }
      table.append(body);list.append(el('div',{class:'ng-table-wrap'},table),el('div',{class:'ng-row',style:'justify-content:space-between;margin-top:12px'},button('Previous',()=>{bank.page--;paintTable();},'ng-secondary',{disabled:bank.page===0}),button('Next 50',()=>{bank.page++;paintTable();},'ng-secondary',{disabled:bank.page>=pages-1})));
    }
    paintTable();
  }
  const ruleData=[
    ['-tion / -sion','Usually feminine','une décision, une situation, une solution, une discussion','A useful tendency, not an absolute rule.'],
    ['-té / -tude','Often feminine','la qualité, la sécurité, la liberté, une habitude','Exceptions: le côté, le comité, le traité.'],
    ['-ance / -ence / -esse','Often feminine','une chance, une expérience, la richesse','Exception: le silence.'],
    ['-age','Usually masculine','un voyage, un message, un village, un logement','Exceptions: une image, une page, une plage, une cage.'],
    ['-ment / -isme','Usually masculine','un développement, un logement, un changement, le tourisme','Learn the full article, not only the ending.'],
    ['-eau','Often masculine','un bureau, un tableau, un bateau, un réseau','Exceptions: l’eau (f.), la peau.'],
    ['Final -e traps','Memorize the masculine traps','un problème, un thème, un système, un diplôme','The final e does not mean feminine.'],
    ['-eur','Mixed: learn the meaning','la chaleur, la douleur, la couleur, une erreur; un moteur, le bonheur','Do not assume -eur always means a male person.'],
    ['l’ hides the gender','Say un / une or learn m. / f.','l’école (f.), l’hôtel (m.), l’eau (f.), l’emploi (m.)','For mass nouns, use the correct partitive in a real sentence: de l’eau, du pain, de la farine.'],
    ['H aspiré','No elision; keep le / la','le héros, le hasard, la hauteur, la honte','Contrast l’homme, l’heure, l’hôtel. Learn aspirated h word by word.'],
    ['Same word, different gender','Meaning changes','le livre (book) / la livre (pound); le tour (turn) / la tour (tower); le poste (job) / la poste (post office)','The English hint is essential for these nouns.'],
    ['Possessives before vowels','Mon does not prove masculine','mon amie, mon école, mon adresse are feminine; mon bureau is masculine','Use ma before a consonant in a feminine word: ma voiture.'],
    ['People & plurals','Learn the specific form','un ami / une amie; un collègue / une collègue; une personne (f. regardless of sex)','Les, des and mes hide gender. Learn the singular when possible: la chaussure → les chaussures; les vacances (f. pl.).']
  ];
  function rules(){
    const n=el('section',{class:'ng-panel'},el('h2',{},'Learn patterns, not just a giant list'),el('p',{class:'ng-muted'},'French noun endings are tendencies, not guarantees. Recall article + noun as one chunk. Learn exceptions explicitly.'),el('div',{class:'ng-rules'},ruleData.map(([title,rule,ex,tip])=>el('article',{class:'ng-rule'},el('h3',{},title),el('b',{},rule),el('p',{lang:'fr'},ex),el('p',{},tip)))));
    n.append(el('div',{class:'ng-row',style:'margin-top:18px'},button('Practise tricky nouns',()=>{options.deck='tricky';options.topic='all';setTab('practice');},'ng-primary'),button('Download all noun cards',()=>csv(words))));
    box.replaceChildren(n);
  }
  function progress(){
    const s=stats(),n=el('section',{class:'ng-panel'},el('h2',{},'How you’re doing'),el('p',{class:'ng-muted'},'Progress is based on your own attempts. A strong card has at least three correct recalls at spaced intervals. Previous incorrect answers remain in your mistake pool.'));
    n.append(el('div',{class:'ng-row'},el('b',{},'Lifetime accuracy: '+(s.attempted?Math.round(s.correct/s.attempted*100)+'%':'No attempts yet')),el('span',{class:'ng-muted'},fmt(s.attempted)+' attempts · '+fmt(s.correct)+' correct')));
    n.append(el('div',{class:'ng-row',style:'margin:12px 0 16px'},button('Review due words',()=>{options.deck='due';options.topic='all';setTab('practice');},'ng-primary',{disabled:s.due===0}),button('Study flagged',()=>{options.deck='flagged';options.topic='all';setTab('practice');},'ng-secondary',{disabled:s.flagged===0})));
    n.append(el('h3',{},'Coverage by topic'),el('p',{class:'ng-muted'},'Some words appear in several relevant topics, but each word-and-gender card has one shared progress record.'));
    const listing=el('div',{class:'ng-list'});
    for(const t of meta.themes){const pool=words.filter(w=>w.themes.includes(t)),seen=pool.filter(w=>!isNew(w)).length,strong=pool.filter(isStrong).length,miss=pool.filter(everWrong).length;
      listing.append(el('div',{class:'ng-list-row'},el('b',{},t),el('span',{},seen+'/'+pool.length+' practised · '+strong+' strong · '+miss+' missed'),button('Practice',()=>{options.deck='all';options.topic=t;setTab('practice');})));}
    n.append(listing,el('h3',{},'Source & selection'),el('div',{class:'ng-sources'},el('p',{},meta.count+' manually curated word-and-meaning cards. '+meta.matched+' have surface-word or lemma matches in your practice banks. Matches are approximate (homographs can have different meanings); there is no official TCF noun list or guaranteed score.'),el('p',{},'Gender and inflection checked with ',el('a',{href:'https://www.lexique.org/databases/Lexique383/',target:'_blank',rel:'noopener noreferrer'},'Lexique 3'),', with manual sense distinctions; attribution: Boris New & Christophe Pallier, CC BY-SA 4.0. Practice topics follow ',el('a',{href:'https://www.france-education-international.fr/test/tcf-canada',target:'_blank',rel:'noopener noreferrer'},'France Éducation international’s TCF Canada overview'),'.')));
    box.replaceChildren(n);
  }
  function render(){paintStats();if(tab==='words')showBank();else if(tab==='rules')rules();else if(tab==='progress')progress();else if(round)round.done?results():showQuestion();else setup();}
  async function init(){
    box.replaceChildren(el('p',{class:'ng-muted'},'Loading your word bank…'));
    try{const res=await fetch('noun-gender-data.json');if(!res.ok)throw Error('bank unavailable');const data=await res.json();if(!Array.isArray(data.words)||data.words.length<500)throw Error('invalid bank');words=data.words;meta=data.meta;by=Object.fromEntries(words.map(w=>[w.id,w]));$('ng-count').textContent=fmt(words.length)+' cards';read();render();
    }catch{box.replaceChildren(el('p',{},'Could not load the trainer. Your saved progress has not been changed.'),button('Try again',init,'ng-primary'));}
  }
  init();
})();
