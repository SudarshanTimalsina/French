import assert from "node:assert/strict";
import {test} from "node:test";
import {PROGRESS_KEYS, mergeProgress, rebaseProgress} from "./progress-merge.mjs";

const raw = x => x === undefined ? null : JSON.stringify(x);
const merge = (key,c,l) => JSON.parse(mergeProgress(key,raw(c),raw(l)));
const rebase = (key,b,c,l) => JSON.parse(rebaseProgress(key,raw(b),raw(c),raw(l)));

test("allowlisted labels accept study preferences but never recording or auth stores", () => {
  assert.ok(PROGRESS_KEYS.includes("tcf-listening-v1"));
  assert.ok(PROGRESS_KEYS.includes("ce.rec")); // story attempts, not audio
  for(const key of ["french-tcf-recordings","firebase:authUser","foreign"])
    assert.throws(() => mergeProgress(key,"{}","{}"),TypeError);
});

test("numbered test histories merge, same-question result carries the latest timestamp", () => {
  const key = "tcf-listening-v1";
  const c = {q:{1:[3,1,900],2:[2,0,120]}, t:{1:[29,39,1000]}, d:{"2026-12-21":5}};
  const l = {q:{1:[4,0,600],3:[1,1,420]}, t:{2:[31,39,1800]}, d:{"2026-12-21":7}};
  assert.deepEqual(merge(key,c,l),{q:{1:[4,1,900],2:[2,0,120],3:[1,1,420]},t:{1:[29,39,1000],2:[31,39,1800]},d:{"2026-12-21":7}});
});

test("two devices continue the same question from a shared baseline without losing counts", () => {
  const key = "tcf-reading-v1";
  const b = {q:{1:[1,1,100]},d:{"2026-12-21":1}}, c = {q:{1:[2,0,300]},d:{"2026-12-21":2}}, l = {q:{1:[2,1,200]},d:{"2026-12-21":2}};
  assert.deepEqual(rebase(key,b,c,l),{q:{1:[3,0,300]},d:{"2026-12-21":3}});
  assert.deepEqual(rebase(key,{}, {q:{1:[1,0,300]}}, {q:{1:[1,1,200]}}),{q:{1:[2,0,300]}});
});

test("course completion/resource sets union without scrambling resume records", () => {
  const key = "french-learn-v2";
  const c = {version:2,days:{l1d1:{done:[0],opened:{0:[1]}}},resume:{level:1,day:1}};
  const l = {version:2,days:{l1d1:{done:[1],opened:{0:[2]}}},resume:{level:2,day:3}};
  assert.deepEqual(merge(key,c,l),{version:2,days:{l1d1:{done:[0,1],opened:{0:[1,2]}}},resume:{level:2,day:3}});
  const origin = {days:{d:{done:[0,1]}}};
  assert.deepEqual(rebase(key,origin,{days:{d:{done:[0,1,2]}}},{days:{d:{done:[1]}}}),{days:{d:{done:[1,2]}}});
});

test("unrelated prompt drafts merge and a genuine local edit wins", () => {
  const key = "french-tcf-writing-v1";
  const origin = {q0:{draft:"Bonjour"}};
  const c = {q0:{draft:"Salut"},q1:{draft:"Bureau"}};
  const l = {q0:{draft:"Bonsoir"},q2:{draft:"École"}};
  assert.deepEqual(rebase(key,origin,c,l),{q0:{draft:"Bonsoir"},q1:{draft:"Bureau"},q2:{draft:"École"}});
  assert.deepEqual(rebase(key,origin,c,origin),c);
});

test("the same writing mock retains edits in different task answers", () => {
  const key = "french-tcf-exam-lab-v1";
  const w = answers => ({writing:{id:"mock1",until:12345,answers}});
  assert.deepEqual(rebase(key,w(["","",""]),w(["A","",""]),w(["","B",""])),w(["A","B",""]));
});

