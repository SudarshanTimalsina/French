import{test}from'node:test';import assert from'node:assert/strict';
import{PROFILE_PHOTO_KEY,MAX_INPUT_BYTES,MAX_PHOTO_CHARS,checkPhotoFile,validatePhotoRecord,photoRecord,readPhoto}from'./profile-photo.mjs';
import{makeProgressStore,exportProgress,parseBackup}from'./progress-store.mjs';
import{mergeProgress}from'./progress-merge.mjs';
const json=JSON.stringify;
const jpeg='data:image/jpeg;base64,AA==';
const local=()=>{const m=new Map();return{getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)}};
test('strictly rejects 1 MB and bigger, non-photos, invalid data URLs and oversize encoded thumbnails',()=>{
  const f={size:MAX_INPUT_BYTES-1,type:'image/png',name:'photo.png'};
  assert.doesNotThrow(()=>checkPhotoFile(f));assert.throws(()=>checkPhotoFile({...f,size:MAX_INPUT_BYTES}),/smaller than 1 MB/);
  assert.throws(()=>checkPhotoFile({...f,size:MAX_INPUT_BYTES+1}));assert.throws(()=>checkPhotoFile({...f,type:'image/svg+xml'}));
  assert.throws(()=>checkPhotoFile({...f,type:'text/plain'}));assert.throws(()=>checkPhotoFile({...f,size:0}));
  assert.equal(validatePhotoRecord({data:jpeg,updatedAt:1}),true);
  assert.equal(validatePhotoRecord({data:'https://example.com/avatar.jpg',updatedAt:1}),false);
  assert.equal(validatePhotoRecord({data:'data:image/svg+xml;base64,AAAA',updatedAt:1}),false);
  assert.equal(validatePhotoRecord({data:'data:image/jpeg;base64,'+'A'.repeat(MAX_PHOTO_CHARS),updatedAt:1}),false);
  assert.equal(validatePhotoRecord({data:null,updatedAt:1}),true);
});
test('private photo syncs, account isolation is maintained, and photo is omitted from portable backups',async()=>{
  const key='tcf-reading-v1',progress=json({q:{1:[2,1,42]}}),db={one:{[key]:progress},two:{}};
  const remote=uid=>({read:async()=>({...db[uid]}),update:async(k,f)=>db[uid][k]=f(db[uid][k]??null)});
  const storage=local(),a=makeProgressStore({storage,uid:'one',remote:remote('one')}),b=makeProgressStore({storage:local(),uid:'one',remote:remote('one')}),other=makeProgressStore({storage,uid:'two',remote:remote('two')});
  try{
    await a.restore();a.local.setItem(PROFILE_PHOTO_KEY,json(photoRecord(null,jpeg,10)));assert.equal(await a.flush(),true);
    await b.restore();await other.restore();assert.equal(readPhoto(b.local.getItem(PROFILE_PHOTO_KEY)).data,jpeg);
    assert.equal(readPhoto(other.local.getItem(PROFILE_PHOTO_KEY)).data,null);
    assert.equal(exportProgress(a.local).sections[PROFILE_PHOTO_KEY],undefined);
    assert.equal(parseBackup(json({format:'french-practice-progress',v:1,sections:{[PROFILE_PHOTO_KEY]:json(photoRecord(null,null,50)),[key]:progress}}))[PROFILE_PHOTO_KEY],undefined);
    a.importSections({[PROFILE_PHOTO_KEY]:json(photoRecord(null,null,60))});assert.equal(readPhoto(a.local.getItem(PROFILE_PHOTO_KEY)).data,jpeg);
    // Removal is a timestamped tombstone to prevent a stale device reviving the image.
    b.local.setItem(PROFILE_PHOTO_KEY,json(photoRecord(b.local.getItem(PROFILE_PHOTO_KEY),null,20)));await b.flush();
    assert.equal(readPhoto(db.one[PROFILE_PHOTO_KEY]).data,null);assert.equal(mergeProgress(PROFILE_PHOTO_KEY,db.one[PROFILE_PHOTO_KEY],json({data:jpeg,updatedAt:10})),db.one[PROFILE_PHOTO_KEY]);
    await a.restore();assert.equal(readPhoto(a.local.getItem(PROFILE_PHOTO_KEY)).data,null);
    assert.equal(db.one[key],progress);assert.deepEqual(Object.keys(db.two),[]);
  }finally{a.close();b.close();other.close();}
});
