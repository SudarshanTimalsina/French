import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createStudyHistory,historyKey,historyRange,mergeHistoryRecord,cleanPayload} from './study-history.mjs';
import {mergeProgress,rebaseProgress} from './progress-merge.mjs';
const t=1798520000000;
function storage(){const m=new Map();return {get length(){return m.size},key:i=>[...m.keys()][i]??null,getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)}}
function backend(){const docs=new Map();let fail=false,updates=0;return {docs,get updates(){return updates},set fail(v){fail=v},async update(k,f){if(fail)throw Error('offline');const old=docs.get(k)??null,next=f(old);if(next!==old){docs.set(k,next);updates++;}return next},async historyPage(kind,cursor,count){if(fail)throw Error('offline');const {prefix}=historyRange(kind);const keys=[...docs.keys()].filter(k=>k.startsWith(prefix)&&(!cursor||k<cursor)).sort().reverse();return {items:keys.slice(0,count).map(id=>({id,value:docs.get(id)})),cursor:keys.length>count?keys[count-1]:null}}}}
test('immutable writing snapshots, timestamp deduplication, note and removal',async()=>{
 const store=storage(),remote=backend(),svc=createStudyHistory({storage:store,uid:'one',remote,now:()=>t});
 const first=svc.record('writing',{title:'Task 1',task:1,response:'Bonjour',wordCount:1},{id:'writing-1798520000000-01',at:t});assert(first);
 assert.equal(await svc.flush(),true);assert.equal(remote.updates,1);
 const duplicate=svc.record('writing',{title:'Changed',response:'Do not replace!'},{id:'writing-1798520000000-01',at:t+100});assert.equal(duplicate,first);await svc.flush();assert.equal(remote.updates,1);
 const second=svc.record('writing',{title:'Revision',task:1,response:'Bonjour à tous',wordCount:3},{id:'writing-1798520000100-02',at:t+100});await svc.flush();assert.notEqual(second,first);
 let list=await svc.list('writing',{limit:1});assert.equal(list.entries.length,1);assert.equal(list.entries[0].payload.response,'Bonjour à tous');assert(list.cursor);
 list=await svc.list('writing',{cursor:list.cursor,limit:1});assert.equal(list.entries[0].payload.response,'Bonjour');
 svc.note(list.entries[0],'Check agreement');await svc.flush();const all=await svc.list('writing');assert.equal(all.entries.find(r=>r.id===first).note,'Check agreement');
 svc.remove(all.entries.find(r=>r.id===first));await svc.flush();assert.equal((await svc.list('writing')).entries.length,1);
 const tombstone=JSON.parse(remote.docs.get(first));assert(tombstone.deleted);assert(!Object.hasOwn(tombstone,'payload'));svc.close();
});
test('offline queue remains per account and survives reload, retries without duplicate',async()=>{
 const s=storage(),rem=backend(),other=backend();rem.fail=true;
 let one=createStudyHistory({storage:s,uid:'one',remote:rem,now:()=>t});let two=createStudyHistory({storage:s,uid:'two',remote:other,now:()=>t});
 try{
  const id=one.record('speaking',{title:'Talk',task:2,durationSec:30,audio:'do not save audio',transcript:'do not save transcript'},{at:t,id:'speaking-1798520000000'});assert(id);assert.equal(await one.flush(),false);
  assert.equal(two.hasPending(),false);assert.deepEqual(two.localEntries('speaking'),[]);
  assert.equal(one.localEntries('speaking')[0].payload.audio,undefined);assert.equal(one.localEntries('speaking')[0].payload.transcript,undefined);
  one.close();one=createStudyHistory({storage:s,uid:'one',remote:rem,now:()=>t});assert(one.hasPending());rem.fail=false;assert.equal(await one.flush(),true);assert(!one.hasPending());
  const list=await one.list('speaking');assert.equal(list.entries.length,1);assert.equal(list.entries[0].payload.durationSec,30);
  assert.equal(other.docs.size,0);
 }finally{one.close();two.close();}
});
test('test sessions with 912 rows fit storage and keep exact data; reject unsupported categories',async()=>{
 const s=storage(),r=backend(),svc=createStudyHistory({storage:s,uid:'one',remote:r,now:()=>t});
 try{
  const questions=Array.from({length:912},(_,i)=>({id:i+1,level:'A2',test:1,position:1,correct:i%2===0,selected:i%4}));
  const id=svc.record('test',{title:'Question bank',skill:'reading',total:912,questions,correctCount:456},{at:t});assert(id);await svc.flush();const doc=JSON.parse(r.docs.get(id));assert.equal(doc.payload.questions.length,912);assert.equal(doc.payload.questions[911].selected,3);
  assert.equal(svc.record('invalid',{title:'Oops'}),null);
  assert.throws(()=>cleanPayload('writing',{title:'x',response:'x'.repeat(50001)}));
 }finally{svc.close();}
});
test('timestamped study confirmations respect cross-device undo without rewriting older completion',()=>{
 const key='french-learn-v2';const base=JSON.stringify({days:{l1d1:{done:[0],confirmations:{1:{status:'completed',at:10,priorStatus:'incomplete'}}}}});
 const cloud=JSON.stringify({days:{l1d1:{done:[0],confirmations:{1:{status:'undone',at:30,priorStatus:'incomplete'}}}}});
 const local=JSON.stringify({days:{l1d1:{done:[0,1],confirmations:{1:{status:'completed',at:20,priorStatus:'incomplete'}}}}});
 const merged=JSON.parse(rebaseProgress(key,base,cloud,local));assert.equal(merged.days.l1d1.confirmations[1].status,'undone');assert(merged.days.l1d1.done.includes(0));
});
