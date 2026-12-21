(() => {
  "use strict";
  const MODE=document.querySelector("main[data-study-track]")?.dataset.studyTrack==="tcf"?"tcf":"french";
  const KEY=MODE==="tcf"?"french-tcf-prep-v1":"french-course-v1";
  const DATA=MODE==="tcf"?"tcf-study-days.json":"academy-days.json";
  const $=id=>document.getElementById(id);
  const block=$("course-day"), notice=$("course-status"), summary=$("course-summary");
  const video=$("course-video"), player=$("course-player");
  let days=[], current=0, view=0, state={opened:{},finished:false};
  const ui=(tag,attrs={},label)=>{const el=document.createElement(tag);Object.entries(attrs).forEach(([k,v])=>el.setAttribute(k,String(v)));if(label!==undefined)el.textContent=label;return el};
  function restore(){
    try {
      const stored=JSON.parse(localStorage.getItem(KEY)||"null");
      if(stored&&typeof stored.opened==="object"&&stored.opened&&!Array.isArray(stored.opened)) state={opened:stored.opened,finished:!!stored.finished};
    } catch {}
  }
  const normalized=key=>Array.isArray(state.opened[key])?Array.from(new Set(state.opened[key].map(Number).filter(i=>[0,1,2].includes(i)))):[];
  function save(){
    try {localStorage.setItem(KEY,JSON.stringify(state));}
    catch {notice.textContent="Your browser did not let us save this session. The study day still works here.";}
  }
  function resume(){
    const next=days.findIndex(d=>normalized(d.key).length<3);
    state.finished=next===-1;
    return next===-1 ? Math.max(0,days.length-1) : next;
  }
  function opened(index,taskIndex,repaint=true){
    const key=days[index].key, before=normalized(key);
    if(!before.includes(taskIndex)) state.opened[key]=[...before,taskIndex];
    const prior=current;
    current=resume();save();
    if(index===prior && normalized(key).length===3 && !state.finished && current!==prior){
      view=current;
      announce("Day "+(index+1)+" opened. Day "+(view+1)+" is ready.",repaint);
    }else if(state.finished&&normalized(key).length===3){
      announce("You’ve opened the tasks for all "+days.length+" study days.",repaint);
    }else {
      announce(normalized(key).length+" of 3 tasks opened.",repaint);
    }
  }
  function announce(text,repaint){
    if(!repaint){setTimeout(()=>{render();notice.textContent=text},0);return;}
    render();notice.textContent=text;
  }
  function safeHref(task){
    if(!task.url)return null;
    try{
      const u=new URL(task.url,location.href);
      if(u.username||u.password)return null;
      if(u.origin===location.origin&&/\/(TCF_Reading|TCF_Listening|Practice_Grammar|Conj|daily|Passe)\.html$/.test(u.pathname))return u;
      return u.protocol==="https:"?u:null;
    }catch{return null;}
  }
  function youtubeId(task,url){
    if(!url)return null;
    const host=url.hostname.replace(/^www\./,"");
    if(!["youtube.com","m.youtube.com","youtu.be","youtube-nocookie.com"].includes(host))return null;
    const id=host==="youtu.be"?url.pathname.split("/")[1]:url.searchParams.get("v")||url.pathname.match(/^\/(?:shorts|embed|live)\/([^/]+)/)?.[1];
    return id&&/^[A-Za-z0-9_-]{11}$/.test(id)?id:null;
  }
  function showVideo(task,url,id){
    const embed=new URL("https://www.youtube-nocookie.com/embed/"+id);
    const t=Number(task.startSeconds);
    if(Number.isInteger(t)&&t>0&&t<=86400)embed.searchParams.set("start",String(t));
    const iframe=ui("iframe",{src:embed.href,title:task.title||"YouTube lesson",allow:"encrypted-media; picture-in-picture; fullscreen",allowfullscreen:"",referrerpolicy:"strict-origin-when-cross-origin"});
    player.replaceChildren(iframe);
    $("course-video-title").textContent=task.title||"Video lesson";
    $("course-youtube-fallback").href=url.href;
    video.hidden=false;
    video.scrollIntoView({block:"nearest",behavior:"smooth"});
  }
  $("close-course-video").addEventListener("click",()=>{player.replaceChildren();video.hidden=true;block.querySelector("h2")?.scrollIntoView({block:"nearest"});});
  function render(){
    if(!days.length)return;
    const d=days[view], visited=normalized(d.key), total=days.filter(x=>normalized(x.key).length===3).length;
    const meter=ui("progress",{max:days.length,value:total,"aria-label":"Study days opened"});
    summary.replaceChildren(ui("span",{},total+" of "+days.length+" study days opened"),meter);
    const title=ui("h2",{tabindex:"-1"},"Day "+(view+1)+" · "+d.module);
    const note=ui("p",{class:"course-summary-note"},state.finished?"You’ve opened every study day. Revisit any day below.":visited.length===3?"All three tasks opened for this day.":visited.length+" of 3 tasks opened. The next day unlocks after the third.");
    const controls=ui("div",{class:"course-controls"});
    const pair=ui("label",{class:"course-chooser"},"Go to day");
    const picker=ui("select",{"aria-label":"Go to an unlocked day"});
    const last=state.finished?days.length-1:current;
    for(let i=0;i<=last;i++){const o=ui("option",{value:i},"Day "+(i+1)+" · "+days[i].module);o.selected=i===view;picker.append(o);}
    picker.addEventListener("change",()=>{view=Number(picker.value);render();});
    pair.append(picker);controls.append(pair);
    if(view!==current){const b=ui("button",{type:"button",class:"site-cta secondary"},"Resume current day");b.addEventListener("click",()=>{view=current;render();});controls.append(b);}
    const ls=ui("ol",{class:"course-tasks"});
    d.tasks.forEach((task,i)=>{
      const done=visited.includes(i);
      const row=ui("li",{class:"course-task","data-opened":done});
      row.append(ui("div",{class:"course-task-meta"},"Task "+(i+1)+" of 3"+(done?" · Opened":"")));
      row.append(ui("h3",{},task.title||"Study task"));
      if(task.instruction)row.append(ui("p",{},task.instruction));
      const actions=ui("div",{class:"course-task-actions"});
      const url=safeHref(task), id=youtubeId(task,url);
      if(id){
        const b=ui("button",{type:"button",class:"site-cta"},"Watch here");
        b.addEventListener("click",()=>{showVideo(task,url,id);opened(view,i);});actions.append(b);
      }
      if(url){
        const external=url.origin!==location.origin;
        const a=ui("a",{class:id?"site-cta secondary":"site-cta",href:url.href},id?"Open on YouTube":external?"Open task in new tab":"Open practice");
        if(external){a.target="_blank";a.rel="noopener noreferrer";}
        a.addEventListener("click",()=>opened(view,i,false));
        a.addEventListener("auxclick",e=>{if(e.button===1)opened(view,i,false);});
        actions.append(a);
      }else{
        const b=ui("button",{type:"button",class:"site-cta"},"Mark task done");
        b.addEventListener("click",()=>opened(view,i));actions.append(b);
      }
      row.append(actions);
      const extraLinks=Array.isArray(task.extras)?task.extras.filter(item=>safeHref(item)):[];
      if(extraLinks.length){
        const details=ui("details",{class:"course-extras"});
        details.append(ui("summary",{},"Optional study links"));
        const extraActions=ui("div",{class:"course-task-actions"});
        for(const extra of extraLinks){
          const source=safeHref(extra), videoId=youtubeId(extra,source);
          if(videoId){
            const watch=ui("button",{type:"button",class:"site-cta secondary"},"Watch another video");
            watch.addEventListener("click",()=>showVideo(extra,source,videoId));
            extraActions.append(watch);
          }
          const link=ui("a",{href:source.href,target:"_blank",rel:"noopener noreferrer",class:"site-cta secondary"},videoId?"Open video on YouTube":extra.title);
          extraActions.append(link);
        }
        details.append(extraActions);row.append(details);
      }
      ls.append(row);
    });
    block.replaceChildren(title,note,controls,ls);
  }
  (async()=>{
    restore();
    try {
      const result=await fetch(DATA);if(!result.ok)throw Error("Course unavailable");
      const data=await result.json();
      days=data.modules.flatMap(m=>m.days.filter(d=>Array.isArray(d.tasks)&&d.tasks.length===3).map(d=>({key:m.id+"-"+d.day,module:m.title,tasks:d.tasks})));
      if(!days.length)throw Error("No study days");
      current=resume();view=current;render();
    } catch {
      block.replaceChildren(ui("h2",{},"Study plan unavailable"),ui("p",{},"Reload this page to try again."));
    }
  })();
})();
