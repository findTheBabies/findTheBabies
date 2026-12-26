# findTheBabies
I want to find the babies mentioned in the Epstein files that was taken away from the autist woman. https://youtu.be/nELNUPooLdk?si=J_NnpIynbImliC9E&t=249

## Website: findthebabies.org

A developing initiative to make trusted missing-child resources easier to find and help communities share information responsibly.

React + Vite site on classic Firebase Hosting (project `studio-578944933-7a8c8`), with Google sign-in, Firestore and Cloud Functions.

## What's where

| Page | For | Notes |
| --- | --- | --- |
| `/` | Everyone | What to do right now, zip code sign-up, newest alerts, official lists |
| `/alerts`, `/alerts/:id` | Everyone | Official alerts only (law enforcement / NCMEC), sorted by distance once a zip is given. Call, share, copy a post, print a poster |
| `/help` | Everyone | Steps from NCMEC for a missing child, and what to do about a sighting |
| `/dashboard` | Members | Alert area (`subscriptions/{uid}`), "Send me a test", profile, saved resources |
| `/admin` | Admins (custom claim `admin: true`) | Post, edit, extend and end alerts, see who gets them, newsletter |

- **Signing up.** People type a zip code first and see the town and any alerts nearby. After Google sign-in the alert area saves itself. The zip waits in this browser until then (`src/lib/pending-area.js`).
- **Posting an alert.** Paste the text of an official alert into `/admin` and the form fills itself in (`src/lib/parse-alert.js`; nothing is fetched). Text about another child starts an empty form, and the form asks when the text doesn't say who it's about. The preview shows how many members it reaches, and publishing stays locked until the admin confirms the details. Every alert needs an agency, an official https link and a case number. Ending an alert deletes its photo and description (enforced in the rules).
- **Times** belong to the place the child was last seen (`src/lib/time.js`). With no time given, only the date is shown.
- **Zip codes** are looked up on this site, so nobody's zip goes to another service. `scripts/zip-data.mjs` writes `/zips/*.json` during the build from the `zipcodes` package.
- **Pages are written out at build time** (`scripts/site-pages.mjs`, `src/prerender.jsx`), so the text shows before any script loads. Add a page there and its hosting route, title and description follow. If the scripts can't download, `public/start-check.js` offers a retry.
- **Installable app** (`public/manifest.webmanifest`, icons from `node scripts/make-icons.mjs`). iPhone and iPad only allow web push from the Home Screen app, so the dashboard says to add it first. Inside the installed app, Google sign-in uses a redirect. Sign-in runs on `findthebabies.org` (`authDomain`) so it works where browsers block third-party storage (Safari, iOS).

Functions (`functions/`, region us-west2):

- `notifyAlertArea`: when an alert is published, notifies members in range (device push via FCM, email queued in `mail/`). Sends once per alert. Results are in `alertStats/{id}`.
- `alertReach`: tells an admin how many members a new alert would reach. Counts only, no names.
- `sendTestAlert`: sends a member a test, clearly marked as one, at most once a minute.

```bash
npm install && (cd functions && npm install)
npm run dev          # local preview
npm run build        # builds dist/ (incl. firebase-messaging-sw.js) and writes firebase.json
                     # (set SUPPORT_EMAIL=... to include the Google sign-in settings block)
npm run test:unit    # poster reading, form checks, times, zip lookup
npm test             # rules, notifications, reach and test sends in emulators (needs Java 21+)
npm run emulators    # local emulators (ports 8181/9199/5101) ...
npm run dev:test     # ... and the site wired to them; seed with
FIRESTORE_EMULATOR_HOST=127.0.0.1:8181 node functions/test/seed-demo.mjs
```

Browser tests, with `npm run emulators` and `npm run dev:test` going (set `BASE`, `AUTH_PORT` and `FIRESTORE_PORT` if those run on other ports). They don't depend on each other, so they can run at the same time:

