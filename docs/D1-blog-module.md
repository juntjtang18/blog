# D1 · blog — A shared blog module

**Status:** 2026-12-21, built on `dev` (ecmonster/aec-ai#91); not released yet
**Package:** `@langgo/blog` · repo [juntjtang18/blog](https://github.com/juntjtang18/blog), released by tag on `main`
**Skins:** A, D and B of [the four designs](https://claude.ai/artifact/DG3jsuzP79n4hufLcBqMw4) (sources in [design/project/](../design/project/))
**First host:** aec-ai, whose `src/blog` (PR ecmonster/aec-ai#90) this package replaces
**Follows:** A2 design and coding principles (three layers, one owner per rule, the view never reads data)

## 1. The line, and what changes

Any of our sites gets a blog by adding one package and three objects: a store that says where the posts are, the site's name and address, and a frame that wraps a page in the site's own top bar, footer and skin, and says which blog skin the page is in. The package does the rest: the list page, the post page, topic and author pages, pictures, RSS, the sitemap and link previews, each in the skin the frame names.

| Now | After |
|---|---|
| aec-ai's blog is code inside aec-ai (`src/blog`) | aec-ai's blog is `@langgo/blog`, and any other site can add the same package |
| The blog code knows aec-ai's top bar and name | The host gives a `Frame` and a `site` |
| Posts are read from one fixed folder | The host gives a `PostStore`; `FileStore(dir)` ships with the package |
| One plain list and a plain post page | Three blog skins, each a whole design: A (featured + grid), D (index + sidebar) and B (reading list) (§2) |
| Pictures are kept by browsers for a day | Pictures are checked against the server on every view (§7) |

## 2. Skins and pages

The four designs were reviewed on 2026-12-21. Decided: the blog has **skins**, and each skin is one whole design, list and post page together. Three ship: **A**, **D** and **B**. A skin is to the blog what a site skin is to the site (aec-ai D10): the whole look, not one page.

| Skin | Id | List page | Post page |
|---|---|---|---|
| A · Featured + grid | `grid` | The featured post large (cover, title, description, author, date, reading time), then the rest as cards with covers in a grid | Centred column: topic, title, description, author and date; the cover wide; the post; topic and share links; "More posts" as three cards |
| D · Index + sidebar | `index` | A side column with the topics and their counts and the follow links (RSS); the posts as rows, a small cover on the right | Title over the page; a side column with the author, date, reading time, topic and share links; the post with its cover; an author box and older / all posts at the end |
| B · Reading list | `reading` | Text only: posts grouped by year, the date on the left, title and description on the right | The post in a reading column, with "On this page" (its headings) beside it; older and newer at the end |

Both skins draw the same pages, from the same data:

| Page | Address | What it holds |
|---|---|---|
| List | `/blog`, `/blog/page/{n}` | The live posts, 10 a page, "Older posts" |
| Topic | `/blog/topic/{topic}` | The list page, holding one topic's posts |
| Author | `/blog/author/{author}` | The list page, holding one author's posts |
| Post | `/blog/{slug}` | One post |
| Picture | `/blog/media/{file}` | One picture a post shows |
| Feeds | `/blog/rss.xml`, `/blog/sitemap.xml` | Every live post (no skin) |

Which skin a page is in is the host's answer, through its `Frame` (§5). aec-ai gives each site skin a blog skin (decided 2026-12-21: Workbench → A, Conversation → D, Drafting → B), so the blog follows the skin a reader picks in Appearance and needs no setting of its own. An id the package does not know gives skin A, with a warning in the log.

Every page carries a canonical link and link-preview tags (title, description, cover). Colours come from the host's palette: both skins' stylesheets use only ui-kit's `--ui-*` colours.

## 3. Data structure

Posts and authors live wherever the store keeps them. With `FileStore` that is one folder in the host's repo:

```text
posts/
  {slug}.md       one post: front matter + Markdown body
  media/          the pictures posts show
  .blog.json      the authors
```

```mermaid
erDiagram
  AUTHOR ||--o{ POST : writes
  POST {
    string slug PK "from the file name: lower-case letters, digits, dashes"
    string title "required"
    date date "required; the post shows from this day (UTC)"
    string description
    string author FK "an id in .blog.json"
    string topic "one topic a post"
    string cover "a picture in media/"
    string cover_alt
    bool featured "skin A's large post; none flagged: the newest"
    bool draft "hidden while true"
    text body "Markdown"
  }
  AUTHOR {
    string id PK
    string name "required"
    string role
    string bio "one line"
    string photo "a picture in media/"
  }
```

A post has one topic and no tags (decided 2026-12-21). A topic is a value on a post, not a table: the topic page and the counts come from the posts. Worked out on each request, never stored: reading time, topic counts, related posts, older and newer, the feeds.

**Example**

`posts/ai-draws-ti-electrical.md`

```markdown
---
title: An electrical TI set, drawn by AI and checked by an engineer
date: 2026-12-18
description: What the AI drew, what the engineer changed, and why.
author: george-fan
topic: Electrical
cover: ti-plan.png
cover_alt: AI-drawn main floor electrical plan
featured: true
---

A tenant improvement job starts with a floor plan and a short list of what the space is for. ...
```

`posts/.blog.json`

```json
{ "authors": { "george-fan": { "name": "George Fan", "role": "Electrical engineer", "bio": "...", "photo": "george.jpg" } } }
```

Bad data never stops the blog. A post without a title or date, an author id that is not in `.blog.json`, or a cover that is missing is logged as a warning: the post is skipped, or shown without the author or cover.

## 4. Classes

```mermaid
classDiagram
  direction LR
  class PostStore {
    <<interface>>
    +all() PostRecord[]
    +authors() AuthorRecord[]
    +media(file) Picture
  }
  class FileStore {
    +constructor(dir)
  }
  class Post {
    +slug +title +date +topic +cover ...
    +isLive(today) bool
    +readingMinutes() int
    +headings() Heading[]
  }
  class Author {
    +id +name +role +bio +photo
  }
  class PostShelf {
    +constructor(posts, authors, today)
    +featured() Post
    +page(n) Post[]
    +topics() TopicCount[]
    +ofTopic(topic) Post[]
    +ofAuthor(id) Post[]
    +find(slug) Post
    +older(post) Post
    +related(post) Post[]
  }
  class Blog {
    +constructor(store)
    +home(page) HomeView
    +topic(topic, page) HomeView
    +author(id, page) HomeView
    +post(slug) PostView
    +picture(file) Picture
    +feed() Post[]
  }
  class BlogPages {
    +constructor(site, frame)
    +home(view, request) html
    +post(view, request) html
    +rss(posts) xml
    +sitemap(posts) xml
  }
  class Frame {
    <<interface>>
    +skin(request) string
    +page(content, request) html
  }
  class BlogSkin {
    <<interface>>
    +id
    +stylesheet
    +home(view, site) html
    +post(view, site) html
  }
  class GridSkin
  class IndexSkin
  class ReadingSkin
  PostStore <|.. FileStore
  Blog --> PostStore
  Blog --> PostShelf
  PostShelf --> Post
  PostShelf --> Author
  BlogPages --> Frame
  BlogPages --> BlogSkin
  BlogSkin <|.. GridSkin
  BlogSkin <|.. IndexSkin
  BlogSkin <|.. ReadingSkin
  blogRoutes --> Blog
  blogRoutes --> BlogPages
```

| Layer | Class | Its job | Never |
|---|---|---|---|
| Data | `PostStore` | The interface every store meets: all post records, all authors, one picture | Knows pages, live dates or HTML |
| Data | `FileStore` | Reads `{slug}.md`, `.blog.json` and `media/` from the folder it is given | Holds anything between requests |
| Model | `Post`, `Author` | One post or author, built from a record; a post answers whether it is live on a day, how long it takes to read, and its headings (skin B's "On this page") | I/O, the clock |
| Model | `PostShelf` | The live posts, newest first, and every question across them: featured, a page, topics, by author, older, related | I/O, the clock (it is given `today`) |
| Business | `Blog` | Reads the store, builds the shelf for today, answers each page's view | HTML, HTTP |
| UI | `BlogPages` | Asks the `Frame` for the skin, has that skin draw the view, hands the result to the `Frame`; draws RSS and sitemap | Reads the store; knows any skin's markup |
| UI | `BlogSkin` | The interface every skin meets: an id, a stylesheet, a list page and a post page | Reads the store; knows the host |
| UI | `GridSkin`, `IndexSkin`, `ReadingSkin` | Skins A, D and B | Branches on another skin |
| UI | `blogRoutes` | Fastify controller: maps each address to `Blog`, then `BlogPages` | Rules, HTML |

```text
src/
  data/       post-store.ts (interface) · file-store.ts
  model/      post.ts · author.ts · post-shelf.ts
  business/   blog.ts
  ui/         blog-pages.ts · blog-routes.ts · blog-skin.ts (interfaces) · parts.ts (pieces every skin shares) · html.ts · markdown.ts · base.css
  ui/skins/   grid/ (grid-skin.ts · grid.css) · index/ (index-skin.ts · index.css) · reading/ (reading-skin.ts · reading.css)
  index.ts    the package's exports
```

Each request reads the store afresh: nothing is kept between requests, so a pushed post shows on the next view. A site's posts are a few dozen small files, so this costs little.

## 5. What the host gives

```ts
import { Blog, FileStore, BlogPages, blogRoutes, type Frame } from '@langgo/blog';

// 1. Where the posts are stored
const blog = new Blog({ store: new FileStore(new URL('./blog/posts/', import.meta.url)) });

// 2. The site, and 3. its frame
class SiteFrame implements Frame {
  // The blog skin for this request: aec-ai gives each site skin one
  skin(request) { return BLOG_SKIN[appearanceOf(request).skin]; }   // e.g. { workbench: 'grid', conversation: 'index', drafting: 'reading' }
  page(content, request) {
    return layout({ title: content.title, head: content.head, body: appBar(userOf(request)) + content.body });
  }
}
const pages = new BlogPages({ site: { name: 'aec-ai', url: 'https://aec-ai.com' }, frame: new SiteFrame() });

app.register(blogRoutes(blog, pages), { prefix: '/blog' });
```

| The host gives | What it is |
|---|---|
| `store` | A `PostStore`. Almost always `new FileStore(path)`; a host that keeps posts elsewhere writes its own class |
| `site` | Name and public address, for RSS, canonical links and link previews |
| `frame` | A `Frame`: says which blog skin a request is in, and wraps the blog's content (title, head tags, body) in the site's page |
| Routes | A Fastify app and the prefix. A host on another framework calls `Blog` and `BlogPages` from its own five routes |
| Its own rules | Its banned-words test over its posts; its Content-Security-Policy (a post that embeds a YouTube video needs `frame-src` for YouTube) |

## 6. A post page, end to end

```mermaid
sequenceDiagram
  participant B as browser
  participant R as blogRoutes
  participant G as Blog
  participant S as PostStore
  participant P as BlogPages
  participant F as host Frame
  B->>R: GET /blog/ai-draws-ti-electrical
  R->>G: post(slug)
  G->>S: all() · authors()
  S-->>G: records
  G->>G: PostShelf(posts, authors, today)
  G-->>R: PostView (post, author, older, related) or none → 404
  R->>P: post(view, request)
  P->>F: skin(request)
  F-->>P: grid
  P->>P: GridSkin.post(view, site)
  P->>F: page(content, request)
  F-->>P: the whole page
  P-->>R: html
  R-->>B: 200
```

## 7. Decided here

- **Pictures** are sent with `cache-control: no-cache` and an ETag. A browser asks each time and gets a short "not changed" reply, so a replaced picture shows at once, not after a day.
- **Markdown** is drawn with `marked`, HTML in a post as written: posts come from the host's own repo, the same trust as its code.
- **Featured:** skin A's large post is the newest post with `featured: true`; with none flagged, the newest post. A flag that is never set costs nothing, and the newest-post fallback means a site never has to think about it. (Asked 2026-12-21, left to this design.)
- **10 posts a page**, the featured post counted.
- **Reading time** = words ÷ 220, rounded up, at least 1 minute.
- **Related posts** = up to 3 newest posts of the same topic, then the newest of the rest.
- **Stylesheets:** `base.css` (what every skin shares) and one for each skin, served at `/blog/assets/{name}.css` with no-cache + ETag like pictures; all use only `--ui-*` colours, headings `--ui-font-heading`.
- **Pictures in a post** are written `media/{file}`: relative to the post's address, so they work at any mount path.
- **The frame's `page()`** may be async, so a host can read the signed-in user there.
- **Adding a skin** is a new class that meets `BlogSkin` plus its stylesheet, listed in the package's skins. No other class changes.

## 8. Plan

1. **Package** (this repo): the classes of §4, extracted from aec-ai's `src/blog`, with skins A, D and B drawn from the designs; unit tests on `Post`, `PostShelf` and `FileStore` (fixtures), one route test per page on a bare Fastify app. Release `v0.1.0` by tag on `main`.
2. **aec-ai adopts it** (ecmonster/aec-ai#92): install the package from its release tag (`github:juntjtang18/blog#v0.1.0`; the repo is public, so a host needs no key), write `SiteFrame` with a blog skin for each site skin, move its posts folder, remove `src/blog` and `blog.css`, keep its banned-words test.

## 9. Done when

- A host adds the package, the three objects and one `register` line, and every page of §2 works.
- Swapping `FileStore` for another `PostStore` changes no other line.
- A post with a future date or `draft: true` gives 404; bad data in one post leaves the others showing.
- A request in each skin shows that design's pages (A, D or B), on desktop and phone, in the host's palette.
- Swapping the skin changes no data and no address.

## 10. Decided 2026-12-21

1. **aec-ai's blog skins:** Workbench → A, Conversation → D, Drafting → B.
2. **Topic, no tags:** one `topic` a post.
3. **Featured:** the `featured` flag, falling back to the newest post (§7).
4. **Visibility:** public (changed 2026-12-21, was private), so a host installs the release tag with no deploy key (§8).

## 11. Left out

- Writing posts from an admin page (the store reads only; posts are pushed to git). Taken up in [D2](./D2-blog-database-and-editor.md): posts in the host's database, written in an editor
- Comments, likes, view counts, a mail newsletter
- Search (C's search box); topic buttons as filters on the list
- More than one language
