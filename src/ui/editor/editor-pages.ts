import type { FastifyRequest } from 'fastify';

import type { AuthorsView, PostForm } from '../../business/blog-editor.js';
import type { Author } from '../../model/author.js';
import type { EditorDesk } from '../../model/editor-desk.js';
import { Post, type PostState } from '../../model/post.js';
import type { PictureInfo } from '../../model/records.js';
import type { PageFrame, Site } from '../blog-skin.js';
import { Html, html } from '../html.js';
import { bodyHtml } from '../markdown.js';
import { BlogUrls, longDate } from '../parts.js';

export interface EditorPagesOptions {
  site: Site;
  frame: PageFrame; // the host's page around the editor
  path: string; // where the editor is mounted, e.g. /admin/blog
}

const STATE_NAMES: Record<PostState, string> = { draft: 'Draft', scheduled: 'Scheduled', live: 'Live' };

const saved = (at: Date | null, by: string | null) =>
  at ? html`<span class="ble-muted">${at.toISOString().slice(0, 16).replace('T', ' ')} UTC${by ? html` · ${by}` : ''}</span>` : html``;

const kb = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`);

// The editor's pages (D2 §4), drawn from the models BlogEditor hands over, in the host's frame. Never reads the store.
// editor.js does the rest on the page: save, preview, pictures, delete, each a call to the editor's addresses.
export class EditorPages {
  readonly path: string;
  readonly site: Required<Site>;
  readonly urls: BlogUrls; // the reader's addresses: a post, a picture
  private readonly frame: PageFrame;

  constructor({ site, frame, path }: EditorPagesOptions) {
    this.site = { name: site.name, url: site.url.replace(/\/$/, ''), path: site.path ?? '/blog', intro: site.intro ?? '', language: site.language ?? 'en' };
    this.urls = new BlogUrls(this.site.path);
    this.path = path.replace(/\/$/, '');
    this.frame = frame;
  }

  posts(desk: EditorDesk, request: FastifyRequest): Promise<string> {
    const rows = desk.rows();
    return this.page(request, 'Blog posts', html`
<header class="ble-head">
  <h1>Blog posts</h1>
  <nav class="ble-actions"><a href="${this.path}/authors">Authors</a><a class="ble-btn" href="${this.path}/new">New post</a></nav>
</header>
${rows.length
    ? html`<table class="ble-table">
  <thead><tr><th>Title</th><th>Date</th><th>State</th><th>Topic</th><th>Author</th><th>Last saved</th></tr></thead>
  <tbody>${rows.map(({ post, state, author }) => html`
    <tr>
      <td><a href="${this.path}/post/${post.slug}">${post.title}</a><br><span class="ble-muted">${this.urls.post(post.slug)}</span></td>
      <td>${longDate(post.date)}</td>
      <td><span class="ble-state ble-state--${state}">${STATE_NAMES[state]}</span></td>
      <td>${post.topic ?? ''}</td>
      <td>${author?.name ?? post.author ?? ''}</td>
      <td>${saved(post.updatedAt, post.updatedBy)}</td>
    </tr>`)}</tbody>
</table>`
    : html`<p class="ble-empty">No posts yet. <a href="${this.path}/new">Write the first one.</a></p>`}`);
  }

  post(form: PostForm, request: FastifyRequest): Promise<string> {
    const p = form.post;
    const title = p ? p.title : 'New post';
    const field = (name: string, label: string, input: Html, note = '') => html`<label class="ble-field"><span>${label}</span>${input}${note ? html`<small>${note}</small>` : ''}</label>`;
    return this.page(request, title, html`
<header class="ble-head">
  <p class="ble-muted"><a href="${this.path}">← Blog posts</a></p>
  <h1>${title}</h1>
  ${p ? html`<p><span class="ble-state ble-state--${p.state(form.today)}">${STATE_NAMES[p.state(form.today)]}</span>${form.live ? html` <a href="${this.urls.post(p.slug)}" target="_blank" rel="noopener">View on site</a>` : ''}</p>` : ''}
</header>
<form class="ble-form" data-post data-was="${p?.slug ?? ''}">
  <div class="ble-grid">
    ${field('title', 'Title', html`<input name="title" required maxlength="200" value="${p?.title ?? ''}">`)}
    ${field('slug', 'Address', html`<input name="slug" required maxlength="120" pattern="[a-z0-9][a-z0-9\\-]*" value="${p?.slug ?? ''}"${form.live ? html` readonly` : ''}>`,
      form.live ? 'A live post keeps its address.' : `${this.urls.post('')}…: lower-case letters, digits and dashes`)}
    ${field('date', 'Date', html`<input name="date" type="date" required value="${p?.date ?? form.today}">`, 'Readers see it from this day (UTC).')}
    ${field('author', 'Author', html`<select name="author"><option value="">—</option>${form.authors.map((a) => html`<option value="${a.id}"${a.id === p?.author ? html` selected` : ''}>${a.name}</option>`)}</select>`)}
    ${field('topic', 'Topic', html`<input name="topic" maxlength="80" value="${p?.topic ?? ''}">`)}
    ${field('description', 'Description', html`<input name="description" maxlength="500" value="${p?.description ?? ''}">`, 'One line for the list, RSS and link previews.')}
    ${field('cover', 'Cover', html`<input name="cover" list="ble-pictures" value="${p?.cover ?? ''}">`, 'A picture\'s name, from Pictures below.')}
    ${field('coverAlt', "Cover's words", html`<input name="coverAlt" maxlength="300" value="${p?.coverAlt ?? ''}">`, 'What the cover shows, for readers who cannot see it.')}
  </div>
  <div class="ble-checks">
    <label><input type="checkbox" name="featured"${p?.featured ? html` checked` : ''}> Featured (the large post on the list)</label>
    <label><input type="checkbox" name="draft"${p?.draft ? html` checked` : ''}> Draft (hidden from readers)</label>
  </div>
  <div class="ble-write">
    <label class="ble-field"><span>Post (Markdown)</span><textarea name="body" rows="24" spellcheck="true">${p?.body ?? ''}</textarea></label>
    <section class="ble-preview" aria-label="Preview"><span class="ble-label">Preview</span><div class="blog ble-preview-page"><div class="bl-prose" data-preview>${p ? this.previewHtml(p.body) : html``}</div></div></section>
  </div>
  <p class="ble-status" role="status" data-status></p>
  <div class="ble-actions">
    <button class="ble-btn" type="submit">Save</button>
    ${p ? html`<button class="ble-btn ble-btn--quiet" type="button" data-delete-post>Delete post</button>` : ''}
  </div>
