import type { Entry, ListView, PostView } from '../../../business/blog.js';
import type { BlogSkin, SkinContext } from '../../blog-skin.js';
import { html, type Html } from '../../html.js';
import { bodyHtml } from '../../markdown.js';
import { avatar, byline, cover, listHeading, longDate, pager, rssLink, share, time, topicLink, type BlogUrls } from '../../parts.js';

// Skin A · Featured + grid: the featured post large, the rest as cards; a centred post with a wide cover.
export class GridSkin implements BlogSkin {
  readonly id = 'grid';

  list(view: ListView, { site, urls }: SkinContext): Html {
    const empty = !view.featured && !view.entries.length;
    return html`<div class="blog bl-grid">
<header class="bl-head"><div>${listHeading(view, site.intro, urls)}</div>${rssLink(urls)}</header>
${empty ? html`<p class="bl-lead">The first post is coming soon.</p>` : ''}
${view.featured ? this.feature(view.featured, urls) : ''}
${view.entries.length ? html`<section class="bl-latest">${view.featured ? html`<h2 class="bl-label">Latest</h2>` : ''}<div class="bl-cards">${view.entries.map((e) => this.card(e, urls))}</div></section>` : ''}
${pager(view, urls)}
</div>`;
  }

  post({ entry, related }: PostView, { site, urls }: SkinContext): Html {
    const { post, author } = entry;
    return html`<div class="blog bl-grid">
<article class="bl-article">
  <header class="bl-col bl-post-head">
    <p class="bl-meta"><a href="${urls.home()}">← Blog</a></p>
    ${topicLink(post, urls)}
    <h1 class="bl-title">${post.title}</h1>
    ${post.description ? html`<p class="bl-lead">${post.description}</p>` : ''}
    <div class="bl-by">${author ? avatar(author, urls) : ''}${byline(entry, urls)}</div>
  </header>
  ${cover(post, urls, 'bl-cover bl-cover--wide', true)}
  <div class="bl-col bl-prose">${bodyHtml(post)}</div>
  <footer class="bl-col bl-post-foot">
    <div>${topicLink(post, urls)}</div>
    <div class="bl-share">${share(post, `${site.url}${urls.post(post.slug)}`)}</div>
  </footer>
</article>
${related.length ? html`<section class="bl-latest bl-more"><h2 class="bl-label">More posts</h2><div class="bl-cards">${related.map((e) => this.card(e, urls))}</div></section>` : ''}
</div>`;
  }

  private feature({ post, author }: Entry, urls: BlogUrls): Html {
    return html`<a class="bl-feature" href="${urls.post(post.slug)}">
  ${cover(post, urls, 'bl-cover', true)}
  <div class="bl-feature-text">
    ${post.topic ? html`<p class="bl-meta">${post.topic}</p>` : ''}
    <h2 class="bl-feature-title">${post.title}</h2>
    ${post.description ? html`<p class="bl-lead">${post.description}</p>` : ''}
    <div class="bl-by">${author ? avatar(author, urls) : ''}<p class="bl-meta">${author ? html`${author.name} · ` : ''}${time(post.date)} · ${post.readingMinutes()} min read</p></div>
  </div>
</a>`;
  }

  private card({ post }: Entry, urls: BlogUrls): Html {
    return html`<a class="bl-card" href="${urls.post(post.slug)}">
  ${post.cover ? cover(post, urls, 'bl-cover') : html`<div class="bl-cover bl-cover--none" aria-hidden="true"><span>${post.topic ?? ''}</span></div>`}
  ${post.topic ? html`<p class="bl-meta">${post.topic}</p>` : ''}
  <h3 class="bl-card-title">${post.title}</h3>
  <p class="bl-meta">${longDate(post.date)}</p>
</a>`;
  }
}
