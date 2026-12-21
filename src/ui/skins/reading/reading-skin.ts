import type { Entry, ListView, PostView } from '../../../business/blog.js';
import type { BlogSkin, SkinContext } from '../../blog-skin.js';
import { html, type Html } from '../../html.js';
import { bodyHtml } from '../../markdown.js';
import { byline, cover, listHeading, pager, rssLink, shortDate, year } from '../../parts.js';

// Skin B · Reading list: text only, by year; the post in a reading column with "On this page" beside it.
export class ReadingSkin implements BlogSkin {
  readonly id = 'reading';

  list(view: ListView, { site, urls }: SkinContext): Html {
    const entries = [...(view.featured ? [view.featured] : []), ...view.entries].sort((a, b) => b.post.date.localeCompare(a.post.date));
    const years = [...new Set(entries.map((e) => year(e.post.date)))];
    return html`<div class="blog bl-reading">
<header class="bl-head"><div>${listHeading(view, site.intro, urls)}</div>${rssLink(urls)}</header>
${entries.length ? '' : html`<p class="bl-lead">The first post is coming soon.</p>`}
${years.map((y) => html`<section class="bl-year"><h2 class="bl-label">${y}</h2>${entries.filter((e) => year(e.post.date) === y).map((e) => this.line(e, urls))}</section>`)}
${pager(view, urls)}
</div>`;
  }

  post({ entry, older, newer }: PostView, { urls }: SkinContext): Html {
    const { post } = entry;
    const headings = post.headings();
    return html`<div class="blog bl-reading bl-reading--post">
<article class="bl-article">
  <p class="bl-meta"><a href="${urls.home()}">← All posts</a></p>
  <h1 class="bl-title">${post.title}</h1>
  ${byline(entry, urls)}
  <div class="bl-prose bl-rule">
    ${post.description ? html`<p class="bl-lead">${post.description}</p>` : ''}
    ${cover(post, urls, 'bl-cover', true)}
    ${bodyHtml(post)}
  </div>
  <nav class="bl-next bl-rule" aria-label="More posts">
    ${newer ? html`<a href="${urls.post(newer.slug)}"><span class="bl-meta">Newer</span><span class="bl-next-title">${newer.title}</span></a>` : html`<span></span>`}
    ${older ? html`<a href="${urls.post(older.slug)}" class="bl-next--end"><span class="bl-meta">Older</span><span class="bl-next-title">${older.title}</span></a>` : html`<span></span>`}
  </nav>
</article>
${headings.length ? html`<aside class="bl-toc">
  <h2 class="bl-label">On this page</h2>
  <nav aria-label="On this page">${headings.map((h) => html`<a href="#${h.id}">${h.text}</a>`)}</nav>
</aside>` : ''}
</div>`;
  }

  private line({ post }: Entry, urls: { post(slug: string): string }): Html {
    return html`<a class="bl-line" href="${urls.post(post.slug)}">
  <p class="bl-meta"><time datetime="${post.date}">${shortDate(post.date)}</time></p>
  <div><h3 class="bl-line-title">${post.title}</h3>${post.description ? html`<p class="bl-desc">${post.description}</p>` : ''}</div>
</a>`;
  }
}
