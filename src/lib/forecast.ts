import { formatPeriodLabel, getPriceForRegion } from "./laspeyres";
import type { BasketWeightsData, CountryConfig, PriceHistoryData } from "./types";

export type ForecastScenario = "optimistic" | "baseline" | "pessimistic";

export interface ForecastPoint {
  period: string;
  label: string;
  /** Фактическая стоимость корзины (для исторической части) */
  actualCost: number | null;
  /** Прогнозная стоимость корзины (пунктир) */
  forecastCost: number | null;
  /** Нижняя граница доверительного интервала */
  lowerBound: number | null;
  /** Верхняя граница доверительного интервала */
  upperBound: number | null;
  /** Вспомогательное поле для полосы интервала в Recharts [lower, upper] */
  confidenceBand: [number, number] | null;
  isForecast: boolean;
}

export interface ForecastResult {
  points: ForecastPoint[];
  horizonMonths: number;
  scenario: ForecastScenario;
  lastActualCost: number;
  endForecastCost: number;
  projectedChangePercent: number;
  annualizedTrendPercent: number;
  rSquared: number;
  monthlyResidualStd: number;
}

const SCENARIO_MULTIPLIERS: Record<ForecastScenario, { slopeFactor: number; bandShift: number; label: string }> = {
  optimistic: { slopeFactor: 0.55, bandShift: -0.6, label: "Оптимистичный" },
  baseline: { slopeFactor: 1.0, bandShift: 0.0, label: "Базовый" },
  pessimistic: { slopeFactor: 1.5, bandShift: 0.65, label: "Пессимистичный" },
};

export function getScenarioLabel(scenario: ForecastScenario): string {
  return SCENARIO_MULTIPLIERS[scenario].label;
}

function addMonths(period: string, count: number): string {
  const [yStr, mStr] = period.split("-");
  const date = new Date(Number(yStr), Number(mStr) - 1 + count, 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Прогноз стоимости продовольственной корзины на horizonMonths (6–12 мес.)
 * по реальному историческому ряду из data/kg_price_history.json:
 *   1) Линейная регрессия (МНК) по последним 36 месяцам (или всем доступным)
 *   2) Мультипликативные сезонные коэффициенты по номеру месяца (1–12)
 *   3) Доверительный интервал на основе стандартной ошибки остатков * sqrt(1 + h/12)
 */
