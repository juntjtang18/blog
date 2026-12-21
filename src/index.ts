// @langgo/blog: a blog any site adds with three objects (D1 §5), and an editor to write it (D2 §5).

// Data: where the posts are kept.
export type { AuthorRecord, Log, Picture, PictureInfo, PostRecord, PostStore } from './data/post-store.js';
export { FileStore } from './data/file-store.js';
export { MemoryStore } from './data/memory-store.js';
export { MySqlStore, type Sql } from './data/mysql-store.js';
export { BLOG_MIGRATIONS, type BlogMigration } from './data/blog-tables.js';

// Models: one object and its rules each.
export { Author } from './model/author.js';
export { Post, slugify, type Heading, type PostState } from './model/post.js';
export { PostShelf, POSTS_A_PAGE, type Page, type TopicCount } from './model/post-shelf.js';
export { EditorDesk, type EditorRow } from './model/editor-desk.js';
export { PictureFile, MAX_PICTURE_BYTES } from './model/picture-file.js';

// Business: readers' pages, and writers' actions.
export { Blog, type BlogOptions, type Entry, type ListView, type PostView } from './business/blog.js';
export { BlogEditor, type AuthorInput, type AuthorsView, type BlogEditorOptions, type PostForm, type PostInput, type SaveAnswer } from './business/blog-editor.js';

// UI: the readers' pages in three skins, and the editor's pages.
export type { BlogSkin, Frame, PageContent, PageFrame, Site, SkinContext } from './ui/blog-skin.js';
export { BlogPages, SKINS, type BlogPagesOptions } from './ui/blog-pages.js';
export { blogRoutes } from './ui/blog-routes.js';
export { EditorPages, type EditorPagesOptions } from './ui/editor/editor-pages.js';
export { EditorRoutes } from './ui/editor/editor-routes.js';
