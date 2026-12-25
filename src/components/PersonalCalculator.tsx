"use client";

import React, { useMemo, useState } from "react";
import { RotateCcw } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { LaspeyresResult } from "@/lib/types";

interface Props {
  result: LaspeyresResult;
  regionLabel: string;
  isDark: boolean;
}

interface CustomOverrides {
  norms: Record<string, string>;
  prices: Record<string, string>;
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

function parseInput(str: string | undefined, fallback: number): number {
  if (str === undefined || str.trim() === "") return fallback;
  const n = Number(str.replace(",", "."));
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

export default function PersonalCalculator({ result, regionLabel, isDark }: Props) {
  const [overrides, setOverrides] = useState<CustomOverrides>({ norms: {}, prices: {} });

  const hasChanges =
    Object.keys(overrides.norms).length > 0 || Object.keys(overrides.prices).length > 0;

  const personal = useMemo(() => {
    let baseTotal = 0;
    let currentTotal = 0;

    const rows = result.items.map((item) => {
      if (!item.observed || item.baseUnitPrice === null || item.currentUnitPrice === null) {
        return {
          ...item,
          effectiveNorm: item.monthlyNorm,
          effectiveCurrentPrice: null as number | null,
          personalBaseCost: null as number | null,
          personalCurrentCost: null as number | null,
          personalChangePct: null as number | null,
          isNormModified: false,
          isPriceModified: false,
        };
      }

      const normRaw = overrides.norms[item.id];
      const priceRaw = overrides.prices[item.id];

      const effectiveNorm = parseInput(normRaw, item.monthlyNorm);
      const effectiveCurrentPrice = parseInput(priceRaw, item.currentUnitPrice);

      const personalBaseCost = item.baseUnitPrice * effectiveNorm;
      const personalCurrentCost = effectiveCurrentPrice * effectiveNorm;
      const personalChangePct =
        item.baseUnitPrice > 0
          ? (effectiveCurrentPrice / item.baseUnitPrice) * 100 - 100
          : 0;

      baseTotal += personalBaseCost;
      currentTotal += personalCurrentCost;

      return {
        ...item,
        effectiveNorm,
        effectiveCurrentPrice,
        personalBaseCost,
        personalCurrentCost,
        personalChangePct,
        isNormModified: normRaw !== undefined && normRaw !== String(item.monthlyNorm),
        isPriceModified:
          priceRaw !== undefined && priceRaw !== String(item.currentUnitPrice),
      };
    });

    const inflationPct = baseTotal > 0 ? (currentTotal / baseTotal) * 100 - 100 : 0;
    const diffSom = currentTotal - baseTotal;
    const deltaVsCity = inflationPct - result.inflationPercent;

    return {
      rows,
      baseTotal,
      currentTotal,
      diffSom,
      inflationPct,
      deltaVsCity,
    };
  }, [result, overrides]);

  const compareChartData = [
    {
      label: "Личная корзина",
      inflation: Number(personal.inflationPct.toFixed(2)),
      cost: Number(personal.currentTotal.toFixed(2)),
    },
    {
      label: regionLabel,
      inflation: Number(result.inflationPercent.toFixed(2)),
      cost: Number(result.currentBasketCost.toFixed(2)),
    },
  ];

  const primaryColor = isDark ? "#E04347" : "#C41E22";
  const secondaryColor = isDark ? "#60A5FA" : "#1E3A5F";
  const axisColor = isDark ? "#9CA3AF" : "#57534E";
  const gridColor = isDark ? "#262C36" : "#E5E2DC";
  const tooltipBg = isDark ? "#151A22" : "#FFFFFF";
  const tooltipBorder = isDark ? "#334155" : "#D6D3CD";
  const tooltipText = isDark ? "#F3F4F6" : "#111827";

  const handleNormChange = (id: string, value: string) => {
    setOverrides((prev) => ({
      ...prev,
      norms: { ...prev.norms, [id]: value },
    }));
  };

  const handlePriceChange = (id: string, value: string) => {
    setOverrides((prev) => ({
      ...prev,
      prices: { ...prev.prices, [id]: value },
    }));
  };

  const handleReset = () => {
    setOverrides({ norms: {}, prices: {} });
  };

  return (
    <section className="overflow-hidden border border-[#E5E2DC] bg-white dark:border-[#262C36] dark:bg-[#151A22]">
      <div className="flex flex-col gap-3 border-b border-[#E5E2DC] px-6 py-4 sm:flex-row sm:items-end sm:justify-between dark:border-[#262C36]">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#C41E22] dark:text-[#E04347]">
            Индивидуальный расчёт
          </p>
          <h2 className="mt-1 font-serif text-xl font-semibold text-[#111827] dark:text-[#F9FAFB]">
            Калькулятор личной инфляции
          </h2>
          <p className="mt-0.5 text-xs text-[#57534E] dark:text-[#9CA3AF]">
            Скорректируйте объём потребления или подставьте цены из чека для сравнения со средней по региону ({regionLabel}).
          </p>
        </div>

        <button
          type="button"
          onClick={handleReset}
          disabled={!hasChanges}
          className="inline-flex h-9 items-center gap-1.5 self-start rounded-full border border-[#E5E2DC] bg-[#FAF9F7] px-3.5 text-xs font-semibold text-[#111827] transition hover:border-[#C41E22]/50 hover:text-[#C41E22] disabled:cursor-not-allowed disabled:opacity-40 sm:self-auto dark:border-[#262C36] dark:bg-[#0E1116] dark:text-[#E5E7EB] dark:hover:border-[#E04347]/50"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Сбросить к нормам №111
        </button>
      </div>

      {/* Сравнительная сводка + мини-график */}
      <div className="grid grid-cols-1 gap-6 border-b border-[#E5E2DC] bg-[#FAF9F7]/65 px-6 py-5 lg:grid-cols-12 dark:border-[#262C36] dark:bg-[#0E1116]/50">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 lg:col-span-7">
          <div className="border-t-2 border-t-[#C41E22] pt-3 dark:border-t-[#E04347]">
            <div className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#57534E] dark:text-[#9CA3AF]">
              Ваша инфляция
            </div>
            <div
              className={`mt-1.5 font-serif text-3xl font-semibold tabular-nums ${
                personal.inflationPct > 0
                  ? "text-[#C41E22] dark:text-[#E04347]"
                  : personal.inflationPct < 0
                  ? "text-[#0F766E] dark:text-[#2DD4BF]"
                  : "text-[#111827] dark:text-[#F9FAFB]"
              }`}
            >
              {fmtPct(personal.inflationPct)}
            </div>
            <div className="mt-1 text-xs text-[#57534E] tabular-nums dark:text-[#9CA3AF]">
              {personal.diffSom >= 0 ? "+" : ""}
              {fmtSom(personal.diffSom)} сом к базе
            </div>
          </div>

          <div className="border-t-2 border-t-[#1E3A5F] pt-3 dark:border-t-[#60A5FA]">
            <div className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#57534E] dark:text-[#9CA3AF]">
              Личная корзина
            </div>
            <div className="mt-1.5 font-serif text-3xl font-semibold text-[#111827] tabular-nums dark:text-[#F9FAFB]">
              {fmtSom(personal.currentTotal)}
            </div>
            <div className="mt-1 text-xs text-[#57534E] tabular-nums dark:text-[#9CA3AF]">
              сом · база {fmtSom(personal.baseTotal)} сом
            </div>
          </div>

          <div className="border-t-2 border-t-[#E5E2DC] pt-3 dark:border-t-[#262C36]">
            <div className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#57534E] dark:text-[#9CA3AF]">
              Отклонение от города
            </div>
            <div
              className={`mt-1.5 font-serif text-3xl font-semibold tabular-nums ${
                personal.deltaVsCity > 0.01
                  ? "text-[#C41E22] dark:text-[#E04347]"
                  : personal.deltaVsCity < -0.01
                  ? "text-[#0F766E] dark:text-[#2DD4BF]"
                  : "text-[#111827] dark:text-[#F9FAFB]"
              }`}
            >
              {personal.deltaVsCity > 0 ? "+" : ""}
              {personal.deltaVsCity.toFixed(2)}{" "}
              <span className="font-sans text-xs font-medium text-[#57534E] dark:text-[#9CA3AF]">
                п.п.
              </span>
            </div>
            <div className="mt-1 text-xs text-[#57534E] tabular-nums dark:text-[#9CA3AF]">
              Средняя по городу: {fmtPct(result.inflationPercent)}
            </div>
          </div>
        </div>

        <div className="h-32 border border-[#E5E2DC] bg-white p-3 lg:col-span-5 dark:border-[#262C36] dark:bg-[#151A22]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={compareChartData}
              layout="vertical"
              margin={{ top: 4, right: 20, left: 10, bottom: 4 }}
            >
              <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke={gridColor} />
              <XAxis
                type="number"
                tick={{ fill: axisColor, fontSize: 11 }}
                tickFormatter={(v) => `${v}%`}
                axisLine={{ stroke: gridColor }}
                tickLine={false}
              />
              <YAxis
                type="category"
                dataKey="label"
                width={118}
                tick={{ fill: axisColor, fontSize: 11 }}
                tickLine={false}
                axisLine={false}
              />
              <ReferenceLine x={0} stroke={axisColor} />
              <Tooltip
                contentStyle={{
                  backgroundColor: tooltipBg,
                  borderColor: tooltipBorder,
                  borderRadius: "6px",
                  color: tooltipText,
                  fontSize: "12px",
                  boxShadow: "0 8px 20px -4px rgba(17, 24, 39, 0.12)",
                }}
                formatter={(value: number) => [fmtPct(value), "Инфляция"]}
              />
              <Bar dataKey="inflation" radius={[0, 2, 2, 0]} barSize={18}>
                <Cell fill={primaryColor} />
                <Cell fill={secondaryColor} />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Интерактивная таблица */}
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-[#E5E2DC] text-[11px] font-semibold uppercase tracking-[0.06em] text-[#57534E] dark:border-[#262C36] dark:text-[#9CA3AF]">
            <tr>
              <th className="px-6 py-3">Товар / категория</th>
              <th className="px-4 py-3 text-right">Ваш объём / мес</th>
              <th className="px-4 py-3 text-right">Цена базы</th>
              <th className="px-4 py-3 text-right">Цена из чека (сом)</th>
              <th className="px-4 py-3 text-right">Вклад в корзину</th>
              <th className="px-6 py-3 text-right">Изменение</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E5E2DC] dark:divide-[#262C36]">
            {personal.rows.map((row) => (
              <tr
                key={row.id}
                className={`transition hover:bg-[#FAF9F7] dark:hover:bg-[#1C222D] ${
                  !row.observed ? "opacity-55" : ""
                }`}
              >
                <td className="px-6 py-3">
                  <div className="font-medium text-[#111827] dark:text-[#F3F4F6]">{row.name}</div>
                  <div className="text-xs text-[#57534E] dark:text-[#9CA3AF]">
                    {row.observed && row.sourceProductName
                      ? row.sourceProductName
                      : "нет данных в источнике"}
                  </div>
                </td>
                <td className="px-4 py-3 text-right">
                  {row.observed ? (
                    <div className="inline-flex items-center gap-1.5">
                      <input
                        type="number"
                        min="0"
                        step="0.1"
                        value={overrides.norms[row.id] ?? String(row.monthlyNorm)}
                        onChange={(e) => handleNormChange(row.id, e.target.value)}
                        aria-label={`Объём потребления: ${row.name}`}
                        className={`w-20 rounded-md border px-2 py-1 text-right text-sm tabular-nums outline-none transition focus:border-[#1E3A5F] focus:ring-2 focus:ring-[#1E3A5F]/15 dark:bg-[#0E1116] dark:text-[#F3F4F6] dark:focus:border-[#60A5FA] ${
                          row.isNormModified
                            ? "border-[#C41E22] bg-[#C41E22]/5 dark:border-[#E04347] dark:bg-[#E04347]/10"
                            : "border-[#E5E2DC] bg-white dark:border-[#262C36]"
                        }`}
                      />
                      <span className="w-7 text-left text-xs text-[#57534E] dark:text-[#9CA3AF]">
                        {row.unit}
                      </span>
                    </div>
                  ) : (
                    <span className="text-xs tabular-nums text-[#57534E]">
                      {row.monthlyNorm} {row.unit}
                    </span>
                  )}
                </td>
                <td className="px-4 py-3 text-right tabular-nums text-[#57534E] dark:text-[#9CA3AF]">
                  {row.baseUnitPrice !== null ? `${fmtSom(row.baseUnitPrice)} сом` : "—"}
                </td>
                <td className="px-4 py-3 text-right">
                  {row.observed && row.currentUnitPrice !== null ? (
                    <input
                      type="number"
                      min="0"
                      step="0.5"
                      value={overrides.prices[row.id] ?? String(row.currentUnitPrice)}
                      onChange={(e) => handlePriceChange(row.id, e.target.value)}
                      aria-label={`Цена из чека: ${row.name}`}
                      className={`w-24 rounded-md border px-2 py-1 text-right text-sm tabular-nums outline-none transition focus:border-[#1E3A5F] focus:ring-2 focus:ring-[#1E3A5F]/15 dark:bg-[#0E1116] dark:text-[#F3F4F6] dark:focus:border-[#60A5FA] ${
                        row.isPriceModified
                          ? "border-[#C41E22] bg-[#C41E22]/5 dark:border-[#E04347] dark:bg-[#E04347]/10"
                          : "border-[#E5E2DC] bg-white dark:border-[#262C36]"
                      }`}
                    />
                  ) : (
                    <span className="text-[#57534E]">—</span>
                  )}
                </td>
                <td className="px-4 py-3 text-right tabular-nums font-medium text-[#111827] dark:text-[#F3F4F6]">
                  {row.personalCurrentCost !== null ? `${fmtSom(row.personalCurrentCost)} сом` : "—"}
                </td>
                <td className="px-6 py-3 text-right tabular-nums">
                  {row.observed && row.personalChangePct !== null ? (
                    <span
                      className={`inline-flex rounded-sm px-2 py-0.5 text-xs font-semibold ${
                        row.personalChangePct > 0
                          ? "bg-[#C41E22]/10 text-[#C41E22] dark:bg-[#E04347]/15 dark:text-[#E04347]"
                          : row.personalChangePct < 0
                          ? "bg-[#0F766E]/10 text-[#0F766E] dark:bg-[#2DD4BF]/15 dark:text-[#2DD4BF]"
                          : "bg-[#FAF9F7] text-[#57534E] dark:bg-[#0E1116] dark:text-[#9CA3AF]"
                      }`}
                    >
                      {fmtPct(row.personalChangePct)}
                    </span>
                  ) : (
                    <span className="text-xs text-[#57534E] dark:text-[#9CA3AF]">
                      нет данных в источнике
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
