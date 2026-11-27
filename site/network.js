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

export function evaluateDemand(network, zones, od, activeStops, walkingRadius, { walkMinutesPerUnit = 0.28, rideMinutesPerUnit = 0.22 } = {}) {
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
  const access = zones.map(([x, y]) => network.nodes.flatMap(({ id, position: [stopX, stopY] }) => {
    if (!activeStops.has(id)) return [];
    const distance = Math.hypot(x - stopX, y - stopY);
    return distance <= walkingRadius ? [{ node: id, distance }] : [];
  }));
  let totalTrips = 0;
  let servedTrips = 0;
  let weightedJourneyMinutes = 0;
  od.forEach((row, origin) => row.forEach((trips, destination) => {
    totalTrips += trips;
    if (!trips || origin === destination || !access[origin].length || !access[destination].length) return;
    let bestJourney = Infinity;
    for (const boarding of access[origin]) for (const alighting of access[destination]) {
      if (boarding.node === alighting.node) continue;
      const path = shortestPath(network, boarding.node, alighting.node);
      if (!path) continue;
      const journey = (boarding.distance + alighting.distance) * walkMinutesPerUnit + path.distance * rideMinutesPerUnit;
      bestJourney = Math.min(bestJourney, journey);
    }
    if (!Number.isFinite(bestJourney)) return;
    servedTrips += trips;
    weightedJourneyMinutes += trips * bestJourney;
  }));
  return {
    totalTrips,
    servedTrips,
    servedZoneIndices: access.flatMap((stops, index) => stops.length ? [index] : []),
    totalZones: zones.length,
    averageJourneyMinutes: servedTrips ? weightedJourneyMinutes / servedTrips : 0,
  };
}
