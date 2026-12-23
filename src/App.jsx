import React, {Component, lazy, Suspense, useEffect, useState} from 'react';
import {X} from 'lucide-react';
import {brand} from './firebase';
import {AlertDetail, AlertsPage} from './alerts';
import {HelpPage} from './HelpPage';
import {HomePage} from './HomePage';
import {PrivacyPage} from './PrivacyPage';
import {Mark, SiteHeader} from './SiteHeader';
import {readPendingArea, savePendingArea} from './lib/pending-area';
import {Link, NavigateProvider, useRouter} from './router';
import {useSession, WAITING} from './useSession';

// Only members and admins need these, so nobody else downloads them.
const MemberDashboard = lazy(() => import('./MemberDashboard').then((m) => ({default: m.MemberDashboard})));
const AdminPage = lazy(() => import('./AdminPage').then((m) => ({default: m.AdminPage})));
const NewsletterSubscription = lazy(() => import('./newsletter/Newsletter').then((m) => ({default: m.NewsletterSubscription})));

const TITLES = {
  '/': `${brand.name} — ${brand.eyebrow}`,
  '/alerts': `Active missing-child alerts — ${brand.name}`,
  '/help': `What to do if a child is missing — ${brand.name}`,
  '/dashboard': `My dashboard — ${brand.name}`,
  '/admin': `Site admin — ${brand.name}`,
  '/newsletter': `Newsletter — ${brand.name}`,
  '/privacy': `Privacy — ${brand.name}`,
};

// A part of the page that can't download (weak signal, or the site was just updated) gets a retry, not a blank.
class LoadBoundary extends Component {
  state = {failed: false};
  static getDerivedStateFromError() { return {failed: true}; }
  render() {
    if (!this.state.failed) return this.props.children;
    return <section className="wrap centered-page" role="alert"><h1>This page didn't finish loading</h1>
      <p>Check your connection, then try again. If a child is in danger, <a href="tel:911">call 911</a>.</p>
      <button className="button" onClick={() => window.location.reload()}>Try again</button></section>;
  }
}

const Loading = ({children = 'Loading…'}) => <section className="wrap centered-page"><p role="status">{children}</p></section>;

function SignInPage({session, title, children, to}) {
  if (!session.ready) return <Loading>Checking your sign-in…</Loading>;
  return <section className="wrap centered-page"><h1>{title}</h1>{children}
    <button className="button large" disabled={session.busy} onClick={() => session.login(to)}>{session.busy ? WAITING : 'Continue with Google'}</button></section>;
}

function DashboardSignIn({session}) {
  const [pending, setPending] = useState(null);
  useEffect(() => setPending(readPendingArea()), []);
  return <SignInPage session={session} to="/dashboard" title={pending ? 'One step left' : 'Get alerts for your area'}>
    <p>{pending ? `Sign in with Google and we'll start alerts for ${pending.zip}.` : 'Sign in with Google to choose your area and how we reach you.'} We only email you about what you ask for.</p>
  </SignInPage>;
}

export function App({initialPath}) {
  const {path, navigate} = useRouter(initialPath);
  const session = useSession(navigate);
  const {user, ready, isAdmin, clearError} = session;
  const [arrived, setArrived] = useState(null);
  const alertId = path.startsWith('/alerts/') ? path.slice(8).replace(/[^\w-].*/, '') || 'unknown' : '';

  useEffect(() => { document.title = TITLES[path] || (alertId ? `Missing child alert — ${brand.name}` : brand.name); clearError(); }, [path, alertId, clearError]);

  // Show alerts that arrive while the site is open. Runs only where notifications are already on.
  useEffect(() => {
    if (!user || !('Notification' in window) || Notification.permission !== 'granted') return undefined;
    let stop = () => {}, current = true;
    import('./push').then((push) => push.onAlertWhileOpen(setArrived)).then((off) => { if (current) stop = off; else off(); }).catch(() => {});
    return () => { current = false; stop(); };
  }, [user]);

  function startAlerts(area) {
    savePendingArea(area);
    if (user) navigate('/dashboard#alert-area'); else session.login('/dashboard#alert-area');
  }

  let page;
  if (path === '/') page = <HomePage session={session} onStart={startAlerts}/>;
  else if (path === '/alerts') page = <AlertsPage session={session} onStart={startAlerts}/>;
  else if (alertId) page = <AlertDetail key={alertId} id={alertId}/>;
  else if (path === '/help') page = <HelpPage/>;
  else if (path === '/privacy') page = <PrivacyPage/>;
  else if (path === '/dashboard') page = user ? <MemberDashboard key={user.uid} session={session}/> : <DashboardSignIn session={session}/>;
  else if (path === '/newsletter') page = user ? <section className="wrap centered-page"><h1>Newsletter</h1><NewsletterSubscription user={user} region="us-west2"/></section>
    : <SignInPage session={session} title="Newsletter" to="/newsletter"><p>Sign in to choose whether to get project updates by email.</p></SignInPage>;
  else if (path === '/admin') page = !user ? <SignInPage session={session} title="Site admin" to="/admin"><p>Sign in with an admin account.</p></SignInPage>
    : isAdmin === null ? <Loading>Checking your access…</Loading>
    : isAdmin ? <AdminPage session={session}/>
    : <section className="wrap centered-page"><h1>This page is for site admins</h1><p>You're signed in as {user.email}, which isn't an admin account.</p><Link className="button" to="/dashboard">Go to my dashboard</Link></section>;
  else page = <section className="wrap centered-page"><h1>We can't find that page</h1><Link className="button" to="/">Go to the homepage</Link></section>;

  return <NavigateProvider value={navigate}>
    <a className="skip" href="#main">Skip to content</a>
    <SiteHeader path={path} session={session}/>
    {session.error && <div role="alert" className="alert wrap">{session.error}</div>}
    {arrived && <div role="alert" className="arrived"><div className="wrap">
      <p><strong>{arrived.title}</strong> {arrived.body}</p>
      <a className="button small light" href={arrived.link}>See details</a>
      <button className="icon-button" aria-label="Dismiss" onClick={() => setArrived(null)}><X size={20} aria-hidden="true"/></button>
    </div></div>}
    <main id="main" tabIndex={-1}><LoadBoundary key={path}><Suspense fallback={<Loading/>}>{page}</Suspense></LoadBoundary></main>
    <footer className="site-footer"><div className="wrap">
      <p className="safety">{brand.notice}</p>
      <div className="footer-row">
        <Link className="wordmark" to="/"><Mark/>{brand.name}</Link>
        <nav aria-label="Footer">
          <Link to="/alerts">Alerts</Link><Link to="/help">Get help</Link><Link to="/newsletter">Newsletter</Link>
          <a href={'mailto:' + brand.contact}>Contact</a><Link to="/privacy">Privacy</Link>
        </nav>
      </div>
      <p className="fine">{brand.footer} <span suppressHydrationWarning>© {new Date().getFullYear()} {brand.name}</span></p>
    </div></footer>
  </NavigateProvider>;
}
