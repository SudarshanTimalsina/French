import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {PROGRESS_KEYS,rebaseProgress,mergeProgress} from './progress-merge.mjs';
const {verbs,form,phrase,normalize,endings}=createRequire(import.meta.url)('../french-app/future-stems-data.js');
test('50 unique useful stems, accurate endings and common irregulars',()=>{
 assert.equal(verbs.length,50);assert.equal(new Set(verbs.map(v=>v.verb)).size,50);assert.ok(verbs.every(v=>v.stem.endsWith('r')&&v.en&&v.tail));
 const expected={être:'ser',avoir:'aur',aller:'ir',faire:'fer',pouvoir:'pourr',vouloir:'voudr',devoir:'devr',savoir:'saur',voir:'verr',venir:'viendr',tenir:'tiendr',recevoir:'recevr',envoyer:'enverr',falloir:'faudr',pleuvoir:'pleuvr',courir:'courr',mourir:'mourr',acheter:'achèter',appeler:'appeller',jeter:'jetter',acquérir:'acquerr',accueillir:'accueiller'};
 for(const [v,s] of Object.entries(expected))assert.equal(verbs.find(x=>x.verb===v).stem,s);
 const p=verbs.find(x=>x.verb==='pouvoir');assert.deepEqual(endings.future.map((_,i)=>form(p,'future',i)),['pourrai','pourras','pourra','pourrons','pourrez','pourront']);
 assert.deepEqual(endings.conditional.map((_,i)=>form(p,'conditional',i)),['pourrais','pourrais','pourrait','pourrions','pourriez','pourraient']);
 assert.equal(normalize(' j’achèterai '),'achèterai');assert.equal(normalize('viendr-'),'viendr');assert.equal(normalize('achetr'),'achetr');
 assert.match(phrase(verbs.find(v=>v.verb==='avoir'),'conditional',0),/^j’aurais /);
});
test('stem progress is independent and merges concurrent device counts and flags',()=>{
 const key='french-future-stems-v1';assert.ok(PROGRESS_KEYS.includes(key));
 const id='stem:venir', base={cards:{[id]:[1,1,100,1,200,0,0]}};
 const cloud={cards:{[id]:[2,2,250,2,400,0,0],'future:avoir':[1,1,260,1,300,0,0]}};
 const local={cards:{[id]:[2,1,270,0,270,1,270],'conditional:faire':[1,1,270,1,410,0,0]}};
 const out=JSON.parse(rebaseProgress(key,JSON.stringify(base),JSON.stringify(cloud),JSON.stringify(local)));
 assert.deepEqual(out.cards[id],[3,2,270,0,270,1,270]);assert.ok(out.cards['future:avoir']&&out.cards['conditional:faire']);
 const unflag={cards:{[id]:[2,2,250,2,400,0,500]}};
 assert.equal(JSON.parse(mergeProgress(key,JSON.stringify(local),JSON.stringify(unflag))).cards[id][5],0);
});
