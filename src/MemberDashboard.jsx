import React from 'react';
import {ArrowRight, ArrowUpRight, Bell, Bookmark, Check, LogOut, Mail, MapPin, ShieldCheck, Siren, UserRound} from 'lucide-react';
import {AlertArea, useActiveAlerts} from './alerts';
import {brand} from './firebase';

function DashboardAlerts({navigate}) {
  const {alerts, error} = useActiveAlerts();

  return <section className="dashboard-panel" aria-labelledby="dashboard-alerts-title">
    <div className="dashboard-panel-heading">
      <div>
        <h2 id="dashboard-alerts-title">Active alerts</h2>
        <p>Recent official reports from across the U.S.</p>
      </div>
      <Siren size={21} aria-hidden="true"/>
    </div>
    {error ? <p className="muted" role="status">{error}</p>
      : !alerts ? <p className="muted" role="status">Loading alerts…</p>
      : alerts.length === 0 ? <p className="dashboard-empty"><ShieldCheck size={20} aria-hidden="true"/> No active alerts right now.</p>
      : <ul className="dashboard-alert-list">
        {alerts.slice(0, 3).map(alert => {
          const href = '/alerts/' + alert.id;
          return <li key={alert.id}><a href={href} onClick={event => {
            event.preventDefault();
            navigate(href);
          }}>
            <span><strong>{alert.childName}</strong><small><MapPin size={14} aria-hidden="true"/> {alert.lastSeenCity}, {alert.lastSeenState}</small></span>
            <ArrowUpRight size={17} aria-hidden="true"/>
          </a></li>;
        })}
      </ul>}
    <a className="text-button" href="/alerts" onClick={event => { event.preventDefault(); navigate('/alerts'); }}>View all alerts <ArrowRight size={16}/></a>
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
          <div><a href={href} target={href.startsWith('https:') ? '_blank' : undefined} rel="noreferrer">{title} <ArrowUpRight size={15}/></a><p>{description}</p></div>
          <button type="button" className={'icon-button bookmark ' + (selected ? 'selected' : '')} aria-label={(selected ? 'Unsave ' : 'Save ') + title} aria-pressed={selected} disabled={busy} onClick={() => toggle(id)}>
            <Bookmark size={19} aria-hidden="true"/>
          </button>
        </article>;
      })}
    </div>
  </section>;
}

export function MemberDashboard({user, profile, loaded, busy, saved, setProfile, save, toggle, clear, logout, navigate, adminTools}) {
  return <div className="wrap member-dashboard">
    <section className="dashboard-welcome" aria-labelledby="dashboard-title">
      <div>
        <p className="dashboard-label">Your dashboard</p>
        <h1 id="dashboard-title">Hello, {user.displayName?.split(' ')[0] || 'there'}.</h1>
        <p>Manage your local alerts and keep official resources within reach.</p>
      </div>
      <a className="button dashboard-primary" href="#alert-area"><Bell size={17} aria-hidden="true"/> Manage my alert area <ArrowRight size={17} aria-hidden="true"/></a>
    </section>

    <div className="dashboard-columns">
      <div className="dashboard-column">
        <div id="alert-area" tabIndex={-1}><AlertArea key={user.uid} user={user}/></div>
        <DashboardAlerts navigate={navigate}/>
      </div>
      <div className="dashboard-column">
        {loaded ? <DashboardResources bookmarks={profile.bookmarks} busy={busy} toggle={toggle}/>
          : <p className="dashboard-panel muted" role="status">Loading your saved resources…</p>}
        <section className="dashboard-panel dashboard-newsletter" aria-labelledby="dashboard-newsletter-title">
          <Mail size={21} aria-hidden="true"/>
          <div><h2 id="dashboard-newsletter-title">Newsletter</h2><p>Choose whether to receive project updates by email.</p>
            <a className="text-button" href="/newsletter" onClick={event => { event.preventDefault(); navigate('/newsletter'); }}>Manage newsletter <ArrowRight size={16}/></a>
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
          <a className="text-button" href="https://myaccount.google.com/security" target="_blank" rel="noreferrer">Manage Google security <ArrowUpRight size={15}/></a>
          <button className="button outline small" disabled={busy} type="button" onClick={logout}><LogOut size={16}/> Sign out</button>
        </div>
      </div>
      {loaded && <form className="profile-card" onSubmit={event => { event.preventDefault(); save(); }}>
        <h2>Your profile</h2>
        <label htmlFor="name">Display name</label>
        <input id="name" autoComplete="name" maxLength={100} value={profile.displayName} onChange={event => setProfile({...profile, displayName:event.target.value})}/>
        <label htmlFor="focus">What would you like to explore?</label>
        <textarea id="focus" maxLength={240} rows={3} placeholder="A topic or goal you want to come back to…" value={profile.focus} onChange={event => setProfile({...profile, focus:event.target.value})}/>
        <p className="hint">Keep this general. Don’t enter case details, children’s information, passwords, or other sensitive data.</p>
        <div className="form-actions">
          <button className="button" disabled={busy} type="submit">{busy ? 'Saving…' : 'Save profile'} <Check size={16}/></button>
          <span role="status">{saved}</span>
        </div>
        <button className="text-button clear-data" disabled={busy} type="button" onClick={clear}>Clear my dashboard data</button>
      </form>}
    </section>

    {adminTools && <section id="dashboard-admin" className="dashboard-administration" tabIndex={-1}>{adminTools}</section>}
  </div>;
}
