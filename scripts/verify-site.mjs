import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { createRouteNetwork, evaluateDemand, shortestPath } from '../site/network.js';
import { routes, walkingRadius } from '../site/level.js';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const siteDir = path.join(root, 'site');
const html = readFileSync(path.join(siteDir, 'index.html'), 'utf8');
const app = readFileSync(path.join(siteDir, 'app.js'), 'utf8');
const styles = readFileSync(path.join(siteDir, 'styles.css'), 'utf8');
const networkScript = readFileSync(path.join(siteDir, 'network.js'), 'utf8');

const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]);
const idSet = new Set(ids);
assert.equal(idSet.size, ids.length, 'index.html contains duplicate id attributes');

for (const match of html.matchAll(/(?:src|href)="\.\/([^\"]+)"/g)) {
  const assetPath = path.resolve(siteDir, match[1]);
  const relativePath = path.relative(siteDir, assetPath);
  assert.ok(relativePath && !relativePath.startsWith('..') && !path.isAbsolute(relativePath), `Asset escapes site/: ${match[1]}`);
  assert.ok(existsSync(assetPath), `Referenced site asset is missing: ${match[1]}`);
}
assert.match(app, /from '\.\/network\.js'/, 'app.js imports the route network module');
for (const match of app.matchAll(/from '\.\/([^']+\.js)'/g)) assert.ok(existsSync(path.join(siteDir, match[1])), `Module import is missing: ${match[1]}`);
assert.match(networkScript, /export function createRouteNetwork/, 'network.js exposes route graph construction');
assert.match(html, /href="#plannerPanel"/, 'keyboard users can skip to the planner');
assert.match(app, /routeSelectButtons\.forEach\(button => button\.setAttribute\('aria-pressed'/, 'selected route is exposed to assistive technology');
assert.match(styles, /:focus-visible\{outline:/, 'interactive controls have a visible keyboard focus style');
assert.match(styles, /prefers-reduced-motion:reduce/, 'reduced-motion preferences are supported');

const straight = createRouteNetwork([[0, 0], [3, 0], [3, 4]]);
assert.deepEqual(shortestPath(straight, 0, 2), { distance: 7, path: [0, 1, 2] });
assert.equal(shortestPath(straight, 2, 0).distance, 7, 'road segments are traversable in both directions');
assert.equal(shortestPath(straight, 0, 3), null, 'unknown nodes are unreachable');
const loop = createRouteNetwork([[0, 0], [10, 0], [10, 10], [0, 10]], { loop: true });
assert.equal(shortestPath(loop, 0, 2).distance, 20, 'a loop uses its shorter geometric path');
const demandNetwork = createRouteNetwork([[0, 0], [10, 0], [20, 0]]);
const sampleZones = [[5, 5], [15, 5]];
const sampleOd = [[0, 40], [30, 0]];
const fullCoverage = evaluateDemand(demandNetwork, sampleZones, sampleOd, new Set([0, 1, 2]), 8);
assert.equal(fullCoverage.servedTrips, 70, 'zones with walk access and a connecting bus path are served');
assert.equal(fullCoverage.servedZoneIndices.length, 2);
const partialCoverage = evaluateDemand(demandNetwork, sampleZones, sampleOd, new Set([2]), 8);
assert.equal(partialCoverage.servedTrips, 0, 'a zone outside the remaining stops’ walking radius is unserved');
assert.equal(partialCoverage.servedZoneIndices.length, 1);
for (const [key, route] of Object.entries(routes)) {
  const network = createRouteNetwork(route.points, { loop: route.loop });
  const analysis = evaluateDemand(network, route.zones, route.od, new Set(route.points.map((_, index) => index)), walkingRadius);
  assert.equal(analysis.servedZoneIndices.length, route.zones.length, `${key} default plan walk-covers every synthetic zone`);
  assert.equal(analysis.servedTrips, analysis.totalTrips, `${key} default plan connects every synthetic OD trip`);
}

for (const match of app.matchAll(/document\.querySelector\('#([\w-]+)'\)/g)) {
  assert.ok(idSet.has(match[1]), `app.js refers to missing element #${match[1]}`);
}

console.log(`Site smoke check passed (${ids.length} unique IDs and all static selectors resolved).`);
