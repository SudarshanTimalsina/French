(() => {
  "use strict";
  const progress=window.LearnProgress;
  const $=id=>document.getElementById(id);
  const block=$("course-day"),notice=$("course-status"),summary=$("course-summary"),video=$("course-video"),player=$("course-player");
  const resumeButton=$("learn-resume"),startButton=$("learn-start");
  let state=progress.read(),levels=[],view={...state.resume};
  const ui=(tag,attrs={},label)=>{const el=document.createElement(tag);for(const [k,v] of Object.entries(attrs))el.setAttribute(k,String(v));if(label!==undefined)el.textContent=label;return el};
  const nextDay=({level,day})=>day<30?{level,day:day+1}:level<7?{level:level+1,day:1}:null;
  const label=({level,day})=>"Level "+level+" · Day "+day;
  const selected=()=>levels[view.level-1]?.days[view.day-1];
  const entry=(at=view)=>{
    const key=progress.id(at.level,at.day);
    if(!Object.hasOwn(state.days,key)||!state.days[key]||typeof state.days[key]!=="object")state.days[key]={done:[],opened:{}};
    const s=state.days[key];
    if(!Array.isArray(s.done))s.done=[];
    if(!s.opened||typeof s.opened!=="object")s.opened={};
    return s;
  };
  const dayDone=s=>progress.completed(s);
  function say(message){ notice.textContent=message; }
  function persistence(message){
    if(progress.write(state))return message;
    return message+" This browser did not save the change.";
  }
  function isDone(s,i){return s.done.includes(i);}
  function safeLink(resource){
    try {
      const u=new URL(resource.url,location.href);
      if(u.username||u.password)return null;
      if(u.origin===location.origin&&/\/(TCF_Reading|TCF_Listening|Practice_Grammar|Conj|daily|Passe)\.html$/.test(u.pathname))return u;
      return u.protocol==="https:"?u:null;
    }catch{return null;}
  }
  function videoId(url){
    const host=url?.hostname?.replace(/^www\./,"");
    const id=host==="youtu.be"?url.pathname.split("/")[1]:["youtube.com","m.youtube.com","youtube-nocookie.com"].includes(host)?url.searchParams.get("v")||url.pathname.match(/^\/(?:shorts|embed|live)\/([^/]+)/)?.[1]:null;
    return id&&/^[A-Za-z0-9_-]{11}$/.test(id)?id:null;
  }
  function showVideo(r,url,id){
    const src=new URL("https://www.youtube-nocookie.com/embed/"+id);
    const start=Number(r.startSeconds);
    if(Number.isInteger(start)&&start>0&&start<=86400)src.searchParams.set("start",String(start));
    player.replaceChildren(ui("iframe",{src:src.href,title:r.title||"Video lesson",allow:"encrypted-media; picture-in-picture; fullscreen",allowfullscreen:"",referrerpolicy:"strict-origin-when-cross-origin"}));
    $("course-video-title").textContent=r.title||"Video lesson";$("course-youtube-fallback").href=url.href;
    video.hidden=false;video.scrollIntoView({block:"nearest",behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth"});$("close-course-video").focus({preventScroll:true});
  }
  $("close-course-video").addEventListener("click",()=>{player.replaceChildren();video.hidden=true;block.querySelector("h2")?.focus({preventScroll:true});});
  function validResources(task){
    return (Array.isArray(task.resources)?task.resources:[]).flatMap((r,i)=>{const url=safeLink(r);return url?[{r,url,i}]:[]});
  }
  function finishTask(s,i){
    if(!s.done.includes(i))s.done.push(i);
  }
  function record(taskIndex,resourceIndex,{defer=false,explicit=false}={}){
    const at={...view}, day=selected(), s=entry(at), task=day.tasks[taskIndex];
    if(!Array.isArray(s.opened[taskIndex]))s.opened[taskIndex]=[];
    const seen=s.opened[taskIndex];
    if(Number.isInteger(resourceIndex)&&!seen.includes(resourceIndex))seen.push(resourceIndex);
    const allowed=validResources(task);
    const wasDayDone=dayDone(s),wasTaskDone=isDone(s,taskIndex);
    if(explicit||(allowed.length&&allowed.every(x=>seen.includes(x.i)))) finishTask(s,taskIndex);
    let status=wasTaskDone?"Resource opened.":isDone(s,taskIndex)?"Task "+(taskIndex+1)+" complete.":"Resource opened.";
    if(!wasDayDone&&dayDone(s)){
      const next=nextDay(at);
      if(next){
        state.resume=next;view=next;status=label(at)+" complete. "+label(next)+" is ready.";
      }else{
        state.resume=at;status=label(at)+" complete.";
      }
    }else if(!wasDayDone){
      state.resume=at;
    }
    if(defer){
      const msg=persistence(status);
      setTimeout(()=>{render();say(msg)},0);
    }else{
      const msg=persistence(status);render();say(msg);
    }
  }
  function change(at,focus){
    view={...at};render();say(label(view));
    (focus?$(focus):block.querySelector("h2"))?.focus({preventScroll:!!focus});
  }
  function picker(){
    const row=ui("div",{class:"learn-picker"});
    const lv=ui("label",{class:"course-chooser"},"Level");
    const l=ui("select",{id:"learn-level","aria-label":"Level"});
    levels.forEach((x,i)=>{const o=ui("option",{value:i+1},"Level "+(i+1));o.selected=i+1===view.level;l.append(o)});
    l.addEventListener("change",()=>change({level:Number(l.value),day:1},"learn-level"));lv.append(l);
    const dl=ui("label",{class:"course-chooser"},"Day");
    const ds=ui("select",{id:"learn-day","aria-label":"Day"});
    levels[view.level-1].days.forEach(d=>{const o=ui("option",{value:d.day},"Day "+d.day);o.selected=d.day===view.day;ds.append(o)});
    ds.addEventListener("change",()=>change({level:view.level,day:Number(ds.value)},"learn-day"));dl.append(ds);
    row.append(lv,dl);return row;
  }
  function render(){
    const day=selected();if(!day)return;
    const s=entry(),total=progress.count(state),days=levels.reduce((n,l)=>n+l.days.length,0);
    resumeButton.textContent="Resume: "+label(state.resume);
    resumeButton.disabled=false;startButton.disabled=false;
    summary.replaceChildren(ui("span",{},total+" of "+days+" study days completed"),ui("progress",{max:days,value:total,"aria-label":"Study days completed"}));
    if(state.legacyDays)summary.append(ui("small",{class:"course-summary-note"},"Previously opened: "+state.legacyDays+" study days."));
    const title=ui("h2",{tabindex:"-1"},label(view));
    const done=[0,1,2].filter(i=>isDone(s,i)).length;
    const note=ui("p",{class:"course-summary-note"},done+" of 3 tasks complete. You can jump to any day.");
    const dayNotes=ui("div",{class:"learn-guidance"});
    for(const msg of (Array.isArray(day.guidance)?day.guidance:[]))dayNotes.append(ui("p",{},msg));
    const tasks=ui("ol",{class:"course-tasks"});
    day.tasks.forEach((task,i)=>{
      const isComplete=isDone(s,i);
      const row=ui("li",{class:"course-task","data-opened":isComplete});
      row.append(ui("div",{class:"course-task-meta"},"Task "+(i+1)+" of 3"+(isComplete?" · Complete":"")));
      row.append(ui("h3",{},task.title||"Study task"));
      const paragraphs=Array.isArray(task.guidance)?task.guidance:task.instruction?[task.instruction]:[];
      if(paragraphs.length){
        const group=ui("ul",{class:"learn-guidance"});
        paragraphs.forEach(p=>group.append(ui("li",{},p)));
        row.append(group);
      }
      const resources=validResources(task);
      if(resources.length){
        const resourceList=ui("ul",{class:"learn-materials","aria-label":"Materials for task "+(i+1)});
        resources.forEach(({r,url,i:rid},index)=>{
          const already=Array.isArray(s.opened[i])&&s.opened[i].includes(rid),item=ui("li",{class:"learn-material"});
          const yt=videoId(url), audio=!yt&&(/audiobook|audio book|\.aac\b|\.mp3\b/i.test(r.title||"")||/\.(aac|mp3|wav|m4a)$/i.test(url.pathname));
          const kind=yt?"Video":audio?"Audio":r.kind==="document"?"Document":"Webpage";
          item.append(ui("small",{class:"course-task-meta"},kind+" "+(index+1)+(already?" · Opened":"")));
          item.append(ui("p",{},r.title||kind+" resource"));
          const actions=ui("div",{class:"course-task-actions"});
          if(yt){
            const b=ui("button",{type:"button",class:"site-cta"},"Watch here");
            b.addEventListener("click",()=>{showVideo(r,url,yt);record(i,rid);});actions.append(b);
          }
          const a=ui("a",{class:yt?"site-cta secondary":"site-cta",href:url.href,target:"_blank",rel:"noopener noreferrer"},yt?"Open on YouTube":kind==="Document"?"Open document":kind==="Audio"?"Open audio":"Open webpage");
          a.addEventListener("click",()=>record(i,rid,{defer:true}));
          a.addEventListener("auxclick",ev=>{if(ev.button===1)record(i,rid,{defer:true})});
          actions.append(a);item.append(actions);resourceList.append(item);
        });
        row.append(resourceList);
      }
      if(!isComplete){
        const b=ui("button",{type:"button",class:"site-cta secondary learn-mark","aria-label":"Mark "+(task.title||"task")+" done"},"Mark task done");
        b.addEventListener("click",()=>record(i,null,{explicit:true}));row.append(b);
      }
      tasks.append(row);
    });
    block.replaceChildren(picker(),title,note,dayNotes,tasks);
  }
  resumeButton.addEventListener("click",()=>change(state.resume));
  startButton.addEventListener("click",()=>change({level:1,day:1}));
  addEventListener("storage",ev=>{if(ev.key==="french-learn-v2"&&levels.length){state=progress.read();render();}});
  (async()=>{
    try{
      const res=await fetch("academy-days.json");if(!res.ok)throw Error();
      const data=await res.json();
      if(!Array.isArray(data.modules)||data.modules.length!==7||!data.modules.every(m=>m.days.length===30&&m.days.every(d=>d.tasks.length===3)))throw Error();
      levels=data.modules;view={...state.resume};render();
    }catch{
      block.replaceChildren(ui("h2",{},"Study plan unavailable"),ui("p",{},"Reload the page to try again."));
    }
  })();
})();
