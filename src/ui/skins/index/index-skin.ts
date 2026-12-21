import type { ListView, PostView } from '../../../business/blog.js';
import type { BlogSkin, SkinContext } from '../../blog-skin.js';
import { html, type Html } from '../../html.js';
import { bodyHtml } from '../../markdown.js';
import { avatar, cover, listHeading, longDate, pager, rssLink, share, shortDate, topicList, topicLink } from '../../parts.js';

// Skin D · Index + sidebar: topics beside the posts as rows; the post with its author and details beside it.
export class IndexSkin implements BlogSkin {
  readonly id = 'index';

  list(view: ListView, { site, urls }: SkinContext): Html {
    const current = view.kind === 'topic' ? view.path.slice('topic/'.length) : null;
    const rows = [...(view.featured ? [view.featured] : []), ...view.entries];
    return html`<div class="blog bl-index">
<aside class="bl-side">
  <div class="bl-side-head">${listHeading(view, site.intro, urls)}</div>
  ${view.topics.length ? html`<nav class="bl-topics" aria-label="Topics">
    <h2 class="bl-label">Topics</h2>
    <a href="${urls.home()}"${view.kind === 'all' ? html` aria-current="page"` : ''}><span>All posts</span><span class="bl-count">${view.total}</span></a>
    ${topicList(view.topics, current, urls)}
  </nav>` : ''}
  <div class="bl-follow"><h2 class="bl-label">Follow</h2>${rssLink(urls)}</div>
</aside>
<main class="bl-rows">
  ${rows.length ? '' : html`<p class="bl-lead">The first post is coming soon.</p>`}
  ${rows.map(({ post }) => html`<a class="bl-row" href="${urls.post(post.slug)}">
    <div class="bl-row-text">
      <p class="bl-meta">${post.topic ? html`${post.topic} · ` : ''}${longDate(post.date)}</p>
      <h2 class="bl-row-title">${post.title}</h2>
      ${post.description ? html`<p class="bl-desc">${post.description}</p>` : ''}
    </div>
    ${cover(post, urls, 'bl-cover bl-cover--thumb')}
  </a>`)}
  ${pager(view, urls)}
</main>
</div>`;
  }

  post({ entry, older }: PostView, { site, urls }: SkinContext): Html {
    const { post, author } = entry;
    return html`<div class="blog bl-index">
<header class="bl-post-head bl-wide">
  <p class="bl-meta"><a href="${urls.home()}">← Blog</a></p>
  <h1 class="bl-title">${post.title}</h1>
</header>
<aside class="bl-side bl-details">
  ${author ? html`<div class="bl-by">${avatar(author, urls, 'lg')}<div><a class="bl-name" href="${urls.author(author.id)}">${author.name}</a>${author.role ? html`<p class="bl-meta">${author.role}</p>` : ''}</div></div>` : ''}
  <dl>
    <dt>Published</dt><dd><time datetime="${post.date}">${shortDate(post.date)}, ${post.date.slice(0, 4)}</time></dd>
    <dt>Reading</dt><dd>${post.readingMinutes()} min</dd>
    ${post.topic ? html`<dt>Topic</dt><dd>${topicLink(post, urls)}</dd>` : ''}
  </dl>
  <div class="bl-share"><span class="bl-meta">Share</span><div>${share(post, `${site.url}${urls.post(post.slug)}`)}</div></div>
</aside>
<article class="bl-article">
  ${post.description ? html`<p class="bl-lead">${post.description}</p>` : ''}
  ${cover(post, urls, 'bl-cover', true)}
  <div class="bl-prose">${bodyHtml(post)}</div>
  ${author?.bio ? html`<div class="bl-author-box">${avatar(author, urls, 'lg')}<div><a class="bl-name" href="${urls.author(author.id)}">${author.name}</a><p class="bl-desc">${author.bio}</p></div></div>` : ''}
  <nav class="bl-next" aria-label="More posts">
    ${older ? html`<a href="${urls.post(older.slug)}"><span class="bl-meta">← Older</span><span class="bl-next-title">${older.title}</span></a>` : html`<span></span>`}
    <a href="${urls.home()}" class="bl-next--end"><span class="bl-meta">All posts →</span><span class="bl-next-title">Back to the blog</span></a>
  </nav>
</article>
</div>`;
  }
}
