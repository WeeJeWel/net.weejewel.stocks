import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';

const hook = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === 'homey') {
      return nextResolve('data:text/javascript,export default { App: class {} };', context);
    }
    return nextResolve(specifier, context);
  },
});
const { default: StocksApp } = await import('../lib/StocksApp.mjs');
hook.deregister();

test('a Saturday request includes the last London session', async (t) => {
  const saturday = new Date('2026-12-05T17:22:00Z');
  const fridayClose = new Date('2026-12-04T16:30:00Z');
  const fridayOpen = new Date('2026-12-04T08:00:00Z');
  t.mock.timers.enable({ apis: ['Date'], now: saturday.getTime() });

  const app = new StocksApp();
  app.yahooFinance = {
    async quote(symbol, { fields }) {
      assert.equal(symbol, 'VUSD.L');
      assert.ok(fields.includes('regularMarketTime'));
      return { symbol, regularMarketTime: fridayClose, currency: 'USD' };
    },
    async chart(symbol, { period1, period2, interval }) {
      assert.equal(symbol, 'VUSD.L');
      assert.equal(interval, '5m');
      assert.ok(period1 < fridayOpen);
      assert.equal(period2.getTime(), saturday.getTime());
      return {
        quotes: [
          { date: fridayOpen, close: 140.5 },
          { date: new Date('2026-12-04T12:00:00Z'), close: null },
          { date: fridayClose, close: 138.95 },
        ],
      };
    },
  };
  const stock = await app.getSymbolData({ symbol: 'VUSD.L' });
  assert.deepEqual(stock.quotes, [
    { t: fridayOpen.getTime(), v: 140.5 },
    { t: fridayClose.getTime(), v: 138.95 },
  ]);
});

test('missing quote time keeps the last 24 hour window', async (t) => {
  const now = new Date('2026-12-05T17:22:00Z');
  t.mock.timers.enable({ apis: ['Date'], now: now.getTime() });
  const app = new StocksApp();
  app.yahooFinance = {
    quote: async () => ({ regularMarketPrice: 139 }),
    async chart(_symbol, { period1, period2 }) {
      assert.equal(period1.toISOString(), '2026-12-04T17:22:00.000Z');
      assert.equal(period2.getTime(), now.getTime());
      return { quotes: [] };
    },
  };
  const stock = await app.getSymbolData({ symbol: 'VUSD.L' });
  assert.equal(stock.price, 139);
  assert.deepEqual(stock.quotes, []);
});
