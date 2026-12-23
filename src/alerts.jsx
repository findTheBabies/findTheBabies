import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {collection, doc, getDoc, getDocs, limit, orderBy, query, where} from 'firebase/firestore/lite';
import {ArrowUpRight, Clock, Copy, MapPin, Phone, Printer, RefreshCw, Share2, ShieldCheck, Siren} from 'lucide-react';
import {AlertSignup, useMyArea} from './AlertSignup';
import {brand, db} from './firebase';
import {TYPES} from './lib/alert-form';
import {STATES} from './lib/states';
import {seenAgo, seenDate, seenFull} from './lib/time';
import {milesAway} from './lib/zip';
import {Link} from './router';
import {useDistance, useZip} from './ZipSignup';

const SITE = `https://${brand.domain}`;
export const isLive = (alert) => alert.status === 'active' && (alert.expiresAt?.toMillis?.() || 0) > Date.now();
export const callLink = (phone) => {
  const digits = (phone.match(/\+?[\d().\s-]{3,}/)?.[0] || phone).replace(/\D/g, '');
  return 'tel:' + (digits.length === 10 ? '+1' : digits.length === 11 ? '+' : '') + digits;
};

const FRESH_MS = 60000;
let cache = {alerts: null, at: 0};

// Active alerts, newest first. Checks again when someone comes back to the page or gets signal,
// because the Home Screen app has no reload button.
export function useActiveAlerts() {
  const [state, setState] = useState({...cache, failed: false, loading: false});
  const reload = useCallback(async () => {
    setState((now) => ({...now, loading: true}));
    try {
      const found = await getDocs(query(collection(db, 'alerts'), where('status', '==', 'active'), orderBy('createdAt', 'desc'), limit(60)));
      cache = {alerts: found.docs.map((d) => ({id: d.id, ...d.data()})), at: Date.now()};
      setState({...cache, failed: false, loading: false});
    } catch { setState((now) => ({...now, failed: true, loading: false})); }
  }, []);
  useEffect(() => {
    const check = () => { if (document.visibilityState === 'visible' && Date.now() - cache.at > FRESH_MS) reload(); };
    check();
    document.addEventListener('visibilitychange', check);
    window.addEventListener('online', reload);
    return () => { document.removeEventListener('visibilitychange', check); window.removeEventListener('online', reload); };
  }, [reload]);
  const alerts = useMemo(() => state.alerts && state.alerts.filter(isLive), [state.alerts]);
  return {...state, alerts, reload};
}

function AlertPhoto({alert, size = 'card'}) {
  const [broken, setBroken] = useState(false);
  if (!alert.photoUrl || broken) return size === 'card' ? <div className="alert-photo card empty" aria-hidden="true"><Siren size={28}/></div> : null;
  return <img className={'alert-photo ' + size} src={alert.photoUrl} alt={'Photo of ' + alert.childName} loading={size === 'card' ? 'lazy' : 'eager'} referrerPolicy="no-referrer" onError={() => setBroken(true)}/>;
}

export function AlertCard({alert, distance = null, preview = false, heading: Heading = 'h3'}) {
  const inside = <>
    <AlertPhoto alert={alert}/>
    <div>
      <span className={'type-tag ' + alert.alertType}>{TYPES[alert.alertType]}</span>
      <Heading className="alert-name">{alert.childName}, {alert.age}</Heading>
      <p><MapPin size={16} aria-hidden="true"/> {alert.lastSeenCity}, {alert.lastSeenState}</p>
      <p><Clock size={16} aria-hidden="true"/> Last seen {seenDate(alert)}</p>
      {distance !== null && <p className="alert-distance">{milesAway(distance)}</p>}
    </div>
  </>;
  return preview ? <div className="alert-card">{inside}</div> : <Link className="alert-card" to={'/alerts/' + alert.id}>{inside}</Link>;
}

export function OfficialLinks({children}) {
  return <ul className="official-links">{children}{brand.official.map(([title, text, url]) => <li key={url}>
    <a href={url} target="_blank" rel="noreferrer">{title} <ArrowUpRight size={16} aria-hidden="true"/></a><span>{text}</span>
  </li>)}</ul>;
}

