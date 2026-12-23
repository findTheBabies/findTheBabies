import React, {useCallback, useEffect, useRef, useState} from 'react';
import {ArrowUpRight, ClipboardPaste, Plus, RefreshCw, Trash2} from 'lucide-react';
import {addDoc, collection, deleteDoc, deleteField, doc, getDoc, getDocs, limit, orderBy, query, serverTimestamp, updateDoc} from 'firebase/firestore/lite';
import {AlertCard, Description, isLive} from './alerts';
import {callFunction, db} from './firebase';
import {alertFields, checkForm, emptyForm, fillForm, formFromAlert, LABELS, RADII, sameChild, TYPES} from './lib/alert-form';
import {parseOfficialAlert} from './lib/parse-alert';
import {STATES} from './lib/states';
import {day, TIME_ZONES, zoneForPlace} from './lib/time';
import {lookupZip, zipForCity} from './lib/zip';
import {NewsletterAdmin} from './newsletter/Newsletter';
import {Link} from './router';

const DAY_MS = 86400000;
const people = (n) => `${n} ${n === 1 ? 'member' : 'members'}`;
const inDays = (days) => new Date(Date.now() + days * DAY_MS);

// An alert being written survives a refresh or an accidental tap on Back, in this tab only.
const DRAFT = 'alert-draft';
const readDraft = () => { try { return JSON.parse(sessionStorage.getItem(DRAFT)); } catch { return null; } };
const keepDraft = (form) => { try { if (form) sessionStorage.setItem(DRAFT, JSON.stringify(form)); else sessionStorage.removeItem(DRAFT); } catch { /* typing still works without it */ } };

function Field({name, form, set, error, note, optional, children, ...props}) {
  const id = 'f-' + name, noteId = id + '-note';
  const shared = {id, name, value: form[name], onChange: (event) => set({[name]: event.target.value}), 'aria-invalid': Boolean(error), 'aria-describedby': error || note ? noteId : undefined};
  return <div className="field">
    <label htmlFor={id}>{LABELS[name]}{optional && <span className="optional"> (optional)</span>}</label>
    {children ? <select {...shared} {...props}>{children}</select> : props.rows ? <textarea {...shared} {...props}/> : <input {...shared} {...props}/>}
    {(error || note) && <p id={noteId} className={error ? 'field-error' : 'hint'}>{error || note}</p>}
  </div>;
}

// Each step replaces the one before it, so say where you are now to people using a keyboard or a screen reader.
function Announced({as: Tag = 'h2', ...props}) {
  const step = useRef(null);
  useEffect(() => { step.current.focus(); }, []);
  return <Tag ref={step} tabIndex={-1} {...props}/>;
}

function PasteBox({childName, onFill}) {
  const [text, setText] = useState(''), [result, setResult] = useState(''), [asking, setAsking] = useState(false);
  function fill(isSameChild) {
    const found = parseOfficialAlert(text);
    if (!Object.keys(found).some((name) => name !== 'alertType')) return setResult("We couldn't find any alert details in that text. Copy the whole alert page and paste it again, or fill in the form yourself.");
    const message = onFill(found, isSameChild);
    if (message) setText('');
    setAsking(!message);
    return setResult(message);
  }
  return <div className="paste-box">
    <label htmlFor="paste">Start from the official alert</label>
    <p className="hint">Open the NCMEC poster or police notice, select everything on the page, copy it, and paste it here.</p>
    <textarea id="paste" rows={3} value={text} onChange={(event) => { setText(event.target.value); setAsking(false); }} placeholder="Paste the alert text or an NCMEC poster link"/>
    {asking ? <div role="group" aria-labelledby="paste-question">
      <Announced as="p" id="paste-question"><strong>Is this about {childName.trim() || 'the same child'}?</strong> We can't tell from the text.</Announced>
      <div className="form-actions"><button type="button" className="button small" onClick={() => fill(true)}>Yes, add it</button><button type="button" className="button small outline" onClick={() => fill(false)}>No, start a new alert</button></div>
    </div> : <button type="button" className="button small" disabled={!text.trim()} onClick={() => fill()}><ClipboardPaste size={17} aria-hidden="true"/> Fill in the form</button>}
    <p role="status" className="hint">{result}</p>
  </div>;
}

