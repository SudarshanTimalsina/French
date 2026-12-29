// A small, private, account-scoped avatar. The original image is never uploaded.
export const PROFILE_PHOTO_KEY='french-profile-photo-v1';
export const MAX_INPUT_BYTES=1_000_000; // strictly below one decimal MB
export const MAX_PHOTO_CHARS=65_000; // well below the existing Firestore section limit
const ACCEPTED_TYPES=new Set(['image/jpeg','image/jpg','image/png','image/webp','image/heic','image/heif']);
export function validatePhotoRecord(value){
  if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).length!==2||
     !Number.isSafeInteger(value.updatedAt)||value.updatedAt<0)return false;
  return value.data===null||(typeof value.data==='string'&&value.data.length<=MAX_PHOTO_CHARS&&
    /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(value.data));
}
export function readPhoto(raw){
  try{const value=JSON.parse(raw);if(validatePhotoRecord(value))return {data:value.data,updatedAt:value.updatedAt};}catch{}
  return {data:null,updatedAt:0};
}
export function checkPhotoFile(file){
  if(!file||!Number.isFinite(file.size)||file.size<=0)throw Error('Choose a photo first.');
  if(file.size>=MAX_INPUT_BYTES)throw Error('Choose a picture smaller than 1 MB.');
  if(!(ACCEPTED_TYPES.has(file.type?.toLowerCase())||(!file.type&&/\.(?:jpe?g|png|webp|heic|heif)$/i.test(file.name))))throw Error('Choose a JPG, PNG, WebP or HEIC image.');
}
export function photoRecord(previous,data,now=Date.now()){
  const result={data,updatedAt:Math.max(now,readPhoto(previous).updatedAt+1)};
  if(!validatePhotoRecord(result))throw Error('This photo could not be saved.');
  return result;
}
export async function resizePhoto(file,doc=document){
  checkPhotoFile(file);
  const url=URL.createObjectURL(file),image=new Image();
  try{
    await new Promise((resolve,reject)=>{
      image.onload=resolve;image.onerror=()=>reject(Error('This image could not be opened. Try JPG, PNG or WebP.'));image.src=url;
    });
    const w=image.naturalWidth,h=image.naturalHeight;
    if(!w||!h||w*h>40_000_000)throw Error('This picture is too large to process. Choose a smaller image.');
    const side=Math.min(w,h),x=(w-side)/2,y=(h-side)/2;
    // Re-encode pixels only. Metadata and the original upload are discarded.
    for(const dimension of [256,192,128]){
      const canvas=doc.createElement('canvas');canvas.width=dimension;canvas.height=dimension;
      const ctx=canvas.getContext('2d');if(!ctx)throw Error('Image processing is not available in this browser.');
      ctx.fillStyle='#fff';ctx.fillRect(0,0,dimension,dimension);
      ctx.drawImage(image,x,y,side,side,0,0,dimension,dimension);
      for(const quality of [.86,.72,.55]){
        const data=canvas.toDataURL('image/jpeg',quality);
        if(validatePhotoRecord({data,updatedAt:1}))return data;
      }
    }
    throw Error('This image could not be compressed. Choose a smaller picture.');
  }finally{URL.revokeObjectURL(url);}
}
export function renderProfilePhoto({store,avatars,initials,document:doc=document}){
  const section=doc.createElement('section');section.className='account-photo-section';
  const title=doc.createElement('h3');title.textContent='Profile picture';
  const guide=doc.createElement('p');guide.className='account-sync-description';guide.textContent='JPG, PNG, WebP or HEIC, smaller than 1 MB. Shown only in your signed-in account.';
  const input=doc.createElement('input');input.type='file';input.hidden=true;input.accept='image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif';
  const buttons=doc.createElement('div');buttons.className='account-photo-actions';
  const upload=doc.createElement('button');upload.type='button';upload.textContent='Upload picture';upload.onclick=()=>input.click();
  const remove=doc.createElement('button');remove.type='button';remove.textContent='Remove picture';remove.hidden=true;
  const status=doc.createElement('p');status.className='account-photo-status';status.setAttribute('role','status');
  buttons.append(upload,remove);section.append(title,guide,input,buttons,status);
  let busy=false;
  function paint(){
    const {data}=readPhoto(store.local.getItem(PROFILE_PHOTO_KEY));
    for(const avatar of avatars){
      if(!data){avatar.textContent=initials;continue;}
      const old=avatar.querySelector('img');
      if(old&&old.getAttribute('src')===data)continue;
      const img=doc.createElement('img');img.alt='';img.src=data;img.decoding='async';img.draggable=false;
      img.onerror=()=>{if(img.parentNode===avatar)avatar.textContent=initials;};
      avatar.replaceChildren(img);
    }
    upload.textContent=data?'Change picture':'Upload picture';remove.hidden=!data;
  }
  function setBusy(value){busy=value;upload.disabled=value;remove.disabled=value;input.disabled=value;}
  async function save(data){
    const next=photoRecord(store.local.getItem(PROFILE_PHOTO_KEY),data);
    store.local.setItem(PROFILE_PHOTO_KEY,JSON.stringify(next));paint();
    status.textContent=data?'Saving picture…':'Removing picture…';
    const saved=await store.flush();
    status.textContent=saved&&!store.hasPending()?(data?'Picture saved to your account.':'Picture removed.'):'Saved on this device. Cloud sync will retry when online.';
  }
  input.onchange=async()=>{
    const file=input.files?.[0];if(!file||busy)return;
    setBusy(true);status.textContent='Preparing picture…';
    try{await save(await resizePhoto(file,doc));}
    catch(error){status.textContent=error?.message||'Unable to save this picture.';}
    finally{input.value='';setBusy(false);paint();}
  };
  remove.onclick=async()=>{if(busy)return;setBusy(true);try{await save(null);}catch(error){status.textContent=error?.message||'Unable to remove this picture.';}finally{setBusy(false);paint();}};
  doc.addEventListener('french-photo-restored',paint);
  paint();
  return section;
}
