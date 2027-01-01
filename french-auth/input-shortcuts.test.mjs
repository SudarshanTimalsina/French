import {test} from 'node:test';
import assert from 'node:assert/strict';
import {INPUT_SHORTCUTS_KEY as key, defaultShortcuts,validateShortcuts,readShortcuts,saveShortcuts,keyToken,mouseToken,actionFor,tokenLabel,installPracticeShortcuts} from './input-shortcuts.mjs';
import {makeProgressStore,allowlistedProgress} from './progress-store.mjs';
import {mergeProgress,rebaseProgress} from './progress-merge.mjs';
const json=JSON.stringify;
const memory=()=>{const data=new Map();return {getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,String(v)),removeItem:k=>data.delete(k)};};
test('defaults support both numbers and letters, Enter and ArrowRight',()=>{
  const config=readShortcuts(null);
  for(const [i,action] of ['a','b','c','d'].entries()){
    assert.equal(actionFor(config,keyToken({key:String(i+1)})),action);
    assert.equal(actionFor(config,keyToken({key:action.toUpperCase(),shiftKey:true})),action);
  }
  assert.equal(actionFor(config,keyToken({key:'Enter'})),'next');
  assert.equal(actionFor(config,keyToken({key:'ArrowRight'})),'next');
  assert.equal(keyToken({key:'a',ctrlKey:true}),null);
  assert.equal(keyToken({key:'a',metaKey:true}),null);
  assert.equal(keyToken({key:'a',isComposing:true}),null);
  assert.equal(keyToken({key:'Tab'}),null);assert.equal(keyToken({key:'Escape'}),null);
  assert.equal(mouseToken({button:0}),null);assert.equal(mouseToken({button:1}),'mouse:1');
  assert.equal(mouseToken({button:4}),'mouse:4');assert.equal(tokenLabel('mouse:3'),'Mouse Back');
});
test('invalid, duplicate, prototype and unknown mappings fail validation; defaults are independent',()=>{
  const p=defaultShortcuts(),q=defaultShortcuts();
  p.bindings.a=['key:2'];assert.equal(validateShortcuts(p),null);
  p.bindings.a=['mouse:3'];assert.ok(validateShortcuts(p));
  assert.equal(actionFor(p,'key:a'),null);assert.equal(actionFor(p,'mouse:3'),'a');
  assert.equal(actionFor(q,'key:a'),'a');assert.equal(actionFor({...p,enabled:false},'mouse:3'),null);
  p.bindings.a=['key:tab'];assert.equal(validateShortcuts(p),null);
  p.bindings.a=['key:1','key:b'];assert.equal(validateShortcuts(p),null);
  p.bindings.a=['key:\u0000'];assert.equal(validateShortcuts(p),null);
  assert.deepEqual(readShortcuts('{bad'),q);
});
test('controls sync to the same account and preserve unrelated reading/listening records',async()=>{
  assert.ok(allowlistedProgress.has(key));
  const initial={'tcf-reading-v1':json({q:{1:[1,1,3]}}),'tcf-listening-v1':json({q:{2:[1,1,4]}})};
  const server={one:{...initial},two:{}};
  const remote=uid=>({read:async()=>({...server[uid]}),update:async(k,f)=>server[uid][k]=f(server[uid][k]??null)});
  const shared=memory(),a=makeProgressStore({storage:shared,uid:'one',remote:remote('one')});
  const b=makeProgressStore({storage:memory(),uid:'one',remote:remote('one')});
  const other=makeProgressStore({storage:shared,uid:'two',remote:remote('two')});
  try{
    await a.restore();await other.restore();
    const input=defaultShortcuts();input.bindings.a=['mouse:3'];input.bindings.next=['key:n'];
    const saved=saveShortcuts(a.local,input,50);
    assert.equal(await a.flush(),true);await b.restore();assert.deepEqual(readShortcuts(b.local.getItem(key)),saved);
    assert.deepEqual(readShortcuts(other.local.getItem(key)),defaultShortcuts());
    for(const k of Object.keys(initial))assert.equal(server.one[k],initial[k]);
    assert.deepEqual(server.two,{});
    const stale=defaultShortcuts();stale.updatedAt=40;
    assert.equal(mergeProgress(key,json(saved),json(stale)),json(saved));
    const invalid={...saved,bindings:{...saved.bindings,b:['mouse:3']},updatedAt:1000};
    assert.equal(rebaseProgress(key,json(stale),json(saved),json(invalid)),json(saved));
    const reset=saveShortcuts(b.local,defaultShortcuts(),60);assert.equal(await b.flush(),true);
    assert.deepEqual(readShortcuts(server.one[key]),reset);
  }finally{a.close();b.close();other.close();}
});
test('only active training actions are consumed; modal, editor, repeat and native button protections',()=>{
  const listeners={},storage=memory(),actions=[];let active=true,modal=false;
  const document={querySelector:()=>modal?{}:null,addEventListener:(type,fn)=>listeners[type]=fn,removeEventListener:()=>{}};
  installPracticeShortcuts({storage,active:()=>active,onAction:a=>actions.push(a),listening:true,document});
  const event=(opts={})=>({key:'a',target:{nodeType:1,closest:()=>null},preventDefault(){this.prevented=true},stopImmediatePropagation(){this.stopped=true},...opts});
  let e=event();listeners.keydown(e);assert.equal(e.prevented,true);assert.deepEqual(actions,['a']);
  e=event({repeat:true});listeners.keydown(e);assert.equal(e.prevented,true);assert.deepEqual(actions,['a']);
  active=false;e=event({key:'1'});listeners.keydown(e);assert.equal(e.prevented,undefined);active=true;
  modal=true;e=event({key:'Enter'});listeners.keydown(e);assert.equal(e.prevented,undefined);modal=false;
  e=event({target:{nodeType:1,closest:sel=>sel.startsWith('input')?{}:null}});listeners.keydown(e);assert.equal(e.prevented,undefined);
  const native={matches:()=>false};e=event({key:'Enter',target:{nodeType:1,closest:sel=>sel==='button'?native:null}});listeners.keydown(e);assert.equal(e.prevented,undefined);
  e=event({key:' '});listeners.keydown(e);assert.equal(actions.at(-1),'audio');
  const pref=defaultShortcuts();pref.bindings.next=['mouse:1'];saveShortcuts(storage,pref,100);
  e=event({button:1});listeners.mousedown(e);assert.equal(e.prevented,true);listeners.auxclick(e);assert.equal(actions.at(-1),'next');
  active=false;e=event({button:1});listeners.auxclick(e);assert.equal(e.prevented,undefined);
});
