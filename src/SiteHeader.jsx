import React, {useRef, useState} from 'react';
import {Bell, Bookmark, CircleHelp, Home, LayoutDashboard, LifeBuoy, Mail, Menu, ShieldCheck, Siren, Sparkles, UserRound, X} from 'lucide-react';
import {brand} from './firebase';
import {Link} from './router';

export const Mark = () => <span className="brand-mark"><Sparkles size={21} aria-hidden="true"/></span>;

export function SiteHeader({path, session}) {
  const {user, ready, busy, login, isAdmin} = session;
  const drawer = useRef(null);
  const [open, setOpen] = useState(false);

  function openMenu() {
    drawer.current.showModal();
    setOpen(true);
  }

  const links = [
    ['/', 'Home', Home],
    ['/alerts', 'Active alerts', Siren],
    ['/help', 'Get help', LifeBuoy],
    ['/newsletter', 'Newsletter', Mail],
    ['/#about', 'About FindTheBabies', CircleHelp],
    ['/#resources', 'Official help and lists', Bookmark],
  ];
  const accountLinks = [
    ['/dashboard', 'Dashboard', LayoutDashboard],
    ['/dashboard#alert-area', 'My alert area', Bell],
    ['/dashboard#dashboard-resources', 'My resources', Bookmark],
    ['/dashboard#dashboard-account', 'Account settings', UserRound],
    ...(isAdmin ? [['/admin', 'Site administration', ShieldCheck]] : []),
  ];
  const menuLink = ([to, label, Icon]) => <Link key={to} to={to} onClick={() => drawer.current.close()} aria-current={path === to ? 'page' : undefined}>
    <Icon size={19} aria-hidden="true"/> {label}
  </Link>;

  return <header className="site-header">
    <div className="site-nav wrap">
      <div className="site-brand-group">
        <button className="icon-button site-menu-trigger" type="button" aria-label="Open menu" aria-controls="site-menu" aria-expanded={open} onClick={openMenu}>
          <Menu size={24} aria-hidden="true"/>
        </button>
        <Link className="wordmark" to="/"><Mark/>{brand.name}</Link>
      </div>
      <nav className="site-nav-links" aria-label="Main navigation">
        <Link to="/alerts" aria-current={path === '/alerts' ? 'page' : undefined}>Alerts</Link>
        <Link to="/help" aria-current={path === '/help' ? 'page' : undefined}>Get help</Link>
        <Link to="/#resources">Resources</Link>
      </nav>
      <div className="site-nav-account">{user
        ? <Link className="button small" to="/dashboard">My dashboard</Link>
        : <button className="button small" disabled={!ready || busy} onClick={() => login()}>{busy ? 'Waiting…' : 'Sign in'}</button>}</div>
    </div>
    <dialog ref={drawer} id="site-menu" className="site-drawer" aria-labelledby="site-menu-title" onClose={() => setOpen(false)} onClick={(event) => {
      if (event.target === event.currentTarget) event.currentTarget.close();
    }}>
      <div className="site-drawer-content">
        <div className="site-drawer-heading">
          <h2 id="site-menu-title">Menu</h2>
          <button className="icon-button" type="button" aria-label="Close menu" onClick={() => drawer.current.close()} autoFocus><X size={24} aria-hidden="true"/></button>
        </div>
        {user && <nav className="site-drawer-links" aria-label="Dashboard navigation">{accountLinks.map(menuLink)}</nav>}
        <nav className="site-drawer-links" aria-label="Site navigation">{links.map(menuLink)}</nav>
        {!user && ready && <button className="button site-drawer-sign-in" disabled={busy} onClick={() => { drawer.current.close(); login(); }}>Sign in with Google</button>}
      </div>
    </dialog>
  </header>;
}
