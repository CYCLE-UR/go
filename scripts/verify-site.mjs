import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { createRouteNetwork, evaluateDemand, evaluateSharedDemand, shortestPath } from '../site/network.js';
import { cityDemand, expandRouteData, migrateStopIndices, routes, walkingRadius } from '../site/level.js';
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
assert.match(app, /from '\.\/level\.js'/, 'app.js imports the fixed route and demand data');
assert.match(app, /focusedButton\.focus\(\)/, 'station updates preserve keyboard focus');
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
const candidateCoverage = evaluateDemand(demandNetwork, sampleZones, sampleOd, new Set([0, 1]), 8);
assert.equal(candidateCoverage.servedTrips, 70, 'adding an intermediate stop restores a reachable OD connection');
const overlappingCoverage = evaluateSharedDemand([
  { network: demandNetwork, activeStops: new Set([0, 1, 2]) },
  { network: demandNetwork, activeStops: new Set([0, 1, 2]) },
], sampleZones, sampleOd, 8);
assert.equal(overlappingCoverage.totalTrips, 70, 'shared OD demand uses one citywide denominator');
assert.equal(overlappingCoverage.servedTrips, 70, 'overlapping routes serve each shared OD trip only once');
assert.equal(overlappingCoverage.averageJourneyMinutes, fullCoverage.averageJourneyMinutes, 'overlapping service keeps the best journey time without duplicating trip weight');
assert.equal(evaluateSharedDemand([], sampleZones, sampleOd, 8).servedTrips, 0, 'shared demand is unserved when no routes are active');
assert.throws(() => evaluateSharedDemand([{ network: demandNetwork, activeStops: new Set([0, 1, 2]) }], sampleZones, sampleOd, 8, { rideMinutesPerUnit: Infinity }), /ride time rate/, 'invalid journey time rates are rejected');
assert.throws(() => evaluateDemand(demandNetwork, sampleZones, [[0, -1], [30, 0]], new Set([0, 1]), 8), /finite non-negative/, 'negative OD demand is rejected');
assert.throws(() => evaluateDemand(demandNetwork, sampleZones, [[0, Number.NaN], [30, 0]], new Set([0, 1]), 8), /finite non-negative/, 'non-finite OD demand is rejected');
assert.throws(() => evaluateDemand(demandNetwork, [[5, Infinity], [15, 5]], sampleOd, new Set([0, 1]), 8), /finite pairs/, 'invalid zone coordinates are rejected');
assert.throws(() => evaluateDemand(demandNetwork, sampleZones, sampleOd, new Set([0, 1]), -1), /non-negative number/, 'negative walking radius is rejected');
for (const [key, route] of Object.entries(routes)) {
  const model = expandRouteData(route);
  const expectedNodeCount = route.points.length * 2 - (route.loop ? 0 : 1);
  assert.equal(model.points.length, expectedNodeCount, `${key} route has one candidate node per road segment`);
  assert.equal(model.defaultStopIndices.length, route.stops.length, `${key} keeps existing stops as the defaults`);
  assert.ok(model.defaultStopIndices.every(index => index % 2 === 0), `${key} default stops stay in route order`);
  assert.deepEqual(model.points[1], [(route.points[0][0] + route.points[1][0]) / 2, (route.points[0][1] + route.points[1][1]) / 2], `${key} candidate stations sit at road segment midpoints`);
  const network = createRouteNetwork(model.points, { loop: model.loop });
  const analysis = evaluateDemand(network, cityDemand.zones, cityDemand.od, new Set(model.defaultStopIndices), walkingRadius);
  assert.equal(analysis.totalTrips, cityDemand.od.flat().reduce((sum, trips) => sum + trips, 0), `${key} uses the shared citywide OD denominator`);
  assert.ok(analysis.servedZoneIndices.length > 0, `${key} default plan walk-covers at least one shared zone`);
}
const allDefaultRoutes = evaluateSharedDemand(Object.entries(routes).map(([key, route]) => {
  const model = expandRouteData(route);
  return { network: createRouteNetwork(model.points, { loop: model.loop }), activeStops: new Set(model.defaultStopIndices) };
}), cityDemand.zones, cityDemand.od, walkingRadius);
assert.equal(allDefaultRoutes.totalTrips, cityDemand.od.flat().reduce((sum, trips) => sum + trips, 0), 'multi-route simulation counts the shared denominator once');
assert.ok(allDefaultRoutes.servedTrips <= allDefaultRoutes.totalTrips, 'multi-route service never duplicates shared OD trips');
assert.equal(cityDemand.zoneNames.filter(name => name === '市政中心').length, 1, 'the shared transfer district has one canonical demand-zone identity');
const mainCorridorRoutes = ['cross', 'north'].map(key => {
  const model = expandRouteData(routes[key]);
  return { network: createRouteNetwork(model.points, { loop: model.loop }), activeStops: new Set(model.defaultStopIndices) };
});
const oneCorridorCoverage = evaluateSharedDemand(mainCorridorRoutes.slice(0, 1), cityDemand.zones, cityDemand.od, walkingRadius);
const twoCorridorCoverage = evaluateSharedDemand(mainCorridorRoutes, cityDemand.zones, cityDemand.od, walkingRadius);
const noTransferCoverage = evaluateSharedDemand(mainCorridorRoutes, cityDemand.zones, cityDemand.od, walkingRadius, { transferRadius: 0 });
assert.ok(oneCorridorCoverage.servedTrips / oneCorridorCoverage.totalTrips < 0.8, 'one corridor leaves citywide demand unserved');
assert.equal(twoCorridorCoverage.servedTrips, twoCorridorCoverage.totalTrips, 'the east-west and north-south corridors serve local and transfer journeys');
assert.equal(twoCorridorCoverage.transferredTrips, 120, 'both directions of the cross-city OD pair use a transfer');
assert.equal(noTransferCoverage.transferredTrips, 0, 'setting transfer radius to zero disables transfers');
assert.equal(noTransferCoverage.servedTrips, twoCorridorCoverage.servedTrips - 120, 'the cross-city OD pair is unreachable without a transfer');
assert.ok(twoCorridorCoverage.averageJourneyMinutes > noTransferCoverage.averageJourneyMinutes, 'transfer penalty increases average journey time');
const balancedHeadway = 4;
const balancedBuses = 2;
const balancedCost = 2 * (balancedBuses * 900 + (12000 / balancedHeadway) * 1.2 + 5 * 110);
const balancedCapacity = 2 * balancedBuses * (90 / balancedHeadway) * 40;
assert.ok(balancedCost <= 12000, 'the two-corridor shared-demand solution fits the level budget');
assert.ok(balancedCapacity >= twoCorridorCoverage.totalTrips * 0.8, 'the two-corridor fleet can carry enough demand to meet the coverage target');
assert.deepEqual([...migrateStopIndices([0,1,4], 1, 9)], [0,2,8], 'legacy saved station indices migrate to expanded route nodes');
assert.deepEqual([...migrateStopIndices([0,3,-1,12], 2, 9)], [0,3], 'current saved station indices are validated without remapping');

for (const match of app.matchAll(/document\.querySelector\('#([\w-]+)'\)/g)) {
  assert.ok(idSet.has(match[1]), `app.js refers to missing element #${match[1]}`);
}

console.log(`Site smoke check passed (${ids.length} unique IDs and all static selectors resolved).`);
