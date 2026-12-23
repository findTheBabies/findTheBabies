import React from 'react';
import {Phone} from 'lucide-react';
import {Link} from './router';
import {OfficialLinks} from './alerts';

// 1-800-THE-LOST, NCMEC's 24-hour line.
export const HOTLINE = {number: '1-800-843-5678', link: 'tel:+18008435678'};

// The steps follow NCMEC's own guidance. Recheck them there before changing anything here.
const GUIDANCE = 'https://www.missingkids.org/gethelpnow/isyourchildmissing';

const CallButtons = () => <div className="button-row">
  <a className="button alarm large" href="tel:911"><Phone size={20} aria-hidden="true"/> Call 911</a>
  <a className="button outline large" href={HOTLINE.link}><Phone size={20} aria-hidden="true"/> {HOTLINE.number}</a>
</div>;

export function HelpPage() {
  return <article className="wrap help-page">
    <h1>Is a child missing?</h1>
    <p className="lead">Call 911 now. Then call the National Center for Missing &amp; Exploited Children (NCMEC), day or night.</p>
    <CallButtons/>

    <section id="my-child" tabIndex={-1}>
      <h2>If your child is missing</h2>
      <ol className="steps">
        <li><strong>Call 911 or your local police right away.</strong> You don't need to wait. Tell them:
          <ul>
            <li>your child's name, date of birth, height and weight</li>
            <li>anything that sets them apart, like glasses or braces</li>
            <li>what they were wearing, and when you noticed they were gone</li>
          </ul></li>
        <li><strong>Ask police to enter your child in NCIC.</strong> That's the FBI's national missing person file, which police across the country can see.</li>
        <li><strong>Call NCMEC at <a href={HOTLINE.link}>{HOTLINE.number}</a>.</strong> It's 1-800-THE-LOST, and it's open 24 hours.</li>
        <li><strong>Check close by.</strong> Look in closets, piles of laundry, under beds, inside large appliances and in vehicles, including trunks.</li>
        <li><strong>In a store?</strong> Tell the manager or security first, then call police. Many stores have a plan, called Code Adam, for finding a lost child.</li>
      </ol>
    </section>

    <section id="seen-a-child" tabIndex={-1}>
      <h2>If you see a missing child</h2>
      <ol className="steps">
        <li><strong>Call 911</strong> if the child is in front of you or in danger.</li>
        <li><strong>Keep your distance.</strong> Don't approach or confront anyone.</li>
        <li><strong>Note what you see:</strong> the time and place, who they're with, which way they're going, and any vehicle or license plate.</li>
        <li><strong>If it isn't happening right now,</strong> call the number on the alert, or NCMEC at <a href={HOTLINE.link}>{HOTLINE.number}</a>.</li>
      </ol>
      <p><Link className="button outline" to="/alerts">See active alerts</Link></p>
    </section>

    <section>
      <h2>Other official help</h2>
      <OfficialLinks/>
    </section>
    <p className="muted">The steps for parents come from <a href={GUIDANCE} target="_blank" rel="noreferrer">NCMEC's guidance</a>, last checked December 22, 2026. FindTheBabies is not part of NCMEC or any police agency.</p>
  </article>;
}
