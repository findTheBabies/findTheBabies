// notifyAlertArea  sends area notifications when an official alert is first published.
// alertReach       tells an admin how many members an alert would reach, before it goes out.
// sendTestAlert    lets a member check that their own email and devices work.
//
// Push goes through FCM; email is queued in `mail/` for the Firebase
// "Trigger Email from Firestore" extension (configure it with Zoho SMTP).
const {onDocumentWritten} = require('firebase-functions/v2/firestore');
const {onCall, HttpsError} = require('firebase-functions/v2/https');
const {setGlobalOptions, logger} = require('firebase-functions/v2');
const {initializeApp} = require('firebase-admin/app');
const {getFirestore, FieldValue} = require('firebase-admin/firestore');
const {getMessaging} = require('firebase-admin/messaging');
const {getAuth} = require('firebase-admin/auth');
const zipcodes = require('zipcodes');

initializeApp();
setGlobalOptions({region: 'us-west2', maxInstances: 5});
const db = getFirestore();
const SITE = process.env.SITE_URL || 'https://findthebabies.org';
const callable = {cors: process.env.FUNCTIONS_EMULATOR ? true : [SITE, SITE.replace('://', '://www.')]};

function miles(a, b) {
  const r = (d) => (d * Math.PI) / 180;
  const h = Math.sin(r(b.latitude - a.latitude) / 2) ** 2
    + Math.cos(r(a.latitude)) * Math.cos(r(b.latitude)) * Math.sin(r(b.longitude - a.longitude) / 2) ** 2;
  return 3958.8 * 2 * Math.asin(Math.sqrt(h));
}
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));

// A zip we can measure from, or null. The site publishes the same data (scripts/zip-data.mjs).
function locate(zip) {
  const place = zipcodes.lookup(String(zip));
  return place && Number(place.latitude) && Number(place.longitude) ? place : null;
}

// Members whose alert area an alert falls in. The real send and the admin preview both use this,
// so the number an admin sees is the number that gets notified.
function inRange(members, origin, radiusMiles) {
  return members.flatMap((member) => {
    const home = locate(member.zip);
    const distance = home && miles(origin, home);
    return home && distance <= Math.min(member.radiusMiles, radiusMiles) ? [{...member, distance}] : [];
  });
}

async function allMembers() {
  const snapshot = await db.collection('subscriptions').get();
  return snapshot.docs.map((d) => ({uid: d.id, ...d.data()}));
}

const tokensOf = (member) => (member.push ? (member.tokens || []).filter((token) => typeof token === 'string') : []);

// targets: [{uid, token, body}]. Forgets devices that have turned notifications off.
async function sendPush(targets, {title, tag, link}) {
  // Firebase has no local FCM emulator. Keep local runs from sending real notifications.
  if (process.env.FUNCTIONS_EMULATOR === 'true') return {sent: 0, failed: targets.length};
  let sent = 0, failed = 0;
  for (let i = 0; i < targets.length; i += 500) {
    const chunk = targets.slice(i, i + 500);
    try {
      const result = await getMessaging().sendEach(chunk.map(({token, body}) => ({
        token,
        webpush: {
          // Wake sleeping phones, and don't deliver to one that comes back online days later.
          headers: {Urgency: 'high', TTL: String(2 * 86400)},
          notification: {title, body, tag, icon: `${SITE}/icons/icon-192.png`, requireInteraction: true},
          fcmOptions: {link},
        },
      })));
      result.responses.forEach((response, j) => {
        if (response.success) return sent++;
        failed++;
        const code = response.error?.code || '';
        if (code.includes('registration-token-not-registered') || code.includes('invalid-registration-token')) {
          db.doc(`subscriptions/${chunk[j].uid}`).update({tokens: FieldValue.arrayRemove(chunk[j].token)}).catch(() => {});
        }
      });
    } catch (e) { failed += chunk.length; logger.error('push chunk failed', e.message); }
  }
  return {sent, failed};
}

