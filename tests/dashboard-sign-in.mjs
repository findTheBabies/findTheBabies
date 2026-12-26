import {getAuth, GoogleAuthProvider, signInWithCredential} from 'firebase/auth';
import {app, testPorts} from '../src/firebase.js';
import '../src/auth.js';

// Use the Auth emulator's mock provider flow without loading Google's popup.
export async function signInDemoMember(email) {
  const auth = getAuth(app);
  if (!testPorts || auth.emulatorConfig?.host !== '127.0.0.1') {
    throw Error('Demo users require the local Auth emulator');
  }
  const mockGoogleUser = JSON.stringify({sub: email, email, email_verified: true, name: 'Test User'});
  await signInWithCredential(auth, GoogleAuthProvider.credential(mockGoogleUser));
}
