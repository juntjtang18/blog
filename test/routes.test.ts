import assert from 'node:assert/strict';
import { test } from 'node:test';

import Fastify, { type FastifyRequest } from 'fastify';

import { Blog, BlogPages, FileStore, blogRoutes, type Frame, type PageContent } from '../src/index.js';

const quiet = { warn: () => {} };

// A host: the skin comes from ?skin=, the frame wraps the content in a bare page.
class TestFrame implements Frame {
  skin(request: FastifyRequest) {
    return (request.query as { skin?: string }).skin ?? 'grid';
  }
  page(content: PageContent) {
    return `<!doctype html><html><head><title>${content.title}</title>${content.head}</head><body><header>SITE BAR</header>${content.body}</body></html>`;
  }
}

async function host(warnings: string[] = [], path?: string) {
  const blog = new Blog({ store: new FileStore(new URL('./fixtures/posts/', import.meta.url), quiet), now: () => new Date('2026-06-01T12:00:00Z') });
  const pages = new BlogPages({ site: { name: 'Test site', url: 'https://example.com/', path, intro: 'Notes from the test site.' }, frame: new TestFrame(), log: { warn: (m) => warnings.push(m) } });
  const app = Fastify();
  await app.register(blogRoutes(blog, pages));
  return app;
}

for (const skin of ['grid', 'index', 'reading']) {
  test(`skin ${skin}: list, topic, author and post pages`, async () => {
    const app = await host();
    const list = await app.inject(`/blog?skin=${skin}`);
    assert.equal(list.statusCode, 200);
    assert.match(list.body, /SITE BAR/);
    assert.match(list.body, new RegExp(`class="blog bl-${skin}`));
    assert.match(list.body, new RegExp(`/blog/assets/${skin}\\.css`));
    for (const title of ['The first post', 'The second post', 'The third post']) assert.match(list.body, new RegExp(title));
    assert.doesNotMatch(list.body, /A post for later|A draft/);

    const topic = await app.inject(`/blog/topic/electrical?skin=${skin}`);
    assert.equal(topic.statusCode, 200);
    assert.match(topic.body, /The first post/);
    assert.doesNotMatch(topic.body, /The second post/);

    const author = await app.inject(`/blog/author/george-fan?skin=${skin}`);
    assert.equal(author.statusCode, 200);
    assert.match(author.body, /George Fan/);

    const post = await app.inject(`/blog/first-post?skin=${skin}`);
    assert.equal(post.statusCode, 200);
    assert.match(post.body, /<strong>world<\/strong>/);
    assert.match(post.body, /<h2 id="a-heading-2">/);
    assert.match(post.body, /<link rel="canonical" href="https:\/\/example\.com\/blog\/first-post">/);
    assert.match(post.body, /og:image" content="https:\/\/example\.com\/blog\/media\/pic\.png"/);
  });
}

test('skin A draws the featured post large; skin B lists "On this page"; skin D counts topics', async () => {
  const app = await host();
  assert.match((await app.inject('/blog?skin=grid')).body, /class="bl-feature" href="\/blog\/second-post"/);
  assert.match((await app.inject('/blog/first-post?skin=reading')).body, /On this page[\s\S]*href="#a-heading"[\s\S]*href="#a-heading-2"/);
  assert.match((await app.inject('/blog?skin=index')).body, /Electrical<\/span><span class="bl-count">2</);
});

test('an unknown skin draws skin A, with a warning', async () => {
  const warnings: string[] = [];
  const app = await host(warnings);
  const res = await app.inject('/blog?skin=fancy');
  assert.equal(res.statusCode, 200);
  assert.match(res.body, /class="blog bl-grid/);
  assert.match(warnings.join('\n'), /no skin "fancy"/);
});

test('404: a later post, a draft, an unknown post, topic or author, a page past the end', async () => {
  const app = await host();
  for (const url of ['/blog/later-post', '/blog/draft-post', '/blog/nope', '/blog/topic/nope', '/blog/author/nobody', '/blog/page/2', '/blog/page/0', '/blog/page/x', '/blog/assets/nope.css', '/blog/media/nope.png']) {
    assert.equal((await app.inject(url)).statusCode, 404, url);
  }
});

test('a post whose author is unknown still shows, without the author', async () => {
  const res = await (await host()).inject('/blog/third-post');
  assert.equal(res.statusCode, 200);
  assert.match(res.body, /The third post/);
});

test('pictures and stylesheets: no-cache with an ETag, 304 while unchanged', async () => {
  const app = await host();
  for (const url of ['/blog/media/pic.png', '/blog/assets/base.css', '/blog/assets/index.css']) {
    const first = await app.inject(url);
    assert.equal(first.statusCode, 200, url);
    assert.equal(first.headers['cache-control'], 'no-cache');
    const again = await app.inject({ url, headers: { 'if-none-match': String(first.headers.etag) } });
    assert.equal(again.statusCode, 304, url);
  }
});

test('RSS and sitemap list the live posts only', async () => {
  const app = await host();
  const rss = await app.inject('/blog/rss.xml');
  assert.match(rss.headers['content-type'] as string, /rss\+xml/);
  assert.match(rss.body, /<link>https:\/\/example\.com\/blog\/third-post<\/link>/);
  assert.doesNotMatch(rss.body, /later-post|draft-post/);
  const sitemap = await app.inject('/blog/sitemap.xml');
  assert.match(sitemap.body, /<loc>https:\/\/example\.com\/blog\/first-post<\/loc><lastmod>2026-01-10<\/lastmod>/);
});

test('the blog mounts at the path the site gives', async () => {
  const app = await host([], '/news');
  assert.equal((await app.inject('/news')).statusCode, 200);
  assert.match((await app.inject('/news')).body, /href="\/news\/first-post"/);
  assert.equal((await app.inject('/blog')).statusCode, 404);
});
