// MySqlStore on MySQL 8: run with BLOG_TEST_DB_URL set (npm run test:e2e starts a throwaway one in Docker).
import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import mysql from 'mysql2/promise';

import { BLOG_MIGRATIONS, Blog, BlogEditor, MySqlStore } from '../src/index.js';
import { storeContract } from './store-contract.js';

const url = process.env.BLOG_TEST_DB_URL;

if (!url) {
  test('mysql e2e', { skip: 'BLOG_TEST_DB_URL is not set' }, () => undefined);
} else {
  // A host's pool, as aec-ai makes it: UTC, InnoDB.
  const pool = mysql.createPool({ uri: url, timezone: 'Z', connectionLimit: 4 });
  after(() => pool.end());

  async function fresh() {
    for (const table of ['blog_posts', 'blog_authors', 'blog_pictures']) await pool.query(`DROP TABLE IF EXISTS ${table}`);
    for (const m of BLOG_MIGRATIONS) await pool.query(m.sql);
    return new MySqlStore(pool);
  }

  storeContract('MySqlStore', fresh);

  test('mysql: the migrations make InnoDB utf8mb4 tables, and run again change nothing', async () => {
    await fresh();
    for (const m of BLOG_MIGRATIONS) await pool.query(m.sql);
    const [rows] = await pool.query("SELECT TABLE_NAME AS t, ENGINE AS e, TABLE_COLLATION AS c FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME LIKE 'blog\\_%' ORDER BY t");
    assert.deepEqual(rows, ['blog_authors', 'blog_pictures', 'blog_posts'].map((t) => ({ t, e: 'InnoDB', c: 'utf8mb4_unicode_ci' })));
    assert.deepEqual(BLOG_MIGRATIONS.map((m) => m.name), ['blog_1_posts', 'blog_2_authors', 'blog_3_pictures']);
  });

  test('mysql: a writer saves a post with words in any language and a 9 MB picture; readers see both', async () => {
    const store = await fresh();
    const now = () => new Date('2026-06-01T12:00:00Z');
    const editor = new BlogEditor({ store, now });
    const big = Buffer.alloc(9 * 1024 * 1024, 7);
    assert.deepEqual(await editor.savePicture('big.jpg', big, 'ann@example.com'), { saved: 'big.jpg' });
    assert.deepEqual(await editor.save({ slug: 'langs', title: 'Électricité — 电气 ✓', date: '2026-05-31', cover: 'big.jpg', body: '中文 **ok** 🎉' }, 'ann@example.com'), { saved: 'langs' });
    const blog = new Blog({ store, now });
    const view = await blog.post('langs');
    assert.equal(view?.entry.post.title, 'Électricité — 电气 ✓');
    assert.equal(view?.entry.post.body, '中文 **ok** 🎉');
    assert.equal(view?.entry.post.date, '2026-05-31', 'a DATE reads back as its day, whatever the pool\'s zone');
    assert.equal((await blog.picture('big.jpg'))?.body.equals(big), true);
    assert.deepEqual((await store.pictures()).map((p) => [p.file, p.size]), [['big.jpg', big.length]]);
  });
}