export function buildForecast(
  country: CountryConfig,
  weights: BasketWeightsData,
  history: PriceHistoryData,
  region: string,
  horizonMonths: number,
  scenario: ForecastScenario
): ForecastResult {
  const mappingById = new Map(country.productMappings.map((m) => [m.basketItemId, m]));

  // Собираем полную историю стоимости наблюдаемой корзины для выбранного города
  const rawSeries: { period: string; month: number; cost: number }[] = [];
  for (const period of history.periods) {
    let total = 0;
    let observed = 0;
    for (const w of weights.items) {
      const m = mappingById.get(w.id);
      if (!m) continue;
      const raw = getPriceForRegion(history, period, m.historyProductName, region);
      if (raw === null) continue;
      total += (raw / m.priceDivisor) * w.monthly_norm;
      observed += 1;
    }
    if (observed >= 5 && total > 0) {
      const month = Number(period.split("-")[1]);
      rawSeries.push({ period, month, cost: total });
    }
  }

  if (rawSeries.length < 6) {
    return {
      points: [],
      horizonMonths,
      scenario,
      lastActualCost: 0,
      endForecastCost: 0,
      projectedChangePercent: 0,
      annualizedTrendPercent: 0,
      rSquared: 0,
      monthlyResidualStd: 0,
    };
  }

  // Используем окно последних 36 месяцев для актуального тренда (сезонность — по всем)
  const windowSize = Math.min(36, rawSeries.length);
  const fitSeries = rawSeries.slice(-windowSize);
  const n = fitSeries.length;

  // Линейная регрессия y = a + b * t (t = 0..n-1)
  let sumT = 0;
  let sumY = 0;
  let sumTT = 0;
  let sumTY = 0;
  for (let t = 0; t < n; t++) {
    const y = fitSeries[t].cost;
    sumT += t;
    sumY += y;
    sumTT += t * t;
    sumTY += t * y;
  }
  const denom = n * sumTT - sumT * sumT;
  const slopeRaw = denom !== 0 ? (n * sumTY - sumT * sumY) / denom : 0;
  const intercept = (sumY - slopeRaw * sumT) / n;

  // R² и стандартное отклонение остатков
  const meanY = sumY / n;
  let ssTot = 0;
  let ssRes = 0;
  const monthRatios = new Map<number, number[]>();

  for (let t = 0; t < n; t++) {
    const fitted = intercept + slopeRaw * t;
    const actual = fitSeries[t].cost;
    ssTot += (actual - meanY) ** 2;
    ssRes += (actual - fitted) ** 2;
    if (fitted > 0) {
      const arr = monthRatios.get(fitSeries[t].month) ?? [];
      arr.push(actual / fitted);
      monthRatios.set(fitSeries[t].month, arr);
    }
  }

  const rSquared = ssTot > 0 ? Math.max(0, Math.min(1, 1 - ssRes / ssTot)) : 0;
  const residualStd = n > 2 ? Math.sqrt(ssRes / (n - 2)) : 0;

  // Нормируем сезонные индексы (среднее = 1.0)
  const seasonalIndex = new Map<number, number>();
  let ratioSum = 0;
  for (let m = 1; m <= 12; m++) {
    const arr = monthRatios.get(m);
    const avg = arr && arr.length > 0 ? arr.reduce((s, v) => s + v, 0) / arr.length : 1;
    seasonalIndex.set(m, avg);
    ratioSum += avg;
  }
  const normFactor = ratioSum / 12;
  for (let m = 1; m <= 12; m++) {
    seasonalIndex.set(m, (seasonalIndex.get(m) ?? 1) / (normFactor || 1));
  }

  // Якорим прогноз к последней фактической точке, чтобы не было «ступеньки» на графике
  const lastActual = rawSeries[rawSeries.length - 1];
  const cfg = SCENARIO_MULTIPLIERS[scenario];
  const adjustedSlope = slopeRaw * cfg.slopeFactor;
  const lastSeasonal = seasonalIndex.get(lastActual.month) ?? 1;

  // Показываем последние 18 фактических месяцев + горизонт прогноза
  const historyDisplay = rawSeries.slice(-18);
  const points: ForecastPoint[] = historyDisplay.map((pt, idx) => {
    const isLast = idx === historyDisplay.length - 1;
    return {
      period: pt.period,
      label: formatPeriodLabel(pt.period, true),
      actualCost: round2(pt.cost),
      forecastCost: isLast ? round2(pt.cost) : null,
      lowerBound: isLast ? round2(pt.cost) : null,
      upperBound: isLast ? round2(pt.cost) : null,
      confidenceBand: isLast ? [round2(pt.cost), round2(pt.cost)] : null,
      isForecast: false,
    };
  });

  let endForecastCost = lastActual.cost;
  for (let h = 1; h <= horizonMonths; h++) {
    const fPeriod = addMonths(lastActual.period, h);
    const fMonth = Number(fPeriod.split("-")[1]);
    const seasonal = seasonalIndex.get(fMonth) ?? 1;

    // Базовый прирост от последней фактической точки с учётом сезонности
    const trendValue = lastActual.cost + adjustedSlope * h;
    const seasonalRatio = lastSeasonal > 0 ? seasonal / lastSeasonal : 1;
    const shifted = trendValue * (0.65 + 0.35 * seasonalRatio);
    const halfBand = 1.64 * residualStd * Math.sqrt(1 + h / 12);
    const center = Math.max(1, shifted + cfg.bandShift * residualStd * 0.45 * Math.sqrt(h));
    const lower = Math.max(1, center - halfBand);
    const upper = center + halfBand;

    endForecastCost = center;
    points.push({
      period: fPeriod,
      label: formatPeriodLabel(fPeriod, true),
      actualCost: null,
      forecastCost: round2(center),
      lowerBound: round2(lower),
      upperBound: round2(upper),
      confidenceBand: [round2(lower), round2(upper)],
      isForecast: true,
    });
  }

  const projectedChangePercent =
    lastActual.cost > 0 ? round2((endForecastCost / lastActual.cost) * 100 - 100) : 0;
  const annualizedTrendPercent =
    lastActual.cost > 0 ? round2(((adjustedSlope * 12) / lastActual.cost) * 100) : 0;

  return {
    points,
    horizonMonths,
    scenario,
    lastActualCost: round2(lastActual.cost),
    endForecastCost: round2(endForecastCost),
    projectedChangePercent,
    annualizedTrendPercent,
    rSquared: round2(rSquared),
    monthlyResidualStd: round2(residualStd),
  };
}
