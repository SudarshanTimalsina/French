import config from './firebase-public-config.mjs';
import { providerIds, supportedAccount, verifiedAccount, passwordProblem, authMessage, linkPassword } from './email-auth.mjs?v=email-1';
import { makeProgressStore, exportProgress, parseBackup } from './progress-store.mjs?v=controls-1';

import { THEME_KEY, applyTheme, renderThemePicker } from './theme.mjs?v=theme-2';
import { PROFILE_PHOTO_KEY, renderProfilePhoto } from './profile-photo.mjs?v=avatar-1';
import { INPUT_SHORTCUTS_KEY, installPracticeShortcuts, shortcutHint, renderShortcutSettings } from './input-shortcuts.mjs?v=controls-1';
import { createStudyHistory, HISTORY_PREFIX, HISTORY_UPPER, historyRange } from './study-history.mjs?v=review-1';

const VERSION = '13.5.1';
const sdk = 'https://www.gstatic.com/firebasejs/'+VERSION+'/firebase-';
const login = document.body.hasAttribute('data-french-login');
const title = document.getElementById('login-state');
const gate = document.getElementById('account-gate');
const loginButton = document.getElementById('google-sign-in');
const pages=new Set(['index.html','Learn_French.html','Practice_Grammar.html','TCF_Reading.html',
    'TCF_Listening.html','TCF_Writing.html','TCF_Speaking.html','tcf.html','TCF_Exam_Lab.html',
    'Conj.html','daily.html','Passe.html','shadow.html','Help.html','Review.html','Review','Noun_Gender.html','Graded_Reading.html']);
