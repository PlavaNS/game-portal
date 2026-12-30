// The /guides/ section: original long-form articles from data/articles.json (written by scripts/write-articles.mjs).
// Called once by build.mjs, English only.
// A paid article (data/featured.json 'article') carries sponsored: { by, url, anchor }: it is labelled Sponsored and its link gets rel="sponsored".
export function emitArticles({ ART, all, topics, layout, write, addUrl, textPage, abs, ur, esc, gHref, tHref, cfg, adSlot, KID_TOPICS, card }) {
  // Optional per article: hero {src, alt}, and per section img {src, alt, cap} (our own 1200x675 webp with a -720 copy)
  // and games [slugs] (shown as the site's game cards). In body text, [words](game:slug) links a game, [words](/path/) a page.
  const fig = (im, eager) => `<figure class="art-fig"><img src="${esc(ur(im.src))}" srcset="${esc(ur(im.src.replace(/\.webp$/, '-720.webp')))} 720w, ${esc(ur(im.src))} 1200w" sizes="(max-width: 820px) 100vw, 780px" alt="${esc(im.alt)}" width="1200" height="675" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async">${im.cap ? `<figcaption>${esc(im.cap)}</figcaption>` : ''}</figure>`;
  const para = t => esc(t).replace(/\[([^\]]+)\]\((game:[a-z0-9-]+|\/[^)\s]*|https:\/\/iloveallbooks\.com\/[^)\s]*)\)/g, (m, w, h) => `<a href="${h.startsWith('game:') ? gHref({ slug: h.slice(5) }) : h.startsWith('https:') ? h : ur(h)}">${w}</a>`);
  const bySlug = new Map(all.map(g => [g.slug, g]));
  const topicBy = new Map(topics.map(t => [t.slug, t]));
  const items = Object.entries(ART)
    .filter(([, a]) => topicBy.has(a.topic) && a.picks.filter(p => bySlug.has(p.slug)).length >= 3)
    .sort((a, b) => a[1].title.localeCompare(b[1].title));
  if (!items.length) return;
  for (const [slug, a] of items) {
    const t = topicBy.get(a.topic);
    const picks = a.picks.filter(p => bySlug.has(p.slug));
    const ad = a.sponsored || KID_TOPICS.has(a.topic) ? '' : adSlot('lead'); // no banners in a paid article or a kids guide
    const same = items.filter(([s, o]) => o.topic === a.topic && s !== slug).slice(0, 2);
    const body = `<nav class="crumbs"><a href="${ur('/')}">Home</a> &rsaquo; <a href="${ur('/guides/')}">Guides</a> &rsaquo; <span>${esc(t.h1)}</span></nav>
<article class="text"><h1>${esc(a.title)}</h1>
${a.sponsored ? `<p class="spon-label">Sponsored article, paid for by ${esc(a.sponsored.by)}</p>` : ''}
${a.hero ? fig(a.hero, true) : ''}
<p class="lead">${para(a.intro)}</p>
${ad}
${a.sections.map(s => `<h2>${esc(s.h2)}</h2>${s.img ? fig(s.img) : ''}${s.body.map(p => `<p>${para(p)}</p>`).join('')}${s.games && card ? `<div class="grid art-games">${s.games.filter(g => bySlug.has(g)).map(g => card(bySlug.get(g))).join('')}</div>` : ''}`).join('\n')}
${a.sponsored ? `<p>Sponsored link: <a href="${esc(a.sponsored.url)}" rel="sponsored noopener" target="_blank">${esc(a.sponsored.anchor)}</a></p>` : ''}
${ad}
<h2>Games to try</h2>
<ul class="picks">${picks.map(p => `<li><a href="${gHref({ slug: p.slug })}">${esc(p.title)}</a>: ${esc(p.line)}</li>`).join('')}</ul>
<h2>Questions people ask</h2>
${a.faq.map(([q, an]) => `<h3>${esc(q)}</h3><p>${esc(an)}</p>`).join('')}
<p>More on this topic: <a href="${tHref(t.slug)}">${esc(t.h1)}</a>${same.map(([s, o]) => ` &middot; <a href="${ur(`/guides/${s}/`)}">${esc(o.title)}</a>`).join('')} &middot; <a href="${ur('/guides/')}">All guides</a></p>
</article>`;
    const ld = [{
      '@context': 'https://schema.org', '@type': 'Article', headline: a.title, description: a.description,
      datePublished: a.date, dateModified: a.updated || a.date, mainEntityOfPage: abs(`/guides/${slug}/`), ...(a.hero ? { image: abs(a.hero.src) } : {}),
      author: { '@type': 'Organization', name: cfg.name, url: abs('/') }, publisher: { '@type': 'Organization', name: cfg.name, url: abs('/') },
    }, {
      '@context': 'https://schema.org', '@type': 'FAQPage',
      mainEntity: a.faq.map(([q, an]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: an } })),
    }];
    write(`guides/${slug}/index.html`, layout({ title: `${a.title} | ${cfg.name}`, desc: a.description, canonical: abs(`/guides/${slug}/`), body, jsonld: ld, ogImage: a.hero ? abs(a.hero.src) : undefined }));
    addUrl(`/guides/${slug}/`, 0.6, null, a.updated || a.date);
  }
  const byTopic = new Map();
  for (const [slug, a] of items) (byTopic.get(a.topic) || byTopic.set(a.topic, []).get(a.topic)).push([slug, a]);
  const html = `<p class="lead">Practical guides to the kinds of games on ${esc(cfg.name)}: how to get better, where to start, and how the different types play.</p>${adSlot('lead')}
${[...byTopic.entries()].sort((x, y) => topicBy.get(x[0]).h1.localeCompare(topicBy.get(y[0]).h1)).map(([tp, list]) => `<h2><a href="${tHref(tp)}">${esc(topicBy.get(tp).h1)}</a></h2>
<ul class="picks">${list.map(([s, o]) => `<li><a href="${ur(`/guides/${s}/`)}">${esc(o.title)}</a>${o.sponsored ? ' <small class="spon-label">Sponsored</small>' : ''}</li>`).join('')}</ul>`).join('\n')}`;
  textPage('guides', 'Game Guides and Tips', html, `Guides to browser games: tips for getting better, beginner starts and the main types explained, for ${byTopic.size} kinds of games.`, [], 0.7);
}
