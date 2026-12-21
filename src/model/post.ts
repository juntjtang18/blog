import { Lexer, type Tokens } from 'marked';

import type { PostRecord } from '../data/post-store.js';

const WORDS_A_MINUTE = 220;

// An address piece from words: "Load calcs & more" → "load-calcs-more".
export const slugify = (text: string) => text.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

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
