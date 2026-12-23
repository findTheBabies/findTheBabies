// Every page the site serves: the file it is built into, and what search results and shared links show for it.
// `render` pages are built with their content already in them. The rest load behind a short "Loading…" screen.
// `alerts` pages ask the database for alerts right away, so the browser connects to it early.
export const sitePages = (brand) => [
  {path: '/', file: 'index.html', render: '/', alerts: true, title: `${brand.name} — ${brand.eyebrow}`, description: brand.description},
  {
    path: '/alerts', file: 'pages/alerts.html', render: '/alerts', alerts: true, title: `Active missing-child alerts — ${brand.name}`,
    description: 'Official missing-child alerts that are active now, from law enforcement and NCMEC. See the ones closest to you.',
  },
  {
    path: '/help', file: 'pages/help.html', render: '/help', title: `What to do if a child is missing — ${brand.name}`,
    description: 'Call 911 now, then NCMEC at 1-800-843-5678, day or night. Steps to take if your child is missing, or if you see a missing child.',
  },
  {path: '/privacy', file: 'pages/privacy.html', render: '/privacy', title: `Privacy — ${brand.name}`, description: 'What FindTheBabies saves, why, and how to remove it.'},
  {
    // One file serves every alert, so shared links describe an alert without naming a child. Alerts stay
    // out of search engines because their details have to disappear once the child is found.
    path: '/alerts/*', file: 'pages/alert.html', render: '/alerts/loading', alerts: true, title: `Missing child alert — ${brand.name}`,
    description: 'Open this official alert to see where the child was last seen, what to look for, and who to call.', image: '/social-alert.png', search: false,
  },
  ...['/dashboard', '/newsletter', '/admin'].map((path) => ({path, file: 'app-shell.html', title: brand.name, description: brand.description, search: false})),
];
