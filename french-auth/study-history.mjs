// Private, on-demand history records stored separately from progress documents.
// No recordings, keystroke logs or background time-on-site analytics are collected.
export const HISTORY_PREFIX='history-v1-';
export const HISTORY_UPPER='history-v1.';
export const HISTORY_KINDS=Object.freeze(['writing','speaking','grammar','test','study']);
const KINDS=new Set(HISTORY_KINDS), MAX_CHARS=150000;
const FIELDS={
  writing:['title','mode','task','promptId','prompt','response','wordCount','durationSec','finishReason','answers','legacy'],
  speaking:['title','mode','task','promptId','prompt','durationSec','confidence','notes','finishReason','legacy'],
  grammar:['title','mode','topic','tense','verb','prompt','answer','expected','correct','category','durationSec','selfAssessed','attempted','correctCount','weakVerbs','details','items'],
  test:['title','skill','mode','level','questionNumbers','questions','correctCount','incorrectCount','blankCount','total','durationSec','scorePoints','keyVersion','finishReason'],
  study:['title','course','day','task','taskTitle','resourceType','status','legacy']
};
const SAFE=/^[a-z][a-z0-9-]{0,63}$/;
const parse=v=>{try{return JSON.parse(v);}catch{return null;}};
const timestamp=v=>Number.isSafeInteger(v)&&v>0;
const object=v=>v&&typeof v==='object'&&!Array.isArray(v);
const nestedFields=new Set(['task','promptId','prompt','response','wordCount','id','test','position','level','correct','selected','verb','tense','title','topic','category','answer','expected','attempted','correctCount','durationSec','selfAssessed','count','points','status','question','name','misses','score','ok','n','wrong','total']);
function safeValue(v,depth=0){
  if(depth>5)throw Error('History entry is too complex.');
  if(v===null||typeof v==='boolean'||(typeof v==='number'&&Number.isFinite(v)))return v;
  if(typeof v==='string'){if(v.length>50000)throw Error('History text is too long. Your original practice remains saved.');return v;}
  if(Array.isArray(v)){if(v.length>1600)throw Error('History entry has too many items.');return v.map(x=>safeValue(x,depth+1));}
  if(object(v)){const out={};for(const k of Object.keys(v))if(nestedFields.has(k))out[k]=safeValue(v[k],depth+1);return out;}
  return null;
}
export function cleanPayload(kind,payload){
  if(!KINDS.has(kind)||!object(payload))throw Error('Unsupported study history entry.');
  const out={};
  for(const k of FIELDS[kind])if(Object.hasOwn(payload,k))out[k]=safeValue(payload[k]);
  if(typeof out.title!=='string'||!out.title.trim())out.title=kind==='test'?'Practice session':'Study activity';
  if(kind==='speaking'){delete out.response;delete out.transcript;delete out.audio;}
  return out;
}
function hashId(value){
  // Stable unsigned 64-bit FNV-1a for deduplication, not a security credential.
  let h=14695981039346656037n;
  for(const c of new TextEncoder().encode(value))h=BigInt.asUintN(64,(h^BigInt(c))*1099511628211n);
  return h.toString(16).padStart(16,'0');
}
function randomId(){return Array.from(crypto.getRandomValues(new Uint8Array(8)),n=>n.toString(16).padStart(2,'0')).join('');}
export function historyRange(kind){
  if(!KINDS.has(kind))throw Error('Invalid history category');
  const prefix=HISTORY_PREFIX+kind+'-';return {prefix,upper:prefix.slice(0,-1)+'.'};
}
export function historyKey(kind,at,id){
  const {prefix}=historyRange(kind);
  // For an idempotent session, the caller includes a persisted 13-digit
  // start/end timestamp in its id. The logical record date remains `at`.
  const stable=typeof id==='string'&&id.length>0;
  const match=stable?id.match(/\d{13}/):null;
  const anchor=match?Number(match[0]):at;
  const key=prefix+String(anchor).padStart(13,'0')+'-'+(stable?hashId(id):randomId());
  if(!SAFE.test(key))throw Error('Invalid history record identifier.');
  return key;
}
function validRecord(record,key){
  if(!object(record)||record.id!==key||!KINDS.has(record.kind)||!timestamp(record.at)||!SAFE.test(key)||!key.startsWith(historyRange(record.kind).prefix))return null;
  if(record.deleted===true)return {v:1,id:key,kind:record.kind,at:record.at,deleted:true,deletedAt:timestamp(record.deletedAt)?record.deletedAt:record.at};
  if(!object(record.payload))return null;
  try{
    const out={v:1,id:key,kind:record.kind,at:record.at,payload:cleanPayload(record.kind,record.payload)};
    if(typeof record.note==='string' && record.note.length<=4000 && timestamp(record.noteAt)){out.note=record.note;out.noteAt=record.noteAt;if(['needs-work','getting-there','confident',''].includes(record.selfRating))out.selfRating=record.selfRating;}
    return new TextEncoder().encode(JSON.stringify(out)).byteLength<=MAX_CHARS?out:null;
  }catch{return null;}
}
export function mergeHistoryRecord(key,previous,next,action){
  const incoming=validRecord(next,key);if(!incoming)throw Error('Invalid history record.');
  const old=validRecord(parse(previous),key);
  if(!old)return JSON.stringify(incoming);
  if(old.deleted)return previous; // a stale tab cannot resurrect a removed response
  if(action==='delete'&&incoming.deleted)return JSON.stringify(incoming);
  if(action==='note'&&!incoming.deleted&&incoming.noteAt>(old.noteAt||0))return JSON.stringify({...old,note:incoming.note,noteAt:incoming.noteAt,...(incoming.selfRating!==undefined?{selfRating:incoming.selfRating}:{})});
  return previous; // completed submission payload is immutable
}
export function createStudyHistory({storage,uid,remote,onState=()=>{},now=()=>Date.now()}){
  if(!/^[A-Za-z0-9_-]{1,128}$/.test(uid))throw Error('Invalid account.');
  const localPrefix='french:studyhistory:v1:'+uid+':';
  let closed=false,inFlight=null,timer=null,retry=false;
  const pendingKeys=()=>{const keys=[];for(let i=0;i<storage.length;i++){const k=storage.key(i);if(k?.startsWith(localPrefix))keys.push(k);}return keys;};
  const pending=()=>pendingKeys().length>0;
  function state(value){try{onState(value);}catch{}}
  function schedule(){if(closed)return;if(inFlight){retry=true;return;}clearTimeout(timer);timer=setTimeout(()=>void flush(),400);}
  function enqueue(record,action){
    if(closed)throw Error('Account session ended.');
    const checked=validRecord(record,record.id);if(!checked)throw Error('This history entry is too large or invalid; existing practice is unchanged.');
    const key=localPrefix+record.id, queued=parse(storage.getItem(key));
    if(queued?.record?.deleted)return record.id;
    if(action==='create'&&queued)return record.id;
    storage.setItem(key,JSON.stringify({record:checked,action}));state('pending');schedule();return record.id;
  }
  function record(kind,payload,options={}){
    try{
      const at=timestamp(options.at)?options.at:now(),id=historyKey(kind,at,options.id);
      return enqueue({v:1,id,kind,at,payload:cleanPayload(kind,payload)},'create');
    }catch(err){state('error');return null;}
  }
  async function flush(){
    if(closed)return false;
    if(inFlight){retry=true;return inFlight;}
    clearTimeout(timer);
    inFlight=(async()=>{
      try{
        for(const localKey of pendingKeys()){
          if(closed)return false;
          const raw=storage.getItem(localKey),op=parse(raw),key=localKey.slice(localPrefix.length);
          if(!op||!validRecord(op.record,key))continue; // never discard an unreadable local entry
          await remote.update(key,old=>mergeHistoryRecord(key,old,op.record,op.action));
          if(storage.getItem(localKey)===raw)storage.removeItem(localKey);
        }
        state(pending()?'pending':'synced');return !pending();
      }catch{state('offline');return false;}
    })();
    try{return await inFlight;}finally{inFlight=null;if(retry){retry=false;if(pending()&&!closed)schedule();}}
  }
  async function list(kind,{cursor=null,limit=25}={}){
    if(!KINDS.has(kind))throw Error('Invalid history category.');
    const page=await remote.historyPage(kind,cursor,Math.max(1,Math.min(50,limit)));
    const rows=new Map();
    for(const item of page.items){const r=validRecord(parse(item.value),item.id);if(r&&!r.deleted)rows.set(r.id,r);}
    // Unsynced records remain available on this device, including removal/notes.
    for(const sk of pendingKeys()){
      const key=sk.slice(localPrefix.length),op=parse(storage.getItem(sk)),r=validRecord(op?.record,key);
      if(!r||r.kind!==kind)continue;
      if(r.deleted)rows.delete(key);else if(!cursor||rows.has(key))rows.set(key,r);
    }
    return {entries:[...rows.values()].sort((a,b)=>b.at-a.at||b.id.localeCompare(a.id)),cursor:page.cursor};
  }
  // Offline review of pending data alone; cloud history is not copied wholesale
  // into each tab. This keeps Firebase reads and browser storage bounded.
  function localEntries(kind){
    return pendingKeys().map(key=>validRecord(parse(storage.getItem(key))?.record,key.slice(localPrefix.length)))
      .filter(r=>r&&r.kind===kind&&!r.deleted).sort((a,b)=>b.at-a.at);
  }
  function note(record,text,selfRating){
    if(typeof text!=='string'||text.length>4000)throw Error('Notes must be 4,000 characters or fewer.');
    return enqueue({...record,note:text,noteAt:Math.max(now(),(record.noteAt||0)+1),...(record.kind==='speaking'&&['needs-work','getting-there','confident',''].includes(selfRating)?{selfRating}:{})},'note');
  }
  function remove(record){return enqueue({v:1,id:record.id,kind:record.kind,at:record.at,deleted:true,deletedAt:now()},'delete');}
  function close(){closed=true;clearTimeout(timer);}
  return {record,list,localEntries,note,remove,flush,hasPending:pending,close};
}
