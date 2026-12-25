"use client";

import React, { useMemo, useState } from "react";
import { AlertTriangle } from "lucide-react";
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { buildForecast, getScenarioLabel, type ForecastScenario } from "@/lib/forecast";
import type { BasketWeightsData, CountryConfig, PriceHistoryData } from "@/lib/types";

interface Props {
  country: CountryConfig;
  weights: BasketWeightsData;
  history: PriceHistoryData;
  region: string;
  regionLabel: string;
  isDark: boolean;
}

function fmtSom(val: number): string {
  return new Intl.NumberFormat("ru-RU", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(val);
}

function fmtPct(val: number): string {
  const sign = val > 0 ? "+" : "";
  return `${sign}${val.toFixed(2)}%`;
}

export default function ForecastSection({
  country,
  weights,
  history,
  region,
  regionLabel,
  isDark,
}: Props) {
  const [scenario, setScenario] = useState<ForecastScenario>("baseline");
  const [horizon, setHorizon] = useState<6 | 12>(12);

  const forecast = useMemo(
    () => buildForecast(country, weights, history, region, horizon, scenario),
    [country, weights, history, region, horizon, scenario]
  );

  const axisColor = isDark ? "#9CA3AF" : "#57534E";
  const gridColor = isDark ? "#262C36" : "#E5E2DC";
  const tooltipBg = isDark ? "#151A22" : "#FFFFFF";
  const tooltipBorder = isDark ? "#334155" : "#D6D3CD";
  const tooltipText = isDark ? "#F3F4F6" : "#111827";
  const actualColor = isDark ? "#60A5FA" : "#1E3A5F";

  const scenarioColor =
    scenario === "optimistic"
      ? isDark
        ? "#2DD4BF"
        : "#0F766E"
      : scenario === "pessimistic"
      ? isDark
        ? "#E04347"
        : "#C41E22"
      : isDark
      ? "#E04347"
      : "#C41E22";

  return (
    <section className="border border-[#E5E2DC] bg-white p-6 dark:border-[#262C36] dark:bg-[#151A22]">
      <div className="mb-5 flex flex-col gap-4 border-b border-[#E5E2DC] pb-4 lg:flex-row lg:items-end lg:justify-between dark:border-[#262C36]">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#1E3A5F] dark:text-[#60A5FA]">
            Сценарное моделирование · {regionLabel}
          </p>
          <h2 className="mt-1 font-serif text-xl font-semibold text-[#111827] dark:text-[#F9FAFB]">
            Прогноз стоимости корзины на <span className="tabular-nums">{horizon}</span> мес.
          </h2>
          <p className="mt-0.5 text-xs text-[#57534E] dark:text-[#9CA3AF]">
            Линейная регрессия (36 мес.) + исторические сезонные коэффициенты Нацстаткома КР
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Переключатель горизонта 6 / 12 мес */}
          <div className="inline-flex rounded-full border border-[#E5E2DC] bg-[#FAF9F7] p-0.5 dark:border-[#262C36] dark:bg-[#0E1116]">
            {([6, 12] as (6 | 12)[]).map((h) => (
              <button
                key={h}
                type="button"
                onClick={() => setHorizon(h)}
                className={`rounded-full px-3 py-1 text-xs font-semibold tabular-nums transition ${
                  horizon === h
                    ? "bg-white text-[#111827] shadow-sm dark:bg-[#151A22] dark:text-[#F9FAFB]"
                    : "text-[#57534E] hover:text-[#111827] dark:text-[#9CA3AF]"
                }`}
              >
                {h} мес
              </button>
            ))}
          </div>

          {/* Переключатель сценариев */}
          <div className="inline-flex rounded-full border border-[#E5E2DC] bg-[#FAF9F7] p-0.5 dark:border-[#262C36] dark:bg-[#0E1116]">
            {(["optimistic", "baseline", "pessimistic"] as ForecastScenario[]).map((sc) => (
              <button
                key={sc}
                type="button"
                onClick={() => setScenario(sc)}
                className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                  scenario === sc
                    ? sc === "optimistic"
                      ? "bg-[#0F766E] text-white"
                      : sc === "pessimistic"
                      ? "bg-[#C41E22] text-white"
                      : "bg-[#1E3A5F] text-white dark:bg-[#60A5FA] dark:text-[#0E1116]"
                    : "text-[#57534E] hover:text-[#111827] dark:text-[#9CA3AF]"
                }`}
              >
                {getScenarioLabel(sc)}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Сводные метрики прогноза */}
      <div className="mb-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="border-l-2 border-l-[#1E3A5F] pl-4 dark:border-l-[#60A5FA]">
          <div className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#57534E] dark:text-[#9CA3AF]">
            Прогноз через {horizon} мес ({getScenarioLabel(scenario)})
          </div>
          <div className="mt-1 font-serif text-2xl font-semibold text-[#111827] tabular-nums dark:text-[#F9FAFB]">
            {fmtSom(forecast.endForecastCost)} сом
          </div>
        </div>
        <div
          className="border-l-2 pl-4"
          style={{ borderLeftColor: scenarioColor }}
        >
          <div className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#57534E] dark:text-[#9CA3AF]">
            Ожидаемое изменение
          </div>
          <div
            className="mt-1 font-serif text-2xl font-semibold tabular-nums"
            style={{ color: scenarioColor }}
          >
            {fmtPct(forecast.projectedChangePercent)}
          </div>
        </div>
        <div className="border-l-2 border-l-[#E5E2DC] pl-4 dark:border-l-[#262C36]">
          <div className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#57534E] dark:text-[#9CA3AF]">
            Годовой тренд / R² модели
          </div>
          <div className="mt-1 font-serif text-2xl font-semibold text-[#111827] tabular-nums dark:text-[#F9FAFB]">
            {fmtPct(forecast.annualizedTrendPercent)}{" "}
            <span className="font-sans text-xs font-medium text-[#57534E] dark:text-[#9CA3AF]">
              (R²={forecast.rSquared.toFixed(2)})
            </span>
          </div>
        </div>
      </div>

      {/* График: факт (сплошная) + прогноз (пунктир) + доверительный интервал */}
      <div className="h-[320px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart
            data={forecast.points}
            margin={{ top: 10, right: 16, left: 4, bottom: 5 }}
          >
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={gridColor} />
            <XAxis
              dataKey="label"
              tick={{ fill: axisColor, fontSize: 11 }}
              tickLine={false}
              axisLine={{ stroke: gridColor }}
              minTickGap={22}
            />
            <YAxis
              tick={{ fill: axisColor, fontSize: 11 }}
              tickLine={false}
              axisLine={false}
              domain={["auto", "auto"]}
              tickFormatter={(v) => `${Math.round(v)}`}
            />
            <Tooltip
              contentStyle={{
                backgroundColor: tooltipBg,
                borderColor: tooltipBorder,
                borderRadius: "6px",
                color: tooltipText,
                fontSize: "12px",
                boxShadow: "0 8px 20px -4px rgba(17, 24, 39, 0.12)",
              }}
              formatter={(value: unknown, name: string) => {
                if (name === "confidenceBand" && Array.isArray(value)) {
                  return [
                    `${fmtSom(Number(value[0]))} – ${fmtSom(Number(value[1]))} сом`,
                    "Доверительный интервал (90%)",
                  ];
                }
                if (typeof value === "number") {
                  if (name === "actualCost") return [`${fmtSom(value)} сом`, "Факт"];
                  if (name === "forecastCost") return [`${fmtSom(value)} сом`, "Прогноз"];
                }
                return [String(value), name];
              }}
            />
            <Area
              type="monotone"
              dataKey="confidenceBand"
              fill={scenarioColor}
              fillOpacity={0.11}
              stroke="none"
              isAnimationActive={false}
              connectNulls
            />
            <Line
              type="monotone"
              dataKey="actualCost"
              stroke={actualColor}
              strokeWidth={2.2}
              dot={false}
              activeDot={{ r: 4, strokeWidth: 0, fill: actualColor }}
              connectNulls={false}
            />
            <Line
              type="monotone"
              dataKey="forecastCost"
              stroke={scenarioColor}
              strokeWidth={2.2}
              strokeDasharray="6 4"
              dot={false}
              activeDot={{ r: 4, strokeWidth: 0, fill: scenarioColor }}
              connectNulls={false}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      {/* Сдержанный редакционный дисклеймер */}
      <div className="mt-4 flex items-start gap-2.5 border-t border-[#E5E2DC] pt-3.5 text-xs text-[#57534E] dark:border-[#262C36] dark:text-[#9CA3AF]">
        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#B45309] dark:text-[#FBBF24]" />
        <span>
          <strong className="font-semibold text-[#111827] dark:text-[#F3F4F6]">Примечание:</strong>{" "}
          прогноз носит исключительно оценочный характер, рассчитан статистической моделью
          (линейный тренд + историческая сезонность) и не учитывает будущие макроэкономические
          шоки, колебания курса валют, тарифов или госрегулирования.
        </span>
      </div>
    </section>
  );
}
