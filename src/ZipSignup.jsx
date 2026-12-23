import React, {useEffect, useId, useRef, useState} from 'react';
import {isZip, lookupZip, miles} from './lib/zip';
import {Link} from './router';
import {WAITING} from './useSession';

// The last zip someone typed, so the next page's zip box starts with it. Kept in memory only.
let lastZip = '';

// A zip code box's state. place: undefined until checked (or offline), null if we don't know the zip.
export function useZip() {
  const [zip, setZip] = useState(lastZip);
  const [checked, setChecked] = useState({});
  useEffect(() => {
    if (!isZip(zip)) return undefined;
    let current = true;
    const done = (place) => {
      if (place) lastZip = zip;
      if (current) setChecked({zip, place});
    };
    lookupZip(zip).then(done, () => done(undefined));
    return () => { current = false; };
  }, [zip]);
  const known = isZip(zip) && checked.zip === zip;
  return {
    zip, place: known ? checked.place : undefined, checking: isZip(zip) && !known,
    setZip: (value) => setZip(value.replace(/\D/g, '').slice(0, 5)),
    problem: known && checked.place === null ? "We don't recognize that zip code. Check it, or try one nearby." : '',
  };
}

// How far each alert is from a place: distance(alert) in miles, or null when we can't tell.
export function useDistance(alerts, place) {
  const [spots, setSpots] = useState({});
  useEffect(() => {
    if (!place || !alerts?.length) return undefined;
    let current = true;
    Promise.all(alerts.map(async (alert) => [alert.id, await lookupZip(alert.lastSeenZip).catch(() => null)]))
      .then((entries) => current && setSpots(Object.fromEntries(entries)));
    return () => { current = false; };
  }, [alerts, place]);
  return (alert) => (place && spots[alert.id] ? miles(place, spots[alert.id]) : null);
}

export const DEFAULT_RADIUS = 25;

// Type a zip, see the town and anything active nearby, then sign in once to finish.
export function ZipSignup({session, onStart, alerts}) {
  const {zip, setZip, place, problem} = useZip();
  const [asked, setAsked] = useState(false), [waiting, setWaiting] = useState(false);
  const id = useId(), input = useRef(null);
  const distance = useDistance(alerts, place);
  const nearby = place && alerts ? alerts.filter((alert) => (distance(alert) ?? Infinity) <= 50).length : 0;
  const error = problem || (asked && !isZip(zip) ? 'Enter your 5-digit zip code.' : '');
  const start = () => onStart({zip, radiusMiles: DEFAULT_RADIUS});

  function submit(event) {
    event.preventDefault();
    setAsked(true);
    if (!isZip(zip) || problem) return input.current.focus();
    // Google's window can only open from a tap, so if sign-in is still loading, offer the button once it's ready.
    return session.ready ? start() : setWaiting(true);
  }

  return <form className="zip-signup" onSubmit={submit} noValidate>
    <label htmlFor={id}>Get alerts near your zip code</label>
    <div className="zip-row">
      <input id={id} ref={input} inputMode="numeric" autoComplete="postal-code" placeholder="Zip code" maxLength={5} value={zip} onChange={(event) => setZip(event.target.value)}
        aria-invalid={Boolean(error)} aria-describedby={id + '-note'}/>
      <button className="button" type="submit" disabled={session.busy}>{session.busy ? WAITING : 'Get alerts'}</button>
    </div>
    <div id={id + '-note'} aria-live="polite">
      {error ? <p className="field-error">{error}</p>
        : place ? <p className="zip-place"><strong>{place.city}, {place.state}.</strong> {alerts && (nearby
          ? <>{nearby} active {nearby === 1 ? 'alert' : 'alerts'} within 50 miles. <Link to="/alerts">See {nearby === 1 ? 'it' : 'them'}</Link></>
          : 'No active alerts here within 50 miles.')}</p>
        : <p className="hint">Free. We'll email you when we post an official alert within {DEFAULT_RADIUS} miles. You sign in with Google to finish.</p>}
    </div>
    {waiting && <p><button className="button" type="button" disabled={!session.ready || session.busy} onClick={start}>{session.busy ? WAITING : session.ready ? 'Continue with Google' : 'Getting sign-in ready…'}</button></p>}
  </form>;
}
