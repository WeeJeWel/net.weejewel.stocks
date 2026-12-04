const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '../widgets/large/public/index.html'), 'utf8');
const script = html.match(/<script type="text\/javascript">([\s\S]*?)<\/script>/)[1];

test('the same stock chart tracks the current percentage color across refreshes', async () => {
  const changes = [2, -3, 0];
  const frames = [];
  let chart;
  let chartCount = 0;
  let refresh;
  const badge = { style: {}, dataset: {} };
  const ctx = {
    createLinearGradient() {
      const stops = [];
      return { stops, addColorStop: (offset, color) => stops.push([offset, color]) };
    },
  };
  const stock = {
    querySelector(selector) {
      if (selector === '.stock-price-change') return badge;
      if (selector === '.stock-chart > canvas') return { getContext: () => ctx };
      return {};
    },
  };
  const context = vm.createContext({
    Chart: class {
      static getChart() { return chart; }

      constructor(_ctx, { data }) {
        this.ctx = _ctx;
        this.data = data;
        chart = this;
        chartCount++;
      }

      update() {
        const { borderColor, backgroundColor } = this.data.datasets[0];
        const chartContext = { chart: this };
        frames.push({
          badge: badge.style.backgroundColor
            || ({ positive: 'rgb(52,199,89)', negative: 'rgb(255,59,48)' })[badge.dataset.change],
          text: badge.textContent,
          stroke: typeof borderColor === 'function' ? borderColor(chartContext) : borderColor,
          stops: (typeof backgroundColor === 'function' ? backgroundColor(chartContext) : backgroundColor).stops,
        });
      }
    },
    Homey: {
      api: async () => ({
        symbol: 'TEST', name: 'Test stock', currency: 'USD', price: 99,
        change: changes.shift(), quotes: [{ t: 1, v: 99 }],
      }),
    },
    setTimeout(fn) { refresh = fn; },
  });
  vm.runInContext(script, context);

  await context.updateSymbol(stock, 'TEST');
  await refresh();
  await new Promise(setImmediate);
  await refresh();
  await new Promise(setImmediate);

  assert.equal(chartCount, 1);
  assert.deepEqual(frames.map(frame => frame.text), ['+2.00%', '-3.00%', '0.00%']);
  for (const [index, color] of ['52,199,89', '255,59,48', '52,199,89'].entries()) {
    assert.equal(frames[index].badge, `rgb(${color})`);
    assert.equal(frames[index].stroke, frames[index].badge);
    const stops = frames[index].stops.map(([offset, rgba]) => [offset, rgba.replace(',0.0)', ',0)')]);
    assert.deepEqual(stops, [[0, `rgba(${color},0.5)`], [1, `rgba(${color},0)`]]);
  }
});
