(() => {
  "use strict";
  const KEY="french-learn-v2", OLD="french-course-v1", oldModules=["1a","1b","2","3","4","5","6"];
  const pos=(a,b)=>Number.isInteger(a)&&Number.isInteger(b)&&a>=1&&a<=7&&b>=1&&b<=30;
  const json=(key)=>{try{return JSON.parse(localStorage.getItem(key)||"null")}catch{return null}};
  const id=(level,day)=>"l"+level+"d"+day;
  function read(){
    const prior=json(KEY);
    if(prior&&prior.version===2&&prior.days&&typeof prior.days==="object"&&!Array.isArray(prior.days)){
      return {version:2,days:prior.days,resume:pos(prior.resume?.level,prior.resume?.day)?prior.resume:{level:1,day:1},legacyDays:Number.isInteger(prior.legacyDays)?prior.legacyDays:0};
    }
    const legacy=json(OLD)?.opened;
    const opened=(level,day)=>{
      const entry=legacy?.[oldModules[level-1]+"-"+day];
      return Array.isArray(entry)&&new Set(entry.filter(x=>[0,1,2].includes(Number(x))).map(Number)).size===3;
    };
    let saved=null, total=0;
    for(let level=1;level<=7;level++)for(let day=1;day<=30;day++){
      if(opened(level,day))total++;
      else if(!saved)saved={level,day};
    }
    return {version:2,days:{},resume:saved||{level:7,day:30},legacyDays:total};
  }
  function write(progress){try{localStorage.setItem(KEY,JSON.stringify(progress));return true}catch{return false}}
  function completed(entry){return Array.isArray(entry?.done)&&new Set(entry.done.filter(i=>Number.isInteger(i)&&i>=0&&i<3)).size===3}
  const count=state=>Object.values(state.days).filter(completed).length;
  window.LearnProgress={id,read,write,completed,count};
})();
