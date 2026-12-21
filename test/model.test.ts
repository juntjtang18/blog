import assert from 'node:assert/strict';
import { test } from 'node:test';

import { Author, EditorDesk, MAX_PICTURE_BYTES, PictureFile, Post, PostShelf, slugify, type PostRecord } from '../src/index.js';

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

// D2: the writers' rules on each model.
test('Post: state on a day; what a writer must fix; the address may change until it is live', () => {
  const post = (r: Partial<PostRecord>) => new Post({ slug: 'a-post', title: 'A post', date: '2026-06-01', body: 'x', ...r }); // this test's own
  assert.equal(post({}).state('2026-06-01'), 'live');
  assert.equal(post({}).state('2026-05-31'), 'scheduled');
  assert.equal(post({ draft: true }).state('2026-07-01'), 'draft');

  assert.deepEqual(post({}).problems(), []);
  assert.deepEqual(post({ title: ' ', date: '2026-02-30', slug: 'Not A Slug' }).problems(), ['Add a title.', 'Add a date (YYYY-MM-DD).', 'The address takes lower-case letters, digits and dashes.']);
  assert.deepEqual(post({ date: '' }).problems(), ['Add a date (YYYY-MM-DD).']);
  assert.deepEqual(post({ cover: 'plan.pdf' }).problems(), ["The cover is not a picture's name."]);
  assert.deepEqual(post({ title: 'x'.repeat(201), topic: 't'.repeat(81) }).problems(), ['The title is longer than 200 characters.', 'The topic is longer than 80 characters.']);
  assert.deepEqual(post({ draft: true, title: '' }).problems(), ['Add a title.'], 'a draft meets the same rules');

  assert.equal(post({}).canMoveTo('a-post', '2026-07-01'), true, 'its own address, always');
  assert.equal(post({}).canMoveTo('new-address', '2026-07-01'), false, 'live: fixed');
  assert.equal(post({}).canMoveTo('new-address', '2026-05-01'), true, 'scheduled: may move');
  assert.equal(post({ draft: true }).canMoveTo('new-address', '2026-07-01'), true, 'draft: may move');
  assert.equal(Post.isSlug('ok-1'), true);
  assert.equal(Post.isSlug('No'), false);
});

test('Author: an id and a name; a photo is a picture name', () => {
  assert.deepEqual(new Author({ id: 'george-fan', name: 'George Fan' }).problems(), []);
  assert.deepEqual(new Author({ id: 'George Fan', name: '' }).problems(), ['The id takes lower-case letters, digits and dashes, up to 64.', 'Add a name.']);
  assert.deepEqual(new Author({ id: 'g', name: 'G', photo: 'g.doc', bio: 'b'.repeat(301) }).problems(), ["The photo is not a picture's name.", 'The bio is longer than 300 characters.']);
});

test('PictureFile: its name, its type from the name, at most 10 MB', () => {
  assert.equal(PictureFile.typeOf('plan.PNG'), 'image/png');
  assert.equal(PictureFile.typeOf('x.svg'), 'image/svg+xml');
  assert.equal(PictureFile.typeOf('../x.png'), null);
  assert.equal(PictureFile.typeOf('x.pdf'), null);
  assert.deepEqual(new PictureFile('plan.png', Buffer.from('x')).problems(), []);
  assert.equal(new PictureFile('plan.png', Buffer.from('x')).type, 'image/png');
  assert.equal(new PictureFile('my plan.png', Buffer.from('x')).problems().length, 1);
  assert.deepEqual(new PictureFile('e.png', Buffer.alloc(0)).problems(), ['The picture is empty.']);
  assert.deepEqual(new PictureFile('big.png', Buffer.alloc(MAX_PICTURE_BYTES + 1)).problems(), ['A picture is at most 10 MB.']);
  assert.deepEqual(new PictureFile('ok.png', Buffer.alloc(MAX_PICTURE_BYTES)).problems(), []);
});

test('EditorDesk: every post newest first, each with its state and author', () => {
  const p = (slug: string, date: string, extra: Partial<PostRecord> = {}) => new Post({ slug, title: slug, date, body: '', ...extra });
  const desk = new EditorDesk([p('old', '2026-01-01', { author: 'george-fan' }), p('later', '2026-09-01'), p('draft', '2026-03-01', { draft: true, author: 'nobody' })],
    [new Author({ id: 'george-fan', name: 'George Fan' })], '2026-06-01');
  assert.deepEqual(desk.rows().map((r) => [r.post.slug, r.state, r.author?.name ?? null]), [['later', 'scheduled', null], ['draft', 'draft', null], ['old', 'live', 'George Fan']]);
});
