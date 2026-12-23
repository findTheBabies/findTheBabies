import React, {useRef, useState} from 'react';
import {ArrowUpRight, Bell, Bookmark, CircleHelp, Home, LayoutDashboard, Mail, Menu, ShieldCheck, Siren, UserRound, X} from 'lucide-react';
import {brand} from './firebase';

export function SiteHeader({mark, path, user, ready, busy, login, navigate, isAdmin}) {
  const drawer = useRef(null);
  const [open, setOpen] = useState(false);
  const dashboardSections = path === '/dashboard' && user;

  function openMenu() {
    drawer.current.showModal();
    setOpen(true);
  }

  function visit(href) {
    return (event) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      if (drawer.current.open) drawer.current.close();
      if (href.includes('#')) return;
      event.preventDefault();
      navigate(href);
    };
  }

  const primary = user
    ? <a className="button small" href="/dashboard" onClick={visit('/dashboard')}>My dashboard <ArrowUpRight size={16}/></a>
    : <button className="button small" disabled={!ready || busy} onClick={() => login()}>{ready ? 'Sign in' : 'Loading…'} <ArrowUpRight size={16}/></button>;

  const links = [
    ['/', 'Home', Home],
    ['/alerts', 'Active alerts', Siren],
    ['/newsletter', 'Newsletter', Mail],
    ['/#about', 'About FindTheBabies', CircleHelp],
    ['/#resources', 'Public resources', Bookmark],
  ];
  const accountLinks = [
    ['#alert-area', 'My alert area', Bell],
    ['#dashboard-resources', 'My resources', Bookmark],
    ['#dashboard-account', 'Account settings', UserRound],
    ...(isAdmin ? [['#dashboard-admin', 'Site administration', ShieldCheck]] : []),
  ];

  function menuLink([href, label, Icon]) {
    return <a key={href} href={href} onClick={visit(href)} aria-current={path === href ? 'page' : undefined}>
      <Icon size={19} aria-hidden="true"/> {label}
    </a>;
  }

  return <header className="site-header">
    <div className="site-nav wrap">
      <div className="site-brand-group">
        <button className="icon-button site-menu-trigger" type="button" aria-label="Open menu" aria-controls="site-menu" aria-expanded={open} onClick={openMenu}>
          <Menu size={22} aria-hidden="true"/>
        </button>
        <a className="wordmark" href="/" onClick={visit('/')}>{mark}{brand.name}</a>
      </div>
      <nav className="site-nav-links" aria-label="Main navigation">
        <a href="/alerts" onClick={visit('/alerts')} aria-current={path === '/alerts' ? 'page' : undefined}>Alerts</a>
        <a href="/#resources">Resources</a>
      </nav>
      <div className="site-nav-account">{primary}</div>
    </div>
    <dialog ref={drawer} id="site-menu" className="site-drawer" aria-labelledby="site-menu-title" onClose={() => setOpen(false)} onClick={(event) => {
      if (event.target === event.currentTarget) event.currentTarget.close();
    }}>
      <div className="site-drawer-content">
        <div className="site-drawer-heading">
          <h2 id="site-menu-title">Menu</h2>
          <button className="icon-button" type="button" aria-label="Close menu" onClick={() => drawer.current.close()} autoFocus><X size={22} aria-hidden="true"/></button>
        </div>
        {user && <nav className="site-drawer-links" aria-label="Dashboard navigation">
          {menuLink(['/dashboard', 'Dashboard', LayoutDashboard])}
          {dashboardSections && <div className="site-drawer-sections">{accountLinks.map(menuLink)}</div>}
        </nav>}
        <nav className="site-drawer-links" aria-label="Site navigation">{links.map(menuLink)}</nav>
        {!user && ready && <button className="button site-drawer-sign-in" disabled={busy} onClick={() => { drawer.current.close(); login(); }}>Sign in with Google <ArrowUpRight size={16}/></button>}
      </div>
    </dialog>
  </header>;
}
