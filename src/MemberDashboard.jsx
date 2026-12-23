import React, {useEffect, useState} from 'react';
import {ArrowUpRight, Bookmark, LogOut, Mail, MapPin, ShieldCheck, Siren, UserRound} from 'lucide-react';
import {deleteDoc, doc, getDoc, serverTimestamp, setDoc} from 'firebase/firestore/lite';
import {AlertArea} from './AlertArea';
import {useActiveAlerts} from './alerts';
import {brand, db} from './firebase';
import {Link} from './router';

function useProfile(user) {
  const blank = {displayName: user.displayName || '', focus: '', bookmarks: []};
  const ref = doc(db, 'profiles', user.uid);
  const [profile, setProfile] = useState(null), [busy, setBusy] = useState(false), [status, setStatus] = useState(''), [error, setError] = useState('');
  useEffect(() => {
    let current = true;
    getDoc(ref).then((found) => current && setProfile(found.exists() ? found.data() : blank))
      .catch(() => current && setError("Your saved resources and profile couldn't load. Refresh the page to try again."));
    return () => { current = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the dashboard is keyed by uid
  }, []);
  async function attempt(work, problem) {
    setBusy(true); setStatus(''); setError('');
    try { await work(); } catch { setError(problem); } finally { setBusy(false); }
  }
  const save = (next = profile) => attempt(async () => {
    await setDoc(ref, {displayName: next.displayName.trim(), focus: next.focus.trim(), bookmarks: next.bookmarks, updatedAt: serverTimestamp()});
    setProfile(next);
    setStatus('Saved to your account.');
  }, "Your changes couldn't be saved. Please try again.");
  const clear = () => window.confirm('Clear your saved resources and dashboard profile? Your alerts and sign-in account will remain.') && attempt(async () => {
    await deleteDoc(ref);
    setProfile(blank);
    setStatus('Dashboard data cleared.');
  }, "Your dashboard data couldn't be cleared. Please try again.");
  const toggle = (id) => save({...profile, bookmarks: profile.bookmarks.includes(id) ? profile.bookmarks.filter((x) => x !== id) : [...profile.bookmarks, id]});
  return {profile, setProfile, busy, status, error, save, clear, toggle};
}

function DashboardAlerts() {
  const {alerts, failed} = useActiveAlerts();
  return <section className="dashboard-panel" aria-labelledby="dashboard-alerts-title">
    <div className="dashboard-panel-heading">
      <div>
        <h2 id="dashboard-alerts-title">Active alerts</h2>
        <p>Recent official reports from across the U.S.</p>
      </div>
      <Siren size={21} aria-hidden="true"/>
    </div>
    {failed && !alerts ? <p className="muted" role="status">Alerts couldn't load. Check your connection.</p>
      : !alerts ? <p className="muted" role="status">Loading alerts…</p>
      : alerts.length === 0 ? <p className="dashboard-empty"><ShieldCheck size={20} aria-hidden="true"/> No alerts are posted here right now.</p>
      : <ul className="dashboard-alert-list">
        {alerts.slice(0, 3).map((alert) => <li key={alert.id}><Link to={'/alerts/' + alert.id}>
          <span><strong>{alert.childName}</strong><small><MapPin size={14} aria-hidden="true"/> {alert.lastSeenCity}, {alert.lastSeenState}</small></span>
        </Link></li>)}
      </ul>}
    <Link className="text-button" to="/alerts">View all alerts</Link>
  </section>;
}

function DashboardResources({bookmarks, busy, toggle}) {
  const saved = brand.resources.filter(([id]) => bookmarks.includes(id));
  const others = brand.resources.filter(([id]) => !bookmarks.includes(id));
  return <section id="dashboard-resources" className="dashboard-panel" aria-labelledby="dashboard-resources-title" tabIndex={-1}>
    <div className="dashboard-panel-heading">
      <div>
        <h2 id="dashboard-resources-title">Your resources</h2>
        <p>{saved.length ? `${saved.length} saved. Your bookmarks appear first.` : 'Bookmark resources for quick access.'}</p>
      </div>
      <Bookmark size={21} aria-hidden="true"/>
    </div>
    <div className="dashboard-resource-list">
      {[...saved, ...others].map(([id, title, description, href]) => {
        const selected = bookmarks.includes(id);
        return <article className="dashboard-resource" key={id}>
          <div>{href.startsWith('https:') ? <a href={href} target="_blank" rel="noreferrer">{title} <ArrowUpRight size={15} aria-hidden="true"/></a> : <Link to={href}>{title}</Link>}<p>{description}</p></div>
          <button type="button" className={'icon-button bookmark ' + (selected ? 'selected' : '')} aria-label={(selected ? 'Unsave ' : 'Save ') + title} aria-pressed={selected} disabled={busy} onClick={() => toggle(id)}>
            <Bookmark size={19} aria-hidden="true"/>
          </button>
        </article>;
      })}
    </div>
  </section>;
}

export function MemberDashboard({session}) {
  const {user, isAdmin, logout} = session;
  const {profile, setProfile, busy, status, error, save, clear, toggle} = useProfile(user);
  return <div className="wrap member-dashboard">
    <section className="dashboard-welcome" aria-labelledby="dashboard-title">
      <div>
        <p className="dashboard-label">Your dashboard</p>
        <h1 id="dashboard-title">Hello, {user.displayName?.split(' ')[0] || 'there'}.</h1>
        <p>Manage your local alerts and keep official resources within reach.</p>
      </div>
      <div className="dashboard-welcome-actions">
        {isAdmin ? <>
          <Link className="button dashboard-primary" to="/admin#post">Post an alert</Link>
          <Link className="button dashboard-secondary" to="/admin">Site admin</Link>
        </> : <Link className="button dashboard-primary" to="/dashboard#alert-area">Manage my alert area</Link>}
      </div>
    </section>
    {error && <p role="alert" className="alert">{error}</p>}

    <div className="dashboard-columns">
      <div className="dashboard-column">
        <div id="alert-area" tabIndex={-1}><AlertArea user={user}/></div>
        <DashboardAlerts/>
      </div>
      <div className="dashboard-column">
        {profile ? <DashboardResources bookmarks={profile.bookmarks} busy={busy} toggle={toggle}/>
          : !error && <p className="dashboard-panel muted" role="status">Loading your saved resources…</p>}
        <section className="dashboard-panel dashboard-newsletter" aria-labelledby="dashboard-newsletter-title">
          <Mail size={21} aria-hidden="true"/>
          <div><h2 id="dashboard-newsletter-title">Newsletter</h2><p>Choose whether to receive project updates by email.</p>
            <Link className="text-button" to="/newsletter">Manage newsletter</Link>
          </div>
        </section>
      </div>
    </div>

    <section id="dashboard-account" className="dashboard-account" aria-labelledby="dashboard-account-title" tabIndex={-1}>
      <div className="dashboard-panel">
        <div className="dashboard-panel-heading">
          <div><h2 id="dashboard-account-title">Account settings</h2><p>Signed in with Google</p></div>
          <UserRound size={21} aria-hidden="true"/>
        </div>
        <p className="dashboard-email">{user.email}</p>
        <div className="dashboard-account-actions">
          <a className="text-button" href="https://myaccount.google.com/security" target="_blank" rel="noreferrer">Manage Google security <ArrowUpRight size={15} aria-hidden="true"/></a>
          <button className="button outline small" disabled={session.busy} type="button" onClick={logout}><LogOut size={16} aria-hidden="true"/> Sign out</button>
        </div>
      </div>
      {profile && <form className="profile-card" onSubmit={(event) => { event.preventDefault(); save(); }}>
        <h2>Your profile</h2>
        <label htmlFor="name">Display name</label>
        <input id="name" autoComplete="name" maxLength={100} value={profile.displayName} onChange={(event) => setProfile({...profile, displayName: event.target.value})}/>
        <label htmlFor="focus">What would you like to explore?</label>
        <textarea id="focus" maxLength={240} rows={3} placeholder="A topic or goal you want to come back to…" value={profile.focus} onChange={(event) => setProfile({...profile, focus: event.target.value})}/>
        <p className="hint">Keep this general. Don’t enter case details, children’s information, passwords, or other sensitive data.</p>
        <div className="form-actions">
          <button className="button" disabled={busy} type="submit">{busy ? 'Saving…' : 'Save profile'}</button>
          <span role="status">{status}</span>
        </div>
        <button className="text-button clear-data" disabled={busy} type="button" onClick={clear}>Clear my dashboard data</button>
      </form>}
    </section>
  </div>;
}
