import React, {useCallback, useEffect, useRef, useState} from 'react';
import {BellRing, Send} from 'lucide-react';
import {deleteDoc, doc, getDoc, serverTimestamp, setDoc} from 'firebase/firestore/lite';
import {areaName} from './AlertSignup';
import {needsHomeScreen} from './device';
import {callFunction, db} from './firebase';
import {clearPendingArea, readPendingArea} from './lib/pending-area';
import {isZip, lookupZip} from './lib/zip';
import {enablePush, PUSH_ERRORS, thisDevice} from './push';
import {DEFAULT_RADIUS, useZip} from './ZipSignup';

const MAX_DEVICES = 5; // the Firestore rules allow no more

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
function describeTest({devices, sent, email}) {
  const reached = [sent && plural(sent, 'device'), email].filter(Boolean).join(' and ');
  const lost = devices > sent ? ` ${plural(devices - sent, 'device')} couldn't be reached. To fix a device, turn notifications off and on again there.` : '';
  return (reached ? `Test sent to ${reached}. Give it a minute${email ? ", and check your spam folder if the email isn't there" : ''}.` : 'The test reached nobody.') + lost;
}

export function AlertArea({user}) {
  const ref = doc(db, 'subscriptions', user.uid);
  const [saved, setSaved] = useState(undefined); // undefined: loading, null: alerts are off
  const [failed, setFailed] = useState(false), [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(''), [error, setError] = useState('');
  const [savedPlace, setSavedPlace] = useState(null);
  const {zip, setZip, place, problem} = useZip();
  const [radiusMiles, setRadius] = useState(DEFAULT_RADIUS), [email, setEmail] = useState(true);
  // This browser's own notification token, so turning it off here never touches someone's other devices.
  const [device, setDevice] = useState(''), [here, setHere] = useState(false);
  const [dropOthers, setDropOthers] = useState(false);
  const zipBox = useRef(null);

  function show(area) {
    setSaved(area);
    setZip(area?.zip || '');
    setRadius(area?.radiusMiles || DEFAULT_RADIUS);
    setEmail(area ? area.email : true);
    setDropOthers(false);
  }
  async function store({tokens, ...area}, wasOff) {
    const next = {...area, tokens, push: tokens.length > 0};
    await setDoc(ref, {...next, updatedAt: serverTimestamp()});
    setSavedPlace(await lookupZip(next.zip).catch(() => null));
    show(next);
    setMessage(wasOff ? "You're all set. Send yourself a test to see how an alert reaches you." : 'Your changes are saved.');
  }

  const load = useCallback(async () => {
    setFailed(false);
    let area;
    try { const found = await getDoc(ref); area = found.exists() ? found.data() : null; } catch { setFailed(true); return; }
    const pending = readPendingArea();
    clearPendingArea();
    if (pending && isZip(pending.zip) && !area) {
      // They typed a zip and signed in to get alerts for it. That's a yes, so finish it for them.
      try { await store({zip: pending.zip, radiusMiles: pending.radiusMiles, email: true, tokens: []}, true); return; } catch { /* fall through to the form, filled in */ }
    }
    show(area);
    if (area) lookupZip(area.zip).then(setSavedPlace, () => {});
    if (pending && pending.zip !== area?.zip) {
      setZip(pending.zip);
      if (area) setMessage(`Save to switch from ${area.zip} to ${pending.zip}.`);
    }
    const token = await thisDevice();
    setDevice(token);
    setHere(Boolean(token && area?.tokens.includes(token)));
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the dashboard is keyed by uid
  }, []);
  const started = useRef(false);
  useEffect(() => { if (!started.current) { started.current = true; load(); } }, [load]);

  const others = (saved?.tokens || []).filter((token) => token !== device);
  const hereSaved = Boolean(device && saved?.tokens.includes(device));
  const changed = !saved || zip !== saved.zip || radiusMiles !== saved.radiusMiles || email !== saved.email || here !== hereSaved || dropOthers;

  async function save(event) {
    event.preventDefault();
    setMessage(''); setError('');
    if (!isZip(zip) || problem) { setError(problem || 'Enter your 5-digit zip code.'); zipBox.current.focus(); return; }
    if (!email && !here && (dropOthers || !others.length)) { setError('Choose at least one way to reach you, or use "Stop alerts".'); return; }
    setBusy(true);
    try {
      let mine = '';
      if (here) {
        try { mine = await enablePush(); setDevice(mine); } catch (reason) {
          setError(PUSH_ERRORS[reason.message] || "Notifications couldn't be turned on for this device. Try again, or use email alerts.");
          return;
        }
      }
      const keep = dropOthers ? [] : others.filter((token) => token !== mine);
      await store({zip, radiusMiles, email, tokens: [...keep, ...(mine ? [mine] : [])].slice(-MAX_DEVICES)}, !saved);
    } catch { setError("Your alert area couldn't be saved. Check your connection and try again."); } finally { setBusy(false); }
  }
  async function stop() {
    if (!window.confirm('Stop all missing-child alerts for this account, on every device?')) return;
    setBusy(true); setMessage(''); setError('');
    try { await deleteDoc(ref); show(null); setHere(false); setMessage('Alerts stopped. You can turn them back on anytime.'); }
    catch { setError("Alerts couldn't be stopped. Check your connection and try again."); } finally { setBusy(false); }
  }
  async function test() {
    setBusy(true); setMessage('Sending a test…'); setError('');
    try { setMessage(describeTest(await callFunction('sendTestAlert'))); }
    catch (reason) { setMessage(''); setError(/failed-precondition|resource-exhausted/.test(reason.code) ? reason.message : "The test couldn't be sent. Please try again in a minute."); } finally { setBusy(false); }
  }

  if (failed) return <div className="profile-card alert-area" role="alert"><h2>My alert area</h2><p>Your alert area couldn't load, but nothing has changed. Check your connection.</p><button className="button small" onClick={load}>Try again</button></div>;
  if (saved === undefined) return <div className="profile-card alert-area"><h2>My alert area</h2><p role="status">Loading your alert area…</p></div>;
  return <form className="profile-card alert-area" onSubmit={save} noValidate>
    <h2><BellRing size={22} aria-hidden="true"/> My alert area</h2>
    <p className="area-status">{saved ? <><strong>Alerts are on</strong> for {areaName(saved, savedPlace)}.</> : <><strong>Alerts are off.</strong> Enter your zip code to turn them on.</>}</p>
    <div className="area-row">
      <div><label htmlFor="zip">Zip code</label>
        <input id="zip" ref={zipBox} inputMode="numeric" autoComplete="postal-code" maxLength={5} value={zip} onChange={(event) => setZip(event.target.value)} aria-invalid={Boolean(problem)} aria-describedby="zip-note"/>
        <p id="zip-note" className={problem ? 'field-error' : 'hint'} aria-live="polite">{problem || (place ? `${place.city}, ${place.state}` : '')}</p></div>
      <div><label htmlFor="radius">Watch within</label>
        <select id="radius" value={radiusMiles} onChange={(event) => setRadius(Number(event.target.value))}>{[10, 25, 50, 100].map((m) => <option key={m} value={m}>{m} miles</option>)}</select></div>
    </div>
    <fieldset><legend>How should we reach you?</legend>
      <label className="check"><input type="checkbox" checked={email} onChange={(event) => setEmail(event.target.checked)}/> Email to {user.email}</label>
      <label className="check"><input type="checkbox" checked={here} onChange={(event) => setHere(event.target.checked)}/> Notifications on this device</label>
      {others.length > 0 && <label className="check sub-check"><input type="checkbox" checked={!dropOthers} onChange={(event) => setDropOthers(!event.target.checked)}/> Notifications on {plural(others.length, 'other device')}</label>}
      {needsHomeScreen() && <p className="hint">On iPhone, notifications need the Home Screen app. Tap Share, then "Add to Home Screen", and open FindTheBabies from there.</p>}
    </fieldset>
    {error && <p role="alert" className="alert">{error}</p>}
    <div className="form-actions">
      <button className="button" disabled={busy || !changed} type="submit">{!saved ? 'Start alerts' : changed ? 'Save changes' : 'Saved'}</button>
      {saved && <button type="button" className="button outline" disabled={busy || changed} onClick={test}><Send size={17} aria-hidden="true"/> Send me a test</button>}
      {saved && <button type="button" className="text-button" disabled={busy} onClick={stop}>Stop alerts</button>}
    </div>
    <p role="status" className="form-message">{message}</p>
  </form>;
}
