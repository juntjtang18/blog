import { readFile } from 'node:fs/promises';

import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';

import type { AuthorInput, BlogEditor, PostInput, SaveAnswer } from '../../business/blog-editor.js';
import { MAX_PICTURE_BYTES } from '../../model/picture-file.js';
import { sendFresh } from '../fresh.js';
import type { EditorPages } from './editor-pages.js';

const HTML = 'text/html; charset=utf-8';
const ASSETS: Record<string, { file: URL; type: string }> = {
  'editor.css': { file: new URL('./editor.css', import.meta.url), type: 'text/css; charset=utf-8' },
  'editor.js': { file: new URL('./editor.js', import.meta.url), type: 'text/javascript; charset=utf-8' },
};
// The bytes of an upload arrive as they are; the name's ending says the type (PictureFile).
const PICTURE_TYPES = ['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/svg+xml', 'application/octet-stream'];

type BySlug = { Params: { slug: string } };
type ByFile = { Params: { file: string } };
type ById = { Params: { id: string } };

// The editor's controller (D2 §4): each address calls BlogEditor once, then answers with a page from EditorPages or JSON.
// No rule and no SQL here, and no say in who may come in: the host registers plugin() inside its own guard, and
// gives `by`, the name a save is kept under.
export class EditorRoutes {
  constructor(
    private readonly editor: BlogEditor,
    private readonly pages: EditorPages,
    private readonly by: (request: FastifyRequest) => string,
  ) {}

  plugin() {
    const { editor, pages } = this;
    const base = pages.path;
    const page = (reply: FastifyReply, body: string) => reply.type(HTML).header('cache-control', 'no-store').send(body);
    const answer = (reply: FastifyReply, a: SaveAnswer) => reply.code('saved' in a ? 200 : 422).send(a);
    const gone = (reply: FastifyReply, removed: boolean) => (removed ? reply.code(204).send() : reply.code(404).send({ problems: ['It is no longer there.'] }));

    return async (app: FastifyInstance) => {
      app.addContentTypeParser(PICTURE_TYPES, { parseAs: 'buffer', bodyLimit: MAX_PICTURE_BYTES + 1024 * 1024 }, (_request, body, done) => done(null, body));

      app.get(base, async (request, reply) => page(reply, await pages.posts(await editor.desk(), request)));
      app.get(`${base}/new`, async (request, reply) => page(reply, await pages.post((await editor.form(null))!, request)));
      app.get<BySlug>(`${base}/post/:slug`, async (request, reply) => {
        const form = await editor.form(request.params.slug);
        return form ? page(reply, await pages.post(form, request)) : reply.callNotFound();
      });
      app.get(`${base}/authors`, async (request, reply) => page(reply, await pages.authors(await editor.authors(), request)));

      app.get<{ Params: { name: string } }>(`${base}/assets/:name`, async (request, reply) => {
        const asset = ASSETS[request.params.name];
        const body = asset ? await readFile(asset.file, 'utf8').catch(() => null) : null;
        return asset && body !== null ? sendFresh(request, reply, asset.type, body) : reply.callNotFound();
      });

      app.post<{ Body: PostInput }>(`${base}/post`, async (request, reply) => answer(reply, await editor.save(request.body ?? {}, this.by(request))));
      app.delete<BySlug>(`${base}/post/:slug`, async (request, reply) => gone(reply, await editor.remove(request.params.slug)));
      app.post<{ Body: { body?: unknown } }>(`${base}/preview`, async (request, reply) =>
        reply.type(HTML).send(pages.preview(typeof request.body?.body === 'string' ? request.body.body : '')));

      app.put<ByFile & { Body: Buffer }>(`${base}/picture/:file`, async (request, reply) =>
        answer(reply, await editor.savePicture(request.params.file, Buffer.isBuffer(request.body) ? request.body : Buffer.alloc(0), this.by(request))));
      app.delete<ByFile>(`${base}/picture/:file`, async (request, reply) => gone(reply, await editor.removePicture(request.params.file)));

      app.post<{ Body: AuthorInput }>(`${base}/author`, async (request, reply) => answer(reply, await editor.saveAuthor(request.body ?? {}, this.by(request))));
      app.delete<ById>(`${base}/author/:id`, async (request, reply) => gone(reply, await editor.removeAuthor(request.params.id)));
    };
  }
}
