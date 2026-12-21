(() => {
  "use strict";
  const read = key => {
    try { return JSON.parse(localStorage.getItem(key)) || {}; } catch { return {}; }
  };
  const today = () => {
    const d = new Date();
    return [d.getFullYear(), String(d.getMonth()+1).padStart(2,"0"), String(d.getDate()).padStart(2,"0")].join("-");
  };
  const positive = n => Number.isFinite(Number(n)) && Number(n)>0 ? Math.floor(Number(n)) : 0;
  const text = (id,value) => { const node=document.getElementById(id); if(node) node.textContent=value; };
  function update() {
    let dailyCount = 0;
    for (const [name,key] of [["reading","tcf-reading-v1"],["listening","tcf-listening-v1"]]) {
      const state=read(key);
      const attempts=Object.values(state.q||{}).filter(value=>Array.isArray(value)&&positive(value[0]));
      const correct=attempts.filter(value=>value[1]===1||value[1]===true).length;
      const tests=Object.values(state.t||{}).filter(value=>Array.isArray(value)&&positive(value[1]));
      tests.sort((a,b)=>Number(b[2]||0)-Number(a[2]||0));
      let note=attempts.length ? Math.round(100*correct/attempts.length)+"% correct on latest attempts" : "questions practised";
      if(tests.length)note+=" · last test "+positive(tests[0][0])+"/"+positive(tests[0][1]);
      text(name+"-count",String(attempts.length));text(name+"-note",note);
      dailyCount+=positive(state.d?.[today()]);
    }
    const daysOpened = item => Object.values(item.opened||{}).filter(list=>Array.isArray(list)&&new Set(list.map(Number).filter(i=>[0,1,2].includes(i))).size===3).length;
    text("tcf-course-count",String(daysOpened(read("french-tcf-prep-v1"))));
    const course=read("french-course-v1");
    const completed=daysOpened(course);
    text("course-count",String(completed));
    text("course-note",course.finished ? "study days opened · course complete" : "study days opened");
    text("resume-study",course.finished?"Review the course":completed?"Resume Learn French":"Start Learn French");
    text("device-progress",dailyCount ? dailyCount+" question"+(dailyCount===1?"":"s")+" answered today · on this device" : "On this device");
  }
  addEventListener("pageshow",update);addEventListener("storage",update);update();
})();