test("active exams with different start times do not combine unrelated answer indexes", () => {
  const key = "tcf-exam-v1";
  assert.deepEqual(merge(key,{startedAt:800,ids:[33],ans:{33:2}},{startedAt:20,ids:[40],ans:{40:1}}),
   {startedAt:800,ids:[33],ans:{33:2}});
  const b = {startedAt:800,ids:[33],ans:{}};
  assert.equal(rebaseProgress(key,raw(b),raw(b),null),null);
});

test("intentional deletion of a resolved mistake is not restored by a stale device", () => {
  const key = "french-tenses-v1";
  const b = {mistakes:{parler:true},byTense:{present:{attempted:1,correct:0}}};
  const c = {mistakes:{parler:true},byTense:{present:{attempted:2,correct:0}}};
  const l = {mistakes:{},byTense:{present:{attempted:2,correct:1}}};
  assert.deepEqual(rebase(key,b,c,l),{mistakes:{},byTense:{present:{attempted:3,correct:1}}});
});

test("voice story metadata safely combines latest timestamps and practice counts", () => {
  const key = "ce.rec";
  const b = {s1:{n:2,last:700}};
  assert.deepEqual(rebase(key,b,{s1:{n:3,last:900}},{s1:{n:3,last:800}}),{s1:{n:4,last:900}});
});

test("untrusted nested prototype keys and malformed progress are not merged", () => {
  const key = "french-tcf-writing-v1", original = raw({test:{draft:"valid"}});
  assert.equal(mergeProgress(key,original,'{"__proto__":{"polluted":true}}'),original);
  assert.equal(rebaseProgress(key,original,original,"{broken"),original);
  assert.equal({}.polluted,undefined);
});

test("persistent practice flags survive correct attempts and explicit removal wins stale copies",()=>{
  for(const key of ["tcf-reading-v1","tcf-listening-v1"]){
    const old={q:{1:[2,0,100]},t:{1:[1,39,100]},d:{"2026-12-22":2}};
    const flagged={...old,f:{1:[1,200]}};
    assert.deepEqual(rebase(key,old,old,flagged),flagged);
    const correct={...flagged,q:{1:[3,1,300]}};
    assert.deepEqual(rebase(key,flagged,flagged,correct),correct);
    const removed={...correct,f:{1:[0,400]}};
    assert.deepEqual(merge(key,removed,flagged).f,{1:[0,400]});
    assert.deepEqual(rebase(key,flagged,removed,{...flagged,f:{1:[1,350],2:[1,500]}}).f,{1:[0,400],2:[1,500]});
    assert.deepEqual(rebase(key,flagged,removed,{...flagged,q:{1:[4,1,500]}}).f,{1:[0,400]});
  }
});
test("study preferences and daily new-card counts synchronize",()=>{
  assert.equal(merge("ce.mute",true,false),false);
  assert.deepEqual(merge("ce.dv",["aller"],["avoir","être"]),["avoir","être"]);
  assert.equal(rebase("tcf-rs",19,22,19),22);
  assert.deepEqual(rebase("ce.new",{d:"2026-12-22",n:1},{d:"2026-12-22",n:3},{d:"2026-12-22",n:2}),{d:"2026-12-22",n:4});
});

test("listening attempt-history shards are synced and concurrent entries are never replaced",()=>{
 const key="tcf-listening-attempts-v1-6";
 assert.ok(PROGRESS_KEYS.includes(key));
 const old={"first":[854,1000,1,0,"p",38,4]};
 const cloud={...old,"phone":[854,2000,0,1,"p",38,4]};
 const local={...old,"laptop":[854,3000,2,0,"e",38,4]};
 assert.deepEqual(merge(key,cloud,local),{...cloud,...local});
 assert.deepEqual(JSON.parse(rebaseProgress(key,raw(old),raw(cloud),raw(local))),{...cloud,...local});
});
