(() => {
  "use strict";
  const read = key => { try { return JSON.parse(localStorage.getItem(key)) || {}; } catch { return {}; } };
  const today = () => { const d = new Date(); return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-"); };
  const positive = n => Number.isFinite(Number(n))&&Number(n)>0?Math.floor(Number(n)):0;
  const text = (id,value) => {const node=document.getElementById(id);if(node)node.textContent=value;};
  let visible=0;
  function show(id,count,note,when){
    const node=document.getElementById(id+"-progress");if(!node)return;
    node.hidden=!when;if(when)visible++;
    if(when){text(id+"-count",String(count));text(id+"-note",note);}
  }
  function update() {
    visible=0;
    let dailyCount=0;
    for(const [name,key,examKey] of [["reading","tcf-reading-v1","tcf-exam-v1"],["listening","tcf-listening-v1","tcf-listening-exam-v1"]]){
      const state=read(key), exam=read(examKey);
      const attempts=Object.values(state.q||{}).filter(x=>Array.isArray(x)&&positive(x[0]));
      const tests=Object.values(state.t||{}).filter(x=>Array.isArray(x)&&positive(x[1])).sort((a,b)=>Number(b[2]||0)-Number(a[2]||0));
      const timed=Object.values(state.x||{}).filter(x=>Array.isArray(x)&&positive(x[2])).sort((a,b)=>Number(b[4]||0)-Number(a[4]||0));
      const correct=attempts.filter(x=>x[1]===1||x[1]===true).length;
      const inProgress=Array.isArray(exam.ids)&&exam.ids.length>0;
      const latest=[...tests.map(t=>({correct:t[0],total:t[1],at:Number(t[2])||0})),...timed.map(t=>({correct:t[1],total:t[2],at:Number(t[4])||0}))].sort((a,b)=>b.at-a.at)[0];
      const result=latest?positive(latest.correct)+"/"+positive(latest.total):null;
      const note=attempts.length?Math.round(100*correct/attempts.length)+"% correct on latest attempts":inProgress?"Exam in progress":"Practice started";
      show(name,attempts.length||Object.keys(exam.ans||{}).length,note+(result?" · last test "+result:""),attempts.length||tests.length||timed.length||inProgress);
      dailyCount+=positive(state.d?.[today()]);
    }
    const gradedRows=["a1","a2","b1","b2","c1","c2"].flatMap(l=>Object.values(read("french-graded-reading-v1-"+l))).filter(r=>Array.isArray(r)&&/^(a1|a2|b1|b2|c1|c2)-\d+$/.test(r[0])&&Number.isSafeInteger(r[2])&&r[3]>=r[2]&&r[3]>0);
    const gradedBest=new Map();
    for(const row of gradedRows)gradedBest.set(row[0],Math.max(gradedBest.get(row[0])||0,row[2]/row[3]));
    if(gradedBest.size)show("graded-reading",gradedBest.size,"texts completed · "+Math.round(100*[...gradedBest.values()].reduce((a,b)=>a+b,0)/gradedBest.size)+"% average best score",true);
    const tcfDays=Object.values(read("french-tcf-prep-v1").opened||{}).filter(Array.isArray);
    const studyDays=tcfDays.filter(list=>new Set(list.filter(i=>[0,1,2].includes(Number(i))).map(Number)).size===3).length;
    const latestTcf=Object.values(read("french-tcf-study-v2").days||{});
    const newTasks=latestTcf.reduce((n,d)=>n+[...new Set([...Object.keys(d?.tasks||{}),...Object.keys(d?.confirmations||{})])].filter(k=>{const c=d?.confirmations?.[k];return c?.status==="completed"||c?.status==="undone"&&c.priorStatus==="legacy-complete"||!c&&d?.tasks?.[k]===true;}).length,0);
    const tcfTasks=tcfDays.reduce((n,list)=>n+list.length,0);
    if(newTasks)show("tcf-course",newTasks,newTasks===1?"task completed":"tasks completed",true);
    else show("tcf-course",studyDays||tcfTasks,studyDays?"study days opened":tcfTasks===1?"task opened":"tasks opened",tcfTasks>0);
    const course=window.LearnProgress.read(),completed=window.LearnProgress.count(course);
    const doneTasks=Object.values(course.days).reduce((n,x)=>n+[0,1,2].filter(i=>window.LearnProgress.taskDone(x,i)).length,0);
    const openedResources=Object.values(course.days).reduce((n,x)=>n+Object.values(x?.opened||{}).reduce((j,l)=>j+(Array.isArray(l)?l.length:0),0),0);
    const courseStarted=completed||doneTasks||openedResources||course.legacyDays;
    const label=completed?"study days completed":doneTasks?(doneTasks===1?"task done":"tasks done"):openedResources?(openedResources===1?"resource opened":"resources opened"):"study days opened";
    show("course",completed||doneTasks||openedResources||course.legacyDays,label,courseStarted>0);
    text("resume-study",completed===210?"Review the course":courseStarted?"Resume Learn French":"Start Learn French");
    text("course-badge",completed===210?"Course completed":courseStarted?"Continue your course":"Recommended for beginners");
    const courseAction=document.getElementById("course-action");
    if(courseAction)courseAction.textContent=(completed===210?"Review the course":courseStarted?"Pick up where you left off":"Start your first lesson")+" →";
    text("journey-intro",completed===210?"You’ve completed the structured course. Review any lesson or continue with targeted TCF preparation.":courseStarted?"Pick up your French course where you left off, strengthen your tenses, or practise a TCF Canada skill below.":"New to French? Start with guided lessons and build your confidence step by step. Already comfortable in French? Jump straight into TCF Canada preparation.");

    const tense=read("french-tenses-v1");
    const work=Object.values(tense.byTense||{}).reduce((s,v)=>({attempts:s.attempts+positive(v?.attempted)+positive(v?.choices),spoken:s.spoken+positive(v?.spoken)}),{attempts:0,spoken:0});
    const conjugations=positive(read("french-conj-practice-v1").attempts);
    const fluency=Object.values(read("ce.cards2")).reduce((n,c)=>n+positive(c?.a),0);
    const stories=Object.values(read("ce.rec")).reduce((n,c)=>n+positive(c?.n),0);
    const rounds=Object.values(read("french-tense-oral-v1").totals||{}).reduce((a,r)=>({spoken:a.spoken+positive(r?.spoken),drilled:a.drilled+positive(r?.drilled)}),{spoken:0,drilled:0});
    const answers=work.attempts+conjugations+fluency+rounds.drilled, oral=work.spoken+stories+rounds.spoken;
    const workout=read("pc-workout-v1").hist||{}, workouts=positive(workout.sessions);
    const lab=read("french-tcf-exam-lab-v1"), completedSets=lab.completed||{};
    const mocks=["writing","speaking"].reduce((n,kind)=>n+(Object.values(completedSets[kind]||{}).filter(x=>x===true).length+(lab[kind]?.id&&(kind==="writing"?lab.writing?.finished===true:lab.speaking?.done===true)&&completedSets[kind]?.[lab[kind].id]!==true?1:0)),0);
    const drills=Object.values(lab.listening||{}).filter(x=>positive(x?.n)).length;
    show("lab",mocks+drills,[mocks?mocks+" mock "+(mocks===1?"set finished":"sets finished"):"",drills?drills+" listening "+(drills===1?"question attempted":"questions attempted"):""].filter(Boolean).join(" · "),mocks+drills>0);
    show("workout",workouts,workouts===1?"daily workout completed": "daily workouts completed",workouts>0);
    show("tense",answers||oral,answers?(answers===1?"answer submitted":"answers submitted")+(oral?" · "+oral+" speaking "+(oral===1?"activity":"activities"):""):(oral===1?"speaking activity":"speaking activities"),answers+oral>0);
    for(const mode of ["writing","speaking"]){
      const rows=Object.values(read("french-tcf-"+mode+"-v1")).filter(x=>x&&typeof x==="object");
      const done=rows.filter(x=>x.done===true).length;
      const drafts=mode==="writing"?rows.filter(x=>!x.done&&typeof x.draft==="string"&&x.draft.trim()).length:0;
      show(mode,done+drafts,done?done+(done===1?" prompt practised":" prompts practised")+(drafts?" · "+drafts+(drafts===1?" draft":" drafts"):""):drafts===1?"draft in progress":"drafts in progress",done+drafts>0);
    }
    document.getElementById("progress-section").hidden=visible===0;
    const scope=window.frenchProgressStorage?"Your account":"On this device";
    text("device-progress",dailyCount?dailyCount+" question"+(dailyCount===1?"":"s")+" answered today · "+scope.toLowerCase():scope);
  }
  addEventListener("pageshow",update);addEventListener("storage",update);addEventListener("french-progress-restored",update);update();
})();
