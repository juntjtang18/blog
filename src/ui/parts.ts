import type { Entry, ListView } from '../business/blog.js';
import type { Author } from '../model/author.js';
import type { TopicCount } from '../model/post-shelf.js';
import type { Post } from '../model/post.js';
import { html, type Html } from './html.js';

// The blog's addresses, under the path it is mounted at.
export class BlogUrls {
  constructor(readonly base: string) {}

  home(page = 1): string {
    return page > 1 ? `${this.base}/page/${page}` : this.base;
  }

  list(path: string, page = 1): string {
    if (!path) return this.home(page);
    return page > 1 ? `${this.base}/${path}/page/${page}` : `${this.base}/${path}`;
  }

  topic(slug: string): string {
    return `${this.base}/topic/${slug}`;
  }

  author(id: string): string {
    return `${this.base}/author/${id}`;
  }

  post(slug: string): string {
    return `${this.base}/${slug}`;
  }

  media(file: string): string {
    return `${this.base}/media/${file}`;
  }

  rss(): string {
    return `${this.base}/rss.xml`;
  }
}

// The pieces every skin draws the same way.

const at = (date: string) => new Date(`${date}T12:00:00Z`);
export const longDate = (date: string) => at(date).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });
export const shortDate = (date: string) => at(date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
export const year = (date: string) => date.slice(0, 4);

export const time = (date: string, text = longDate(date)) => html`<time datetime="${date}">${text}</time>`;

export function avatar(author: Author, urls: BlogUrls, size: 'sm' | 'lg' = 'sm'): Html {
  return author.photo
    ? html`<img class="bl-avatar bl-avatar--${size}" src="${urls.media(author.photo)}" alt="">`
    : html`<span class="bl-avatar bl-avatar--${size}" aria-hidden="true">${author.initials()}</span>`;
}

export function cover(post: Post, urls: BlogUrls, className: string, eager = false): Html {
  return post.cover
    ? html`<div class="${className}"><img src="${urls.media(post.cover)}" alt="${post.coverAlt}" loading="${eager ? 'eager' : 'lazy'}"></div>`
    : html``;
}

export const topicLink = (post: Post, urls: BlogUrls) =>
  post.topic ? html`<a class="bl-topic" href="${urls.topic(post.topicSlug()!)}">${post.topic}</a>` : html``;

// "George Fan · December 18, 2026 · 6 min read"
export function byline({ post, author }: Entry, urls: BlogUrls): Html {
  return html`<p class="bl-meta">${author ? html`<a href="${urls.author(author.id)}">${author.name}</a> · ` : ''}${time(post.date)} · ${post.readingMinutes()} min read</p>`;
}

// The list's heading: "Blog", a topic's name or an author's name, and its line.
export function listHeading(view: ListView, intro: string, urls: BlogUrls): Html {
  if (view.kind === 'all') return html`<h1 class="bl-title">Blog</h1>${intro ? html`<p class="bl-lead">${intro}</p>` : ''}`;
  const line = view.kind === 'topic' ? 'Posts on this topic' : view.author?.role ?? 'Posts by this author';
  return html`<p class="bl-meta"><a href="${urls.home()}">Blog</a> /</p><h1 class="bl-title">${view.name}</h1><p class="bl-lead">${line}</p>`;
}

export function pager(view: ListView, urls: BlogUrls): Html {
  if (view.pages < 2) return html``;
  return html`<nav class="bl-pager" aria-label="Pages">
  ${view.page > 1 ? html`<a href="${urls.list(view.path, view.page - 1)}">← Newer posts</a>` : html`<span></span>`}
  <span class="bl-meta">Page ${view.page} of ${view.pages}</span>
  ${view.page < view.pages ? html`<a href="${urls.list(view.path, view.page + 1)}">Older posts →</a>` : html`<span></span>`}
</nav>`;
}

export function share(post: Post, absolute: string): Html {
  const url = encodeURIComponent(absolute);
  return html`<a href="https://www.linkedin.com/sharing/share-offsite/?url=${url}" rel="noopener" target="_blank">LinkedIn</a>
<a href="https://x.com/intent/post?url=${url}&amp;text=${encodeURIComponent(post.title)}" rel="noopener" target="_blank">X</a>
<a href="mailto:?subject=${encodeURIComponent(post.title)}&amp;body=${url}">Email</a>`;
}

export const rssLink = (urls: BlogUrls) =>
  html`<a class="bl-rss" href="${urls.rss()}"><svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 11a9 9 0 0 1 9 9"/><path d="M4 4a16 16 0 0 1 16 16"/><circle cx="5" cy="19" r="1"/></svg>RSS</a>`;

export const topicList = (topics: TopicCount[], current: string | null, urls: BlogUrls) =>
  topics.map((t) => html`<a href="${urls.topic(t.slug)}"${t.slug === current ? html` aria-current="page"` : ''}><span>${t.name}</span><span class="bl-count">${t.count}</span></a>`);
