(() => {
  "use strict";
  const KEY="french-tense-oral-v1", V=window.TenseOralVerbs, C=window.FrenchTenses, bank=window.TenseSoloPrompts||{};
  const noteBy=Object.fromEntries(TenseLessons.map(t=>[t.id,t]));
  const selfCount=(x)=>Number.isInteger(x)&&x>=0?x:0;
  const make=(tag,attrs={},value)=>{const el=document.createElement(tag);for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v);if(value!==undefined)el.textContent=value;return el};
  const btn=(text,fn,cls="secondary")=>{const e=make("button",{type:"button",class:"site-cta "+cls},text);e.addEventListener("click",fn);return e};
  const fr=(tag,text,cls="")=>make(tag,{lang:"fr",class:cls},text);
  const info=text=>make("p",{class:"tense-kicker"},text);
  const panel=title=>{const s=make("section",{class:"tense-box"});s.append(make("h2",{},title));return s};
  function shuffle(xs,rng=Math.random){
    const x=[...xs];for(let i=x.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[x[i],x[j]]=[x[j],x[i]];}return x;
  }
  function read(){
    try{const x=JSON.parse(localStorage.getItem(KEY));return x&&typeof x==="object"?{decks:x.decks||{},totals:x.totals||{}}:{decks:{},totals:{}}}
    catch{return {decks:{},totals:{}}}
  }
  function write(state){
    try{localStorage.setItem(KEY,JSON.stringify(state));return true}catch{return false}
  }
  function draw(state,id,size,rng=Math.random){
    if(!Number.isInteger(size)||size<1)return null;
    const old=state.decks[id]||{};
    const valid=n=>Number.isInteger(n)&&n>=0&&n<size;
    let queue=old.size===size&&Array.isArray(old.queue)?[...new Set(old.queue.filter(valid))]:[];
    let round=selfCount(old.round);
    if(!queue.length){
      queue=shuffle(Array.from({length:size},(_,i)=>i),rng);round++;
      if(size>1&&queue[0]===old.last)[queue[0],queue[1]]=[queue[1],queue[0]];
    }
    const index=queue.shift();
    state.decks[id]={size,queue,last:index,round};
    return {index,round,number:size-queue.length};
  }
  const visiblePrompts=new Map();let memory=read(), drill=null, duration=0, tickId=null, speakingClock=null;
  const emit=()=>dispatchEvent(new Event("tense-oral-progress"));
  function update(id,kind,correct){
    const fresh=read(), row=fresh.totals[id]||memory.totals[id]||{};
    row[kind]=selfCount(row[kind])+1;if(correct)row.correct=selfCount(row.correct)+1;
    memory={decks:{...fresh.decks,...memory.decks},totals:{...fresh.totals,...memory.totals,[id]:row}};write(memory);emit();
  }
  function nextPrompt(id){
    const live=read();memory.decks={...memory.decks,...live.decks};
    const p=draw(memory,id,bank[id]?.length||0);
    if(!p)return null;
    visiblePrompts.set(id,p);write(memory);return p;
  }
  function format(ms){const seconds=Math.ceil(Math.max(0,ms)/1000);return Math.floor(seconds/60)+":"+String(seconds%60).padStart(2,"0")}
  function clockLeft(c){return c.end===null?c.left:Math.max(0,c.end-Date.now())}
  function stopTicker(){clearInterval(tickId);tickId=null}
  function pauseClock(c){if(c&&c.end!==null){c.left=clockLeft(c);c.end=null}}

  function play(text,status){
    if(!("speechSynthesis" in window)||!("SpeechSynthesisUtterance" in window)){status.textContent="French audio is unavailable in this browser.";return;}
    const voice=speechSynthesis.getVoices().find(v=>/^fr(?:-|_)/i.test(v.lang));
    if(!voice){status.textContent="No French browser voice is available on this device.";return;}
    const u=new SpeechSynthesisUtterance(text);u.lang=voice.lang;u.voice=voice;u.rate=.87;
    u.onerror=()=>{status.textContent="The browser couldn’t play this model."};
    speechSynthesis.cancel();speechSynthesis.speak(u);
  }
  function promptPanel(id,rerender){
    const view=panel("Speak on your own");
    const p=visiblePrompts.get(id)||nextPrompt(id);
    if(!p){view.append(info("No speaking prompts loaded. Reload the page and try again."));return view}
    const tense=noteBy[id], rows=bank[id], round=info(tense.name+" · Prompt "+p.number+" of "+rows.length+(p.round>1?" · Round "+p.round:""));
    const task=fr("h3",rows[p.index],"tense-solo-prompt");task.id="tense-solo-prompt";task.tabIndex=-1;
    view.append(round,task,info(tense.level==="Literary"?"Invent your own lines and say them aloud as if reading a literary passage.":"Answer in French, out loud. There is no model answer to copy."));
    const actions=make("div",{class:"tense-actions"}), status=make("p",{class:"sr-only",role:"status"});
    const advance=done=>{
      if(done){
        update(id,"spoken",false);
        window.GrammarCapture?.record({title:"Speak on your own",mode:"oral-prompt",topic:"Speaking practice",tense:tense.name,prompt:rows[p.index],selfAssessed:true,category:"speaking"});
      }
      speakingClock=null;stopTicker();nextPrompt(id);rerender();document.getElementById("tense-solo-prompt")?.focus();
    };
    const timer=make("select",{"aria-label":"Speaking timer",class:"tense-select"});
    for(const [val,txt] of [[0,"No timer"],[30,"30 seconds"],[45,"45 seconds"],[60,"1 minute"],[90,"90 seconds"]])timer.append(make("option",{value:val},txt));
    timer.value=duration;
    const ticker=make("time",{class:"tense-timer","aria-label":"Time left"});
    const start=btn("Start timer",()=>{});
    function paint(){
      const left=speakingClock?clockLeft(speakingClock):duration*1000;
      ticker.textContent=duration?format(left):"";
      start.disabled=!duration;
      if(speakingClock&&speakingClock.end!==null&&left===0){speakingClock.end=null;speakingClock.left=0;status.textContent="Time is up. Mark the prompt done when you’re ready.";stopTicker();}
      start.textContent=speakingClock?.end!=null?"Pause timer":speakingClock&&left>0?"Resume timer":speakingClock?"Restart timer":"Start timer";
    }
    start.addEventListener("click",()=>{
      if(!duration)return;
      if(speakingClock?.end!=null){pauseClock(speakingClock);stopTicker();}
      else {const left=speakingClock?.left||duration*1000;speakingClock={left,end:Date.now()+left};stopTicker();tickId=setInterval(paint,200);}
      paint();
    });
    timer.addEventListener("change",()=>{duration=+timer.value;speakingClock=null;stopTicker();paint()});
    if(speakingClock?.end!=null){stopTicker();tickId=setInterval(paint,200);}
    paint();
    actions.append(btn("Mark done and get a new prompt",()=>advance(true),"primary-oral"),btn("Skip prompt",()=>advance(false)),timer,start,ticker);
    const tip=make("details",{class:"tense-worked"});
    tip.append(make("summary",{},"What to check after speaking"),info(tense.use),info(tense.cue));
    view.append(actions,tip,info("You won’t see the same prompt again until you’ve worked through this tense’s prompts."),status);
    return view;
  }
  const groupOptions=[["mixed","All useful verbs"],["common","Common verbs with avoir"],["etre","The 16 traditional être verbs"],["reflexive","Reflexive and pronominal verbs"]];
  const derive=(v,aux,context)=>({...v,display:v.inf,aux,context});
  const classic=new Set(Object.keys(V.etreUses));
  const baseOral=V.verbs.map(v=>derive(v,classic.has(v.inf)||V.extraEtre[v.inf]?"être":v.aux,V.etreUses[v.inf]||V.extraEtre[v.inf]||(v.inf==="souvenir"?"":"")));
  const reciprocal=new Set(["rencontrer","parler","écrire","téléphoner"]);
  const isLiterary=(id)=>noteBy[id]?.level==="Literary";
  function groupVerbs(group){
    if(group==="common")return baseOral.filter(v=>v.aux==="avoir");
    if(group==="etre")return baseOral.filter(v=>classic.has(v.inf));
    if(group==="reflexive")return V.reflexives;
    return [...baseOral,...V.reflexives];
  }
  function spokenCards(id,group,limit=10){
    const candidates=groupVerbs(group).flatMap(v=>{
      const people=C.peopleFor(id).filter(p=>!v.reflexive||!reciprocal.has(v.inf)||(!p&&!V.imp.has(id))||[3,4,5].includes(p?.i));
      const ok=people.flatMap(p=>{
        const forms=V.forms(id,v,p);
        if(!forms.length)return [];
        return [{v,p,forms:forms.map(f=>f+(v.context&&id!=="participe-passe"?" "+v.context:""))}];
      });
      return ok.length?[ok[Math.floor(Math.random()*ok.length)]]:[];
    });
    return shuffle(candidates).slice(0,limit);
  }
  function ruleCards(id,group,limit=8){
    if(!V.oralCompound.has(id)){
      return shuffle((window.TenseChoiceExtra||[]).filter(q=>q.tense===id)).slice(0,limit).map(q=>({
        cue:q.prompt,options:q.options.map(x=>x.text),answer:q.answer,why:q.options[q.answer].why
      }));
    }
    const rulePool=groupVerbs(group)
      .filter(v=>id!=="imperatif-passe"||!v.reflexive)
      .map(v=>v.inf==="passer"&&!v.reflexive&&group==="common"?derive(v,"avoir",V.avoirUses.passer):v);
    if(group==="mixed"||group==="common"){
      for(const [inf,context] of Object.entries(V.avoirUses)){
        const v=V.base.get(inf);if(v)rulePool.push(derive(v,"avoir",context));
      }
    }
    // Balance auxiliaries when learners choose the mixed drill.
    const unique=[...new Map(rulePool.map(v=>[[v.display||v.inf,v.context||"",v.aux].join("|"),v])).values()];
    const help=v=>{
      if(v.reflexive)return "Pronominal verbs take être in compound forms. "+(v.agreement==="none"?"Here the reflexive pronoun is indirect, or the direct object comes after the verb, so the participle does not agree.":"Check agreement with the subject in this use.");
      if(v.aux==="être")return V.avoirUses[v.inf]?"In this use there is no direct object. The verb takes être. The same verb can take avoir with a direct object.":"In this use, "+v.inf+" takes être.";
      return V.avoirUses[v.inf]?"In this use the verb has a direct object and takes avoir.":"In this use, "+v.inf+" takes avoir.";
    };
    const pool=group==="mixed"?shuffle([...shuffle(unique.filter(v=>v.aux==="avoir")).slice(0,Math.ceil(limit/2)),...shuffle(unique.filter(v=>v.aux==="être")).slice(0,Math.floor(limit/2))]):shuffle(unique).slice(0,limit);
    return pool.map(v=>({v,options:["avoir","être"],answer:v.aux==="avoir"?0:1,why:help(v)}));
  }
  const session=()=>drill;
  function start(id,group,which=null,startIndex=0){
    leaveAll();
    const s=spokenCards(id,group), a=ruleCards(id,group);
    const steps=[];
    if(s.length&&which!=="rule")steps.push({kind:"say",cards:s,title:"Say it aloud"});
    if(a.length&&which!=="say")steps.push({kind:"rule",cards:a,title:V.oralCompound.has(id)?"Avoir or être?":"Which form fits?"});
    drill={id,group,steps,n:Math.min(startIndex,Math.max(steps.length-1,0)),i:0,shown:false,selected:null,done:false,
      clock:{left:0,end:Date.now()},hits:0,trials:0,missed:[]};
    return drill;
  }
  function elapsed(c){return c.left+(c.end===null?0:Date.now()-c.end)}
  function pauseDrill(){const c=drill?.clock;if(!c||c.end===null)return;c.left=elapsed(c);c.end=null;stopTicker()}
  function leaveDrill(){pauseDrill();pauseClock(speakingClock);stopTicker()}
  function leaveAll(){leaveDrill()}
  const actions=()=>make("div",{class:"tense-actions"});
  const groups=()=>make("select",{class:"tense-select","aria-label":"Verb group"});
  function drillsPanel(id,rerender){
    const t=noteBy[id], active=session();
    if(!active||active.id!==id){
      const s=panel("Quick drills");
      s.append(info("Say a verb form aloud, reveal the model and check yourself. Then practise "+(V.oralCompound.has(id)?"the auxiliary.":"the rule for this form.")));
      const group=groups();for(const [k,title] of groupOptions)group.append(make("option",{value:k},title));
      const a=actions();
      const buttons=[["Start both drills",null],["Say it aloud","say"],[V.oralCompound.has(id)?"Avoir or être?":"Which form fits?","rule"]];
      for(const [label,which] of buttons)a.append(btn(label,()=>{
        const d=start(id,group.value,which);
        if(!d.steps.length){drill=null;notice.textContent="No verified forms for this verb group in this tense. Try a different group.";return;}
        rerender();document.getElementById("oral-card-title")?.focus();
      },which===null?"primary-oral":"secondary"));
      const notice=make("p",{class:"tense-kicker",role:"status"});
      s.append(group,a,notice);
      const details=make("details",{class:"tense-worked"});details.append(make("summary",{},"Browse the verb bank"));
      for(const [title,verbs] of [["Traditional être verbs",groupVerbs("etre")],["Reflexive and pronominal",V.reflexives],["Other useful verbs",baseOral.filter(v=>!classic.has(v.inf))]]){
        const item=make("details"), list=make("ul",{class:"oral-verb-list"}); item.append(make("summary",{},title+" ("+verbs.length+")"));
        for(const v of verbs)list.append(fr("li",(v.display||v.inf)+" · "+v.en));
        item.append(list);details.append(item);
      }
      s.append(details);return s;
    }
    const d=active,s=panel(d.done?"Drill complete":"Quick drills · "+t.name);
    if(d.done){
      s.append(info(d.hits+" of "+d.trials+" checked answers marked correct."));
      if(d.missed.length){const review=make("details",{class:"tense-worked"});review.append(make("summary",{},"Review "+d.missed.length+" missed "+(d.missed.length===1?"card":"cards")));
        const list=make("ul");for(const item of d.missed)list.append(fr("li",item));review.append(list);s.append(review);}
      s.append(btn("New drill",()=>{drill=null;rerender()},"primary-oral"));return s;
    }
    const step=d.steps[d.n], item=step.cards[d.i], blocked=d.clock.end===null;
    const stamp=info("STEP "+(d.n+1)+" OF "+d.steps.length+" · "+step.title+" · "+(d.i+1)+" / "+step.cards.length);
    const dash=make("div",{class:"tense-actions oral-toolbar"}),timer=make("time",{class:"tense-timer","aria-label":"Elapsed time"},format(elapsed(d.clock)));
    function paintTime(){timer.textContent=format(elapsed(d.clock));}
    stopTicker();if(!blocked)tickId=setInterval(paintTime,500);
    dash.append(btn("Exit drill",()=>{leaveDrill();drill=null;rerender()}),make("progress",{max:d.steps.length,value:d.n,"aria-label":"Drill steps complete"}),timer,btn(blocked?"Resume":"Pause",()=>{
      if(blocked)d.clock.end=Date.now();else pauseDrill();rerender();
    }));
    s.append(dash,stamp);
    if(blocked){s.append(info("Drill paused. Resume when you’re ready."));return s;}
    const next=(correct,model)=>{
      if(step.kind==="say"){
        window.GrammarCapture?.record({title:"Quick oral drills",mode:"oral-recall",topic:"Oral conjugation",tense:t.name,verb:item.v.inf,prompt:(item.p?item.p.tag+" · ":"")+(item.v.display||item.v.inf),answer:correct?"Got it":"Not yet",expected:item.forms.join(" / "),correct,selfAssessed:true,category:"oral recall"});
      }else{
        window.GrammarCapture?.record({title:"Quick drills",mode:"rule-choice",topic:item.v?"Auxiliary choice":"Tense choice",tense:t.name,verb:item.v?.inf,prompt:item.v?(item.v.display||item.v.inf):item.cue,answer:item.options[d.selected],expected:item.options[item.answer],correct,category:item.v?"auxiliary":"tense choice"});
      }
      update(id,"drilled",correct);d.trials++;if(correct)d.hits++;else if(model)d.missed.push(model);
      d.i++;if(d.i===step.cards.length){d.i=0;d.n++;}
      d.done=d.n===d.steps.length;d.shown=false;d.selected=null;
      if(d.done)pauseDrill();rerender();document.getElementById("oral-card-title")?.focus();
    };
    if(step.kind==="say"){
      s.append(info(isLiterary(id)?"Say the literary form aloud as if reading it, then check your answer.":"Say the requested form aloud before you look at the model."));
      const v=item.v;
      const display=fr("h3",(item.p?(V.imp.has(id)?"("+item.p.tag+") ":item.p.tag+" · "):"")+(v.display||v.inf),"tense-solo-prompt");
      display.id="oral-card-title";display.tabIndex=-1;
      s.append(display,info(v.en+(v.context?" · "+v.context:"")));
      if(!item.p&&v.aux==="être"&&V.oralCompound.has(id))s.append(info("Use the masculine singular model for this card."));
      if(!d.shown)s.append(btn("Reveal answer",()=>{d.shown=true;rerender();document.getElementById("oral-model")?.focus()},"primary-oral"));
      else{
        const model=make("div",{class:"tense-feedback oral-model","data-kind":"correct",tabindex:"-1",id:"oral-model"});
        const status=make("p",{class:"tense-kicker",role:"status"});
        model.append(fr("strong",item.forms.join(" / ")),info(V.oralCompound.has(id)?v.aux:""),btn("Listen to the model",()=>play(item.forms[0],status)),status);
        const a=actions();a.append(btn("Not yet",()=>next(false,item.forms[0])),btn("Got it",()=>next(true),"primary-oral"));s.append(model,a);
      }
    }else{
      const simple=!item.v;
      s.append(info(simple?"Choose the form that completes the context.":"Which auxiliary does this verb take in this use of the "+t.name+"?"));
      const display=simple?make("h3",{class:"tense-solo-prompt compact"},item.cue):fr("h3",item.v.display||item.v.inf,"tense-solo-prompt");
      display.id="oral-card-title";display.tabIndex=-1;
      s.append(display);
      if(!simple)s.append(info(item.v.en+(item.v.context?" · "+item.v.context:"")));
      const opts=make("div",{class:"tense-choice-grid"});
      item.options.forEach((option,i)=>{
        const b=btn(option,()=>{d.selected=i;rerender();document.getElementById("oral-rule-feedback")?.focus()});
        b.lang="fr";if(d.selected!==null){b.disabled=true;if(i===item.answer)b.dataset.correct="true";else if(i===d.selected)b.dataset.chosen="true";}
        opts.append(b);
      });
      s.append(opts);
      if(d.selected!==null){
        const right=d.selected===item.answer;
        s.append(make("p",{class:"tense-feedback","data-kind":right?"correct":"incorrect",id:"oral-rule-feedback",tabindex:"-1"},(right?"Correct. ":"Not quite. ")+item.why),
          btn("Continue",()=>next(right,(item.v?.display||item.v?.inf||item.cue)+" → "+item.options[item.answer]),"primary-oral"));
      }
    }
    return s;
  }
  window.TenseOral={promptPanel,drillsPanel,leave:leaveAll,draw,read,spokenCards,ruleCards,verbs:baseOral};
})();
