import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import vm from "node:vm";
import {test} from "node:test";
import {webcrypto} from "node:crypto";

const page=await readFile(new URL("../french-app/TCF_Listening.html",import.meta.url),"utf8");
const all=JSON.parse(await readFile(new URL("../french-app/lisdata.json",import.meta.url),"utf8"));
const script=page.match(/<script>\s*("use strict";[\s\S]*?)<\/script>/)[1].split("(async function boot(){")[0];
class Element {
  constructor(tag,text=""){this.tagName=tag.toUpperCase();this.nodeType=1;this.children=[];this.attrs={};this.textContent=text;this.style={setProperty(){}};this.classList={toggle(){}};this.dataset={};}
  append(...children){this.children.push(...children);}
  setAttribute(k,v){this.attrs[k]=v;}
  addEventListener(){}
  querySelector(){return null;}
  get firstChild(){return this.children[0];}
  get text(){return this.textContent+this.children.map(x=>x?.text??String(x)).join(" ");}
}
class AudioMock extends Element {
  constructor(){super("audio");this.paused=true;this.currentTime=0;this.duration=28;}
  hasAttribute(){return false;} removeAttribute(){} load(){} pause(){this.paused=true;} play(){this.paused=false;return Promise.resolve();}
}
function fixture(){
  const store=new Map(), document={createElement:t=>new Element(t),createTextNode:t=>new Element("#text",String(t)),querySelector:()=>null,querySelectorAll:()=>[],addEventListener(){},documentElement:new Element("html"),body:new Element("body")};
  const ctx=vm.createContext({document,window:{scrollTo(){},addEventListener(){}},location:{search:""},URLSearchParams,Audio:AudioMock,localStorage:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)},crypto:webcrypto,Date,setTimeout,clearTimeout,setInterval,clearInterval,requestAnimationFrame(){},assert,all});
  vm.runInContext(script+"\nQ=all;for(const q of Q)BY[q.n]=q;render=()=>{};AP=false;",ctx);
  return {ctx,store,run:code=>vm.runInContext(code,ctx)};
}
test("all written listening stems are hidden until feedback; sample #854 is revealed after choice",()=>{
 const {run}=fixture();
 const result=run(`Q.every(q=>!q.q||listeningPrompt(q,undefined,undefined,false,true).text!==q.q)&&Q.every(q=>!q.q||listeningPrompt(q,undefined,undefined,true,false).text===q.q)`);
 assert.ok(result);
 run(`start({kind:"level",title:"A1 practice",ids:[854],feedback:true});S.en=true;assert.ok(!vSession().text.includes(BY[854].q));assert.ok(!vSession().text.includes(BY[854].qe));answer(1);assert.ok(vSession().text.includes(BY[854].q));assert.ok(vSession().text.includes("Attempt history (1)"));assert.ok(flagged(854));`);
 run(`start({kind:"level",title:"A1 practice",ids:[854],feedback:true});assert.ok(!vSession().text.includes("Attempt history"));answer(0);assert.ok(vSession().text.includes("Attempt history (2)"));assert.ok(flagged(854));`);
});
test("end-of-round final choice and timed exam choices are logged once; no pre-answer text",()=>{
 const {run}=fixture();
 run(`start({kind:"number",title:"Q4",ids:[854],placements:[{id:854,test:38,position:4}],feedback:false});answer(2);answer(0);assert.ok(!vSession().text.includes(BY[854].q));assert.equal(Object.keys(readAttempts(854)).length,0);finish();finish();S.review=true;assert.ok(vSession().text.includes(BY[854].q));let row=Object.values(readAttempts(854))[0];assert.deepEqual(row.slice(2),[0,1,"e",38,4]);`);
 run(`view="exam";S=null;E={ids:[854],title:"Exam",test:38,ans:{},answerTimes:{},played:{},elim:{},i:0,end:Date.now()+100000,startedAt:Date.now(),screen:"q"};assert.ok(!vExam().text.includes(BY[854].q));xSet(1);assert.ok(!vExam().text.includes(BY[854].q));xFinish();xFinish();assert.equal(Object.keys(readAttempts(854)).length,2);`);
});
test("explicit Study mode reveals the stem without logging a practice attempt",()=>{
 const {run}=fixture();
 run(`start({kind:"study",title:"Study",ids:[854],study:true,feedback:false});assert.ok(vSession().text.includes(BY[854].q));answer(1);assert.equal(Object.keys(readAttempts(854)).length,0);`);
});
test("timed exam hides only transcript-confirmed spoken choices, practice preserves them",()=>{
 const {run}=fixture();
 run(`assert.ok(spokenChoices(BY[1]));assert.equal(spokenChoices(BY[854]),false);assert.equal(Q.filter(spokenChoices).length,75);
 start({kind:"level",title:"Practice",ids:[1],feedback:true});assert.ok(vSession().text.includes(BY[1].o[0]));
 view="exam";S=null;E={ids:[1],title:"Exam",test:1,ans:{},answerTimes:{},played:{},elim:{},i:0,end:Date.now()+100000,startedAt:Date.now(),screen:"q"};
 assert.ok(!vExam().text.includes(BY[1].o[0]));assert.ok(vExam().text.includes("Réponse A"));
 E.ids=[854];assert.ok(vExam().text.includes(BY[854].o[0]));`);
});
test("legacy wording is labelled, old selection times are not invented, and resumed timed attempts deduplicate",()=>{
 const {run}=fixture();
 run(`let q=BY[854];
 localStorage.setItem(attemptKey(854),JSON.stringify({legacy:[854,1000,0,1,"p",38,4]}));
 assert.ok(attemptHistory(q).text.includes("Current wording (may differ"));
 view="exam";S=null;E={ids:[854],title:"Exam",test:38,ans:{854:0},answerTimes:{},played:{},elim:{},i:0,end:Date.now()+100000,startedAt:Date.now(),screen:"q"};
 xFinish();
 assert.ok(attemptHistory(q).text.includes("Original selection time unavailable"));
 const count=Object.keys(readAttempts(854)).length,tries=P.q[854][0];
 E.screen="q";xFinish();assert.equal(Object.keys(readAttempts(854)).length,count);assert.equal(P.q[854][0],tries);`);
});
