// A demo host: the three objects D1 §5 asks for, on a bare Fastify app. Run: npm run example → http://localhost:3040/blog
// Pick the skin with ?skin=grid|index|reading (kept in a cookie), as a host's Appearance setting would.
// The editor (D2) is at http://localhost:3040/admin/blog. The demo's posts are copied into memory at start, so writing
// in the editor never changes the files in example/posts/; a real host gives MySqlStore over its database.
import Fastify, { type FastifyRequest } from 'fastify';

import { Blog, BlogEditor, BlogPages, EditorPages, EditorRoutes, FileStore, MemoryStore, blogRoutes, type Frame, type PageContent, type PostStore } from '../src/index.js';

const SKINS = ['grid', 'index', 'reading'];

const skinOf = (request: FastifyRequest) => {
  const asked = (request.query as { skin?: string }).skin;
  return asked ?? /(?:^|; )skin=(\w+)/.exec(request.headers.cookie ?? '')?.[1] ?? 'grid';
};

class DemoFrame implements Frame {
  skin(request: FastifyRequest): string {
    return skinOf(request);
  }

  page(content: PageContent, request: FastifyRequest): string {
    const current = skinOf(request);
    const picker = SKINS.map((s) => `<a href="?skin=${s}"${s === current ? ' aria-current="page"' : ''}>${s}</a>`).join('');
    return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${content.title}</title>
<meta name="description" content="${content.description}">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Manrope:wght@600;800&family=Source+Sans+3:wght@400;600&display=swap">
<style>
:root { --ui-bg: #F7F5F0; --ui-surface: #FFFFFF; --ui-soft: #F4F8FC; --ui-line: #DCE3EC; --ui-line2: #E6EBF1; --ui-ink: #1F3550; --ui-ink2: #2C4466;
  --ui-muted: #50627A; --ui-d1: #E9F0F8; --ui-d3: #2F6CB3; --ui-radius-card: 20px; --ui-font-heading: Manrope, system-ui, sans-serif; }
body { margin: 0; background: var(--ui-bg); color: var(--ui-ink); font: 17px/1.6 'Source Sans 3', system-ui, sans-serif; }
.bar { background: var(--ui-d1); border-bottom: 1px solid var(--ui-line); }
.bar div { max-width: 1152px; margin: 0 auto; padding: 14px 32px; display: flex; gap: 16px; align-items: center; flex-wrap: wrap; }
.bar strong { font-family: Manrope, sans-serif; font-size: 20px; margin-right: auto; }
.bar a { color: var(--ui-ink); text-decoration: none; padding: 8px 14px; border-radius: 999px; font-size: 15px; }
.bar a[aria-current] { background: #fff; font-weight: 600; }
</style>
${content.head}
</head>
<body>
<header class="bar"><div><strong>Demo site</strong><span>Skin:</span>${picker}</div></header>
${content.body}
</body>
</html>`;
  }
}

// The example posts, authors and pictures, copied into a store the editor may change.
async function copyInto(store: PostStore, from: PostStore) {
  const at = new Date();
  for (const post of await from.all()) await store.savePost(post, 'example', at);
  for (const author of await from.authors()) await store.saveAuthor(author, 'example', at);
  for (const { file } of await from.pictures()) await store.savePicture(file, (await from.media(file))!, 'example', at);
}
const store = new MemoryStore();
await copyInto(store, new FileStore(new URL('./posts/', import.meta.url)));

const site = { name: 'Demo site', url: 'http://localhost:3040', intro: 'How AI draws building systems, and what we learn doing it.' };
const blog = new Blog({ store });
const pages = new BlogPages({ site, frame: new DemoFrame() });
// The editor's frame: the demo's page with no skin. A real host puts its guard around the editor (who may write).
const editorFrame = { page: (content: PageContent, request: FastifyRequest) => new DemoFrame().page(content, request) };
const editor = new EditorRoutes(new BlogEditor({ store }), new EditorPages({ site, frame: editorFrame, path: '/admin/blog' }), () => 'demo writer');

const app = Fastify();
app.addHook('onSend', async (request, reply) => {
  const asked = (request.query as { skin?: string }).skin;
  if (asked) reply.header('set-cookie', `skin=${asked}; Path=/; SameSite=Lax`);
});
await app.register(blogRoutes(blog, pages));
await app.register(editor.plugin());
await app.listen({ port: Number(process.env.PORT ?? 3040) });
console.log('demo blog on http://localhost:3040/blog, its editor on http://localhost:3040/admin/blog');
