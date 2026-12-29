import {test} from 'node:test';
import assert from 'node:assert/strict';
import {THEME_KEY,THEMES,readTheme,resolvedTheme,chooseTheme,applyTheme} from './theme.mjs';
import {mergeProgress,rebaseProgress} from './progress-merge.mjs';
import {makeProgressStore,exportProgress,parseBackup} from './progress-store.mjs';
import {themeCSS} from './theme-css.mjs';
const memory=()=>{let m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)}};
const json=JSON.stringify;
test('theme resolves seasons and invalid preferences, leaves the default Original',()=>{
  assert.equal(readTheme(null).id,'original');
  assert.equal(readTheme(json({id:'garbage',updatedAt:1})).id,'original');
  assert.equal(resolvedTheme('seasonal',new Date(2026,11,29)),'holiday');
  assert.equal(resolvedTheme('seasonal',new Date(2026,0,11)),'winter');
  assert.equal(resolvedTheme('seasonal',new Date(2026,3,1)),'spring');
  assert.equal(resolvedTheme('seasonal',new Date(2026,6,1)),'summer');
  assert.equal(resolvedTheme('seasonal',new Date(2026,9,1)),'autumn');
  assert.equal(THEMES.length,11);
  assert.equal(readTheme(json({id:'graphite',updatedAt:1})).id,'graphite');
  assert.equal(resolvedTheme('invalid'),'original');
  assert.equal(THEMES[0].name,'Original');
});
test('theme is isolated by account, persisted on reload and second device without touching study records',async()=>{
  let db={one:{'tcf-reading-v1':json({q:{1:[1,1,3]}}),'tcf-listening-v1':json({q:{2:[1,1,4]}})},two:{}};
  const original={...db.one};
  const remote=uid=>({read:async()=>({...db[uid]}),update:async(k,f)=>db[uid][k]=f(db[uid][k]??null)});
  const shared=memory();
  let a=makeProgressStore({storage:shared,uid:'one',remote:remote('one')});
  let b=makeProgressStore({storage:memory(),uid:'one',remote:remote('one')});
  let c=makeProgressStore({storage:shared,uid:'two',remote:remote('two')});
  try{
    await a.restore();chooseTheme(a.local,'midnight',100);assert.equal(await a.flush(),true);
    await b.restore();await c.restore();
    assert.equal(readTheme(b.local.getItem(THEME_KEY)).id,'midnight');
    assert.equal(readTheme(c.local.getItem(THEME_KEY)).id,'original');
    const doc={documentElement:{dataset:{}}};applyTheme(b.local,doc);assert.equal(doc.documentElement.dataset.uiTheme,'midnight');
    b.importSections(parseBackup(json({format:'french-practice-progress',v:1,sections:{[THEME_KEY]:json({id:'summer',updatedAt:50})}})));await b.flush();
    assert.equal(readTheme(db.one[THEME_KEY]).id,'midnight');
    for(const k of Object.keys(original))assert.equal(db.one[k],original[k]);
    assert.deepEqual(Object.keys(db.two),[]);
    assert.equal(JSON.parse(exportProgress(b.local).sections[THEME_KEY]).id,'midnight');
    b.close(); b=makeProgressStore({storage:memory(),uid:'one',remote:remote('one')});await b.restore();
    assert.equal(readTheme(b.local.getItem(THEME_KEY)).id,'midnight');
  }finally{a.close();b.close();c.close();}
});
test('CSS mapping only touches known presentation values; white on buttons is kept',()=>{
  assert.equal(themeCSS('.a{background:#fff;color:#fff;border:1px solid #dee3f1}'),'.a{background:var(--ui-surface);color:#fff;border:1px solid var(--ui-border)}');
  assert.equal(themeCSS('.a{background-image:url("/abc#fff");--literal:#fff}'),'.a{background-image:url("/abc#fff");--literal:#fff}');
});
test('invalid or stale theme backup cannot overwrite current account theme',()=>{
  const old=json({id:'midnight',updatedAt:20});
  assert.equal(mergeProgress(THEME_KEY,old,json({id:'fake',updatedAt:99})),old);
  assert.equal(mergeProgress(THEME_KEY,old,json({id:'spring',updatedAt:10})),old);
  assert.equal(rebaseProgress(THEME_KEY,json({id:'graphite',updatedAt:1}),old,json({id:'holiday',updatedAt:30})),json({id:'holiday',updatedAt:30}));
});
