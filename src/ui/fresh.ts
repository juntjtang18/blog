import { createHash } from 'node:crypto';

import type { FastifyReply, FastifyRequest } from 'fastify';

// A file the browser asks for each time: 304 while it has not changed, so a replaced picture or a new stylesheet shows at once.
export function sendFresh(request: FastifyRequest, reply: FastifyReply, type: string, body: Buffer | string) {
  const etag = `"${createHash('sha1').update(body).digest('base64url')}"`;
  reply.header('cache-control', 'no-cache').header('etag', etag);
  if (request.headers['if-none-match'] === etag) return reply.code(304).send();
  return reply.type(type).send(body);
}
