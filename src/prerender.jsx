import React, {StrictMode} from 'react';
import {renderToString} from 'react-dom/server';
import {App} from './App';

// The first screen of a page as HTML. Used only while building the site.
export const render = (path) => renderToString(<StrictMode><App initialPath={path}/></StrictMode>);
