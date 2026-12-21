import type { AuthorRecord, Picture, PictureInfo, PostRecord, PostStore } from './post-store.js';

// What MySqlStore needs of the host's database: mysql2's pool fits (query answers [rows, fields]). The package
// does not depend on mysql2.
export interface Sql {
  query(sql: string, values?: unknown[]): Promise<unknown>;
}

interface PostRow {
  slug: string; title: string; date: string; description: string | null; author: string | null; topic: string | null;
  cover: string | null; cover_alt: string | null; featured: number; draft: number; body: string; updated_at: Date; updated_by: string;
}
interface AuthorRow { id: string; name: string; role: string | null; bio: string | null; photo: string | null; updated_at: Date; updated_by: string }
interface PictureRow { file: string; type: string; size: number; updated_at: Date; updated_by: string }

const some = (v: string | null) => v ?? undefined;
const none = (v: string | undefined) => v ?? null;

// The posts, authors and pictures in the host's database (blog_posts, blog_authors, blog_pictures; BLOG_MIGRATIONS).
// Every call reads or writes the tables; nothing is held between calls, so every process sees a save at once.
export class MySqlStore implements PostStore {
  constructor(private readonly sql: Sql) {}

  async all(): Promise<PostRecord[]> {
    const rows = await this.rows<PostRow>(`SELECT slug, title, DATE_FORMAT(date, '%Y-%m-%d') AS date, description, author, topic, cover, cover_alt,
      featured, draft, body, updated_at, updated_by FROM blog_posts`);
    return rows.map((r) => ({
      slug: r.slug, title: r.title, date: r.date, description: some(r.description), author: some(r.author), topic: some(r.topic),
      cover: some(r.cover), coverAlt: some(r.cover_alt), featured: Boolean(r.featured), draft: Boolean(r.draft), body: r.body,
      updatedAt: r.updated_at, updatedBy: r.updated_by,
    }));
  }

  async authors(): Promise<AuthorRecord[]> {
    const rows = await this.rows<AuthorRow>('SELECT id, name, role, bio, photo, updated_at, updated_by FROM blog_authors');
    return rows.map((r) => ({ id: r.id, name: r.name, role: some(r.role), bio: some(r.bio), photo: some(r.photo), updatedAt: r.updated_at, updatedBy: r.updated_by }));
  }

  async media(file: string): Promise<Picture | null> {
    const row = (await this.rows<{ type: string; body: Buffer }>('SELECT type, body FROM blog_pictures WHERE file = ?', [file]))[0];
    return row ? { type: row.type, body: Buffer.from(row.body) } : null;
  }

  async pictures(): Promise<PictureInfo[]> {
    const rows = await this.rows<PictureRow>('SELECT file, type, LENGTH(body) AS size, updated_at, updated_by FROM blog_pictures ORDER BY file');
    return rows.map((r) => ({ file: r.file, type: r.type, size: Number(r.size), updatedAt: r.updated_at, updatedBy: r.updated_by }));
  }

  async savePost(p: PostRecord, by: string, now: Date): Promise<void> {
    await this.sql.query(
      `INSERT INTO blog_posts (slug, title, date, description, author, topic, cover, cover_alt, featured, draft, body, updated_at, updated_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE title = VALUES(title), date = VALUES(date), description = VALUES(description), author = VALUES(author),
         topic = VALUES(topic), cover = VALUES(cover), cover_alt = VALUES(cover_alt), featured = VALUES(featured), draft = VALUES(draft),
         body = VALUES(body), updated_at = VALUES(updated_at), updated_by = VALUES(updated_by)`,
      [p.slug, p.title, p.date, none(p.description), none(p.author), none(p.topic), none(p.cover), none(p.coverAlt), p.featured ? 1 : 0, p.draft ? 1 : 0, p.body, now, by],
    );
  }

  async removePost(slug: string): Promise<void> {
    await this.sql.query('DELETE FROM blog_posts WHERE slug = ?', [slug]);
  }

  async saveAuthor(a: AuthorRecord, by: string, now: Date): Promise<void> {
    await this.sql.query(
      `INSERT INTO blog_authors (id, name, role, bio, photo, updated_at, updated_by) VALUES (?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE name = VALUES(name), role = VALUES(role), bio = VALUES(bio), photo = VALUES(photo),
         updated_at = VALUES(updated_at), updated_by = VALUES(updated_by)`,
      [a.id, a.name, none(a.role), none(a.bio), none(a.photo), now, by],
    );
  }

  async removeAuthor(id: string): Promise<void> {
    await this.sql.query('DELETE FROM blog_authors WHERE id = ?', [id]);
  }

  async savePicture(file: string, picture: Picture, by: string, now: Date): Promise<void> {
    await this.sql.query(
      `INSERT INTO blog_pictures (file, type, body, updated_at, updated_by) VALUES (?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE type = VALUES(type), body = VALUES(body), updated_at = VALUES(updated_at), updated_by = VALUES(updated_by)`,
      [file, picture.type, picture.body, now, by],
    );
  }

  async removePicture(file: string): Promise<void> {
    await this.sql.query('DELETE FROM blog_pictures WHERE file = ?', [file]);
  }

  private async rows<T>(query: string, values: unknown[] = []): Promise<T[]> {
    const [rows] = (await this.sql.query(query, values)) as [T[]];
    return rows;
  }
}
