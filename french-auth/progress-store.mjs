import { PROGRESS_KEYS, NEW_SYNC_KEYS, mergeProgress, rebaseProgress } from './progress-merge.mjs?v=graded-reading-1';
import { PROFILE_PHOTO_KEY } from './profile-photo.mjs?v=avatar-1';
// Profile media is account-only and is not included in portable study backups.
const backupKeys=PROGRESS_KEYS.filter(key=>key!==PROFILE_PHOTO_KEY);
export const allowlistedProgress = new Set(PROGRESS_KEYS);
export const BUNDLE_VERSION = 1;
export const MAX_SECTION_LENGTH = 180000;

const parse = raw => { try { return JSON.parse(raw); } catch { return null; } };
function valid(value) { return typeof value === 'string' && value.length <= MAX_SECTION_LENGTH && parse(value) !== null; }
export function exportProgress(storage) {
  const sections=Object.create(null);
  for (const key of backupKeys) {
    const raw=storage.getItem(key);
    if (valid(raw)) sections[key]=raw;
  }
  return {format:'french-practice-progress',v:BUNDLE_VERSION,sections};
}
export function parseBackup(input) {
  const value=parse(input);
  if(!value || value.format!=='french-practice-progress' || value.v!==BUNDLE_VERSION || !value.sections) throw new Error('Choose a French Practice progress backup.');
  const output=Object.create(null);
  for(const key of backupKeys) if(valid(value.sections[key])) output[key]=value.sections[key];
  if(!Object.keys(output).length) throw new Error('No saved progress found in that file.');
  return output;
}
export function makeProgressStore({storage,uid,remote,onState=()=>{}}) {
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(uid)) throw new Error('Unsupported account ID.');
  let closed=false, timer, inFlight, retry=false, hydrated=false, pulling=null;
  const promoted=new Set(NEW_SYNC_KEYS);
  const seen=new Map(), prefix='french:account:v1:'+uid+':';
  const scope=key=>prefix+key;
  const load=key=>{
    const record=parse(storage.getItem(scope(key)));
    return record && typeof record === 'object' ? {base:record.base??null,value:record.value??null} : {base:null,value:null};
  };
  const save=(key,record)=>storage.setItem(scope(key),JSON.stringify(record));
  const value=(key)=>load(key).value;
  const queue=(delay=2200)=>{
    if(closed||!hydrated) return;
    clearTimeout(timer);timer=setTimeout(()=>{void flush();},delay);
  };
  const dirty=()=>PROGRESS_KEYS.filter(key=>{const a=load(key);return a.base!==a.value;});
  const local={
    getItem(key){
      const raw=value(key);
      if(allowlistedProgress.has(key) && !seen.has(key)) seen.set(key,raw);
      return raw;
    },
    setItem(key,input){
      if(closed) return;
      const next=String(input);
      if(!allowlistedProgress.has(key)) {storage.setItem(scope(key), JSON.stringify({base:next,value:next}));return;}
      if(!valid(next)) throw new Error('Progress is too large or invalid.');
      const before=load(key), initial=seen.has(key)?seen.get(key):before.value;
      const rebased=initial===before.value?next:rebaseProgress(key,initial,before.value,next);
      save(key,{base:before.base,value:rebased});seen.set(key,rebased);onState('pending');queue();
    },
    removeItem(key){
      if(closed) return;
      if(!allowlistedProgress.has(key)){storage.removeItem(scope(key));return;}
      const before=load(key);
      save(key,{base:before.base,value:null});seen.set(key,null);onState('pending');queue();
    }
  };
  async function restore(signal) {
    const job=Symbol('progress pull');
    const release=()=>{
      if(pulling!==job)return;
      pulling=null;
      if(hydrated&&dirty().length)queue(200);
    };
    pulling=job;
    clearTimeout(timer);
    signal?.addEventListener('abort',release,{once:true});
    try {
      if(inFlight)await inFlight;
      if(closed||signal?.aborted||pulling!==job)return false;
      const data=await remote.read();
      if(closed||signal?.aborted||pulling!==job)return false;
      let changed=false;
      for(const key of PROGRESS_KEYS) {
        const a=load(key), cloud=valid(data[key])?data[key]:null;
        // A cleared record is represented in Firestore by the JSON literal 'null'.
        // A preference formerly saved only in this signed-in account's local
        // cache is promoted once when no cloud record exists. Do not import
        // another profile's or the anonymous browser's values.
        const upgrade=promoted.has(key)&&data[key]==null&&a.base===a.value&&valid(a.value);
        const v=upgrade?a.value:a.base===a.value?cloud:rebaseProgress(key,a.base,cloud,a.value);
        if(v!==a.value||cloud!==a.base)save(key,{base:cloud,value:v});
        changed ||= v!==a.value;
      }
      hydrated=true;onState(dirty().length?'pending':'synced');
      return changed;
    } finally {
      signal?.removeEventListener('abort',release);
      release();
    }
  }
  function offline() { if(closed)return;hydrated=true;onState('offline'); }
  async function flush() {
    if(closed||pulling)return false;
    if(inFlight){retry=true;return inFlight;}
    const keys=dirty();
    if(!keys.length)return true;
    clearTimeout(timer); onState('pending');
    inFlight=(async()=>{
      try{
        for(const key of keys){
          if(closed)return false;
          const a=load(key);
          if(a.base===a.value)continue;
          const cloud=await remote.update(key,raw=>rebaseProgress(key,a.base,valid(raw)?raw:null,a.value));
          if(closed)return false;
          const b=load(key);
          const v=b.value===a.value?cloud:rebaseProgress(key,a.value,cloud,b.value);
          save(key,{base:cloud,value:v});
        }
        onState(dirty().length?'pending':'synced');
        return true;
      }catch(error){if(!closed)onState('offline',error);return false;}
    })();
    try{return await inFlight;}
    finally{
      inFlight=null;
      if(retry){retry=false;queue();}
    }
  }
  function importSections(sections){
    for(const key of backupKeys){
      const next=sections[key];
      if(valid(next)){
        const current=load(key);
        local.setItem(key,mergeProgress(key,current.value,next));
      }
    }
  }
  return {local,restore,offline,flush,importSections,hasPending:()=>dirty().length>0,close:()=>{closed=true;clearTimeout(timer);}};
}