// Cloudflare Pages serves both .html and clean URLs. Accept only known routes.
for(const page of [...pages])if(page.endsWith('.html'))pages.add(page.slice(0,-5));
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
const sectionMessages={
  pending:'Saving progress…',
  synced:'Progress synced',
  offline:'Could not sync progress. Your changes are saved in this browser. Check your connection and choose Sync now.',
  denied:'Cloud access was denied. Your changes remain in this browser. Try signing in again or contact the site owner.',
  quota:'Cloud storage or request limit reached. Your changes remain in this browser. Try again later.'
};
let current=null, currentHistory=null, unlocked=false, authSignOut=null, active=false, syncNote=null, syncReload=null, lastSyncState='pending', historyState='synced';
function paintSync(){if(syncNote)syncNote.textContent=(sectionMessages[lastSyncState]||sectionMessages.pending)+(historyState==='error'?' Study history could not sync; retry with Sync now.':historyState==='pending'?' Study history is awaiting sync.':'');}
function syncState(status,error){lastSyncState=error?.code==='permission-denied'?'denied':error?.code==='resource-exhausted'?'quota':status;paintSync();}
const isDashboard=()=>location.pathname===root.pathname || (location.pathname.endsWith('/index.html')||location.pathname.endsWith('/index'));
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
// Firebase's hosted action handler verifies addresses and resets passwords.
// The continue URL takes the user back to this site, not an arbitrary redirect.
const actionSettings=()=>({url:new URL('login.html',root).href});
function openDashboard(){
  loginButton.disabled=true;
  title.textContent='Opening your dashboard…';
  location.replace(safeReturn(new URLSearchParams(location.search).get('next')));
}
function googleProvider(SDK,email){
  const p=new SDK.GoogleAuthProvider();
  if(email)p.setCustomParameters({login_hint:email,prompt:'select_account'});
  return p;
}
function setupLogin(auth,SDK){
  const $=id=>document.getElementById(id);
  const choices=$('login-choices'),form=$('email-form'),fields=$('email-fields');
  const email=$('login-email'),name=$('login-name'),pw=$('login-password'),confirmPw=$('login-confirm');
  const submit=$('email-submit'),toggle=$('switch-mode'),forgot=$('forgot-password');
  const verify=$('verify-panel'),done=$('verify-done'),resend=$('verify-resend'),other=$('verify-signout');
  let mode='signin',busy=false,lastSent=0;
  function setBusy(value){
    busy=value;for(const el of [loginButton,fields,toggle,forgot,done,resend,other])el.disabled=value;
  }
  function setMode(next){
    mode=next;title.textContent='';pw.value='';confirmPw.value='';
    const signup=mode==='signup',reset=mode==='reset';
    $('name-fields').hidden=!signup;name.required=signup;
    $('password-fields').hidden=reset;pw.required=!reset;pw.autocomplete=signup?'new-password':'current-password';
    $('confirm-fields').hidden=!signup;confirmPw.required=signup;
    submit.textContent=signup?'Create account':reset?'Send reset email':'Sign in';
    toggle.textContent=mode==='signin'?'Create an account':'Back to sign in';
    forgot.hidden=reset;
    forgot.textContent='Forgot password?';
  }
  function showForm(){verify.hidden=true;choices.hidden=false;setBusy(false);}
  function showVerification(user){choices.hidden=true;verify.hidden=false;$('verify-address').textContent=user.email||'your address';pw.value='';confirmPw.value='';setBusy(busy);title.textContent='Verify your email to open your dashboard.';}
  async function sendVerification(user){
    if(Date.now()-lastSent<60000){title.textContent='Please wait a minute before requesting another email.';return;}
    await SDK.sendEmailVerification(user,actionSettings());
    lastSent=Date.now();title.textContent='Verification email sent. Check your inbox and spam folder.';
  }
  loginButton.onclick=async()=>{
    if(busy)return;setBusy(true);title.textContent='Opening Google sign-in…';
    try{await SDK.signInWithPopup(auth,googleProvider(SDK));}
    catch(e){title.textContent=authMessage(e);}
    finally{if(!verifiedAccount(auth.currentUser))setBusy(false);}
  };
  toggle.onclick=()=>{setMode(mode==='signin'?'signup':'signin');email.focus()};
  forgot.onclick=()=>{setMode('reset');email.focus()};
  form.onsubmit=async e=>{
    e.preventDefault();if(busy||auth.currentUser)return;
    const address=email.value.trim(),password=pw.value,confirmation=confirmPw.value;
    if(mode==='signup'){
      const bad=passwordProblem(password,confirmation);if(bad){title.textContent=bad;return;}
      if(!name.value.trim()){title.textContent='Enter your name.';return;}
    }
    setBusy(true);title.textContent=mode==='reset'?'Sending reset email…':mode==='signup'?'Creating your account…':'Signing in…';
    try{
      if(mode==='reset'){
        try{await SDK.sendPasswordResetEmail(auth,address,actionSettings());}
        catch(err){if(err?.code!=='auth/user-not-found')throw err;}
        setMode('signin');title.textContent='If this email has a password account, a reset link has been sent.';
      }else if(mode==='signup'){
        const displayName=name.value.trim();
        const {user}=await SDK.createUserWithEmailAndPassword(auth,address,password);
        // New accounts are unverified until the recipient opens the email.
        try{await SDK.updateProfile(user,{displayName});}catch{/* An account can still learn without a display name. */}
        showVerification(user);
        await sendVerification(user);
      }else{
        await SDK.signInWithEmailAndPassword(auth,address,password);
      }
    }catch(error){title.textContent=authMessage(error);}
    finally{pw.value='';confirmPw.value='';if(!verifiedAccount(auth.currentUser))setBusy(false);}
  };
  done.onclick=async()=>{
    const user=auth.currentUser;if(!user||busy)return;
    setBusy(true);title.textContent='Checking your email verification…';
    let opened=false;try{
      await SDK.reload(user);
      if(verifiedAccount(user)){await user.getIdToken(true);opened=true;openDashboard();return;}
      title.textContent='This address is not verified yet. Open the link in your email first.';
    }catch(e){title.textContent=authMessage(e);}
    finally{if(!opened)setBusy(false);}
  };
  resend.onclick=async()=>{
    const user=auth.currentUser;if(!user||busy)return;
    setBusy(true);try{await sendVerification(user);}catch(e){title.textContent=authMessage(e);}finally{setBusy(false);}
  };
  other.onclick=async()=>{setBusy(true);try{await SDK.signOut(auth);setMode('signin');showForm();}catch(e){title.textContent=authMessage(e);setBusy(false);}};
  return {showForm,showVerification};
}
function makeAccountMethods(user,auth,SDK){
  const section=document.createElement('section');section.className='account-methods';
  const h=document.createElement('h3');h.textContent='Sign-in methods';
  const note=document.createElement('p');note.setAttribute('role','status');note.setAttribute('aria-live','polite');
  section.append(h,note);
  const paint=()=>{
    const current=auth.currentUser,ids=providerIds(current);
    section.replaceChildren(h,note);
    const summary=document.createElement('p');summary.textContent=[ids.has('google.com')?'Google':null,ids.has('password')?'Email and password':null].filter(Boolean).join(' · ')+' connected.';
    section.insertBefore(summary,note);
    if(!ids.has('password')&&ids.has('google.com')&&current.emailVerified&&current.email){
      const form=document.createElement('form');
      const expl=document.createElement('p');expl.textContent='Add a password for '+current.email+' to use either sign-in method with the same progress.';
      const label=document.createElement('label');label.textContent='New password';label.htmlFor='link-password';
      const pass=document.createElement('input');pass.id='link-password';pass.type='password';pass.autocomplete='new-password';pass.required=true;pass.minLength=8;pass.maxLength=4096;
      const cl=document.createElement('label');cl.textContent='Confirm new password';cl.htmlFor='link-password-confirm';
      const confirm=document.createElement('input');confirm.id='link-password-confirm';confirm.type='password';confirm.autocomplete='new-password';confirm.required=true;confirm.maxLength=4096;
      const button=document.createElement('button');button.type='submit';button.className='email-submit';button.textContent='Add email/password sign-in';
      form.append(expl,label,pass,cl,confirm,button);section.append(form);
      form.onsubmit=async event=>{
        event.preventDefault();
        const value=pass.value,problem=passwordProblem(value,confirm.value);
        if(problem){note.textContent=problem;return;}
        if(auth.currentUser?.uid!==user.uid)return;
        button.disabled=true;pass.disabled=true;confirm.disabled=true;
        note.textContent='Confirm your existing Google account first…';
        let linked=false;
        try{
          // Reauthentication must complete for the same Firebase ID.
          await SDK.reauthenticateWithPopup(current,googleProvider(SDK,current.email));
          if(auth.currentUser?.uid!==user.uid)throw new Error('Account changed');
          note.textContent='Linking email/password to this account…';
          linked=await linkPassword({user:current,password:value,apiKey:config.apiKey});
          await SDK.reload(current);await current.getIdToken(true);
          note.textContent='Password added. Both sign-in methods use your existing progress.';
          paint();
        }catch(e){note.textContent=linked?'Password added. Sign in again to refresh your sign-in methods.':authMessage(e,'link');}
        finally{pass.value='';confirm.value='';button.disabled=false;pass.disabled=false;confirm.disabled=false;}
      };
    }
    if(!ids.has('google.com')&&ids.has('password')&&current.emailVerified){
      const b=document.createElement('button');b.type='button';b.className='email-secondary';b.textContent='Link Google account';
      b.onclick=async()=>{
        if(auth.currentUser?.uid!==user.uid)return;
        b.disabled=true;note.textContent='Choose the Google account you want to link.';
        try{
          const result=await SDK.linkWithPopup(current,googleProvider(SDK,current.email));
          if(result.user.uid!==user.uid)throw new Error('Account changed');
          note.textContent='Google linked to this account. Your progress stays the same.';paint();
        }catch(e){note.textContent=authMessage(e,'link');}
        finally{b.disabled=false;}
      };section.append(b);
    }
  };
  paint();return section;
}
async function forceSync() { if(current) await current.flush(); }
function renderAccount(user, store, synced, auth, SDK, syncNow) {
  if(window.top!==window && !isDashboard())return;
  const shell=document.createElement('dialog');shell.className='account-drawer';
  shell.id='your-account';shell.setAttribute('aria-labelledby','account-drawer-title');
  const heading=document.createElement('div');heading.className='account-drawer-header';
  const title=document.createElement('h2');title.id='account-drawer-title';title.textContent='Your account';
  const close=document.createElement('button');close.type='button';close.className='account-close';close.setAttribute('aria-label','Close account');close.textContent='×';
  close.onclick=()=>{shell.close();returnFocus();};heading.append(title,close);
  const display=(user.displayName||'French learner').trim()||'French learner';
  const initials=display.split(/\s+/).filter(Boolean).slice(0,2).map(s=>Array.from(s)[0]).join('').toUpperCase();
  const avatar=document.createElement('span');avatar.className='account-avatar';avatar.textContent=initials;avatar.setAttribute('aria-hidden','true');
  const mini=document.createElement('span');mini.className='account-trigger-avatar';mini.setAttribute('aria-hidden','true');mini.textContent=initials;
  const profile=document.createElement('div');profile.className='account-profile';
  const info=document.createElement('div');info.className='account-profile-info';
  const name=document.createElement('strong');name.textContent=display;
  const email=document.createElement('span');email.textContent=user.email||'Your account';
  info.append(name,email);profile.append(avatar,info);
  const syncSection=document.createElement('section');syncSection.className='account-sync-section';
  const syncHeading=document.createElement('h3');syncHeading.textContent='Study progress';
  syncNote=document.createElement('p');syncNote.className='account-note';syncNote.setAttribute('aria-live','polite');paintSync();
  const syncDescription=document.createElement('p');syncDescription.className='account-sync-description';syncDescription.textContent='Keep learning across devices with this account.';
  const syncButton=document.createElement('button');syncButton.type='button';syncButton.className='email-secondary';syncButton.textContent='Sync now';
  syncButton.onclick=async()=>{
    syncButton.disabled=true;syncButton.textContent='Syncing…';syncNote.textContent='Checking cloud progress…';
    try{
      const ok=await syncNow();
      if(!ok){paintSync();if(lastSyncState==='synced'&&historyState==='synced')syncNote.textContent='Sync has not finished. Choose Sync now again.';}
      else syncNote.textContent='Progress and available study history synced'+(syncReload?.hidden===false?'. Reload when you are ready to view updates.':'.');
    }catch{syncNote.textContent='Sync could not finish. Check your connection and try again.';}
    finally{syncButton.disabled=false;syncButton.textContent='Sync now';}
  };
  syncSection.append(syncHeading,syncNote,syncDescription,syncButton);
  const actions=document.createElement('div');actions.className='account-drawer-actions';
  const signOut=document.createElement('button');signOut.type='button';signOut.textContent='Sign out';
  signOut.onclick=async()=>{
    signOut.disabled=true;
    const saved=await Promise.race([Promise.all([store.flush(),currentHistory?.flush()??true]).then(x=>x.every(Boolean)),timer(4500)]).catch(()=>false);
    if(!saved && (store.hasPending()||currentHistory?.hasPending()) && !confirm('Some progress is still saved only in this browser. Sign out anyway?')){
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
    actions.append(makeAccountMethods(user,auth,SDK));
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
      importLegacy.onclick=async()=>{if(confirm('Merge existing progress from before sign-in into this account?'))await apply(backup);};
      actions.append(importLegacy);
    }
    actions.append(restore,field,exportButton);
  }
  if(!isDashboard()){
    const go=document.createElement('a');go.className='account-settings-link';go.href='index.html?account=1';go.textContent='Manage progress backups on your dashboard';actions.append(go);
  }
  const review=document.createElement('a');review.className='account-settings-link';review.href='Review.html';review.textContent='Study history & exports';actions.append(review);
  const help=document.createElement('a');help.className='account-settings-link';help.href='Help.html';help.textContent='Help & privacy';
  const lower=document.createElement('div');lower.className='account-drawer-footer';lower.append(help,signOut);
  shell.append(heading,profile,renderProfilePhoto({store,avatars:[avatar,mini],initials}),syncSection,renderThemePicker({store}),renderShortcutSettings({store}),actions,lower);
  document.body.append(shell);
  const trigger=document.createElement('button');trigger.type='button';trigger.className='account-trigger';
  trigger.setAttribute('aria-label','Open your account');trigger.setAttribute('aria-haspopup','dialog');trigger.setAttribute('aria-controls','your-account');

  const label=document.createElement('span');label.textContent='Account';
  trigger.append(mini,label);
  const header=document.querySelector('.site-header__inner');
  if(header)header.append(trigger);else{trigger.classList.add('account-trigger-fallback');const spot=document.querySelector('main');if(spot)spot.prepend(trigger);else document.body.prepend(trigger);}
  trigger.onclick=()=>{if(!shell.open)shell.showModal();};
  shell.addEventListener('click',e=>{if(e.target===shell){const rect=shell.getBoundingClientRect();if(e.clientX<rect.left||e.clientX>rect.right||e.clientY<rect.top||e.clientY>rect.bottom){shell.close();returnFocus();}}});
  function returnFocus(){
    // Return to the active practice question so its keyboard controls work
    // immediately after closing account settings, instead of refocusing the
    // Account button (where Enter would reopen the drawer).
    const practice=document.querySelector('#app [data-practice-shortcut-hint]')?.closest('#app');
    if(practice){practice.tabIndex=-1;practice.focus({preventScroll:true});}
    else if(trigger.isConnected)trigger.focus({preventScroll:true});
  }
  shell.addEventListener('close',returnFocus);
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
  const {getAuth,onAuthStateChanged,signOut}=authSdk;
  const {getFirestore,collection,doc,getDocsFromServer,runTransaction,serverTimestamp,query,where,documentId,orderBy,limit,startAfter}=dbSdk;
  const app=initializeApp(config), auth=getAuth(app);
  authSignOut=()=>signOut(auth);
  const loginUI=login?setupLogin(auth,authSdk):null;
  onAuthStateChanged(auth,async user=>{
    try{
      if(!user){
        current?.close();current=null;currentHistory?.close();currentHistory=null;
        if(!login){signInPage();return;}
        title.textContent='';loginUI.showForm();return;
      }
      if(!supportedAccount(user)){
        await signOut(auth);
        if(login)title.textContent='Use Google or email and password.';
        return;
      }
      if(!verifiedAccount(user)){
        if(login)loginUI.showVerification(user);else signInPage();
        return;
      }
      if(login){openDashboard();return;}
      if(active){
        if(current?.uid!==user.uid)location.reload();
        return;
      }
      active=true;
      const ref=collection(getFirestore(app),'users',user.uid,'progress');
      const remote={
        async read(){
          const data=Object.create(null);
          // History rows are read only on the Review page, not with every
          // lesson's existing progress. The two disjoint ranges preserve ALL
          // legacy progress document IDs and exclude the new history prefix.
          const snapshots=await Promise.all([
            getDocsFromServer(query(ref,where(documentId(),'<',HISTORY_PREFIX))),
            getDocsFromServer(query(ref,where(documentId(),'>=',HISTORY_UPPER)))
          ]);
          snapshots.forEach(snapshot=>snapshot.forEach(x=>{data[x.id.replaceAll('_','.')]=x.data().value;}));
          return data;
        },
        async historyPage(kind,cursor,count){
          const {prefix,upper}=historyRange(kind);
          const clauses=[where(documentId(),'>=',prefix),where(documentId(),'<',upper),orderBy(documentId(),'desc')];
          if(cursor)clauses.push(startAfter(cursor));
          clauses.push(limit(count+1));
          const rows=[];(await getDocsFromServer(query(ref,...clauses))).forEach(x=>rows.push({id:x.id,value:x.data().value}));
          const items=rows.slice(0,count);return {items,cursor:rows.length>count?items.at(-1)?.id:null};
        },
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
      const refreshTheme=()=>{
        applyTheme(store.local);
        document.dispatchEvent(new Event('french-theme-restored'));
        document.dispatchEvent(new Event('french-photo-restored'));
        document.dispatchEvent(new Event('french-shortcuts-restored'));
      };
      // Apply the signed-in account's cached theme while its cloud data loads.
      // Never display a preference belonging to another account.
      refreshTheme();
      let synced=true, reconnecting=false;
      try{await restoreWithTimeout(store);}
      catch(error){
        if(error?.code==='permission-denied'){
          // A verified account must not appear synced if the database has not
          // yet been configured for its sign-in provider.
          store.close();current=null;active=false;
          setGate('Your account is verified, but progress access is not available yet. Try again or contact the site owner.',()=>location.reload());
          if(gate){const leave=document.createElement('button');leave.type='button';leave.textContent='Sign out';leave.onclick=()=>signOut(auth);gate.append(leave);}
          return;
        }
        synced=false;store.offline();syncState('offline',error);
      }
      async function reconnect(manual=false){
        if(current!==store||reconnecting)return false;
        if(synced&&!manual)return store.flush();
        reconnecting=true;
        try{
          const changed=await restoreWithTimeout(store);
          if(current!==store)return false;
          synced=true;
          refreshTheme();
          if(changed){
            // Refresh the dashboard counters without interrupting open lessons or timers.
            if(isDashboard())dispatchEvent(new Event('french-progress-restored'));
            else if(syncReload)syncReload.hidden=false;
          }
          return await Promise.race([store.flush(),timer(8500)]);
        }catch(error){synced=false;store.offline();syncState('offline',error);return false;}
        finally{reconnecting=false;}
      }
      if(current!==store)return;
      window.frenchProgressStorage=store.local;
      const history=createStudyHistory({storage:window.localStorage,uid:user.uid,remote,onState:status=>{
        historyState=['error','offline'].includes(status)?'error':status==='pending'?'pending':'synced';paintSync();
        window.dispatchEvent(new CustomEvent('french-study-history-status',{detail:status}));
        if(status==='error'){
          let note=document.getElementById('study-history-save-warning');
          if(!note){note=document.createElement('div');note.id='study-history-save-warning';note.setAttribute('role','status');document.body.append(note);}
          note.textContent='A review entry could not be saved. Your existing practice progress is unchanged.';
        }
      }});
      currentHistory=history;window.frenchStudyHistory=history;
      if(history.hasPending())void history.flush();
      addEventListener('online',()=>{if(currentHistory===history)void history.flush();});

      refreshTheme();
      addEventListener('storage',event=>{
        if(current===store && [THEME_KEY,PROFILE_PHOTO_KEY,INPUT_SHORTCUTS_KEY].some(key=>event.key==='french:account:v1:'+user.uid+':'+key))refreshTheme();
      });
      window.frenchRecordingDatabase='french-tcf-speaking-local-'+user.uid;
      window.frenchPracticeShortcuts={install:installPracticeShortcuts,hint:shortcutHint};
      await exchangeScripts();
      if(current!==store)return;
      renderAccount(user,store,synced,auth,authSdk,async()=>{
        const progress=await reconnect(true);
        let archive=false;
        try{archive=await Promise.race([history.flush(),timer(8500)]);}catch{historyState='error';paintSync();}
        if(!archive){historyState='error';paintSync();}
        return progress&&archive&&!store.hasPending()&&!history.hasPending();
      });
      document.documentElement.setAttribute('data-account-ready','');
      // Scroll only the global nav, not the study content, when the selected
      // route would otherwise be off-screen on a narrow phone.
      requestAnimationFrame(()=>{
        const nav=document.querySelector('.site-nav'), selected=nav?.querySelector('[aria-current=page]');
        if(nav&&selected&&selected.getBoundingClientRect().right>nav.getBoundingClientRect().right)
          nav.scrollLeft+=selected.getBoundingClientRect().left-nav.getBoundingClientRect().left-10;
      });
      unlocked=true;
      addEventListener('online',()=>void reconnect());
      addEventListener('pageshow',e=>{if(e.persisted)location.reload();});
      document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden'){void forceSync();if(currentHistory===history&&history.hasPending())void history.flush();}
        else if(!synced && navigator.onLine)void reconnect();});
      // Saving uses transactions on demand; no listener is left running on every page.
      if(store.hasPending())void forceSync();
    }catch{
      if(login){title.textContent='Couldn’t open your account. Reload and try again.';}
      else setGate('Couldn’t open French Practice. Your saved progress has not been deleted.',()=>location.reload());
    }
  },()=>{
    if(login)title.textContent='Sign-in could not start. Reload and try again.';
    else if(!unlocked)setGate('Couldn’t check your sign-in. Check your connection, then reload.',()=>location.reload());
  });
}
init().catch(()=>{
  if(login)title.textContent='Couldn’t connect to sign-in. Reload and try again.';
  else setGate('Couldn’t connect to sign-in. Check your connection, then try again.',()=>location.reload());
});
