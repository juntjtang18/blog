#!/usr/bin/env bash
# Runs the MySQL tests on a throwaway MySQL 8 in Docker (container blog-test-mysql, port 3398), then leaves it running
# for the next run. Remove it with: docker rm -f blog-test-mysql
set -euo pipefail
cd "$(dirname "$0")/.."
name=blog-test-mysql
if ! docker ps --format '{{.Names}}' | grep -qx "$name"; then
  docker rm -f "$name" >/dev/null 2>&1 || true
  docker run -d --name "$name" -p 3398:3306 -e MYSQL_ROOT_PASSWORD=test -e MYSQL_DATABASE=blog_test mysql:8.0 --default-authentication-plugin=mysql_native_password >/dev/null
fi
for _ in $(seq 1 60); do
  docker exec "$name" mysqladmin ping -uroot -ptest --silent >/dev/null 2>&1 && docker exec "$name" mysql -uroot -ptest -e 'SELECT 1' blog_test >/dev/null 2>&1 && break
  sleep 2
done
BLOG_TEST_DB_URL="mysql://root:test@127.0.0.1:3398/blog_test" node --import tsx --test --test-concurrency=1 test/mysql.e2e.test.ts