function LoadProblem({reload, loading}) {
  return <div className="load-problem" role="alert">
    <p><strong>Alerts couldn't load.</strong> Check your connection and try again. If you see a missing child, call 911.</p>
    <button className="button small" onClick={reload} disabled={loading}><RefreshCw size={16} aria-hidden="true"/> {loading ? 'Trying…' : 'Try again'}</button>
  </div>;
}

// An empty list here doesn't mean nobody is missing, so say so and point to the full lists.
function NothingPosted({where: area = '', heading: Heading = 'h3'}) {
  return <div className="nothing-posted">
    <Heading className="alert-name">No alerts are posted here{area} right now</Heading>
    <p>That doesn't mean no child is missing. These official lists are always current:</p>
    <OfficialLinks/>
  </div>;
}

export function AlertsPreview({feed}) {
  const {alerts, failed, reload, loading} = feed;
  return <section id="alerts" className="wrap page-section">
    <div className="section-head">
      <h2>Active alerts</h2>
      {alerts?.length > 3 && <Link className="text-button" to="/alerts">See all {alerts.length} alerts</Link>}
    </div>
    {failed && !alerts ? <LoadProblem reload={reload} loading={loading}/>
      : !alerts ? <p className="muted" role="status">Loading alerts…</p>
      : alerts.length === 0 ? <NothingPosted/>
      : <div className="alert-grid">{alerts.slice(0, 3).map((alert) => <AlertCard key={alert.id} alert={alert}/>)}</div>}
  </section>;
}

export function AlertsPage({session, onStart}) {
  const {alerts, failed, loading, at, reload} = useActiveAlerts();
  const [state, setState] = useState('');
  const {zip, setZip, place, problem} = useZip();
  const area = useMyArea(session.user);
  // Members see the alerts closest to their own area first.
  useEffect(() => { if (area && !zip) setZip(area.zip); }, [area]); // eslint-disable-line react-hooks/exhaustive-deps
  const distance = useDistance(alerts, place);
  const states = [...new Set((alerts || []).map((alert) => alert.lastSeenState))].sort();
  const shown = (alerts || []).filter((alert) => !state || alert.lastSeenState === state)
    .map((alert) => ({alert, away: distance(alert)}))
    .sort((a, b) => (place ? (a.away ?? Infinity) - (b.away ?? Infinity) : 0));
  return <section className="wrap alerts-page">
    <h1>{alerts?.length ? 'Have you seen these children?' : 'Active alerts'}</h1>
    <p className="lead">Every alert here comes from law enforcement or the National Center for Missing &amp; Exploited Children (NCMEC). If you see one of these children, <a href="tel:911">call 911</a>.</p>
    {alerts?.length > 0 && <>
      <div className="alerts-toolbar">
        <div><label htmlFor="near">Closest to</label>
          <input id="near" inputMode="numeric" autoComplete="postal-code" placeholder="Zip code" maxLength={5} value={zip} onChange={(event) => setZip(event.target.value)} aria-invalid={Boolean(problem)} aria-describedby="near-note"/></div>
        {states.length > 1 && <div><label htmlFor="state-filter">State</label>
          <select id="state-filter" value={state} onChange={(event) => setState(event.target.value)}>
            <option value="">All states</option>
            {states.map((code) => <option key={code} value={code}>{STATES[code] || code}</option>)}
          </select></div>}
      </div>
      <p id="near-note" className={problem ? 'field-error' : 'hint'} role="status">{problem || (place ? `Closest to ${place.city}, ${place.state} first.` : '')}</p>
    </>}
    {failed && !alerts ? <LoadProblem reload={reload} loading={loading}/>
      : !alerts ? <p className="muted" role="status">Loading alerts…</p>
      : shown.length === 0 ? <NothingPosted heading="h2" where={state && ` for ${STATES[state]}`}/>
      : <div className="alert-grid">{shown.map(({alert, away}) => <AlertCard key={alert.id} heading="h2" alert={alert} distance={away}/>)}</div>}
    {alerts && <p className="checked"><button className="text-button" onClick={reload} disabled={loading}><RefreshCw size={16} aria-hidden="true"/> {loading ? 'Checking…' : 'Check for new alerts'}</button>
      <span role="status">{failed ? "Couldn't check just now. This list may be out of date." : `Last checked ${new Date(at).toLocaleTimeString('en-US', {hour: 'numeric', minute: '2-digit'})}`}</span></p>}
    <div className="alerts-signup"><AlertSignup key={place ? zip : ''} area={area} session={session} onStart={onStart} alerts={alerts}/></div>
    {alerts?.length > 0 && <div className="more-lists"><h2>Other official help</h2><OfficialLinks/></div>}
  </section>;
}

