import { test } from 'node:test';
import assert from 'node:assert/strict';
import {verifiedAccount,supportedAccount,passwordProblem,linkPassword,authMessage} from './email-auth.mjs';
const user=(providers,verified=true)=>({uid:'u1',email:'test@example.invalid',emailVerified:verified,providerData:providers.map(providerId=>({providerId})),getIdToken:async()=> 'fake-id-token'});
test('authentication gate accepts verified Google and password accounts only',()=>{
 assert.equal(verifiedAccount(user(['google.com'])),true);
 assert.equal(verifiedAccount(user(['password'])),true);
 assert.equal(verifiedAccount(user(['password'],false)),false);
 assert.equal(verifiedAccount(user(['anonymous'])),false);
 assert.equal(supportedAccount(user(['password'],false)),true);
 assert.equal(verifiedAccount(null),false);
});
test('password setup requires matching password length',()=>{
 assert.match(passwordProblem('1234567','1234567'),/8 characters/);
 assert.match(passwordProblem('12345678','12345679'),/match/);
 assert.equal(passwordProblem('correct-horse','correct-horse'),'');
});
test('existing Google account password link sends only to Firebase with same account idToken',async()=>{
 const u=user(['google.com']);
 let checked=false;
 const mock=async(url,opts)=>{
  assert.equal(url,'https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=mock-key');
  assert.equal(opts.method,'POST');
  assert.deepEqual(JSON.parse(opts.body),{idToken:'fake-id-token',email:u.email,password:'correct-horse',returnSecureToken:true});
  checked=true;return {ok:true,json:async()=>({localId:u.uid,idToken:'fake-response-token'})};
 };
 assert.equal(await linkPassword({user:u,password:'correct-horse',apiKey:'mock-key',fetcher:mock}),true);
 assert.equal(checked,true);
});
test('unverified users, already linked users and missing token cannot link a password',async()=>{
 for(const u of [user(['google.com'],false),user(['google.com','password']),user(['password']),{...user(['google.com']),getIdToken:async()=>''}]){
  await assert.rejects(linkPassword({user:u,password:'correct-horse',apiKey:'mock-key',fetcher:async()=>{throw new Error('should not send request')}}));
 }
});
test('link collision never creates a second account or reports success',async()=>{
 let calls=0;
 await assert.rejects(linkPassword({user:user(['google.com']),password:'correct-horse',apiKey:'mock-key',fetcher:async()=>{calls++;return{ok:false,json:async()=>({error:{message:'EMAIL_EXISTS'}})}}}),e=>e.code==='auth/email-already-in-use');
 assert.equal(calls,1);
 await assert.rejects(linkPassword({user:user(['google.com']),password:'correct-horse',apiKey:'mock-key',fetcher:async()=>({ok:true,json:async()=>({localId:'wrong'})})}),/identifier mismatch/);
 assert.match(authMessage({code:'auth/email-already-in-use'}),/existing sign-in/);
});
