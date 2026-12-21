import { Lexer, type Tokens } from 'marked';

import { PictureFile } from './picture-file.js';
import type { PostRecord } from './records.js';

const WORDS_A_MINUTE = 220;

// An address piece from words: "Load calcs & more" → "load-calcs-more".
export const slugify = (text: string) => text.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// Where a post stands on a day: hidden while a draft, waiting for its day, or shown.
export type PostState = 'draft' | 'scheduled' | 'live';

const SLUG = /^[a-z0-9][a-z0-9-]*$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
// The longest each field may be: the columns of blog_posts (D2 §2).
const LONGEST = { slug: 120, title: 200, description: 500, topic: 80, coverAlt: 300 } as const;
const FIELD_NAMES = { slug: 'address', title: 'title', description: 'description', topic: 'topic', coverAlt: "cover's words" } as const;

const isDay = (date: string) => DAY.test(date) && new Date(`${date}T00:00:00Z`).toISOString().startsWith(date);

export interface Heading {
  id: string; // the anchor the post page gives it
  text: string;
}

export class Post {
  readonly slug: string;
  readonly title: string;
  readonly date: string;
  readonly description: string | null;
  readonly author: string | null;
  readonly topic: string | null;
  readonly cover: string | null;
  readonly coverAlt: string;
  readonly featured: boolean;
  readonly draft: boolean;
  readonly body: string;
  readonly updatedAt: Date | null;
  readonly updatedBy: string | null;

  constructor(r: PostRecord) {
    this.slug = r.slug;
    this.title = r.title;
    this.date = r.date;
    this.description = r.description ?? null;
    this.author = r.author ?? null;
    this.topic = r.topic ?? null;
    this.cover = r.cover ?? null;
    this.coverAlt = r.coverAlt ?? '';
    this.featured = r.featured ?? false;
    this.draft = r.draft ?? false;
    this.body = r.body;
    this.updatedAt = r.updatedAt ?? null;
    this.updatedBy = r.updatedBy ?? null;
  }

  // A post's address: lower-case letters, digits and dashes.
  static isSlug(slug: unknown): slug is string {
    return typeof slug === 'string' && slug.length <= LONGEST.slug && SLUG.test(slug);
  }

  state(today: string): PostState {
    if (this.draft) return 'draft';
    return this.date <= today ? 'live' : 'scheduled';
  }

  // What a writer must fix before it is saved. A draft meets the same rules: every saved post can go live.
  problems(): string[] {
    const found: string[] = [];
    if (!this.title.trim()) found.push('Add a title.');
    if (!isDay(this.date)) found.push('Add a date (YYYY-MM-DD).');
    if (!SLUG.test(this.slug)) found.push('The address takes lower-case letters, digits and dashes.');
    if (this.cover && !PictureFile.isName(this.cover)) found.push("The cover is not a picture's name.");
    const values = { slug: this.slug, title: this.title, description: this.description ?? '', topic: this.topic ?? '', coverAlt: this.coverAlt };
    for (const [field, longest] of Object.entries(LONGEST) as Array<[keyof typeof LONGEST, number]>) {
      if (values[field].length > longest) found.push(`The ${FIELD_NAMES[field]} is longer than ${longest} characters.`);
    }
    return found;
  }

  // A post's address may change until it is live; once live, readers and links point at it (D2 §4).
  canMoveTo(slug: string, today: string): boolean {
    return slug === this.slug || !this.isLive(today);
  }

  // Shown from its day on (UTC), unless a draft. today is YYYY-MM-DD.
  isLive(today: string): boolean {
    return !this.draft && this.date <= today;
  }

  readingMinutes(): number {
    return Math.max(1, Math.ceil(this.body.split(/\s+/).filter(Boolean).length / WORDS_A_MINUTE));
  }

  // The post's ## headings, in order, each with a unique anchor.
  headings(): Heading[] {
    const seen = new Map<string, number>();
    return new Lexer().lex(this.body)
      .filter((t): t is Tokens.Heading => t.type === 'heading' && t.depth === 2)
      .map((t) => {
        const base = slugify(t.text) || 'section';
        const n = (seen.get(base) ?? 0) + 1;
        seen.set(base, n);
        return { id: n === 1 ? base : `${base}-${n}`, text: t.text.replace(/[*_`]/g, '') };
      });
  }

  topicSlug(): string | null {
    return this.topic ? slugify(this.topic) : null;
  }
}
