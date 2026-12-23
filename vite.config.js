import {defineConfig} from 'vite';
import config from './config/findthebabies.json' with {type: 'json'};
import {zipDataPlugin} from './scripts/zip-data.mjs';

const demo = {apiKey: 'demo-key', authDomain: 'demo-four-sites.firebaseapp.com', projectId: 'demo-four-sites', appId: 'demo', messagingSenderId: '0'};

export default defineConfig(({mode, isSsrBuild}) => ({
  plugins: isSsrBuild ? [] : [zipDataPlugin()],
  build: {assetsInlineLimit: 0}, // the security policy in scripts/build.mjs blocks fonts written into the stylesheet
  define: {__SITE__: JSON.stringify('findthebabies'), __FIREBASE__: JSON.stringify(mode === 'test' ? demo : config)},
}));
