import assert from 'node:assert/strict';
import { test } from 'node:test';

import Fastify, { type FastifyRequest } from 'fastify';

import { Blog, BlogEditor, BlogPages, EditorPages, EditorRoutes, MemoryStore, blogRoutes, type PageContent } from '../src/index.js';

const NOW = new Date('2026-06-01T12:00:00Z');
const frame = { skin: () => 'grid', page: (c: PageContent) => `<!doctype html><html><head><title>${c.title}</title>${c.head}</head><body><header>SITE BAR</header>${c.body}</body></html>` };

// A host: the reader's pages and the editor on one store; its guard lets in a request with "x-writer", as a host's role check would.
async function host() {
  const store = new MemoryStore();
  const site = { name: 'Test site', url: 'https://example.com' };
  const app = Fastify();
  await app.register(blogRoutes(new Blog({ store, now: () => NOW }), new BlogPages({ site, frame, log: { warn: () => {} } })));
  await app.register(async (scope) => {
    scope.addHook('preHandler', async (request, reply) => {
      if (!request.headers['x-writer']) return reply.code(403).send('no');
    });
    const routes = new EditorRoutes(new BlogEditor({ store, now: () => NOW }), new EditorPages({ site, frame, path: '/admin/blog' }), (r: FastifyRequest) => String(r.headers['x-writer']));
    await scope.register(routes.plugin());
  });
  return { app, store };
}
const as = { 'x-writer': 'ann@example.com' };

test('a writer writes a post with a picture, and readers see it at once', async () => {
  const { app, store } = await host();
  const list = await app.inject({ url: '/admin/blog', headers: as });
  assert.equal(list.statusCode, 200);
  assert.match(list.body, /SITE BAR[\s\S]*No posts yet/);
  assert.match(list.body, /\/admin\/blog\/assets\/editor\.css/);
  assert.match(list.body, /\/blog\/assets\/base\.css/);

  const png = Buffer.from('89504e470d0a1a0a', 'hex');
  const up = await app.inject({ method: 'PUT', url: '/admin/blog/picture/plan.png', headers: { ...as, 'content-type': 'image/png' }, payload: png });
  assert.deepEqual([up.statusCode, up.json()], [200, { saved: 'plan.png' }]);

  const saved = await app.inject({ method: 'POST', url: '/admin/blog/post', headers: as, payload: { slug: 'first', title: 'First', date: '2026-05-01', cover: 'plan.png', body: 'Hello **world**\n\n![Plan](media/plan.png)' } });
  assert.deepEqual([saved.statusCode, saved.json()], [200, { saved: 'first' }]);
  assert.equal((await store.all())[0]!.updatedBy, 'ann@example.com');

  const post = await app.inject('/blog/first');
  assert.equal(post.statusCode, 200);
  assert.match(post.body, /<strong>world<\/strong>/);
  const pic = await app.inject('/blog/media/plan.png');
  assert.deepEqual([pic.statusCode, pic.headers['content-type'], pic.rawPayload], [200, 'image/png', png]);

  const edit = await app.inject({ url: '/admin/blog/post/first', headers: as });
  assert.equal(edit.statusCode, 200);
  assert.match(edit.body, /name="slug"[^>]*value="first" readonly/);
  assert.match(edit.body, /View on site/);
  assert.match(edit.body, /data-file="plan.png"/);
  assert.match(edit.body, /<img src="\/blog\/media\/plan.png" alt="Plan">/, 'the preview shows the post\'s pictures from the blog\'s address');
  assert.match((await app.inject({ url: '/admin/blog', headers: as })).body, /\/admin\/blog\/post\/first[\s\S]*Live/);
});

test('a save with problems answers 422 with what to fix', async () => {
  const { app } = await host();
  const res = await app.inject({ method: 'POST', url: '/admin/blog/post', headers: as, payload: { slug: 'x', title: '', date: '2026-05-01' } });
  assert.deepEqual([res.statusCode, res.json()], [422, { problems: ['Add a title.'] }]);
  const pic = await app.inject({ method: 'PUT', url: '/admin/blog/picture/plan.pdf', headers: { ...as, 'content-type': 'application/octet-stream' }, payload: Buffer.from('x') });
  assert.equal(pic.statusCode, 422);
});

test('preview, delete, authors, the new-post page and the assets', async () => {
  const { app } = await host();
  const preview = await app.inject({ method: 'POST', url: '/admin/blog/preview', headers: as, payload: { body: '## Hi\n\n*there*' } });
  assert.match(preview.body, /<h2 id="hi">Hi<\/h2>\s*<p><em>there<\/em><\/p>/);

  const fresh = await app.inject({ url: '/admin/blog/new', headers: as });
  assert.match(fresh.body, /New post[\s\S]*name="date" type="date" required value="2026-06-01"/);
  assert.doesNotMatch(fresh.body, /readonly/);

  await app.inject({ method: 'POST', url: '/admin/blog/post', headers: as, payload: { slug: 'gone', title: 'Gone', date: '2026-05-01' } });
  assert.equal((await app.inject({ method: 'DELETE', url: '/admin/blog/post/gone', headers: as })).statusCode, 204);
  assert.equal((await app.inject({ method: 'DELETE', url: '/admin/blog/post/gone', headers: as })).statusCode, 404);
  assert.equal((await app.inject('/blog/gone')).statusCode, 404);
  assert.equal((await app.inject({ url: '/admin/blog/post/gone', headers: as })).statusCode, 404);

  const author = await app.inject({ method: 'POST', url: '/admin/blog/author', headers: as, payload: { id: 'george-fan', name: 'George Fan' } });
  assert.deepEqual(author.json(), { saved: 'george-fan' });
  assert.match((await app.inject({ url: '/admin/blog/authors', headers: as })).body, /value="George Fan"/);
  assert.equal((await app.inject({ method: 'DELETE', url: '/admin/blog/author/george-fan', headers: as })).statusCode, 204);

  for (const [file, type] of [['editor.css', /text\/css/], ['editor.js', /javascript/]] as const) {
    const res = await app.inject({ url: `/admin/blog/assets/${file}`, headers: as });
    assert.equal(res.statusCode, 200);
    assert.match(String(res.headers['content-type']), type);
    assert.equal((await app.inject({ url: `/admin/blog/assets/${file}`, headers: { ...as, 'if-none-match': String(res.headers.etag) } })).statusCode, 304);
  }
  assert.equal((await app.inject({ url: '/admin/blog/assets/other.js', headers: as })).statusCode, 404);
});

test("the host's guard is the editor's only door", async () => {
  const { app, store } = await host();
  for (const [method, url] of [['GET', '/admin/blog'], ['GET', '/admin/blog/new'], ['POST', '/admin/blog/post'], ['PUT', '/admin/blog/picture/a.png'], ['POST', '/admin/blog/author']] as const) {
    const res = await app.inject({ method, url, payload: method === 'PUT' ? Buffer.from('x') : method === 'POST' ? { slug: 'a', title: 'A', date: '2026-05-01' } : undefined, headers: method === 'PUT' ? { 'content-type': 'image/png' } : {} });
    assert.equal(res.statusCode, 403, `${method} ${url}`);
  }
  assert.deepEqual(await store.all(), []);
  assert.deepEqual(await store.pictures(), []);
});
