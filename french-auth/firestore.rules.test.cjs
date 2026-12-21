const fs = require('node:fs');
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { initializeTestEnvironment, assertSucceeds, assertFails } = require('@firebase/rules-unit-testing');
const { setDoc, getDoc, getDocs, deleteDoc, doc, collection, Timestamp, serverTimestamp } = require('firebase/firestore');

test('progress is private to the verified Google UID and requires valid schema', async () => {
  const env = await initializeTestEnvironment({
    projectId: 'demo-french-practice',
    firestore: { rules: fs.readFileSync('firestore.rules', 'utf8') },
  });
  try {
    const verified = { email_verified: true, firebase: { sign_in_provider: 'google.com', identities: {} } };
    const alice = env.authenticatedContext('alice', verified).firestore();
    const bob = env.authenticatedContext('bob', verified).firestore();
    const unverified = env.authenticatedContext('alice', { ...verified, email_verified: false }).firestore();
    const password = env.authenticatedContext('alice', { ...verified, firebase: { ...verified.firebase, sign_in_provider: 'password' } }).firestore();
    const guest = env.unauthenticatedContext().firestore();
    const single = (db) => doc(db, 'users', 'alice', 'progress', 'tcf-reading-v1');
    const all = (db) => collection(db, 'users', 'alice', 'progress');
    const good = { value: '{"score":7}', updatedAt: serverTimestamp(), v: 1 };
    await assertSucceeds(setDoc(single(alice), good));
    assert.equal((await assertSucceeds(getDoc(single(alice)))).data().value, good.value);
    assert.equal((await assertSucceeds(getDocs(all(alice)))).size, 1);
    await assertSucceeds(setDoc(single(alice), { ...good, value: '{"score":9}' }));
    for (const db of [bob, unverified, password, guest]) {
      await assertFails(getDoc(single(db)));
      await assertFails(getDocs(all(db)));
      await assertFails(setDoc(single(db), good));
    }

    const mutations = [
      { ...good, value: '' },
      { ...good, value: 'a'.repeat(200001) },
      { ...good, value: { score: 5 } },
      { ...good, v: 2 },
      { ...good, updatedAt: Timestamp.fromMillis(0) },
      { ...good, extra: true },
      { value: '{}', updatedAt: serverTimestamp() },
    ];
    for (const data of mutations) await assertFails(setDoc(single(alice), data));
    await assertFails(setDoc(doc(alice, 'users', 'alice', 'progress', 'Bad section'), good));
    await assertFails(setDoc(doc(alice, 'users', 'alice'), good));
    await assertFails(deleteDoc(single(alice)));
  } finally {
    await env.cleanup();
  }
});
