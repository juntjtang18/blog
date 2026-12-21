// What every store gives the blog (D1 §3, §4; D2 §3). The host passes one: MySqlStore, MemoryStore, FileStore, or its own class.
import type { AuthorRecord, Picture, PictureInfo, PostRecord } from '../model/records.js';

export type { AuthorRecord, Picture, PictureInfo, PostRecord } from '../model/records.js';
export type { Log } from '../shared/log.js';

// Reads (every page) and writes (the editor). A store holds nothing between calls and knows no rule: the models
// check a record before the editor saves it. `now` comes in, so a store never reads the clock.
export interface PostStore {
  all(): Promise<PostRecord[]>; // every post: drafts and later ones too
  authors(): Promise<AuthorRecord[]>;
  media(file: string): Promise<Picture | null>;
  pictures(): Promise<PictureInfo[]>; // every picture, by name

  savePost(post: PostRecord, by: string, now: Date): Promise<void>; // adds it, or replaces the post with its slug
  removePost(slug: string): Promise<void>;
  saveAuthor(author: AuthorRecord, by: string, now: Date): Promise<void>;
  removeAuthor(id: string): Promise<void>;
  savePicture(file: string, picture: Picture, by: string, now: Date): Promise<void>;
  removePicture(file: string): Promise<void>;
}
