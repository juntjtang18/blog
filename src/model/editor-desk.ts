import type { Author } from './author.js';
import type { Post, PostState } from './post.js';

// One line of the editor's list of posts.
export interface EditorRow {
  post: Post;
  state: PostState;
  author: Author | null;
}

// Every post as writers see it (D2 §4): drafts and scheduled ones too, newest date first, each with its state.
// Pure: it is given the posts, the authors and today.
export class EditorDesk {
  private readonly posts: Post[];
  private readonly authors: Map<string, Author>;

  constructor(posts: Post[], authors: Author[], private readonly today: string) {
    this.posts = [...posts].sort((a, b) => b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug));
    this.authors = new Map(authors.map((a) => [a.id, a]));
  }

  rows(): EditorRow[] {
    return this.posts.map((post) => ({ post, state: post.state(this.today), author: post.author ? (this.authors.get(post.author) ?? null) : null }));
  }
}
