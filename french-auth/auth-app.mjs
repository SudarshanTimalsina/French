import config from './firebase-public-config.mjs';
import { makeProgressStore, exportProgress, parseBackup } from './progress-store.mjs?v=flags-1';

const VERSION = '13.5.1';
const sdk = 'https://www.gstatic.com/firebasejs/'+VERSION+'/firebase-';
const login = document.body.hasAttribute('data-french-login');
const title = document.getElementById('login-state');
const gate = document.getElementById('account-gate');
const loginButton = document.getElementById('google-sign-in');
const pages=new Set(['index.html','Learn_French.html','Practice_Grammar.html','TCF_Reading.html',
    'TCF_Listening.html','TCF_Writing.html','TCF_Speaking.html','tcf.html','TCF_Exam_Lab.html',
    'Conj.html','daily.html','Passe.html','shadow.html','Help.html']);
const root=new URL('.',import.meta.url);
const safeReturn=raw=>{
  try{
    const u=new URL(raw||'index.html',root);
    const file=u.pathname.slice(root.pathname.length)||'index.html';
    return u.origin===root.origin && u.pathname.startsWith(root.pathname) && pages.has(file) ? u : new URL('index.html',root);
  }catch{return new URL('index.html',root);}
};
function signInPage(){
  const next = safeReturn(location.href);
  const u=new URL('login.html',root);
  u.searchParams.set('next',next.pathname+next.search+next.hash);
  location.replace(u);
}
const timer=(ms)=>new Promise((_,reject)=>setTimeout(()=>reject(new Error('Timed out')),ms));
function setGate(text, action){
  if(!gate)return;
  const p=document.createElement('p');p.textContent=text;
  gate.replaceChildren(p);
  if(action){const b=document.createElement('button');b.type='button';b.textContent='Try again';b.onclick=action;gate.append(b);}
}
function errorMessage(error){
  switch(error?.code){
    case 'auth/popup-blocked':return 'Your browser blocked the sign-in window. Allow pop-ups for this site, then try again.';
    case 'auth/popup-closed-by-user':return 'The Google sign-in window was closed. Try again when you’re ready.';
    case 'auth/unauthorized-domain':return 'Google sign-in isn’t enabled for this site address yet.';
    case 'auth/operation-not-allowed':return 'Google sign-in hasn’t been enabled for this app yet.';
    default:return 'Couldn’t sign in. Check your connection and try again.';
  }
}
const sectionMessages={
  pending:'Saving progress…',
  synced:'Progress synced',
  offline:'Cloud sync unavailable. New progress is saved in this browser and will retry when you reconnect.'
};
let current=null, unlocked=false, authSignOut=null, active=false, syncNote=null, syncReload=null;
function syncState(status){if(syncNote)syncNote.textContent=sectionMessages[status];}
const isDashboard=()=>location.pathname===root.pathname || location.pathname.endsWith('/index.html');
async function restoreWithTimeout(store){
  const abort=new AbortController();
  const deadline=setTimeout(()=>abort.abort(),8500);
  try{
    return await Promise.race([store.restore(abort.signal),
      new Promise((_,reject)=>abort.signal.addEventListener('abort',()=>reject(new Error('Sync timed out')),{once:true}))]);
  } finally {clearTimeout(deadline);}
}
async function exchangeScripts() {
  const scripts=[...document.querySelectorAll('script[type="application/x-french-lesson"]')];
  for(const old of scripts){
    const fresh=document.createElement('script');
    if(old.src){
      const pending=new Promise((ok,fail)=>{fresh.onload=ok;fresh.onerror=fail;});
      fresh.async=false;fresh.src=old.src;old.replaceWith(fresh);await pending;
    }else{fresh.textContent=old.textContent;old.replaceWith(fresh);}
  }
  // The original Listening and Reading pages also register a load callback
  // to update from their optional worked-examples script.
}
async function forceSync() { if(current) await current.flush(); }
function renderAccount(user, store, synced) {
  if(window.top!==window && !isDashboard())return;
  const shell=document.createElement('dialog');shell.className='account-drawer';
  shell.id='your-account';shell.setAttribute('aria-labelledby','account-drawer-title');
  const heading=document.createElement('div');heading.className='account-drawer-header';
  const title=document.createElement('h2');title.id='account-drawer-title';title.textContent='Your account';
  const close=document.createElement('button');close.type='button';close.className='account-close';close.setAttribute('aria-label','Close account');close.textContent='×';
  close.onclick=()=>shell.close();heading.append(title,close);
  const display=(user.displayName||'French learner').trim()||'French learner';
  const initials=display.split(/\s+/).filter(Boolean).slice(0,2).map(s=>Array.from(s)[0]).join('').toUpperCase();
  const avatar=document.createElement('span');avatar.className='account-avatar';avatar.textContent=initials;avatar.setAttribute('aria-hidden','true');
  const profile=document.createElement('div');profile.className='account-profile';
  const info=document.createElement('div');info.className='account-profile-info';
  const name=document.createElement('strong');name.textContent=display;
  const email=document.createElement('span');email.textContent=user.email||'Google account';
  info.append(name,email);profile.append(avatar,info);
  const syncSection=document.createElement('section');syncSection.className='account-sync-section';
  const syncHeading=document.createElement('h3');syncHeading.textContent='Study progress';
  syncNote=document.createElement('p');syncNote.className='account-note';syncNote.setAttribute('aria-live','polite');syncState(synced?'synced':'offline');
  const syncDescription=document.createElement('p');syncDescription.className='account-sync-description';syncDescription.textContent='Keep learning across devices with this Google account.';
  syncSection.append(syncHeading,syncNote,syncDescription);
  const actions=document.createElement('div');actions.className='account-drawer-actions';
  const signOut=document.createElement('button');signOut.type='button';signOut.textContent='Sign out';
  signOut.onclick=async()=>{
    signOut.disabled=true;
    const saved=await Promise.race([store.flush(),timer(4500)]).catch(()=>false);
    if(!saved && store.hasPending() && !confirm('Some progress is still saved only in this browser. Sign out anyway?')){
      signOut.disabled=false;return;
    }
    try{await authSignOut();}catch{signOut.disabled=false;syncNote.textContent='Couldn’t sign out. Try again.';}
  };
  signOut.className='account-signout';
  syncReload=document.createElement('button');
  syncReload.type='button';syncReload.textContent='Reload to show synced progress';syncReload.hidden=true;
  syncReload.onclick=()=>location.reload();
  actions.append(syncReload);
  if(isDashboard()){
    const heading=document.querySelector('h1');
    const name=(user.displayName||'').trim().split(/\s+/)[0].slice(0,48);
    if(heading && name)heading.textContent='Bonjour, '+name+' !';
    const mode=document.getElementById('device-progress');if(mode)mode.textContent='Your account';
    const backupHeading=document.createElement('h3');backupHeading.textContent='Progress backup';actions.append(backupHeading);
    const native=window.localStorage;
    const backup=exportProgress(native).sections;
    const restore=document.createElement('button');restore.type='button';restore.textContent='Import progress backup';
    const field=document.createElement('input');field.hidden=true;field.type='file';field.accept='.json,application/json';
    async function apply(values){
      try{
        store.importSections(values);
        await Promise.race([store.flush(),timer(5000)]).catch(()=>false);
        location.reload();
      }catch{syncNote.textContent='Couldn’t import your progress. Check your available browser storage.';}
    }
    field.onchange=async()=>{
      const file=field.files[0];if(!file)return;
      if(file.size>6e6){syncNote.textContent='This backup is too large.';return;}
      try{const data=parseBackup(await file.text());if(confirm('Merge this progress backup into your signed-in account?'))await apply(data);}
      catch(e){syncNote.textContent=e.message;}
      field.value='';
    };
    restore.onclick=()=>field.click();
    const exportButton=document.createElement('button');exportButton.type='button';exportButton.textContent='Download progress backup';
    exportButton.onclick=()=>{
      const data=exportProgress(store.local);
      const url=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:'application/json'}));
      const a=document.createElement('a');a.href=url;a.download='French-Practice-progress.json';a.click();
      setTimeout(()=>URL.revokeObjectURL(url),30000);
    };
    if(Object.keys(backup).length){
      const importLegacy=document.createElement('button');importLegacy.type='button';importLegacy.textContent='Import progress from this browser';
      importLegacy.onclick=async()=>{if(confirm('Merge existing progress from before sign-in into this Google account?'))await apply(backup);};
      actions.append(importLegacy);
    }
    actions.append(restore,field,exportButton);
  }
  if(!isDashboard()){
    const go=document.createElement('a');go.className='account-settings-link';go.href='index.html?account=1';go.textContent='Manage progress backups on your dashboard';actions.append(go);
  }
  const help=document.createElement('a');help.className='account-settings-link';help.href='Help.html';help.textContent='Help & privacy';
  const lower=document.createElement('div');lower.className='account-drawer-footer';lower.append(help,signOut);
  shell.append(heading,profile,syncSection,actions,lower);
  document.body.append(shell);
  const trigger=document.createElement('button');trigger.type='button';trigger.className='account-trigger';
  trigger.setAttribute('aria-label','Open your account');trigger.setAttribute('aria-haspopup','dialog');trigger.setAttribute('aria-controls','your-account');
  const mini=document.createElement('span');mini.className='account-trigger-avatar';mini.setAttribute('aria-hidden','true');mini.textContent=initials;
  const label=document.createElement('span');label.textContent='Account';
  trigger.append(mini,label);
  const header=document.querySelector('.site-header__inner');
  if(header)header.append(trigger);else{trigger.classList.add('account-trigger-fallback');const spot=document.querySelector('main');if(spot)spot.prepend(trigger);else document.body.prepend(trigger);}
  trigger.onclick=()=>{if(!shell.open)shell.showModal();};
  shell.addEventListener('click',e=>{if(e.target===shell){const rect=shell.getBoundingClientRect();if(e.clientX<rect.left||e.clientX>rect.right||e.clientY<rect.top||e.clientY>rect.bottom)shell.close();}});
  shell.addEventListener('close',()=>{if(trigger.isConnected)trigger.focus({preventScroll:true});});
  if(isDashboard()&&new URLSearchParams(location.search).get('account')==='1'){
    const url=new URL(location.href);url.searchParams.delete('account');history.replaceState(history.state,'',url);
    shell.showModal();
  }
}
async function init(){
  const [appSdk,authSdk,dbSdk]=await Promise.race([Promise.all([
    import(sdk+'app.js'),import(sdk+'auth.js'),import(sdk+'firestore.js')
  ]),timer(14000)]);
  const {initializeApp}=appSdk;
  const {getAuth,GoogleAuthProvider,onAuthStateChanged,signInWithPopup,signOut}=authSdk;
  const {getFirestore,collection,doc,getDocsFromServer,runTransaction,serverTimestamp}=dbSdk;
  const app=initializeApp(config), auth=getAuth(app);
  authSignOut=()=>signOut(auth);
  if(login){
    loginButton.addEventListener('click',async()=>{
      loginButton.disabled=true;title.textContent='Opening Google sign-in…';
      try{await signInWithPopup(auth,new GoogleAuthProvider());}
      catch(e){if(!auth.currentUser){title.textContent=errorMessage(e);loginButton.disabled=false;}}
    });
  }
  onAuthStateChanged(auth,async user=>{
    try{
      if(!user){
        current?.close();current=null;
        if(!login){signInPage();return;}
        title.textContent='';loginButton.disabled=false;return;
      }
      if(!user.emailVerified || !user.providerData.some(p=>p.providerId==='google.com')){
        await signOut(auth);
        if(login)title.textContent='Use a verified Google account.';
        return;
      }
      if(login){
        loginButton.disabled=true;
        title.textContent='Opening your dashboard…';
        location.replace(safeReturn(new URLSearchParams(location.search).get('next')));
        return;
      }
      if(active){
        if(current?.uid!==user.uid)location.reload();
        return;
      }
      active=true;
      const ref=collection(getFirestore(app),'users',user.uid,'progress');
      const remote={
        async read(){const data=Object.create(null);(await getDocsFromServer(ref)).forEach(x=>{data[x.id.replaceAll('_','.')]=x.data().value;});return data;},
        update(key,merge){
          const one=doc(ref,key.replaceAll('.','_'));
          return runTransaction(getFirestore(app),async transaction=>{
            const state=await transaction.get(one);
            const previous=state.exists()?state.data().value:null;
            const value=merge(previous);
            if(value!==previous && (value!==null||state.exists()))transaction.set(one,{v:1,updatedAt:serverTimestamp(),value:value??'null'});
            return value;
          });
        }
      };
      const store=makeProgressStore({storage:window.localStorage,uid:user.uid,remote,onState:syncState});
      store.uid=user.uid;
      current=store;
      let synced=true, reconnecting=false;
      try{await restoreWithTimeout(store);}
      catch{synced=false;store.offline();}
      async function reconnect(){
        if(current!==store||reconnecting)return;
        if(synced){await forceSync();return;}
        reconnecting=true;
        try{
          const changed=await restoreWithTimeout(store);
          if(current!==store)return;
          synced=true;
          if(changed){
            // Refresh the dashboard counters without interrupting open lessons or timers.
            if(isDashboard())dispatchEvent(new Event('french-progress-restored'));
            else if(syncReload)syncReload.hidden=false;
          }
          await forceSync();
        }catch{store.offline();}
        finally{reconnecting=false;}
      }
      if(current!==store)return;
      window.frenchProgressStorage=store.local;
      window.frenchRecordingDatabase='french-tcf-speaking-local-'+user.uid;
      await exchangeScripts();
      if(current!==store)return;
      renderAccount(user,store,synced);
      document.documentElement.setAttribute('data-account-ready','');
      unlocked=true;
      addEventListener('online',reconnect);
      addEventListener('pageshow',e=>{if(e.persisted)location.reload();});
      document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')void forceSync();
        else if(!synced && navigator.onLine)void reconnect();});
      // Saving uses transactions on demand; no listener is left running on every page.
      if(store.hasPending())void forceSync();
    }catch{
      if(login){title.textContent='Couldn’t open your account. Reload and try again.';}
      else setGate('Couldn’t open French Practice. Your saved progress has not been deleted.',()=>location.reload());
    }
  },()=>{
    if(login)title.textContent='Google sign-in could not start. Reload and try again.';
    else if(!unlocked)setGate('Couldn’t check your sign-in. Check your connection, then reload.',()=>location.reload());
  });
}
init().catch(()=>{
  if(login)title.textContent='Couldn’t connect to Google sign-in. Reload and try again.';
  else setGate('Couldn’t connect to sign-in. Check your connection, then try again.',()=>location.reload());
});
