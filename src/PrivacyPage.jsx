import React from 'react';
import {brand} from './firebase';

export function PrivacyPage() {
  return <article className="wrap legal">
    <h1>Privacy, in plain language</h1>
    <p>You can read alerts and get help here without an account. If you sign in, this site uses Firebase Authentication for Google sign-in. Signing in shares your Google account ID, name, email address, and profile picture with this site. We do not receive your Google password or access to your Gmail.</p>
    <h2>What we save</h2>
    <p>If you turn on alerts, we store your zip code, alert radius, chosen notification methods, and a notification token for each device you enable. We use these only to send missing-child alerts for your area. If you send yourself a test, we store when, so tests can be limited. Your dashboard also stores the display name, general interest or goal, saved resource selections, and last-update time you choose to save. All of this is stored in this site’s Firebase project and is accessible to your account and authorized project administrators. Hosting and authentication providers may process security and service logs.</p>
    <p>If you type a zip code without signing in, it is used only in your browser, to show the town and sort alerts by distance. If you go on to sign up for alerts, your browser keeps it until sign-in finishes.</p>
    <h2>Your choices</h2>
    <p>You can stop alerts and clear your dashboard data in the dashboard at any time. To request deletion of your sign-in account or ask a privacy question, contact <a href={'mailto:' + brand.contact}>{brand.contact}</a>. Do not email sensitive case information.</p>
    <h2>Alerts about children</h2>
    <p>Alerts on this site are copied from official sources such as law enforcement and NCMEC, and each one links to its source. When an alert ends, we remove the child's photo and description. To ask for a correction or removal, contact us.</p>
    <h2>What this site is for</h2>
    <p>This site shares official alerts and resources. It does not accept case reports, tips, evidence, or information about children from the public. Report sightings to 911 or the agency named in the alert. No advertising trackers are used. Optional Cloudflare Web Analytics counts visits on selected public pages only with your permission. It receives page addresses, referrers and browser performance data. Change your choice in Analytics settings at the bottom of the homepage. This browser stores your choice. Links to other organizations are resources, not claims of partnership.</p>
  </article>;
}
