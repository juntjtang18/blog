import type { FastifyRequest } from 'fastify';

import type { ListView, PostView } from '../business/blog.js';
import type { Log } from '../data/post-store.js';
import type { Post } from '../model/post.js';
import type { BlogSkin, Frame, PageContent, Site, SkinContext } from './blog-skin.js';
import { html, xml, type Html } from './html.js';
import { BlogUrls } from './parts.js';
import { GridSkin } from './skins/grid/grid-skin.js';
import { IndexSkin } from './skins/index/index-skin.js';
import { ReadingSkin } from './skins/reading/reading-skin.js';

// Every skin the package ships; the first is the one an unknown id falls back to.
export const SKINS: readonly BlogSkin[] = [new GridSkin(), new IndexSkin(), new ReadingSkin()];

const RSS_ITEMS = 20;

export interface BlogPagesOptions {
  site: Site;
  frame: Frame;
  log?: Log;
}

// Draws each page in the skin the host's frame names, then hands it to the frame. Never reads the store.
export class BlogPages {
  readonly site: Required<Site>;
  readonly urls: BlogUrls;
  private readonly frame: Frame;
  private readonly log: Log;

  constructor({ site, frame, log = console }: BlogPagesOptions) {
    this.site = { name: site.name, url: site.url.replace(/\/$/, ''), path: site.path ?? '/blog', intro: site.intro ?? '', language: site.language ?? 'en' };
    this.urls = new BlogUrls(this.site.path);
    this.frame = frame;
    this.log = log;
  }

  list(view: ListView, request: FastifyRequest): Promise<string> {
    const skin = this.skinFor(request);
    const title = view.name ?? 'Blog';
    const path = this.urls.list(view.path, view.page);
    const description = view.kind === 'all' && this.site.intro ? this.site.intro : `${title} — ${this.site.name} blog`;
    return this.page(request, {
      title: `${title} — ${this.site.name}`,
      description,
      head: this.head(skin, path, title, description, null, 'website'),
      body: skin.list(view, this.context()).value,
    });
  }

  post(view: PostView, request: FastifyRequest): Promise<string> {
    const skin = this.skinFor(request);
    const { post } = view.entry;
    const description = post.description ?? post.title;
    return this.page(request, {
      title: `${post.title} — ${this.site.name}`,
      description,
      head: this.head(skin, this.urls.post(post.slug), post.title, description, post.cover ? this.urls.media(post.cover) : null, 'article'),
      body: skin.post(view, this.context()).value,
    });
  }

  // The newest twenty, for feed readers and the tools that post a new entry.
  rss(posts: Post[]): string {
    const abs = (path: string) => xml(`${this.site.url}${path}`);
    const items = posts.slice(0, RSS_ITEMS).map((p) => `
  <item>
    <title>${xml(p.title)}</title>
    <link>${abs(this.urls.post(p.slug))}</link>
    <guid isPermaLink="true">${abs(this.urls.post(p.slug))}</guid>
    <pubDate>${new Date(`${p.date}T12:00:00Z`).toUTCString()}</pubDate>
    <description>${xml(p.description ?? '')}</description>${p.topic ? `\n    <category>${xml(p.topic)}</category>` : ''}
  </item>`).join('');
    return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
<channel>
  <title>${xml(this.site.name)} blog</title>
  <link>${abs(this.urls.home())}</link>
  <description>${xml(this.site.intro || `${this.site.name} blog`)}</description>
  <language>${xml(this.site.language)}</language>${items}
</channel>
</rss>
`;
  }

  sitemap(posts: Post[]): string {
    const abs = (path: string) => xml(`${this.site.url}${path}`);
    const urls = [`  <url><loc>${abs(this.urls.home())}</loc></url>`, ...posts.map((p) => `  <url><loc>${abs(this.urls.post(p.slug))}</loc><lastmod>${p.date}</lastmod></url>`)];
    return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.join('\n')}
</urlset>
`;
  }

  // The skin the frame names; an id the package does not know gives the first skin, with a warning.
  skinFor(request: FastifyRequest): BlogSkin {
    const id = this.frame.skin(request);
    const skin = SKINS.find((s) => s.id === id);
    if (!skin) this.log.warn(`blog: no skin "${id}"; drawing ${SKINS[0]!.id}`);
    return skin ?? SKINS[0]!;
  }

  private context(): SkinContext {
    return { site: this.site, urls: this.urls };
  }

  private async page(request: FastifyRequest, content: PageContent): Promise<string> {
    return this.frame.page(content, request);
  }

  private head(skin: BlogSkin, path: string, title: string, description: string, image: string | null, type: 'website' | 'article'): string {
    const abs = `${this.site.url}${path}`;
    const tags: Html = html`<link rel="canonical" href="${abs}">
<link rel="alternate" type="application/rss+xml" title="${this.site.name} blog" href="${this.urls.rss()}">
<link rel="stylesheet" href="${this.site.path}/assets/base.css">
<link rel="stylesheet" href="${this.site.path}/assets/${skin.id}.css">
<meta property="og:type" content="${type}">
<meta property="og:site_name" content="${this.site.name}">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${description}">
<meta property="og:url" content="${abs}">
${image ? html`<meta property="og:image" content="${this.site.url}${image}">` : ''}
<meta name="twitter:card" content="${image ? 'summary_large_image' : 'summary'}">`;
    return tags.value;
  }
}
