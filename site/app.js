const grid = document.querySelector('#cityGrid');
const pattern = ['..p.....','.##.#...','...d##..','####d...','.p.####.','....#p..'];
pattern.forEach((row, y) => [...row].forEach((tile, x) => {
  const block = document.createElement('div');
  block.className = `block${tile === 'p' ? ' park' : ''}${tile === 'd' ? ' demand' : ''}`;
  block.style.gridRow = y + 1;
  block.style.gridColumn = x + 1;
  grid.append(block);
}));
const routes = {
  cross: { name: '東西幹線', points: [[12,48],[30,48],[50,48],[70,48],[88,48]], stops: ['西區公園','文創園區','市政中心','港灣市場','東門轉運站'], demand: [190,180,560,240,310] },
  north: { name: '南北幹線', points: [[49,15],[49,31],[49,48],[49,66],[49,83]], stops: ['北岸站','北門里','市政中心','南岸公園','南站'], demand: [420,260,560,210,390] },
  loop: { name: '環狀線', points: [[19,25],[42,16],[72,21],[84,47],[76,72],[52,83],[27,73],[15,50]], stops: ['北岸站','文創園區','東門轉運站','港灣市場','南站','南岸公園','西區公園','河岸公園'], demand: [420,180,310,240,390,210,190,180] }
};
const stopsLayer = document.querySelector('#stopsLayer');
const routePath = document.querySelector('#routePath');
const routeSvg = document.querySelector('#routeSvg');
const headway = document.querySelector('#headway');
const headwayValue = document.querySelector('#headwayValue');
const busCountEl = document.querySelector('#busCount');
const costValue = document.querySelector('#costValue');
const budgetBar = document.querySelector('#budgetBar');
const budget = 12000;
let route = 'cross';
let buses = 6;
let activeStops = new Set([0,1,2,3,4]);
const fmt = value => '$' + Math.round(value).toLocaleString('en-US');
const hideResults = () => { document.querySelector('#results').hidden = true; };
const pointId = (point) => `${Math.round(point[0]*10)},${Math.round(point[1]*6)}`;
function updateCost() {
  const cost = (buses * 900) + (12000 / Number(headway.value)) * 1.2 + activeStops.size * 110;
  costValue.textContent = fmt(cost);
  budgetBar.style.width = `${Math.min(100, cost / budget * 100)}%`;
  budgetBar.style.background = cost > budget ? '#cf7153' : '#729365';
  document.querySelector('#budgetLabel').textContent = fmt(Math.max(0, budget - cost));
}
function renderStops() {
  const points = routes[route].points;
  const selectedPoints = points.filter((_, index) => activeStops.has(index));
  routePath.setAttribute('points', selectedPoints.map(p => pointId(p).replace(',', ' ')).join(' '));
  stopsLayer.replaceChildren();
  points.forEach((point, index) => {
    const button = document.createElement('button');
    const enabled = activeStops.has(index);
    button.type = 'button';
    button.className = `station${enabled ? ' active' : ''}`;
    button.style.left = `${point[0]}%`;
    button.style.top = `${point[1]}%`;
    button.setAttribute('aria-pressed', String(enabled));
    button.setAttribute('aria-label', `${enabled ? '取消' : '新增'}停靠：${routes[route].stops[index]}`);
    button.title = `${routes[route].stops[index]} · ${enabled ? '點擊取消停靠' : '點擊新增停靠'}`;
    button.innerHTML = `<i></i><span>${routes[route].stops[index]}</span>`;
    button.addEventListener('click', () => {
      hideResults();
      if (activeStops.has(index)) {
        if (activeStops.size <= 2) return;
        activeStops.delete(index);
      } else activeStops.add(index);
      renderStops();
      updateCost();
    });
    stopsLayer.append(button);
  });
  const served = points.reduce((sum, _, index) => sum + (activeStops.has(index) ? routes[route].demand[index] : 0), 0);
  document.querySelector('#stopCount').textContent = `${activeStops.size} 個站點`;
  document.querySelector('#servedDemand').textContent = `涵蓋約 ${served.toLocaleString('zh-TW')} 位通勤居民`;
  routeSvg.dataset.route = route;
}
const options = [...document.querySelectorAll('.route-option')];
options.forEach(button => button.addEventListener('click', () => {
  options.forEach(item => item.classList.toggle('selected', item === button));
  hideResults();
  route = button.dataset.route;
  const max = routes[route].points.length;
  activeStops = new Set([...activeStops].filter(index => index < max));
  if (activeStops.size < 2) activeStops = new Set([0, max - 1]);
  renderStops();
  updateCost();
}));
headway.addEventListener('input', () => { hideResults(); headwayValue.textContent = headway.value; updateCost(); });
document.querySelector('#busMinus').addEventListener('click', () => { hideResults(); buses = Math.max(2, buses - 1); busCountEl.textContent = buses; updateCost(); });
document.querySelector('#busPlus').addEventListener('click', () => { hideResults(); buses = Math.min(12, buses + 1); busCountEl.textContent = buses; updateCost(); });
document.querySelector('#simulateButton').addEventListener('click', () => {
  const gap = Number(headway.value);
  const routeFactor = route === 'cross' ? 1 : route === 'north' ? .92 : .83;
  const served = routes[route].points.reduce((sum, _, index) => sum + (activeStops.has(index) ? routes[route].demand[index] : 0), 0);
  const capacity = buses * (90 / gap) * 40;
  const arrivals = Math.min(served, Math.round((served * .56 + capacity * .58) * routeFactor));
  const travel = Math.round((18 + gap * .72 + activeStops.size * 1.15 + (route === 'loop' ? 3 : 0) - Math.min(3, buses / 4)) * 10) / 10;
  const occupancy = Math.min(99, Math.round(arrivals / Math.max(1, capacity) * 100));
  const cost = (buses * 900) + (12000 / gap) * 1.2 + activeStops.size * 110;
  document.querySelector('#arrivals').textContent = arrivals.toLocaleString('zh-TW');
  document.querySelector('#travelTime').textContent = travel;
  document.querySelector('#occupancy').textContent = `${occupancy}%`;
  document.querySelector('#resultCost').textContent = fmt(cost);
  document.querySelector('#resultTitle').textContent = arrivals > served * .78 && cost <= budget ? '城市順暢運轉！' : '尖峰模擬完成';
  document.querySelector('#resultNote').textContent = cost > budget ? '這套規劃超出目前預算。試著拉長班距或減少車輛，再比較通勤表現。' : activeStops.size < 4 ? '停靠站較少，沿線服務範圍也較有限。增加站點後可以再比較乘客抵達率。' : '你可以切換停靠站、調整班距或車輛數，再次模擬比較服務量與成本。';
  document.querySelector('#results').hidden = false;
  document.querySelector('#results').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
});
document.querySelector('#resetButton').addEventListener('click', () => {
  route = 'cross'; buses = 6; headway.value = 8; headwayValue.textContent = '8'; busCountEl.textContent = '6'; activeStops = new Set([0,1,2,3,4]);
  options.forEach(item => item.classList.toggle('selected', item.dataset.route === route));
  document.querySelector('#results').hidden = true;
  renderStops(); updateCost();
});
document.querySelector('#closeResults').addEventListener('click', () => { document.querySelector('#results').hidden = true; });
const help = document.querySelector('#helpDialog');
document.querySelector('#helpButton').addEventListener('click', () => help.showModal());
document.querySelector('#closeHelp').addEventListener('click', () => help.close());
document.querySelector('#gotIt').addEventListener('click', () => help.close());
renderStops(); updateCost();
