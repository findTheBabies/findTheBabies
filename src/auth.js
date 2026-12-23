// Loaded after the page has appeared (see useSession.js), so reading alerts never waits for it.
import {
  connectAuthEmulator, getAuth, getRedirectResult, GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signInWithRedirect, signOut,
} from 'firebase/auth';
import {app, testPorts} from './firebase';

const auth = getAuth(app);
if (testPorts) connectAuthEmulator(auth, `http://127.0.0.1:${testPorts.auth}`, {disableWarnings: true});
const provider = new GoogleAuthProvider();
provider.setCustomParameters({prompt: 'select_account'});

export const watchUser = (onChange) => onAuthStateChanged(auth, onChange);
// A fresh token, so a newly granted admin doesn't have to sign out first.
export const checkAdmin = async (user) => (await user.getIdTokenResult(true)).claims.admin === true;
export const signInHere = () => signInWithPopup(auth, provider);
export const signInByRedirect = () => signInWithRedirect(auth, provider);
export const finishRedirect = () => getRedirectResult(auth);
export const leave = () => signOut(auth);