// A description often ends with the investigating agency's number, so let people tap it.
export function Description({text}) {
  return text.split(/(\(?\b\d{3}\)?[-. ]\d{3}[-.]\d{4}\b)/).map((part, i) => (i % 2 ? <a key={i} href={callLink(part)}>{part}</a> : part));
}

// What "Print a poster" prints: one page, readable from a few steps away. Paper can't update itself,
// so it gives the date instead of "today", and says where to check that the alert is still active.
function Poster({alert, url}) {
  const long = alert.description.length > 320, description = <p className="poster-text"><Description text={alert.description}/></p>;
  return <div className={'poster print-only' + (long ? ' long' : '') + (alert.photoUrl ? '' : ' no-photo')}>
    <p className="poster-type">{TYPES[alert.alertType]}</p>
    <div className="poster-body">
      <AlertPhoto alert={alert} size="poster"/>
      <div>
        <p className={'poster-name' + (alert.childName.length > 28 ? ' long' : '')}>{alert.childName}, {alert.age}</p>
        <p className="poster-seen">Last seen {seenFull(alert)} in {alert.lastSeenCity}, {alert.lastSeenState} {alert.lastSeenZip}</p>
        {!long && description}
      </div>
    </div>
    {long && description}
    <p className="poster-call">If you see this child, call 911<span>or {alert.contactPhone}</span></p>
    <p className="poster-foot"><strong>Case {alert.caseNumber}, {alert.sourceName}.</strong> Official alert: {alert.sourceUrl}<br/>Before sharing this poster, check that the alert is still active: {url}</p>
  </div>;
}

function postText(alert, url) {
  return `MISSING: ${alert.childName}, age ${alert.age}. Last seen in ${alert.lastSeenCity}, ${alert.lastSeenState} on ${seenDate(alert)}. `
    + `If you see this child, call 911 or ${alert.contactPhone} (case ${alert.caseNumber}). Official alert: ${alert.sourceUrl} Details: ${url}`;
}

