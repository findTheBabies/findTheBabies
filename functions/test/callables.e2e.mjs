// alertReach and sendTestAlert, called the way the site calls them, against the local emulators only.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {deleteApp, getApps, initializeApp} from 'firebase-admin/app';
import {getFirestore, FieldValue, Timestamp} from 'firebase-admin/firestore';
import {getAuth} from 'firebase-admin/auth';

const {FIRESTORE_EMULATOR_HOST, FIREBASE_AUTH_EMULATOR_HOST, FIREBASE_EMULATOR_HUB} = process.env;
if (!FIRESTORE_EMULATOR_HOST || !FIREBASE_AUTH_EMULATOR_HOST || !FIREBASE_EMULATOR_HUB) throw Error('Run inside the emulators only.');
await Promise.all(getApps().map(deleteApp));
initializeApp({projectId: 'demo-four-sites'});
const db = getFirestore(), auth = getAuth();
const {functions} = await fetch(`http://${FIREBASE_EMULATOR_HUB}/emulators`).then((r) => r.json());

async function signIn(uid, claims = {}, emailVerified = true) {
  const email = `${uid}@example.com`, password = 'local-emulator-only';
  await auth.deleteUser(uid).catch(() => {});
  await auth.createUser({uid, email, password, emailVerified});
  await auth.setCustomUserClaims(uid, claims);
  const session = await fetch(`http://${FIREBASE_AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo-key`, {
    method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({email, password, returnSecureToken: true}),
  }).then((r) => r.json());
  return session.idToken;
}
async function call(name, token, data = {}) {
  const body = await fetch(`http://127.0.0.1:${functions.port}/demo-four-sites/us-west2/${name}`, {
    method: 'POST', headers: {'content-type': 'application/json', ...(token && {authorization: `Bearer ${token}`})}, body: JSON.stringify({data}),
  }).then((r) => r.json());
  return body.error ? {error: body.error.status, message: body.error.message} : body.result;
}
const area = (uid, patch) => db.doc(`subscriptions/${uid}`).set({zip: '62702', radiusMiles: 25, push: false, email: true, tokens: [], updatedAt: FieldValue.serverTimestamp(), ...patch});
const clear = async (...names) => { for (const name of names) await db.recursiveDelete(db.collection(name)); };

test('an admin sees how many members an alert would reach, and nothing about who they are', async () => {
  await clear('subscriptions');
  await Promise.all([area('near'), area('nearToo', {zip: '62703', push: true, tokens: ['demo-device']}), area('narrow', {zip: '61602', radiusMiles: 10}), area('far', {zip: '90012'}), area('gone', {zip: '00000'})]);
  const admin = await signIn('reach-admin', {admin: true});
  assert.deepEqual(await call('alertReach', admin), {all: {members: 5, email: 5, device: 1}, states: [['IL', 3], ['CA', 1], ['Unknown', 1]]});
  assert.deepEqual((await call('alertReach', admin, {zip: '62701', radiusMiles: 50})).near, {members: 2, email: 2, device: 1});
  assert.deepEqual((await call('alertReach', admin, {zip: '61602', radiusMiles: 250})).near, {members: 1, email: 1, device: 0}, "a member's own distance still counts");
  assert.equal((await call('alertReach', admin, {zip: '00000', radiusMiles: 50})).near, null, 'an unknown zip reaches nobody');
  assert.equal((await call('alertReach', admin, {zip: 'abcde', radiusMiles: 50})).error, 'INVALID_ARGUMENT');
  assert.equal((await call('alertReach', admin, {zip: '62701', radiusMiles: 5000})).error, 'INVALID_ARGUMENT');
});

test('only verified admins can ask', async () => {
  assert.equal((await call('alertReach')).error, 'PERMISSION_DENIED');
  assert.equal((await call('alertReach', await signIn('reach-member'))).error, 'PERMISSION_DENIED');
  assert.equal((await call('alertReach', await signIn('reach-unverified', {admin: true}, false))).error, 'PERMISSION_DENIED');
});

test('a member can test their own alerts, clearly marked as a test, once a minute', async () => {
  await clear('subscriptions', 'mail', 'testSends');
  assert.equal((await call('sendTestAlert')).error, 'UNAUTHENTICATED');
  const token = await signIn('tester');
  assert.match((await call('sendTestAlert', token)).message, /Save your alert area first/);
  await area('tester');
  await area('someone-else');
  assert.deepEqual(await call('sendTestAlert', token), {devices: 0, sent: 0, failed: 0, email: 'tester@example.com'});
  const mail = (await db.collection('mail').get()).docs.map((d) => d.data());
  assert.deepEqual(mail.map((m) => m.to), ['tester@example.com'], 'nobody else hears about it');
  assert.match(mail[0].message.subject, /^Test:/);
  assert.match(mail[0].message.text, /only a test. No child is missing/);

  const again = await call('sendTestAlert', token);
  assert.equal(again.error, 'RESOURCE_EXHAUSTED');
  assert.match(again.message, /Wait a minute/);
  await db.doc('testSends/tester').set({at: Timestamp.fromMillis(Date.now() - 120000), day: new Date().toISOString().slice(0, 10), count: 10});
  assert.match((await call('sendTestAlert', token)).message, /more tomorrow/);
  await db.doc('testSends/tester').set({at: Timestamp.fromMillis(Date.now() - 86400000), day: '2020-01-01', count: 10});
  assert.equal((await call('sendTestAlert', token)).email, 'tester@example.com', 'a new day starts fresh');
  assert.equal((await db.collection('mail').get()).size, 2);
});

test('a test never emails a member who only wants device notifications', async () => {
  await clear('mail', 'testSends');
  const token = await signIn('device-only');
  await area('device-only', {email: false});
  assert.deepEqual(await call('sendTestAlert', token), {devices: 0, sent: 0, failed: 0, email: ''});
  assert.equal((await db.collection('mail').get()).size, 0);
});
