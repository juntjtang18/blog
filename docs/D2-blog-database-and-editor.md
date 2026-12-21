# D2 · blog — Posts in the database, written on the website

**Status:** 2026-12-21, design for review (package ecmonster/aec-ai#94, aec-ai #95)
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

## 3. Classes

What is new or changed beside D1 §4:

```mermaid
classDiagram
  direction LR
  class PostStore {
    <<interface>>
    +all() PostRecord[]
    +authors() AuthorRecord[]
    +media(file) Picture
    +savePost(record, by)
    +removePost(slug)
    +saveAuthor(record, by)
    +removeAuthor(id)
    +pictures() PictureInfo[]
    +savePicture(file, picture, by)
    +removePicture(file)
  }
  class MySqlStore {
    +constructor(sql)
  }
  class MemoryStore
  class FileStore
  class BlogEditor {
    +constructor(store, now)
    +posts() EditorList
    +post(slug) PostRecord
    +save(input, by) Saved or Failed
    +remove(slug)
    +preview(markdown) html
    +authors() / saveAuthor / removeAuthor
    +pictures() / savePicture / removePicture
  }
  class EditorPages {
    +constructor(site, frame)
    +list(view, request) html
    +post(record, request) html
    +authors(view, request) html
  }
  PostStore <|.. MySqlStore
  PostStore <|.. MemoryStore
  PostStore <|.. FileStore
  BlogEditor --> PostStore
  blogEditorRoutes --> BlogEditor
  blogEditorRoutes --> EditorPages
```

| Layer | Class | Its job | Never |
|---|---|---|---|
| Data | `MySqlStore` | The three tables through the host's pool (any object with mysql2's `query(sql, params)`); the package does not depend on mysql2 | Knows live dates, HTML or who may write |
| Data | `MemoryStore` | The same in memory, for tests and a host copy without a database | Outlives its process |
| Data | `FileStore` | Reads as before; now also writes `{slug}.md`, `.blog.json` and `media/` | — |
| Business | `BlogEditor` | Every post (drafts and scheduled too) with its state; checks a save (slug, title, date, a picture's name and type); renders a preview | HTML pages, HTTP, who may write |
| UI | `EditorPages` | The editor's pages (§4), in the frame the host gives | Reads the store |
| UI | `blogEditorRoutes` | The editor's addresses under the path the host gives | Decides who may use them |

`Blog`, `BlogPages`, the skins and `blogRoutes` do not change.

**Who may write is the host's.** The package has no sign-in and no roles (security is an interceptor around the routes, never in the blog). The host registers `blogEditorRoutes` inside its own guard, and gives `by(request)`: the name `updated_by` keeps.

**Nothing is held between requests** (A2 §9): each page reads the store, so a post saved on one process shows on every other at its next view.

## 4. The editor

Mounted where the host says (aec-ai: `/admin/blog`), drawn in the host's frame (aec-ai: its admin page with the admin tabs). One look, not skinned: the editor is a tool, the skins are for readers.

| Page | Address | What it holds |
|---|---|---|
| Posts | `{editor}` | Every post, newest date first: title, date, state (Draft, Scheduled, Live), topic, last saved by and when; New post |
| A post | `{editor}/new`, `{editor}/post/{slug}` | Title, address (slug), date, description, author, topic, cover and its words, featured, draft; the Markdown body with a Preview beside it; Save, View on site (when live), Delete |
| Pictures | on the post page | Upload; every picture with its name, a copy-into-post button and Delete |
| Authors | `{editor}/authors` | Each author: id, name, role, one-line bio, photo; add, edit, delete |

- **Slug:** filled from the title on a new post, editable until the first save; fixed after, because a live address is linked from outside. To move a post, make a new one and delete the old.
- **Save** answers on the page: saved, or what to fix ("Add a date"). Title and date are required even on a draft, so every saved post is one readers could see once it is live.
- **Preview** renders the body exactly as the post page will (same Markdown, same `bl-prose` styles).
- **Pictures** go up one by one (a `PUT` of the file itself, no form library), up to 10 MB, png, jpg, gif, webp or svg.
- **Delete** asks once in the browser, then removes the row.
- Markdown is drawn as written, HTML too (D1 §7): the writers are the host's own staff behind its guard, the same trust as before.

Editor addresses (all under `{editor}`):

| Method | Address | Does |
|---|---|---|
| GET | `/`, `/new`, `/post/{slug}`, `/authors` | The pages |
| POST | `/post` | Save a post (JSON) |
| DELETE | `/post/{slug}` | Remove a post |
| POST | `/preview` | The body as HTML |
| PUT | `/picture/{file}` | Save a picture (its bytes) |
| DELETE | `/picture/{file}` | Remove a picture |
| POST | `/author`, DELETE `/author/{id}` | Save or remove an author |

## 5. What the host gives

```ts
import { Blog, BlogEditor, BlogPages, EditorPages, MySqlStore, MemoryStore, BLOG_MIGRATIONS, blogRoutes, blogEditorRoutes } from '@langgo/blog';

const store = pool ? new MySqlStore(pool) : new MemoryStore();

app.register(blogRoutes(new Blog({ store }), new BlogPages({ site, frame: siteFrame })));
app.register(async (admin) => {
  admin.addHook('preHandler', requireRole('admin'));                     // the host's guard
  admin.register(blogEditorRoutes(new BlogEditor({ store }), new EditorPages({ site, frame: adminFrame, path: '/admin/blog' }), { by: (r) => r.principal.email }));
});

// migrations: the host runs BLOG_MIGRATIONS with its own ({ name, sql }[], each applied once)
```

| The host gives | What it is |
|---|---|
| A store | `MySqlStore(pool)` over its own database (or `MemoryStore`, `FileStore`) |
| Its migrations runner | Runs `BLOG_MIGRATIONS` (`blog_1_posts`, `blog_2_authors`, `blog_3_pictures`) once, like its own |
| A guard | Around `blogEditorRoutes`: who may write |
| `by(request)` | The writer's name for `updated_by` |
| An editor frame | `page(content, request)`: the host's admin page around the editor |

## 6. aec-ai

- Run `BLOG_MIGRATIONS` in its migrations; `MySqlStore(pool)` when the copy has a database, `MemoryStore` when not.
- Admin → **Blog** tab (`/admin/blog`), role admin, `by` = the account's email.
- The site's posts folder (`src/blog/data/posts/`) and its build copy step go; the banned-words test reads the database's posts instead (an e2e on the MySQL test database).
- There are no posts to move: the folder holds none.

## 7. Plan

1. **Package v0.2.0** (ecmonster/aec-ai#94): `PostStore` writes; `MySqlStore`, `MemoryStore`, `FileStore` writes; `BLOG_MIGRATIONS`; `BlogEditor`, `EditorPages`, `blogEditorRoutes`, the editor's stylesheet; the example host gets the editor. Tests: unit on `BlogEditor` and each store; `MySqlStore` against a real MySQL (a local container, gated by `BLOG_TEST_DB_URL`); route tests for every editor address. Release `v0.2.0` by tag on `main`.
2. **aec-ai** (ecmonster/aec-ai#95): bump to `#v0.2.0`, migrations, the store, Admin → Blog, remove the posts folder; e2e on MySQL: write a post in the editor, see it on `/blog`. Verify on test.aec-ai.com.

## 8. Done when

- An admin writes a post on `/admin/blog`, saves, and readers see it on `/blog` at once, on every process.
- A post dated later shows as Scheduled in the editor and 404 to readers until its day; a draft never shows.
- A picture uploaded in the editor shows in the post; replaced, it shows the new one on the next view.
- The host's guard is the editor's only door: in aec-ai's e2e a visitor and a non-admin account get no editor page and no save.
- Swapping `MySqlStore` for `MemoryStore` or `FileStore` changes no other line.

## 9. Left out

- Post history and restoring an old version
- More than one editor on one post at once (the last save wins)
- Scheduling by hour (a post goes live by day, UTC, as in D1)
- A rich-text editor (the body is Markdown, with a preview)
- Writers other than the host's own staff, and sanitizing their HTML

## 10. For you to decide

1. **Pictures in the database** (as above), or in S3 beside aec-ai's videos?
2. **Who writes:** admin role only (as above), or a new writer role?
3. **Slug fixed after the first save** (as above), or editable with the old address sent on to the new one?