export function AlertDetail({id}) {
  // undefined: loading, null: ended or never existed, 'offline': we couldn't find out
  const [alert, setAlert] = useState(undefined), [message, setMessage] = useState('');
  const load = useCallback(() => {
    setAlert(undefined);
    getDoc(doc(db, 'alerts', id)).then((found) => setAlert(found.exists() ? {id: found.id, ...found.data()} : null))
      // The rules hide ended alerts, which is a different answer from a dropped connection.
      .catch((error) => setAlert(error.code === 'permission-denied' ? null : 'offline'));
  }, [id]);
  useEffect(load, [load]);
  useEffect(() => { if (alert?.childName) document.title = `Missing: ${alert.childName}, ${alert.age} — ${brand.name}`; }, [alert]);

  if (alert === undefined) return <section className="wrap alerts-page"><h1>Missing child alert</h1><p role="status">Loading alert…</p><p>If a child is in danger, <a href="tel:911">call 911</a>.</p></section>;
  if (alert === 'offline') return <section className="wrap alerts-page"><h1>Missing child alert</h1><LoadProblem reload={load}/></section>;
  if (!alert || !isLive(alert)) return <section className="wrap centered-page">
    <ShieldCheck size={38} aria-hidden="true"/><h1>This alert is no longer active</h1>
    <p>It may have been resolved. To protect children's privacy, we take details down once an alert ends.</p>
    <Link className="button" to="/alerts">See active alerts</Link>
  </section>;

  const url = `${SITE}/alerts/${alert.id}`, tel = callLink(alert.contactPhone);
  const copy = async (text, done) => { try { await navigator.clipboard.writeText(text); setMessage(done); } catch { setMessage("Your browser didn't allow copying. Select the text below and copy it."); } };
  const share = async () => {
    if (navigator.share) { try { await navigator.share({title: `Missing: ${alert.childName}`, text: postText(alert, url), url}); return; } catch (error) { if (error.name === 'AbortError') return; } }
    copy(url, 'Link copied. Paste it anywhere to share.');
  };
  return <article className="wrap alert-detail">
    <Link className="text-button back no-print" to="/alerts">All alerts</Link>
    <div className={'alert-detail-grid no-print' + (alert.photoUrl ? '' : ' no-photo')}>
      <AlertPhoto alert={alert} size="large"/>
      <div>
        <span className={'type-tag ' + alert.alertType}>{TYPES[alert.alertType]}</span>
        <h1>{alert.childName}, {alert.age}</h1>
        <p className="last-seen"><strong>Last seen {seenAgo(alert)}</strong> in {alert.lastSeenCity}, {alert.lastSeenState} {alert.lastSeenZip}<br/>{seenFull(alert)}</p>
        <section className="seen-box" aria-labelledby="seen-title">
          <h2 id="seen-title">Have you seen this child?</h2>
          <p><strong>Call 911 if the child is in front of you or in danger.</strong> Otherwise call <a href={tel}>{alert.contactPhone}</a> and give case number <strong>{alert.caseNumber}</strong>.</p>
          <p>Note the time, the place, which way they went, and any vehicle. Keep your distance, and don't confront anyone or post guesses about suspects online.</p>
          <div className="call-buttons no-print">
            <a className="button alarm" href="tel:911"><Phone size={18} aria-hidden="true"/> Call 911</a>
            <a className="button outline" href={tel}><Phone size={18} aria-hidden="true"/> {alert.contactPhone}</a>
          </div>
        </section>
        {alert.description && <><h2 className="small-title">Description</h2><p className="description"><Description text={alert.description}/></p></>}
        <p className="source">Issued by {alert.sourceName}. <a href={alert.sourceUrl} target="_blank" rel="noreferrer">See the official alert<ArrowUpRight size={16} aria-hidden="true"/></a></p>
      </div>
    </div>
    <section className="share-kit no-print" aria-labelledby="share-heading">
      <h2 id="share-heading">Help spread the word</h2>
      <p className="muted">Please share only this official alert, without adding rumors or theories.</p>
      <div className="button-row">
        <button className="button" onClick={share}><Share2 size={18} aria-hidden="true"/> Share alert</button>
        <button className="button outline" onClick={() => copy(postText(alert, url), 'Post copied. Paste it into any social app.')}><Copy size={18} aria-hidden="true"/> Copy a post</button>
        <button className="button outline" onClick={() => window.print()}><Printer size={18} aria-hidden="true"/> Print a poster</button>
      </div>
      <p role="status" className="share-status">{message}</p>
      <p className="post-preview">{postText(alert, url)}</p>
    </section>
    <p className="muted no-print">Is something here wrong or out of date? <a href={`mailto:${brand.contact}?subject=${encodeURIComponent('Alert correction: ' + url)}`}>Tell us</a> and we'll check it against the official alert.</p>
    <Poster alert={alert} url={url}/>
    <div className="call-bar no-print">
      <a className="button alarm" href="tel:911"><Phone size={18} aria-hidden="true"/> Call 911</a>
      <a className="button outline" href={tel}>Tip line</a>
      <button className="button outline" onClick={share}><Share2 size={18} aria-hidden="true"/> Share</button>
    </div>
  </article>;
}
