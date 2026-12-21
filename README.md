# @langgo/blog

A blog any site adds with three objects: a **store** (where the posts are), its **site** (name and address) and a **frame** (the site's page around the blog, and which skin to draw). The package draws the list, topic, author and post pages in one of three skins, and serves pictures, RSS and a sitemap. Its **editor** lets the site's staff write posts on the site; with `MySqlStore` a saved post shows at once.

Design: [docs/D1-blog-module.md](docs/D1-blog-module.md) (the blog) · [docs/D2-blog-database-and-editor.md](docs/D2-blog-database-and-editor.md) (the database and the editor).

## Add it to a site

```bash
npm install github:juntjtang18/blog#v0.2.1
```

```ts
import { Blog, BlogPages, FileStore, blogRoutes, type Frame } from '@langgo/blog';

// 1. Where the posts are stored
const blog = new Blog({ store: new FileStore(new URL('./blog/posts/', import.meta.url)) });

// 2. The site, and 3. its frame
class SiteFrame implements Frame {
  skin(request) { return 'grid'; }                        // 'grid' (A) | 'index' (D) | 'reading' (B)
  page(content, request) {                                // content: { title, description, head, body }
    return layout({ title: content.title, head: content.head, body: appBar(request) + content.body });
  }
}
const pages = new BlogPages({
  site: { name: 'aec-ai', url: 'https://aec-ai.com', intro: 'How AI draws building systems.' },  // path: '/blog' by default
  frame: new SiteFrame(),
});

await app.register(blogRoutes(blog, pages));             // a Fastify app
```

- `frame.skin(request)` is asked on every request, so each reader can have their own skin. An unknown id draws `grid`, with a warning.
- `frame.page` may be async (to read the signed-in user, for example).
- Colours come from ui-kit's `--ui-*` tokens and headings use `--ui-font-heading`; without them the blog falls back to Soft Blueprint.
- A post that embeds a YouTube `<iframe>` needs `frame-src` for YouTube in the site's Content-Security-Policy.
- To keep posts somewhere else, write a class that implements `PostStore` (reads: `all`, `authors`, `media`, `pictures`; writes: `savePost`, `removePost`, `saveAuthor`, `removeAuthor`, `savePicture`, `removePicture`).

## Posts in the site's database, written in the editor

```ts
import { BLOG_MIGRATIONS, BlogEditor, EditorPages, EditorRoutes, MemoryStore, MySqlStore } from '@langgo/blog';

// The tables: run BLOG_MIGRATIONS ({ name, sql }[]) once each, with the site's own migrations.
const store = pool ? new MySqlStore(pool) : new MemoryStore();   // pool: mysql2's, or any object with query(sql, values)

// The reader's pages, on the same store
await app.register(blogRoutes(new Blog({ store }), pages));

// The editor, inside the site's own guard: who may write is the site's rule, never the package's.
await app.register(async (scope) => {
  scope.addHook('preHandler', requireRole('blog-editor'));
  const editor = new EditorRoutes(
    new BlogEditor({ store, wording: (text) => siteWordCheck(text) }),   // wording (optional): what to fix in a text, or null
    new EditorPages({ site, frame: adminFrame, path: '/admin/blog' }),   // adminFrame: { page(content, request) }
    (request) => request.principal.email,                                 // the name each save is kept under
  );
  await scope.register(editor.plugin());
});
```

| Editor address | Does |
|---|---|
| `GET {editor}` | Every post: title, date, state (Draft, Scheduled, Live), topic, author, last saved |
| `GET {editor}/new`, `GET {editor}/post/{slug}` | A post's form, its Markdown with a live preview, and the pictures |
| `GET {editor}/authors` | The authors |
| `POST {editor}/post` (JSON) | Save a post: `{ saved }`, or 422 `{ problems }` |
| `POST {editor}/preview` | The Markdown as the post page draws it |
| `PUT {editor}/picture/{file}` (the bytes) | Save a picture, up to 10 MB; the same name replaces it |
| `POST {editor}/author` (JSON) | Save an author |
| `DELETE {editor}/post/{slug}`, `/picture/{file}`, `/author/{id}` | Remove one |

- A post's address can change while it is a draft or scheduled; once live it is fixed.
- Title and date are required, even on a draft.
- The editor's script is `{editor}/assets/editor.js`, from the site's own address, so a Content-Security-Policy of `script-src 'self'` allows it.

## Addresses

| Address | Page |
|---|---|
| `/blog`, `/blog/page/{n}` | All posts, 10 a page; skin A shows the featured post large |
| `/blog/topic/{topic}`, `/blog/author/{id}` | One topic's or one author's posts |
| `/blog/{slug}` | One post |
| `/blog/media/{file}` | A picture from `media/` (no-cache + ETag) |
| `/blog/assets/{base,grid,index,reading}.css` | The stylesheets |
| `/blog/rss.xml`, `/blog/sitemap.xml` | The newest 20 posts; every post |

## Writing a post (FileStore)

```text
posts/
  {slug}.md       one post; the slug is its address: lower-case letters, digits, dashes
  media/          its pictures
  .blog.json      the authors: { "authors": { "george-fan": { "name": "George Fan", "role": "...", "bio": "...", "photo": "george.jpg" } } }
```

```markdown
---
title: An electrical TI set, drawn by AI and checked by an engineer
date: 2026-12-18
description: One line for the list, RSS and link previews.
author: george-fan
topic: Electrical
cover: ti-plan.png
cover_alt: AI-drawn main floor electrical plan
featured: true
draft: false
---

The post, in Markdown. A picture: ![What it shows](media/ti-plan.png)
```

- `title` and `date` are required; a post without them is left out, with a warning.
- A post shows from its `date` on (UTC), so it can be pushed ahead of its day; `draft: true` hides it.
- `featured: true` makes it skin A's large post; with none flagged, the newest post is.
- One `topic` a post. `## headings` become skin B's "On this page".

## Develop

```bash
npm install
npm test          # unit, store and route tests
npm run test:e2e  # MySqlStore on a throwaway MySQL 8 in Docker (port 3398)
npm run example   # a demo host on http://localhost:3040/blog (?skin=grid|index|reading), its editor on /admin/blog
```

The code follows A2: `ui/` → `business/` → `data/`, with `model/` (one object and its rules, no I/O) beside them and `shared/` for what every layer may use. `test/boundary.test.ts` fails the build when a file imports a layer above its own.

Released by tag on `main` (`v0.2.1`); hosts install the tag, and `prepare` builds `dist/` on install.
