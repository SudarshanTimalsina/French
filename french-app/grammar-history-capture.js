// Optional history capture only at explicit grading or completion, never on typing.
(function(){
  "use strict";
  window.GrammarCapture = Object.freeze({
    record(payload){
      try{
        const h=window.frenchStudyHistory || (window.parent!==window ? window.parent.frenchStudyHistory : null);
        if (typeof h?.record !== "function") return null;
        const clean={};
        for (const key of ["title","mode","topic","tense","verb","prompt","answer","expected","category"]){
          if(typeof payload[key]==="string")clean[key]=payload[key].trim().slice(0,600);
        }
        for (const key of ["correct","selfAssessed"])if(typeof payload[key]==="boolean")clean[key]=payload[key];
        for (const key of ["attempted","correctCount","durationSec"])if(Number.isFinite(payload[key])&&payload[key]>=0)clean[key]=Math.round(payload[key]);
        if(Array.isArray(payload.weakVerbs))clean.weakVerbs=payload.weakVerbs.slice(0,30).map(v=>String(v).slice(0,90));
        return h.record("grammar",clean);
      }catch(e){return null;}
    }
  });
})();
