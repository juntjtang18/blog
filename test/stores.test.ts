import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { FileStore, MemoryStore } from '../src/index.js';
import { storeContract } from './store-contract.js';

storeContract('MemoryStore', async () => new MemoryStore());
// A file keeps no writer's name; its time is the file's.
storeContract('FileStore', async () => new FileStore(await mkdtemp(join(tmpdir(), 'blog-store-')), { warn: () => {} }), false);
