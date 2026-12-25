import type {
  BasketItemResult,
  BasketWeightsData,
  CountryConfig,
  LaspeyresResult,
  PeriodOption,
  PriceHistoryData,
  TimeSeriesPoint,
  YearlyComparisonPoint,
} from "./types";

const MONTH_NAMES_RU = [
  "Январь",
  "Февраль",
  "Март",
  "Апрель",
  "Май",
  "Июнь",
  "Июль",
  "Август",
  "Сентябрь",
  "Октябрь",
  "Ноябрь",
  "Декабрь",
];

const MONTH_SHORT_RU = [
  "Янв",
  "Фев",
  "Мар",
  "Апр",
  "Май",
  "Июн",
  "Июл",
  "Авг",
  "Сен",
  "Окт",
  "Ноя",
  "Дек",
];

export function formatPeriodLabel(period: string, short = false): string {
  const [year, monthStr] = period.split("-");
  const monthIdx = Number(monthStr) - 1;
  if (!Number.isFinite(monthIdx) || monthIdx < 0 || monthIdx > 11) {
    return period;
  }
  return short ? `${MONTH_SHORT_RU[monthIdx]} ${year}` : `${MONTH_NAMES_RU[monthIdx]} ${year}`;
}

export function buildPeriodOptions(history: PriceHistoryData): PeriodOption[] {
  const latest = history.latest_period;
  const [latestYearStr, latestMonthStr] = latest.split("-");
  const latestYear = Number(latestYearStr);
  const latestMonth = Number(latestMonthStr);

  const candidates: { value: string; label: string }[] = [];

  const prevMonthDate = new Date(latestYear, latestMonth - 2, 1);
  const prevMonthPeriod = `${prevMonthDate.getFullYear()}-${String(prevMonthDate.getMonth() + 1).padStart(2, "0")}`;
  if (history.periods.includes(prevMonthPeriod)) {
    candidates.push({
      value: prevMonthPeriod,
      label: `К прошлому месяцу (${formatPeriodLabel(prevMonthPeriod)})`,
    });
  }

  const yoyPeriod = `${latestYear - 1}-${String(latestMonth).padStart(2, "0")}`;
  if (history.periods.includes(yoyPeriod)) {
    candidates.push({
      value: yoyPeriod,
      label: `Год к году (${formatPeriodLabel(yoyPeriod)})`,
    });
  }

  const decPrevYear = `${latestYear - 1}-12`;
  if (history.periods.includes(decPrevYear) && decPrevYear !== prevMonthPeriod && decPrevYear !== yoyPeriod) {
    candidates.push({
      value: decPrevYear,
      label: `К декабрю ${latestYear - 1}`,
    });
  }

  for (const offset of [2, 3, 5, 10]) {
    const p = `${latestYear - offset}-${String(latestMonth).padStart(2, "0")}`;
    if (history.periods.includes(p)) {
      candidates.push({
        value: p,
        label: `За ${offset} ${offset === 2 || offset === 3 ? "года" : "лет"} (${formatPeriodLabel(p)})`,
      });
    }
  }

  return candidates.map((c) => ({
    ...c,
    shortLabel: formatPeriodLabel(c.value, true),
  }));
}

/**
 * Достаёт цену товара за конкретный месяц и регион.
 * Если для города пропущено наблюдение, возвращает null (без подмены моками).
 */
export function getPriceForRegion(
  history: PriceHistoryData,
  period: string,
  productName: string,
  region: string
): number | null {
  const periodMap = history.data[period];
  if (!periodMap) return null;
  const prodMap = periodMap[productName];
  if (!prodMap) return null;
  const val = prodMap[region];
  return typeof val === "number" && Number.isFinite(val) && val > 0 ? val : null;
}

/**
 * Расчёт индекса потребительских цен по формуле Ласпейреса:
 *   I_L = (Σ p_1 * q_0) / (Σ p_0 * q_0) * 100% - 100%
 *
 * В расчёт включаются только категории с реальными ценами
 * в обоих сравниваемых периодах (без выдуманных значений).
 */
