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
