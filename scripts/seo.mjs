// Search, social and AI metadata for each page, plus /llms.txt.
// The site-specific facts live in each repo's scripts/site-profile.mjs.

const escapeAttr = (value) => String(value).replace(/[&<>"']/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[character]);

// JSON inside <script> must not be able to close the tag.
const safeJson = (value) => JSON.stringify(value, null, 2).replace(/</g, '\\u003c');

// The tags in <head> for one page of site-pages.mjs. JSON-LD about the site goes on the homepage only.
export function seoHead(brand, profile, page) {
  const site = `https://${brand.domain}`;
  const image = new URL(page.image ?? profile.image, site).href;
  const tags = [
    ...(page.alerts ? ['<link rel="preconnect" href="https://firestore.googleapis.com" crossorigin>'] : []),
    page.search === false ? '<meta name="robots" content="noindex">' : `<link rel="canonical" href="${site + page.path}">`,
    `<meta property="og:type" content="website">`,
    `<meta property="og:site_name" content="${escapeAttr(brand.name)}">`,
    `<meta property="og:title" content="${escapeAttr(page.title)}">`,
    `<meta property="og:description" content="${escapeAttr(page.description)}">`,
    ...(page.search === false ? [] : [`<meta property="og:url" content="${site + page.path}">`]),
    `<meta property="og:locale" content="en_US">`,
    `<meta property="og:image" content="${image}">`,
    `<meta property="og:image:width" content="1200">`,
    `<meta property="og:image:height" content="630">`,
    `<meta property="og:image:alt" content="${escapeAttr(page.title)}">`,
    `<meta name="twitter:card" content="summary_large_image">`,
    ...(page.path === '/' ? [
      `<link rel="alternate" type="text/plain" href="/llms.txt" title="Summary for AI assistants">`,
      `<script type="application/ld+json">${safeJson(profile.jsonLd(site))}</script>`,
    ] : []),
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
