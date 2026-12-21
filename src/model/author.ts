import type { AuthorRecord } from '../data/post-store.js';

export class Author {
  readonly id: string;
  readonly name: string;
  readonly role: string | null;
  readonly bio: string | null;
  readonly photo: string | null;

  constructor(r: AuthorRecord) {
    this.id = r.id;
    this.name = r.name;
    this.role = r.role ?? null;
    this.bio = r.bio ?? null;
    this.photo = r.photo ?? null;
  }

  // "George Fan" → "GF", for a picture-less author.
  initials(): string {
    return this.name.split(/\s+/).map((w) => w[0] ?? '').join('').slice(0, 2).toUpperCase();
  }
}
