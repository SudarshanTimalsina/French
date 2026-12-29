import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PROGRESS_KEYS,mergeProgress,rebaseProgress} from './progress-merge.mjs';
const data=JSON.parse(readFileSync(new URL('../french-app/noun-gender-data.json',import.meta.url),'utf8'));
const key='french-noun-gender-v1';
test('noun dataset has 1000+ unique cards, balanced genders, themes and priority pool',()=>{
 const words=data.words;assert.equal(words.length,data.meta.count);assert.ok(words.length>=1000);assert.equal(new Set(words.map(w=>w.id)).size,words.length);assert.ok(words.filter(w=>w.g==='m').length>450);assert.ok(words.filter(w=>w.g==='f').length>450);assert.equal(words.filter(w=>w.rank<=250).length,250);
 for(const w of words){assert.match(w.id,/^[a-f0-9]{12}$/);assert.ok(w.word&&w.en&&w.themes.length);assert.ok(['m','f'].includes(w.g));assert.ok(w.article.endsWith(w.word));}
 const a=words.filter(w=>w.word==='poste');assert.equal(a.length,2);assert.deepEqual(a.map(w=>w.g).sort(),['f','m']);
 const gender=(w,g)=>words.find(x=>x.word===w&&x.g===g);
 assert.equal(gender('école','f').article,'l’école');assert.equal(gender('bureau','m').article,'le bureau');assert.equal(gender('héros','m').article,'le héros');assert.equal(gender('amie','f').article,'l’amie');
});
test('new progress key merges two devices and retains explicit flag',()=>{
 assert.ok(PROGRESS_KEYS.includes(key));
 const base={cards:{a:[1,1,100,1,200,0,0]}};
 const cloud={cards:{a:[2,2,250,2,400,0,0],b:[1,0,260,0,300,1,260]}};
 const local={cards:{a:[2,1,270,0,320,1,270],c:[1,1,270,1,410,0,0]}};
 const out=JSON.parse(rebaseProgress(key,JSON.stringify(base),JSON.stringify(cloud),JSON.stringify(local)));
 assert.equal(out.cards.a[0],3);assert.equal(out.cards.a[1],2);assert.equal(out.cards.a[2],270);assert.equal(out.cards.a[5],1);assert.ok(out.cards.b&&out.cards.c);
 const unflag={cards:{a:[2,2,250,2,400,0,500]}};
 const merged=JSON.parse(rebaseProgress(key,JSON.stringify(base),JSON.stringify(local),JSON.stringify(unflag)));
 assert.equal(merged.cards.a[5],0);
});
test('even the fully attempted word bank fits in a single progress section',()=>{
 const cards=Object.fromEntries(data.words.map(w=>[w.id,[999,600,1798530000000,5,1799000000000,1,1798530000000]]));
 assert.ok(JSON.stringify({cards}).length<150000);
 assert.equal(Object.keys(JSON.parse(mergeProgress(key,null,JSON.stringify({cards}))).cards).length,data.meta.count);
});
test('production bank adds task-focused cards with phrases and preserves the original priority ranks',()=>{
 const {words,meta}=data;const production=words.filter(w=>w.productionRank);
 assert.ok(meta.productionCount>=600);assert.equal(production.length,meta.productionCount);assert.equal(words.filter(w=>w.rank<=1064).length,1064);
 assert.equal(words.filter(w=>w.productionRank&&w.productionRank<=meta.productionCore).length,meta.productionCore);
 assert.ok(meta.productionNew>=200);assert.ok(meta.productionPromptsReviewed>=450);
 for(const w of production){assert.ok(w.productionTasks.length&&Object.keys(w.productionPhrases).length);assert.ok(w.productionCategories.length);}
 for(const task of ['s1','s2','s3','w1','w2','w3'])assert.ok(production.filter(w=>w.productionTasks.includes(task)).length>=80);
 assert.equal(new Set(words.map(w=>w.word.toLowerCase().replaceAll('’',"'")+'|'+w.g)).size,words.length);
 const modes=production.filter(w=>w.word==='mode');assert.equal(modes.length,2);assert.equal(new Set(modes.map(w=>w.en)).size,2);
 assert.ok(modes.some(w=>w.article==='le mode'&&w.productionPhrases.self.includes('mode de vie')));assert.ok(modes.some(w=>w.article==='la mode'&&w.productionPhrases.self.includes('la mode')));
});
