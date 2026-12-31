(() => {
  'use strict';
  const levels = ['A1','A2','B1','B2','C1','C2'];
  const descriptions = {A1:'Beginner',A2:'Elementary',B1:'Intermediate',B2:'Upper intermediate',C1:'Advanced',C2:'Proficient'};
  const prefix = 'french-graded-reading-v1-';
  const root = document.getElementById('gr-root'), notice = document.getElementById('gr-notice');
  const $ = id => document.getElementById(id);
  const make = (tag,attrs={},...children) => {
    const node=document.createElement(tag);
    for (const [key,value] of Object.entries(attrs)) {
      if (value===undefined||value===null||value===false) continue;
      if (key==='class') node.className=value;
      else if (key.startsWith('on')) node.addEventListener(key.slice(2),value);
      else if (key==='disabled') node.disabled=!!value;
      else node.setAttribute(key,String(value));
    }
    for(const child of children.flat(Infinity)) {
      if(child===undefined||child===null||child===false) continue;
      node.append(child instanceof Node ? child : document.createTextNode(String(child)));
    }
    return node;
  };
  const button=(label,fn,attrs={})=>make('button',{type:'button',class:'gr-btn',onclick:fn,...attrs},label);
  const link=(label,href,attrs={})=>make('a',{class:'gr-btn',href,...attrs},label);
  const notify=message=>{notice.textContent=message||'';notice.hidden=!message};
  const safeParse=value=>{try{const v=JSON.parse(value||'{}');return v&&typeof v==='object'&&!Array.isArray(v)?v:{}}catch{return {}}};
  const keyFor=level=>prefix+level.toLowerCase();
  const validRecord=(row,level)=>Array.isArray(row)&&row.length===5&&typeof row[0]==='string'&&new RegExp('^'+level.toLowerCase()+'-\\d{2,3}$').test(row[0])&&Number.isSafeInteger(row[1])&&row[1]>=0&&Number.isSafeInteger(row[2])&&Number.isSafeInteger(row[3])&&row[3]>0&&row[2]>=0&&row[2]<=row[3]&&Array.isArray(row[4])&&row[4].length===row[3]&&row[4].every(x=>Number.isInteger(x)&&x>=0&&x<=3);
  const section=level=>safeParse(window.frenchProgressStorage?.getItem(keyFor(level)));
  const attempts=level=>Object.entries(section(level)).filter(([,r])=>validRecord(r,level)).map(([id,r])=>({id,passage:r[0],at:r[1],score:r[2],total:r[3],choices:r[4]})).sort((a,b)=>b.at-a.at||a.id.localeCompare(b.id));
  const allAttempts=()=>levels.flatMap(attempts);
  const date=ts=>new Date(ts).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'});
  const normalize=str=>String(str||'').normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase();
  const cache=new Map();
  let index=[],selectedLevel='A1',query='',filter='all',routeId=0,session=null,font='normal',rate=1,utterance=null,speaking=false,paused=false;
  let initialReady=false;
  const stateFor=(id,rows)=>{const list=rows.filter(r=>r.passage===id);return {list,latest:list[0]||null,best:list.length?list.reduce((a,b)=>b.score/b.total>a.score/a.total?b:a,list[0]):null}};
  const renderLoading=message=>root.replaceChildren(make('div',{class:'gr-empty'},make('p',{},message)));
  function url(id=null){
    const p=new URLSearchParams();p.set('level',selectedLevel);
    if(id)p.set('text',id);
    return 'Graded_Reading.html?'+p.toString();
  }
  function setRoute(id=null,push=true){
    const dest=url(id);if(location.pathname.split('/').at(-1)+location.search!==dest)history[push?'pushState':'replaceState'](null,'',dest);
  }
  function safeReadRoute(){
    const params=new URLSearchParams(location.search);
    const id=params.get('text'),lv=String(params.get('level')||'').toUpperCase();
    const match=index.find(p=>p.id===id);
    selectedLevel=match?.level|| (levels.includes(lv)?lv:'A1');
    return match;
  }
  async function loadLevel(level){
    if(cache.has(level))return cache.get(level);
    const p=fetch('graded-reading-'+level.toLowerCase()+'.json?v=1',{credentials:'same-origin'}).then(r=>{if(!r.ok)throw new Error('Passages could not be loaded');return r.json()}).then(data=>{
      if(!Array.isArray(data)||data.length!==index.filter(p=>p.level===level).length)throw new Error('The reading bank is incomplete');
      for(const item of data){
        if(!index.some(p=>p.id===item.id&&p.level===level)||item.level!==level||!Array.isArray(item.paragraphs)||!Array.isArray(item.questions)||item.questions.length!==5||item.questions.some(q=>!Array.isArray(q.options)||q.options.length!==4||!Number.isInteger(q.correct)||q.correct<0||q.correct>3))throw new Error('The reading bank could not be validated');
      }
      return data;
    }).catch(error=>{cache.delete(level);throw error});
    cache.set(level,p);return p;
  }
  function stats(rows){
    const best=new Map();
    for(const row of rows){if(!index.some(p=>p.id===row.passage))continue;best.set(row.passage,Math.max(best.get(row.passage)||0,row.score/row.total))}
    const values=[...best.values()];
    return {completed:best.size,attempts:rows.length,average:values.length?Math.round(100*values.reduce((s,v)=>s+v,0)/values.length)+'%':'—'};
  }
  function stopSpeech(){
    if('speechSynthesis' in window)window.speechSynthesis.cancel();
    utterance=null;speaking=false;paused=false;
  }
  function renderLibrary(push=true){
    routeId++;stopSpeech();session=null;notify('');
    if(push)setRoute(null);
    const rows=allAttempts(),summary=stats(rows),currentRows=rows.filter(r=>r.passage.startsWith(selectedLevel.toLowerCase()+'-'));
    const head=make('section',{class:'gr-heading'},make('div',{},make('div',{class:'gr-kicker'},'Learn French'),make('h1',{},'Graded reading'),make('p',{},'Read at your own pace. Choose a text at your level, answer five comprehension questions and check your understanding.')));
    const cards=make('section',{class:'gr-stats','aria-label':'Reading progress'},[['Texts completed',summary.completed+' / '+index.length],['Reading attempts',summary.attempts],['Average best score',summary.average]].map(([label,value])=>make('div',{},make('small',{},label),make('strong',{},value))));
    const nav=make('nav',{class:'gr-levels','aria-label':'Choose reading level'},levels.map(level=>{
      const total=index.filter(x=>x.level===level).length,done=stats(rows.filter(r=>r.passage.startsWith(level.toLowerCase()+'-'))).completed;
      return levelButton(level,done,total);
    }));
    function levelButton(level,done,total){
      return make('button',{type:'button',class:'gr-level','aria-pressed':String(selectedLevel===level),'data-level':level,onclick:()=>{selectedLevel=level;query='';filter='all';renderLibrary()}},make('b',{},level),make('small',{},descriptions[level]),make('small',{},done+' / '+total+' completed'));
    }
    const search=make('input',{id:'gr-search',type:'search',placeholder:'Search titles or topics…','aria-label':'Search reading texts',value:query,oninput:e=>{query=e.target.value;drawList()}});
    search.value=query;
    const options=[['all','All texts'],['new','Not completed'],['completed','Completed'],['review','Needs review (best < 5/5)']];
    const select=make('select',{id:'gr-filter','aria-label':'Filter by progress',onchange:e=>{filter=e.target.value;drawList()}},options.map(([v,label])=>make('option',{value:v},label)));select.value=filter;
    const count=make('p',{class:'gr-muted',id:'gr-match-count'}),grid=make('div',{class:'gr-grid',id:'gr-list'});
    root.replaceChildren(head,cards,nav,make('section',{},make('div',{class:'gr-filters'},search,select),count,grid),make('p',{class:'gr-muted'},'Scores are saved to your signed-in account. These are original practice texts, not an official CEFR or TCF exam.'));
    function drawList(){
      const entries=index.filter(x=>x.level===selectedLevel).filter(x=>!query||normalize(x.title+' '+x.topic).includes(normalize(query))).filter(x=>{
        const result=stateFor(x.id,currentRows);return filter==='new'?!result.latest:filter==='completed'?!!result.latest:filter==='review'?result.best&&result.best.score<result.best.total:true;
      });
      count.textContent=entries.length+' '+(entries.length===1?'text':'texts')+' · '+selectedLevel+' '+descriptions[selectedLevel];
      grid.replaceChildren(...entries.map(item=>{
        const result=stateFor(item.id,currentRows),best=result.best;
        return make('article',{class:'gr-card','data-passage':item.id},make('div',{class:'gr-card-foot'},make('span',{class:'gr-chip'},item.level),make('span',{class:best?'gr-chip gr-done':'gr-chip'},best?'Best '+best.score+'/'+best.total:'Not started')),make('h2',{lang:'fr'},item.title),make('p',{},item.topic+' · '+item.words+' words'),make('div',{class:'gr-card-foot'},make('p',{},result.latest?'Last '+result.latest.score+'/'+result.latest.total+' · '+result.list.length+' '+(result.list.length===1?'attempt':'attempts'):'5 questions'),link(best?'Read again →':'Read →','Graded_Reading.html?level='+item.level+'&text='+item.id,{onclick:e=>{if(!e.metaKey&&!e.ctrlKey&&!e.shiftKey&&!e.altKey){e.preventDefault();void openPassage(item.id)}}})));
      }));
      if(!entries.length)grid.append(make('div',{class:'gr-empty'},'No matching texts. Try changing the search or progress filter.'));
    }
    drawList();
  }
  async function openPassage(id,push=true){
    const info=index.find(p=>p.id===id);if(!info){renderLibrary(push);return}
    const request=++routeId;stopSpeech();notify('');selectedLevel=info.level;if(push)setRoute(id);
    session=null;renderLoading('Opening '+info.title+'…');
    try {
      const data=await loadLevel(info.level);if(routeId!==request)return;
      const passage=data.find(x=>x.id===id);if(!passage)throw new Error('Text not found');
      session={passage,choices:Array(passage.questions.length).fill(null),result:null,attemptId:null,saved:false,historyView:false};
      renderReader();window.scrollTo({top:0,behavior:'instant'});
    }catch(error){
      if(routeId!==request)return;root.replaceChildren(make('div',{class:'gr-empty'},make('p',{},error.message),button('Try again',()=>void openPassage(id,false)),button('Back to library',()=>renderLibrary())));
    }
  }
  function leave(){
    if(session&&!session.result&&session.choices.some(x=>x!==null)&&!confirm('Leave this reading? Unsubmitted answers will not count.'))return;
    renderLibrary();window.scrollTo({top:0,behavior:'instant'});
  }
  function saveResult(){
    if(!session||!session.result||session.saved||session.historyView)return;
    const {passage,choices,result,attemptId}=session;
    try{
      const store=window.frenchProgressStorage;if(!store)throw new Error('Sign in first');
      const entries=section(passage.level);
      if(!Object.hasOwn(entries,attemptId))entries[attemptId]=[passage.id,result.at,result.score,result.total,choices.slice()];
      store.setItem(keyFor(passage.level),JSON.stringify(entries));
      session.saved=true;notify('');
    }catch(error){notify('Your score is calculated but has not been saved. Try again before leaving this text.')}
  }
  function submit(){
    if(!session||session.result||session.choices.some(x=>x===null))return;
    const {passage,choices}=session;
    const score=passage.questions.reduce((n,q,i)=>n+Number(q.correct===choices[i]),0),at=Date.now();
    session.result={score,total:passage.questions.length,at};
    session.attemptId=(window.crypto?.randomUUID?.()||at.toString(36)+'-'+Math.random().toString(36).slice(2)+'-'+Math.random().toString(36).slice(2));
    saveResult();renderReader();$('gr-result')?.scrollIntoView({block:'start',behavior:'smooth'});
  }
  function retry(){
    if(!session)return;
    stopSpeech();session.choices=Array(session.passage.questions.length).fill(null);session.result=null;session.saved=false;session.attemptId=null;session.historyView=false;notify('');renderReader();window.scrollTo({top:0,behavior:'instant'});
  }
  function showPrevious(row){
    if(!session||row.choices.length!==session.passage.questions.length)return;
    if(!session.result&&session.choices.some(x=>x!==null)&&!confirm('Replace the current answers with this past attempt?'))return;
    stopSpeech();session.result={score:row.score,total:row.total,at:row.at};session.choices=row.choices.slice();session.saved=true;session.attemptId=row.id;session.historyView=true;notify('');renderReader();$('gr-result')?.scrollIntoView({block:'start',behavior:'smooth'});
  }
  function renderReader(){
    const {passage,choices,result,historyView}=session;
    const currentAttempts=stateFor(passage.id,attempts(passage.level));
    const lv=index.filter(p=>p.level===passage.level),position=lv.findIndex(p=>p.id===passage.id),next=lv[position+1],previous=lv[position-1];
    const header=make('div',{class:'gr-toolbar'},make('div',{class:'gr-toolbar-left'},button('‹ Library',leave,{id:'gr-back'}),make('div',{},make('div',{class:'gr-kicker'},'Graded reading · '+(position+1)+' / '+lv.length),make('h1',{lang:'fr'},passage.title))),make('div',{class:'gr-toolbar-right'},make('span',{class:'gr-chip'},passage.level),button('Worksheet',()=>window.print(),{id:'gr-print'})));
    const text=make('article',{class:'gr-passage'+(font==='large'?' gr-large':font==='small'?' gr-small':''),id:'gr-passage',lang:'fr'},make('h2',{},passage.title),make('p',{class:'gr-print-only'},passage.level+' · Nom : ____________________   Date : ______________'),passage.paragraphs.map(line=>make('p',{},line)));
    const speechBtn=button('▶ Listen',()=>toggleSpeech(),{id:'gr-speech','aria-label':'Read text aloud'}),speechStop=button('Stop',()=>{stopSpeech();updateSpeechButtons()},{id:'gr-speech-stop',disabled:true});
    const speed=make('select',{class:'gr-select','aria-label':'Reading aloud speed',onchange:e=>{rate=Number(e.target.value);if(speaking||paused){stopSpeech();updateSpeechButtons()}}},[.75,1,1.25].map(n=>make('option',{value:n},Math.round(n*100)+'% speed')));speed.value=String(rate);
    const tools=make('div',{class:'gr-tools',lang:'en'},speechBtn,speechStop,speed,button('A−',()=>{font='small';text.classList.remove('gr-large');text.classList.add('gr-small')},{'aria-label':'Smaller reading text'}),button('A+',()=>{font='large';text.classList.remove('gr-small');text.classList.add('gr-large')},{'aria-label':'Larger reading text'}),button('Reset size',()=>{font='normal';text.classList.remove('gr-small','gr-large')}),make('small',{},'Read aloud uses your device’s French text-to-speech voice, if available.'));
    text.append(tools);
    if(!('speechSynthesis' in window)||!('SpeechSynthesisUtterance' in window)){speechBtn.disabled=true;speechStop.disabled=true;speed.disabled=true;}
    const answered=choices.filter(x=>x!==null).length;
    const count=make('strong',{id:'gr-count'},result?result.score+' / '+result.total:answered+' / '+choices.length);
    const meter=make('div',{class:'gr-meter',id:'gr-meter','aria-label':'Answer progress',style:'grid-template-columns:repeat('+choices.length+',1fr)'},choices.map((v,i)=>make('span',{class:result?(v===passage.questions[i].correct?'right':'wrong'):(v!==null?'filled':'')})));
    const questions=passage.questions.map((question,i)=>{
      const choice=choices[i],isCorrect=choice===question.correct;
      const opts=question.options.map((value,j)=>{
        const cls=['gr-option',result&&j===question.correct?'gr-correct':'',result&&j===choice&&!isCorrect?'gr-incorrect':''].filter(Boolean).join(' ');
        return make('button',{type:'button',class:cls,'aria-pressed':String(j===choice),'data-q':i,'data-choice':j,'aria-label':String.fromCharCode(65+j)+'. '+value,disabled:!!result,onclick:()=>choose(i,j)},make('span',{class:'gr-letter','aria-hidden':'true'},String.fromCharCode(97+j)),make('span',{},value));
      });
      const field=make('fieldset',{class:'gr-question','data-question':i,lang:'fr'},make('legend',{},make('span',{class:'gr-qnum'},i+1),make('span',{},question.question)),make('div',{class:'gr-options'},opts));
      if(result)field.append(make('div',{class:'gr-explanation'},make('b',{},isCorrect?'✓ Bonne réponse':('Réponse correcte : '+String.fromCharCode(65+question.correct)+'. '+question.options[question.correct])),question.explanation));
      return field;
    });
    const submitBtn=button('Check answers',submit,{class:'gr-btn gr-btn-primary',id:'gr-check',disabled:answered!==choices.length||!!result});
    const quiz=make('section',{class:'gr-quiz','aria-label':'Comprehension questions'},make('div',{class:'gr-quiz-head'},make('h2',{},'Did you understand the text?'),count),meter,questions);
    if(!result)quiz.append(make('div',{class:'gr-submit'},submitBtn,make('span',{class:'gr-muted',id:'gr-answer-note'},answered===choices.length?'Ready to check.':'Answer all five questions to check your score.')));
    if(result){
      const title=historyView?'Past result':result.score===result.total?'Excellent!':result.score>=3?'Good work.':'Keep practising.';
      const saveNote=historyView?'Completed '+date(result.at)+'.':session.saved?'Score saved to your account’s progress. Check the account sync indicator for cloud status.':'Score not saved yet.';
      const resultBox=make('div',{class:'gr-result',id:'gr-result',tabindex:'-1'},make('h3',{},title+' '+result.score+'/'+result.total),make('p',{class:'gr-muted'},saveNote),make('div',{class:'gr-toolbar-right'},!session.saved&&!historyView?button('Save score again',()=>{saveResult();renderReader()},{class:'gr-btn gr-btn-primary'}):null,button('Try again',retry,{id:'gr-retry'}),next?button('Next text →',()=>void openPassage(next.id),{class:'gr-btn gr-btn-primary',id:'gr-next'}):button('Back to library',leave,{class:'gr-btn gr-btn-primary'}),previous?button('Previous text',()=>void openPassage(previous.id)):null));
      quiz.append(resultBox);
    }
    const historyBox=make('details',{class:'gr-history'},make('summary',{},'Attempt history ('+currentAttempts.list.length+')'),currentAttempts.list.length?currentAttempts.list.map(row=>make('div',{class:'gr-history-row'},make('div',{},make('b',{},row.score+'/'+row.total),make('br'),make('small',{},date(row.at))),button('Review answers',()=>showPrevious(row),{'data-attempt':row.id}))):make('p',{class:'gr-muted'},'Your completed attempts will appear here.'));
    quiz.append(historyBox);
    root.replaceChildren(header,make('div',{class:'gr-reader'},text,quiz));
    updateSpeechButtons();
  }
  function choose(i,j){
    if(!session||session.result)return;
    session.choices[i]=j;
    for(const b of root.querySelectorAll('[data-q="'+i+'"]'))b.setAttribute('aria-pressed',String(Number(b.dataset.choice)===j));
    const answered=session.choices.filter(x=>x!==null).length,total=session.choices.length;
    $('gr-count').textContent=answered+' / '+total;
    $('gr-meter').children[i].className='filled';
    $('gr-check').disabled=answered!==total;
    $('gr-answer-note').textContent=answered===total?'Ready to check.':'Answer all five questions to check your score.';
  }
  function updateSpeechButtons(){
    const b=$('gr-speech'),stop=$('gr-speech-stop');if(!b||!stop)return;
    b.textContent=speaking?(paused?'▶ Resume':'Ⅱ Pause'):'▶ Listen';b.setAttribute('aria-label',speaking?(paused?'Resume reading aloud':'Pause reading aloud'):'Read text aloud');stop.disabled=!speaking;
  }
  function toggleSpeech(){
    if(!session||!('speechSynthesis' in window))return;
    if(speaking){if(paused){window.speechSynthesis.resume();paused=false}else{window.speechSynthesis.pause();paused=true}updateSpeechButtons();return}
    const voices=window.speechSynthesis.getVoices(),voice=voices.find(v=>v.lang.toLowerCase()==='fr-fr'&&v.localService)||voices.find(v=>v.lang.toLowerCase().startsWith('fr')&&v.localService)||voices.find(v=>v.lang.toLowerCase().startsWith('fr'));
    utterance=new SpeechSynthesisUtterance(session.passage.title+'. '+session.passage.paragraphs.join('\n'));
    utterance.lang='fr-FR';utterance.rate=rate;if(voice)utterance.voice=voice;
    const current=utterance;
    utterance.onend=()=>{if(utterance===current){utterance=null;speaking=false;paused=false;updateSpeechButtons()}};
    utterance.onerror=()=>{if(utterance===current){utterance=null;speaking=false;paused=false;updateSpeechButtons();notify('Read aloud is unavailable on this device. The reading exercise still works.')}};
    speaking=true;paused=false;window.speechSynthesis.speak(utterance);updateSpeechButtons();
  }
  function restoreRoute(){
    if(!initialReady)return;const item=safeReadRoute();if(item)void openPassage(item.id,false);else renderLibrary(false);
  }
  addEventListener('popstate',restoreRoute);addEventListener('pagehide',stopSpeech);
  addEventListener('storage',event=>{if(initialReady&&!session&&event.key?.includes(prefix))renderLibrary(false)});
  async function init(){
    try{
      if(!window.frenchProgressStorage)throw new Error('Your account progress could not be opened.');
      const res=await fetch('graded-reading-index.json?v=1',{credentials:'same-origin'});if(!res.ok)throw new Error('The library is unavailable.');
      index=await res.json();if(!Array.isArray(index)||!index.length||index.some(x=>!levels.includes(x.level)||typeof x.id!=='string'||typeof x.words!=='number'))throw new Error('The library index is invalid.');
      initialReady=true;restoreRoute();
    }catch(error){root.replaceChildren(make('div',{class:'gr-empty'},make('p',{},error.message),button('Try again',()=>void init())))}
  }
  void init();
})();