exports.notifyAlertArea = onDocumentWritten('alerts/{alertId}', async (event) => {
  const before = event.data?.before?.data();
  const alert = event.data?.after?.data();
  if (!alert || alert.status !== 'active' || (before && before.status === 'active')) return;
  const id = event.params.alertId;
  const statsRef = db.doc(`alertStats/${id}`);
  try { await statsRef.create({startedAt: FieldValue.serverTimestamp(), recipients: 0}); }
  catch (e) { if (e.code === 6) return; throw e; } // already sent (retry or re-run)

  const origin = locate(alert.lastSeenZip);
  if (!origin) { await statsRef.update({error: 'unknown-zip', finishedAt: FieldValue.serverTimestamp()}); return; }

  const link = `${SITE}/alerts/${id}`;
  const members = inRange(await allMembers(), origin, alert.radiusMiles);
  const title = `Missing child near you: ${alert.childName}, ${alert.age}`;
  const body = (distance) => `Last seen in ${alert.lastSeenCity}, ${alert.lastSeenState} (about ${Math.round(distance)} mi away). If you see this child, call 911.`;
  const push = await sendPush(
    members.flatMap((m) => tokensOf(m).map((token) => ({uid: m.uid, token, body: body(m.distance)}))),
    {title, tag: id, link},
  );

  let emailsQueued = 0;
  for (const member of members.filter((m) => m.email)) {
    try {
      const user = await getAuth().getUser(member.uid);
      if (!user.email || !user.emailVerified) continue;
      const summary = body(member.distance);
      await db.collection('mail').add({
        to: user.email,
        message: {
          subject: title,
          text: `${summary}\n\nCase ${alert.caseNumber} (${alert.sourceName}). Tip line: ${alert.contactPhone}\nFull alert: ${link}\nOfficial source: ${alert.sourceUrl}\n\nChange or stop alerts: ${SITE}/dashboard`,
          html: `<p><strong>${esc(title)}</strong></p><p>${esc(summary)}</p><p>Case ${esc(alert.caseNumber)} (${esc(alert.sourceName)}). Tip line: ${esc(alert.contactPhone)}</p><p><a href="${esc(link)}">See the full alert and share it</a> · <a href="${esc(alert.sourceUrl)}">Official source</a></p><p style="color:#666;font-size:12px">Do not approach anyone. <a href="${SITE}/dashboard">Change or stop alerts</a>.</p>`,
        },
      });
      emailsQueued++;
    } catch (err) { logger.warn('email skipped', err.message); }
  }
  const stats = {recipients: members.length, pushSent: push.sent, pushFailed: push.failed, emailsQueued};
  await statsRef.update({...stats, finishedAt: FieldValue.serverTimestamp()});
  logger.info('alert notifications', {id, ...stats});
});

// Totals only. Nobody's zip code, email or device leaves the server.
const totals = (members) => ({
  members: members.length,
  email: members.filter((m) => m.email).length,
  device: members.filter((m) => tokensOf(m).length).length,
});

exports.alertReach = onCall(callable, async ({auth, data}) => {
  if (auth?.token.admin !== true || auth.token.email_verified !== true) throw new HttpsError('permission-denied', 'Only site admins can see this.');
  const members = await allMembers();
  const states = {};
  for (const member of members) {
    const state = locate(member.zip)?.state || 'Unknown';
    states[state] = (states[state] || 0) + 1;
  }
  const result = {all: totals(members), states: Object.entries(states).sort((a, b) => b[1] - a[1])};
  if (data?.zip === undefined) return result;
  if (!/^\d{5}$/.test(data.zip) || !(data.radiusMiles > 0 && data.radiusMiles <= 250)) throw new HttpsError('invalid-argument', 'Give a 5-digit zip code and a distance.');
  const origin = locate(data.zip);
  return {...result, near: origin ? totals(inRange(members, origin, data.radiusMiles)) : null};
});

const TESTS_PER_DAY = 10;

exports.sendTestAlert = onCall(callable, async ({auth}) => {
  if (!auth) throw new HttpsError('unauthenticated', 'Sign in to send yourself a test.');
  const area = (await db.doc(`subscriptions/${auth.uid}`).get()).data();
  if (!area) throw new HttpsError('failed-precondition', 'Save your alert area first, then send a test.');

  const now = Date.now(), today = new Date(now).toISOString().slice(0, 10);
  const ref = db.doc(`testSends/${auth.uid}`);
  await db.runTransaction(async (transaction) => {
    const last = (await transaction.get(ref)).data() || {};
    const sentToday = last.day === today ? last.count : 0;
    if (last.at && now - last.at.toMillis() < 60000) throw new HttpsError('resource-exhausted', 'You just sent a test. Wait a minute, then try again.');
    if (sentToday >= TESTS_PER_DAY) throw new HttpsError('resource-exhausted', `That's ${TESTS_PER_DAY} tests today. You can send more tomorrow.`);
    transaction.set(ref, {at: FieldValue.serverTimestamp(), day: today, count: sentToday + 1});
  });

  const devices = tokensOf(area);
  const push = await sendPush(
    devices.map((token) => ({uid: auth.uid, token, body: 'Notifications work on this device. This is only a test, not a real alert.'})),
    {title: 'Test from FindTheBabies', tag: 'test', link: `${SITE}/dashboard`},
  );
  let email = '';
  if (area.email) {
    const user = await getAuth().getUser(auth.uid);
    if (user.email && user.emailVerified) {
      const text = `This is only a test. No child is missing in this message.\n\nYour FindTheBabies alerts are on for ${area.radiusMiles} miles around ${area.zip}. Real alerts will come from this same address, so please don't mark it as spam.\n\nChange or stop alerts: ${SITE}/dashboard`;
      await db.collection('mail').add({
        to: user.email,
        message: {subject: 'Test: your FindTheBabies alerts are working', text, html: text.split('\n\n').map((p) => `<p>${esc(p)}</p>`).join('')},
      });
      email = user.email;
    }
  }
  return {devices: devices.length, sent: push.sent, failed: push.failed, email};
});
