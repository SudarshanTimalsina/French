import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PROGRESS_KEYS,GRADED_READING_KEYS,mergeProgress,rebaseProgress} from './progress-merge.mjs';
import {makeProgressStore,exportProgress,parseBackup} from './progress-store.mjs';
const row=(id='a1-01',at=12345,score=4)=>[id,at,score,5,[0,1,2,3,0]];
const json=JSON.stringify, parse=JSON.parse;
const mem=()=>{const data=new Map();return{getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)}};
test('six separately synced graded reading keys; existing TCF keys retained',()=>{
 assert.equal(GRADED_READING_KEYS.length,6);
 for (const key of GRADED_READING_KEYS)assert.ok(PROGRESS_KEYS.includes(key));
 for (const key of ['tcf-reading-v1','tcf-listening-v1','french-tcf-writing-v1','french-future-stems-v1'])assert.ok(PROGRESS_KEYS.includes(key));
});
test('graded reading merge keeps every immutable event, including concurrent attempts and backups',()=>{
 const k=GRADED_READING_KEYS[0],before=json({one:row()});
 const cloud=json({one:row(),two:row('a1-01',12444,5)}),local=json({one:row(),three:row('a1-02',12555,2)});
 const merged=parse(rebaseProgress(k,before,cloud,local));
 assert.deepEqual(Object.keys(merged).sort(),['one','three','two']);
 assert.deepEqual(merged.two,row('a1-01',12444,5));
 const again=parse(mergeProgress(k,json(merged),local));assert.deepEqual(again,merged);
 assert.deepEqual(parse(mergeProgress(k,cloud,json({one:row('a1-01',12345,0)}))).one,row());
});
test('new keys isolate accounts and sync without modifying TCF progress',async()=>{
 const k=GRADED_READING_KEYS[0],storage=mem(),old=json({q:{1:[7,1,123]},t:{2:[7,39,123]}});
 const clouds={first:{'tcf-reading-v1':old},second:{'tcf-reading-v1':json({q:{4:[1,0,145]}})}};
 const remote=uid=>({read:async()=>({...clouds[uid]}),update:async(key,fn)=>clouds[uid][key]=fn(clouds[uid][key]??null)});
 const first=makeProgressStore({storage,uid:'first',remote:remote('first')});
 await first.restore();first.local.setItem(k,json({one:row()}));assert.equal(await first.flush(),true);
 assert.deepEqual(parse(clouds.first[k]),{one:row()});assert.equal(clouds.first['tcf-reading-v1'],old);
 const otherDevice=makeProgressStore({storage:mem(),uid:'first',remote:remote('first')});await otherDevice.restore();
 assert.deepEqual(parse(otherDevice.local.getItem(k)),{one:row()});
 const second=makeProgressStore({storage,uid:'second',remote:remote('second')});await second.restore();
 assert.equal(second.local.getItem(k),null);assert.equal(clouds.second[k],undefined);
 const bk=exportProgress(first.local);assert.equal(bk.sections[k],json({one:row()}));assert.equal(parseBackup(json(bk))[k],bk.sections[k]);
 first.close();otherDevice.close();second.close();
});
test('bank has all planned levels, distinct original titles and correct MCQ shape',async()=>{
 const read=async f=>JSON.parse(await readFile(new URL('../french-app/'+f,import.meta.url),'utf8'));
 const index=await read('graded-reading-index.json'),expected={A1:20,A2:25,B1:30,B2:30,C1:15,C2:10},ids=new Set(),texts=new Set();
 assert.equal(index.length,130);
 for(const [level,total] of Object.entries(expected)){
   const entries=await read('graded-reading-'+level.toLowerCase()+'.json');assert.equal(entries.length,total);
   for(const p of entries){
     assert.equal(p.level,level);assert.ok(!ids.has(p.id));ids.add(p.id);
     const passage=p.paragraphs.join(' ');assert.ok(!texts.has(passage));texts.add(passage);
     assert.ok(passage.split(/\s+/u).length>=50);assert.equal(p.questions.length,5);
     const meta=index.find(x=>x.id===p.id);assert.equal(meta.title,p.title);assert.equal(meta.level,p.level);assert.equal(meta.words,passage.trim().split(/\s+/u).length);
     const qs=new Set();for(const q of p.questions){assert.ok(q.question&&q.explanation);assert.equal(q.options.length,4);assert.equal(new Set(q.options.map(o=>o.trim().toLowerCase())).size,4);assert.ok(Number.isInteger(q.correct)&&q.correct>=0&&q.correct<4);assert.ok(!qs.has(q.question));qs.add(q.question)}
   }
 }
});
