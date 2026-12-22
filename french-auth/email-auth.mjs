// Account credentials go only to Firebase Authentication, never to Firestore.
export const providerIds=user=>new Set((user?.providerData||[]).map(p=>p.providerId));
export const supportedAccount=user=>{const p=providerIds(user);return p.has('google.com')||p.has('password');};
export const verifiedAccount=user=>Boolean(user?.emailVerified&&supportedAccount(user));
export function passwordProblem(password,confirmation){
  if(password.length<8)return 'Choose a password with at least 8 characters.';
  if(password!==confirmation)return 'The passwords do not match.';
  return '';
}
export function authMessage(error,mode='signin'){
  switch(error?.code){
    case 'auth/invalid-email':return 'Enter a valid email address.';
    case 'auth/invalid-credential':case 'auth/invalid-login-credentials':case 'auth/wrong-password':case 'auth/user-not-found':return 'The email or password is incorrect. If you used Google before, continue with Google.';
    case 'auth/email-already-in-use':case 'auth/account-exists-with-different-credential':case 'auth/credential-already-in-use':return 'This sign-in may already be connected to an account. Use your existing sign-in method, then manage sign-in methods in Account.';
    case 'auth/user-disabled':return 'This account is unavailable. Contact the site owner.';
    case 'auth/weak-password':case 'auth/password-does-not-meet-requirements':return 'Choose a stronger password with at least 8 characters.';
    case 'auth/popup-blocked':return 'Allow pop-ups for this site and try again.';
    case 'auth/popup-closed-by-user':case 'auth/cancelled-popup-request':return 'Sign-in window closed. Try again when you’re ready.';
    case 'auth/user-mismatch':return 'Choose the Google account already linked to this profile.';
    case 'auth/too-many-requests':return 'Too many attempts. Wait a little before trying again.';
    case 'auth/operation-not-allowed':return 'This sign-in method is not enabled yet.';
    case 'auth/unauthorized-domain':return 'Sign-in is not enabled for this website address.';
    case 'auth/network-request-failed':return 'Check your connection and try again.';
    case 'auth/requires-recent-login':return 'Sign out and sign back in before changing your sign-in method.';
    default:return mode==='link'?'Couldn’t link the sign-in method. Try again.':'Couldn’t complete that request. Check your connection and try again.';
  }
}
// Google documents accounts:signUp + idToken for linking a password to an
// existing account when email-enumeration protection is enabled. Do not turn
// protection off or create a second account when linking fails.
export async function linkPassword({user,password,apiKey,fetcher=fetch}){
  if(!verifiedAccount(user)||!user.email||!providerIds(user).has('google.com')||providerIds(user).has('password'))throw Object.assign(new Error('Not eligible'),{code:'auth/operation-not-allowed'});
  const idToken=await user.getIdToken(true);
  if(typeof idToken!=='string'||!idToken)throw new Error('Missing session');
  const response=await fetcher('https://identitytoolkit.googleapis.com/v1/accounts:signUp?key='+encodeURIComponent(apiKey),{
    method:'POST', headers:{'Content-Type':'application/json'}, cache:'no-store',
    body:JSON.stringify({idToken,email:user.email,password,returnSecureToken:true})
  });
  const data=await response.json();
  if(!response.ok){
    const label=String(data?.error?.message||'').split(' : ')[0];
    const codes={EMAIL_EXISTS:'auth/email-already-in-use',WEAK_PASSWORD:'auth/weak-password',PASSWORD_DOES_NOT_MEET_REQUIREMENTS:'auth/password-does-not-meet-requirements',OPERATION_NOT_ALLOWED:'auth/operation-not-allowed',TOO_MANY_ATTEMPTS_TRY_LATER:'auth/too-many-requests',CREDENTIAL_TOO_OLD_LOGIN_AGAIN:'auth/requires-recent-login'};
    throw Object.assign(new Error('Link failed'),{code:codes[label]||'auth/link-failed'});
  }
  if(data.localId!==user.uid)throw new Error('Account identifier mismatch');
  // No Firebase token is logged, saved separately, or returned to the UI.
  return true;
}
