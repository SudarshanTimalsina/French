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
  const entry=d=>state.days[dKey(d)]||(state.days[dKey(d)]={tasks:{},seen:{}});
  const isDone=d=>d.tasks.length>0&&d.tasks.every(t=>state.days[dKey(d)]?.tasks?.[t.number]===true||state.days[dKey(d)]?.tasks?.[t.number]==="skipped");
  const push=()=>{try{localStorage.setItem(key,JSON.stringify(state));return true}catch{status.textContent="Progress couldn’t be saved in this browser.";return false}};
  const resume=()=>{const saved=data.findIndex(d=>dKey(d)===state.resume);if(saved>=0)return saved;
    const i=data.findIndex(d=>d.tasks.length&&!isDone(d)&&new Set(old[dKey(d)]||[]).size<3);return i<0?0:i};
  function navigate(i,{focus=true}={}){
    current=Math.max(0,Math.min(i,data.length-1));history.replaceState(null,"","#"+dKey(data[current]));render();
    if(focus)$("study-current-title").focus();
  }
  function finish(t,r,defer=false,skip=false){
    const d=data[current], p=entry(d);
    if(r!==null){const a=p.seen[t.number]||(p.seen[t.number]=[]);if(!a.includes(r))a.push(r)}
    const expected=t.links.map((x,i)=>[x,i]).filter(([x])=>!(x.kind==="test"&&t.test?.kind==="listening"));
    // Listening preview review is not a completed listening exam.
    if(r===null || (expected.length>0&&expected.length===t.links.length&&expected.every(([,i])=>p.seen[t.number]?.includes(i))))p.tasks[t.number]=skip?"skipped":true;
    const advance=isDone(d)&&current<data.length-1;
    state.resume=dKey(data[advance?current+1:current]);const saved=push();
    if(defer)return;
    if(advance){hideVideo();navigate(current+1);if(saved)status.textContent="Day completed. Next study day opened."}
    else{render();if(saved)status.textContent="Progress saved."}
  }
  function hideVideo(){$("course-video").hidden=true;$("course-player").replaceChildren()}
  $("close-course-video").addEventListener("click",hideVideo);
  function resources(nodes,t){
    const actions=make("div",{class:"site-actions"});
    nodes.forEach((r,i)=>{
      let u;try{u=new URL(r.url,location.href)}catch{return}
      if(!["http:","https:"].includes(u.protocol))return;
      if(r.kind==="video"&&/^[-\w]{11}$/.test(r.videoId)){
        actions.append(button(nodes.filter(l=>l.kind==="video").length>1?"Watch video "+(nodes.slice(0,i+1).filter(l=>l.kind==="video").length):"Watch video",()=>{
          $("course-player").replaceChildren(make("iframe",{src:"https://www.youtube-nocookie.com/embed/"+r.videoId,title:"Study video",allow:"encrypted-media; picture-in-picture; fullscreen",allowfullscreen:"",referrerpolicy:"strict-origin-when-cross-origin"}));
          $("course-youtube-fallback").href=u.href;$("course-video").hidden=false;$("close-course-video").focus();
          if(t)finish(t,i);
        }));
      }
      const internal=u.origin===location.origin;
      const name=r.kind==="video"?"Open on YouTube":r.title;
      const a=make("a",{class:"site-cta secondary",href:u.href,...(internal?{}:{target:"_blank",rel:"noopener noreferrer"})},name);
      if(t){a.addEventListener("click",()=>finish(t,i,internal));a.addEventListener("auxclick",e=>{if(e.button===1)finish(t,i,true)})}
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
    summary.replaceChildren(make("span",{},completed+" of "+total+" study days finished"),make("progress",{max:total,value:completed,"aria-label":"Study days completed"}));
    if(old[k]?.length&&!seen)summary.append(make("span",{},"You opened tasks on this day in the earlier version."));
    const controls=make("div",{class:"course-picker"}), cycle=make("select",{id:"study-cycle"}),day=make("select",{id:"study-day"});
    for(const c of [...new Set(data.map(v=>v.id))])cycle.append(make("option",{value:c},data.find(v=>v.id===c).title));
    for(const x of data.filter(x=>x.id===d.id))day.append(make("option",{value:x.day},"Day "+x.day));
    cycle.value=d.id;day.value=d.day;
    cycle.addEventListener("change",()=>{hideVideo();navigate(data.findIndex(x=>x.id===cycle.value),{focus:false})});
    day.addEventListener("change",()=>{hideVideo();navigate(data.findIndex(x=>x.id===d.id&&x.day===Number(day.value)),{focus:false})});
    const cl=make("label",{for:"study-cycle"},"Cycle"),dl=make("label",{for:"study-day"},"Day");cl.append(cycle);dl.append(day);controls.append(cl,dl);
    const actions=make("div",{class:"site-actions"});
    const other=(i)=>{hideVideo();navigate(i)};
    const prev=button("Previous day",()=>other(current-1)), next=button("Next day",()=>other(current+1),true);
    prev.disabled=current===0;next.disabled=current===data.length-1;
    actions.append(prev,next,button("Resume",()=>other(resume())),button("Go to beginning",()=>other(0)));
    root.replaceChildren(controls,actions,make("h2",{id:"study-current-title",tabindex:"-1"},d.title+" · Day "+d.day));
    if(d.type==="empty")root.append(make("p",{class:"site-note"},"The original plan has no lesson for this day. Continue to the next day."));
    if(d.type==="review")root.append(make("p",{class:"site-note"},d.tasks.length?"Self-study review. Use the flashcards below.":"Self-study review day. Revisit a previous lesson or continue when you’re ready."));
    if(d.notes.length){
      const note=make("details",{class:"course-task"});note.append(make("summary",{},"Study notes"));
      for(const group of d.notes){blocks(note,group.blocks);if(group.links.length)note.append(resources(group.links));}
      root.append(note);
    }
    const list=make("ol",{class:"course-tasks"});
    for(const t of d.tasks){
      const done=seen?.tasks?.[t.number]===true, skipped=seen?.tasks?.[t.number]==="skipped";
      const card=make("li",{class:"course-task","data-opened":String(done)}), heading=make("h3",{},"Task "+t.number+" · "+t.title);
      card.append(heading);
      if(t.test){
        const info=t.test.assignment==="source-number"?"This uses the test number listed in the original plan.":"The original link did not show a test number. This is the scheduled replacement from this site’s test bank.";
        card.append(make("p",{},info));
        if(t.test.kind==="listening")card.append(make("p",{class:"site-note"},"Audio and some pictures are not packaged in this preview. You can review the test, but it isn’t a complete listening exam yet."));
      }
      blocks(card,t.blocks);
      if(t.missing?.length)card.append(make("p",{class:"site-note"},"An attachment referenced in the original lesson isn’t included in the repository."));
      if(t.links.length)card.append(resources(t.links,t));
      const doneActions=make("div",{class:"site-actions"});
      if(!t.test||t.test.kind!=="listening")doneActions.append(button(done?"Completed":"Mark task done",()=>finish(t,null)));
      else doneActions.append(button(skipped?"Skipped in this preview":"Skip unavailable audio for now",()=>finish(t,null,false,true)));
      if(done||skipped)doneActions.querySelector("button")?.setAttribute("disabled","");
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