```bash
node tests/alerts.e2e.mjs      # visitors: find an alert, sign up by zip, test, change, stop
node tests/admin.e2e.mjs       # admins: paste, preview, publish, edit, extend, end
node tests/dashboard.e2e.mjs   # menu, profile, saved resources, clear data, sign out
node tests/iphone.e2e.mjs      # icons, iPhone Home Screen steps, blocked notifications
```

To run the same dashboard check as pull-request CI, install Chromium with
`npm exec -- playwright install --only-shell chromium`, then run `npm run test:dashboard`
with Firebase CLI 15.34.2 and Java 21. This starts its own Vite server and Auth
and Firestore emulators. It uses a synthetic member and restricts browser
requests to the local test server and emulators.

Deploying. Other apps share this project's functions, so always name ours. Deploy functions first: the site calls them.

```bash
firebase deploy --only functions:default:notifyAlertArea,functions:default:alertReach,functions:default:sendTestAlert
firebase deploy --only hosting,firestore   # site, rules and the alerts index
```

### One-time setup before notifications work
1. Upgrade the Firebase project to Blaze (Cloud Functions requirement), then deploy the three functions above.
2. Device push: Project settings → Cloud Messaging → Web Push certificates → Generate key pair; put the public key in `vapidKey` in `src/brands.js`, rebuild, redeploy hosting.
3. Email: install the "Trigger Email from Firestore" extension (collection `mail`) with the Zoho SMTP account.
4. Admin: `node scripts/set-admin.cjs <email>` (add `--revoke` to remove). They get access the next time they open `/admin`.

Status (Dec 22, 2026): all four steps are done, and email and Chrome notifications have been tested on the live site. iPhone notifications still need a test on a real iPhone (issue #31). `extensions/firestore-send-email.env` holds the email settings for Zoho (`smtppro.zoho.com:465`, mailbox jonathan@w3develops.org, sending as its alias contact@findthebabies.org); the password is in Secret Manager. To change it, run `firebase deploy --only extensions` and type the new one when prompted.

DNS is on Cloudflare; mail is Zoho. `scripts/connect-domains.mjs` only adds the Firebase records and refuses to run if mail records would change.

Split out of the shared `communitySites` project on November 7, 2026.

## Public Hosting checks

Run `npm ci` and `npm run test:hosting` using Node.js 24 and Firebase CLI 15.34.2. The pull request workflow builds the site and verifies public routes, content types, crawler files and supported deep links using the local Hosting emulator and a demo project. Add new pages to `scripts/site-pages.mjs`, which the build turns into Hosting routes. The Markdown alternate lives at `/home.md` and is advertised by the homepage; the static origin serves HTML at `/`.

See [security testing](tests/security/README.md) for CI coverage, emulator isolation and passive scan reports.

After a separately approved production release, verify the same public URLs, then ask a maintainer to dispatch the one-domain Cloudflare Agent Readiness preview and record the sanitized result in the tracking issue. Keep raw scan reports and IDs private.

The site maintainer renews `public/.well-known/security.txt` before its expiry and confirms the W3Develops disclosure contacts still accept reports for this site. Keep the public robots exclusions and the approved Content Signals for search, AI input, and training.

### Verify a Hosting release

Pull requests, pushes to `main` and manual runs of **Hosting public contracts**
test public routes and metadata, Firestore authorization, alert Functions and
the member dashboard with synthetic records.

Build from a clean checkout of the release commit. After deploying, run
`bash scripts/verify-release.sh` from that checkout. The script compares both
production hostnames with the checkout revision and compares the live default
Firestore rules with the committed source. It requires `curl`, `jq`, and an
authenticated `gcloud` account with Firebase Rules read access.

Check the homepage without JavaScript, the Markdown alternate, crawler policy,
disclosure file and alert routes. With an authorized test account, open the
signed-in newsletter page and dashboard without sending a campaign. Run the
Cloudflare Agent Readiness scan manually and record the sanitized results in
issues #12 and #11.
