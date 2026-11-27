export function createRouteNetwork(points, { loop = false } = {}) {
  if (!Array.isArray(points) || points.length < 2) throw new Error('A route needs at least two nodes.');
  const adjacency = points.map(() => []);
  const segmentCount = loop ? points.length : points.length - 1;
  for (let index = 0; index < segmentCount; index += 1) {
    const next = (index + 1) % points.length;
    const [x1, y1] = points[index];
    const [x2, y2] = points[next];
    const distance = Math.hypot(x2 - x1, y2 - y1);
    if (!Number.isFinite(distance) || distance <= 0) throw new Error(`Invalid road segment ${index}.`);
    adjacency[index].push({ node: next, distance });
    adjacency[next].push({ node: index, distance });
  }
  return { nodes: points.map((position, id) => ({ id, position })), adjacency };
}

export function shortestPath(network, origin, destination) {
  const size = network?.nodes?.length ?? 0;
  if (!Number.isInteger(origin) || !Number.isInteger(destination) || origin < 0 || destination < 0 || origin >= size || destination >= size) return null;
  const distances = Array(size).fill(Infinity);
  const previous = Array(size).fill(null);
  const visited = new Set();
  distances[origin] = 0;
  while (visited.size < size) {
    let current = -1;
    for (let node = 0; node < size; node += 1) {
      if (!visited.has(node) && (current === -1 || distances[node] < distances[current])) current = node;
    }
    if (current === -1 || !Number.isFinite(distances[current])) break;
    if (current === destination) break;
    visited.add(current);
    for (const edge of network.adjacency[current]) {
      const candidate = distances[current] + edge.distance;
      if (candidate < distances[edge.node]) {
        distances[edge.node] = candidate;
        previous[edge.node] = current;
      }
    }
  }
  if (!Number.isFinite(distances[destination])) return null;
  const path = [];
  for (let node = destination; node !== null; node = previous[node]) path.unshift(node);
  return { distance: distances[destination], path };
}

function validateDemand(zones, od, walkingRadius) {
  if (!Array.isArray(zones) || !Array.isArray(od) || od.length !== zones.length || od.some(row => !Array.isArray(row) || row.length !== zones.length)) {
    throw new Error('Demand matrix dimensions must match the demand zones.');
  }
  if (zones.some(zone => !Array.isArray(zone) || zone.length !== 2 || zone.some(value => !Number.isFinite(value)))) {
    throw new Error('Demand zone coordinates must be finite pairs.');
  }
  if (!Number.isFinite(walkingRadius) || walkingRadius < 0) throw new Error('Walking radius must be a finite non-negative number.');
  if (od.some(row => row.some(trips => !Number.isFinite(trips) || trips < 0))) {
    throw new Error('OD trips must be finite non-negative numbers.');
  }
}

function routeAccess(network, zones, activeStops, walkingRadius) {
  return zones.map(([x, y]) => network.nodes.flatMap(({ id, position: [stopX, stopY] }) => {
    if (!activeStops.has(id)) return [];
    const distance = Math.hypot(x - stopX, y - stopY);
    return distance <= walkingRadius ? [{ node: id, distance }] : [];
  }));
}

function combinedRouteNetwork(routes, transferRadius, transferPenaltyMinutes, walkMinutesPerUnit, rideMinutesPerUnit) {
  const nodes = [];
  const adjacency = [];
  const routeNodeIds = routes.map(({ network }, routeIndex) => network.nodes.map(({ position }) => {
    const id = nodes.length;
    nodes.push({ id, position, routeIndex });
    adjacency.push([]);
    return id;
  }));
  const activeStationIds = new Set();
  routes.forEach(({ network, activeStops }, routeIndex) => {
    network.adjacency.forEach((edges, nodeId) => edges.forEach(edge => {
      adjacency[routeNodeIds[routeIndex][nodeId]].push({ node: routeNodeIds[routeIndex][edge.node], distance: edge.distance });
    }));
    activeStops.forEach(nodeId => {
      if (routeNodeIds[routeIndex][nodeId] !== undefined) activeStationIds.add(routeNodeIds[routeIndex][nodeId]);
    });
  });
  const transferPairs = new Set();
  const stationIds = [...activeStationIds];
  for (let first = 0; first < stationIds.length; first += 1) for (let second = first + 1; second < stationIds.length; second += 1) {
    const a = stationIds[first];
    const b = stationIds[second];
    if (nodes[a].routeIndex === nodes[b].routeIndex) continue;
    const [ax, ay] = nodes[a].position;
    const [bx, by] = nodes[b].position;
    const walkDistance = Math.hypot(ax - bx, ay - by);
    if (walkDistance > transferRadius) continue;
    const equivalentRideDistance = (walkDistance * walkMinutesPerUnit + transferPenaltyMinutes) / rideMinutesPerUnit;
    adjacency[a].push({ node: b, distance: equivalentRideDistance });
    adjacency[b].push({ node: a, distance: equivalentRideDistance });
    transferPairs.add(`${a}:${b}`);
    transferPairs.add(`${b}:${a}`);
  }
  return { nodes, adjacency, activeStationIds, transferPairs };
}

