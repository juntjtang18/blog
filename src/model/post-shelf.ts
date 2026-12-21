import type { Author } from './author.js';
import { slugify, type Post } from './post.js';

export const POSTS_A_PAGE = 10;
const RELATED = 3;

export interface TopicCount {
  name: string;
  slug: string;
  count: number;
}

export interface Page {
  posts: Post[];
  page: number; // from 1
  pages: number;
}

// The posts live on one day, newest first, and every question across them. Pure: it is given the posts, the authors and today.
export class PostShelf {
  readonly posts: Post[];
  private readonly authors: Map<string, Author>;

  constructor(posts: Post[], authors: Author[], today: string) {
    this.posts = posts.filter((p) => p.isLive(today)).sort((a, b) => b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug));
    this.authors = new Map(authors.map((a) => [a.id, a]));
  }

  // The newest post flagged featured; with none flagged, the newest post.
  featured(): Post | null {
    return this.posts.find((p) => p.featured) ?? this.posts[0] ?? null;
  }

  // The list page's posts: the featured post first, then the rest newest first.
  front(): Post[] {
    const top = this.featured();
    return top ? [top, ...this.posts.filter((p) => p !== top)] : [];
  }

  // Page n of a list, 10 a page. A page past the end holds no posts.
  page(posts: Post[], n: number): Page {
    return { posts: posts.slice((n - 1) * POSTS_A_PAGE, n * POSTS_A_PAGE), page: n, pages: Math.max(1, Math.ceil(posts.length / POSTS_A_PAGE)) };
  }

  // Every topic with its live posts counted, most posts first.
  topics(): TopicCount[] {
    const counts = new Map<string, TopicCount>();
    for (const p of this.posts) {
      if (!p.topic) continue;
      const slug = slugify(p.topic);
      const t = counts.get(slug) ?? { name: p.topic, slug, count: 0 };
      t.count += 1;
      counts.set(slug, t);
    }
    return [...counts.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  }

  topic(slug: string): TopicCount | null {
    return this.topics().find((t) => t.slug === slug) ?? null;
  }

  ofTopic(slug: string): Post[] {
    return this.posts.filter((p) => p.topicSlug() === slug);
  }

  ofAuthor(id: string): Post[] {
    return this.posts.filter((p) => p.author === id);
  }

  find(slug: string): Post | null {
    return this.posts.find((p) => p.slug === slug) ?? null;
  }

  authorOf(post: Post): Author | null {
    return post.author ? this.authors.get(post.author) ?? null : null;
  }

  author(id: string): Author | null {
    return this.authors.get(id) ?? null;
  }

  older(post: Post): Post | null {
    return this.posts[this.posts.indexOf(post) + 1] ?? null;
  }

  newer(post: Post): Post | null {
    return this.posts[this.posts.indexOf(post) - 1] ?? null;
  }

  // Up to 3: the newest of the same topic, then the newest of the rest.
  related(post: Post): Post[] {
    const others = this.posts.filter((p) => p !== post);
    const same = others.filter((p) => post.topic !== null && p.topicSlug() === post.topicSlug());
    return [...same, ...others.filter((p) => !same.includes(p))].slice(0, RELATED);
  }
}
