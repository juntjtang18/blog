import { mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { PictureFile } from '../model/picture-file.js';
import type { Log } from '../shared/log.js';
import type { AuthorRecord, Picture, PictureInfo, PostRecord, PostStore } from './post-store.js';

const SLUG = /^[a-z0-9][a-z0-9-]*$/;
const AUTHORS = '.blog.json';

type AuthorFields = Omit<AuthorRecord, 'id' | 'updatedAt' | 'updatedBy'>;

// One front-matter value: on one line, in quotes (the reader takes one pair of quotes off).
const value = (v: string) => `"${v.replace(/\r?\n/g, ' ')}"`;

// Posts kept as files in one folder: {slug}.md (front matter + Markdown), media/ (pictures), .blog.json (authors).
// Reads and writes the folder on each call; holds nothing between calls.
export class FileStore implements PostStore {
  private readonly dir: string;

  constructor(dir: string | URL, private readonly log: Log = console) {
    this.dir = dir instanceof URL ? fileURLToPath(dir) : dir;
  }

  async all(): Promise<PostRecord[]> {
    const names = await readdir(this.dir).catch(() => [] as string[]);
    const slugs = names.filter((n) => n.endsWith('.md') && SLUG.test(n.slice(0, -3))).map((n) => n.slice(0, -3));
    const posts = await Promise.all(slugs.map(async (slug) => {
      const path = this.postPath(slug);
      const [text, info] = await Promise.all([readFile(path, 'utf8'), stat(path)]);
      return this.parse(slug, text, info.mtime);
    }));
    return posts.filter((p): p is PostRecord => p !== null);
  }

  async authors(): Promise<AuthorRecord[]> {
    return Object.entries(await this.authorFields()).filter(([id, a]) => {
      if (!a?.name) this.log.warn(`blog: author ${id} in ${AUTHORS} has no name; left out`);
      return Boolean(a?.name);
    }).map(([id, a]) => ({ ...a, id }));
  }

  async media(file: string): Promise<Picture | null> {
    const type = PictureFile.typeOf(file);
    const body = type ? await readFile(this.picturePath(file)).catch(() => null) : null;
    return type && body ? { type, body } : null;
  }

  async pictures(): Promise<PictureInfo[]> {
    const names = (await readdir(join(this.dir, 'media')).catch(() => [] as string[])).filter((n) => PictureFile.isName(n)).sort();
    return Promise.all(names.map(async (file) => {
      const info = await stat(this.picturePath(file));
      return { file, type: PictureFile.typeOf(file)!, size: info.size, updatedAt: info.mtime, updatedBy: null };
    }));
  }

  // A file keeps no writer's name: git (or the folder's owner) does.
  async savePost(post: PostRecord): Promise<void> {
    const fields: Array<[string, string | undefined]> = [
      ['title', post.title], ['date', post.date], ['description', post.description], ['author', post.author], ['topic', post.topic],
      ['cover', post.cover], ['cover_alt', post.coverAlt], ['featured', post.featured ? 'true' : undefined], ['draft', post.draft ? 'true' : undefined],
    ];
    const head = fields.filter(([, v]) => v).map(([k, v]) => `${k}: ${value(v!)}`).join('\n');
    await mkdir(this.dir, { recursive: true });
    await writeFile(this.postPath(post.slug), `---\n${head}\n---\n${post.body}`);
  }

  async removePost(slug: string): Promise<void> {
    if (SLUG.test(slug)) await rm(this.postPath(slug), { force: true });
  }

  async saveAuthor(author: AuthorRecord): Promise<void> {
    const { id, name, role, bio, photo } = author;
    await this.writeAuthors({ ...(await this.authorFields()), [id]: { name, role, bio, photo } });
  }

  async removeAuthor(id: string): Promise<void> {
    const { [id]: _gone, ...rest } = await this.authorFields();
    await this.writeAuthors(rest);
  }

  async savePicture(file: string, picture: Picture): Promise<void> {
    if (!PictureFile.isName(file)) return;
    await mkdir(join(this.dir, 'media'), { recursive: true });
    await writeFile(this.picturePath(file), picture.body);
  }

  async removePicture(file: string): Promise<void> {
    if (PictureFile.isName(file)) await rm(this.picturePath(file), { force: true });
  }

  private postPath(slug: string): string {
    return join(this.dir, `${slug}.md`);
  }

  private picturePath(file: string): string {
    return join(this.dir, 'media', file);
  }

  private async authorFields(): Promise<Record<string, AuthorFields>> {
    const text = await readFile(join(this.dir, AUTHORS), 'utf8').catch(() => null);
    if (text === null) return {};
    try {
      return (JSON.parse(text) as { authors?: Record<string, AuthorFields> }).authors ?? {};
    } catch {
      this.log.warn(`blog: ${AUTHORS} is not valid JSON; no authors`);
      return {};
    }
  }

  private async writeAuthors(authors: Record<string, AuthorFields>): Promise<void> {
    await mkdir(this.dir, { recursive: true });
    await writeFile(join(this.dir, AUTHORS), `${JSON.stringify({ authors }, null, 2)}\n`);
  }

  // The front matter between the two --- lines is "key: value" lines.
  private parse(slug: string, text: string, updatedAt: Date): PostRecord | null {
    const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(text);
    const head: Record<string, string> = {};
    for (const line of (match?.[1] ?? '').split(/\r?\n/)) {
      const at = line.indexOf(':');
      if (at > 0) head[line.slice(0, at).trim().toLowerCase()] = line.slice(at + 1).trim().replace(/^(["'])(.*)\1$/, '$2');
    }
    const date = /^\d{4}-\d{2}-\d{2}$/.exec(head.date ?? '')?.[0];
    if (!head.title || !date) {
      this.log.warn(`blog: ${slug}.md needs a title and a date (YYYY-MM-DD); left out`);
      return null;
    }
    const yes = (v: string | undefined) => /^(true|yes)$/i.test(v ?? '');
    return {
      slug,
      title: head.title,
      date,
      description: head.description || undefined,
      author: head.author || undefined,
      topic: head.topic || undefined,
      cover: head.cover || undefined,
      coverAlt: head.cover_alt || undefined,
      featured: yes(head.featured),
      draft: yes(head.draft),
      body: match ? match[2]! : text,
      updatedAt,
      updatedBy: null,
    };
  }
}
