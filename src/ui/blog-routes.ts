import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';

import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';

import type { Blog } from '../business/blog.js';
import { SKINS, type BlogPages } from './blog-pages.js';

const HTML = 'text/html; charset=utf-8';

// The stylesheets the pages link: base.css, and one for each skin.
const STYLESHEETS = new Map<string, URL>([
  ['base', new URL('./base.css', import.meta.url)],
  ...SKINS.map((s) => [s.id, new URL(`./skins/${s.id}/${s.id}.css`, import.meta.url)] as [string, URL]),
]);

// A file the browser asks for each time: 304 while it has not changed, so a replaced picture or a new stylesheet shows at once.
function sendFresh(request: FastifyRequest, reply: FastifyReply, type: string, body: Buffer | string) {
  const etag = `"${createHash('sha1').update(body).digest('base64url')}"`;
  reply.header('cache-control', 'no-cache').header('etag', etag);
  if (request.headers['if-none-match'] === etag) return reply.code(304).send();
  return reply.type(type).send(body);
}

// The blog's addresses (D1 §2), at the path the site gives (/blog when left out). Register with app.register(blogRoutes(blog, pages)).
export function blogRoutes(blog: Blog, pages: BlogPages) {
  const base = pages.site.path;
  const page = (n?: string) => (n === undefined ? 1 : /^\d+$/.test(n) ? Number(n) : 0);
  const send = (reply: FastifyReply, body: string | null) => (body === null ? reply.callNotFound() : reply.type(HTML).send(body));

  return async (app: FastifyInstance) => {
    type Paged = { Params: { n?: string } };
    type ById = { Params: { id: string; n?: string } };

    for (const route of [base, `${base}/page/:n`]) {
      app.get<Paged>(route, async (request, reply) => {
        const view = await blog.home(page(request.params.n));
        return send(reply, view && (await pages.list(view, request)));
      });
    }
    for (const route of [`${base}/topic/:id`, `${base}/topic/:id/page/:n`]) {
      app.get<ById>(route, async (request, reply) => {
        const view = await blog.topic(request.params.id, page(request.params.n));
        return send(reply, view && (await pages.list(view, request)));
      });
    }
    for (const route of [`${base}/author/:id`, `${base}/author/:id/page/:n`]) {
      app.get<ById>(route, async (request, reply) => {
        const view = await blog.author(request.params.id, page(request.params.n));
        return send(reply, view && (await pages.list(view, request)));
      });
    }

    app.get(`${base}/rss.xml`, async (_request, reply) =>
      reply.type('application/rss+xml; charset=utf-8').header('cache-control', 'public, max-age=600').send(pages.rss(await blog.feed())));
    app.get(`${base}/sitemap.xml`, async (_request, reply) =>
      reply.type('application/xml; charset=utf-8').header('cache-control', 'public, max-age=600').send(pages.sitemap(await blog.feed())));

    app.get<{ Params: { file: string } }>(`${base}/media/:file`, async (request, reply) => {
      const picture = await blog.picture(request.params.file);
      return picture ? sendFresh(request, reply, picture.type, picture.body) : reply.callNotFound();
    });

    app.get<{ Params: { name: string } }>(`${base}/assets/:name`, async (request, reply) => {
      const file = STYLESHEETS.get(request.params.name.replace(/\.css$/, ''));
      const css = file && request.params.name.endsWith('.css') ? await readFile(file, 'utf8').catch(() => null) : null;
      return css === null ? reply.callNotFound() : sendFresh(request, reply, 'text/css; charset=utf-8', css);
    });

    app.get<{ Params: { slug: string } }>(`${base}/:slug`, async (request, reply) => {
      const view = await blog.post(request.params.slug);
      return send(reply, view && (await pages.post(view, request)));
    });
  };
}
