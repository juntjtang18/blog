// What every store gives the blog (D1 §3, §4). The host passes one: FileStore, or its own class.

// One post as the store keeps it. A store gives only posts that have a title and a date.
export interface PostRecord {
  slug: string;
  title: string;
  date: string; // YYYY-MM-DD, the day the post goes live (UTC)
  description?: string;
  author?: string; // an AuthorRecord id
  topic?: string;
  cover?: string; // a picture's file name, as media() takes it
  coverAlt?: string;
  featured?: boolean;
  draft?: boolean;
  body: string; // Markdown
}

export interface AuthorRecord {
  id: string;
  name: string;
  role?: string;
  bio?: string;
  photo?: string; // a picture's file name, as media() takes it
}

export interface Picture {
  type: string; // its content type, e.g. image/png
  body: Buffer;
}

export interface PostStore {
  all(): Promise<PostRecord[]>;
  authors(): Promise<AuthorRecord[]>;
  media(file: string): Promise<Picture | null>;
}

// Where the blog writes warnings about bad data. console fits.
export interface Log {
  warn(message: string): void;
}
