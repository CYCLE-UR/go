export const walkingRadius = 18;

export const routes = {
  cross: {
    name: '東西幹線',
    points: [[12,48],[30,48],[50,48],[70,48],[88,48]],
    zones: [[21,42],[40,42],[60,42],[79,42],[88,40]],
    stops: ['西區公園','文創園區','市政中心','港灣市場','東門轉運站'],
    od: [[0,55,110,75,80],[45,0,100,55,60],[95,105,0,110,130],[70,65,100,0,90],[80,75,125,90,0]],
  },
  north: {
    name: '南北幹線',
    points: [[49,15],[49,31],[49,48],[49,66],[49,83]],
    zones: [[58,23],[58,39],[58,57],[58,75],[56,87]],
    stops: ['北岸站','北門里','市政中心','南岸公園','南站'],
    od: [[0,50,130,65,95],[45,0,90,45,65],[110,80,0,150,170],[60,45,125,0,110],[90,60,160,100,0]],
  },
  loop: {
    name: '環狀線',
    loop: true,
    points: [[19,25],[42,16],[72,21],[84,47],[76,72],[52,83],[27,73],[15,50]],
    zones: [[32,25],[56,23],[74,36],[75,58],[62,73],[41,73],[25,59],[22,38]],
    stops: ['北岸站','文創園區','東門轉運站','港灣市場','南站','南岸公園','西區公園','河岸公園'],
    od: [[0,45,90,40,25,20,25,20],[35,0,65,55,30,25,25,20],[85,55,0,75,40,35,45,30],[35,60,65,0,60,35,25,45],[30,35,45,50,0,65,40,45],[25,20,35,35,70,0,50,40],[25,30,50,30,40,55,0,60],[20,20,25,50,50,45,65,0]],
  },
};

export function expandRouteData(route) {
  const points = [];
  const stops = [];
  const defaultStopIndices = [];
  for (let index = 0; index < route.points.length; index += 1) {
    defaultStopIndices.push(points.length);
    points.push(route.points[index]);
    stops.push(route.stops[index]);
    if (index === route.points.length - 1 && !route.loop) continue;
    const next = (index + 1) % route.points.length;
    const [x1, y1] = route.points[index];
    const [x2, y2] = route.points[next];
    points.push([(x1 + x2) / 2, (y1 + y2) / 2]);
    stops.push(`${route.stops[index]}至${route.stops[next]}間候選站`);
  }
  return { ...route, points, stops, defaultStopIndices };
}

export function migrateStopIndices(indices, planVersion, stopCount) {
  if (!Array.isArray(indices)) return new Set();
  const scale = planVersion === 2 ? 1 : 2;
  return new Set(indices
    .filter(Number.isInteger)
    .map(index => index * scale)
    .filter(index => index >= 0 && index < stopCount));
}
