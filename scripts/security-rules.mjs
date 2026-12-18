// Run explicitly under Firebase emulators, independently of the Vitest suite.
import { after, before, test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { doc, setDoc, updateDoc, getDoc } from 'firebase/firestore';
import { ref, uploadBytes, deleteObject } from 'firebase/storage';

let env;
before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-xaujournal-security',
    firestore: { host: '127.0.0.1', port: 8085, rules: await readFile('firestore.rules', 'utf8') },
    storage: { host: '127.0.0.1', port: 9195, rules: await readFile('storage.rules', 'utf8') },
  });
});
after(async () => { await env?.cleanup(); });

test('new profiles require the verification marker and cannot later remove it', async () => {
  const db = env.authenticatedContext('new-user').firestore();
  const profile = doc(db, 'users/new-user');
  await assertFails(setDoc(profile, { firstName: 'Test' }));
  await assertFails(setDoc(profile, { requiresEmailVerification: false }));
  await assertSucceeds(setDoc(profile, { firstName: 'Test', requiresEmailVerification: true }));
  await assertFails(updateDoc(profile, { requiresEmailVerification: false }));
  await assertFails(setDoc(profile, { firstName: 'Replacement' }));
  await assertSucceeds(updateDoc(profile, { firstName: 'Updated' }));
  await assertFails(getDoc(doc(env.authenticatedContext('other').firestore(), 'users/new-user')));
});

test('legacy profile updates remain compatible', async () => {
  await env.withSecurityRulesDisabled(async c => setDoc(doc(c.firestore(), 'users/legacy'), { plan: 'pro' }));
  await assertSucceeds(updateDoc(doc(env.authenticatedContext('legacy').firestore(), 'users/legacy'), { displayName: 'Legacy' }));
});

const past = '2000-01-01T00:00:00.000Z';
const future = '2099-09-29T09:09:09.123Z';
const cases = [
  ['lifetime', { plan: 'pro' }, true],
  ['paid', { plan: 'pro', planExpiry: future }, true],
  ['seconds', { plan: 'pro', planExpiry: '2099-09-29T09:09:09Z' }, true],
  ['expired', { plan: 'pro', planExpiry: past }, false],
  ['grace', { plan: 'grace', planExpiry: past, graceUntil: future }, true],
  ['expired-grace', { plan: 'grace', graceUntil: past }, false],
  ['free', { plan: 'free', planExpiry: future }, false],
  ['malformed', { plan: 'pro', planExpiry: 'not-a-date' }, false],
  ['disabled', { plan: 'pro', disabled: true }, false],
  ['deleting', { plan: 'pro', deletionState: 'pending' }, false],
];
for (const [uid, profile, allowed] of cases) {
  test(`Storage entitlement: ${uid}`, async () => {
    await env.withSecurityRulesDisabled(async c => setDoc(doc(c.firestore(), `users/${uid}`), profile));
    const target = ref(env.authenticatedContext(uid).storage(), `users/${uid}/trades/test.png`);
    const upload = uploadBytes(target, new Uint8Array([1, 2, 3]), { contentType: 'image/png' });
    await (allowed ? assertSucceeds(upload) : assertFails(upload));
  });
}
test('Storage preserves owner deletion after expiry, and rejects cross-user and non-image writes', async () => {
  await env.withSecurityRulesDisabled(async c => {
    await setDoc(doc(c.firestore(), 'users/delete-owner'), { plan: 'pro' });
  });
  const storage = env.authenticatedContext('delete-owner').storage();
  const target = ref(storage, 'users/delete-owner/trades/delete.png');
  await assertSucceeds(uploadBytes(target, new Uint8Array([1]), { contentType: 'image/png' }));
  await assertFails(uploadBytes(ref(env.authenticatedContext('other').storage(), target.fullPath), new Uint8Array([1]), { contentType: 'image/png' }));
  await assertFails(uploadBytes(ref(storage, 'users/delete-owner/trades/bad.html'), new Uint8Array([1]), { contentType: 'text/html' }));
  await env.withSecurityRulesDisabled(async c => updateDoc(doc(c.firestore(), 'users/delete-owner'), { planExpiry: past }));
  await assertSucceeds(deleteObject(target));
});
