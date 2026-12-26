import config from '../../firebase.emulator-test.json' with {type: 'json'};

const {auth, firestore, functions} = config.emulators;
if (process.env.FIRESTORE_EMULATOR_HOST !== `127.0.0.1:${firestore.port}` ||
    process.env.FIREBASE_AUTH_EMULATOR_HOST !== `127.0.0.1:${auth.port}`) {
  throw Error('Run Functions tests with the configured loopback emulators.');
}

export const functionsOrigin = `http://127.0.0.1:${functions.port}`;
