import React from 'react';
import {Phone} from 'lucide-react';
import {brand} from './firebase';
import {AlertSignup, useMyArea} from './AlertSignup';
import {AlertsPreview, OfficialLinks, useActiveAlerts} from './alerts';
import {HOTLINE} from './HelpPage';
import {Link} from './router';

function HelpNow() {
  return <section className="help-now" aria-labelledby="help-now-title">
    <h2 id="help-now-title">Need help right now?</h2>
    <div className="help-choice urgent">
      <h3>I see a missing child</h3>
      <p>Call 911. Keep your distance, and note where they are, who they're with and which way they're going.</p>
      <div className="button-row"><a className="button alarm" href="tel:911"><Phone size={18} aria-hidden="true"/> Call 911</a></div>
    </div>
    <div className="help-choice">
      <h3>My child is missing</h3>
      <p>Call 911 right away. Then call the national hotline, open 24 hours: <a href={HOTLINE.link}>{HOTLINE.number}</a>.</p>
      <div className="button-row"><Link className="button" to="/help">What to do, step by step</Link></div>
    </div>
  </section>;
}

export function HomePage({session, onStart}) {
  const feed = useActiveAlerts();
  const area = useMyArea(session.user);
  return <>
    <div className="wrap hero">
      <div className="hero-copy">
        <h1>{brand.title[0]} <span>{brand.title[1]}</span></h1>
        <p className="lead">{brand.description}</p>
        <AlertSignup area={area} session={session} onStart={onStart} alerts={feed.alerts}/>
      </div>
      <HelpNow/>
    </div>
    <AlertsPreview feed={feed}/>
    <section id="about" className="wrap page-section" tabIndex={-1}>
      <div className="about-intro"><h2>{brand.heading}</h2><p>{brand.about}</p></div>
      <div className="pillars">{brand.pillars.map(([title, text]) => <div key={title}><h3>{title}</h3><p>{text}</p></div>)}</div>
    </section>
    <section id="resources" className="band" tabIndex={-1}>
      <div className="wrap">
        <h2>Official help and lists</h2>
        <OfficialLinks><li><Link to="/help">What to do if a child is missing</Link><span>Who to call first, and what to have ready.</span></li></OfficialLinks>
      </div>
    </section>
    <section id="roadmap" className="wrap page-section roadmap" tabIndex={-1}>
      <h2>What works now, and what's next</h2>
      <ul>{brand.roadmap.map((item, i) => <li key={item}><strong>{i ? 'Planned' : 'Available now'}</strong>{item}</li>)}</ul>
    </section>
  </>;
}
