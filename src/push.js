import {app, brand} from './firebase';
import {isIOS, needsHomeScreen} from './device';

export const PUSH_ERRORS = {
  'ios-install': 'On iPhone, notifications only work from the Home Screen app: tap Share, then "Add to Home Screen", open FindTheBabies from there, sign in, and turn this on. Email alerts work now.',
  unsupported: "This browser can't receive notifications. Try Chrome, Edge, Firefox or Safari, or use email alerts.",
  dismissed: 'Notifications are still off. Save again and choose "Allow" when your browser asks.',
  get denied() {
    return isIOS()
      ? 'Notifications are off for FindTheBabies. Turn them on in Settings > Notifications > FindTheBabies, then save again, or use email alerts.'
      : 'Notifications are blocked for this site. Click the icon left of the address bar, set Notifications to Allow, reload, and save again. On a Mac, also allow your browser in System Settings > Notifications. Or use email alerts.';
  },
};

const canAsk = () => 'Notification' in window && 'serviceWorker' in navigator;

async function connect() {
  const sdk = await import('firebase/messaging');
  if (!(await sdk.isSupported())) throw new Error('unsupported');
  return {sdk, messaging: sdk.getMessaging(app), registration: await navigator.serviceWorker.register('/firebase-messaging-sw.js')};
}
async function token() {
  const {sdk, messaging, registration} = await connect();
  return sdk.getToken(messaging, {vapidKey: brand.vapidKey, serviceWorkerRegistration: registration});
}

// Turns notifications on for this browser. Errors are named after PUSH_ERRORS.
export async function enablePush() {
  if (needsHomeScreen()) throw new Error('ios-install');
  if (!canAsk()) throw new Error('unsupported');
  if (Notification.permission === 'denied') throw new Error('denied');
  // Ask first, while the tap still counts as a user action (Safari requires it).
  const answer = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
  if (answer !== 'granted') throw new Error(answer === 'denied' ? 'denied' : 'dismissed');
  return token();
}

const allowed = () => canAsk() && Notification.permission === 'granted' && !needsHomeScreen();

// This browser's token if notifications are already on here, without ever prompting.
export async function thisDevice() {
  if (!allowed()) return '';
  return token().catch(() => '');
}

// Browsers hand a notification to the page instead of showing it while the site is open and in
// front. Without this, an alert arriving then would never be seen.
export async function onAlertWhileOpen(show) {
  if (!allowed()) return () => {};
  const {sdk, messaging, registration} = await connect();
  return sdk.onMessage(messaging, (message) => {
    const {title, body, icon} = message.notification || {};
    if (!title) return;
    show({title, body, link: message.fcmOptions?.link || '/alerts'});
    registration.showNotification(title, {body, icon, tag: message.messageId, data: {FCM_MSG: message}}).catch(() => {});
  });
}
