import { readdir, readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { AuthorRecord, Log, Picture, PostRecord, PostStore } from './post-store.js';

const SLUG = /^[a-z0-9][a-z0-9-]*$/;
const MEDIA = /^[a-z0-9][a-z0-9._-]*\.(png|jpe?g|gif|webp|svg)$/i;
const TYPES: Record<string, string> = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.svg': 'image/svg+xml' };

// Posts kept as files in one folder: {slug}.md (front matter + Markdown), media/ (pictures), .blog.json (authors).
// Reads the folder on each call; holds nothing between calls.
export class FileStore implements PostStore {
  private readonly dir: string;

  constructor(dir: string | URL, private readonly log: Log = console) {
    this.dir = dir instanceof URL ? fileURLToPath(dir) : dir;
  }

  async all(): Promise<PostRecord[]> {
    const names = await readdir(this.dir).catch(() => [] as string[]);
    const slugs = names.filter((n) => n.endsWith('.md') && SLUG.test(n.slice(0, -3))).map((n) => n.slice(0, -3));
    const posts = await Promise.all(slugs.map(async (slug) => this.parse(slug, await readFile(join(this.dir, `${slug}.md`), 'utf8'))));
    return posts.filter((p): p is PostRecord => p !== null);
  }

  async authors(): Promise<AuthorRecord[]> {
    const text = await readFile(join(this.dir, '.blog.json'), 'utf8').catch(() => null);
    if (text === null) return [];
    try {
      const authors = (JSON.parse(text) as { authors?: Record<string, Omit<AuthorRecord, 'id'>> }).authors ?? {};
      return Object.entries(authors).filter(([id, a]) => {
        if (!a?.name) this.log.warn(`blog: author ${id} in .blog.json has no name; left out`);
        return Boolean(a?.name);
      }).map(([id, a]) => ({ ...a, id }));
    } catch {
      this.log.warn('blog: .blog.json is not valid JSON; no authors');
      return [];
    }
  }

  async media(file: string): Promise<Picture | null> {
    if (!MEDIA.test(file)) return null;
    const body = await readFile(join(this.dir, 'media', file)).catch(() => null);
    return body ? { type: TYPES[extname(file).toLowerCase()]!, body } : null;
  }

  // The front matter between the two --- lines is "key: value" lines.
  private parse(slug: string, text: string): PostRecord | null {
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
    };
  }
}
