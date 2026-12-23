import React, {createContext, useCallback, useContext, useEffect, useState} from 'react';

export const cleanPath = (pathname) => pathname.replace(/\/(index\.html|\/*)$/, '') || '/';
const NavigateContext = createContext(() => {});
export const NavigateProvider = NavigateContext.Provider;
export const useNavigate = () => useContext(NavigateContext);

// Scrolls to a section, waiting for it if that part of the page is still loading.
function showSection(id) {
  let timer, tries = 0;
  const attempt = () => {
    const section = document.getElementById(id);
    if (section) {
      section.scrollIntoView();
      if (section.hasAttribute('tabindex')) section.focus({preventScroll: true});
    } else if (tries++ < 80) timer = setTimeout(attempt, 100);
  };
  attempt();
  return () => clearTimeout(timer);
}

export function useRouter(initialPath) {
  const [route, setRoute] = useState({path: initialPath, hash: '', visit: 0, back: false});
  const navigate = useCallback((to) => {
    const url = new URL(to, window.location.href);
    window.history.pushState({}, '', url.pathname + url.search + url.hash);
    setRoute(({visit}) => ({path: cleanPath(url.pathname), hash: url.hash.slice(1), visit: visit + 1, back: false}));
  }, []);
  useEffect(() => {
    const onBack = () => setRoute(({visit}) => ({path: cleanPath(window.location.pathname), hash: window.location.hash.slice(1), visit: visit + 1, back: true}));
    window.addEventListener('popstate', onBack);
    return () => window.removeEventListener('popstate', onBack);
  }, []);
  useEffect(() => {
    const hash = route.visit ? route.hash : window.location.hash.slice(1);
    if (hash) return showSection(hash);
    if (route.visit) {
      if (!route.back) window.scrollTo({top: 0, behavior: 'instant'});
      // Keyboard and screen reader users start at the new page, not where the old link was.
      document.getElementById('main')?.focus({preventScroll: true});
    }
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
