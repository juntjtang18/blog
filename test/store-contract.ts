// What every PostStore does (D2 §3), run on each store: MemoryStore and FileStore here, MySqlStore in the e2e.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { PostRecord, PostStore } from '../src/index.js';

const AT = new Date('2026-12-21T10:00:00.000Z');
const LATER = new Date('2026-12-22T11:30:00.000Z');
const POST: PostRecord = {
  slug: 'ti-electrical', title: 'An electrical TI set: "drawn" by AI', date: '2026-12-18', description: 'What the AI drew, and why.',
  author: 'george-fan', topic: 'Electrical', cover: 'ti-plan.png', coverAlt: 'Main floor plan', featured: true, draft: false,
  body: '## A heading\n\nHello **world**.\n\n![Plan](media/ti-plan.png)\n',
};
const PNG = Buffer.from('89504e470d0a1a0a0000', 'hex');
// A record's fields that are set: a store may leave an empty one out or give it as undefined.
const set = <T extends object>(o: T) => Object.fromEntries(Object.entries(o).filter(([k, v]) => v !== undefined && k !== 'updatedAt' && k !== 'updatedBy'));

export function storeContract(name: string, fresh: () => Promise<PostStore>, keepsWriter = true) {
  test(`${name}: a post saved is read back as it was; saved again it is replaced; removed it is gone`, async () => {
    const store = await fresh();
    assert.deepEqual(await store.all(), []);
    await store.savePost(POST, 'ann@example.com', AT);
    const [read] = await store.all();
    const { updatedAt, updatedBy } = read!;
    assert.deepEqual(set(read!), POST);
    assert.ok(updatedAt instanceof Date);
    if (keepsWriter) assert.deepEqual([updatedAt, updatedBy], [AT, 'ann@example.com']);

    await store.savePost({ slug: 'ti-electrical', title: 'Changed', date: '2027-01-02', featured: false, draft: true, body: 'New body' }, 'bob@example.com', LATER);
    const [changed] = await store.all();
    assert.deepEqual(set(changed!), { slug: 'ti-electrical', title: 'Changed', date: '2027-01-02', featured: false, draft: true, body: 'New body' });
    if (keepsWriter) assert.equal(changed!.updatedBy, 'bob@example.com');

    await store.savePost({ ...POST, slug: 'second' }, 'ann@example.com', AT);
    await store.removePost('ti-electrical');
    assert.deepEqual((await store.all()).map((p) => p.slug), ['second']);
    await store.removePost('not-there');
  });

  test(`${name}: authors are saved, replaced and removed`, async () => {
    const store = await fresh();
    await store.saveAuthor({ id: 'george-fan', name: 'George Fan', role: 'Electrical engineer', bio: 'Draws and checks.', photo: 'george.jpg' }, 'ann@example.com', AT);
    await store.saveAuthor({ id: 'ann', name: 'Ann' }, 'ann@example.com', AT);
    await store.saveAuthor({ id: 'ann', name: 'Ann Lee', role: 'Writer' }, 'ann@example.com', LATER);
    const byId = Object.fromEntries((await store.authors()).map((a) => [a.id, set(a)]));
    assert.deepEqual(byId['george-fan'], { id: 'george-fan', name: 'George Fan', role: 'Electrical engineer', bio: 'Draws and checks.', photo: 'george.jpg' });
    assert.deepEqual(byId.ann, { id: 'ann', name: 'Ann Lee', role: 'Writer' });
    await store.removeAuthor('ann');
    assert.deepEqual((await store.authors()).map((a) => a.id), ['george-fan']);
  });

  test(`${name}: pictures are saved by name, listed without their bytes, replaced and removed`, async () => {
    const store = await fresh();
    await store.savePicture('ti-plan.png', { type: 'image/png', body: PNG }, 'ann@example.com', AT);
    await store.savePicture('a.svg', { type: 'image/svg+xml', body: Buffer.from('<svg/>') }, 'ann@example.com', AT);
    assert.deepEqual(await store.media('ti-plan.png'), { type: 'image/png', body: PNG });
    assert.deepEqual((await store.pictures()).map((p) => [p.file, p.type, p.size]), [['a.svg', 'image/svg+xml', 6], ['ti-plan.png', 'image/png', PNG.length]]);
    await store.savePicture('ti-plan.png', { type: 'image/png', body: Buffer.from('new') }, 'bob@example.com', LATER);
    assert.equal((await store.media('ti-plan.png'))?.body.toString(), 'new');
    await store.removePicture('a.svg');
    assert.equal(await store.media('a.svg'), null);
    assert.deepEqual((await store.pictures()).map((p) => p.file), ['ti-plan.png']);
  });
}
