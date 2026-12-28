import assert from 'node:assert/strict';
import { test } from 'node:test';
import { makeProgressStore, exportProgress, parseBackup } from './progress-store.mjs';
const key='french-tcf-writing-v1', unused='french-tcf-speaking-local';
function local(){
  const m=new Map();
  return {getItem:key=>m.get(key)??null,setItem:(key,v)=>m.set(key,v),removeItem:key=>m.delete(key)};
}
const remote=()=>{
  const records=Object.create(null);
  return {read: async()=>({...records}),update:async(k,fn)=>records[k]=fn(records[k]), records};
};
const json=JSON.stringify;
test('progress syncs across devices, not across profiles', async()=>{
  const deviceA=local(), serviceA=remote(), serviceB=remote();
  deviceA.setItem(key,json({drafts:{legacy:'before login'}}));
  const a=makeProgressStore({storage:deviceA,uid:'one',remote:serviceA});
  const b=makeProgressStore({storage:deviceA,uid:'two',remote:serviceB});
  const a2=makeProgressStore({storage:local(),uid:'one',remote:serviceA});
  try{
    await a.restore();
    assert.equal(a.local.getItem(key),null);
    a.local.setItem(key,json({drafts:{demo:'draft text'}}));
    a.local.setItem(unused,json({audio:'not synced'}));
    assert.equal(await a.flush(),true);
    await b.restore();await a2.restore();
    assert.equal(b.local.getItem(key),null);
    assert.equal(a2.local.getItem(key),json({drafts:{demo:'draft text'}}));
    assert.equal(a2.local.getItem(unused),null);
    assert.deepEqual(Object.keys(serviceA.records),[key]);
    assert.equal(JSON.parse(deviceA.getItem(key)).drafts.legacy,'before login');
  }finally{a.close();b.close();a2.close();}
});
test('offline retry and concurrent drafts do not overwrite each other',async()=>{
  const service=remote(), stored=local();
  const original=service.update;
  service.update=async()=>{throw new Error('unavailable');};
  const a=makeProgressStore({storage:stored,uid:'one',remote:service});
  await a.restore();
  a.local.setItem(key,json({drafts:{local:'left'}}));
  assert.equal(await a.flush(),false);a.close();
  service.update=original;
  service.records[key]=json({drafts:{remote:'right'}});
  const retry=makeProgressStore({storage:stored,uid:'one',remote:service});
  try {
    await retry.restore();
    assert.equal(await retry.flush(),true);
    assert.deepEqual(JSON.parse(service.records[key]).drafts,{local:'left',remote:'right'});
  } finally {retry.close();}
});
test('migrates a same-device or portable backup only when requested',async()=>{
  const storage=local();
  storage.setItem(key,json({drafts:{old:'from preview'}}));
  storage.setItem(unused,'recording');
  const bundle=exportProgress(storage);
  const service=remote(), store=makeProgressStore({storage,uid:'one',remote:service});
  try{
    await store.restore();assert.equal(store.local.getItem(key),null);
    assert.deepEqual(Object.keys(bundle.sections),[key]);
    store.importSections(parseBackup(json(bundle)));
    assert.equal(await store.flush(),true);
    assert.equal(JSON.parse(service.records[key]).drafts.old,'from preview');
    assert.throws(()=>parseBackup('{"apiKey":"not a backup"}'));
  }finally{store.close();}
});
test('a pending fetch cannot overwrite the visible offline cache after abort',async()=>{
  const service=remote(), storage=local();
  let release;
  service.read=()=>new Promise(ok=>{release=ok;});
  const store=makeProgressStore({storage,uid:'one',remote:service});
  try{
    const abort=new AbortController();
    const pending=store.restore(abort.signal);
    abort.abort();store.offline();
    store.local.setItem(key,json({drafts:{local:'don’t overwrite'}}));
    release({[key]:json({drafts:{remote:'later'}})});
    await pending;
    assert.deepEqual(JSON.parse(store.local.getItem(key)).drafts,{local:'don’t overwrite'});
  }finally{store.close();}
});
test('a reconnect pulls known progress from another device without any local edits',async()=>{
  const service=remote(), a=makeProgressStore({storage:local(),uid:'one',remote:service});
  let online=false, read=service.read, writes=0, update=service.update;
  const status=[];
  const b=makeProgressStore({storage:local(),uid:'one',remote:{
    read:()=>online?read():Promise.reject(new Error('offline')),
    update:(...args)=>{writes++;return update(...args);}
  },onState:x=>status.push(x)});
  try{
    await a.restore();
    a.local.setItem(key,json({a:{draft:'Saved on another device'}}));
    assert.equal(await a.flush(),true);
    await assert.rejects(b.restore(),/offline/);
    b.offline();
    assert.equal(b.local.getItem(key),null);
    assert.equal(b.hasPending(),false);
    online=true;
    assert.equal(await b.restore(),true);
    assert.equal(await b.flush(),true);
    assert.equal(writes,0);
    assert.equal(JSON.parse(b.local.getItem(key)).a.draft,'Saved on another device');
    assert.deepEqual(status,['offline','synced']);
  }finally{a.close();b.close();}
});
test('timed-out pulls release queued writes even if the old request never settles',async()=>{
  const service=remote();service.read=()=>new Promise(()=>{});
  const store=makeProgressStore({storage:local(),uid:'one',remote:service});
  try{
    const abort=new AbortController();
    void store.restore(abort.signal);
    abort.abort();store.offline();
    store.local.setItem(key,json({a:{draft:'Keep this'}}));
    assert.equal(await store.flush(),true);
    assert.equal(JSON.parse(service.records[key]).a.draft,'Keep this');
  }finally{store.close();}
});

test("promotes previously device-only settings for the same signed-in user",async()=>{
  const service=remote(),storage=local();
  storage.setItem("french:account:v1:one:ce.dv",json({base:json(["aller"]),value:json(["aller"])}));
  storage.setItem("french:account:v1:two:ce.dv",json({base:json(["être"]),value:json(["être"])}));
  const a=makeProgressStore({storage,uid:"one",remote:service});
  const b=makeProgressStore({storage:local(),uid:"one",remote:service});
  try{
    await a.restore();assert.equal(a.local.getItem("ce.dv"),json(["aller"]));
    await a.flush();await b.restore();assert.equal(b.local.getItem("ce.dv"),json(["aller"]));
  }finally{a.close();b.close();}
});

test("listening question history synchronizes across devices and stays private to the account",async()=>{
 const key="tcf-listening-attempts-v1-6",service=remote(),otherService=remote(),sharedStorage=local();
 const a=makeProgressStore({storage:sharedStorage,uid:"one",remote:service});
 const b=makeProgressStore({storage:local(),uid:"one",remote:service});
 const other=makeProgressStore({storage:sharedStorage,uid:"two",remote:otherService});
 try {
  await a.restore();await b.restore();await other.restore();
  a.local.setItem(key,json({"a":[854,1000,1,0,"p",38,4]}));
  b.local.setItem(key,json({"b":[854,2000,0,1,"p",38,4]}));
  assert.equal(await a.flush(),true);assert.equal(await b.flush(),true);
  await a.restore();
  assert.deepEqual(JSON.parse(a.local.getItem(key)),{"a":[854,1000,1,0,"p",38,4],"b":[854,2000,0,1,"p",38,4]});
  assert.equal(other.local.getItem(key),null);
  assert.ok(exportProgress(a.local).sections[key]);
 }finally{a.close();b.close();other.close();}
});