// How many members this alert would notify. It asks the same code that sends the real thing.
function useReach(zip, radiusMiles) {
  const [reach, setReach] = useState(undefined); // undefined: checking, 'unknown': couldn't check
  useEffect(() => {
    let current = true;
    setReach(undefined);
    callFunction('alertReach', {zip, radiusMiles: Number(radiusMiles)}).then((found) => current && setReach(found.near), () => current && setReach('unknown'));
    return () => { current = false; };
  }, [zip, radiusMiles]);
  return reach;
}

function Preview({form, editing, busy, error, onBack, onPublish}) {
  const [checked, setChecked] = useState(false);
  const reach = useReach(form.lastSeenZip, form.radiusMiles);
  const alert = {id: 'preview', ...alertFields(form)};
  const counted = reach && reach !== 'unknown';
  return <div className="profile-card alert-preview">
    <Announced>{editing ? 'Check your changes' : 'Check it before it goes out'}</Announced>
    <AlertCard alert={alert} preview/>
    {alert.description && <p className="description"><Description text={alert.description}/></p>}
    {!editing && <>
      <h3>Who gets notified</h3>
      <p role="status">{reach === undefined ? 'Counting members in range…'
        : counted && reach.members ? <><strong>{people(reach.members)}</strong> within {form.radiusMiles} miles of {form.lastSeenZip}: {reach.email} by email, {reach.device} on their devices.</>
        : counted ? <>Nobody has signed up within {form.radiusMiles} miles of {form.lastSeenZip} yet. The alert will still appear on the site for anyone to see and share.</>
        : "We couldn't count members right now. You can still publish."}</p>
      <div className="notification-sample"><strong>Missing child near you: {alert.childName}, {alert.age}</strong><span>Last seen in {alert.lastSeenCity}, {alert.lastSeenState} (about 12 mi away). If you see this child, call 911.</span></div>
      <p className="hint">Notifications go out as soon as you publish and can't be taken back. You can correct the alert page afterward.</p>
    </>}
    <label className="check"><input type="checkbox" checked={checked} onChange={(event) => setChecked(event.target.checked)}/>
      <span>I checked every detail against the <a href={form.sourceUrl} target="_blank" rel="noreferrer">official alert<ArrowUpRight size={15} aria-hidden="true"/></a></span></label>
    {error && <p role="alert" className="alert">{error}</p>}
    <div className="form-actions">
      <button className="button" disabled={!checked || busy} onClick={onPublish}>{busy ? 'Saving…' : editing ? 'Save changes' : counted && reach.members ? `Publish and notify ${people(reach.members)}` : 'Publish alert'}</button>
      <button className="button outline" disabled={busy} onClick={onBack}>Keep editing</button>
    </div>
  </div>;
}

