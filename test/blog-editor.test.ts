import assert from 'node:assert/strict';
import { test } from 'node:test';

import { Blog, BlogEditor, MemoryStore, type PostInput } from '../src/index.js';

const TODAY = new Date('2026-06-01T12:00:00Z');
const writer = (store = new MemoryStore()) => ({ store, editor: new BlogEditor({ store, now: () => TODAY }), blog: new Blog({ store, now: () => TODAY }) });
const input = (more: PostInput = {}): PostInput => ({ slug: 'first', title: 'First', date: '2026-05-01', body: 'Hello', ...more });

test('a post saved shows to readers at once; its fields are trimmed onto one line; who saved it is kept', async () => {
  const { editor, blog, store } = writer();
  assert.deepEqual(await editor.save(input({ title: '  First \n post ', description: 'One\nline', topic: '', featured: true }), 'ann@example.com'), { saved: 'first' });
  const [saved] = await store.all();
  assert.equal(saved!.title, 'First post');
  assert.equal(saved!.description, 'One line');
  assert.equal(saved!.topic, undefined, 'empty is none');
  assert.equal(saved!.featured, true);
  assert.equal(saved!.updatedBy, 'ann@example.com');
  assert.equal((await blog.post('first'))?.entry.post.title, 'First post');
});

test('a save with problems is refused and says what to fix', async () => {
  const { editor, store } = writer();
  assert.deepEqual(await editor.save({ slug: 'Bad Slug', title: '', date: 'soon' }, 'ann'), { problems: ['Add a title.', 'Add a date (YYYY-MM-DD).', 'The address takes lower-case letters, digits and dashes.'] });
  assert.deepEqual(await store.all(), []);
  await editor.save(input(), 'ann');
  assert.deepEqual(await editor.save(input({ title: 'Another' }), 'ann'), { problems: ['Another post has this address.'] }, 'a new post cannot take an address in use');
});

test('the address moves while the post is not live, and is fixed once it is', async () => {
  const { editor, store } = writer();
  await editor.save(input({ slug: 'later', date: '2026-09-01' }), 'ann');
  assert.deepEqual(await editor.save(input({ was: 'later', slug: 'later-renamed', date: '2026-09-01' }), 'ann'), { saved: 'later-renamed' });
  assert.deepEqual((await store.all()).map((p) => p.slug), ['later-renamed'], 'the old address is gone');

  await editor.save(input({ slug: 'live' }), 'ann');
  assert.deepEqual(await editor.save(input({ was: 'live', slug: 'live-renamed' }), 'ann'), { problems: ['A live post keeps its address.'] });
  assert.deepEqual(await editor.save(input({ was: 'live', slug: 'live', title: 'Changed' }), 'ann'), { saved: 'live' }, 'a live post saves under its own address');
  assert.deepEqual(await editor.save(input({ was: 'live', slug: 'later-renamed' }), 'ann'), { problems: ['A live post keeps its address.', 'Another post has this address.'] });
  assert.deepEqual(await editor.save(input({ was: 'gone' }), 'ann'), { problems: ['This post is no longer there: open it again from the list.'] });
});

test('the desk lists every post with its state; the form says when the address is fixed', async () => {
  const { editor } = writer();
  await editor.save(input({ slug: 'live' }), 'ann');
  await editor.save(input({ slug: 'later', date: '2026-09-01' }), 'ann');
  await editor.save(input({ slug: 'hidden', draft: true }), 'ann');
  assert.deepEqual((await editor.desk()).rows().map((r) => [r.post.slug, r.state]), [['later', 'scheduled'], ['hidden', 'draft'], ['live', 'live']]);
  assert.equal((await editor.form('live'))?.live, true);
  assert.equal((await editor.form('later'))?.live, false);
  assert.equal((await editor.form(null))?.post, null);
  assert.equal(await editor.form('nope'), null);
  assert.equal(await editor.remove('hidden'), true);
  assert.equal(await editor.remove('hidden'), false);
});

test('pictures: checked, saved by name, served to readers, removed', async () => {
  const { editor, blog } = writer();
  assert.deepEqual(await editor.savePicture('plan.png', Buffer.from('png'), 'ann'), { saved: 'plan.png' });
  assert.deepEqual(await blog.picture('plan.png'), { type: 'image/png', body: Buffer.from('png') });
  assert.equal('problems' in (await editor.savePicture('plan.exe', Buffer.from('x'), 'ann')), true);
  assert.deepEqual((await editor.form(null))?.pictures.map((p) => p.file), ['plan.png']);
  assert.equal(await editor.removePicture('plan.png'), true);
  assert.equal(await editor.removePicture('plan.png'), false);
});

test('authors: checked, saved, listed by name, removed', async () => {
  const { editor } = writer();
  assert.deepEqual(await editor.saveAuthor({ id: 'zed', name: 'Zed' }, 'ann'), { saved: 'zed' });
  assert.deepEqual(await editor.saveAuthor({ id: 'george-fan', name: 'George Fan', role: 'Electrical engineer' }, 'ann'), { saved: 'george-fan' });
  assert.deepEqual(await editor.saveAuthor({ id: 'Bad Id', name: '' }, 'ann'), { problems: ['The id takes lower-case letters, digits and dashes, up to 64.', 'Add a name.'] });
  assert.deepEqual((await editor.authors()).authors.map((a) => a.name), ['George Fan', 'Zed']);
  assert.equal(await editor.removeAuthor('zed'), true);
  assert.equal(await editor.removeAuthor('zed'), false);
});

test('the site\'s word rules run on what readers see, posts and authors alike', async () => {
  const store = new MemoryStore();
  const wording = (text: string) => (text.includes('cheap') ? '"cheap" is not a word the site uses.' : null);
  const editor = new BlogEditor({ store, now: () => TODAY, wording });
  assert.deepEqual(await editor.save(input({ body: 'A cheap set' }), 'ann'), { problems: ['"cheap" is not a word the site uses.'] });
  assert.deepEqual(await editor.saveAuthor({ id: 'ann', name: 'Ann', bio: 'Draws cheap' }, 'ann'), { problems: ['"cheap" is not a word the site uses.'] });
  assert.deepEqual(await editor.save(input(), 'ann'), { saved: 'first' });
  assert.equal((await store.all()).length, 1);
});
