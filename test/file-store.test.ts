import assert from 'node:assert/strict';
import { test } from 'node:test';

import { FileStore } from '../src/index.js';

const dir = new URL('./fixtures/posts/', import.meta.url);
const quiet = () => {
  const warnings: string[] = [];
  return { warnings, log: { warn: (m: string) => warnings.push(m) } };
};

test('reads every post with a title and a date; warns about the rest', async () => {
  const { warnings, log } = quiet();
  const posts = await new FileStore(dir, log).all();
  assert.deepEqual(posts.map((p) => p.slug).sort(), ['draft-post', 'first-post', 'later-post', 'second-post', 'third-post']);
  assert.match(warnings.join('\n'), /no-date\.md needs a title and a date/);
  const first = posts.find((p) => p.slug === 'first-post')!;
  assert.equal(first.author, 'george-fan');
  assert.equal(first.topic, 'Electrical');
  assert.equal(first.cover, 'pic.png');
  assert.equal(first.coverAlt, 'A plan');
  assert.equal(posts.find((p) => p.slug === 'second-post')!.featured, true);
  assert.equal(posts.find((p) => p.slug === 'third-post')!.title, 'The third post');
  assert.match(first.body, /Hello \*\*world\*\*/);
});

test('authors from .blog.json; one without a name is left out with a warning', async () => {
  const { warnings, log } = quiet();
  const authors = await new FileStore(dir, log).authors();
  assert.deepEqual(authors.map((a) => a.id), ['george-fan']);
  assert.equal(authors[0]!.role, 'Electrical engineer');
  assert.match(warnings.join('\n'), /no-name/);
});

test('a folder that is missing is an empty blog', async () => {
  const store = new FileStore('/nowhere/at/all');
  assert.deepEqual(await store.all(), []);
  assert.deepEqual(await store.authors(), []);
});

test('media: a picture by its file name; nothing outside media/', async () => {
  const store = new FileStore(dir);
  assert.equal((await store.media('pic.png'))?.type, 'image/png');
  assert.equal(await store.media('missing.png'), null);
  assert.equal(await store.media('../first-post.md'), null);
  assert.equal(await store.media('..%2Fsecret.png'), null);
});