</form>
${this.pictures(form.pictures)}`);
  }

  authors(view: AuthorsView, request: FastifyRequest): Promise<string> {
    const form = (a: Author | null) => html`
<form class="ble-author" data-author data-id="${a?.id ?? ''}">
  <div class="ble-grid">
    <label class="ble-field"><span>Id</span><input name="id" required maxlength="64" pattern="[a-z0-9][a-z0-9\\-]*" value="${a?.id ?? ''}"${a ? html` readonly` : ''}><small>Posts name the author by it.</small></label>
    <label class="ble-field"><span>Name</span><input name="name" required maxlength="120" value="${a?.name ?? ''}"></label>
    <label class="ble-field"><span>Role</span><input name="role" maxlength="120" value="${a?.role ?? ''}"></label>
    <label class="ble-field"><span>Photo</span><input name="photo" list="ble-pictures" value="${a?.photo ?? ''}"></label>
    <label class="ble-field ble-wide"><span>One line about them</span><input name="bio" maxlength="300" value="${a?.bio ?? ''}"></label>
  </div>
  <p class="ble-status" role="status" data-status></p>
  <div class="ble-actions"><button class="ble-btn" type="submit">${a ? 'Save' : 'Add author'}</button>${a ? html`<button class="ble-btn ble-btn--quiet" type="button" data-delete-author>Delete</button>` : ''}</div>
</form>`;
    return this.page(request, 'Authors', html`
<header class="ble-head">
  <p class="ble-muted"><a href="${this.path}">← Blog posts</a></p>
  <h1>Authors</h1>
</header>
${view.authors.map((a) => form(a))}
<h2>New author</h2>
${form(null)}
${this.pictures(view.pictures)}`);
  }

  // The body as the post page draws it. A post's pictures are written media/{file}, relative to its address, so here
  // they point at the blog's own media address.
  preview(markdown: string): string {
    return this.previewHtml(markdown).value;
  }

  private previewHtml(markdown: string): Html {
    const body = bodyHtml(new Post({ slug: 'preview', title: '', date: '', body: markdown })).value;
    return new Html(body.replaceAll('src="media/', `src="${this.site.path}/media/`));
  }

  private pictures(pictures: PictureInfo[]): Html {
    return html`
<section class="ble-pictures" aria-label="Pictures">
  <h2>Pictures</h2>
  <label class="ble-btn ble-btn--quiet ble-upload">Upload pictures<input type="file" accept="image/png,image/jpeg,image/gif,image/webp,image/svg+xml" multiple data-upload hidden></label>
  <small class="ble-muted">png, jpg, gif, webp or svg, up to 10 MB. The same name again replaces a picture.</small>
  <p class="ble-status" role="status" data-picture-status></p>
  <ul class="ble-picture-list" data-pictures>${pictures.map((p) => html`
    <li data-file="${p.file}"><img src="${this.urls.media(p.file)}" alt="" loading="lazy"><span>${p.file}<br><small class="ble-muted">${kb(p.size)}</small></span>
      <span class="ble-picture-actions"><button class="ble-btn ble-btn--quiet" type="button" data-copy>Copy into post</button><button class="ble-btn ble-btn--quiet" type="button" data-delete-picture>Delete</button></span></li>`)}</ul>
  <datalist id="ble-pictures">${pictures.map((p) => html`<option value="${p.file}"></option>`)}</datalist>
</section>`;
  }

  private async page(request: FastifyRequest, title: string, body: Html): Promise<string> {
    const head = html`<link rel="stylesheet" href="${this.site.path}/assets/base.css">
<link rel="stylesheet" href="${this.path}/assets/editor.css">
<script src="${this.path}/assets/editor.js" defer></script>
<meta name="robots" content="noindex">`;
    return this.frame.page({
      title: `${title} — ${this.site.name} blog`,
      description: `${this.site.name} blog editor`,
      head: head.value,
      body: html`<div class="ble" data-editor="${this.path}" data-media="${this.site.path}/media/">${body}</div>`.value,
    }, request);
  }
}
