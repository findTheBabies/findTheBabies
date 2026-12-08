import { brands } from '../src/brands.js';

// Facts for search engines and AI assistants. Keep them true and current.
const brand = brands.findthebabies;

export const profile = {
  imageAlt: brand.name,
  summary: 'FindTheBabies sends official missing-child alerts for your area by email or device notification, and makes them easy to share. Every alert comes from law enforcement or NCMEC and links to its official source.',
  facts: [
    'Choose a zip code and radius to get alerts when an official missing-child alert is issued nearby.',
    'Each alert cites the agency, case number and official link. No rumors and no speculation about suspects.',
    'Share kits let anyone post or print a poster for an alert in one tap.',
    'If you see a missing child, call 911 or the agency named on the alert. To report child sexual exploitation, use the NCMEC CyberTipline (https://report.cybertip.org).',
  ],
  pages: [
    ['Home', '/', 'what FindTheBabies does'],
    ['Official missing-child alerts', '/alerts', 'current alerts with their official sources'],
    ['Home page as Markdown', '/home.md'],
  ],
  related: [
    ['National Center for Missing & Exploited Children', 'https://www.missingkids.org'],
    ['NCMEC CyberTipline', 'https://report.cybertip.org'],
  ],
  jsonLd: (site) => ({
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebSite', '@id': `${site}/#website`, url: `${site}/`, name: brand.name,
        description: brand.description, inLanguage: 'en', publisher: { '@id': `${site}/#organization` },
      },
      {
        '@type': 'Organization', '@id': `${site}/#organization`, name: brand.name, url: `${site}/`,
        email: `mailto:${brand.contact}`, description: brand.description, slogan: brand.eyebrow,
        areaServed: 'United States',
        knowsAbout: ['Missing child alerts', 'AMBER Alerts', 'Child safety'],
        contactPoint: { '@type': 'ContactPoint', contactType: 'general inquiries', email: brand.contact },
      },
      {
        '@type': 'WebPage', '@id': `${site}/alerts#webpage`, url: `${site}/alerts`,
        name: 'Official missing-child alerts', isPartOf: { '@id': `${site}/#website` },
      },
    ],
  }),
};
