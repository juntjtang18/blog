// A2 (D2 §3): UI → Business → Data, models beside them with no I/O, shared/ the kernel anyone may import.
// A layer imports only the layers below it; only src/index.ts is the door.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const SRC = resolve(dirname(fileURLToPath(import.meta.url)), '../src');
const MAY_IMPORT: Record<string, string[]> = {
  ui: ['ui', 'business', 'model', 'shared'],
  business: ['business', 'data', 'model', 'shared'],
  data: ['data', 'model', 'shared'],
  model: ['model', 'shared'],
  shared: ['shared'],
};

const files = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : e.name.endsWith('.ts') ? [join(dir, e.name)] : []));
const layerOf = (file: string) => relative(SRC, file).split(sep)[0]!;

test('every file sits in a layer and imports only the layers below it', () => {
  const broken: string[] = [];
  for (const file of files(SRC).filter((f) => !f.endsWith(`${sep}index.ts`) || dirname(f) !== SRC)) {
    const from = layerOf(file);
    if (!MAY_IMPORT[from]) broken.push(`${relative(SRC, file)}: no layer`);
    for (const [, spec] of readFileSync(file, 'utf8').matchAll(/from '(\.[^']+)'/g)) {
      const to = relative(SRC, resolve(dirname(file), spec!));
      if (to === 'index.js' || !MAY_IMPORT[from]?.includes(to.split(sep)[0]!)) broken.push(`${relative(SRC, file)} → ${spec}`);
    }
  }
  assert.deepEqual(broken, []);
});
