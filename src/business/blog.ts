import type { Picture, PostStore } from '../data/post-store.js';
import { Author } from '../model/author.js';
import { Post } from '../model/post.js';
import { PostShelf, type TopicCount } from '../model/post-shelf.js';

// One post with its author, as a page shows it.
export interface Entry {
  post: Post;
  author: Author | null;
}

// A list page: all posts, one topic's or one author's.
export interface ListView {
  kind: 'all' | 'topic' | 'author';
  name: string | null; // the topic's or author's name
  path: string; // its address under the blog: '', 'topic/{slug}' or 'author/{id}'
  author: Author | null; // on an author's list
  featured: Entry | null; // the large post: on the first page of all posts only
  entries: Entry[]; // the other posts of this page
  page: number;
  pages: number;
  topics: TopicCount[];
  total: number; // every live post
}

export interface PostView {
  entry: Entry;
  older: Post | null;
  newer: Post | null;
  related: Entry[];
  topics: TopicCount[];
}

export interface BlogOptions {
  store: PostStore;
  now?: () => Date; // the clock; tests set it
}

// The blog: reads the store on each call, builds the shelf for today, answers each page.
export class Blog {
  private readonly store: PostStore;
  private readonly now: () => Date;

  constructor({ store, now = () => new Date() }: BlogOptions) {
    this.store = store;
    this.now = now;
  }

  async home(page = 1): Promise<ListView | null> {
    const shelf = await this.shelf();
    const view = this.list(shelf, 'all', null, '', shelf.front(), page);
    if (view && page === 1 && view.entries.length) view.featured = view.entries.shift()!;
    return view;
  }

  async topic(slug: string, page = 1): Promise<ListView | null> {
    const shelf = await this.shelf();
    const topic = shelf.topic(slug);
    return topic ? this.list(shelf, 'topic', topic.name, `topic/${slug}`, shelf.ofTopic(slug), page) : null;
  }

  async author(id: string, page = 1): Promise<ListView | null> {
    const shelf = await this.shelf();
    const author = shelf.author(id);
    const posts = shelf.ofAuthor(id);
    const view = author && posts.length ? this.list(shelf, 'author', author.name, `author/${id}`, posts, page) : null;
    if (view) view.author = author;
    return view;
  }

  async post(slug: string): Promise<PostView | null> {
    const shelf = await this.shelf();
    const post = shelf.find(slug);
    if (!post) return null;
    const entry = (p: Post): Entry => ({ post: p, author: shelf.authorOf(p) });
    return { entry: entry(post), older: shelf.older(post), newer: shelf.newer(post), related: shelf.related(post).map(entry), topics: shelf.topics() };
  }

  // Every live post, newest first: RSS and sitemap.
  async feed(): Promise<Post[]> {
    return (await this.shelf()).posts;
  }

  picture(file: string): Promise<Picture | null> {
    return this.store.media(file);
  }

  private async shelf(): Promise<PostShelf> {
    const [posts, authors] = await Promise.all([this.store.all(), this.store.authors()]);
    return new PostShelf(posts.map((r) => new Post(r)), authors.map((r) => new Author(r)), this.now().toISOString().slice(0, 10));
  }

  // A page that does not exist (0, or past the last) is no page; page 1 of an empty blog is.
  private list(shelf: PostShelf, kind: ListView['kind'], name: string | null, path: string, posts: Post[], n: number): ListView | null {
    const page = shelf.page(posts, n);
    if (!Number.isInteger(n) || n < 1 || n > page.pages) return null;
    return {
      kind, name, path, author: null, featured: null, page: page.page, pages: page.pages, topics: shelf.topics(), total: shelf.posts.length,
      entries: page.posts.map((p) => ({ post: p, author: shelf.authorOf(p) })),
    };
  }
}