function bestJourney(network, access, origin, destination, walkMinutesPerUnit, rideMinutesPerUnit) {
  let best = { minutes: Infinity, transfers: 0 };
  for (const boarding of access[origin]) for (const alighting of access[destination]) {
    if (boarding.node === alighting.node) continue;
    const path = shortestPath(network, boarding.node, alighting.node);
    if (!path) continue;
    const minutes = (boarding.distance + alighting.distance) * walkMinutesPerUnit + path.distance * rideMinutesPerUnit;
    if (minutes >= best.minutes) continue;
    let transfers = 0;
    for (let index = 1; index < path.path.length; index += 1) {
      if (network.transferPairs.has(`${path.path[index - 1]}:${path.path[index]}`)) transfers += 1;
    }
    best = { minutes, transfers };
  }
  return best;
}

export function evaluateDemand(network, zones, od, activeStops, walkingRadius, options = {}) {
  return evaluateSharedDemand([{ network, activeStops }], zones, od, walkingRadius, options);
}

export function evaluateSharedDemand(routes, zones, od, walkingRadius, {
  walkMinutesPerUnit = 0.28,
  rideMinutesPerUnit = 0.22,
  transferRadius = 4,
  transferPenaltyMinutes = 5,
} = {}) {
  validateDemand(zones, od, walkingRadius);
  if (!Number.isFinite(walkMinutesPerUnit) || walkMinutesPerUnit < 0 || !Number.isFinite(rideMinutesPerUnit) || rideMinutesPerUnit <= 0) {
    throw new Error('Walking time rate must be non-negative and ride time rate must be positive.');
  }
  if (!Number.isFinite(transferRadius) || transferRadius < 0 || !Number.isFinite(transferPenaltyMinutes) || transferPenaltyMinutes < 0) {
    throw new Error('Transfer radius and penalty must be finite non-negative numbers.');
  }
  if (!Array.isArray(routes) || routes.some(route => !route || !Array.isArray(route.network?.nodes) || !Array.isArray(route.network.adjacency) || !(route.activeStops instanceof Set))) {
    throw new Error('Shared demand requires route networks and active stop sets.');
  }
  const network = combinedRouteNetwork(routes, transferRadius, transferPenaltyMinutes, walkMinutesPerUnit, rideMinutesPerUnit);
  const access = routeAccess(network, zones, network.activeStationIds, walkingRadius);
  const covered = new Set(access.flatMap((stops, index) => stops.length ? [index] : []));
  let totalTrips = 0;
  let servedTrips = 0;
  let weightedJourneyMinutes = 0;
  let transferredTrips = 0;
  od.forEach((row, origin) => row.forEach((trips, destination) => {
    totalTrips += trips;
    if (!trips || origin === destination) return;
    const journey = bestJourney(network, access, origin, destination, walkMinutesPerUnit, rideMinutesPerUnit);
    if (!Number.isFinite(journey.minutes)) return;
    servedTrips += trips;
    weightedJourneyMinutes += trips * journey.minutes;
    if (journey.transfers) transferredTrips += trips;
  }));
  return {
    totalTrips,
    servedTrips,
    transferredTrips,
    servedZoneIndices: [...covered],
    totalZones: zones.length,
    averageJourneyMinutes: servedTrips ? weightedJourneyMinutes / servedTrips : 0,
  };
}
