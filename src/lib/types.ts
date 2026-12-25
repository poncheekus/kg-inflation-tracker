export interface BasketWeightItem {
  id: string;
  name: string;
  monthly_norm: number;
  unit: string;
}

export interface BasketWeightsData {
  metadata: {
    source: string;
    description: string;
    period: string;
  };
  items: BasketWeightItem[];
}

export interface DailyPriceRecord {
  product: string;
  product_kg: string | null;
  product_en: string | null;
  unit: string;
  date: string;
  price_kgs: number | null;
  prev_month_avg_kgs: number | null;
  current_month_avg_kgs: number | null;
  prices_by_region: Record<string, number>;
  source_file: string;
  source_url: string | null;
}

export interface DailyPricesData {
  updated_at: string;
  source_last_modified: string | null;
  source: string;
  source_file: string;
  sheet: string;
  latest_date: string;
  dates: string[];
  average_columns: string[];
  regions: string[];
  total_records: number;
  prices: DailyPriceRecord[];
}

export interface PriceHistoryData {
  updated_at: string;
  source: string;
  source_file: string;
  period_count: number;
  periods: string[];
  latest_period: string;
  regions: string[];
  products: string[];
  /** data[YYYY-MM][productName][regionName] = price */
  data: Record<string, Record<string, Record<string, number>>>;
}

export interface ProductMapping {
  basketItemId: string;
  /** Имя товара в файле kg_price_history.json (где ё нормализовано в е) */
  historyProductName: string;
  /** Отображаемое имя товара */
  displayName: string;
  /** Делитель цены для приведения к единице нормы (напр. 10 для яиц, т.к. цена за 10 шт) */
  priceDivisor: number;
  /** Единица измерения цены в исходном файле */
  sourcePriceUnit: string;
}

export interface CountryConfig {
  code: string;
  name: string;
  currency: string;
  currencySymbol: string;
  flag: string;
  active: boolean;
  sourceName: string;
  sourceUrl: string;
  defaultRegion: string;
  productMappings: ProductMapping[];
}

export interface BasketItemResult {
  id: string;
  name: string;
  monthlyNorm: number;
  unit: string;
  observed: boolean;
  sourceProductName: string | null;
  sourcePriceUnit: string | null;
  baseUnitPrice: number | null;
  currentUnitPrice: number | null;
  baseCost: number | null;
  currentCost: number | null;
  diffCost: number | null;
  changePercent: number | null;
}

export interface LaspeyresResult {
  basePeriod: string;
  currentPeriod: string;
  region: string;
  baseBasketCost: number;
  currentBasketCost: number;
  diffBasketCost: number;
  inflationPercent: number;
  observedCategories: number;
  totalCategories: number;
  items: BasketItemResult[];
  topGainer: BasketItemResult | null;
  topDecliner: BasketItemResult | null;
}

export interface TimeSeriesPoint {
  period: string;
  label: string;
  basketCost: number;
  inflationFromBase: number;
  indexValue: number;
}

export interface YearlyComparisonPoint {
  year: string;
  avgBasketCost: number;
  yoyInflation: number | null;
  monthsCount: number;
}

export interface PeriodOption {
  value: string;
  label: string;
  shortLabel: string;
}
