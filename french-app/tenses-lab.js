(() => {
  "use strict";
  const C=window.FrenchTenses, KEY="french-tenses-v1";
  const $=id=>document.getElementById(id), panel=$("tense-panel"),tabs=$("tense-tabs"),pick=$("tense-select");
  const make=(tag,attrs={},text)=>{const e=document.createElement(tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,String(v));if(text!==undefined)e.textContent=text;return e};
  const button=(label,run,cls="site-cta secondary")=>{const b=make("button",{type:"button",class:cls},label);b.addEventListener("click",run);return b};
  const paragraph=(text,cls="")=>make("p",cls?{class:cls}:{},text);
  const french=(tag,s,cls="")=>make(tag,{lang:"fr",...(cls?{class:cls}:{})},s);
  const embedded={conjugate:$("tense-conjugate"),fluency:$("tense-speak")};
  const resize=new Map();
  function fit(frame) {
    const doc=frame.contentDocument, content=doc?.querySelector("[data-grammar-content]");
    if(!content||frame.closest("[hidden]"))return;
    const height=Math.ceil(content.getBoundingClientRect().height)+12;
    if(height>28)frame.style.height=height+"px";
  }
  for(const region of Object.values(embedded)){
    const frame=region.querySelector("iframe");
    frame.addEventListener("load",()=>{
      resize.get(frame)?.disconnect();
      const content=frame.contentDocument?.querySelector("[data-grammar-content]");
      if(!content)return;
      if(typeof ResizeObserver==="function"){
        const observer=new ResizeObserver(()=>fit(frame));
        observer.observe(content);resize.set(frame,observer);
      }
      fit(frame);
    });
  }
  addEventListener("resize",()=>Object.values(embedded).forEach(r=>fit(r.querySelector("iframe"))));
  function loadLocal(key){try{return JSON.parse(localStorage.getItem(key))||{}}catch{return {}}}
  const lessonBy=Object.fromEntries(TenseLessons.map(o=>[o.id,o]));
  const state=(()=>{try{const s=JSON.parse(localStorage.getItem(KEY)||"null");return {byTense:s?.byTense||{},mistakes:s?.mistakes||{},choiceMisses:s?.choiceMisses||{},last:s?.last}}catch{return {byTense:{},mistakes:{},choiceMisses:{},last:null}}})();
  let id=lessonBy[state.last]?state.last:"present",mode=location.hash==="#speak"?"speak":location.hash==="#drills"?"drills":"learn",filter="common",reference="parler",current=null,answer=null,review=false,choice=null,chosen=null,look=false;
  let seconds=45,until=0,timer=null,spoken=false;
  let choiceScope="selected";const seenChoices=new Map();
  const natural=new Intl.NumberFormat();
  function save(){try{localStorage.setItem(KEY,JSON.stringify(state));}catch{$("tense-status").textContent="This browser blocked local saving."}}
  function record(name){const key=id;const r=state.byTense[key]||(state.byTense[key]={attempted:0,correct:0,choices:0,choiceCorrect:0,spoken:0});r[name]=(r[name]||0)+1;state.last=key;save();}
  function totals(){
    const rows=Object.values(state.byTense);
    return {attempts:rows.reduce((n,v)=>n+(v.attempted||0)+(v.choices||0),0), correct:rows.reduce((n,v)=>n+(v.correct||0)+(v.choiceCorrect||0),0), spoken:rows.reduce((n,v)=>n+(v.spoken||0),0), review:Object.keys(state.mistakes).length+Object.keys(state.choiceMisses).length};
  }
  function paintSummary(){
    const dest=$("tense-summary"),p=totals();
    const drills=Number(loadLocal("french-conj-practice-v1").attempts)||0;
    const fluency=Object.values(loadLocal("ce.cards2")).reduce((n,card)=>n+(Number(card?.a)||0),0);
    const stories=Object.values(loadLocal("ce.rec")).reduce((n,card)=>n+(Number(card?.n)||0),0);
    const oral=Object.values(window.TenseOral.read().totals).reduce((a,r)=>({spoken:a.spoken+(Number(r?.spoken)||0),drilled:a.drilled+(Number(r?.drilled)||0)}),{spoken:0,drilled:0});
    dest.hidden=!(p.attempts||p.spoken||drills||fluency||stories||oral.spoken||oral.drilled);
    const stats=[];
    if(p.attempts)stats.push(make("span",{},natural.format(p.attempts)+" answered · "+Math.round(100*p.correct/p.attempts)+"% correct"));
    const spokenCount=p.spoken+oral.spoken;
    if(spokenCount)stats.push(make("span",{},natural.format(spokenCount)+" spoken round"+(spokenCount===1?"":"s")));
    if(oral.drilled)stats.push(make("span",{},natural.format(oral.drilled)+" quick-drill "+(oral.drilled===1?"answer":"answers")));
    if(drills)stats.push(make("span",{},natural.format(drills)+" conjugation "+(drills===1?"answer":"answers")));
    if(fluency)stats.push(make("span",{},natural.format(fluency)+" fluency "+(fluency===1?"answer":"answers")));
    if(stories)stats.push(make("span",{},natural.format(stories)+" story "+(stories===1?"prompt":"prompts")+" practised"));
    if(p.review)stats.push(make("span",{},p.review+" to revisit"));
    dest.replaceChildren(...stats);
  }
  function sayFr(text){
    if(!("speechSynthesis" in window)||!("SpeechSynthesisUtterance" in window)){$("tense-status").textContent="Audio playback is unavailable in this browser.";return;}
    const u=new SpeechSynthesisUtterance(text);u.lang="fr-FR";u.rate=.88;
    const voice=speechSynthesis.getVoices().find(v=>/^fr[-_]/i.test(v.lang));
    if(voice)u.voice=voice;speechSynthesis.cancel();speechSynthesis.speak(u);
  }
  function choicesForTense(){return C.pool(id).filter(v=>C.peopleFor(id).some(p=>C.variants(id,v,p).length));}
  function goodPair(v,p){const a=C.variants(id,v,p);return a.length?{v,p,answers:a,key:[id,v.inf,p?.id||"-"].join("|")}:null;}
  function pickQuestion(){
    let available=choicesForTense();const last=current?.key;
    if(filter==="common")available=available.slice(0,18);
    else if(filter!=="any")available=available.filter(v=>v.inf===filter);
    let pairs=available.flatMap(v=>C.peopleFor(id).map(p=>goodPair(v,p)).filter(Boolean));
    if(review) pairs=pairs.filter(p=>state.mistakes[p.key]);
    if(pairs.length>1)pairs=pairs.filter(p=>p.key!==last);
    current=pairs.length?pairs[Math.floor(Math.random()*pairs.length)]:null;answer=null;
  }
  function section(label){const e=make("section",{class:"tense-box"});e.append(make("h2",{},label));return e;}
  function pickRef(list,change,value,description){
    const s=make("select",{class:"tense-select","aria-label":description});
    for(const [key,label] of list){const o=make("option",{value:key},label);o.selected=key===value;s.append(o);}
    s.addEventListener("change",()=>change(s.value));return s;
  }
  function learn(){
    const note=lessonBy[id],l=section(note.name);
    l.append(paragraph(note.level+" French","tense-kicker"),make("h3",{},"When to use it"),paragraph(note.use),make("h3",{},"How to form it"),paragraph(note.form),french("blockquote",note.example,"tense-example"),button("Listen to the example",()=>sayFr(note.example)),make("h3",{},"Watch for this"),paragraph(note.cue));
    const oralActions=make("div",{class:"tense-actions"});
    oralActions.append(button("Quick drills for this tense",()=>changeMode("drills")),button("Speak on your own",()=>changeMode("speak")));
    l.append(oralActions);
    const examples=choiceItems.filter(e=>e.tense===id&&e.detail);
    if(examples.length){
      const model=make("details",{class:"tense-worked"});model.append(make("summary",{},"More worked examples"));
      for(const e of examples){
        const card=make("article",{class:"tense-case"});
        card.append(make("h4",{},e.title||"In context"),paragraph(e.prompt),french("blockquote",completedExample(e),"tense-example"),paragraph(e.options[e.answer].why,"tense-kicker"));
        model.append(card);
      }
      l.append(model,button("Practise this form",()=>{choiceScope="selected";choice=null;mode="choose";render();$("context-prompt")?.focus()}));
    }
    const list=choicesForTense();if(!list.length)return l;
    const v=list.find(v=>v.inf===reference)||list.find(v=>v.inf==="parler")||list[0];reference=v.inf;
    const details=make("details",{});details.append(make("summary",{},"Show the forms"));
    const formset=make("div",{class:"tense-box"});formset.append(pickRef(list.map(v=>[v.inf,v.inf+" · "+v.en]),x=>{reference=x;render({keepReference:true});},reference,"Reference verb"));
    const dl=make("dl",{class:"tense-forms"});
    for(const p of C.peopleFor(id)){
      const a=C.variants(id,v,p);
      if(a.length)dl.append(french("dt",p?.tag||"Form"),french("dd",a.map(x=>x.full).join(" / ")));
    }
    formset.append(dl);details.append(formset);l.append(details);return l;
  }
  function conjugate(){
    const l=section(lessonBy[id].level==="Literary"?"Recognize and form it":"Conjugate from memory");
    const list=choicesForTense();
    const actions=make("div",{class:"tense-actions"});
    const chooser=pickRef([["common","Common verbs"],["any","All available verbs"],...list.map(v=>[v.inf,v.inf])],x=>{filter=x;review=false;pickQuestion();render();},filter,"Choose verb");
    actions.append(chooser,button(review?"Leave mistake review":"Review my mistakes",()=>{review=!review;filter="any";pickQuestion();render();}));
    l.append(actions);
    if(review)l.append(paragraph("Only past mistakes from this tense appear in this round.","tense-kicker"));
    if(!current)pickQuestion();
    if(!current){l.append(paragraph(review?"No answers to review for this tense.":"No verified forms for this selection."));return l;}
    const {v,p,answers,key}=current;
    const sample=answers[0],prefix=sample.full.slice(0,sample.full.length-sample.form.length).trim();
    const prompt=make("p",{class:"tense-example"});prompt.append(french("strong",v.inf),document.createTextNode(" · "+v.en+" · "),french("strong",prefix?prefix+" ___":"___"));
    l.append(prompt,paragraph("Type the form that replaces the blank. You can include the subject if you want.","tense-kicker"));
    if(!p&&v.aux==="être"&&["infinitif-passe","participe-compose","gerondif-passe"].includes(id))l.append(paragraph("Use masculine singular agreement for this example.","tense-kicker"));
    if(C.altAux.has(v.inf))l.append(paragraph("Use the verb without a direct object for this prompt.","tense-kicker"));
    const f=make("form",{class:"tense-actions"});
    const i=make("input",{id:"tense-answer",class:"tense-field",type:"text",placeholder:"Type the French form",autocomplete:"off",spellcheck:"false","aria-label":"Your conjugation"});
    const check=make("button",{type:"submit",class:"site-cta"},"Check");
    if(answer){i.value=answer.typed;i.disabled=true;check.disabled=true;}
    f.append(i,check);
    f.addEventListener("submit",e=>{
      e.preventDefault();const typed=i.value.trim();if(answer||!typed)return;
      const result=C.judge(typed,answers);answer={typed,result};record("attempted");
      if(result==="correct"){record("correct");delete state.mistakes[key];}
      else state.mistakes[key]=true;
      window.GrammarCapture?.record({title:"Conjugation practice",mode:"conjugation",topic:"Conjugation",tense:lessonBy[id].name,verb:v.inf,prompt:v.inf+" · "+(prefix?prefix+" ___":"___"),answer:typed,expected:answers.map(x=>x.full).join(" / "),correct:result==="correct",category:result==="accents"?"accents":"conjugation"});
      save();render();document.getElementById("tense-next")?.focus();
    });
    l.append(f);
    if(answer){
      const lead=answer.result==="correct"?"Correct.":answer.result==="accents"?"Almost. Check the accents.":"Not quite. Compare your answer with the model.";
      const msg=make("div",{class:"tense-feedback","data-kind":answer.result,role:"status"},lead+"\n"+answers.map(x=>x.full).join(" / "));
      const controls=make("div",{class:"tense-actions"});
      const next=button("Next question",()=>{pickQuestion();render();document.getElementById("tense-answer")?.focus();},"site-cta");next.id="tense-next";
      controls.append(next,button("Listen to the model",()=>sayFr(sample.full)));
      l.append(msg,controls);
    }
    return l;
  }
  // Original, self-contained contexts. Each French choice changes the specific grammatical cue.
  const meaning=[
    ["present","Describe a habit you still have.","Je prends le bus tous les jours.","Je prenais le bus tous les jours quand j’étais étudiant.","Je prendrai le bus si ma voiture tombe en panne.","Tous les jours plus the current time frame calls for the present."],
    ["passe-recent","You arrived seconds ago. Which says you have just arrived?","Je viens d’arriver.","Je vais arriver.","J’arrivais tous les soirs à huit heures.","Venir de + infinitive describes a just-completed event."],
    ["passe-compose","You heard a ring once while cooking. Which gives the interruption?","Le téléphone a sonné pendant que je cuisinais.","Le téléphone sonnait tous les jours à midi.","Le téléphone avait sonné avant que je ne commence à cuisiner.","A sonné marks the single event inside the longer background action."],
    ["imparfait","Set the scene: it was raining when you left.","Il pleuvait quand je suis sortie.","Il avait plu avant mon départ.","Il pleuvra demain.","Pleuvait describes what was in progress at the reference point."],
    ["plus-que-parfait","Dinner was already ready before you got home.","Paul avait préparé le dîner quand je suis rentrée.","Paul préparait le dîner quand je suis rentrée.","Paul a préparé le dîner après mon retour.","Avait préparé explicitly places the completed action before the arrival."],
    ["futur-proche","Use the near-future construction to react to the dark clouds.","Il va pleuvoir.","Il vient de pleuvoir.","Il pleuvait.","Va + infinitive links the prediction to what is happening now."],
    ["futur-simple","Give a promise in the simple future.","Je t’appellerai demain.","Je t’appellerais si j’avais ton numéro.","Je t’ai appelé hier.","Appellerai is future. Appellerais is conditional."],
    ["futur-anterieur","By noon tomorrow, the report will already be sent.","Demain, à midi, j’aurai déjà envoyé le rapport.","Demain, à midi, je serai en train d’envoyer le rapport.","Demain, à midi, je commencerai le rapport.","Aurai envoyé marks completion by the future deadline."],
    ["conditionnel-present","You don’t have time now. What would you do if you did?","Si j’avais le temps, je viendrais.","Si j’ai le temps demain, je viendrai.","Si j’avais eu le temps hier, je serais venu.","Si + imparfait sets up an imagined present situation; the result uses the conditionnel présent."],
    ["conditionnel-passe","You missed yesterday’s event. State an unreal past alternative.","Si j’avais su, je serais venu plus tôt.","Si je le sais demain, je viendrai plus tôt.","Si je pouvais venir demain, je viendrais plus tôt.","The unreal past result uses serais venu after si + plus-que-parfait."],
    ["subjonctif-present","Give a requirement with il faut que and the verb être.","Il faut que tu sois à l’heure.","Il faut que tu es à l’heure.","Il faut que tu es été à l’heure.","Il faut que takes the subjunctive; sois is its present form for tu."],
    ["subjonctif-passe","Say you’re glad this person has already finished.","Je suis contente que tu aies terminé.","Je souhaite que tu termines demain.","Je sais que tu as terminé.","Contente que sets the mood, and the completed action takes the past subjunctive."],
    ["imperatif-present","Give more than one visitor a straightforward command to wait.","Attendez ici.","Vous attendez ici tous les jours.","Vous attendriez ici si la porte était ouverte.","The imperative uses the vous verb form without the subject."],
    ["passe-simple","Which sentence uses the literary simple past?","Elle ouvrit la lettre et sourit.","Elle a ouvert la lettre et a souri.","Elle ouvrait souvent le courrier.","Ouvrit and sourit are passé simple forms; the first sentence uses the literary tense without auxiliaries."],
    ["gerondif","Explain the method you use to learn vocabulary.","J’apprends du vocabulaire en écoutant des podcasts.","J’apprends du vocabulaire après le déjeuner.","J’apprends du vocabulaire, mais je n’écoute pas de podcasts.","En écoutant tells us how you learn."],
    ["infinitif-passe","Put closing the door before taking the bus.","Après avoir fermé la porte, j’ai pris le bus.","Avant de fermer la porte, j’ai pris le bus.","J’ai pris le bus avant de fermer la porte.","Après avoir fermé marks completion before the next action."]
  ];
  const choiceItems=[
    ...meaning.map((m,i)=>({id:"legacy-"+i,tense:m[0],prompt:m[1],options:m.slice(2,5).map((text,k)=>({text,why:k===0?m[5]:""})),answer:0})),
    ...(Array.isArray(window.TenseChoiceExtra)?window.TenseChoiceExtra:[]).filter(e=>lessonBy[e.tense]&&e.options?.length===3&&[0,1,2].includes(e.answer)).map((e,i)=>({...e,id:e.id||"context-"+i,detail:true}))
  ];
  function completedExample(e){
    const answer=e.options[e.answer].text;
    const quoted=e.prompt.match(/«\s*([^»]+)»/);
    return quoted?.[1]?.includes("___")?quoted[1].trim().replace("___",()=>answer):answer;
  }
  function choicePool(){
    if(choiceScope==="missed")return choiceItems.filter(q=>state.choiceMisses[q.id]);
    if(choiceScope==="selected")return choiceItems.filter(q=>q.tense===id);
    if(choiceScope==="all")return choiceItems;
    return choiceItems.filter(q=>lessonBy[q.tense].level===choiceScope);
  }
  function choosePrompt(){
    const pool=choicePool(), previous=choice?.data.id;chosen=null;
    if(!pool.length){choice=null;return;}
    const key=choiceScope==="selected"?id:choiceScope;
    const seen=seenChoices.get(key)||new Set();seenChoices.set(key,seen);
    let next=pool.filter(e=>!seen.has(e.id));
    if(!next.length){seen.clear();next=pool.filter(e=>e.id!==previous);}
    if(!next.length)next=pool;
    const data=next[Math.trunc(Math.random()*next.length)];
    seen.add(data.id);
    const order=[0,1,2];
    for(let i=order.length-1;i>0;i--){const j=Math.trunc(Math.random()*(i+1));[order[i],order[j]]=[order[j],order[i]];}
    choice={data,order};
  }
  function choose(){
    if(!choice)choosePrompt();
    const l=section("Choose the tense in context"), span=make("div",{class:"tense-actions"});
    span.append(pickRef([["selected","Selected tense"],["Everyday","Mix everyday tenses"],["Advanced","Mix advanced forms"],["Literary","Mix literary forms"],["all","Mix all forms"],["missed","Review missed questions"]],x=>{choiceScope=x;choice=null;render();$("context-prompt")?.focus()},choiceScope,"Practice set"));
    l.append(span);
    const count=choicePool().length;
    l.append(paragraph(count+(count===1?" scenario":" scenarios")+" in this set. Choose the sentence that fits the situation.","tense-kicker"));
    if(!choice){l.append(paragraph(choiceScope==="missed"?"No missed context questions to review.":"No scenarios in this set yet."));return l}
    const x=choice.data, options=make("div",{class:"tense-choice-grid"});
    if(x.title)l.append(paragraph(x.title,"tense-kicker"));
    l.append(make("h3",{id:"context-prompt",tabindex:"-1"},x.prompt));
    for(const k of choice.order){
      const b=button(x.options[k].text,()=>{
        if(chosen!==null)return;
        chosen=k;
        const r=state.byTense[x.tense]||(state.byTense[x.tense]={});
        r.choices=(r.choices||0)+1;
        if(k===x.answer){r.choiceCorrect=(r.choiceCorrect||0)+1;delete state.choiceMisses[x.id];}
        else state.choiceMisses[x.id]=true;
        window.GrammarCapture?.record({title:"Choose the tense",mode:"tense-choice",topic:"Tense choice",tense:lessonBy[x.tense]?.name||x.tense,prompt:x.prompt,answer:x.options[k].text,expected:x.options[x.answer].text,correct:k===x.answer,category:"tense choice"});
        state.last=id;save();render();$("context-feedback")?.focus();
      });
      b.lang="fr";if(chosen!==null){b.disabled=true;if(k===x.answer)b.dataset.correct="true";else if(k===chosen)b.dataset.chosen="true";}
      options.append(b);
    }
    l.append(options);
    if(chosen!==null){
      const correct=chosen===x.answer, a=x.options[x.answer];
      const feedback=make("section",{id:"context-feedback",class:"tense-feedback","data-kind":correct?"correct":"incorrect",tabindex:"-1"});
      feedback.append(make("h3",{},correct?"Correct":"Not quite"),french("p",completedExample(x)),paragraph(a.why));
      if(x.detail){
        const why=make("details");why.append(make("summary",{},"Why the other choices don’t fit"));
        for(const k of choice.order.filter(k=>k!==x.answer))why.append(french("strong",x.options[k].text),paragraph(x.options[k].why));
        feedback.append(why);
      }
      l.append(feedback);
    }
    l.append(button(chosen===null?"Skip to a different scenario":"Next context",()=>{choosePrompt();render();$("context-prompt")?.focus()},chosen!==null?"site-cta":"site-cta secondary"));
    return l;
  }
  const clock=()=>{const n=until?Math.max(0,Math.ceil((until-Date.now())/1000)):seconds;return Math.floor(n/60)+":"+String(n%60).padStart(2,"0")};
  function stopTimer(){if(timer)clearInterval(timer);timer=null;until=0;}
  function tick(){const e=$("tense-clock");if(e)e.textContent=clock();if(until&&Date.now()>=until){clearInterval(timer);timer=null;$("tense-status").textContent="Time is up. Review the model when you are ready.";}}
  function speak(){
    const note=lessonBy[id], literary=note.level==="Literary";
    const l=section(literary?"Read, then retell it":"Speak from a prompt");
    l.append(paragraph(literary?"Recognize the literary form, then retell it in everyday spoken French.":"Speak before you look at the model. Use two or more complete sentences.","tense-kicker"),
      make("h3",{},note.scenario),make("div",{class:"tense-timer",id:"tense-clock","aria-label":"Time left"},clock()));
    const actions=make("div",{class:"tense-actions"});
    actions.append(pickRef([[30,"30 seconds"],[45,"45 seconds"],[60,"1 minute"],[90,"90 seconds"]],x=>{stopTimer();seconds=Number(x);render();},seconds,"Speaking time"));
    actions.append(button("Start timer",()=>{stopTimer();until=Date.now()+seconds*1000;timer=setInterval(tick,200);tick();},"site-cta"));
    actions.append(button(look?"Hide the example":"Show the example",()=>{look=!look;render();}));
    const finish=button(spoken?"Spoken round saved":"Mark spoken practice done",()=>{if(spoken)return;spoken=true;stopTimer();record("spoken");render();});
    finish.disabled=spoken;actions.append(finish);l.append(actions);
    if(look)l.append(french("blockquote",note.example,"tense-example"),button("Listen to the example",()=>sayFr(note.example)),paragraph("Self-check: Did you express the timing clearly? Check the verb ending and, for a compound form, the auxiliary and agreement.","tense-kicker"));
    if(spoken)l.append(paragraph("Nice work. Try saying it again without looking, or choose a different tense.","tense-kicker"),button("Practise this prompt again",()=>{spoken=false;look=false;stopTimer();render();}));
    return l;
  }
  function render(args={}){
    if(!args.keepReference)reference=reference||"parler";
    for(const b of tabs.querySelectorAll("button[data-mode]"))b.setAttribute("aria-pressed",String(b.dataset.mode===mode));
    const isEmbedded=Boolean(embedded[mode]);
    panel.hidden=isEmbedded;pick.closest(".tense-picker").hidden=isEmbedded;
    for(const [key,region] of Object.entries(embedded)){
      region.hidden=key!==mode;
      if(!region.hidden){
        const frame=region.querySelector("iframe");
        if(!frame.hasAttribute("src"))frame.setAttribute("src",frame.dataset.src);
        else fit(frame);
      }
    }
    if(!isEmbedded)panel.replaceChildren(({learn,choose,speak:()=>window.TenseOral.promptPanel(id,render),drills:()=>window.TenseOral.drillsPanel(id,render)})[mode]());
    paintSummary();
  }
  for(const level of ["Everyday","Advanced","Literary"]){
    const group=make("optgroup",{label:level});
    for(const t of TenseLessons.filter(v=>v.level===level)){const o=make("option",{value:t.id},t.name);o.selected=t.id===id;group.append(o);}
    pick.append(group);
  }
  pick.addEventListener("change",()=>{window.TenseOral.leave();id=pick.value;state.last=id;save();filter="common";current=null;answer=null;review=false;choice=null;chosen=null;spoken=false;look=false;stopTimer();render();});
  function changeMode(next){
    if(next!==mode){stopTimer();window.TenseOral.leave();mode=next;}
    history.replaceState(null,"",location.pathname+location.search+((mode==="speak"||mode==="drills")?"#"+mode:""));
    render();
  }
  for(const b of tabs.querySelectorAll("button[data-mode]"))b.addEventListener("click",()=>changeMode(b.dataset.mode));
  addEventListener("hashchange",()=>{
    const next=location.hash==="#speak"?"speak":location.hash==="#drills"?"drills":null;
    if(next&&mode!==next)changeMode(next);
  });
  addEventListener("tense-oral-progress",paintSummary);
  addEventListener("storage",paintSummary);
  addEventListener("pagehide",()=>{stopTimer();window.TenseOral.leave();});
  render();
})();
