(() => {
  "use strict";
  const bank=window.TcfExamLab||{}, view=document.getElementById("lab-view"), status=document.getElementById("lab-status");
  const KEY="french-tcf-exam-lab-v1", levels=["A1","A2","B1","B2","C1","C2"];
  const $=id=>document.getElementById(id);
  const t=(tag,value,attrs={})=>{const n=document.createElement(tag);if(value!==undefined)n.textContent=value;Object.entries(attrs).forEach(([k,v])=>n.setAttribute(k,v));return n};
  const node=(tag,cls)=>t(tag,undefined,{class:cls});
  const button=(label,fn,main=false)=>{const n=t("button",label,{type:"button",class:"site-cta"+(main?"":" secondary")});n.addEventListener("click",fn);return n};
  const link=(label,url,external=false)=>t("a",label,{href:url,...(external?{target:"_blank",rel:"noopener noreferrer"}:{})});
  const p=(value,cls="lab-lead")=>t("p",value,{class:cls});
  const french=(tag,value,cls="")=>t(tag,value,{class:cls,lang:"fr"});
  const list=(items,tag="ul")=>{const n=t(tag);items.forEach(x=>n.append(t("li",x)));return n};
  const actions=(...items)=>{const n=node("div","site-actions");n.append(...items);return n};
  const area=(title)=>{const n=node("section","expr-panel lab-section");n.append(t("h2",title,{id:"lab-section-title",tabindex:"-1"}));return n};
  const disclosure=(title,...body)=>{const d=t("details");d.append(t("summary",title),...body);return d};
  const wordCount=s=>s.trim()?s.trim().split(/\s+/u).filter(w=>/[\p{L}\p{N}]/u.test(w)).length:0;
  const fmt=ms=>{const n=Math.ceil(Math.max(0,ms)/1000);return Math.floor(n/60)+":"+String(n%60).padStart(2,"0")};
  function load(){try{const d=JSON.parse(localStorage.getItem(KEY));return d&&typeof d==="object"?d:{}}catch{return {}}}
  const state=load();state.listening=state.listening||{};state.completed=state.completed||{};
  let mode=routes(), tick=null, writingTask=0, writingSetId="", speakingSetId="", band="all", item=null, audio=null, utterance=null, playing=false, heard=false, selected=null, audioError="", midcount=new Set();
  const ranges=[[60,120],[120,150],[120,180]];
  const steps=[{tag:"Interview",ms:120000},{tag:"Prepare the interaction",ms:120000},{tag:"Interaction",ms:210000},{tag:"Give your opinion",ms:270000}];
  function routes(){
    const value=location.hash.slice(1);return ["writing","speaking","listening"].includes(value)?value:"overview";
  }
  function save(){try{localStorage.setItem(KEY,JSON.stringify(state));return true}catch{status.textContent="This browser couldn’t save your practice.";return false}}
  const announce=msg=>{status.textContent=msg};
  function sectionTab(next,focus=true){
    if(next!==mode) stopListening();
    mode=next;history.replaceState(null,"",location.pathname+location.search+(next==="overview"?"":"#"+next));
    render();
    if(focus)$("lab-section-title")?.focus();
  }
  document.querySelectorAll("[data-mode]").forEach(x=>x.addEventListener("click",()=>sectionTab(x.dataset.mode)));
  addEventListener("hashchange",()=>{const next=routes();if(next!==mode){stopListening();mode=next;render()}});
  const official="https://www.france-education-international.fr/test/tcf-canada";
  const examples="https://www.france-education-international.fr/test/exemples-epreuves-tcf";
  function overview(){
    const n=area("What the exam asks you to do");
    n.append(p("TCF Canada has four required sections. Use the numbers below to plan one focused session at a time."));
    const figures=[["Reading","39 questions · 60 min","TCF_Reading.html#exam"],["Listening","39 questions · 35 min","TCF_Exam_Lab.html#listening"],["Writing","3 tasks · 60 min","TCF_Exam_Lab.html#writing"],["Speaking","3 tasks · 12 min including preparation","TCF_Exam_Lab.html#speaking"]];
    const grid=node("div","lab-grid");
    for(const [name,desc,url] of figures){const x=link(name,url);x.className="site-card";x.replaceChildren(t("strong",name),t("span",desc));grid.append(x)}
    n.append(grid,disclosure("How to review after a practice session",list([
      "Reading or listening: note the evidence you missed, such as a number, negation, contrast, or speaker’s purpose. Redo only the missed items the next day.",
      "Writing: confirm that you answered all parts, used the right tone, and stayed within each word range before correcting sentence-level mistakes.",
      "Speaking: redo one answer aloud. Add a concrete example or a relevant follow-up question instead of memorizing the first version."
    ])),p("The prompts in this lab are original. These practice results don’t predict an official score or NCLC level."),
    actions(link("Official TCF Canada format",official,true),link("Official sample questions",examples,true)));
    return n;
  }
  function chooseSet(name,sets,id,onChoose){
    const label=t("label",name,{class:"expr-label"});
    const select=t("select",undefined,{class:"lab-select","aria-label":name});
    sets.forEach(s=>select.append(t("option",s.title,{value:s.id})));
    select.value=id||sets[0]?.id||"";
    select.addEventListener("change",()=>onChoose(select.value));label.append(select);return label;
  }
  function tallyCompletion(which,id){
    const c=state.completed[which]||(state.completed[which]={});
    c[id]=true;
  }
  const promptText=task=>[task?.prompt||"",...(task?.documents||[]).map(d=>[d.title,d.text||d].filter(Boolean).join("\n"))].join("\n\n");
  function recordHistory(kind,payload,options){
    try{return window.frenchStudyHistory?.record(kind,payload,options)||null}catch{return null}
  }
  function archiveWriting(w){
    if(w.archiveId)return true;
    if(!w.finished || !Array.isArray(w.answers))return false;
    const set=(bank.writing||[]).find(x=>x.id===w.id);
    const legacy=!Number.isSafeInteger(w.finishedAt);
    const answers=w.answers.map((response,i)=>({task:i+1,promptId:w.id+"-task-"+(i+1),prompt:promptText(set?.tasks[i]),response:String(response||""),wordCount:wordCount(String(response||""))}));
    const at=legacy?Date.now():w.finishedAt;
    const id="writing-"+w.id+"-"+w.until;
    const payload={title:set?.title||w.id,mode:"timed",promptId:w.id,answers,finishReason:legacy?"Earlier finished mock, date archived (completion time unavailable)":w.reason||"Finished",...(legacy?{legacy:true}:{durationSec:Math.min(3600,Math.max(0,Math.round((w.finishedAt-(w.until-3600000))/1000)))})};
    const saved=recordHistory("writing",payload,{id,at});
    if(saved){w.archiveId=saved;save();return true}return false;
  }
  function finishWriting(message,draw=true){
    const w=state.writing;if(!w||w.finished)return;
    w.finished=true;w.task=writingTask;w.reason=message;w.finishedAt=Math.min(Date.now(),w.until);tallyCompletion("writing",w.id);
    save();const archived=archiveWriting(w);if(draw)render();announce(message+(archived?" Your mock is in the writing portfolio.":" Portfolio could not save this mock; your three responses are still here."));
  }
  function writing(){
    const n=area("60-minute writing mock"), sets=bank.writing||[];
    if(!sets.length){n.append(p("No writing mocks loaded."));return n}
    const active=state.writing;
    if(!active){
      n.append(p("Do all three tasks in one session: a short message, an account with commentary, then a comparison and your position."),
        chooseSet("Writing set",sets,writingSetId,id=>{writingSetId=id}),
        actions(button("Start 60-minute mock",()=>{
          const id=writingSetId||sets[0].id;writingTask=0;
          state.writing={id,until:Date.now()+3600000,answers:["","",""],task:0,finished:false};save();render();$("lab-section-title")?.focus();
        },true)),p("Your draft saves as you type. The clock keeps running if you reload or leave this section."));
      return n;
    }
    const set=sets.find(s=>s.id===active.id);
    if(!set){n.append(p("This practice set is no longer available."),button("Clear this mock",()=>{
      if(!active.finished){active.finished=true;active.reason="Archived because the original set was unavailable";save();}
      if(!archiveWriting(active)){announce("The portfolio could not save this mock. Your responses have not been removed.");return;}
      delete state.writing;save();render();
    }));return n;}
    writingTask=Number.isInteger(active.task)&&active.task>=0&&active.task<3?active.task:0;
    const task=set.tasks[writingTask], count=wordCount(active.answers[writingTask]||""), [min,max]=ranges[writingTask];
    const nav=node("div","expr-choices");nav.setAttribute("aria-label","Writing tasks");
    for(let i=0;i<3;i++){
      const b=button("Task "+(i+1)+(active.answers[i]?.trim()?" ✓":""),()=>{
        active.task=i;save();render();$("lab-writing-prompt")?.focus();
      });
      b.setAttribute("aria-pressed",String(writingTask===i));nav.append(b);
    }
    const label=active.finished?"Session finished":"Time left";
    n.append(p(set.title),t("p",active.finished?label:fmt(active.until-Date.now()),{class:"lab-counter",id:"lab-clock","aria-label":label}),nav,
      french("h3",task.title),french("p",task.prompt,"lab-prompt"));
    n.lastElementChild.id="lab-writing-prompt";n.lastElementChild.tabIndex=-1;
    for(const doc of task.documents||[]){
      const d=node("article","expr-document");
      d.append(french("strong",doc.title),french("p",doc.text,"lab-prompt"));n.append(d);
    }
    const answer=t("textarea",undefined,{id:"lab-draft",lang:"fr",maxlength:"25000","aria-describedby":"lab-words"});
    answer.value=active.answers[writingTask]||"";answer.readOnly=active.finished;
    const wc=p("", "lab-info");wc.id="lab-words";wc.setAttribute("aria-live","polite");
    const labelWords=()=>{const c=wordCount(answer.value);wc.textContent=c+" "+(c===1?"word":"words")+" · Target: "+min+"–"+max+(c>max?" · Over target":c>=min?" · Within target":"");};
    labelWords();
    answer.addEventListener("input",()=>{active.answers[writingTask]=answer.value;save();labelWords()});
    n.append(t("label",active.finished?"Your saved response":"Your response",{for:"lab-draft",class:"expr-label"}));
    if(!active.finished && window.TcfWritingAccents)n.append(window.TcfWritingAccents.create(answer));
    n.append(answer,wc);
    if(writingTask===2)n.append(p("Practice split: compare the two viewpoints in about 40–60 words, then state and defend your view in about 80–120."));
    if(active.finished){
      n.append(p(active.reason||"Session finished."),disclosure("Self-check for this task",list(task.checklist||[])),
        actions(button("Start another mock",()=>{
          if(!archiveWriting(active)){announce("Your mock could not be archived. Nothing has been cleared; please retry.");return;}
          delete state.writing;save();render();
        }),button("Copy all three responses",async()=>{
          try{await navigator.clipboard.writeText(active.answers.map((a,i)=>"Task "+(i+1)+"\n"+a).join("\n\n"));announce("All three responses copied.")}
          catch{announce("Copy wasn’t available. Select the responses individually to copy them.");}
        })),link("Writing portfolio","Review.html#writing"),p("No automated grade. Use the criteria to review your own work."));
    }else{
      n.append(actions(button("Finish mock",()=>{
        const missing=active.answers.filter(x=>!x.trim()).length;
        if(confirm(missing?'Finish with '+missing+' blank '+(missing===1?'task?':'tasks?'):'Finish this mock? Your drafts will become read-only.'))finishWriting("Writing mock finished.");
      })),p(count===0?"You can move between tasks at any time.":"Your draft is saved."));
    }
    return n;
  }
  function speakingSet(s){return (bank.speaking||[]).find(x=>x.id===s.id)}
  function nextSpeaking(){
    const s=state.speaking;if(!s||s.done||!s.end)return;
    const expiredAt=s.end;
    let historyError=false;
    if(s.phase!==1){
      const i=s.phase===0?0:s.phase===2?1:2, set=speakingSet(s);
      const at=Math.min(Date.now(),expiredAt),durationSec=Math.max(0,Math.round((at-(expiredAt-steps[s.phase].ms))/1000));
      const captured=recordHistory("speaking",{title:set?.tasks[i]?.title||set?.title||s.id,mode:"timed",task:i+1,promptId:s.id+"-task-"+(i+1),prompt:promptText(set?.tasks[i]),durationSec,finishReason:at<expiredAt?"Rehearsal timer ended early":"Rehearsal timer completed"},{id:"speaking-"+s.id+"-"+s.phase+"-"+expiredAt,at});
      if(!captured)historyError=true;
    }
    if(s.phase===1){s.phase=2;s.end=expiredAt+steps[2].ms;}
    else if(s.phase===0||s.phase===2){s.phase++;s.end=null;}
    else{s.done=true;s.end=null;tallyCompletion("speaking",s.id);}
    save();render();announce((s.done?"Speaking mock finished.":steps[s.phase].tag)+(historyError?" This speaking attempt could not be saved to history.":""));
  }
  function speaking(){
    const n=area("12-minute speaking mock"), sets=bank.speaking||[];
    if(!sets.length){n.append(p("No speaking mocks loaded."));return n}
    const s=state.speaking;
    if(!s){
      n.append(p("Rehearse the interview, information-gathering role-play and opinion. A partner can play the examiner. Solo, speak your side aloud and leave space to imagine their reply."),
        chooseSet("Speaking set",sets,speakingSetId,id=>{speakingSetId=id}),
        actions(button("Set up speaking mock",()=>{
          state.speaking={id:speakingSetId||sets[0].id,phase:0,end:null,done:false};save();render();$("lab-section-title")?.focus();
        },true)),p("This lab times your practice. It doesn’t record or grade the attempt."));
      return n;
    }
    const set=speakingSet(s);
    if(!set){n.append(p("This practice set is no longer available."),button("Clear this mock",()=>{delete state.speaking;save();render()}));return n;}
    if(s.done){
      n.append(p("Speaking mock finished. Reflect on each task before you try another set."));
      set.tasks.forEach((item,i)=>n.append(disclosure("Task "+(i+1)+" self-check",list(item.checklist||[]))));
      n.append(actions(button("Choose another set",()=>{delete state.speaking;save();render()},true),link("Speaking history","Review.html#speaking")));return n;
    }
    const phase=steps[s.phase], i=s.phase===0?0:s.phase<3?1:2, task=set.tasks[i];
    n.append(p(set.title),t("h3","Task "+(i+1)+" · "+phase.tag),t("p",fmt(s.end?s.end-Date.now():phase.ms),{class:"lab-counter",id:"lab-clock","aria-label":"Time left"}));
    if(s.end){
      n.append(french("p",task.prompt,"lab-prompt"));
      if(i===0&&task.questions?.length){const q=list(task.questions,"ol");q.lang="fr";n.append(q);}
      if(i===1&&task.partner?.length){const q=list(task.partner);q.lang="fr";n.append(disclosure("Examiner notes for a practice partner",q));}
      if(s.phase===1)n.append(p("Prepare now. The response timer starts automatically when preparation ends."));
      if(s.phase!==1)n.append(actions(button("Finish this task early",()=>{if(confirm("Move on before time is up?"))nextSpeaking();})));
    }else{
      n.append(p(i===0?"The interview questions appear when you start.":i===1?"You’ll get two minutes to read and prepare, followed by three minutes and thirty seconds to speak.":"The opinion question appears when you start. No separate preparation time."),
        actions(button("Start "+(i===1?"preparation":"task "+(i+1)),()=>{s.end=Date.now()+phase.ms;save();render()},true)));
    }
    n.append(actions(button("End rehearsal",()=>{if(confirm("End this rehearsal and return to the set picker?")){delete state.speaking;save();render()}})));
    return n;
  }
  function stopListening(){
    const clip=audio;audio=null;playing=false;
    if(clip){clip.onended=null;clip.onerror=null;clip.pause();clip.removeAttribute("src");}
    const speech=utterance;utterance=null;
    if(speech&&"speechSynthesis" in window){speech.onend=null;speech.onerror=null;speechSynthesis.cancel();}
  }
  function clearListening(){stopListening();item=null;heard=false;selected=null;audioError="";}
  let reviewing=false;
  function listenNext({review=reviewing}={}){
    reviewing=review;clearListening();
    const pool=(bank.listening||[]).filter(x=>(band==="all"||x.level===band)&&(!review||state.listening[x.id]?.last===false));
    const unseen=pool.find(x=>!midcount.has(x.id));
    if(unseen){item=unseen;midcount.add(item.id);}
    else if(pool.length&&!review){midcount=new Set();item=pool[0];midcount.add(item.id);}
    else if(review){reviewing=false;announce("End of the missed-question review.");}
    render();
  }
  let practiceTextOnly=false;
  function playListening(){
    const playingItem=item;
    if(!playingItem||heard||playing)return;
    playing=true;audioError="";
    const fail=message=>{
      if(item!==playingItem)return;stopListening();audioError=message;render();
    };
    const done=()=>{
      if(item!==playingItem||!playing)return;
      playing=false;heard=true;practiceTextOnly=false;render();$("lab-listening-question")?.focus();
    };
    function browserVoice(){
      if(!("speechSynthesis" in window)||!("SpeechSynthesisUtterance" in window)){
        fail("This browser doesn’t have French audio playback. You can read the transcript instead.");return;
      }
      const voice=speechSynthesis.getVoices().find(v=>/^fr(?:-|_)/i.test(v.lang));
      if(!voice){fail("No French voice is installed in this browser. Use the transcript, or enable a French voice on this device.");return;}
      utterance=new SpeechSynthesisUtterance(playingItem.script);
      utterance.voice=voice;utterance.lang=voice.lang;utterance.rate=playingItem.level==="A1"?.87:playingItem.level==="A2"?.94:1;
      utterance.onend=done;utterance.onerror=()=>fail("The French voice couldn’t play this item. Try again or use the transcript.");
      speechSynthesis.speak(utterance);
    }
    if(playingItem.audio){
      audio=new Audio(playingItem.audio);audio.preload="auto";audio.onended=done;
      audio.onerror=()=>fail("The audio couldn’t load. Try again or open the transcript instead.");
      audio.play().catch(()=>fail("The audio couldn’t start. Tap to try again or use the transcript."));
    }else browserVoice();
    render();
  }
  function listening(){
    const n=area("One-play listening practice"), items=bank.listening||[];
    const tracked=Object.values(state.listening);
    const due=tracked.filter(x=>x.last===false).length;
    n.append(p("Listen once with the transcript hidden. The question appears after the clip, like the official test. These original drills are shorter than a full exam and aren’t scored on the TCF scale."));
    if(tracked.length)n.append(p(tracked.length+" of "+items.length+" audio questions attempted · "+due+" to review","lab-info"));
    if(!item){
      const cb=t("select",undefined,{class:"lab-select","aria-label":"Difficulty"});
      for(const l of ["all",...levels])cb.append(t("option",l==="all"?"All levels (A1–C2)":l,{value:l}));
      cb.value=band;cb.addEventListener("change",()=>{band=cb.value;midcount=new Set()});
      const header=t("label","Difficulty",{class:"expr-label"});header.append(cb);
      const missed=button("Review missed questions",()=>{band="all";midcount=new Set();listenNext({review:true});});
      missed.disabled=due===0;
      n.append(header,actions(button("Start listening",()=>{midcount=new Set();listenNext({review:false})},true),missed),
        p("Audio uses synthetic narration. A transcript is available after each answer, or as unscored text practice."));
      return n;
    }
    n.append(p(item.level+" · "+item.title));
    if(!heard){
      const play=button(playing?"Playing…":"Play once",playListening,true);play.disabled=playing;
      const textOnly=button("Use transcript instead",()=>{
        stopListening();heard=true;practiceTextOnly=true;render();$("lab-listening-question")?.focus();
      });
      textOnly.disabled=playing;
      n.append(actions(play,textOnly,button("Back to listening sets",()=>{clearListening();reviewing=false;render()})));
      if(audioError)n.append(p(audioError,"lab-info"));
      return n;
    }
    if(practiceTextOnly)n.append(p("Text practice only. This won’t count toward listening results.","lab-info"),french("blockquote",item.script,"lab-transcript"));
    const title=french("h3",item.question);title.id="lab-listening-question";title.tabIndex=-1;n.append(title);
    const box=node("div","lab-question");
    item.choices.forEach((c,i)=>{
      const b=button("ABCD"[i]+". "+c,()=>{
        if(selected!==null)return;
        selected=i;
        if(!practiceTextOnly){
          const existing=state.listening[item.id]||{};
          state.listening[item.id]={n:(existing.n||0)+1,last:i===item.answer};save();
          // Original one-play drills are individual practice items, not a full TCF test.
          recordHistory("test",{title:item.title,skill:"listening",mode:"one-play",level:item.level,total:1,correctCount:i===item.answer?1:0,incorrectCount:i===item.answer?0:1,blankCount:0,finishReason:"completed",questions:[{id:item.id,level:item.level,selected:i,correct:i===item.answer}]});

        }
        render();$("lab-listening-feedback")?.focus();
      });
      b.lang="fr";
      if(selected!==null){b.disabled=true;if(i===item.answer)b.dataset.right="true";else if(i===selected)b.dataset.wrong="true";}
      box.append(b);
    });
    n.append(box);
    if(selected!==null){
      const feedback=p((selected===item.answer?"Correct. ":"Not quite. ")+item.why,"lab-info");feedback.id="lab-listening-feedback";feedback.tabIndex=-1;n.append(feedback);
      if(!practiceTextOnly)n.append(disclosure("Read the transcript",french("p",item.script,"lab-transcript")));
      n.append(actions(button("Next question",()=>listenNext(),true),button("Back to listening sets",()=>{clearListening();reviewing=false;render()})));
    }
    return n;
  }
  function clockTick(){
    const w=state.writing,s=state.speaking;
    if(w&&!w.finished&&w.until<=Date.now()){
      if(mode==="writing"){finishWriting("Time is up. Your drafts have been saved for review.");return;}
      finishWriting("Time is up. Your drafts have been saved for review.",false);
    }
    if(s&&!s.done&&s.end&&s.end<=Date.now()){nextSpeaking();return;}
    const clock=$("lab-clock");if(!clock)return;
    const end=mode==="writing"&&!w?.finished?w?.until:mode==="speaking"?s?.end:null;
    if(end){clock.textContent=fmt(end-Date.now());clock.dataset.low=String(end-Date.now()<=300000&&mode==="writing");}
  }
  function render(){
    document.querySelectorAll("[data-mode]").forEach(x=>x.setAttribute("aria-pressed",String(x.dataset.mode===mode)));
    view.replaceChildren(({overview,writing,speaking,listening})[mode]());
  }
  addEventListener("pagehide",()=>{clearInterval(tick);stopListening();});
  addEventListener("pageshow",e=>{if(e.persisted){clearInterval(tick);tick=setInterval(clockTick,250);render();clockTick();}});
  render();clockTick();tick=setInterval(clockTick,250);
})();
