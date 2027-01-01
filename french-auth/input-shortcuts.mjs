// Validated account preference for untimed comprehension practice only.
export const INPUT_SHORTCUTS_KEY='french-input-shortcuts-v1';
export const SHORTCUT_ACTIONS=Object.freeze(['a','b','c','d','next']);
const defaults=Object.freeze({
  a:Object.freeze(['key:1','key:a']), b:Object.freeze(['key:2','key:b']),
  c:Object.freeze(['key:3','key:c']), d:Object.freeze(['key:4','key:d']),
  next:Object.freeze(['key:enter','key:arrowright'])
});
const namedKeys=new Set(['enter','space','arrowup','arrowdown','arrowleft','arrowright','home','end','pageup','pagedown','insert','delete','backspace',
  ...Array.from({length:12},(_,i)=>'f'+(i+1))]);
const mouseNames={1:'Middle mouse',2:'Right mouse',3:'Mouse Back',4:'Mouse Forward'};
function validToken(token){
  if(typeof token!=='string'||token.length>24)return false;
  if(/^mouse:[1-4]$/.test(token))return true;
  if(!token.startsWith('key:'))return false;
  const key=token.slice(4);
  return namedKeys.has(key)||(/^[^\s\p{C}]$/u.test(key)&&key===key.toLowerCase());
}
export function keyToken(e){
  if(e.isComposing||e.ctrlKey||e.altKey||e.metaKey||typeof e.key!=='string')return null;
  const token='key:'+(e.key===' '?'space':e.key.toLowerCase());
  return validToken(token)?token:null;
}
export function mouseToken(e){
  return Number.isInteger(e.button)&&e.button>=1&&e.button<=4?'mouse:'+e.button:null;
}
export function defaultShortcuts(){
  return {enabled:true,bindings:Object.fromEntries(SHORTCUT_ACTIONS.map(action=>[action,[...defaults[action]]])),updatedAt:0};
}
export function validateShortcuts(value){
  if(!value||typeof value!=='object'||Array.isArray(value)||typeof value.enabled!=='boolean'||
     !Number.isSafeInteger(value.updatedAt)||value.updatedAt<0||!value.bindings||typeof value.bindings!=='object'||Array.isArray(value.bindings)||
     Object.keys(value.bindings).length!==SHORTCUT_ACTIONS.length)return null;
  const used=new Set(),bindings={};
  for(const action of SHORTCUT_ACTIONS){
    const keys=value.bindings[action];
    if(!Array.isArray(keys)||!keys.length||keys.length>2||
       (keys.length===2&&!defaults[action].every((token,i)=>token===keys[i])))return null;
    for(const token of keys){
      if(!validToken(token)||used.has(token))return null;
      used.add(token);
    }
    bindings[action]=[...keys];
  }
  return {enabled:value.enabled,bindings,updatedAt:value.updatedAt};
}
export function readShortcuts(raw){
  try{return validateShortcuts(JSON.parse(raw))||defaultShortcuts();}catch{return defaultShortcuts();}
}
function get(storage){try{return readShortcuts(storage.getItem(INPUT_SHORTCUTS_KEY));}catch{return defaultShortcuts();}}
export function saveShortcuts(storage,value,now=Date.now()){
  const old=get(storage),next=validateShortcuts({...value,updatedAt:Math.max(now,old.updatedAt+1)});
  if(!next)throw new Error('Invalid or duplicate shortcut.');
  storage.setItem(INPUT_SHORTCUTS_KEY,JSON.stringify(next));
  return next;
}
export function actionFor(pref,token){
  if(!pref.enabled||!token)return null;
  return SHORTCUT_ACTIONS.find(action=>pref.bindings[action].includes(token))||null;
}
export function tokenLabel(token){
  if(token.startsWith('mouse:'))return mouseNames[token.slice(6)];
  const key=token.slice(4);
  return ({arrowright:'→',arrowleft:'←',arrowup:'↑',arrowdown:'↓',enter:'Enter',space:'Space',pageup:'Page Up',pagedown:'Page Down',backspace:'Backspace'})[key]??(key.length===1?key.toUpperCase():key[0].toUpperCase()+key.slice(1));
}
const labelKeys=keys=>keys.map(tokenLabel).join(' / ');
const actionLabel=action=>action==='next'?'Next / Finish':action.toUpperCase();
const targetElement=e=>e.target?.nodeType===1?e.target:e.target?.parentElement;
const editable=t=>t?.closest?.('input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"], [role="combobox"]');
function usable(e,doc){
  if(e.defaultPrevented||doc.querySelector('dialog[open], [role="dialog"][aria-modal="true"]'))return false;
  const t=targetElement(e);
  if(editable(t)||t?.closest?.('a, header, nav, .site-sidebar, .account-drawer, summary, audio, video'))return false;
  return true;
}
function consume(e){e.preventDefault();e.stopImmediatePropagation();}
export function installPracticeShortcuts({storage,active,onAction,listening=false,document:doc=document}){
  const available=e=>active()&&usable(e,doc);
  const action=(e,token)=>{
    if(!available(e))return null;
    const pref=get(storage);
    if(!pref.enabled)return null;
    return actionFor(pref,token)||(token==='key:arrowleft'?'previous':listening&&token==='key:space'?'audio':null);
  };
  // Enter/Space on focused controls like Flag, a question number, or the audio
  // button retain normal native keyboard activation. Avoid a second click.
  const nativeActivation=(e,token)=>{
    const button=targetElement(e)?.closest?.('button');
    return button&&(token==='key:enter'||token==='key:space')&&
      !button.matches('.choice,[data-practice-next],[data-practice-previous]');
  };
  const key=e=>{
    const token=keyToken(e),which=action(e,token);
    if(!which||nativeActivation(e,token))return;
    consume(e);
    if(!e.repeat)onAction(which);
  };
  const down=e=>{if(action(e,mouseToken(e)))e.preventDefault();};
  let lastRight=0;
  const aux=e=>{
    const token=mouseToken(e),which=action(e,token);
    if(!which)return;
    consume(e);
    if(token==='mouse:2')lastRight=Date.now();
    onAction(which);
  };
  const menu=e=>{if(action(e,'mouse:2')||(Date.now()-lastRight<500&&active()&&usable(e,doc)))e.preventDefault();};
  doc.addEventListener('keydown',key,true);
  doc.addEventListener('mousedown',down,true);
  doc.addEventListener('auxclick',aux,true);
  doc.addEventListener('contextmenu',menu,true);
  return ()=>{doc.removeEventListener('keydown',key,true);doc.removeEventListener('mousedown',down,true);doc.removeEventListener('auxclick',aux,true);doc.removeEventListener('contextmenu',menu,true);};
}
export function shortcutHint(storage){
  const pref=get(storage);
  if(!pref.enabled)return 'Practice shortcuts off · Change in Account → Practice controls';
  return SHORTCUT_ACTIONS.map(action=>actionLabel(action)+': '+labelKeys(pref.bindings[action])).join(' · ')+' · Edit in Account';
}
export function renderShortcutSettings({store,document:doc=document}){
  const section=doc.createElement('details');section.className='account-shortcut-section';
  const summary=doc.createElement('summary');summary.textContent='Practice controls';
  const description=doc.createElement('p');description.className='account-sync-description';
  description.textContent='Reading and listening practice only. Timed exams are unchanged. Click a binding, then press a key or a middle, right or side mouse button. Browser/OS-reserved buttons may not be detectable.';
  const enabled=doc.createElement('input');enabled.type='checkbox';enabled.id='practice-shortcuts-enabled';
  const enabledLabel=doc.createElement('label');enabledLabel.className='shortcut-enabled';enabledLabel.append(enabled,' Enable practice shortcuts');
  const grid=doc.createElement('div');grid.className='shortcut-grid';
  const status=doc.createElement('p');status.className='shortcut-status';status.setAttribute('role','status');status.textContent='Saved with your account.';
  const reset=doc.createElement('button');reset.type='button';reset.className='shortcut-reset';reset.textContent='Reset all to defaults';
  const cancel=doc.createElement('button');cancel.type='button';cancel.className='shortcut-reset';cancel.textContent='Cancel selection';cancel.hidden=true;
  const controls={};let capturing=null,serial=0,lastRight=0;
  function paint(){
    const pref=get(store.local);enabled.checked=pref.enabled;
    for(const action of SHORTCUT_ACTIONS){
      const button=controls[action];button.textContent=capturing===action?'Press a key / mouse…':labelKeys(pref.bindings[action]);
      button.setAttribute('aria-label','Change '+actionLabel(action)+' shortcut; '+labelKeys(pref.bindings[action]));
      button.setAttribute('aria-pressed',String(capturing===action));
    }
    cancel.hidden=!capturing;
  }
  function stop(message){
    capturing=null;paint();if(message)status.textContent=message;
  }
  function changed(){
    doc.dispatchEvent(new Event('french-shortcuts-changed'));
  }
  async function save(pref){
    const seq=++serial;
    try{
      saveShortcuts(store.local,pref);stop();changed();status.textContent='Saving controls…';
      const ok=await store.flush();
      if(seq===serial&&!capturing)status.textContent=ok?'Controls saved to your account.':'Saved on this device; account sync will retry.';
    }catch{
      stop('Could not save controls. Please try again.');
    }
  }
  function capture(token){
    if(!capturing)return;
    if(!token){status.textContent='Choose a single supported key or mouse button. Escape cancels.';return;}
    const pref=get(store.local),conflict=SHORTCUT_ACTIONS.find(action=>action!==capturing&&pref.bindings[action].includes(token));
    if(conflict){status.textContent=tokenLabel(token)+' is already assigned to '+actionLabel(conflict)+'. Choose another control.';return;}
    pref.bindings[capturing]=[token];void save(pref);
  }
  for(const action of SHORTCUT_ACTIONS){
    const label=doc.createElement('span');label.textContent=actionLabel(action);
    const button=doc.createElement('button');button.type='button';button.className='shortcut-binding';controls[action]=button;
    button.onclick=()=>{capturing=action;serial++;paint();status.textContent='Press the new control for '+actionLabel(action)+'. Escape cancels.';};
    grid.append(label,button);
  }
  enabled.onchange=()=>{const pref=get(store.local);pref.enabled=enabled.checked;void save(pref);};
  reset.onclick=()=>void save(defaultShortcuts());
  cancel.onclick=()=>stop('Selection cancelled.');
  const inCapture=()=>capturing&&section.open&&section.closest('dialog')?.open;
  doc.addEventListener('keydown',e=>{
    if(!inCapture())return;
    // Preserve tab navigation through the settings drawer rather than trapping it.
    if(e.key==='Tab'){stop('Selection cancelled.');return;}
    consume(e);
    if(e.repeat)return;
    if(e.key==='Escape'){stop('Selection cancelled.');return;}
    capture(keyToken(e));
  },true);
  doc.addEventListener('mousedown',e=>{if(inCapture()&&mouseToken(e))e.preventDefault();},true);
  doc.addEventListener('auxclick',e=>{
    if(!inCapture()||!mouseToken(e))return;
    consume(e);if(e.button===2)lastRight=Date.now();capture(mouseToken(e));
  },true);
  doc.addEventListener('contextmenu',e=>{if(inCapture()||(Date.now()-lastRight<500&&section.closest('dialog')?.open))e.preventDefault();},true);
  section.addEventListener('toggle',()=>{if(!section.open&&capturing)stop();});
  // The account dialog owns focus; cancel an unfinished capture upon closing it.
  doc.addEventListener('close',e=>{if(e.target===section.closest('dialog')&&capturing)stop();},true);
  doc.addEventListener('french-shortcuts-restored',()=>{stop('Saved with your account.');changed();});
  section.append(summary,description,enabledLabel,grid,cancel,reset,status);paint();
  return section;
}
