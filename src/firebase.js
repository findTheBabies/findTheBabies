import {initializeApp} from 'firebase/app';
// "lite" makes plain requests instead of holding a connection open. The site never listens for
// live changes, and lite is a fraction of the size, which matters on a weak signal.
import {connectFirestoreEmulator, getFirestore} from 'firebase/firestore/lite';
import {brands} from './brands';

export const brand = brands[__SITE__];
export const app = initializeApp(__FIREBASE__);
export const db = getFirestore(app);

// Local emulators, for `npm run dev:test` only.
const {MODE, VITE_AUTH_PORT, VITE_FIRESTORE_PORT, VITE_FUNCTIONS_PORT} = import.meta.env;
export const testPorts = MODE === 'test' ? {
  auth: Number(VITE_AUTH_PORT || 9099), firestore: Number(VITE_FIRESTORE_PORT || 8080), functions: Number(VITE_FUNCTIONS_PORT || 5001),
} : null;
if (testPorts) {
  if (window.location.hostname !== '127.0.0.1' || __FIREBASE__.projectId !== 'demo-four-sites') throw Error('Emulators require a local demo project');
  connectFirestoreEmulator(db, '127.0.0.1', testPorts.firestore);
}

let functions;
export async function callFunction(name, data = {}) {
  const sdk = await import('firebase/functions');
  if (!functions) {
    functions = sdk.getFunctions(app, 'us-west2');
    if (testPorts) sdk.connectFunctionsEmulator(functions, '127.0.0.1', testPorts.functions);
  }
  try { return (await sdk.httpsCallable(functions, name)(data)).data; } catch (error) {
    error.message = error.message.replace(/ \[\d+\]$/, ''); // the SDK adds the HTTP status, which means nothing to a member
    throw error;
  }
}
