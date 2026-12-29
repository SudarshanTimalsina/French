(() => {
  "use strict";
  const $=id=>document.getElementById(id), root=$("course-day"), summary=$("course-summary"), status=$("course-status");
  const key="french-tcf-study-v2";
  const read=k=>{try{return JSON.parse(localStorage.getItem(k))||{}}catch{return {}}};
  const old=read("french-tcf-prep-v1").opened||{};
  const state=read(key);
  if(!state.days||typeof state.days!=="object")state.days={};
  let data=[], current=0;
  const make=(tag,props={},text)=>{const e=document.createElement(tag);Object.entries(props).forEach(([k,v])=>e.setAttribute(k,v));if(text!==undefined)e.textContent=text;return e};
  function button(title,fn,primary=false){const b=make("button",{type:"button",class:"site-cta"+(primary?"":" secondary")},title);b.addEventListener("click",fn);return b}
  const dKey=d=>d.id+"-"+d.day;
  function entry(d){
    const k=dKey(d);
    if(!state.days[k]||typeof state.days[k]!=="object")state.days[k]={tasks:{},seen:{}};
    const p=state.days[k];
    for(const field of ["tasks","seen","confirmations"])if(!p[field]||typeof p[field]!=="object"||Array.isArray(p[field]))p[field]={};
    return p;
  }
  function confirmation(p,n){
    const c=p?.confirmations?.[n];
    return c&&typeof c==="object"&&["completed","undone","skipped"].includes(c.status)&&Number.isSafeInteger(c.at)&&c.at>0?c:null;
  }
  function priorTaskStatus(p,n){
    return p?.tasks?.[n]===true?"legacy-complete":p?.tasks?.[n]==="skipped"?"skipped":"incomplete";
  }
  function effectiveTask(p,n){
    const c=confirmation(p,n);
    if(c?.status==="completed")return "completed";
    if(c?.status==="skipped")return "skipped";
    if(c?.status==="undone")return c.priorStatus;
    return priorTaskStatus(p,n);
  }
  const isDone=d=>d.tasks.length>0&&d.tasks.every(t=>["completed","legacy-complete","skipped"].includes(effectiveTask(state.days[dKey(d)],t.number)));
  const push=()=>{try{localStorage.setItem(key,JSON.stringify(state));return true}catch{status.textContent="Progress couldn’t be saved in this browser.";return false}};
  const resume=()=>{const saved=data.findIndex(d=>dKey(d)===state.resume);if(saved>=0)return saved;
    const i=data.findIndex(d=>d.tasks.length&&!isDone(d)&&new Set(old[dKey(d)]||[]).size<3);return i<0?0:i};
  function navigate(i,{focus="study-current-title"}={}){
    current=Math.max(0,Math.min(i,data.length-1));history.replaceState(null,"","#"+dKey(data[current]));render();
    if(focus)$(focus)?.focus({preventScroll:focus!=="study-current-title"});
  }
  function historyEvent(d,t,status,stamp){
    const resourceType=t.test?.kind||(t.links||[]).map(r=>r.kind||"webpage").filter((x,i,a)=>a.indexOf(x)===i).join(" + ")||"guided practice";
    try{
      window.frenchStudyHistory?.record("study",{
        title:"Practice for TCF · "+d.title+" · Day "+d.day+" · "+t.title,
        course:"Practice for TCF",day:d.title+" · Day "+d.day,task:t.number,
        taskTitle:t.title,resourceType,status
      },{id:"study-tcf-"+dKey(d)+"-"+t.number+"-"+stamp,at:stamp});
    }catch{/* Keep the existing course progress independent of review history. */}
  }
  function openResource(t,r,defer=false){
    const d=data[current],p=entry(d);
    if(!Array.isArray(p.seen[t.number]))p.seen[t.number]=[];
    if(!p.seen[t.number].includes(r))p.seen[t.number].push(r);
    // A click means the material was opened, not necessarily completed.
    if(!isDone(d))state.resume=dKey(d);
    const saved=push();
    if(!defer){render();if(saved)status.textContent="Resource opened. Mark the task done when you finish.";}
  }
  function completeTask(t,action="completed"){
    const d=data[current],p=entry(d),old=confirmation(p,t.number),wasDone=isDone(d);
    const effective=effectiveTask(p,t.number);
    if(action==="completed"&&effective==="completed")return;
    if(action==="skipped"&&["completed","legacy-complete","skipped"].includes(effective))return;
    if(action==="undone"&&!["completed","skipped"].includes(old?.status))return;
    // Keep the state from before a confirmation so undo can restore a legacy
    // completion/skip without losing prior useful progress.
    const priorStatus=action==="undone"?old.priorStatus:effective==="completed"?"legacy-complete":effective;
    const stamp=Math.max(Date.now(),(old?.at||0)+1);
    p.confirmations[t.number]={status:action,at:stamp,priorStatus};
    if(action==="completed"||(action==="undone"&&priorStatus==="legacy-complete"))p.tasks[t.number]=true;
    else if(action==="skipped"||(action==="undone"&&priorStatus==="skipped"))p.tasks[t.number]="skipped";
    else delete p.tasks[t.number];
    historyEvent(d,t,action,stamp);
    const advance=!wasDone&&isDone(d)&&current<data.length-1;
    if(advance||!isDone(d))state.resume=dKey(data[advance?current+1:current]);
    const saved=push();
    if(advance){hideVideo();navigate(current+1);if(saved)status.textContent="Day finished. Next study day opened.";}
    else{render();if(saved)status.textContent=action==="completed"?"Task completed.":action==="skipped"?"Listening task skipped.":"Confirmation undone.";}
  }
  function hideVideo(){$("course-video").hidden=true;$("course-player").replaceChildren()}
  $("close-course-video").addEventListener("click",()=>{hideVideo();$("study-current-title")?.focus();});
  function resources(nodes,t){
    const actions=make("div",{class:"site-actions"});
    nodes.forEach((r,i)=>{
      let u;try{u=new URL(r.url,location.href)}catch{return}
      if(!["http:","https:"].includes(u.protocol))return;
      if(r.kind==="video"&&/^[-\w]{11}$/.test(r.videoId)){
        actions.append(button(nodes.filter(l=>l.kind==="video").length>1?"Watch video "+(nodes.slice(0,i+1).filter(l=>l.kind==="video").length):"Watch video",()=>{
          $("course-player").replaceChildren(make("iframe",{src:"https://www.youtube-nocookie.com/embed/"+r.videoId,title:"Study video",allow:"encrypted-media; picture-in-picture; fullscreen",allowfullscreen:"",referrerpolicy:"strict-origin-when-cross-origin"}));
          $("course-youtube-fallback").href=u.href;$("course-video").hidden=false;$("close-course-video").focus();
          if(t)openResource(t,i);
        }));
      }
      const internal=u.origin===location.origin;
      const name=r.kind==="video"?"Open on YouTube":r.title;
      const a=make("a",{class:"site-cta secondary",href:u.href,...(internal?{}:{target:"_blank",rel:"noopener noreferrer"})},name);
      if(t){a.addEventListener("click",()=>openResource(t,i,internal));a.addEventListener("auxclick",e=>{if(e.button===1)openResource(t,i,true)})}
      actions.append(a);
    });
    return actions;
  }
  function blocks(owner,values){
    let bullets, where=owner;
    for(const item of values){
      if(item.kind==="heading" && /^(answer|grading)$/i.test(item.text)){
        const d=make("details");d.append(make("summary",{},item.text==="ANSWER"?"Sample answer":"Grading notes"));owner.append(d);where=d;bullets=null;continue;
      }
      if(item.kind==="heading"&&/^(question|sujet|expression|tâche)/i.test(item.text))where=owner;
      if(item.kind==="bullet"){
        if(!bullets){bullets=make("ul");where.append(bullets)}bullets.append(make("li",{},item.text));
      }else{bullets=null;where.append(make(item.kind==="heading"?"h4":"p",{},item.text))}
    }
  }
  function render(){
    const d=data[current], k=dKey(d), seen=state.days[k];
    const completed=data.filter(isDone).length, total=data.filter(x=>x.tasks.length).length;
    summary.replaceChildren(make("span",{},completed+" of "+total+" study days finished (including skipped tasks)"),make("progress",{max:total,value:completed,"aria-label":"Study days completed"}));
    if(old[k]?.length&&!seen)summary.append(make("span",{},"You previously opened tasks on this day."));
    const controls=make("div",{class:"course-picker"}), cycle=make("select",{id:"study-cycle"}),day=make("select",{id:"study-day"});
    for(const c of [...new Set(data.map(v=>v.id))])cycle.append(make("option",{value:c},data.find(v=>v.id===c).title));
    for(const x of data.filter(x=>x.id===d.id))day.append(make("option",{value:x.day},"Day "+x.day));
    cycle.value=d.id;day.value=d.day;
    cycle.addEventListener("change",()=>{hideVideo();navigate(data.findIndex(x=>x.id===cycle.value),{focus:"study-cycle"})});
    day.addEventListener("change",()=>{hideVideo();navigate(data.findIndex(x=>x.id===d.id&&x.day===Number(day.value)),{focus:"study-day"})});
    const cl=make("label",{for:"study-cycle"},"Cycle"),dl=make("label",{for:"study-day"},"Day");cl.append(cycle);dl.append(day);controls.append(cl,dl);
    const actions=make("div",{class:"site-actions"});
    const other=(i)=>{hideVideo();navigate(i)};
    const prev=button("Previous day",()=>other(current-1)), next=button("Next day",()=>other(current+1),true);
    prev.disabled=current===0;next.disabled=current===data.length-1;
    actions.append(prev,next,button("Resume",()=>other(resume())),button("Go to beginning",()=>other(0)));
    root.replaceChildren(controls,actions,make("h2",{id:"study-current-title",tabindex:"-1"},d.title+" · Day "+d.day));
    if(d.type==="empty")root.append(make("p",{class:"site-note"},"No lesson today. Review a previous task or continue to the next day."));
    if(d.type==="review")root.append(make("p",{class:"site-note"},d.tasks.length?"Self-study review. Use the flashcards below.":"Self-study review day. Revisit a previous lesson or continue when you’re ready."));
    if(d.notes.length){
      const note=make("details",{class:"course-task"});note.append(make("summary",{},"Study notes"));
      for(const group of d.notes){blocks(note,group.blocks);if(group.links.length)note.append(resources(group.links));}
      root.append(note);
    }
    const list=make("ol",{class:"course-tasks"});
    for(const t of d.tasks){
      const effective=effectiveTask(seen,t.number), c=confirmation(seen,t.number);
      const done=["completed","legacy-complete"].includes(effective),skipped=effective==="skipped";
      const card=make("li",{class:"course-task","data-opened":String(done)}), heading=make("h3",{},"Task "+t.number+" · "+t.title);
      card.append(heading);
      const opened=Array.isArray(seen?.seen?.[t.number])?seen.seen[t.number].length:0;
      const completionNote=c?.status==="completed"?"Completed "+new Date(c.at).toLocaleDateString()
        :done?"Previously marked complete (date not recorded)":skipped?(c?.status==="skipped"?"Skipped "+new Date(c.at).toLocaleDateString():"Previously skipped")
        :opened?"Opened "+opened+" material"+(opened===1?"":"s")+" · Not marked complete":"Not marked complete";
      card.append(make("p",{class:"course-task-meta"},completionNote));
      if(t.test){
        if(t.test.kind==="listening")card.append(make("p",{class:"site-note"},"Practise with the listening test or review the transcripts. Some questions need pictures that aren’t available."));
      }
      blocks(card,t.blocks);
      if(t.missing?.length)card.append(make("p",{class:"site-note"},"One or more materials for this task are unavailable."));
      if(t.links.length)card.append(resources(t.links,t));
      const doneActions=make("div",{class:"site-actions"});
      if(c?.status==="completed"){
        doneActions.append(button("Undo completion",()=>completeTask(t,"undone")));
      }else{
        // All tasks, including listening, can now be honestly marked complete.
        doneActions.append(button(done?"Record completion today":"Mark task done",()=>completeTask(t,"completed"),!done));
        if(t.test?.kind==="listening"&&!done&&!skipped)doneActions.append(button("Skip listening for now",()=>completeTask(t,"skipped")));
        if(c?.status==="skipped")doneActions.append(button("Undo skip",()=>completeTask(t,"undone")));
        if(done)card.append(make("small",{class:"site-note"},"Your earlier progress is preserved. Record a new completion only after finishing this task today."));
      }
      card.append(doneActions);list.append(card);
    }
    if(d.tasks.length)root.append(list);
  }
  (async()=>{
    try{
      const r=await fetch("tcf-study-days.json");if(!r.ok)throw Error();
      const result=await r.json();
      if(result.modules.length!==3||result.modules.some(x=>x.days.length!==30))throw Error();
      data=result.modules.flatMap(m=>m.days.map(d=>({...d,id:m.id,title:m.title})));
      const linked=data.findIndex(d=>dKey(d)===location.hash.slice(1));navigate(linked<0?resume():linked,{focus:false});
      addEventListener("pageshow",e=>{if(e.persisted)render()});
    }catch {root.textContent="Couldn’t load the TCF study plan. Reload this page to try again."}
  })();
})();
