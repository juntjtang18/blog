# D2 · blog — Posts in the database, written on the website

**Status:** 2026-12-21, package built and released as v0.2.0 (ecmonster/aec-ai#94); aec-ai adoption next (#95)
**Package:** `@langgo/blog` v0.2.0 · builds on [D1](./D1-blog-module.md)
**First host:** aec-ai (it runs on MySQL already: test and prod each have their own database)
**Follows:** A2 design and coding principles (three layers, one owner per rule, the view never reads data, stateless processes)

## 1. The line, and what changes

A site's posts live in the site's own database, and its staff write them on the site. Saving a post shows it at once: no push, no deploy.

| Now (v0.1.0) | After (v0.2.0) |
|---|---|
| Posts are `.md` files in the host's repo; a post needs a push and a deploy | Posts, authors and pictures are rows in the host's database |
| The store only reads | The store reads and writes: `PostStore` gains save and remove |
| One store ships: `FileStore` | Three: `MySqlStore` (the host's database), `MemoryStore` (tests, a copy without a database), `FileStore` (files, as before) |
| No way to write a post on the site | An editor: the posts, one post's form with a preview, pictures, authors |
| — | The package ships its tables as migrations; the host runs them with its own |

The pages readers see (D1 §2), the skins, RSS and the sitemap do not change.

## 2. Data structure

Three tables, the same fields as D1's front matter, so nothing above the store changes.

```mermaid
erDiagram
  blog_authors ||--o{ blog_posts : writes
  blog_pictures ||--o{ blog_posts : "cover of"
  blog_pictures ||--o{ blog_authors : "photo of"
  blog_posts {
    varchar slug PK "its address; lower-case letters, digits, dashes"
    varchar title "required"
    date date "required; shows from this day (UTC)"
    varchar description
    varchar author "a blog_authors id"
    varchar topic "one topic a post"
    varchar cover "a blog_pictures file"
    varchar cover_alt
    tinyint featured "skin A's large post"
    tinyint draft "hidden while 1"
    mediumtext body "Markdown"
    datetime updated_at
    varchar updated_by "who saved it last, as the host names them"
  }
  blog_authors {
    varchar id PK "george-fan"
    varchar name "required"
    varchar role
    varchar bio "one line"
    varchar photo "a blog_pictures file"
    datetime updated_at
    varchar updated_by
  }
  blog_pictures {
    varchar file PK "ti-plan.png; the name posts use"
    varchar type "image/png"
    mediumblob body "the picture, up to 10 MB"
    datetime updated_at
    varchar updated_by
  }
```

- **No foreign keys.** A post naming an author or a cover that is not there is bad data: logged as a warning, the post shown without it (D1 §3). A foreign key would instead refuse the save of the one field the writer is still fixing.
- **Pictures live in the database** with the posts: one place, one backup, served by the blog with no-cache + ETag as now. A blog has few pictures; 10 MB each is the cap.
- **No history table.** `updated_at` and `updated_by` say who saved last.
- InnoDB, `utf8mb4`.

**Example**

| slug | title | date | author | topic | cover | featured | draft |
|---|---|---|---|---|---|---|---|
| ai-draws-ti-electrical | An electrical TI set, drawn by AI and checked by an engineer | 2026-12-18 | george-fan | Electrical | ti-plan.png | 1 | 0 |
| panel-schedules | Panel schedules the AI fills in | 2027-01-08 | george-fan | Electrical | | 0 | 0 |

The second row is saved ahead of its day: readers see it from 2027-01-08 on; the editor shows it as Scheduled.

## 3. Layers and classes (A2)

The package follows A2: **UI → Business → Data**, each a folder of classes, with **models** beside them that hold the rules of one object and do no I/O. Every new piece is a class with one job; a layer calls only the layer below it. The reader side (D1 §4) already has this shape; the editor is added in the same seats.

```text
src/
  data/       post-store.ts (PostStore, the interface) · mysql-store.ts (MySqlStore) · memory-store.ts (MemoryStore)
              file-store.ts (FileStore) · blog-tables.ts (BLOG_MIGRATIONS)
  model/      records.ts (PostRecord, AuthorRecord, Picture, PictureInfo: the stored shapes) · post.ts (Post)
              author.ts (Author) · picture-file.ts (PictureFile) · post-shelf.ts (PostShelf) · editor-desk.ts (EditorDesk)
  business/   blog.ts (Blog, for readers) · blog-editor.ts (BlogEditor, for writers)
  ui/         readers: blog-pages.ts · blog-routes.ts · skins/ (as D1) · fresh.ts (sendFresh, both sides)
  ui/editor/  editor-pages.ts (EditorPages) · editor-routes.ts (EditorRoutes) · editor.css · editor.js
  shared/     log.ts (Log: what every layer may write to)
```

```mermaid
classDiagram
  direction LR
  class EditorRoutes {
    +constructor(editor, pages, by)
    +plugin() Fastify plugin
  }
  class EditorPages {
    +constructor(site, frame, path)
    +posts(desk, request) html
    +post(form, request) html
    +authors(view, request) html
    +preview(markdown) html
  }
  class BlogEditor {
    +constructor(store, now)
    +desk() EditorDesk
    +form(slug) PostForm
    +save(input, by) Saved or Problems
    +remove(slug)
    +authors() AuthorsView
    +saveAuthor(input, by) Saved or Problems
    +removeAuthor(id)
    +savePicture(file, bytes, by) Saved or Problems
    +removePicture(file)
  }
  class Post {
    +isLive(today) bool
    +state(today) Draft, Scheduled or Live
    +problems() string[]
    +canMoveTo(slug, today) bool
  }
  class Author {
    +problems() string[]
  }
  class PictureFile {
    +constructor(file, bytes)
    +type
    +problems() string[]
  }
  class EditorDesk {
    +constructor(posts, authors, today)
    +rows() EditorRow[]
  }
  class PostStore {
    <<interface>>
    +all() PostRecord[]
    +authors() AuthorRecord[]
    +media(file) Picture
    +pictures() PictureInfo[]
    +savePost(record, by, now)
    +removePost(slug)
    +saveAuthor(record, by, now)
    +removeAuthor(id)
    +savePicture(file, picture, by, now)
    +removePicture(file)
  }
  class MySqlStore {
    +constructor(sql)
  }
  class MemoryStore
  class FileStore
  EditorRoutes --> BlogEditor
  EditorRoutes --> EditorPages
  BlogEditor --> PostStore
  BlogEditor --> Post
  BlogEditor --> Author
  BlogEditor --> PictureFile
  BlogEditor --> EditorDesk
  PostStore <|.. MySqlStore
  PostStore <|.. MemoryStore
  PostStore <|.. FileStore
```

| Layer | Class | Its job | Never |
|---|---|---|---|
| UI | `EditorRoutes` | The controller: maps each editor address (§4) to one `BlogEditor` call, then `EditorPages` or a JSON answer | Rules, SQL, HTML strings; deciding who may use it |
| UI | `EditorPages` | Draws the editor's pages from the page models it is handed, in the host's frame, and the preview (the body as the post page draws it, picture paths pointed at the blog); `editor.js` calls the editor's addresses (save, preview, upload) | Reads the store or calls `BlogEditor` |
| Business | `BlogEditor` | Every writer's action: builds the models from what was sent, asks them (and the host's own word rules, `wording`, when given) for problems, saves through the store, hands back page models. Moving a post not yet live = save under the new address, then remove the old | HTML, HTTP, SQL, who may write |
| Model | `Post` | One post and its rules: live on a day, its state (Draft, Scheduled, Live), what is missing or wrong (title, date, address), whether its address may change (§4) | I/O, the clock (it is given `today`) |
| Model | `Author` | One author and its rules: an id and a name | I/O |
| Model | `PictureFile` | One picture and its rules: its name, type from the name (png, jpg, gif, webp, svg) and size (10 MB) | I/O |
| Model | `EditorDesk` | The posts list as writers see it: every post newest first, each with its state, author name and last save | I/O, the clock |
| Data | `PostStore` | The interface every store meets: read (as D1) and write; each write is given `by` and `now`, so no store reads the clock | Live dates, HTML, rules |
| Data | `MySqlStore` | The three tables through the host's pool: any object with mysql2's `query(sql, params)`, so the package does not depend on mysql2 | Holds rows between calls |
| Data | `MemoryStore` | The same in memory, for tests and a host copy without a database | Outlives its process |
| Data | `FileStore` | Reads as before; now also writes `{slug}.md`, `.blog.json` and `media/` | — |
| Data | `BLOG_MIGRATIONS` | The three tables' SQL as `{ name, sql }[]`, for the host's migration runner | Runs anything itself |

`Blog`, `BlogPages`, the skins and `blogRoutes` do not change.

**Who may write is the host's.** The package has no sign-in and no roles: security is an interceptor around the routes, never in the blog. The host registers `EditorRoutes` inside its own guard, and gives `by(request)`, the name `updated_by` keeps.

**Nothing is held between requests** (A2 §9): every call reads the store, so a post saved on one process shows on every other at its next view.

## 4. The editor

Mounted where the host says (aec-ai: `/admin/blog`), drawn in the host's frame (aec-ai: its admin page). One look, not skinned: the editor is a tool, the skins are for readers.

| Page | Address | What it holds |
|---|---|---|
| Posts | `{editor}` | Every post, newest date first: title, date, state (Draft, Scheduled, Live), topic, author, last saved by and when; New post |
| A post | `{editor}/new`, `{editor}/post/{slug}` | Title, address (slug), date, description, author, topic, cover and its words, featured, draft; the Markdown body with a Preview beside it; Save, View on site (when live), Delete |
| Pictures | on the post page | Upload; every picture with its name, a copy-into-post button and Delete |
| Authors | `{editor}/authors` | Each author: id, name, role, one-line bio, photo; add, edit, delete |

- **Address (slug):** filled from the title on a new post. It may change while the post is not live (a draft or scheduled): nobody links to it yet. Once live it is fixed, because readers, search engines and shared links point at it. (`Post.canMoveTo`; decided here, §10.)
- **Save** answers on the page: saved, or what to fix ("Add a date"). Title and date are required even on a draft, so every saved post is one readers could see once it is live.
- **Preview** renders the body exactly as the post page will (same Markdown, same `bl-prose` styles).
- **Pictures** go up one by one (a `PUT` of the file itself, no form library), up to 10 MB, png, jpg, gif, webp or svg.
- **Delete** asks once in the browser, then removes the row.
- Markdown is drawn as written, HTML too (D1 §7): the writers are the host's own staff behind its guard, the same trust as before.

Editor addresses (all under `{editor}`):

| Method | Address | Does |
|---|---|---|
| GET | `/`, `/new`, `/post/{slug}`, `/authors` | The pages |
| POST | `/post` | Save a post (JSON; `was` = its address before, to move a post not yet live): 200 `{ saved }` or 422 `{ problems }` |
| DELETE | `/post/{slug}` | Remove a post |
| POST | `/preview` | The body as HTML |
| PUT | `/picture/{file}` | Save a picture (its bytes) |
| DELETE | `/picture/{file}` | Remove a picture |
| POST | `/author`, DELETE `/author/{id}` | Save or remove an author |

## 5. What the host gives

```ts
import { Blog, BlogEditor, BlogPages, EditorPages, EditorRoutes, MySqlStore, MemoryStore, BLOG_MIGRATIONS, blogRoutes } from '@langgo/blog';

const store = pool ? new MySqlStore(pool) : new MemoryStore();

app.register(blogRoutes(new Blog({ store }), new BlogPages({ site, frame: siteFrame })));
app.register(async (scope) => {
  scope.addHook('preHandler', requireRole('blog-editor'));               // the host's guard
  const editor = new EditorRoutes(new BlogEditor({ store }), new EditorPages({ site, frame: editorFrame, path: '/admin/blog' }), (r) => r.principal.email);
  scope.register(editor.plugin());
});

// migrations: the host runs BLOG_MIGRATIONS with its own ({ name, sql }[], each applied once)
```

| The host gives | What it is |
|---|---|
| A store | `MySqlStore(pool)` over its own database (or `MemoryStore`, `FileStore`) |
| Its migrations runner | Runs `BLOG_MIGRATIONS` (`blog_1_posts`, `blog_2_authors`, `blog_3_pictures`) once, like its own |
| A guard | Around `EditorRoutes`: who may write |
| `by(request)` | The writer's name for `updated_by` |
| `wording(text)` (optional) | The site's own word rules: what to fix in a post's or author's text, or null; a save with a problem is refused |
| An editor frame | `page(content, request)`: the host's page around the editor |

## 6. aec-ai

- **Store:** `BLOG_MIGRATIONS` join its migrations; `MySqlStore(pool)` when the copy has a database, `MemoryStore` when not.
- **A role for writing posts: `blog-editor`.** An account holds many roles (account-core v0.3.0, its D2), so the guard asks for `blog-editor` alone, and each admin is granted it as well. A writer who is not an admin is granted only `blog-editor`; the role script grants and revokes one role.
- **Where it sits:** `/admin/blog`, a **Blog** tab among the admin tabs. Each tab shows to the role it needs, and the top bar's Admin link shows when the account holds any of them, taking it to the first tab it opens; a `blog-editor` alone sees only Blog.
- `by` = the account's email; `wording` = its one word check (`bannedWord`, A0 §15.3), so a post is checked before it is stored, as every customer-visible text is.
- The site's posts folder (`src/blog/data/posts/`) and its build copy step go; the banned-words check reads the database's posts (an e2e on the MySQL test database). There are no posts to move: the folder holds none.
- aec-ai's own code follows the same layers: the frame and the guard are UI; it adds no business or data code for the blog.

## 7. Plan

1. **Package v0.2.0** (ecmonster/aec-ai#94, done): the classes of §3; the example host gets the editor. Tests: unit on each model (`Post`, `Author`, `PictureFile`, `EditorDesk`) and on `BlogEditor` over `MemoryStore`; each store's writes; `MySqlStore` against a real MySQL (a local container, gated by `BLOG_TEST_DB_URL`); route tests for every editor address. Release `v0.2.0` by tag on `main`.
2. **aec-ai** (ecmonster/aec-ai#95): bump to blog `#v0.2.0` and account-core `#v0.3.0`, migrations, the store, the `blog-editor` role, Admin → Blog, remove the posts folder; e2e on MySQL: write a post in the editor, see it on `/blog`. Verify on test.aec-ai.com.

## 8. Done when

- An account holding `blog-editor` (every admin does) writes a post on `/admin/blog`, saves, and readers see it on `/blog` at once, on every process.
- A post dated later shows as Scheduled in the editor and 404 to readers until its day; a draft never shows.
- A post's address changes while it is not live, and is refused once it is.
- A picture uploaded in the editor shows in the post; replaced, it shows the new one on the next view.
- The host's guard is the editor's only door: in aec-ai's e2e a visitor and an account without `blog-editor` get no editor page and no save; a `blog-editor` sees only the Blog tab.
- Each class sits in one layer and calls only the layer below (a boundary test in the package, as aec-ai has).
- Swapping `MySqlStore` for `MemoryStore` or `FileStore` changes no other line.

## 9. Left out

- Post history and restoring an old version
- More than one editor on one post at once (the last save wins)
- Scheduling by hour (a post goes live by day, UTC, as in D1)
- A rich-text editor (the body is Markdown, with a preview)
- Sending an old address on to a new one (a live post's address does not change)
- Writers other than the host's own staff, and sanitizing their HTML

## 10. Decided 2026-12-21

1. **Pictures in the database** for now (`blog_pictures`); S3 can come later as another store.
2. **A role for writing posts:** aec-ai adds `blog-editor`, and each admin is granted it too (§6); an account may hold many roles (account-core v0.3.0).
3. **Address:** asked, left to this design: it may change while the post is not live, and is fixed once live (§4).
