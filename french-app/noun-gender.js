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
  let options={deck:'production-core',length:20,mode:'definite',topic:'all',task:'all'}, bank={search:'',theme:'all',gender:'all',status:'all',page:0,task:'all'};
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
  const taskChoices=[['all','All speaking & writing tasks'],['s1','Speaking 1 · Introduce yourself'],['s2','Speaking 2 · Ask for information'],['s3','Speaking 3 · Defend a viewpoint'],['w1','Writing 1 · Messages & requests'],['w2','Writing 2 · Narrate & review experiences'],['w3','Writing 3 · Compare & argue']];
  const taskLabel=id=>taskChoices.find(x=>x[0]===id)?.[1]||id;
  const isProductionDeck=d=>d==='production'||d==='production-core';
  const phraseFor=(w,task='all')=>{
    const entries=Object.entries(w.productionPhrases||{});
    const preferred={s1:['self','recount','work','health'],s2:['ask','future','health'],s3:['argue','society','work','future','health','recount'],w1:['ask','self'],w2:['recount'],w3:['argue','society','work','future','health']}[task]||[];
    for(const k of preferred){const found=entries.find(e=>e[0]===k);if(found)return found[1];}
    return entries[0]?.[1]||w.phrase;
  };
  function deckPool(deck=options.deck,topic=options.topic,task=options.task){
    let pool=words;
    if(isProductionDeck(deck)){
      pool=pool.filter(w=>w.productionRank&&(deck!=='production-core'||w.productionRank<=meta.productionCore)&&(task==='all'||w.productionTasks.includes(task))).sort((a,b)=>a.productionRank-b.productionRank);
    }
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
    ['production-core','Speaking & writing core','320 high-utility nouns for expressing yourself. Recommended.'],
    ['production','Speaking & writing · all','628 task-based nouns and usable phrases.'],
    ['core','Comprehension core 250','Common nouns prioritised from reading/listening practice, plus foundational vocabulary.'],
    ['all','All words','Every noun and meaning in the trainer.'],
    ['due','Due now','Spaced review of words you already attempted.'],
    ['flagged','Flagged words','Mistakes stay flagged until you remove them.'],
    ['wrong','Previously missed','Every word you have answered incorrectly.'],
    ['tricky','Tricky articles','Elisions, exceptions and same-spelling traps.']
  ];
  function setup(){
    const n=el('section',{class:'ng-panel'},el('h2',{},'Choose your drill'),el('p',{class:'ng-muted'},'Choose Speaking & writing core to practise words you can actually use in your answers. Say the article + noun aloud, then use it in a short sentence. Comprehension core 250 is your original priority deck for reading and listening.'));
    const cards=el('div',{class:'ng-decks'},decks.map(([id,title,desc])=>el('button',{type:'button',class:'ng-deck','aria-pressed':String(options.deck===id),onclick:()=>{options.deck=id;options.topic='all';options.task='all';setup();}},el('b',{},title),el('span',{},desc),el('small',{},fmt(deckPool(id,'all','all').length)+' cards'))));
    const form=el('div',{class:'ng-form'},
      gridLabel('Topic',selector('Topic',topics(),options.topic,v=>{options.topic=v;setup();})),
      gridLabel('Round size',selector('Round size',[[10,'10 nouns'],[20,'20 nouns'],[40,'40 nouns'],[80,'80 nouns'],[150,'150 nouns']],options.length,v=>{options.length=Number(v);setup();})),
      gridLabel('Mode',selector('Mode',[['definite','Gender quiz · le / la'],['quiz','Gender quiz · un / une'],['oral','Speak, reveal & self-check']],options.mode,v=>{options.mode=v;setup();}))
    );
    if(isProductionDeck(options.deck))form.append(gridLabel('Expression task',selector('Expression task',taskChoices,options.task,v=>{options.task=v;setup();})));
    const pool=deckPool();n.append(cards,form,el('div',{class:'ng-row'},button('Start '+Math.min(pool.length,options.length)+' cards',start,'ng-primary',{disabled:pool.length===0}),el('span',{class:'ng-muted'},pool.length?fmt(pool.length)+' available in this selection.':'No cards match. Choose another topic or deck.')));
    n.append(el('p',{class:'ng-muted'},'Strong = three correct recalls at separate review intervals. A correct answer during the same session does not artificially increase the spacing streak. Your flashcard progress syncs with your account.'));
    box.replaceChildren(n);
  }
  function start(){
    const pool=deckPool();
    if(!pool.length)return;
    // Return to overdue / flagged difficult items first, then move through unseen
    // high-priority blocks. Shuffle the selected block so gender isn't predictable.
    const priority=w=>isProductionDeck(options.deck)?w.productionRank:w.rank;
    const overdue=pool.filter(isDue).sort((a,b)=>row(a.id)[4]-row(b.id)[4]||priority(a)-priority(b));
    const flagged=pool.filter(w=>!isDue(w)&&isFlag(w)&&row(w.id)[3]===0&&row(w.id)[0]>0);
    const fresh=pool.filter(w=>!isDue(w)&&!flagged.includes(w)&&isNew(w)).sort((a,b)=>priority(a)-priority(b));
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
  function speak(w,text=w.article){if(!('speechSynthesis' in window)){notice('French audio is not available in this browser. Say the phrase out loud yourself.');return;}try{speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(text);u.lang='fr-FR';u.rate=.9;speechSynthesis.speak(u);}catch{notice('Could not play audio. Please say the phrase aloud.');}}
  function showQuestion(){
    if(!round||round.done){results();return;}
    const w=by[round.queue[round.index]],r=row(w.id),answered=round.answer!==null,retry=(round.repeats[w.id]||0)>0;
    const root=el('section',{class:'ng-panel ng-test'},el('div',{class:'ng-test-top'},button('Exit round',()=>{round=null;setup();}),el('span',{},'Card '+(round.index+1)+' / '+round.queue.length+(retry?' · recovery':'')),button(isFlag(w)?'⚑ Unflag':'⚐ Flag',()=>flag(w),'ng-secondary ng-flag',{'aria-pressed':String(isFlag(w))})));
    const meter=el('div',{class:'ng-meter',role:'progressbar','aria-label':'Round progress','aria-valuemin':0,'aria-valuemax':100,'aria-valuenow':Math.round(100*round.index/round.queue.length)},el('span',{style:'width:'+Math.round(100*round.index/round.queue.length)+'%'}));root.append(meter,el('p',{class:'ng-prompt'},options.mode==='oral'?'Say the article and noun without looking up the answer.':options.mode==='definite'?(w.article.startsWith('l’')?'This noun takes l’. Choose its underlying gender: le or la.':'Choose le or la and say the whole noun aloud.'):'Masculine or feminine? Say the article + noun.'),el('div',{class:'ng-word',lang:'fr'},w.word),el('div',{class:'ng-translation'},w.en),el('p',{class:'ng-prompt'},isProductionDeck(options.deck)&&options.task!=='all'?taskLabel(options.task):w.themes[0]));
    if(options.mode==='quiz'||options.mode==='definite'){
      const make=(g,label,hint)=>{let cls='ng-choice';if(answered){if(g===w.g)cls+=' selected-right';else if(round.selected===g)cls+=' selected-wrong';}
        const b=el('button',{type:'button',class:cls,disabled:answered,onclick:()=>{round.selected=g;attempt(g===w.g);}},label,el('span',{},hint));return b;};
      const definite=options.mode==='definite';
      root.append(el('div',{class:'ng-options'},make('m',definite?'le':'un','Masculin · 1 or M'),make('f',definite?'la':'une','Féminin · 2 or F')));
    }else if(!round.revealed){root.append(el('div',{class:'ng-row',style:'justify-content:center;margin:22px 0'},button('Reveal answer',()=>{round.revealed=true;showQuestion();},'ng-primary')));}
    if(answered||round.revealed){
      const feedback=el('div',{class:'ng-feedback '+(answered?(round.answer?'good':'bad'):'')},el('strong',{lang:'fr'},w.article+' · '+(w.g==='m'?'masculin':'féminin')),el('p',{},answered?(round.answer?'Correct. Say it aloud once more.':'Not quite. Repeat the correct article and noun aloud; this card will come back.'):'Compare with what you said aloud.'));
      if(options.mode==='definite'&&w.article.startsWith('l’'))feedback.append(el('p',{},'The definite article is l’ here. Its underlying gender is '+(w.g==='m'?'masculine (le)':'feminine (la)')+'.'));
      if(w.hint)feedback.append(el('p',{},w.hint));
      const phrase=isProductionDeck(options.deck)?phraseFor(w,options.task):w.phrase;
      if(phrase)feedback.append(el('p',{},el('b',{},'Useful phrase: '),el('span',{lang:'fr'},phrase)));
      if(isProductionDeck(options.deck))feedback.append(el('p',{},'Now say or write one original sentence with the noun and phrase. The score checks gender, not the quality of your sentence.'));
      else if(!phrase)feedback.append(el('p',{},'Make one short sentence with this noun. Say it without looking.'));
      feedback.append(el('div',{class:'ng-row'},button('🔊 Hear the noun',()=>speak(w),'ng-secondary'),phrase?button('🔊 Hear the phrase',()=>speak(w,phrase),'ng-secondary'):null));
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
    if(round.answer===null&&(options.mode==='quiz'||options.mode==='definite')){
      const k=e.key.toLowerCase();if(['1','m','2','f'].includes(k)){e.preventDefault();round.selected=['1','m'].includes(k)?'m':'f';attempt(round.selected===by[round.queue[round.index]].g);}
    }else if(round.answer!==null&&e.key==='Enter'){e.preventDefault();advance();}
  });
  function bankPool(){
    const q=tidy(bank.search);
    return words.filter(w=>(!q||tidy(w.word+' '+w.en).includes(q))&&(bank.task==='all'||(bank.task==='production'?!!w.productionRank:w.productionTasks?.includes(bank.task)))&&(bank.theme==='all'||w.themes.includes(bank.theme))&&(bank.gender==='all'||w.g===bank.gender)&&(bank.status==='all'||(bank.status==='wrong'?everWrong(w):bank.status==='flagged'?isFlag(w):bank.status==='new'?isNew(w):bank.status==='due'?isDue(w):isStrong(w))));
  }
  function csv(list){
    const enc=x=>'"'+String(x).replaceAll('"','""')+'"';
    const rows=[['French noun','Gender','Definite article','English','Topic','Useful phrase','Speaking/writing tasks','Production phrases'],...list.map(w=>[w.word,w.g==='m'?'masculine':'feminine',w.article,w.en,w.themes.join(' / '),w.phrase,(w.productionTasks||[]).map(taskLabel).join(' / '),Object.values(w.productionPhrases||{}).join(' / ')])];
    const url=URL.createObjectURL(new Blob(['\uFEFF'+rows.map(r=>r.map(enc).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}));
    const a=el('a',{href:url,download:'TCF-noun-genders.csv'});a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
  }
  function showBank(){
    const n=el('section',{class:'ng-panel'},el('h2',{},'Browse & learn every noun'),el('p',{class:'ng-muted'},'Search French or English, or filter by expression task. The original comprehension core remains at the top; the task filter shows active speaking and writing vocabulary.'));
    const search=el('input',{type:'search',class:'ng-search',placeholder:'Search French or English…',value:bank.search,'aria-label':'Search nouns',oninput:e=>{bank.search=e.target.value;bank.page=0;paintTable();}});
    const fields=el('div',{class:'ng-form'},gridLabel('Topic',selector('Bank topic',topics(),bank.theme,v=>{bank.theme=v;bank.page=0;paintTable();})),gridLabel('Gender',selector('Bank gender',[['all','Both'],['m','Masculine'],['f','Feminine']],bank.gender,v=>{bank.gender=v;bank.page=0;paintTable();})),gridLabel('Status',selector('Bank status',[['all','All'],['new','Not practised'],['wrong','Previously missed'],['flagged','Flagged'],['due','Due'],['strong','Strong']],bank.status,v=>{bank.status=v;bank.page=0;paintTable();})));
    fields.append(gridLabel('Expression task',selector('Bank expression task',[['all','All vocabulary'],['production','All speaking & writing'],...taskChoices.slice(1)],bank.task,v=>{bank.task=v;bank.page=0;paintTable();})));const list=el('div');n.append(search,fields,list);box.replaceChildren(n);
    function paintTable(){
      const pool=bankPool();if(bank.task!=='all')pool.sort((a,b)=>a.productionRank-b.productionRank);const pages=Math.max(1,Math.ceil(pool.length/50));bank.page=Math.min(bank.page,pages-1);
      list.replaceChildren(el('div',{class:'ng-row',style:'justify-content:space-between;margin-bottom:12px'},el('span',{class:'ng-muted'},fmt(pool.length)+' nouns · page '+(bank.page+1)+' / '+pages),button('Download filtered CSV',()=>csv(pool))));
      const table=el('table',{class:'ng-table'},el('thead',{},el('tr',{},['Noun & article','English','Topic / phrase','Review'].map(h=>el('th',{scope:'col'},h)))));
      const body=el('tbody');
      for(const w of pool.slice(bank.page*50,(bank.page+1)*50)){
        body.append(el('tr',{},el('td',{},el('span',{class:'ng-gender '+w.g},w.g==='m'?'M':'F'),el('b',{lang:'fr'},w.article),w.rank<=meta.core?el('div',{class:'ng-muted',style:'font-size:12px'},'Comprehension core'):null,w.productionRank&&w.productionRank<=meta.productionCore?el('div',{class:'ng-muted',style:'font-size:12px'},'Expression core'):null),
          el('td',{},w.en),el('td',{},w.themes[0],(bank.task!=='all'?phraseFor(w,bank.task):w.phrase)?el('div',{class:'ng-muted',lang:'fr'},bank.task!=='all'?phraseFor(w,bank.task):w.phrase):null,w.productionTasks?el('div',{class:'ng-muted',style:'font-size:12px'},w.productionTasks.map(id=>id.toUpperCase()).join(' · ')):null),el('td',{},button('🔊',()=>speak(w),'ng-secondary',{'aria-label':'Hear '+w.word}),button(isFlag(w)?'⚑':'⚐',()=>{const r=row(w.id).slice();r[5]=r[5]?0:1;r[6]=now();state.cards[w.id]=r;save();paintStats();paintTable();},'ng-secondary ng-flag',{'aria-label':isFlag(w)?'Unflag '+w.word:'Flag '+w.word,'aria-pressed':String(isFlag(w)),style:'margin-left:4px'}))));
      }
      table.append(body);list.append(el('div',{class:'ng-table-wrap'},table),el('div',{class:'ng-row',style:'justify-content:space-between;margin-top:12px'},button('Previous',()=>{bank.page--;paintTable();},'ng-secondary',{disabled:bank.page===0}),button('Next 50',()=>{bank.page++;paintTable();},'ng-secondary',{disabled:bank.page>=pages-1})));
    }
    paintTable();
  }
  // Reference tables: these are mnemonic spelling tendencies, not universal rules.
  const patternRows=[
    ['-ment','Masculine','un gouvernement, un logement, un changement, un paiement, un abonnement','une jument (not the productive suffix -ment)'],
    ['-age','Masculine','un voyage, un message, un village, un fromage, un avantage, un stage, un âge','une image, une page, une plage, une cage, une nage, une rage'],
    ['-eau','Masculine','un bureau, un tableau, un bateau, un cadeau, un réseau, un château, un niveau','l’eau (f.), la peau'],
    ['-isme','Masculine','le tourisme, le réalisme, le racisme, le mécanisme, le capitalisme','No common exception to memorize for this suffix.'],
    ['-ier','Masculine tendency','un dossier, un quartier, un métier, un calendrier, un panier, un chantier','Do not confuse -ier with -ière (une frontière, une manière).'],
    ['-oir','Masculine tendency','un miroir, un couloir, un devoir, un espoir, un pouvoir, un soir','Do not confuse -oir with -oire (une histoire, une mémoire).'],
    ['-al','Masculine tendency','un journal, un animal, un festival, un hôpital, un signal','No common exception in this example group. Contrast feminine nouns ending in -ale.'],
    ['-tion / -sion','Feminine','une situation, une décision, une solution, une formation, une discussion, une autorisation','un bastion (spelling only). Other -ion words can be masculine: un avion, un camion.'],
    ['-té','Feminine tendency','la santé, la qualité, la liberté, la sécurité, une activité, une possibilité','un été, un côté, un comité, un traité, un arrêté, un pâté'],
    ['-tude','Feminine','une habitude, une attitude, une étude, une inquiétude, une certitude, une solitude','A strong tendency; still learn the article.'],
    ['-ance','Feminine','une connaissance, une assurance, une naissance, une distance, une chance, une confiance','A strong tendency; learn the full noun.'],
    ['-ence','Feminine','une différence, une expérience, une présence, une absence, une urgence, une compétence','le silence'],
    ['-esse','Feminine','une adresse, une richesse, une vitesse, une jeunesse, une promesse, une faiblesse','A strong tendency; not every similar spelling is this suffix.'],
    ['-ure','Feminine tendency','une facture, une voiture, une culture, une ouverture, une fermeture, une mesure, une blessure','un murmure, le mercure'],
    ['-ée','Feminine tendency','une année, une journée, une soirée, une idée, une arrivée, une entrée','un musée, un lycée, un trophée, un apogée'],
    ['-ette','Feminine tendency','une recette, une assiette, une baguette, une serviette, une tablette, une étiquette','un squelette'],
    ['-ie','Feminine tendency','une vie, une économie, une industrie, une maladie, une pharmacie, une sortie','un génie, un incendie, un parapluie'],
    ['-té / -é (contrast)','Mixed when written -é','la liberté, la société, la beauté / un marché, un café, un résumé, un congé','Do not use the single letter é as a feminine rule.'],
    ['-eur','Mixed','la chaleur, la couleur, la douleur, une erreur, une valeur / un moteur, le bonheur, un ordinateur','Learn by meaning. Person nouns may have separate feminine forms.'],
    ['-on','Mixed','une maison, une raison, une saison, une chanson, une leçon / un salon, un camion, un ballon, un bouton','The ending -on alone is not enough.'],
    ['-ique','Mixed','la musique, la politique, une technique / le plastique, le numérique, un graphique','Gender depends on the noun and sometimes its meaning.'],
    ['Final -e','Mixed','une table, une voiture, une école / un problème, un système, un thème, un programme','The letter e does not prove feminine.']
  ];
  const exceptionRows=[
    ['Looks masculine: -age','une image, une page, une plage, une cage, une nage, une rage'],
    ['Looks masculine: -eau','l’eau (f.), la peau'],
    ['Looks feminine: -té','un été, un côté, un comité, un traité, un pâté, un arrêté'],
    ['Looks feminine: -ée','un musée, un lycée, un trophée, un apogée'],
    ['Looks feminine: -ure / -ence / -ette','un murmure, le mercure, le silence, un squelette'],
    ['Looks feminine: -ie','un génie, un incendie, un parapluie'],
    ['Masculine words with a final -e','un problème, un système, un programme, un thème, un diplôme, un service, un modèle, un domaine, un rôle, un manque, un risque, un exemple, un article, un texte, un compte, un groupe, un échange'],
    ['Feminine words without a final -e','la main, la fin, la nuit, la voix, la paix, la fois, la loi, la foi, la soif, la faim, la peur, la fleur, la sœur, la mer, la clé, la forêt, la dent, la chanson, la leçon, la raison, la maison'],
    ['Vowel or silent h: masculine','un emploi, un entretien d’embauche, un avis, un accord, un accès, un achat, un endroit, un appareil, un outil, un hôtel, un hôpital, un homme, un hiver'],
    ['Vowel or silent h: feminine','une école, une adresse, une amie, une erreur, une occasion, une offre, une annonce, une économie, une ambiance, une aide, une heure, une habitude, une histoire, une information']
  ];
  const topicRows=[
    ['Family & personal life','un père, un frère, un mari, un fils, un garçon, un voisin, un ami','une mère, une sœur, une femme, une fille, une voisine, une amie, une famille, une personne','mon père / ma mère; mon amie'],
    ['Home & accommodation','un appartement, un logement, un immeuble, un salon, un balcon, un loyer, un étage, un bureau','une maison, une chambre, une cuisine, une salle, une fenêtre, une porte, une adresse','chercher un logement; visiter une maison'],
    ['Work & employment','un travail, un emploi, un métier, un salaire, un contrat, un entretien, un collègue, un poste','une entreprise, une carrière, une réunion, une tâche, une compétence, une expérience, une collègue','postuler à un emploi; avoir une expérience'],
    ['Education & learning','un cours, un examen, un diplôme, un étudiant, un exercice, un manuel, un devoir','une école, une université, une formation, une classe, une leçon, une matière, une note, une étudiante','passer un examen; suivre une formation'],
    ['Travel & transport','un voyage, un billet, un train, un bus, un avion, un aéroport, un trajet, un véhicule','une voiture, une gare, une station, une route, une destination, une réservation, une valise','prendre le train; faire une réservation'],
    ['Shopping & services','un magasin, un supermarché, un prix, un produit, un achat, un remboursement, un reçu','une boutique, une facture, une réduction, une commande, une livraison, une garantie, une dépense','demander un remboursement; payer une facture'],
    ['Food & restaurants','un restaurant, un repas, un plat, un menu, un dessert, un fromage, un légume','une boisson, une salade, une soupe, une recette, une assiette, une table, une addition','commander un plat; demander l’addition'],
    ['Health & wellbeing','un médecin, un rendez-vous, un traitement, un médicament, un symptôme, un hôpital','une maladie, une douleur, une blessure, une ordonnance, une pharmacie, une consultation, la santé','prendre un rendez-vous; suivre une ordonnance'],
    ['Money & administration','un compte, un budget, un impôt, un permis, un formulaire, un document, un dossier, un gouvernement','une banque, une carte, une taxe, une assurance, une demande, une autorisation, une démarche, une aide','remplir un formulaire; faire une demande'],
    ['Technology & media','un ordinateur, un téléphone, un écran, un site, un réseau, un message, un fichier, un article','une application, une connexion, une donnée, une information, une nouvelle, une image, une vidéo','envoyer un message; télécharger une application'],
    ['Environment & society','un climat, un déchet, un paysage, un quartier, un citoyen, un changement, un débat','une pollution, une ressource, une énergie, une forêt, une population, une société, une loi, une mesure','protéger l’environnement; réduire la pollution'],
    ['Opinions & arguments','un avis, un argument, un avantage, un inconvénient, un exemple, un problème, un risque, un effet','une opinion, une raison, une idée, une conséquence, une solution, une décision, une possibilité, une priorité','présenter un argument; proposer une solution'],
    ['Leisure & culture','un sport, un film, un livre, un concert, un musée, un spectacle, un loisir','une activité, la musique, une chanson, une exposition, une bibliothèque, une fête, une visite','lire un livre; visiter une exposition'],
    ['Time & daily routine','un jour, un matin, un soir, un mois, un an, un moment, un horaire','une journée, une matinée, une soirée, une semaine, une année, une heure, une minute','un jour de congé; une journée chargée']
  ];
  const meaningRows=[
    ['livre','le livre — book','la livre — pound (weight or currency)'],
    ['tour','le tour — turn, circuit','la tour — tower'],
    ['poste','le poste — job or position','la poste — postal service'],
    ['mémoire','le mémoire — academic dissertation','la mémoire — memory'],
    ['mode','le mode — method; un mode de transport, un mode de vie','la mode — fashion; suivre la mode'],
    ['manche','le manche — handle','la manche — sleeve or round'],
    ['page','le page — historical attendant','la page — page of a book'],
    ['voile','le voile — veil','la voile — sail'],
    ['moule','le moule — mould','la moule — mussel'],
    ['critique','le critique — male critic','la critique — criticism or female critic'],
    ['garde','le garde — male guard','la garde — custody or female guard'],
    ['espace','un espace — space','une espace — typographic space']
  ];
  const agreementRows=[
    ['Subject and noun are separate','Elle est entrée dans le bureau. / Il est entré dans la maison.','Entrée/entré agrees with the subject using être; bureau and maison have their own gender.'],
    ['Adjective agreement','un nouvel emploi / une nouvelle expérience; un problème important / une décision importante','The adjective follows the noun it describes, not the speaker.'],
    ['Possessive + vowel','mon amie / mon école / mon adresse; ma sœur / ma voiture','Mon, ton, son replace ma, ta, sa before a feminine vowel or silent h. They do not make the noun masculine.'],
    ['Demonstrative','ce bureau / cet emploi / cet hôtel / cette école / ces maisons','Cet is masculine before vowel or silent h. Cette is feminine.'],
    ['Partitives & prepositions','du pain / de la farine / de l’eau; au bureau / à la maison / à l’école; du bureau / de la maison','du = de + le and au = à + le; de la and à la are feminine; l’ hides gender.'],
    ['COD with avoir','J’ai acheté une voiture. → Je l’ai achetée. / J’ai acheté un vélo. → Je l’ai acheté.','A past participle agrees with a preceding direct object (COD), not an indirect object (COI).'],
    ['COI contrast','J’ai parlé à ma sœur. → Je lui ai parlé.','Lui replaces à + person here; no past participle agreement with this COI.'],
    ['Same person, differing noun gender','une personne (f.) / un individu (m.); un collègue / une collègue','Some nouns have fixed grammatical gender; others change article with the referent.'],
    ['Elision & aspirated h','l’homme (m.), l’heure (f.), l’hôtel (m.) / le héros, le hasard, la hauteur, la honte','Vowels and silent h take l’; aspirated h blocks elision. Learn h words individually.'],
    ['Plural hides gender','le travail → les travaux; la chaussure → les chaussures; les vacances (f. pl.)','Les, des, mes and ces don’t tell you gender; learn the singular where one exists.'],
    ['Word family: new noun, new gender','le travail / la travailleuse; le changement / la modification; le développement / la croissance','Related words may have different genders. Memorize each noun with its own article.']
  ];
  function referenceTable(title,desc,heads,rows){
    return el('section',{style:'margin-top:24px;min-width:0'},el('h3',{},title),el('p',{class:'ng-muted'},desc),
      el('div',{class:'ng-table-wrap',tabindex:'0',role:'region','aria-label':title},
        el('table',{class:'ng-table',style:'min-width: 600px'},el('thead',{},el('tr',{},heads.map(h=>el('th',{scope:'col'},h)))),
          el('tbody',{},rows.map(r=>el('tr',{},el('th',{scope:'row',style:'font-weight:700;color:var(--ui-ink)'},r[0]),...r.slice(1).map(v=>el('td',{},v))))))));
  }
  function rules(){
    const n=el('section',{class:'ng-panel',style:'min-width:0'},el('h2',{},'Noun gender reference'),el('p',{class:'ng-muted'},'Learn these patterns first, then practise the high-frequency nouns. Endings are clues, never guarantees. There are many exceptions; the words below are useful examples, not an exhaustive dictionary or an official TCF list.'));
    n.append(referenceTable('1. Common endings','Read across: ending → likely gender → examples → exceptions. Pay special attention to mixed endings.',['Ending','Likely gender','Examples','Exceptions / traps'],patternRows),
      referenceTable('2. Exceptions and words worth memorizing','Start with these common traps. Some break an ending tendency; others simply show why spelling or l’ can mislead you.',['Pattern or trap','Learn these with the article'],exceptionRows),
      referenceTable('3. TCF vocabulary by situation','Practise these article + noun chunks aloud. Themes cover common everyday, workplace and discussion situations.',['Topic','Masculine nouns','Feminine nouns','Useful phrases'],topicRows),
      referenceTable('4. Same spelling, different gender or meaning','Learn the meaning as well as the article. Some people nouns vary with the person.',['Word','Masculine meaning','Feminine meaning'],meaningRows),
      referenceTable('5. Use gender correctly in sentences','Gender matters for articles, adjectives, possessives, COD agreement and more. These examples connect your vocabulary to speaking and writing.',['Grammar point','French examples','What to notice'],agreementRows),
      el('p',{class:'ng-muted'},'Further reference: ',el('a',{href:'https://vitrinelinguistique.oqlf.gouv.qc.ca/21852/la-grammaire/le-nom/genre-des-noms/noms-masculins-se-terminant-en-8209ee',target:'_blank',rel:'noopener noreferrer'},'OQLF: nouns ending in -ée'),'; ',el('a',{href:'https://vitrinelinguistique.oqlf.gouv.qc.ca/23772/la-grammaire/le-nom/genre-des-noms/noms-feminins-employes-indument-au-masculin',target:'_blank',rel:'noopener noreferrer'},'commonly confused feminine nouns'),'; ',el('a',{href:'https://vitrinelinguistique.oqlf.gouv.qc.ca/23771/la-grammaire/le-nom/genre-des-noms/noms-masculins-employes-indument-au-feminin',target:'_blank',rel:'noopener noreferrer'},'commonly confused masculine nouns'),'.'));
    n.append(el('div',{class:'ng-row',style:'margin-top:18px'},button('Practise speaking & writing core',()=>{options.deck='production-core';options.topic='all';options.task='all';setTab('practice');},'ng-primary'),button('Practise tricky nouns',()=>{options.deck='tricky';options.topic='all';setTab('practice');}),button('Browse all nouns',()=>setTab('words')),button('Download all noun cards',()=>csv(words))));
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
    n.append(listing);
    const productionList=el('div',{class:'ng-list'});
    for(const [id,label] of taskChoices.slice(1)){
      const pool=words.filter(w=>w.productionTasks?.includes(id)),seen=pool.filter(w=>!isNew(w)).length,strong=pool.filter(isStrong).length;
      productionList.append(el('div',{class:'ng-list-row'},el('b',{},label),el('span',{},seen+'/'+pool.length+' practised · '+strong+' strong'),button('Practice',()=>{options.deck='production';options.topic='all';options.task=id;setTab('practice');})));
    }
    n.append(el('h3',{},'Speaking & writing coverage'),el('p',{class:'ng-muted'},'One card can belong to several tasks. Progress is shared, so you never have to start again for a different task.'),productionList,el('h3',{},'Source & selection'),el('div',{class:'ng-sources'},el('p',{},meta.count+' manually curated word-and-meaning cards. '+meta.matched+' have surface-word or lemma matches in your practice banks. Matches are approximate (homographs can have different meanings); there is no official TCF noun list or guaranteed score.'),el('p',{},'Gender and inflection checked with ',el('a',{href:'https://www.lexique.org/databases/Lexique383/',target:'_blank',rel:'noopener noreferrer'},'Lexique 3'),', with manual sense distinctions; attribution: Boris New & Christophe Pallier, CC BY-SA 4.0. Practice topics follow ',el('a',{href:'https://www.france-education-international.fr/test/tcf-canada',target:'_blank',rel:'noopener noreferrer'},'France Éducation international’s TCF Canada overview'),'.'),el('p',{},'Production vocabulary: '+meta.productionCount+' cards, including '+meta.productionNew+' newly added nouns and re-usable phrases. Selected for communicative needs of the six speaking/writing tasks, drawing on '+meta.productionPromptsReviewed+' local practice prompts, ',el('a',{href:'https://www.france-education-international.fr/test/exemples-epreuves-tcf',target:'_blank',rel:'noopener noreferrer'},'official TCF examples'),', and ',el('a',{href:'https://www.coe.int/en/web/common-european-framework-reference-languages/table-3-cefr-3.3-common-reference-levels-qualitative-aspects-of-spoken-language-use',target:'_blank',rel:'noopener noreferrer'},'CEFR B2 communicative goals'),'. Priority here is producing useful phrases and clear sentences, not memorising an official noun list.')));
    box.replaceChildren(n);
  }
  function render(){paintStats();if(tab==='words')showBank();else if(tab==='rules')rules();else if(tab==='progress')progress();else if(round)round.done?results():showQuestion();else setup();}
  async function init(){
    box.replaceChildren(el('p',{class:'ng-muted'},'Loading your word bank…'));
    try{const res=await fetch('noun-gender-data.json?v=2');if(!res.ok)throw Error('bank unavailable');const data=await res.json();if(!Array.isArray(data.words)||data.words.length<500)throw Error('invalid bank');words=data.words;meta=data.meta;by=Object.fromEntries(words.map(w=>[w.id,w]));$('ng-count').textContent=fmt(words.length)+' cards';read();render();
    }catch{box.replaceChildren(el('p',{},'Could not load the trainer. Your saved progress has not been changed.'),button('Try again',init,'ng-primary'));}
  }
  init();
})();
