import React, {createContext, useCallback, useContext, useEffect, useRef, useState} from 'react';

export const cleanPath = (pathname) => pathname.replace(/\/(index\.html|\/*)$/, '') || '/';
const NavigateContext = createContext(() => {});
export const NavigateProvider = NavigateContext.Provider;
export const useNavigate = () => useContext(NavigateContext);

// Scrolls somewhere, and again whenever the page grows, because lists above that spot can still be loading.
// Stops as soon as the person scrolls.
function stayAt(scroll) {
  const page = document.documentElement;
  let height, y;
  const go = () => { scroll(); height = document.body.offsetHeight; y = window.scrollY; };
  const grown = new ResizeObserver(() => {
    const now = document.body.offsetHeight;
    if (now === height) return;
    // Somewhere else on a taller page: the person scrolled. When a page gets shorter, it's the browser that moves it.
    if (now > height && Math.abs(window.scrollY - y) > 1) stop(); else go();
  });
  const stop = () => { clearTimeout(timer); grown.disconnect(); page.style.overflowAnchor = ''; };
  const timer = setTimeout(stop, 15000);
  page.style.overflowAnchor = 'none'; // some browsers would move the page as well
  go();
  grown.observe(document.body);
  return stop;
}

function showSection(id, samePage) {
  // Glide within a page, so people see where they went. Smooth scrolling is never on for the whole site,
  // because it gets in the way of returning people to their place.
  const glide = samePage && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let focused = false;
  const show = () => {
    const section = document.getElementById(id);
    if (!section) return; // still loading
    section.scrollIntoView({behavior: glide ? 'smooth' : 'instant'});
    // Keyboard and screen reader users go on from the section, not from the link they used.
    if (!focused && section.hasAttribute('tabindex')) section.focus({preventScroll: true});
    focused = true;
  };
  if (!glide) return stayAt(show);
  show();
  return undefined;
}

// Where someone is on this page, for when they come back to it. Left alone, browsers return to that spot before
// the page has filled in again and end up short, or they go to the section in the address instead.
const rememberPlace = () => window.history.replaceState({scrollY: window.scrollY}, '');

export function useRouter(initialPath) {
  const [route, setRoute] = useState({path: initialPath, hash: '', visit: 0, back: false});
  const startedAt = useRef(null); // how far down the page was when this code took over
  const navigate = useCallback((to) => {
    const url = new URL(to, window.location.href), next = cleanPath(url.pathname);
    rememberPlace();
    window.history.pushState({}, '', url.pathname + url.search + url.hash);
    setRoute(({path, visit}) => ({path: next, hash: url.hash.slice(1), visit: visit + 1, back: false, samePage: next === path}));
  }, []);
  useEffect(() => {
    let timer;
    const onScroll = () => { clearTimeout(timer); timer = setTimeout(rememberPlace, 300); }; // Safari allows 100 changes in 30 seconds
    const onBack = () => { clearTimeout(timer); setRoute(({visit}) => ({path: cleanPath(window.location.pathname), hash: window.location.hash.slice(1), visit: visit + 1, back: true})); };
    window.history.scrollRestoration = 'manual';
    window.addEventListener('scroll', onScroll, {passive: true});
    window.addEventListener('popstate', onBack);
    return () => { clearTimeout(timer); window.removeEventListener('scroll', onScroll); window.removeEventListener('popstate', onBack); };
  }, []);
  useEffect(() => {
    const byLink = route.visit > 0 && !route.back, place = window.history.state?.scrollY;
    const hash = route.visit ? route.hash : window.location.hash.slice(1);
    startedAt.current ??= window.scrollY;
    // On a first load, leave people alone if they scrolled while the page was starting.
    const top = byLink ? 0 : route.back ? place ?? 0 : startedAt.current ? undefined : place;
    if (hash && (byLink || top === undefined)) return showSection(hash, route.samePage);
    // Keyboard and screen reader users start at the new page, not where the old link was.
    if (route.visit) document.getElementById('main')?.focus({preventScroll: true});
    if (top) return stayAt(() => window.scrollTo({top, behavior: 'instant'}));
    if (top === 0) window.scrollTo({top, behavior: 'instant'});
    return undefined;
  }, [route]);
  return {path: route.path, navigate};
}

// A normal link that changes page without reloading. Ctrl-click and friends still open a new tab.
export function Link({to, onClick, children, ...props}) {
  const navigate = useNavigate();
  return <a href={to} {...props} onClick={(event) => {
    onClick?.(event);
    if (event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    navigate(to);
  }}>{children}</a>;
}
