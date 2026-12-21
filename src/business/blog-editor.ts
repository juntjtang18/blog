import type { PostStore } from '../data/post-store.js';
import { Author } from '../model/author.js';
import { EditorDesk } from '../model/editor-desk.js';
import { PictureFile } from '../model/picture-file.js';
import { Post } from '../model/post.js';
import type { AuthorRecord, PictureInfo, PostRecord } from '../model/records.js';

// What a writer sends for a post: the form's fields as they came, and `was`, the post's address before (none for a new post).
export interface PostInput {
  was?: unknown;
  slug?: unknown;
  title?: unknown;
  date?: unknown;
  description?: unknown;
  author?: unknown;
  topic?: unknown;
  cover?: unknown;
  coverAlt?: unknown;
  featured?: unknown;
  draft?: unknown;
  body?: unknown;
}

export interface AuthorInput {
  id?: unknown;
  name?: unknown;
  role?: unknown;
  bio?: unknown;
  photo?: unknown;
}

// A save's answer: what was saved (its address or name), or what to fix.
export type SaveAnswer = { saved: string } | { problems: string[] };

// The post page's model: the post (none for a new one), what its fields can pick from, and whether its address is fixed.
export interface PostForm {
  post: Post | null;
  live: boolean;
  authors: Author[];
  pictures: PictureInfo[];
  today: string;
}

export interface AuthorsView {
  authors: Author[];
  pictures: PictureInfo[];
}

export interface BlogEditorOptions {
  store: PostStore;
  now?: () => Date; // the clock; tests set it
  wording?: (text: string) => string | null; // the site's own word rules: what to fix in this text, or null
}

// One line of text from a form: trimmed, on one line; empty is none.
const line = (v: unknown) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '');
const optional = (v: unknown) => line(v) || undefined;

// Every writer's action (D2 §3): builds the models from what was sent, asks them what is wrong, saves through the
// store, and hands the pages their models. Who may write is the host's guard, around the routes; never here.
export class BlogEditor {
  private readonly store: PostStore;
  private readonly now: () => Date;
  private readonly wording: (text: string) => string | null;

  constructor({ store, now = () => new Date(), wording = () => null }: BlogEditorOptions) {
    this.store = store;
    this.now = now;
    this.wording = wording;
  }

  // Every post, drafts and scheduled ones too, each with its state.
  async desk(): Promise<EditorDesk> {
    const [posts, authors] = await Promise.all([this.store.all(), this.store.authors()]);
    return new EditorDesk(posts.map((r) => new Post(r)), authors.map((r) => new Author(r)), this.today());
  }

  // The post page: one post, or a new one when slug is null. null when the post is not there.
  async form(slug: string | null): Promise<PostForm | null> {
    const [posts, authors, pictures] = await Promise.all([this.store.all(), this.store.authors(), this.store.pictures()]);
    const record = slug === null ? null : posts.find((p) => p.slug === slug);
    if (record === undefined) return null;
    const post = record && new Post(record);
    const today = this.today();
    return { post, live: post ? post.isLive(today) : false, authors: authors.map((r) => new Author(r)), pictures, today };
  }

  async save(input: PostInput, by: string): Promise<SaveAnswer> {
    const record: PostRecord = {
      slug: line(input.slug), title: line(input.title), date: line(input.date), description: optional(input.description),
      author: optional(input.author), topic: optional(input.topic), cover: optional(input.cover), coverAlt: optional(input.coverAlt),
      featured: input.featured === true, draft: input.draft === true, body: typeof input.body === 'string' ? input.body : '',
    };
    const was = line(input.was) || null;
    const posts = await this.store.all();
    const before = was ? posts.find((p) => p.slug === was) : undefined;
    const problems = [...new Post(record).problems(), ...this.wordingOf(record.title, record.description, record.topic, record.coverAlt, record.body)];
    if (was && !before) problems.push('This post is no longer there: open it again from the list.');
    if (before && !new Post(before).canMoveTo(record.slug, this.today())) problems.push('A live post keeps its address.');
    if (record.slug !== was && posts.some((p) => p.slug === record.slug)) problems.push('Another post has this address.');
    if (problems.length) return { problems };
    await this.store.savePost(record, by, this.now());
    if (was && was !== record.slug) await this.store.removePost(was);
    return { saved: record.slug };
  }

  // false when there is no such post.
  async remove(slug: string): Promise<boolean> {
    if (!(await this.store.all()).some((p) => p.slug === slug)) return false;
    await this.store.removePost(slug);
    return true;
  }

  async authors(): Promise<AuthorsView> {
    const [authors, pictures] = await Promise.all([this.store.authors(), this.store.pictures()]);
    return { authors: authors.map((r) => new Author(r)).sort((a, b) => a.name.localeCompare(b.name)), pictures };
  }

  async saveAuthor(input: AuthorInput, by: string): Promise<SaveAnswer> {
    const record: AuthorRecord = { id: line(input.id), name: line(input.name), role: optional(input.role), bio: optional(input.bio), photo: optional(input.photo) };
    const problems = [...new Author(record).problems(), ...this.wordingOf(record.name, record.role, record.bio)];
    if (problems.length) return { problems };
    await this.store.saveAuthor(record, by, this.now());
    return { saved: record.id };
  }

  async removeAuthor(id: string): Promise<boolean> {
    if (!(await this.store.authors()).some((a) => a.id === id)) return false;
    await this.store.removeAuthor(id);
    return true;
  }

  // A picture by its name; the same name again replaces it, and every page shows the new one at its next view.
  async savePicture(file: string, body: Buffer, by: string): Promise<SaveAnswer> {
    const picture = new PictureFile(file, body);
    const problems = picture.problems();
    if (problems.length) return { problems };
    await this.store.savePicture(file, { type: picture.type, body }, by, this.now());
    return { saved: file };
  }

  async removePicture(file: string): Promise<boolean> {
    if (!(await this.store.pictures()).some((p) => p.file === file)) return false;
    await this.store.removePicture(file);
    return true;
  }

  // What the site's word rules find in the texts readers will see.
  private wordingOf(...texts: (string | undefined)[]): string[] {
    const problem = this.wording(texts.filter(Boolean).join('\n'));
    return problem ? [problem] : [];
  }

  private today(): string {
    return this.now().toISOString().slice(0, 10);
  }
}
