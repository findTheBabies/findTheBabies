import React, {useEffect, useState} from 'react';
import {BellRing} from 'lucide-react';
import {doc, getDoc} from 'firebase/firestore/lite';
import {db} from './firebase';
import {lookupZip} from './lib/zip';
import {Link} from './router';
import {ZipSignup} from './ZipSignup';

export const areaName = ({zip, radiusMiles}, place) => `${radiusMiles} miles around ${place ? `${place.city}, ${place.state} ` : ''}${zip}`;

// The member's saved alert area. undefined: checking, null: none (or not signed in).
export function useMyArea(user) {
  const [area, setArea] = useState(undefined);
  useEffect(() => {
    setArea(user ? undefined : null);
    if (!user) return undefined;
    let current = true;
    getDoc(doc(db, 'subscriptions', user.uid)).then((found) => current && setArea(found.exists() ? found.data() : null), () => current && setArea(null));
    return () => { current = false; };
  }, [user]);
  return area;
}

// The sign-up box, or for members who already have an alert area, what they're signed up for.
export function AlertSignup({area, session, onStart, alerts}) {
  const [place, setPlace] = useState(null);
  useEffect(() => {
    if (!area) return undefined;
    let current = true;
    lookupZip(area.zip).then((found) => current && setPlace(found), () => {});
    return () => { current = false; };
  }, [area]);

  if (session.user && area === undefined) return <p className="my-area" role="status">Checking your alert area…</p>;
  if (!area) return <ZipSignup session={session} onStart={onStart} alerts={alerts}/>;
  return <div className="my-area"><BellRing size={22} aria-hidden="true"/>
    <p><strong>Your alerts are on.</strong> You're watching {areaName(area, place)}.</p>
    <Link className="button small" to="/dashboard#alert-area">Change</Link></div>;
}
