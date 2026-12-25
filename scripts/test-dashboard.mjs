import {createServer} from 'vite';
import config from '../firebase.emulator-test.json' with {type: 'json'};

const {auth, firestore, functions} = config.emulators;
process.env.BASE = 'http://127.0.0.1:4174';
process.env.AUTH_PORT = process.env.VITE_AUTH_PORT = String(auth.port);
process.env.FIRESTORE_PORT = process.env.VITE_FIRESTORE_PORT = String(firestore.port);
process.env.VITE_FUNCTIONS_PORT = String(functions.port);

const server = await createServer({
  mode: 'test',
  server: {host: '127.0.0.1', port: 4174, strictPort: true},
});
try {
  await server.listen();
  await import('../tests/dashboard.e2e.mjs');
} finally {
  await server.close();
}
