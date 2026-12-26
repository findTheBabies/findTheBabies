# Security testing

| Surface | Automated coverage |
| --- | --- |
| Public pages, alert links, metadata and headers | Hosting contracts against the local build. The passive ZAP job reads a fixed set of loopback URLs and reports findings by rule ID. |
| Member sign-in and dashboard | The dashboard browser job uses the Auth emulator and Firestore. It checks signed-out and signed-in states, drawer navigation, member-only features, and profile data. |
| Alert sign-up and admin alert form | Unit tests cover ZIP lookup, pasted alert text, date and time validation, and form conversion. Firestore tests exercise ownership, admin claims, source fields and allowed document shapes. The separate admin and alert browser scripts can be run locally with synthetic records. |
| `alertReach`, `sendTestAlert` and `notifyAlertArea` | `npm test` checks callable authorization, aggregate-only responses, notification targeting, rate limits and the local mail queue. Push delivery is disabled in the Functions emulator. |
| Newsletter subscription and campaign management | Hosting tests check the route. The newsletter callables are shared and are outside this repository's Functions emulator. Campaign integration coverage needs a stub or an isolated fixture for that backend. |
| Packages, workflow configuration and source | Dependabot checks the two npm manifests and GitHub Actions dependencies. GitHub runs CodeQL for JavaScript, TypeScript and Actions, with secret scanning and push protection enabled in the repository. |

The local Functions are Firebase SDK callables and a Firestore trigger. The
callable integration tests exercise the Firebase wire protocol and application
contracts. This repository has no separate REST API specification to drive an
OpenAPI-based test suite.

## Local checks

Use Node.js 24.12 or later, Java 21 and Firebase CLI 15.34.2.

```bash
npm ci
npm ci --prefix functions
npm run test:unit
npm test
npm exec -- playwright install --only-shell chromium
npm run test:dashboard
```

`npm test` starts Firestore, Auth and Functions with the demo project in
`firebase.emulator-test.json`. Stop existing emulators if the configured ports
are busy. The Functions suite refuses to run unless Auth and Firestore are at the
configured loopback addresses. Use the synthetic fixtures and disposable state.
The notification checks inspect records in the emulator's `mail` collection.
Real email and push delivery are outside this run.

## CI and reports

**Hosting public contracts** runs on pull requests, pushes to `main`, and manual
dispatches. The required `hosting` and `firestore-rules` jobs gate the unit and
emulator suites. The dashboard job separately reports browser regressions.

**ZAP baseline** runs weekly, when its configuration changes in a pull request,
and on manual dispatch. It reads the local Hosting emulator, using the checked-in
passive scan plan. The `zap-baseline-report` artifact contains a JSON summary and
a Markdown table with alert references, severity and instance counts. Raw request and
response evidence is excluded from the artifact. High-severity alerts with
medium or higher confidence fail that workflow and need maintainer triage.

Review CodeQL and Dependabot findings in GitHub's Security tab. Confirm reported
findings against the current code and track confirmed high or critical findings
privately before release. Keep member and alert data out of CI logs and reports.