export function calculateLaspeyres(
  country: CountryConfig,
  weights: BasketWeightsData,
  history: PriceHistoryData,
  basePeriod: string,
  currentPeriod: string,
  region: string
): LaspeyresResult {
  const mappingById = new Map(country.productMappings.map((m) => [m.basketItemId, m]));

  const items: BasketItemResult[] = [];
  let baseBasketCost = 0;
  let currentBasketCost = 0;
  let observedCategories = 0;

  for (const w of weights.items) {
    const mapping = mappingById.get(w.id);
    if (!mapping) {
      items.push({
        id: w.id,
        name: w.name,
        monthlyNorm: w.monthly_norm,
        unit: w.unit,
        observed: false,
        sourceProductName: null,
        sourcePriceUnit: null,
        baseUnitPrice: null,
        currentUnitPrice: null,
        baseCost: null,
        currentCost: null,
        diffCost: null,
        changePercent: null,
      });
      continue;
    }

    const rawBase = getPriceForRegion(history, basePeriod, mapping.historyProductName, region);
    const rawCurrent = getPriceForRegion(history, currentPeriod, mapping.historyProductName, region);

    if (rawBase === null || rawCurrent === null) {
      items.push({
        id: w.id,
        name: w.name,
        monthlyNorm: w.monthly_norm,
        unit: w.unit,
        observed: false,
        sourceProductName: mapping.displayName,
        sourcePriceUnit: mapping.sourcePriceUnit,
        baseUnitPrice: rawBase !== null ? round2(rawBase / mapping.priceDivisor) : null,
        currentUnitPrice: rawCurrent !== null ? round2(rawCurrent / mapping.priceDivisor) : null,
        baseCost: null,
        currentCost: null,
        diffCost: null,
        changePercent: null,
      });
      continue;
    }

    const baseUnitPrice = rawBase / mapping.priceDivisor;
    const currentUnitPrice = rawCurrent / mapping.priceDivisor;
    const baseCost = baseUnitPrice * w.monthly_norm;
    const currentCost = currentUnitPrice * w.monthly_norm;
    const diffCost = currentCost - baseCost;
    const changePercent = (currentUnitPrice / baseUnitPrice) * 100 - 100;

    baseBasketCost += baseCost;
    currentBasketCost += currentCost;
    observedCategories += 1;

    items.push({
      id: w.id,
      name: w.name,
      monthlyNorm: w.monthly_norm,
      unit: w.unit,
      observed: true,
      sourceProductName: mapping.displayName,
      sourcePriceUnit: mapping.sourcePriceUnit,
      baseUnitPrice: round2(baseUnitPrice),
      currentUnitPrice: round2(currentUnitPrice),
      baseCost: round2(baseCost),
      currentCost: round2(currentCost),
      diffCost: round2(diffCost),
      changePercent: round2(changePercent),
    });
  }

  const inflationPercent = baseBasketCost > 0 ? (currentBasketCost / baseBasketCost) * 100 - 100 : 0;

  const observedWithChange = items.filter(
    (it): it is BasketItemResult & { changePercent: number } => it.observed && it.changePercent !== null
  );

  const topGainer =
    observedWithChange.length > 0
      ? observedWithChange.reduce((max, cur) => (cur.changePercent > max.changePercent ? cur : max))
      : null;

  const topDecliner =
    observedWithChange.length > 0
      ? observedWithChange.reduce((min, cur) => (cur.changePercent < min.changePercent ? cur : min))
      : null;

  return {
    basePeriod,
    currentPeriod,
    region,
    baseBasketCost: round2(baseBasketCost),
    currentBasketCost: round2(currentBasketCost),
    diffBasketCost: round2(currentBasketCost - baseBasketCost),
    inflationPercent: round2(inflationPercent),
    observedCategories,
    totalCategories: weights.items.length,
    items,
    topGainer,
    topDecliner,
  };
}

/**
 * Временной ряд стоимости корзины и индекса Ласпейреса от basePeriod до currentPeriod.
 */
export function buildTimeSeries(
  country: CountryConfig,
  weights: BasketWeightsData,
  history: PriceHistoryData,
  basePeriod: string,
  currentPeriod: string,
  region: string
): TimeSeriesPoint[] {
  const baseIdx = history.periods.indexOf(basePeriod);
  const currentIdx = history.periods.indexOf(currentPeriod);
  const slice =
    baseIdx !== -1 && currentIdx !== -1 && baseIdx <= currentIdx
      ? history.periods.slice(baseIdx, currentIdx + 1)
      : history.periods;

  const points: TimeSeriesPoint[] = [];

  for (const period of slice) {
    const res = calculateLaspeyres(country, weights, history, basePeriod, period, region);
    if (res.observedCategories === 0 || res.baseBasketCost <= 0) continue;
    points.push({
      period,
      label: formatPeriodLabel(period, true),
      basketCost: res.currentBasketCost,
      inflationFromBase: res.inflationPercent,
      indexValue: round2(100 + res.inflationPercent),
    });
  }

  return points;
}

/**
 * Сравнение среднегодовой стоимости корзины (на основе всех доступных месяцев каждого года).
 */
export function buildYearlyComparison(
  country: CountryConfig,
  weights: BasketWeightsData,
  history: PriceHistoryData,
  region: string
): YearlyComparisonPoint[] {
  const byYear = new Map<string, number[]>();

  for (const period of history.periods) {
    const year = period.slice(0, 4);
    let totalCost = 0;
    let observed = 0;
    for (const w of weights.items) {
      const mapping = country.productMappings.find((m) => m.basketItemId === w.id);
      if (!mapping) continue;
      const raw = getPriceForRegion(history, period, mapping.historyProductName, region);
      if (raw === null) continue;
      totalCost += (raw / mapping.priceDivisor) * w.monthly_norm;
      observed += 1;
    }
    if (observed >= 5) {
      const arr = byYear.get(year) ?? [];
      arr.push(totalCost);
      byYear.set(year, arr);
    }
  }

  const years = Array.from(byYear.keys()).sort();
  const points: YearlyComparisonPoint[] = [];

  for (let i = 0; i < years.length; i++) {
    const year = years[i];
    const costs = byYear.get(year) ?? [];
    const avg = costs.reduce((s, v) => s + v, 0) / costs.length;
    const prevAvg = i > 0 ? points[i - 1].avgBasketCost : null;
    const yoy = prevAvg && prevAvg > 0 ? round2((avg / prevAvg) * 100 - 100) : null;
    points.push({
      year,
      avgBasketCost: round2(avg),
      yoyInflation: yoy,
      monthsCount: costs.length,
    });
  }

  return points;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
