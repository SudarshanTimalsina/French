// These are study records, preferences and a small private profile thumbnail.
// Original images, recordings and authentication data are deliberately excluded. In particular ce.rec is story-attempt metadata;
// actual voice recordings remain in their originating browser's IndexedDB.
import { THEME_KEY, isThemeId } from './theme.mjs?v=theme-2';
import { PROFILE_PHOTO_KEY, validatePhotoRecord } from './profile-photo.mjs?v=avatar-1';
import { INPUT_SHORTCUTS_KEY, validateShortcuts } from './input-shortcuts.mjs?v=controls-1';
const boolPrefs = new Set(["ce.mute","ce.full","ce.strict","ce.xw"]);
const intPrefs = new Set(["ce.size","ce.newcap","ce.lim","ce.xo","tcf-rs","tcf-listening-rs","tcf-listening-ap"]);
const stringPrefs = new Set(["ce.mode","ce.tv","ce.tc","ce.xview","ce.xv","ce.xd","ce.xs"]);
const arrayPrefs = new Set(["ce.dv","ce.dt","ce.tt","ce.xt"]);
export const NEW_SYNC_KEYS = Object.freeze([THEME_KEY,PROFILE_PHOTO_KEY,INPUT_SHORTCUTS_KEY,"ce.new",...boolPrefs,...intPrefs,...stringPrefs,...arrayPrefs]);
export const LISTENING_ATTEMPT_KEYS = Object.freeze(Array.from({length:8},(_,i)=>"tcf-listening-attempts-v1-"+i));
export const READING_ATTEMPT_KEYS = Object.freeze(Array.from({length:8},(_,i)=>"tcf-reading-attempts-v1-"+i));
export const GRADED_READING_KEYS = Object.freeze(["a1","a2","b1","b2","c1","c2"].map(level=>"french-graded-reading-v1-"+level));
export const PROGRESS_KEYS = Object.freeze([
  "tcf-reading-v1", "tcf-listening-v1", "tcf-exam-v1", "tcf-listening-exam-v1", ...LISTENING_ATTEMPT_KEYS, ...READING_ATTEMPT_KEYS, ...GRADED_READING_KEYS,
  "french-course-v1", "french-learn-v2", "french-tcf-prep-v1", "french-tcf-study-v2",
  "french-tcf-writing-v1", "french-tcf-speaking-v1", "french-tcf-exam-lab-v1",
  "french-tenses-v1", "french-tense-oral-v1", "french-conj-practice-v1", "french-noun-gender-v1", "french-future-stems-v1",
  "ce.cards2", "ce.rec", "ce.role", "ce.recdays", "ce.stage", "pc-workout-v1", ...NEW_SYNC_KEYS
]);
const KEYS = new Set(PROGRESS_KEYS);
const MISSING = Symbol("missing");
const unsafe = new Set(["__proto__", "prototype", "constructor"]);
const object = value => value !== null && typeof value === "object" && !Array.isArray(value);
const isExam = key => key === "tcf-exam-v1" || key === "tcf-listening-exam-v1";
const isComprehension = key => key === "tcf-reading-v1" || key === "tcf-listening-v1";
const integer = n => typeof n === "number" && Number.isSafeInteger(n) && n >= 0;
const valid = (value, depth = 0) => {
  if (depth > 32) return false;
  if (Array.isArray(value)) return value.every(child => valid(child, depth + 1));
  return !object(value) || Object.keys(value).every(k => !unsafe.has(k) && valid(value[k], depth + 1));
};
function parse(key, raw) {
  if (typeof raw !== "string") return MISSING;
  try {
    const value = JSON.parse(raw);
    if (key===PROFILE_PHOTO_KEY) return validatePhotoRecord(value) ? {data:value.data,updatedAt:value.updatedAt} : MISSING;
    if (key===INPUT_SHORTCUTS_KEY) return validateShortcuts(value) || MISSING;
    if (key===THEME_KEY) return object(value) && isThemeId(value.id) && integer(value.updatedAt) ? {id:value.id,updatedAt:value.updatedAt} : MISSING;
    if (boolPrefs.has(key)) return typeof value === "boolean" ? value : MISSING;
    if (intPrefs.has(key)) return integer(value) ? value : MISSING;
    if (stringPrefs.has(key)) return typeof value === "string" ? value : MISSING;
    if (arrayPrefs.has(key)) return Array.isArray(value) && value.every(x=>typeof x==="string") ? value : MISSING;
    if (key === "ce.recdays") return Array.isArray(value) && value.every(x => typeof x === "string") ? value : MISSING;
    if (key === "ce.stage") return integer(value) ? value : MISSING;
    return object(value) && valid(value) ? value : MISSING;
  } catch { return MISSING; }
}
const same = (a, b) => {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((v,i) => same(v,b[i]));
  if (object(a) && object(b)) return Object.keys(a).length === Object.keys(b).length &&
    Object.keys(a).every(k => Object.hasOwn(b,k) && same(a[k],b[k]));
  return false;
};
const num = n => integer(n) ? n : 0;
function counter(b, c, l) {
  if (!integer(c) || !integer(l)) return l;
  if (!integer(b)) return Math.max(c,l);
  // Preserve concurrent additions from the same acknowledged baseline. For a
  // counter reset, keep the replacement selected on this device.
  if (l < b) return l;
  if (c < b) return Math.min(Number.MAX_SAFE_INTEGER, c + l - b);
  return Math.min(Number.MAX_SAFE_INTEGER, c + l - b);
}
function chooseBy(c, l, attr) {
  const old = num(c[attr]), now = num(l[attr]);
  return old > now ? c : l;
}
function part(v,k) { return object(v) && Object.hasOwn(v,k) ? v[k] : MISSING; }
const inSet = (set,value) => set.some(v => same(v,value));
const union = (cloud, local, keepDuplicates = false) => {
  if (!keepDuplicates) return [...cloud,...local.filter((v,i) => !inSet(cloud,v) && !inSet(local.slice(0,i),v))];
  const extra = local.filter((v,i) => local.slice(0,i + 1).filter(x => same(x,v)).length >
    cloud.filter(x => same(x,v)).length);
  return [...cloud,...extra];
};
function setMerge(b,c,l,additive) {
  if (!Array.isArray(b)) return union(c,l);
  if (additive) return union(c,l).filter(v => !inSet(b,v) || inSet(c,v) && inSet(l,v));
  return union(c,l).filter(v => inSet(l,v) || !inSet(b,v));
}
function isCounter(key,p) {
  const [a,b,c] = p;
  if (isComprehension(key)) return p.length === 2 && a === "d";
  if (key === "french-tenses-v1") return p.length === 3 && a === "byTense" && ["attempted","correct","choices","choiceCorrect","spoken"].includes(c);
  if (key === "french-tense-oral-v1") return p.length === 3 && a === "totals" && ["spoken","drilled","correct"].includes(c);
  if (key === "french-conj-practice-v1") return p.length === 1 && a === "attempts";
  if (key === "french-tcf-exam-lab-v1") return p.length === 3 && a === "listening" && c === "n";
  if (key === "ce.rec") return p.length === 2 && b === "n";
  if (key === "ce.role") return p.length === 2 && ["a","c"].includes(b);
  if (key === "pc-workout-v1") return p.length === 2 && a === "hist" && ["sessions","minutes"].includes(b);
  return false;
}
function combine(key,p,base,cloud,local,tracked) {
  const [a,b,c] = p;
  // Handle ordering by three-way equality before merging: an untouched tablet
  // cannot roll back a newer phone write. Explicit deletions are only inferred
  // with a known baseline; first-time import never treats absence as deletion.
  if (same(local,base)) return cloud;
  if (same(cloud,base)) return local;
  if (local === MISSING) return cloud;
  if (cloud === MISSING) return local;
  if ((key===THEME_KEY || key===PROFILE_PHOTO_KEY || key===INPUT_SHORTCUTS_KEY) && !p.length) return chooseBy(cloud,local,"updatedAt");
  // Noun gender: exact cumulative attempt counts plus the most recent spacing
  // record and independent explicit flag. Never reset older study sections.
  if(["french-noun-gender-v1","french-future-stems-v1"].includes(key)&&p.length===2&&a==="cards"&&Array.isArray(cloud)&&Array.isArray(local)){
    const row=chooseBy(cloud,local,2).slice();
    row[0]=counter(tracked&&base===MISSING?0:Array.isArray(base)?base[0]:MISSING,cloud[0],local[0]);
    row[1]=Math.min(row[0],counter(tracked&&base===MISSING?0:Array.isArray(base)?base[1]:MISSING,cloud[1],local[1]));
    const flagged=chooseBy(cloud,local,6);row[5]=flagged[5];row[6]=flagged[6];
    return row;
  }
  if (key === "ce.new" && !p.length && object(cloud) && object(local)) {
    if (cloud.d !== local.d) return dateKey(cloud.d)>dateKey(local.d)?cloud:local;
    return {d:local.d,n:counter(base?.d===local.d?base.n:MISSING,cloud.n,local.n)};
  }
  if ((key==="french-learn-v2"||key==="french-tcf-study-v2") && p.length===4 && a==="days" && c==="confirmations" && object(cloud)&&object(local)) return chooseBy(cloud,local,"at");
  if (isCounter(key,p)) return counter(tracked && base === MISSING ? 0 : base,cloud,local);
  if (key === "ce.stage" || (key === "french-learn-v2" && p.length === 1 && a === "legacyDays") ||
      (key === "ce.rec" && p.length === 2 && b === "last")) return Math.max(num(cloud),num(local));
  if (isComprehension(key) && p.length === 2 && Array.isArray(cloud) && Array.isArray(local)) {
    // Both flagging and unflagging are explicit timestamped operations. Retain
    // unflagged entries so an older device cannot revive an already removed flag.
    if (a === "f") return chooseBy(cloud,local,1);
    const index = {q:2,t:2,x:4}[a];
    if (index !== undefined) {
      const row = chooseBy(cloud,local,index).slice();
      if (a === "q") row[0] = counter(tracked && base === MISSING ? 0 : Array.isArray(base) ? base[0] : MISSING,cloud[0],local[0]);
      return row;
    }
  }
  if (Array.isArray(cloud) && Array.isArray(local)) {
    if ((key === "ce.recdays" && !p.length) || (key === "pc-workout-v1" && a === "hist" && b === "days")) {
      return setMerge(base,cloud,local,true).sort((x,y) => dateKey(x).localeCompare(dateKey(y))).slice(-400);
    }
    if (key === "pc-workout-v1" && a === "hist" && b === "log") {
      const newer = Array.isArray(base) && restStartsWith(cloud,base) && restStartsWith(local,base)
        ? [...cloud,...local.slice(base.length)] : union(cloud,local,true);
      return newer.sort((x,y) => dateKey(x.d).localeCompare(dateKey(y.d))).slice(-30);
    }
    if ((key === "french-learn-v2" && a === "days" && (c === "done" || c === "opened")) ||
        (["french-course-v1","french-tcf-prep-v1"].includes(key) && a === "opened") ||
        (key === "french-tcf-study-v2" && a === "days" && c === "seen")) return setMerge(base,cloud,local,true);
    return local; // ordered sequences are not generic sets
  }
  if (object(cloud) && object(local)) {
    const duration = key === "french-tcf-exam-lab-v1" && p.length === 1 && a === "writing";
    if (!p.length && isExam(key) && cloud.startedAt !== local.startedAt) return chooseBy(cloud,local,"startedAt");
    if (duration && cloud.until !== local.until) return chooseBy(cloud,local,"until");
    if (duration) {
      const out = combineFields(key,p,base,cloud,local,tracked);
      if (Array.isArray(cloud.answers) && Array.isArray(local.answers)) {
        const prev = Array.isArray(base?.answers) ? base.answers : [];
        out.answers = local.answers.map((v,i) => (same(v,prev[i]) || (!prev.length && !v)) ? cloud.answers[i] ?? v : v);
      }
      return out;
    }
    if ((key === "french-learn-v2" && p.length === 1 && a === "resume") ||
        (key === "french-tense-oral-v1" && p.length === 2 && a === "decks") ||
        (key === "french-tcf-exam-lab-v1" && p.length === 1 && a === "speaking") ||
        (key === "pc-workout-v1" && p.length === 1 && a === "S")) return local;
    if (key === "ce.cards2" && p.length === 1) {
      const row = {...chooseBy(cloud,local,"a")};
      for(const k of ["a","c","t","sl"]) {
        if (integer(cloud[k]) && integer(local[k])) row[k] = counter(tracked && base === MISSING ? 0 : base?.[k],cloud[k],local[k]);
      }
      return row;
    }
    return combineFields(key,p,base,cloud,local,tracked);
  }
  if (key === "french-tcf-study-v2" && a === "days" && c === "tasks" && (cloud === true || local === true)) return true;
  if ((p.at(-1) === "done" || p.at(-1) === "finished" || a === "completed") &&
      typeof cloud === "boolean" && typeof local === "boolean") return cloud || local;
  return local;
}
const dateKey = d => typeof d === "string" ? d.split("-").map(x => x.padStart(2,"0")).join("-") : "";
const restStartsWith = (array,prefix) => prefix.length <= array.length && prefix.every((x,i) => same(x,array[i]));
function combineFields(key,path,base,cloud,local,tracked) {
  const out = {};
  for (const k of new Set([...Object.keys(cloud),...Object.keys(local)])) {
    const value = combine(key,[...path,k],part(base,k),part(cloud,k),part(local,k),tracked);
    if (value !== MISSING) out[k] = value;
  }
  return out;
}
function merge(key, previousValue, cloudValue, localValue, tracked) {
  if (!KEYS.has(key)) throw new TypeError("Not a cloud progress key: " + key);
  const cloud = parse(key,cloudValue), local = parse(key,localValue), previous = parse(key,previousValue);
  // Preserve every existing detailed reading/listening attempt across devices and backup
  // imports. Stable exam event ids keep a resumed exam's duplicate log entry
  // from being stored twice; the already-acknowledged cloud entry wins.
  if (READING_ATTEMPT_KEYS.includes(key) || LISTENING_ATTEMPT_KEYS.includes(key) || GRADED_READING_KEYS.includes(key)) {
    if (previous === MISSING && cloud === MISSING && local === MISSING) return null;
    const out = {};
    for (const source of [cloud,previous,local]) if (object(source)) {
      for (const [id,row] of Object.entries(source)) if (!Object.hasOwn(out,id)) out[id] = row;
    }
    return JSON.stringify(out);
  }
  if (tracked && localValue != null && local === MISSING) return cloud !== MISSING ? JSON.stringify(cloud) : null;
  const merged = combine(key,[],previous,cloud,local,tracked);
  return merged === MISSING ? null : JSON.stringify(merged);
}
/** Merge an earlier on-device copy with cloud data without inferring deletions. */
export const mergeProgress = (key,cloudValue,localValue) => merge(key,null,cloudValue,localValue,false);
/** Rebase a changed on-device copy. All raw values are JSON strings or null. */
export const rebaseProgress = (key,previousValue,cloudValue,currentValue) =>
  merge(key,previousValue,cloudValue,currentValue,true);
