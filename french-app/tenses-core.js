(() => {
  "use strict";
  const rows=TenseVerbs.map(v=>({...v,impN:v.impN||null}));
  const byInf=Object.fromEntries(rows.map(v=>[v.inf,v]));
  const people=[
    {id:"je",i:0,tag:"je",g:["","e"]},{id:"tu",i:1,tag:"tu",g:["","e"]},
    {id:"il",i:2,tag:"il",g:[""]},{id:"elle",i:2,tag:"elle",g:["e"]},
    {id:"nous",i:3,tag:"nous",g:["s","es"]},{id:"vous",i:4,tag:"vous",g:["","e","s","es"]},
    {id:"ils",i:5,tag:"ils",g:["s"]},{id:"elles",i:5,tag:"elles",g:["es"]},
  ];
  const cases=Object.fromEntries(people.map(p=>[p.id,p]));
  const endingsI=["ais","ais","ait","ions","iez","aient"],endingsF=["ai","as","a","ons","ez","ont"];
  // Selected exact paradigms. Do not infer literary forms from regular-looking infinitives.
  const literary={
    "avoir":["eus eus eut eûmes eûtes eurent","eusse eusses eût eussions eussiez eussent"],
    "être":["fus fus fut fûmes fûtes furent","fusse fusses fût fussions fussiez fussent"],
    "parler":["parlai parlas parla parlâmes parlâtes parlèrent","parlasse parlasses parlât parlassions parlassiez parlassent"],
    "aimer":["aimai aimas aima aimâmes aimâtes aimèrent","aimasse aimasses aimât aimassions aimassiez aimassent"],
    "finir":["finis finis finit finîmes finîtes finirent","finisse finisses finît finissions finissiez finissent"],
    "aller":["allai allas alla allâmes allâtes allèrent","allasse allasses allât allassions allassiez allassent"],
    "venir":["vins vins vint vînmes vîntes vinrent","vinsse vinsses vînt vinssions vinssiez vinssent"],
    "prendre":["pris pris prit prîmes prîtes prirent","prisse prisses prît prissions prissiez prissent"],
    "faire":["fis fis fit fîmes fîtes firent","fisse fisses fît fissions fissiez fissent"],
    "voir":["vis vis vit vîmes vîtes virent","visse visses vît vissions vissiez vissent"],
    "lire":["lus lus lut lûmes lûtes lurent","lusse lusses lût lussions lussiez lussent"],
    "dire":["dis dis dit dîmes dîtes dirent","disse disses dît dissions dissiez dissent"],
  };
  const lit=(v,k,i)=>literary[v.inf]?.[k]?.split(" ")[i];
  const imperativeForms={"avoir":["aie","ayons","ayez"],"être":["sois","soyons","soyez"],"savoir":["sache","sachons","sachez"],"aller":["va","allons","allez"]};
  const imperSet=new Set(["avoir","être","savoir","aller","faire","dire","parler","finir","prendre","venir","ouvrir","lire","écrire","attendre","manger","commencer","écouter","donner","partir","mettre","répondre"]);
  const imp=(v,i)=>{
    const p=[1,3,4].indexOf(i);
    if(p<0||!imperSet.has(v.inf))return null;
    return imperativeForms[v.inf]?.[p]||(p===0&&(v.er||/ouvre$/.test(v.pres[0]))?v.pres[0]:v.pres[i]);
  };
  const imparfait=(v,i)=>((i===3||i===4)&&v.impN?v.impN:v.imp)+endingsI[i];
  const futur=(v,i)=>v.fut+endingsF[i];
  const condition=(v,i)=>v.fut+endingsI[i];
  const pp=(v,p)=>v.aux==="être"?p.g.map(x=>v.pp+x):[v.pp];
  const withAux=(v,p,selector)=>{
    const a=selector(byInf[v.aux],p.i);
    return a?pp(v,p).map(end=>a+" "+end):[];
  };
  const nonfinite=new Set(["gerondif","gerondif-passe","participe-present","participe-passe","infinitif-present","infinitif-passe","participe-compose"]);
  const subjunctive=new Set(["subjonctif-present","subjonctif-passe","subjonctif-imparfait","subjonctif-plus-que-parfait"]);
  const imperatives=new Set(["imperatif-present","imperatif-passe"]);
  const literals=new Set(["passe-simple","subjonctif-imparfait"]);
  const initialVowel=/^[aeiouhyàâäéèêëîïôöùûüœ]/i;
  const compound=Object.assign(Object.create(null),{
    "passe-compose":(a,i)=>a.pres[i],
    "plus-que-parfait":imparfait,
    "futur-anterieur":futur,
    "conditionnel-passe":condition,
    "subjonctif-passe":(a,i)=>a.subj[i],
    "imperatif-passe":imp,
    "passe-anterieur":(a,i)=>lit(a,0,i),
    "subjonctif-plus-que-parfait":(a,i)=>lit(a,1,i)
  });
  const altAux=new Set(["sortir","passer","monter","descendre","rentrer","retourner","remonter","entrer"]);
  const known=v=>!!v&&/^(avoir|être)$/.test(v.aux)&&typeof v.pp==="string"&&v.pres.length===6&&v.subj.length===6;
  function presentPart(v){
    const fixed={"avoir":"ayant","être":"étant","savoir":"sachant"};
    const nous=v.pres[3];return fixed[v.inf]||(nous.endsWith("ons")?nous.slice(0,-3)+"ant":null);
  }
  function forms(which,v,p){
    if(!known(v))return [];
    if(nonfinite.has(which)){
      if(which==="participe-passe")return [v.pp];
      if(which==="infinitif-present")return [v.inf];
      if(which==="infinitif-passe")return [v.aux+" "+v.pp];
      if(which==="participe-compose"||which==="gerondif-passe")return [(which==="gerondif-passe"?"en ":"")+(v.aux==="être"?"étant":"ayant")+" "+v.pp];
      const x=presentPart(v);return x?[(which==="gerondif"?"en ":"")+x]:[];
    }
    if(!p)return [];
    const i=p.i;
    if(Object.hasOwn(compound,which))return withAux(v,p,compound[which]);
    let form=null;
    switch(which){
      case "present":form=v.pres[i];break;
      case "passe-recent":form=byInf.venir.pres[i]+(initialVowel.test(v.inf)?" d’":" de ")+v.inf;break;
      case "imparfait":form=imparfait(v,i);break;
      case "futur-proche":form=byInf.aller.pres[i]+" "+v.inf;break;
      case "futur-simple":form=futur(v,i);break;
      case "conditionnel-present":form=condition(v,i);break;
      case "subjonctif-present":form=v.subj[i];break;
      case "imperatif-present":form=imp(v,i);break;
      case "passe-simple":form=lit(v,0,i);break;
      case "subjonctif-imparfait":form=lit(v,1,i);break;
    }
    return form?[form]:[];
  }
  const elision=/^[aeiouhyàâäéèêëîïôöùûüœ]/i;
  function prefix(p,which,val){
    if(!p||imperatives.has(which)||nonfinite.has(which))return "";
    const subject=p.tag==="je"&&elision.test(val)?"j’":p.tag+" ";
    return (subjunctive.has(which)?(["il","elle","ils","elles"].includes(p.tag)?"qu’":"que "):"")+subject;
  }
  function pool(which){
    return rows.filter(v=>!literals.has(which)||Object.hasOwn(literary,v.inf)).filter(v=>!imperatives.has(which)||imperSet.has(v.inf)).filter(v=>!((Object.hasOwn(compound,which)||nonfinite.has(which))&&altAux.has(v.inf)));
  }
  function variants(which,v,p){
    const base=forms(which,v,p), out=v.inf==="payer"?[...new Set(base.flatMap(f=>[f,/^pai(?=e)/.test(f)?f.replace(/^pai/,"pay"):f.replace(/^pay(?=e)/,"pai")]))]:base;
    return out.map(f=>({form:f,full:prefix(p,which,f)+f}));
  }
  const normalize=(s,accents)=>String(s).normalize("NFC").toLocaleLowerCase("fr").replace(/[’‘`]/g,"'").replace(/\s*'\s*/g,"'").replace(/[.!?]+\s*$/,"").trim().replace(/\s+/g," ").normalize(accents?"NFC":"NFD").replace(accents?/\uFFFE/g:/[\u0300-\u036f]/g,"");
  function judge(answer,answers){
    const options=answers.flatMap(x=>[x.form,x.full]);
    if(options.some(x=>normalize(x,true)===normalize(answer,true)))return "correct";
    if(options.some(x=>normalize(x,false)===normalize(answer,false)))return "accents";
    return "incorrect";
  }
  const peopleFor=which=>nonfinite.has(which)?[null]:imperatives.has(which)?people.filter(p=>[1,3,4].includes(p.i)):people;
  window.FrenchTenses={people,cases,pool,variants,forms,judge,peopleFor,byInf,nonfinite,altAux};
})();
