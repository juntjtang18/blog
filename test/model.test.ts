import assert from 'node:assert/strict';
import { test } from 'node:test';

import { Author, Post, PostShelf, slugify } from '../src/index.js';

const post = (slug: string, date: string, more: Partial<ConstructorParameters<typeof Post>[0]> = {}) => new Post({ slug, title: slug, date, body: 'text', ...more });

test('a post is live from its day on, unless a draft', () => {
  assert.equal(post('a', '2026-05-01').isLive('2026-05-01'), true);
  assert.equal(post('a', '2026-05-02').isLive('2026-05-01'), false);
  assert.equal(post('a', '2026-05-01', { draft: true }).isLive('2026-06-01'), false);
});

test('reading time is words / 220, at least a minute', () => {
  assert.equal(post('a', '2026-01-01', { body: 'one two' }).readingMinutes(), 1);
  assert.equal(post('a', '2026-01-01', { body: 'w '.repeat(441) }).readingMinutes(), 3);
});

test('headings: the ## lines, each with a unique anchor, code fences skipped', () => {
  const p = post('a', '2026-01-01', { body: '# Title\n\n## Load *calcs*\n\n```\n## not one\n```\n\n## Load calcs\n\n### deeper\n' });
  assert.deepEqual(p.headings(), [{ id: 'load-calcs', text: 'Load calcs' }, { id: 'load-calcs-2', text: 'Load calcs' }]);
  assert.equal(slugify('How-to & more!'), 'how-to-more');
});

test('author initials', () => {
  assert.equal(new Author({ id: 'g', name: 'George Fan' }).initials(), 'GF');
});

test('the shelf: live posts newest first; featured = newest flagged, else newest', () => {
  const a = post('a', '2026-01-01', { topic: 'Electrical' });
  const b = post('b', '2026-02-01', { featured: true, topic: 'Lighting' });
  const c = post('c', '2026-03-01', { topic: 'Electrical' });
  const later = post('later', '2099-01-01');
  const shelf = new PostShelf([a, b, c, later], [], '2026-06-01');
  assert.deepEqual(shelf.posts.map((p) => p.slug), ['c', 'b', 'a']);
  assert.equal(shelf.featured(), b);
  assert.deepEqual(shelf.front().map((p) => p.slug), ['b', 'c', 'a']);
  assert.equal(new PostShelf([a, c], [], '2026-06-01').featured(), c);
  assert.equal(new PostShelf([], [], '2026-06-01').featured(), null);
});

test('the shelf: topics counted, older / newer, related same topic first', () => {
  const a = post('a', '2026-01-01', { topic: 'Electrical' });
  const b = post('b', '2026-02-01', { topic: 'Lighting' });
  const c = post('c', '2026-03-01', { topic: 'Electrical' });
  const d = post('d', '2026-04-01');
  const shelf = new PostShelf([a, b, c, d], [], '2026-06-01');
  assert.deepEqual(shelf.topics(), [{ name: 'Electrical', slug: 'electrical', count: 2 }, { name: 'Lighting', slug: 'lighting', count: 1 }]);
  assert.deepEqual(shelf.ofTopic('electrical').map((p) => p.slug), ['c', 'a']);
  assert.equal(shelf.older(c), b);
  assert.equal(shelf.newer(c), d);
  assert.equal(shelf.newer(d), null);
  assert.deepEqual(shelf.related(a).map((p) => p.slug), ['c', 'd', 'b']);
});

test('the shelf: pages of 10', () => {
  const posts = Array.from({ length: 23 }, (_, i) => post(`p${i}`, `2026-01-${String(i + 1).padStart(2, '0')}`));
  const shelf = new PostShelf(posts, [], '2026-06-01');
  assert.equal(shelf.page(shelf.posts, 1).posts.length, 10);
  assert.equal(shelf.page(shelf.posts, 3).posts.length, 3);
  assert.equal(shelf.page(shelf.posts, 3).pages, 3);
  assert.equal(shelf.page([], 1).pages, 1);
});
