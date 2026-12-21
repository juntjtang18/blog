import type { FastifyRequest } from 'fastify';

import type { ListView, PostView } from '../business/blog.js';
import type { Html } from './html.js';
import type { BlogUrls } from './parts.js';

// Who the host site is (D1 §5).
export interface Site {
  name: string; // e.g. aec-ai
  url: string; // its public address, no trailing slash: https://aec-ai.com
  path?: string; // where the blog is mounted; /blog when left out
  intro?: string; // one line under "Blog" on the list page
  language?: string; // en when left out
}

// What a skin draws a page from.
export interface SkinContext {
  site: Required<Site>;
  urls: BlogUrls;
}

// One whole design of the blog: its list pages and its post page. Its stylesheet is ./skins/{id}/{id}.css.
export interface BlogSkin {
  readonly id: string;
  list(view: ListView, ctx: SkinContext): Html;
  post(view: PostView, ctx: SkinContext): Html;
}

// What the blog hands the host's frame: one page's title, head tags and body.
export interface PageContent {
  title: string;
  description: string;
  head: string;
  body: string;
}

// The host's page around the package's content. The editor's frame (D2 §5) is only this: the editor has one look.
export interface PageFrame {
  page(content: PageContent, request: FastifyRequest): string | Promise<string>;
}

// The host's side of every reader's page (D1 §5): which skin a request is in, and the site's page around the blog's content.
export interface Frame extends PageFrame {
  skin(request: FastifyRequest): string;
}
