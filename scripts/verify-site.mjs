import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const siteDir = path.join(root, 'site');
const html = readFileSync(path.join(siteDir, 'index.html'), 'utf8');
const app = readFileSync(path.join(siteDir, 'app.js'), 'utf8');

const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]);
const idSet = new Set(ids);
assert.equal(idSet.size, ids.length, 'index.html contains duplicate id attributes');

for (const match of html.matchAll(/(?:src|href)="\.\/([^\"]+)"/g)) {
  const assetPath = path.resolve(siteDir, match[1]);
  const relativePath = path.relative(siteDir, assetPath);
  assert.ok(relativePath && !relativePath.startsWith('..') && !path.isAbsolute(relativePath), `Asset escapes site/: ${match[1]}`);
  assert.ok(existsSync(assetPath), `Referenced site asset is missing: ${match[1]}`);
}

for (const match of app.matchAll(/document\.querySelector\('#([\w-]+)'\)/g)) {
  assert.ok(idSet.has(match[1]), `app.js refers to missing element #${match[1]}`);
}

console.log(`Site smoke check passed (${ids.length} unique IDs and all static selectors resolved).`);
