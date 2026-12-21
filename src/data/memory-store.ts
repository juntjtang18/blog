import type { AuthorRecord, Picture, PictureInfo, PostRecord, PostStore } from './post-store.js';

// The store in memory: for tests, and a host copy that runs without a database. What it holds ends with its process.
export class MemoryStore implements PostStore {
  private readonly posts = new Map<string, PostRecord>();
  private readonly people = new Map<string, AuthorRecord>();
  private readonly files = new Map<string, Picture & { updatedAt: Date; updatedBy: string }>();

  async all(): Promise<PostRecord[]> {
    return [...this.posts.values()].map((p) => ({ ...p }));
  }

  async authors(): Promise<AuthorRecord[]> {
    return [...this.people.values()].map((a) => ({ ...a }));
  }

  async media(file: string): Promise<Picture | null> {
    const picture = this.files.get(file);
    return picture ? { type: picture.type, body: picture.body } : null;
  }

  async pictures(): Promise<PictureInfo[]> {
    return [...this.files.entries()].sort(([a], [b]) => a.localeCompare(b))
      .map(([file, p]) => ({ file, type: p.type, size: p.body.length, updatedAt: p.updatedAt, updatedBy: p.updatedBy }));
  }

  async savePost(post: PostRecord, by: string, now: Date): Promise<void> {
    this.posts.set(post.slug, { ...post, updatedAt: now, updatedBy: by });
  }

  async removePost(slug: string): Promise<void> {
    this.posts.delete(slug);
  }

  async saveAuthor(author: AuthorRecord, by: string, now: Date): Promise<void> {
    this.people.set(author.id, { ...author, updatedAt: now, updatedBy: by });
  }

  async removeAuthor(id: string): Promise<void> {
    this.people.delete(id);
  }

  async savePicture(file: string, picture: Picture, by: string, now: Date): Promise<void> {
    this.files.set(file, { type: picture.type, body: Buffer.from(picture.body), updatedAt: now, updatedBy: by });
  }

  async removePicture(file: string): Promise<void> {
    this.files.delete(file);
  }
}
