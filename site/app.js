import { createRouteNetwork, evaluateDemand, evaluateSharedDemand } from './network.js';
import { cityDemand, expandRouteData, migrateStopIndices, routes, walkingRadius } from './level.js';

const grid = document.querySelector('#cityGrid');
const pattern = ['..p.....','.##.#...','........','####....','.p.####.','....#p..'];
pattern.forEach((row, y) => [...row].forEach((tile, x) => {
  const block = document.createElement('div');
  block.className = `block${tile === 'p' ? ' park' : ''}${tile === 'd' ? ' demand' : ''}`;
  block.style.gridRow = y + 1;
  block.style.gridColumn = x + 1;
  grid.append(block);
}));
const routeModels = Object.fromEntries(Object.entries(routes).map(([key, routeData]) => [key, expandRouteData(routeData)]));
const networks = Object.fromEntries(Object.entries(routeModels).map(([key, routeData]) => [key, createRouteNetwork(routeData.points, { loop: routeData.loop })]));
const stopsLayer = document.querySelector('#stopsLayer');
const demandLayer = document.querySelector('#demandLayer');
const transferLayer = document.querySelector('#transferLayer');
const addStopButton = document.querySelector('#addStopButton');
const routeSvg = document.querySelector('#routeSvg');
const headway = document.querySelector('#headway');
const headwayValue = document.querySelector('#headwayValue');
const busCountEl = document.querySelector('#busCount');
const costValue = document.querySelector('#costValue');
const budgetBar = document.querySelector('#budgetBar');
const budget = 12000;
let route = 'cross';
let buses = 6;
let stopPlans = Object.fromEntries(Object.entries(routeModels).map(([key, routeData]) => [key, new Set(routeData.defaultStopIndices)]));
let activeStops = stopPlans.cross;
let activeRoutes = new Set(['cross']);
let showCandidateStops = false;
function restorePlan() {
  try {
    const serialized = new URLSearchParams(location.search).get('plan');
    const saved = serialized ? JSON.parse(serialized) : null;
    if (!saved || !routeModels[saved.route]) return;
    route = saved.route;
    if (Array.isArray(saved.activeRoutes)) {
      activeRoutes = new Set(saved.activeRoutes.filter(key => routeModels[key]));
      if (!activeRoutes.size) activeRoutes.add(route);
    } else activeRoutes = new Set([route]);
    if (saved.stopPlans && typeof saved.stopPlans === 'object') {
      Object.entries(saved.stopPlans).forEach(([key, indices]) => {
        if (!routeModels[key] || !Array.isArray(indices)) return;
        const valid = migrateStopIndices(indices, saved.version, routeModels[key].points.length);
        if (valid.size >= 2) stopPlans[key] = valid;
      });
    }
    buses = Math.max(2, Math.min(12, Number(saved.buses) || 6));
    const gap = Number(saved.headway);
    if ([4,6,8,10,12,14,16,18,20].includes(gap)) headway.value = String(gap);
    if (Array.isArray(saved.stops)) {
      const valid = migrateStopIndices(saved.stops, saved.version, routeModels[route].points.length);
      if (valid.size >= 2) stopPlans[route] = valid;
    }
    activeStops = stopPlans[route];
  } catch { /* Invalid or missing URL state falls back to the default plan. */ }
}
function savePlan() {
  try {
    const url = new URL(location.href);
    url.searchParams.set('plan', JSON.stringify({ version: 2, route, buses, headway: Number(headway.value), activeRoutes: [...activeRoutes], stopPlans: Object.fromEntries(Object.entries(stopPlans).map(([key, stops]) => [key, [...stops]])) }));
    history.replaceState(null, '', url);
  } catch { /* The planner remains usable if URL state cannot be updated. */ }
}
restorePlan();
const fmt = value => '$' + Math.round(value).toLocaleString('en-US');
const analyzeRouteDemand = key => evaluateDemand(networks[key], cityDemand.zones, cityDemand.od, stopPlans[key], walkingRadius);
const hideResults = () => { document.querySelector('#results').hidden = true; };
const pointId = (point) => `${Math.round(point[0]*10)},${Math.round(point[1]*6)}`;
function updateCost() {
  const cost = [...activeRoutes].reduce((sum, key) => sum + (buses * 900) + (12000 / Number(headway.value)) * 1.2 + stopPlans[key].size * 110, 0);
  costValue.textContent = fmt(cost);
  budgetBar.style.width = `${Math.min(100, cost / budget * 100)}%`;
  budgetBar.style.background = cost > budget ? '#cf7153' : '#729365';
  document.querySelector('#budgetLabel').textContent = fmt(Math.max(0, budget - cost));
}
function renderTransfers() {
  transferLayer.replaceChildren();
  const included = [...activeRoutes];
  const rendered = new Set();
  for (let first = 0; first < included.length; first += 1) for (let second = first + 1; second < included.length; second += 1) {
    const firstKey = included[first];
    const secondKey = included[second];
    for (const firstIndex of stopPlans[firstKey]) for (const secondIndex of stopPlans[secondKey]) {
      const a = routeModels[firstKey].points[firstIndex];
      const b = routeModels[secondKey].points[secondIndex];
      if (Math.hypot(a[0] - b[0], a[1] - b[1]) > 4) continue;
      const x = (a[0] + b[0]) / 2;
      const y = (a[1] + b[1]) / 2;
      const key = `${Math.round(x * 10)},${Math.round(y * 10)}`;
      if (rendered.has(key)) continue;
      rendered.add(key);
      const marker = document.createElement('span');
      marker.className = 'transfer-hub';
      marker.style.left = `${x}%`;
      marker.style.top = `${y}%`;
      marker.title = `${routeModels[firstKey].name} ↔ ${routeModels[secondKey].name} · 轉乘時間估計 5 分鐘`;
      transferLayer.append(marker);
    }
  }
}
function renderStops() {
  const focusedStopIndex = document.activeElement?.dataset.stopIndex ?? null;
  const points = routeModels[route].points;
  routeSvg.replaceChildren();
  activeRoutes.forEach(key => {
    const line = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
    const routePoints = routeModels[key].loop ? [...routeModels[key].points, routeModels[key].points[0]] : routeModels[key].points;
    line.setAttribute('points', routePoints.map(p => pointId(p).replace(',', ' ')).join(' '));
    line.setAttribute('class', `transit-line ${key}${key === route ? ' current' : ''}`);
    routeSvg.append(line);
  });
  stopsLayer.replaceChildren();
  stopsLayer.setAttribute('aria-label', `${routeModels[route].name}停靠站`);
  points.forEach((point, index) => {
    const enabled = activeStops.has(index);
    const candidate = index % 2 === 1;
    if (candidate && !enabled && !showCandidateStops) return;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `station${enabled ? ' active' : ''}${candidate ? ' candidate' : ''}`;
    button.dataset.stopIndex = String(index);
    button.style.left = `${point[0]}%`;
    button.style.top = `${point[1]}%`;
    button.setAttribute('aria-pressed', String(enabled));
    button.setAttribute('aria-label', `${enabled ? '取消' : '新增'}停靠：${routeModels[route].stops[index]}`);
    button.title = `${routeModels[route].stops[index]} · ${enabled ? '點擊取消停靠' : '點擊新增停靠'}`;
    const visibleName = candidate ? (enabled ? '加站' : '+') : routeModels[route].stops[index];
    button.innerHTML = `<i></i><span>${visibleName}</span>`;
    button.addEventListener('click', () => {
      hideResults();
      if (activeStops.has(index)) {
        if (activeStops.size <= 2) return;
        activeStops.delete(index);
      } else activeStops.add(index);
      renderStops();
      updateCost();
      savePlan();
    });
    stopsLayer.append(button);
  });
  const demand = analyzeRouteDemand(route);
  demandLayer.replaceChildren();
  cityDemand.zones.forEach(([x, y], index) => {
    const zone = document.createElement('span');
    const covered = demand.servedZoneIndices.includes(index);
    zone.className = `demand-zone${covered ? ' covered' : ''}`;
    zone.style.left = `${x}%`;
    zone.style.top = `${y}%`;
    zone.title = `${cityDemand.zoneNames[index]} · ${covered ? '有站點可步行到達' : '目前沒有可步行到達的站點'}`;
    demandLayer.append(zone);
  });
  document.querySelector('#selectedRouteStatus').textContent = activeRoutes.has(route) ? '目前停靠' : '編輯中（未納入）';
  document.querySelector('#stopCount').textContent = `${activeStops.size} 個站點`;
  document.querySelector('#servedDemand').textContent = `步行服務 ${demand.servedZoneIndices.length}/${demand.totalZones} 區 · 可接通約 ${demand.servedTrips.toLocaleString('zh-TW')} 趟行程`;
  routeSvg.dataset.route = route;
  renderTransfers();
  if (focusedStopIndex !== null) {
    const focusedButton = [...stopsLayer.querySelectorAll('.station')].find(button => button.dataset.stopIndex === focusedStopIndex);
    if (focusedButton) focusedButton.focus();
    else addStopButton.focus();
  }
}
function syncAddStopButton() {
  addStopButton.setAttribute('aria-pressed', String(showCandidateStops));
  addStopButton.textContent = showCandidateStops ? '完成新增站點' : '＋ 新增站點';
}
addStopButton.addEventListener('click', () => {
  showCandidateStops = !showCandidateStops;
  syncAddStopButton();
  renderStops();
});
const options = [...document.querySelectorAll('.route-option')];
const routeSelectButtons = [...document.querySelectorAll('[data-route-select]')];
const routeToggleButtons = [...document.querySelectorAll('[data-route-toggle]')];
function syncRouteCards() {
  options.forEach(card => {
    card.classList.toggle('included', activeRoutes.has(card.dataset.route));
    card.classList.toggle('selected', card.dataset.route === route);
  });
  routeSelectButtons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.routeSelect === route)));
  routeToggleButtons.forEach(button => {
    const included = activeRoutes.has(button.dataset.routeToggle);
    button.setAttribute('aria-pressed', String(included));
    button.textContent = included ? '已納入' : '加入規劃';
    button.disabled = included && activeRoutes.size === 1;
  });
}
routeSelectButtons.forEach(button => button.addEventListener('click', () => {
  hideResults();
  route = button.dataset.routeSelect;
  showCandidateStops = false;
  syncAddStopButton();
  activeStops = stopPlans[route];
  syncRouteCards();
  renderStops();
  updateCost();
  savePlan();
}));
routeToggleButtons.forEach(button => button.addEventListener('click', () => {
  const key = button.dataset.routeToggle;
  if (activeRoutes.has(key)) {
    if (activeRoutes.size <= 1) return;
    activeRoutes.delete(key);
  } else activeRoutes.add(key);
  hideResults();
  syncRouteCards();
  renderStops();
  updateCost();
  savePlan();
}));
headway.addEventListener('input', () => { hideResults(); headwayValue.textContent = headway.value; updateCost(); savePlan(); });
document.querySelector('#busMinus').addEventListener('click', () => { hideResults(); buses = Math.max(2, buses - 1); busCountEl.textContent = buses; updateCost(); savePlan(); });
document.querySelector('#busPlus').addEventListener('click', () => { hideResults(); buses = Math.min(12, buses + 1); busCountEl.textContent = buses; updateCost(); savePlan(); });
document.querySelector('#simulateButton').addEventListener('click', () => {
  const gap = Number(headway.value);
  const activeLineKeys = [...activeRoutes];
  const networkDemand = evaluateSharedDemand(activeLineKeys.map(key => ({ network: networks[key], activeStops: stopPlans[key] })), cityDemand.zones, cityDemand.od, walkingRadius);
  const totalDemand = networkDemand.totalTrips;
  const served = networkDemand.servedTrips;
  const capacity = activeLineKeys.length * buses * (90 / gap) * 40;
  const arrivals = Math.min(served, capacity);
  const averageJourney = networkDemand.averageJourneyMinutes;
  const travel = Math.round((10 + gap * .5 + averageJourney) * 10) / 10;
  const occupancy = Math.min(99, Math.round(arrivals / Math.max(1, capacity) * 100));
  const cost = activeLineKeys.reduce((sum, key) => sum + (buses * 900) + (12000 / gap) * 1.2 + stopPlans[key].size * 110, 0);
  const coverage = arrivals / totalDemand;
  const coverageScore = Math.min(1, coverage / .8) * 60;
  const timeScore = Math.max(0, Math.min(1, (50 - travel) / 20)) * 25;
  const budgetScore = Math.min(1, budget / cost) * 15;
  const score = Math.round(coverageScore + timeScore + budgetScore);
  const coveragePassed = coverage >= .8;
  const timePassed = travel <= 30;
  const budgetPassed = cost <= budget;
  const passed = coveragePassed && timePassed && budgetPassed;
  document.querySelector('#arrivals').textContent = arrivals.toLocaleString('zh-TW');
  document.querySelector('#coverageValue').textContent = `走廊需求覆蓋 ${Math.round(coverage * 100)}%`;
  document.querySelector('#travelTime').textContent = travel;
  document.querySelector('#occupancy').textContent = `${occupancy}%`;
  document.querySelector('#resultCost').textContent = fmt(cost);
  document.querySelector('#scoreValue').textContent = score;
  document.querySelector('#gradeValue').textContent = passed ? '任務達成' : score >= 75 ? '接近目標' : '繼續調整';
  document.querySelector('#goalCoverage').classList.toggle('passed', coveragePassed);
  document.querySelector('#goalTime').classList.toggle('passed', timePassed);
  document.querySelector('#goalBudget').classList.toggle('passed', budgetPassed);
  document.querySelector('#resultTitle').textContent = passed ? '任務達成！城市順暢運轉' : '尖峰模擬完成';
  const gaps = [];
  if (!coveragePassed) gaps.push(`行程覆蓋 ${Math.round(coverage * 100)}%，低於 80%`);
  if (!timePassed) gaps.push(`平均通勤 ${travel} 分鐘，超過 30 分鐘`);
  if (!budgetPassed) gaps.push(`成本 ${fmt(cost)}，超出預算`);
  const resultNote = gaps.length ? `${gaps.join('；')}。調整路線、站點或班次，再試一次。` : '三項關卡目標都已達成。你可以繼續調整方案，看看能否用更低成本維持服務。';
  const transferNote = networkDemand.transferredTrips ? ` 本方案約有 ${networkDemand.transferredTrips.toLocaleString('zh-TW')} 趟跨線行程，已計入每次 5 分鐘轉乘時間。` : '';
  document.querySelector('#resultNote').textContent = resultNote + transferNote;
  document.querySelector('#results').hidden = false;
  document.querySelector('#results').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'nearest' });
});
document.querySelector('#resetButton').addEventListener('click', () => {
  route = 'cross'; buses = 6; headway.value = 8; headwayValue.textContent = '8'; busCountEl.textContent = '6';
  stopPlans = Object.fromEntries(Object.entries(routeModels).map(([key, routeData]) => [key, new Set(routeData.defaultStopIndices)]));
  showCandidateStops = false;
  syncAddStopButton();
  activeRoutes = new Set(['cross']); activeStops = stopPlans.cross;
  syncRouteCards();
  document.querySelector('#results').hidden = true;
  renderStops(); updateCost(); savePlan();
});
document.querySelector('#closeResults').addEventListener('click', () => { document.querySelector('#results').hidden = true; });
const help = document.querySelector('#helpDialog');
document.querySelector('#helpButton').addEventListener('click', () => help.showModal());
document.querySelector('#closeHelp').addEventListener('click', () => help.close());
document.querySelector('#gotIt').addEventListener('click', () => help.close());
if (location.protocol === 'file:') document.querySelector('#saveHint').textContent = '使用網站網址或本機 HTTP 預覽，才能保存與分享規劃。';
syncRouteCards();
syncAddStopButton();
headwayValue.textContent = headway.value;
busCountEl.textContent = buses;
renderStops(); updateCost();