function AlertForm({user, editing, onDone, onCancel, onClear}) {
  const [form, setForm] = useState(() => (editing ? formFromAlert(editing) : {...emptyForm, ...readDraft()}));
  const [restored, setRestored] = useState(() => !editing && Boolean(readDraft()));
  const [errors, setErrors] = useState({}), [previewing, setPreviewing] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const [place, setPlace] = useState(undefined);
  const [filled, setFilled] = useState(restored); // text was pasted into this form before
  const box = useRef(null);
  const empty = JSON.stringify(form) === JSON.stringify(emptyForm);

  const set = useCallback((changes, stillFits = () => true) => {
    // A new zip may be on a different clock, so its time zone is worked out again.
    setForm((now) => (stillFits(now) ? {...now, ...('lastSeenZip' in changes ? {timeZone: ''} : {}), ...changes} : now));
    setErrors((now) => Object.fromEntries(Object.entries(now).filter(([name]) => !(name in changes))));
  }, []);
  useEffect(() => { if (!editing) keepDraft(empty ? null : form); }, [form, editing, empty]);

  // The zip fills in the town and the clock; a town and state fill in the zip.
  useEffect(() => {
    if (!/^\d{5}$/.test(form.lastSeenZip)) { setPlace(undefined); return undefined; }
    let current = true;
    lookupZip(form.lastSeenZip).then((found) => {
      if (!current) return;
      setPlace(found);
      if (found) setForm((now) => ({...now, lastSeenCity: now.lastSeenCity || found.city, lastSeenState: now.lastSeenState || found.state, timeZone: now.timeZone || zoneForPlace(found)}));
    }, () => current && setPlace(undefined));
    return () => { current = false; };
  }, [form.lastSeenZip]);
  async function findZip(city = form.lastSeenCity, state = form.lastSeenState, zip = form.lastSeenZip) {
    if (zip || !city || !state) return;
    const found = await zipForCity(city, state).catch(() => '');
    // The form can move on to another child while we look, so only fill in the town we looked up.
    if (found) set({lastSeenZip: found}, (now) => !now.lastSeenZip && now.lastSeenCity === city && now.lastSeenState === state);
  }
  // Returns what to tell the admin, or nothing when they first need to say whether it's the same child.
  function fill(found, isSameChild = sameChild(form, found, filled)) {
    if (isSameChild === undefined) return '';
    const {form: next, names, needsLink} = fillForm(form, found, isSameChild);
    setForm(next); setErrors({}); setFilled(true);
    if (!isSameChild) setRestored(false);
    findZip(next.lastSeenCity, next.lastSeenState, next.lastSeenZip);
    const cleared = isSameChild ? '' : needsLink ? "This is another child in the same case, so we cleared the first child's details. Add the link to this child's own poster. "
      : 'This is a different alert, so we cleared the old details first. ';
    return `${cleared}Filled in ${names.map((name) => LABELS[name].toLowerCase()).join(', ')}. Check each one against the official alert.`;
  }
  function clear() {
    if (!window.confirm('Clear everything in this form?')) return;
    keepDraft(null);
    onClear();
  }

  function review(event) {
    event.preventDefault();
    const problems = checkForm(form, place);
    setErrors(problems);
    const firstProblem = Object.keys(LABELS).find((name) => problems[name]);
    if (firstProblem) return box.current.elements['f-' + firstProblem].focus();
    setError('');
    return setPreviewing(true);
  }
  async function publish() {
    setBusy(true); setError('');
    const fields = alertFields(form);
    try {
      if (editing) {
        await updateDoc(doc(db, 'alerts', editing.id), {...fields, ...(fields.timeZone ? {} : {timeZone: deleteField()}), updatedAt: serverTimestamp()});
        onDone(`Saved your changes to ${fields.childName}'s alert.`);
      } else {
        const added = await addDoc(collection(db, 'alerts'), {...fields, status: 'active', createdBy: user.uid, createdAt: serverTimestamp(), updatedAt: serverTimestamp(), expiresAt: inDays(Number(form.days))});
        keepDraft(null);
        onDone(`${fields.childName}'s alert is live.`, added.id);
      }
    } catch { setError(editing ? "Your changes couldn't be saved. Check your connection and try again." : "The alert wasn't published, and nobody was notified. Check your connection and try again."); setBusy(false); }
  }

  if (previewing) return <Preview form={form} editing={editing} busy={busy} error={error} onBack={() => setPreviewing(false)} onPublish={publish}/>;
  const field = (name, props) => <Field name={name} form={form} set={set} error={errors[name]} {...props}/>;
  const needs = Object.keys(errors).length;
  return <form ref={box} className="profile-card alert-form" onSubmit={review} noValidate>
    <Announced>{editing ? `Edit ${editing.childName}'s alert` : 'Post an alert'}</Announced>
    <p className="hint">Only post alerts issued by law enforcement, NCMEC, or a state clearinghouse.</p>
    {restored && <p className="hint">We kept the alert you were writing. <button type="button" className="text-button" onClick={clear}>Clear the form</button></p>}
    {!editing && <PasteBox childName={form.childName} onFill={fill}/>}

    <fieldset><legend>The child</legend><div className="form-grid">
      {field('childName', {maxLength: 100, autoComplete: 'off'})}
      {field('age', {inputMode: 'numeric', maxLength: 2, note: 'Use 0 for a baby under 1.'})}
      {field('alertType', {children: Object.entries(TYPES).map(([value, label]) => <option key={value} value={value}>{label}</option>)})}
      {field('photoUrl', {type: 'url', maxLength: 500, optional: true, placeholder: 'https://', note: "Use a photo the police or clearinghouse published. NCMEC's terms don't allow linking to its photos without permission."})}
    </div>
    {field('description', {rows: 3, maxLength: 1000, optional: true, placeholder: 'Height, hair, clothing, vehicle…'})}
    </fieldset>

    <fieldset><legend>Last seen</legend><div className="form-grid">
      {field('lastSeenDate', {type: 'date', max: '2100-01-01'})}
      {field('lastSeenTime', {type: 'time', optional: true, note: "Leave empty if the alert doesn't give a time."})}
      {field('lastSeenCity', {maxLength: 100, autoComplete: 'off', onBlur: () => findZip()})}
      {field('lastSeenState', {onBlur: () => findZip(), children: [<option key="" value="">Choose…</option>, ...Object.entries(STATES).map(([code, name]) => <option key={code} value={code}>{name}</option>)]})}
      {field('lastSeenZip', {inputMode: 'numeric', maxLength: 5, autoComplete: 'off', note: place ? `${place.city}, ${place.state}. We measure distance from here.` : 'Decides who gets notified. We fill it in from the city if we can.'})}
      {form.lastSeenTime && field('timeZone', {children: [<option key="" value="">Choose…</option>, ...Object.entries(TIME_ZONES).map(([zone, label]) => <option key={zone} value={zone}>{label}</option>)]})}
    </div></fieldset>

    <fieldset><legend>Official source</legend><div className="form-grid">
      {field('sourceName', {maxLength: 100, placeholder: 'NCMEC, Springfield Police Department…'})}
      {field('caseNumber', {maxLength: 60, autoComplete: 'off'})}
      {field('contactPhone', {type: 'tel', maxLength: 30, note: 'The number people should call with a tip.'})}
      {field('sourceUrl', {type: 'url', maxLength: 500, placeholder: 'https://', note: /^https:\/\/\S+$/.test(form.sourceUrl) ? <a href={form.sourceUrl} target="_blank" rel="noreferrer">Open it and check it's the same child<ArrowUpRight size={14} aria-hidden="true"/></a> : undefined})}
    </div></fieldset>

    {!editing && <fieldset><legend>Who hears about it, and for how long</legend><div className="form-grid">
      <div className="field"><label htmlFor="f-radiusMiles">Notify members within</label><select id="f-radiusMiles" value={form.radiusMiles} onChange={(event) => set({radiusMiles: Number(event.target.value)})}>{RADII.map((m) => <option key={m} value={m}>{m} miles</option>)}</select></div>
      <div className="field"><label htmlFor="f-days">Take it down after</label><select id="f-days" value={form.days} onChange={(event) => set({days: Number(event.target.value)})}>{[7, 14, 30].map((d) => <option key={d} value={d}>{d} days</option>)}</select></div>
    </div></fieldset>}

    {needs > 0 && <p role="alert" className="alert">{needs === 1 ? 'One detail needs' : `${needs} details need`} attention. {needs === 1 ? "It's" : "They're"} marked in red above.</p>}
    <div className="form-actions"><button className="button" type="submit">Preview alert</button><button type="button" className="text-button" onClick={onCancel}>{editing ? 'Cancel' : 'Back to posted alerts'}</button>
      {!editing && !empty && <button type="button" className="text-button" onClick={clear}>Clear the form</button>}</div>
  </form>;
}

function sentSummary(stats) {
  if (!stats?.finishedAt) return 'Sending notifications…';
  if (stats.error === 'unknown-zip') return "Nobody was notified, because the zip code wasn't recognized. Close this alert and post it again with a nearby zip code.";
  if (!stats.recipients) return 'No members were in range to notify.';
  const failed = stats.pushFailed ? ` ${stats.pushFailed} device ${stats.pushFailed === 1 ? 'notification' : 'notifications'} didn't get through.` : '';
  return `Notified ${people(stats.recipients)}: ${stats.emailsQueued || 0} by email, ${stats.pushSent || 0} on devices.${failed}`;
}

function PostedAlert({alert, busy, onEdit, onExtend, onEnd}) {
  const live = isLive(alert), active = alert.status === 'active';
  return <li>
    <div>
      <p><Link to={'/alerts/' + alert.id}><strong>{alert.childName}, {alert.age}</strong></Link> {alert.lastSeenCity}, {alert.lastSeenState}</p>
      <p className="muted">{live ? `Up until ${day(alert.expiresAt)}.` : active ? `Came down on ${day(alert.expiresAt)}, but its photo and details are still stored.` : `${alert.status === 'found' ? 'Found safe' : 'Closed'}. Posted ${day(alert.createdAt)}.`} {sentSummary(alert.stats)}</p>
    </div>
    {active && <div className="admin-actions">
      <button className="button small light" disabled={busy} onClick={() => onEnd(alert, 'found')}>Found safe</button>
      {live && <button className="button small outline" disabled={busy} onClick={() => onEdit(alert)}>Edit</button>}
      <button className="button small outline" disabled={busy} onClick={() => onExtend(alert)}>{live ? 'Extend 14 days' : 'Put back up for 14 days'}</button>
      <button className="button small outline" disabled={busy} onClick={() => onEnd(alert, 'closed')}>Close</button>
    </div>}
  </li>;
}

function AlertsAdmin({user, startPosting}) {
  const [rows, setRows] = useState(null), [busy, setBusy] = useState(false), [error, setError] = useState(''), [message, setMessage] = useState('');
  const [writing, setWriting] = useState(startPosting || readDraft() ? {} : null); // {}: new alert, {alert}: editing one
  const [cleared, setCleared] = useState(0); // each clear starts a brand-new form
  const load = useCallback(async () => {
    try {
      const found = await getDocs(query(collection(db, 'alerts'), orderBy('createdAt', 'desc'), limit(50)));
      const list = await Promise.all(found.docs.map(async (d) => ({id: d.id, ...d.data(), stats: (await getDoc(doc(db, 'alertStats', d.id)).catch(() => null))?.data()})));
      setRows(list); setError('');
      return list;
    } catch { setError("Alerts couldn't load. Check your connection and try again."); return null; }
  }, []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { if (startPosting) setWriting((now) => now || {}); }, [startPosting]);
  function write(what) { setMessage(''); setWriting(what); window.scrollTo({top: 0}); }

  async function done(text, newId) {
    setWriting(null); setMessage(text);
    window.scrollTo({top: 0});
    let list = await load();
    // Sending takes a few seconds, so keep looking until this alert reports back.
    for (let i = 0; newId && i < 15 && !list?.find((row) => row.id === newId)?.stats?.finishedAt; i++) {
      await new Promise((resolve) => setTimeout(resolve, 2000));
      list = await load();
    }
  }
  async function change(alert, fields, text) {
    setBusy(true); setMessage(''); setError('');
    try { await updateDoc(doc(db, 'alerts', alert.id), {...fields, updatedAt: serverTimestamp()}); setMessage(text); await load(); }
    catch { setError(`${alert.childName}'s alert couldn't be changed. Check your connection and try again.`); } finally { setBusy(false); }
  }
  const extend = (alert) => change(alert, {expiresAt: inDays(14)}, `${alert.childName}'s alert will stay up until ${day(inDays(14))}. Nobody is notified again.`);
  const end = (alert, status) => window.confirm(`Mark ${alert.childName} as ${status === 'found' ? 'found safe' : 'closed'}? The alert comes down, and the photo and description are deleted.`)
    && change(alert, {status, photoUrl: '', description: ''}, `${alert.childName}'s alert is down, and the photo and description are deleted.`);

  const groups = rows && [
    ['Needs your attention', rows.filter((alert) => alert.status === 'active' && !isLive(alert))],
    ['Active', rows.filter(isLive)],
    ['Ended', rows.filter((alert) => alert.status !== 'active')],
  ].filter(([, list]) => list.length);
  if (writing) return <div className="admin-alerts" id="post"><AlertForm key={writing.alert?.id || 'new' + cleared} user={user} editing={writing.alert} onDone={done} onCancel={() => setWriting(null)} onClear={() => { setCleared((n) => n + 1); window.scrollTo({top: 0}); }}/></div>;
  return <div className="admin-alerts">
    {message && <p role="status" className="success">{message}</p>}
    <button className="button large" onClick={() => write({})}><Plus size={20} aria-hidden="true"/> Post an alert</button>
    <div className="section-head"><h2>Posted alerts</h2><button className="text-button" disabled={busy} onClick={load}><RefreshCw size={16} aria-hidden="true"/> Refresh</button></div>
    {error && <p role="alert" className="alert">{error}</p>}
    {!rows ? !error && <p className="muted" role="status">Loading alerts…</p> : !groups.length ? <p className="muted">You haven't posted any alerts yet.</p>
      : groups.map(([title, list]) => <section key={title} className={title === 'Needs your attention' ? 'needs-attention' : undefined}><h3>{title} ({list.length})</h3>
        <ul className="admin-alert-list">{list.map((alert) => <PostedAlert key={alert.id} alert={alert} busy={busy} onEdit={(a) => write({alert: a})} onExtend={extend} onEnd={end}/>)}</ul></section>)}
  </div>;
}

function Members() {
  const [totals, setTotals] = useState(undefined), [profiles, setProfiles] = useState(null), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const load = useCallback(async () => {
    setBusy(true); setError('');
    const [counted, listed] = await Promise.allSettled([callFunction('alertReach'), getDocs(collection(db, 'profiles'))]);
    setTotals(counted.status === 'fulfilled' ? counted.value : null);
    if (listed.status === 'fulfilled') setProfiles(listed.value.docs.map((d) => ({id: d.id, ...d.data()})).sort((a, b) => (b.updatedAt?.toMillis?.() || 0) - (a.updatedAt?.toMillis?.() || 0)));
    else setError("Member profiles couldn't load. Try again.");
    setBusy(false);
  }, []);
  useEffect(() => { load(); }, [load]);
  async function remove(profile) {
    if (!window.confirm(`Delete ${profile.displayName || 'this member'}'s saved dashboard profile? Their alerts and sign-in account stay.`)) return;
    setBusy(true);
    try { await deleteDoc(doc(db, 'profiles', profile.id)); setProfiles((now) => now.filter((p) => p.id !== profile.id)); } catch { setError("That profile couldn't be deleted. Try again."); } finally { setBusy(false); }
  }
  return <div className="admin-members">
    <div className="section-head"><h2>Who gets alerts</h2><button className="text-button" disabled={busy} onClick={load}><RefreshCw size={16} aria-hidden="true"/> Refresh</button></div>
    {totals === undefined ? <p className="muted" role="status">Counting members…</p>
      : totals === null ? <p className="muted">Member counts aren't available right now.</p>
      : totals.all.members === 0 ? <p>Nobody has set up an alert area yet. Share <strong>findthebabies.org</strong> to get your first neighbors watching.</p>
      : <><p><strong>{people(totals.all.members)}</strong> watching: {totals.all.email} by email, {totals.all.device} on their devices.</p>
        <ul className="state-counts">{totals.states.map(([state, n]) => <li key={state}>{STATES[state] || state} <strong>{n}</strong></li>)}</ul></>}
    <h2>Saved profiles</h2>
    <p className="hint">Members who filled in the optional profile on their dashboard. Sign-in accounts are managed in the Firebase console.</p>
    {error && <p role="alert" className="alert">{error}</p>}
    {profiles?.length === 0 && <p className="muted">No members have saved a profile yet.</p>}
    {profiles?.length > 0 && <ul className="admin-alert-list">{profiles.map((profile) => <li key={profile.id}>
      <div><p><strong>{profile.displayName || 'No name'}</strong></p><p className="muted">{profile.focus || 'No note'}. Updated {day(profile.updatedAt)}.</p></div>
      <button className="icon-button" aria-label={`Delete ${profile.displayName || profile.id}'s profile`} disabled={busy} onClick={() => remove(profile)}><Trash2 size={18} aria-hidden="true"/></button>
    </li>)}</ul>}
  </div>;
}

const TABS = {alerts: 'Alerts', members: 'Members', newsletter: 'Newsletter'};

export function AdminPage({session: {user}}) {
  const fromHash = () => { const hash = window.location.hash.slice(1); return {tab: TABS[hash] ? hash : 'alerts', post: hash === 'post'}; };
  const [{tab, post}, setView] = useState(fromHash);
  useEffect(() => {
    const follow = () => setView(fromHash());
    window.addEventListener('popstate', follow);
    window.addEventListener('hashchange', follow);
    return () => { window.removeEventListener('popstate', follow); window.removeEventListener('hashchange', follow); };
  }, []);
  function choose(next) {
    window.history.replaceState({}, '', next === 'alerts' ? '/admin' : '/admin#' + next);
    setView({tab: next, post: false});
  }
  return <div className="wrap admin-page">
    <h1>Site admin</h1>
    <div className="tabs" role="group" aria-label="Admin sections">{Object.entries(TABS).map(([name, label]) => <button key={name} type="button" aria-pressed={tab === name} onClick={() => choose(name)}>{label}</button>)}</div>
    {tab === 'alerts' ? <AlertsAdmin user={user} startPosting={post}/> : tab === 'members' ? <Members/> : <NewsletterAdmin user={user} region="us-west2"/>}
  </div>;
}
