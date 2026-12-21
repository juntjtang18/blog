// The shapes a store keeps and hands over (D1 §3, D2 §2): plain data, no rules. The models are built from them.

// One post. A store gives only posts that have a title and a date.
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
  updatedAt?: Date | null; // the last save, where the store keeps it
  updatedBy?: string | null; // who saved it last, as the host names them
}

export interface AuthorRecord {
  id: string;
  name: string;
  role?: string;
  bio?: string;
  photo?: string; // a picture's file name, as media() takes it
  updatedAt?: Date | null;
  updatedBy?: string | null;
}

// A picture's bytes, as a page serves them.
export interface Picture {
  type: string; // its content type, e.g. image/png
  body: Buffer;
}

// A picture as the editor lists it: no bytes.
export interface PictureInfo {
  file: string;
  type: string;
  size: number; // bytes
  updatedAt: Date | null;
  updatedBy: string | null;
}
