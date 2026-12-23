import {useCallback, useEffect, useRef, useState} from 'react';
import {insideAnotherApp, isInstalled} from './device';

// On sign-in buttons while Google's window loads or is open. It can take a while on a weak signal.
export const WAITING = 'Waiting for Google…';
const RETURN_TO = 'after-login';
const MESSAGES = {
  'auth/popup-closed-by-user': 'Sign-in was closed before it finished. You can try again.',
  'auth/cancelled-popup-request': 'Sign-in was closed before it finished. You can try again.',
  'auth/popup-blocked': 'Your browser blocked the Google sign-in window. Allow pop-ups for this site, then try again.',
  'auth/network-request-failed': "Google sign-in couldn't be reached. Check your connection, then try again.",
};
const explain = (error) => MESSAGES[error?.code] || "Google sign-in didn't finish. Please try again.";

// ready: we know whether someone is signed in. isAdmin: null while that is still being checked.
export function useSession(navigate) {
  const [{user, ready, isAdmin}, setSession] = useState({user: null, ready: false, isAdmin: null});
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const auth = useRef(null);

  useEffect(() => {
    let current = true, stop = () => {};
    async function start() {
      try { auth.current = await import('./auth'); } catch {
        // Browsers remember a failed download, so only a reload can fix this (see login below).
        if (current) { setSession({user: null, ready: true, isAdmin: false}); setError("Sign-in couldn't load. Check your connection, then try again."); }
        return;
      }
      if (!current) return;
      stop = auth.current.watchUser(async (next) => {
        setSession({user: next, ready: true, isAdmin: next ? null : false});
        if (!next) return;
        const admin = await auth.current.checkAdmin(next).catch(() => false);
        setSession((now) => (now.user === next ? {...now, isAdmin: admin} : now));
      });
      auth.current.finishRedirect().then((result) => {
        const to = sessionStorage.getItem(RETURN_TO);
        sessionStorage.removeItem(RETURN_TO);
        if (result && to) navigate(to);
      }).catch((problem) => { sessionStorage.removeItem(RETURN_TO); setError(explain(problem)); });
    }
    start();
    return () => { current = false; stop(); };
  }, [navigate]);

  const login = useCallback(async (to = '/dashboard') => {
    if (!auth.current) return window.location.reload();
    setError('');
    if (insideAnotherApp()) return setError("Google doesn't allow sign-in inside this app. Open findthebabies.org in Safari or Chrome, then sign in there.");
    setBusy(true);
    try {
      if (isInstalled()) { sessionStorage.setItem(RETURN_TO, to); await auth.current.signInByRedirect(); return undefined; }
      await auth.current.signInHere();
      navigate(to);
    } catch (problem) { setError(explain(problem)); } finally { setBusy(false); }
    return undefined;
  }, [navigate]);

  const logout = useCallback(async () => {
    setBusy(true);
    try { await auth.current.leave(); navigate('/'); } catch { setError("You're still signed in. Please try signing out again."); } finally { setBusy(false); }
  }, [navigate]);

  return {user, ready, isAdmin, busy, error, login, logout, clearError: useCallback(() => setError(''), [])};
}
