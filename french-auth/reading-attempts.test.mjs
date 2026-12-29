import assert from 'node:assert/strict';
import {test} from 'node:test';
import {LISTENING_ATTEMPT_KEYS,READING_ATTEMPT_KEYS,PROGRESS_KEYS,mergeProgress,rebaseProgress} from './progress-merge.mjs';
import {makeProgressStore,exportProgress,parseBackup,allowlistedProgress} from './progress-store.mjs';
const key=READING_ATTEMPT_KEYS[6], json=JSON.stringify;
const first=[14,1000,1,0,"p",1,14], second=[14,2000,0,1,"e",2,14], third=[14,3000,2,0,"x",2,14];
const storage=()=>{const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)}};
const remote=()=>{const records=Object.create(null);return {read:async()=>({...records}),update:async(k,fn)=>records[k]=fn(records[k]),records}};
test('all eight reading history shards are allowlisted independently of listening',()=>{
 assert.equal(READING_ATTEMPT_KEYS.length,8);
 assert.equal(new Set([...READING_ATTEMPT_KEYS,...LISTENING_ATTEMPT_KEYS]).size,16);
 for(const k of READING_ATTEMPT_KEYS){assert.ok(PROGRESS_KEYS.includes(k));assert.ok(allowlistedProgress.has(k));}
 assert.throws(()=>mergeProgress('tcf-reading-attempts-v1-8','{}','{}'),TypeError);
});
test('concurrent reading history is append-only and stable exam ids are deduplicated',()=>{
 const baseline={first};
 const cloud={first,phone:second,"exam-abc-14-13":third};
 const local={first,laptop:third,"exam-abc-14-13":[14,4000,3,0,"x",2,14]};
 assert.deepEqual(JSON.parse(mergeProgress(key,json(cloud),json(local))),{...cloud,laptop:third});
 assert.deepEqual(JSON.parse(rebaseProgress(key,json(baseline),json(cloud),json(local))),{...cloud,laptop:third});
 assert.deepEqual(JSON.parse(rebaseProgress(key,json(cloud),json(cloud),'{}')),cloud);
 assert.deepEqual(JSON.parse(rebaseProgress(key,json(cloud),json(cloud),null)),cloud);
 assert.equal(rebaseProgress(key,null,null,null),null);
 assert.deepEqual(JSON.parse(mergeProgress(key,json(cloud),'{"__proto__":{"bad":true}}')),cloud);
});
test('reading attempts sync to the same account, merge concurrent additions, export and restore without touching existing progress',async()=>{
 const shared=storage(),server=remote(),otherServer=remote(),legacyKey='tcf-reading-v1';
 const legacy={q:{14:[3,0,100]},t:{},x:{},d:{},s:{goal:20},f:{14:[1,99]}};
 server.records[legacyKey]=json(legacy);
 server.records[LISTENING_ATTEMPT_KEYS[6]]=json({unrelated:third});
 const a=makeProgressStore({storage:shared,uid:'owner',remote:server});
 const b=makeProgressStore({storage:storage(),uid:'owner',remote:server});
 const other=makeProgressStore({storage:shared,uid:'other',remote:otherServer});
 const imported=makeProgressStore({storage:storage(),uid:'owner2',remote:remote()});
 try{
  await a.restore();await b.restore();await other.restore();await imported.restore();
  a.local.setItem(key,json({first}));
  b.local.setItem(key,json({second}));
  assert.equal(await a.flush(),true);assert.equal(await b.flush(),true);await a.restore();
  assert.deepEqual(JSON.parse(a.local.getItem(key)),{first,second});
  assert.equal(other.local.getItem(key),null);
  assert.deepEqual(JSON.parse(a.local.getItem(legacyKey)),legacy);
  assert.deepEqual(JSON.parse(server.records[LISTENING_ATTEMPT_KEYS[6]]),{unrelated:third});
  const backup=parseBackup(json(exportProgress(a.local)));
  assert.deepEqual(JSON.parse(backup[key]),{first,second});
  imported.importSections(backup);
  assert.deepEqual(JSON.parse(imported.local.getItem(key)),{first,second});
  assert.deepEqual(JSON.parse(imported.local.getItem(legacyKey)),legacy);
  // Reimport does not duplicate detailed logs.
  imported.importSections(backup);
  assert.deepEqual(JSON.parse(imported.local.getItem(key)),{first,second});
  assert.equal(other.local.getItem(key),null);
 }finally{a.close();b.close();other.close();imported.close();}
});
test('listening timed IDs deduplicate like reading, preserving near-limit baseline and concurrent rows', async()=>{
 const key=LISTENING_ATTEMPT_KEYS[6],baseline={};
 let i=0,bytes=2;
 while(bytes<175000){const name="entry-"+i,row=[14,1000+i,1,0,"p",1,14];baseline[name]=row;bytes+=JSON.stringify(name).length+JSON.stringify(row).length+2;i++}
 const ex="exam-abc-14-13",cloud={...baseline,phone:second,[ex]:third},local={...baseline,laptop:first,[ex]:[14,4000,3,0,"x",2,14]};
 const merged=JSON.parse(rebaseProgress(key,json(baseline),json(cloud),json(local)));
 assert.deepEqual(merged,{...cloud,laptop:first});
 assert.ok(json(merged).length<180000);
 assert.deepEqual(JSON.parse(rebaseProgress(key,json(merged),json(merged),'{}')),merged);
});
