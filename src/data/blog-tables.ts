// The blog's tables (D2 §2), for the host's migration runner: each { name, sql } is applied once, in order.
// InnoDB and utf8mb4 named here, because a host's server may default to MyISAM. No foreign keys: a post naming
// an author or a picture that is not there is bad data the blog warns about, not a save to refuse.
export interface BlogMigration {
  name: string;
  sql: string;
}

const TABLE = 'ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci';

export const BLOG_MIGRATIONS: readonly BlogMigration[] = [
  {
    name: 'blog_1_posts',
    sql: `CREATE TABLE IF NOT EXISTS blog_posts (
      slug VARCHAR(120) NOT NULL PRIMARY KEY,
      title VARCHAR(200) NOT NULL,
      date DATE NOT NULL,
      description VARCHAR(500) NULL,
      author VARCHAR(64) NULL,
      topic VARCHAR(80) NULL,
      cover VARCHAR(191) NULL,
      cover_alt VARCHAR(300) NULL,
      featured TINYINT(1) NOT NULL DEFAULT 0,
      draft TINYINT(1) NOT NULL DEFAULT 0,
      body MEDIUMTEXT NOT NULL,
      updated_at DATETIME NOT NULL,
      updated_by VARCHAR(191) NOT NULL,
      KEY blog_posts_date (date)
    ) ${TABLE}`,
  },
  {
    name: 'blog_2_authors',
    sql: `CREATE TABLE IF NOT EXISTS blog_authors (
      id VARCHAR(64) NOT NULL PRIMARY KEY,
      name VARCHAR(120) NOT NULL,
      role VARCHAR(120) NULL,
      bio VARCHAR(300) NULL,
      photo VARCHAR(191) NULL,
      updated_at DATETIME NOT NULL,
      updated_by VARCHAR(191) NOT NULL
    ) ${TABLE}`,
  },
  {
    name: 'blog_3_pictures',
    sql: `CREATE TABLE IF NOT EXISTS blog_pictures (
      file VARCHAR(191) NOT NULL PRIMARY KEY,
      type VARCHAR(40) NOT NULL,
      body MEDIUMBLOB NOT NULL,
      updated_at DATETIME NOT NULL,
      updated_by VARCHAR(191) NOT NULL
    ) ${TABLE}`,
  },
];
