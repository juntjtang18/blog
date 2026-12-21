import { PictureFile } from './picture-file.js';
import type { AuthorRecord } from './records.js';

const ID = /^[a-z0-9][a-z0-9-]*$/;
const LONGEST = { id: 64, name: 120, role: 120, bio: 300 } as const;

export class Author {
  readonly id: string;
  readonly name: string;
  readonly role: string | null;
  readonly bio: string | null;
  readonly photo: string | null;
  readonly updatedAt: Date | null;
  readonly updatedBy: string | null;

  constructor(r: AuthorRecord) {
    this.id = r.id;
    this.name = r.name;
    this.role = r.role ?? null;
    this.bio = r.bio ?? null;
    this.photo = r.photo ?? null;
    this.updatedAt = r.updatedAt ?? null;
    this.updatedBy = r.updatedBy ?? null;
  }

  // What a writer must fix before the author is saved.
  problems(): string[] {
    const found: string[] = [];
    if (!(ID.test(this.id) && this.id.length <= LONGEST.id)) found.push('The id takes lower-case letters, digits and dashes, up to 64.');
    if (!this.name.trim()) found.push('Add a name.');
    if (this.photo && !PictureFile.isName(this.photo)) found.push("The photo is not a picture's name.");
    const values = { name: this.name, role: this.role ?? '', bio: this.bio ?? '' };
    for (const field of ['name', 'role', 'bio'] as const) {
      if (values[field].length > LONGEST[field]) found.push(`The ${field} is longer than ${LONGEST[field]} characters.`);
    }
    return found;
  }

  // "George Fan" → "GF", for a picture-less author.
  initials(): string {
    return this.name.split(/\s+/).map((w) => w[0] ?? '').join('').slice(0, 2).toUpperCase();
  }
}
