import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const styles = readFileSync(path.join(root, 'site/styles.css'), 'utf8');
const mutedSelectors = [
  '.brand small', '.eyebrow', '.subhead', '.weather small', '.map-label span', '.map-legend', '.north-arrow',
  '.map-footer', '.step', '.section-label>span', '.route-option small', '.range-labels', '.setting-row small',
  '.budget-card', '.budget-card small', '.reset-button', '.tip p', '.close-results', '.metric-grid article span',
  '.metric-grid article small', '.score-banner>div', '.score-banner small', '.goal-card-title', '.goal-targets span',
  '.section-hint', '.stop-summary', '.route-select small', '.route-toggle', 'dialog p:not(.eyebrow)', 'footer',
];
assert.ok(styles.includes(`${mutedSelectors.join(',')}{color:#596359}`), 'small interface text uses the contrast-safe muted color');
for (const declaration of [
  '.river span{color:#28545b}',
  '.goal-checks li{color:#815243}.goal-checks li.passed,.route-toggle[aria-pressed="true"]{color:#3f704c}',
  '.route-svg polyline,.route-svg .transit-line.cross{stroke:#bd5634}',
]) assert.ok(styles.includes(declaration), `Missing contrast color rule: ${declaration}`);

const linearChannel = value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
const luminance = hex => {
  const [r, g, b] = [1, 3, 5].map(index => linearChannel(parseInt(hex.slice(index, index + 2), 16) / 255));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (foreground, background) => {
  const a = luminance(foreground);
  const b = luminance(background);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
};
const requireContrast = (label, foreground, backgrounds, minimum) => {
  for (const background of backgrounds) {
    assert.ok(contrast(foreground, background) >= minimum, `${label} contrast is too low on ${background}`);
  }
};
requireContrast('Muted interface text', '#596359', ['#faf9f5','#f4f2eb','#fffefa','#f7f7f0','#f8faf4','#f7f8f1','#e8f0e2','#e9eee4'], 4.5);
requireContrast('Waterway label', '#28545b', ['#a7c9ce'], 4.5);
requireContrast('Failed goal text', '#815243', ['#e9eee4'], 4.5);
requireContrast('Passed goal text', '#3f704c', ['#e9eee4','#e8f0e2'], 4.5);
requireContrast('Route lines', '#bd5634', ['#e8eee3'], 3);
requireContrast('Unserved demand marker', '#c56f48', ['#e8eee3'], 3);
requireContrast('Served demand marker', '#3e7853', ['#e8eee3'], 3);
requireContrast('Primary button text', '#c8ed76', ['#275f4b'], 4.5);

console.log('Contrast audit passed (8 text, state, and map color combinations).');
