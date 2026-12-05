import Homey from 'homey';
import YahooFinance from 'yahoo-finance2';

export default class StocksApp extends Homey.App {

  async onInit() {
    this.yahooFinance = new YahooFinance({
      suppressNotices: ['yahooSurvey'],
    });

    this.homey.dashboards.getWidget('large').registerSettingAutocompleteListener('symbol1', this.onStocksWidgetAutocomplete);
    this.homey.dashboards.getWidget('large').registerSettingAutocompleteListener('symbol2', this.onStocksWidgetAutocomplete);
    this.homey.dashboards.getWidget('large').registerSettingAutocompleteListener('symbol3', this.onStocksWidgetAutocomplete);
    this.homey.dashboards.getWidget('large').registerSettingAutocompleteListener('symbol4', this.onStocksWidgetAutocomplete);
  }

  async getSymbolData({ symbol }) {
    const quote = await this.yahooFinance.quote(symbol, {
      fields: ['shortName', 'symbol', 'regularMarketPrice', 'regularMarketChangePercent', 'regularMarketTime', 'currency'],
    });

    // A wall-clock day can miss the latest session on weekends and holidays.
    const now = new Date();
    const lastTrade = quote.regularMarketTime?.getTime();
    const chartAnchor = Number.isFinite(lastTrade) ? Math.min(lastTrade, now.getTime()) : now.getTime();
    const chart = await this.yahooFinance.chart(symbol, {
      period1: new Date(chartAnchor - 24 * 60 * 60 * 1000),
      period2: now,
      interval: '5m',
    });

    return {
      symbol: quote.symbol,
      name: quote.shortName,
      price: quote.regularMarketPrice,
      currency: quote.currency,
      change: quote.regularMarketChangePercent,
      quotes: chart.quotes
        .filter(point => Number.isFinite(point.close))
        .map(point => ({
          t: point.date.getTime(),
          v: point.close,
        })),
    };
  }

  onStocksWidgetAutocomplete = async (query) => {
    if (!query) return [{
      isEmpty: true,
      name: '-',
      description: 'Clear Symbol',
    }];

    const results = await this.yahooFinance.search(query);
    return results.quotes
      .filter(quote => {
        if (!quote.symbol) return false;
        if (!quote.shortname) return false;
        return true;
      })
      .map(quote => ({
        symbol: quote.symbol,
        name: quote.shortname,
        description: `${quote.symbol} @ ${quote.exchDisp}`,
      }));
  }

}
