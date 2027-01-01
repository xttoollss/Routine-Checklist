import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import vm from 'node:vm';
import { PHOTOS } from '../photos.js';

const file = name => new URL('../' + name, import.meta.url);

test('service worker stores every file the page needs, and keeps caches of other apps', async () => {
  const on = {}, deleted = [], stored = [];
  vm.runInNewContext(readFileSync(file('sw.js'), 'utf8'), {
    self: { addEventListener: (type, fn) => { on[type] = fn; }, clients: { claim() {} }, skipWaiting() {} },
    caches: { keys: async () => ['rc-v0', 'rc-v1', 'tx-v1', 't3-v3', 'tdr-v8'], delete: async k => deleted.push(k), open: async () => ({ addAll: async list => stored.push(...list) }) },
  });
  for (const type of ['install', 'activate']) { let done; on[type]({ waitUntil: p => { done = p; } }); await done; }
  for (const name of stored) assert.ok(existsSync(file(name)), name);
  const used = ['index.html', 'style.css', 'app.js', 'store.js'].flatMap(f => [...readFileSync(file(f), 'utf8').matchAll(/(?:src="|href="|from '\.\/|url\()([\w-]+\.(?:js|css|webp|woff2))/g)].map(m => m[1]));
  assert.ok(used.length > 6);
  for (const name of used) assert.ok(stored.includes(name), name);
  for (const name of PHOTOS) assert.ok(stored.includes(`img/${name}.webp`), name);
  assert.deepEqual(deleted, ['rc-v0']);
});
