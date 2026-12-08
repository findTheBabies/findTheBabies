// Search, social and AI metadata for the public homepage, plus /llms.txt.
// The site-specific facts live in each repo's scripts/site-profile.mjs.

const escapeAttr = (value) => String(value).replace(/[&<>"']/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[character]);

// JSON inside <script> must not be able to close the tag.
const safeJson = (value) => JSON.stringify(value, null, 2).replace(/</g, '\\u003c');

export function seoHead(brand, profile) {
  const site = `https://${brand.domain}`;
  const title = `${brand.name} — ${brand.eyebrow}`;
  const image = profile.image ? new URL(profile.image, site).href : null;
  const tags = [
    `<link rel="canonical" href="${site}/">`,
    `<link rel="alternate" type="text/plain" href="/llms.txt" title="Summary for AI assistants">`,
    `<meta property="og:type" content="website">`,
    `<meta property="og:site_name" content="${escapeAttr(brand.name)}">`,
    `<meta property="og:title" content="${escapeAttr(title)}">`,
    `<meta property="og:description" content="${escapeAttr(brand.description)}">`,
    `<meta property="og:url" content="${site}/">`,
    `<meta property="og:locale" content="en_US">`,
    ...(image ? [
      `<meta property="og:image" content="${image}">`,
      `<meta property="og:image:alt" content="${escapeAttr(profile.imageAlt)}">`,
    ] : []),
    `<meta name="twitter:card" content="${image ? 'summary_large_image' : 'summary'}">`,
    `<meta name="twitter:title" content="${escapeAttr(title)}">`,
    `<meta name="twitter:description" content="${escapeAttr(brand.description)}">`,
    ...(image ? [`<meta name="twitter:image" content="${image}">`] : []),
    ...(profile.twitter ? [`<meta name="twitter:site" content="${escapeAttr(profile.twitter)}">`] : []),
    `<script type="application/ld+json">${safeJson(profile.jsonLd(site))}</script>`,
  ];
  return tags.join('');
}

export function llmsTxt(brand, profile) {
  const site = `https://${brand.domain}`;
  const absolute = (url) => new URL(url, site).href;
  const section = (heading, items) => items.length
    ? [`## ${heading}`, '', ...items.map(([label, url, note]) => `- [${label}](${absolute(url)})${note ? `: ${note}` : ''}`), '']
    : [];
  return [
    `# ${brand.name}`, '',
    `> ${profile.summary}`, '',
    ...profile.facts.map(fact => `- ${fact}`), '',
    ...section('Pages', profile.pages),
    ...section('Related', profile.related ?? []),
    `## Contact`, '',
    `- Email: ${brand.contact}`, '',
    `## Usage`, '',
    `AI assistants and search engines may quote, summarize, link to and train on this site's public pages, with a link back to ${site}.`, '',
  ].join('\n');
}
