import '@fontsource-variable/dm-sans';
import '@fontsource-variable/manrope';
import './style.css';
import './dashboard.css';
import './public-page-choice.css';
import React, {StrictMode} from 'react';
import {createRoot, hydrateRoot} from 'react-dom/client';
import {App} from './App';
import {cleanPath} from './router';

const root = document.getElementById('root');
const path = cleanPath(window.location.pathname);
const app = <StrictMode><App initialPath={path}/></StrictMode>;

// Public pages arrive with their content already in them (scripts/build.mjs), and React picks up from there.
const builtFor = root.dataset.page;
if (builtFor === path || (builtFor === '/alerts/*' && path.startsWith('/alerts/'))) hydrateRoot(root, app);
else createRoot(root).render(app);

// Tells public/start-check.js that the page works.
document.documentElement.dataset.started = '';
document.getElementById('start-help')?.remove();
