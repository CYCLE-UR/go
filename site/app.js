const grid = document.querySelector('#cityGrid');
const routeLine = document.createElement('div');
routeLine.className = 'route-line cross';
const pattern = ['..p.....','.##.#...','...d##..','####d...','.p.####.','....#p..'];
pattern.forEach((row, y) => [...row].forEach((tile, x) => {
  const block = document.createElement('div');
  block.className = `block${tile === '#' ? '' : ''}${tile === 'p' ? ' park' : ''}${tile === 'd' ? ' demand' : ''}`;
  block.style.gridRow = y + 1;
  block.style.gridColumn = x + 1;
  grid.append(block);
}));
grid.append(routeLine);
const options = [...document.querySelectorAll('.route-option')];
const headway = document.querySelector('#headway');
const headwayValue = document.querySelector('#headwayValue');
const busCountEl = document.querySelector('#busCount');
const costValue = document.querySelector('#costValue');
const budgetBar = document.querySelector('#budgetBar');
const budget = 12000;
let route = 'cross';
let buses = 6;
const fmt = value => '$' + Math.round(value).toLocaleString('en-US');
function updateCost() {
  const cost = (buses * 900) + (12000 / Number(headway.value)) * 1.2;
  costValue.textContent = fmt(cost);
  budgetBar.style.width = `${Math.min(100, cost / budget * 100)}%`;
  budgetBar.style.background = cost > budget ? '#cf7153' : '#729365';
  document.querySelector('#budgetLabel').textContent = fmt(Math.max(0, budget - cost));
}
options.forEach(button => button.addEventListener('click', () => {
  options.forEach(item => item.classList.toggle('selected', item === button));
  route = button.dataset.route;
  routeLine.className = `route-line ${route}`;
}));
headway.addEventListener('input', () => { headwayValue.textContent = headway.value; updateCost(); });
document.querySelector('#busMinus').addEventListener('click', () => { buses = Math.max(2, buses - 1); busCountEl.textContent = buses; updateCost(); });
document.querySelector('#busPlus').addEventListener('click', () => { buses = Math.min(12, buses + 1); busCountEl.textContent = buses; updateCost(); });
document.querySelector('#simulateButton').addEventListener('click', () => {
  const gap = Number(headway.value);
  const routeFactor = route === 'cross' ? 1 : route === 'north' ? .92 : .83;
  const capacity = buses * (90 / gap) * 40;
  const arrivals = Math.min(2480, Math.round((1150 + capacity * .66) * routeFactor));
  const travel = Math.round((21 + gap * .75 + (route === 'loop' ? 5 : 0) - Math.min(4, buses / 3)) * 10) / 10;
  const occupancy = Math.min(99, Math.round(arrivals / Math.max(1, capacity) * 100));
  const cost = (buses * 900) + (12000 / gap) * 1.2;
  document.querySelector('#arrivals').textContent = arrivals.toLocaleString('zh-TW');
  document.querySelector('#travelTime').textContent = travel;
  document.querySelector('#occupancy').textContent = `${occupancy}%`;
  document.querySelector('#resultCost').textContent = fmt(cost);
  document.querySelector('#resultTitle').textContent = arrivals > 2100 && cost <= budget ? '城市順暢運轉！' : '尖峰模擬完成';
  document.querySelector('#resultNote').textContent = cost > budget ? '這套規劃超出目前預算。試著拉長班距或減少車輛，再比較通勤表現。' : arrivals < 1800 ? '仍有不少居民未能順利抵達。調整路線走向或增加班次，再試一次。' : '這套規劃兼顧了服務量與營運成本。你可以繼續調整路線，觀察城市變化。';
  document.querySelector('#results').hidden = false;
  document.querySelector('#results').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
});
document.querySelector('#resetButton').addEventListener('click', () => {
  route = 'cross'; buses = 6; headway.value = 8; headwayValue.textContent = '8'; busCountEl.textContent = '6';
  options.forEach(item => item.classList.toggle('selected', item.dataset.route === route));
  routeLine.className = 'route-line cross';
  document.querySelector('#results').hidden = true;
  updateCost();
});
document.querySelector('#closeResults').addEventListener('click', () => { document.querySelector('#results').hidden = true; });
const help = document.querySelector('#helpDialog');
document.querySelector('#helpButton').addEventListener('click', () => help.showModal());
document.querySelector('#closeHelp').addEventListener('click', () => help.close());
document.querySelector('#gotIt').addEventListener('click', () => help.close());
updateCost();
