"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Calendar,
  ExternalLink,
  Globe2,
  MapPin,
  Moon,
  Sun,
} from "lucide-react";
import {
  Area,
  AreaChart,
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
import { COUNTRIES, getActiveCountry } from "@/lib/countries";
import DataUploadModal from "@/components/DataUploadModal";
import ForecastSection from "@/components/ForecastSection";
import PersonalCalculator from "@/components/PersonalCalculator";
import {
  buildPeriodOptions,
  buildTimeSeries,
  buildYearlyComparison,
  calculateLaspeyres,
  formatPeriodLabel,
} from "@/lib/laspeyres";
import type {
  BasketWeightsData,
  DailyPricesData,
  PriceHistoryData,
} from "@/lib/types";

interface Props {
  weights: BasketWeightsData;
  latestPrices: DailyPricesData;
  history: PriceHistoryData;
}

type ChartTab = "dynamics" | "yearly" | "categories";

function formatSom(val: number): string {
  return new Intl.NumberFormat("ru-RU", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(val);
}

function formatPct(val: number): string {
  const sign = val > 0 ? "+" : "";
  return `${sign}${val.toFixed(2)}%`;
}

function formatDateRu(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat("ru-RU", {
    day: "2-digit",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

export default function InflationDashboard({ weights, latestPrices, history }: Props) {
  const activeCountry = getActiveCountry();
  const periodOptions = useMemo(() => buildPeriodOptions(history), [history]);

  const defaultBasePeriod = useMemo(() => {
    const yoy = periodOptions.find((o) => o.label.startsWith("Год к году"));
    return yoy?.value ?? periodOptions[0]?.value ?? history.periods[0];
  }, [periodOptions, history.periods]);

  const [selectedRegion, setSelectedRegion] = useState<string>(activeCountry.defaultRegion);
  const [basePeriod, setBasePeriod] = useState<string>(defaultBasePeriod);
  const [activeTab, setActiveTab] = useState<ChartTab>("dynamics");
  const [isDark, setIsDark] = useState<boolean>(false);
  const [countryMenuOpen, setCountryMenuOpen] = useState<boolean>(false);

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
  }, [isDark]);

  const currentPeriod = history.latest_period;

  const regionOptions = useMemo(() => {
    const list = [...history.regions];
    const priority = ["Кыргызская Республика", "г. Бишкек", "г. Ош"];
    list.sort((a, b) => {
      const ia = priority.indexOf(a);
      const ib = priority.indexOf(b);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return a.localeCompare(b, "ru");
    });
    return list;
  }, [history.regions]);

  const regionLabel =
    selectedRegion === "Кыргызская Республика" ? "Среднее по КР" : selectedRegion;

  const result = useMemo(
    () =>
      calculateLaspeyres(
        activeCountry,
        weights,
        history,
        basePeriod,
        currentPeriod,
        selectedRegion
      ),
    [activeCountry, weights, history, basePeriod, currentPeriod, selectedRegion]
  );

  const timeSeries = useMemo(
    () =>
      buildTimeSeries(
        activeCountry,
        weights,
        history,
        basePeriod,
        currentPeriod,
        selectedRegion
      ),
    [activeCountry, weights, history, basePeriod, currentPeriod, selectedRegion]
  );

  const yearlyComparison = useMemo(
    () => buildYearlyComparison(activeCountry, weights, history, selectedRegion),
    [activeCountry, weights, history, selectedRegion]
  );

  const categoryChartData = useMemo(
    () =>
      result.items
        .filter((it) => it.observed && it.changePercent !== null)
        .map((it) => ({
          name: it.name,
          changePercent: it.changePercent ?? 0,
          diffCost: it.diffCost ?? 0,
          baseCost: it.baseCost ?? 0,
          currentCost: it.currentCost ?? 0,
        }))
        .sort((a, b) => b.changePercent - a.changePercent),
    [result.items]
  );

  // Редакционная палитра графиков
  const primaryColor = isDark ? "#E04347" : "#C41E22";
  const secondaryColor = isDark ? "#60A5FA" : "#1E3A5F";
  const calmColor = isDark ? "#2DD4BF" : "#0F766E";
  const axisColor = isDark ? "#9CA3AF" : "#57534E";
  const gridColor = isDark ? "#262C36" : "#E5E2DC";
  const tooltipBg = isDark ? "#151A22" : "#FFFFFF";
  const tooltipBorder = isDark ? "#334155" : "#D6D3CD";
  const tooltipText = isDark ? "#F3F4F6" : "#111827";

  const isInflationUp = result.inflationPercent > 0;
  const isInflationDown = result.inflationPercent < 0;

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF9F7] text-[#111827] dark:bg-[#0E1116] dark:text-[#F3F4F6]">
      {/* Шапка: редакционная полоса с нижней линией 1px */}
      <header className="sticky top-0 z-30 border-b border-[#E5E2DC] bg-[#FAF9F7]/92 backdrop-blur-md dark:border-[#262C36] dark:bg-[#0E1116]/92">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-3.5 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
          {/* Минималистичный логотип с красной планкой в стиле The Economist */}
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <span
                aria-hidden="true"
                className="block h-9 w-1.5 shrink-0 bg-[#C41E22] dark:bg-[#E04347]"
              />
              <div>
                <h1 className="font-serif text-xl font-semibold leading-none tracking-tight text-[#111827] sm:text-[22px] dark:text-[#F9FAFB]">
                  Индекс цен <span className="text-[#C41E22] dark:text-[#E04347]">·</span>{" "}
                  {activeCountry.name}
                </h1>
                <p className="mt-1 text-[11px] font-medium uppercase tracking-[0.08em] text-[#57534E] dark:text-[#9CA3AF]">
                  Индекс Ласпейреса · Мониторинг {activeCountry.sourceName}
                </p>
              </div>
            </div>

            {/* Переключатель темы на мобильных */}
            <button
              type="button"
              onClick={() => setIsDark((v) => !v)}
              aria-label="Переключить тему"
              className="flex h-9 w-9 items-center justify-center rounded-full border border-[#E5E2DC] bg-white text-[#111827] transition hover:border-[#C41E22]/50 hover:text-[#C41E22] dark:border-[#262C36] dark:bg-[#151A22] dark:text-[#E5E7EB] dark:hover:border-[#E04347]/50 dark:hover:text-[#E04347] lg:hidden"
            >
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>

          {/* Аккуратные pill-селекторы */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Селектор страны */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setCountryMenuOpen((o) => !o)}
                className="flex h-9 items-center gap-2 rounded-full border border-[#E5E2DC] bg-white px-3.5 text-xs font-medium text-[#111827] transition hover:border-[#1E3A5F]/40 dark:border-[#262C36] dark:bg-[#151A22] dark:text-[#F3F4F6] dark:hover:border-[#60A5FA]/50"
              >
                <Globe2 className="h-3.5 w-3.5 text-[#C41E22] dark:text-[#E04347]" />
                <span>{activeCountry.name}</span>
                <span className="rounded-full bg-[#FAF9F7] px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[#57534E] ring-1 ring-[#E5E2DC] dark:bg-[#0E1116] dark:text-[#9CA3AF] dark:ring-[#262C36]">
                  {activeCountry.currency}
                </span>
              </button>

              {countryMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-10"
                    onClick={() => setCountryMenuOpen(false)}
                  />
                  <div className="absolute left-0 z-20 mt-2 w-64 rounded-lg border border-[#E5E2DC] bg-white p-1.5 shadow-[0_8px_24px_-4px_rgba(17,24,39,0.08)] dark:border-[#262C36] dark:bg-[#151A22]">
                    {COUNTRIES.map((c) => (
                      <button
                        key={c.code}
                        type="button"
                        disabled={!c.active}
                        onClick={() => setCountryMenuOpen(false)}
                        className={`flex w-full items-center justify-between rounded-md px-3 py-2 text-left text-xs transition ${
                          c.active
                            ? "bg-[#FAF9F7] font-semibold text-[#111827] dark:bg-[#0E1116] dark:text-[#F9FAFB]"
                            : "cursor-not-allowed text-[#9CA3AF] dark:text-[#6B7280]"
                        }`}
                      >
                        <span>
                          {c.name}{" "}
                          <span className="font-normal opacity-70">({c.currency})</span>
                        </span>
                        {c.active ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#0F766E]/10 px-2 py-0.5 text-[10px] font-semibold text-[#0F766E] dark:bg-[#0F766E]/20 dark:text-[#2DD4BF]">
                            <span className="h-1.5 w-1.5 rounded-full bg-[#0F766E] dark:bg-[#2DD4BF]" />
                            Активен
                          </span>
                        ) : (
                          <span className="rounded-full border border-[#E5E2DC] px-2 py-0.5 text-[10px] font-medium text-[#57534E] dark:border-[#262C36] dark:text-[#9CA3AF]">
                            Скоро
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>

            {/* Выбор города */}
            <div className="relative flex items-center">
              <MapPin className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-[#57534E] dark:text-[#9CA3AF]" />
              <select
                value={selectedRegion}
                onChange={(e) => setSelectedRegion(e.target.value)}
                aria-label="Выбор города"
                className="h-9 rounded-full border border-[#E5E2DC] bg-white pl-8 pr-7 text-xs font-medium text-[#111827] outline-none transition hover:border-[#1E3A5F]/40 focus:border-[#1E3A5F] focus:ring-2 focus:ring-[#1E3A5F]/15 dark:border-[#262C36] dark:bg-[#151A22] dark:text-[#F3F4F6] dark:focus:border-[#60A5FA]"
              >
                {regionOptions.map((reg) => (
                  <option key={reg} value={reg}>
                    {reg === "Кыргызская Республика" ? "Среднее по КР" : reg}
                  </option>
                ))}
              </select>
            </div>

            {/* Период сравнения */}
            <div className="relative flex items-center">
              <Calendar className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-[#57534E] dark:text-[#9CA3AF]" />
              <select
                value={basePeriod}
                onChange={(e) => setBasePeriod(e.target.value)}
                aria-label="Период сравнения"
                className="h-9 rounded-full border border-[#E5E2DC] bg-white pl-8 pr-7 text-xs font-medium text-[#111827] outline-none transition hover:border-[#1E3A5F]/40 focus:border-[#1E3A5F] focus:ring-2 focus:ring-[#1E3A5F]/15 dark:border-[#262C36] dark:bg-[#151A22] dark:text-[#F3F4F6] dark:focus:border-[#60A5FA]"
              >
                {periodOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Загрузка официального Excel/CSV (только вне production) */}
            {process.env.NODE_ENV !== "production" && <DataUploadModal />}

            {/* Переключатель темы на десктопе */}
            <button
              type="button"
              onClick={() => setIsDark((v) => !v)}
              aria-label="Переключить тему"
              className="hidden h-9 w-9 items-center justify-center rounded-full border border-[#E5E2DC] bg-white text-[#111827] transition hover:border-[#C41E22]/50 hover:text-[#C41E22] dark:border-[#262C36] dark:bg-[#151A22] dark:text-[#E5E7EB] dark:hover:border-[#E04347]/50 dark:hover:text-[#E04347] lg:flex"
            >
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </header>

      {/* Основной контент */}
      <main className="mx-auto w-full max-w-7xl flex-1 space-y-8 px-4 py-7 sm:px-6">
        {/* Редакционный лид-абзац */}
        <div className="flex flex-col gap-2 border-b border-[#E5E2DC] pb-5 sm:flex-row sm:items-end sm:justify-between dark:border-[#262C36]">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#C41E22] dark:text-[#E04347]">
              Аналитическая сводка · {regionLabel}
            </p>
            <h2 className="mt-1 font-serif text-2xl font-semibold text-[#111827] sm:text-3xl dark:text-[#F9FAFB]">
              Потребительская инфляция:{" "}
              <span className="tabular-nums">{formatPeriodLabel(basePeriod)}</span> —{" "}
              <span className="tabular-nums">{formatPeriodLabel(currentPeriod)}</span>
            </h2>
          </div>
          <p className="text-xs text-[#57534E] tabular-nums dark:text-[#9CA3AF]">
            Учтено {result.observedCategories} из {result.totalCategories} категорий Постановления №111
            {" · "}обновлено {latestPrices.latest_date}
          </p>
        </div>

        {/* KPI-карточки с тонкими верхними акцентными линиями border-t-2 */}
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {/* 1. Инфляция (Ласпейрес) */}
          <div className="border border-[#E5E2DC] border-t-2 border-t-[#C41E22] bg-white p-5 dark:border-[#262C36] dark:border-t-[#E04347] dark:bg-[#151A22]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#57534E] dark:text-[#9CA3AF]">
                Инфляция (Ласпейрес)
              </span>
              <span
                className={`inline-flex items-center rounded-sm px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                  isInflationUp
                    ? "bg-[#C41E22]/10 text-[#C41E22] dark:bg-[#E04347]/15 dark:text-[#E04347]"
                    : isInflationDown
                    ? "bg-[#0F766E]/10 text-[#0F766E] dark:bg-[#2DD4BF]/15 dark:text-[#2DD4BF]"
                    : "bg-[#FAF9F7] text-[#57534E] dark:bg-[#0E1116] dark:text-[#9CA3AF]"
                }`}
              >
                {isInflationUp ? "рост" : isInflationDown ? "снижение" : "без изм."}
              </span>
            </div>
            <div
              className={`mt-3 font-serif text-4xl font-semibold tracking-tight tabular-nums ${
                isInflationUp
                  ? "text-[#C41E22] dark:text-[#E04347]"
                  : isInflationDown
                  ? "text-[#0F766E] dark:text-[#2DD4BF]"
                  : "text-[#111827] dark:text-[#F9FAFB]"
              }`}
            >
              {formatPct(result.inflationPercent)}
            </div>
            <p className="mt-2 text-xs text-[#57534E] tabular-nums dark:text-[#9CA3AF]">
              Индекс: {(100 + result.inflationPercent).toFixed(2)} (база = 100,00)
            </p>
          </div>

          {/* 2. Стоимость корзины */}
          <div className="border border-[#E5E2DC] border-t-2 border-t-[#1E3A5F] bg-white p-5 dark:border-[#262C36] dark:border-t-[#60A5FA] dark:bg-[#151A22]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#57534E] dark:text-[#9CA3AF]">
                Стоимость корзины
              </span>
              <span className="text-[11px] font-medium text-[#57534E] dark:text-[#9CA3AF]">
                сом / мес
              </span>
            </div>
            <div className="mt-3 font-serif text-4xl font-semibold tracking-tight text-[#111827] tabular-nums dark:text-[#F9FAFB]">
              {formatSom(result.currentBasketCost)}
            </div>
            <p
              className={`mt-2 text-xs font-medium tabular-nums ${
                result.diffBasketCost > 0
                  ? "text-[#C41E22] dark:text-[#E04347]"
                  : result.diffBasketCost < 0
                  ? "text-[#0F766E] dark:text-[#2DD4BF]"
                  : "text-[#57534E] dark:text-[#9CA3AF]"
              }`}
            >
              {result.diffBasketCost >= 0 ? "+" : ""}
              {formatSom(result.diffBasketCost)} сом к базе ({formatSom(result.baseBasketCost)} сом)
            </p>
          </div>

          {/* 3. Лидер роста */}
          <div className="border border-[#E5E2DC] border-t-2 border-t-[#C41E22] bg-white p-5 dark:border-[#262C36] dark:border-t-[#E04347] dark:bg-[#151A22]">
            <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#57534E] dark:text-[#9CA3AF]">
              Самый подорожавший
            </span>
            {result.topGainer && result.topGainer.changePercent !== null ? (
              <>
                <div className="mt-3 font-serif text-3xl font-semibold tracking-tight text-[#C41E22] tabular-nums dark:text-[#E04347]">
                  {formatPct(result.topGainer.changePercent)}
                </div>
                <p className="mt-1.5 truncate text-sm font-medium text-[#111827] dark:text-[#F3F4F6]">
                  {result.topGainer.sourceProductName ?? result.topGainer.name}
                </p>
                <p className="mt-0.5 text-xs text-[#57534E] tabular-nums dark:text-[#9CA3AF]">
                  {formatSom(result.topGainer.baseUnitPrice ?? 0)} →{" "}
                  {formatSom(result.topGainer.currentUnitPrice ?? 0)} сом/{result.topGainer.unit}
                </p>
              </>
            ) : (
              <p className="mt-3 text-sm text-[#57534E]">нет данных в источнике</p>
            )}
          </div>

          {/* 4. Лидер снижения */}
          <div className="border border-[#E5E2DC] border-t-2 border-t-[#0F766E] bg-white p-5 dark:border-[#262C36] dark:border-t-[#2DD4BF] dark:bg-[#151A22]">
            <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#57534E] dark:text-[#9CA3AF]">
              Самый подешевевший
            </span>
            {result.topDecliner && result.topDecliner.changePercent !== null ? (
              <>
                <div
                  className={`mt-3 font-serif text-3xl font-semibold tracking-tight tabular-nums ${
                    result.topDecliner.changePercent <= 0
                      ? "text-[#0F766E] dark:text-[#2DD4BF]"
                      : "text-[#B45309] dark:text-[#FBBF24]"
                  }`}
                >
                  {formatPct(result.topDecliner.changePercent)}
                </div>
                <p className="mt-1.5 truncate text-sm font-medium text-[#111827] dark:text-[#F3F4F6]">
                  {result.topDecliner.sourceProductName ?? result.topDecliner.name}
                </p>
                <p className="mt-0.5 text-xs text-[#57534E] tabular-nums dark:text-[#9CA3AF]">
                  {formatSom(result.topDecliner.baseUnitPrice ?? 0)} →{" "}
                  {formatSom(result.topDecliner.currentUnitPrice ?? 0)} сом/{result.topDecliner.unit}
                </p>
              </>
            ) : (
              <p className="mt-3 text-sm text-[#57534E]">нет данных в источнике</p>
            )}
          </div>
        </section>

        {/* Графики Recharts (редакционный стиль) */}
        <section className="border border-[#E5E2DC] bg-white p-6 dark:border-[#262C36] dark:bg-[#151A22]">
          <div className="mb-6 flex flex-col gap-4 border-b border-[#E5E2DC] pb-4 sm:flex-row sm:items-end sm:justify-between dark:border-[#262C36]">
            <div>
              <h2 className="font-serif text-xl font-semibold text-[#111827] dark:text-[#F9FAFB]">
                {activeTab === "dynamics" && "Динамика стоимости потребительской корзины"}
                {activeTab === "yearly" && "Среднегодовая стоимость корзины, 2016–2026"}
                {activeTab === "categories" && "Изменение цен по категориям корзины (%)"}
              </h2>
              <p className="mt-1 text-xs text-[#57534E] tabular-nums dark:text-[#9CA3AF]">
                {activeTab === "dynamics" &&
                  `Помесячные фактические цены Нацстаткома КР (${formatPeriodLabel(basePeriod)} — ${formatPeriodLabel(currentPeriod)}), сом`}
                {activeTab === "yearly" &&
                  "Средняя стоимость наблюдаемой части корзины за все доступные месяцы каждого года, сом"}
                {activeTab === "categories" &&
                  `Относительное изменение цены единицы товара: ${formatPeriodLabel(basePeriod)} → ${formatPeriodLabel(currentPeriod)}`}
              </p>
            </div>

            {/* Табы с красной нижней планкой */}
            <div className="flex items-center gap-5">
              {(
                [
                  { id: "dynamics", label: "Динамика" },
                  { id: "yearly", label: "По годам" },
                  { id: "categories", label: "По категориям" },
                ] as { id: ChartTab; label: string }[]
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`border-b-2 pb-1.5 text-xs font-semibold uppercase tracking-[0.06em] transition ${
                    activeTab === tab.id
                      ? "border-[#C41E22] text-[#C41E22] dark:border-[#E04347] dark:text-[#E04347]"
                      : "border-transparent text-[#57534E] hover:text-[#111827] dark:text-[#9CA3AF] dark:hover:text-[#F3F4F6]"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="h-[340px] w-full">
            {activeTab === "dynamics" && (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={timeSeries} margin={{ top: 10, right: 16, left: 4, bottom: 5 }}>
                  <defs>
                    <linearGradient id="editorialGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={primaryColor} stopOpacity={0.14} />
                      <stop offset="95%" stopColor={primaryColor} stopOpacity={0.01} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={gridColor} />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: axisColor, fontSize: 11 }}
                    tickLine={false}
                    axisLine={{ stroke: gridColor }}
                    minTickGap={26}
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
                    formatter={(value: number, name: string) => {
                      if (name === "basketCost") return [`${formatSom(value)} сом`, "Корзина"];
                      return [formatPct(value), "Инфляция к базе"];
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="basketCost"
                    stroke={primaryColor}
                    strokeWidth={2}
                    fill="url(#editorialGrad)"
                    activeDot={{ r: 4, strokeWidth: 0, fill: primaryColor }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}

            {activeTab === "yearly" && (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={yearlyComparison} margin={{ top: 10, right: 16, left: 4, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={gridColor} />
                  <XAxis
                    dataKey="year"
                    tick={{ fill: axisColor, fontSize: 11 }}
                    tickLine={false}
                    axisLine={{ stroke: gridColor }}
                  />
                  <YAxis
                    tick={{ fill: axisColor, fontSize: 11 }}
                    tickLine={false}
                    axisLine={false}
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
                    formatter={(
                      value: number,
                      _name: string,
                      item: { payload?: { yoyInflation: number | null; monthsCount: number } }
                    ) => {
                      const yoy = item?.payload?.yoyInflation;
                      const extra =
                        yoy !== null && yoy !== undefined ? ` (${formatPct(yoy)} г/г)` : "";
                      return [`${formatSom(value)} сом${extra}`, "Среднегодовая корзина"];
                    }}
                  />
                  <Bar dataKey="avgBasketCost" fill={secondaryColor} radius={[2, 2, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}

            {activeTab === "categories" && (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={categoryChartData}
                  layout="vertical"
                  margin={{ top: 5, right: 28, left: 16, bottom: 5 }}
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
                    dataKey="name"
                    width={150}
                    tick={{ fill: axisColor, fontSize: 11 }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <ReferenceLine x={0} stroke={axisColor} strokeWidth={1} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: tooltipBg,
                      borderColor: tooltipBorder,
                      borderRadius: "6px",
                      color: tooltipText,
                      fontSize: "12px",
                      boxShadow: "0 8px 20px -4px rgba(17, 24, 39, 0.12)",
                    }}
                    formatter={(
                      value: number,
                      _name: string,
                      item: { payload?: { diffCost: number } }
                    ) => {
                      const diff = item?.payload?.diffCost ?? 0;
                      const sign = diff >= 0 ? "+" : "";
                      return [
                        `${formatPct(value)} (${sign}${formatSom(diff)} сом в корзине)`,
                        "Изменение",
                      ];
                    }}
                  />
                  <Bar dataKey="changePercent" radius={[0, 2, 2, 0]} barSize={20}>
                    {categoryChartData.map((entry) => (
                      <Cell
                        key={entry.name}
                        fill={entry.changePercent > 0 ? primaryColor : calmColor}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </section>

        {/* Блок прогнозирования на 6–12 месяцев */}
        <ForecastSection
          country={activeCountry}
          weights={weights}
          history={history}
          region={selectedRegion}
          regionLabel={regionLabel}
          isDark={isDark}
        />

        {/* Калькулятор личной инфляции */}
        <PersonalCalculator
          result={result}
          regionLabel={regionLabel}
          isDark={isDark}
        />

        {/* Сводная таблица расчёта корзины */}
        <section className="overflow-hidden border border-[#E5E2DC] bg-white dark:border-[#262C36] dark:bg-[#151A22]">
          <div className="border-b border-[#E5E2DC] px-6 py-4 dark:border-[#262C36]">
            <h2 className="font-serif text-xl font-semibold text-[#111827] dark:text-[#F9FAFB]">
              Структура продовольственной корзины (Постановление №111)
            </h2>
            <p className="mt-1 text-xs text-[#57534E] dark:text-[#9CA3AF]">
              Формула Ласпейреса: Σ(p₁ · q₀) / Σ(p₀ · q₀) × 100% − 100%. Цена на яйца пересчитана из «за 10 шт» в «за 1 шт».
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E5E2DC] text-[11px] font-semibold uppercase tracking-[0.06em] text-[#57534E] dark:border-[#262C36] dark:text-[#9CA3AF]">
                <tr>
                  <th className="px-6 py-3">Категория (товар в отчёте)</th>
                  <th className="px-4 py-3 text-right">Норма / мес</th>
                  <th className="px-4 py-3 text-right">Цена базы</th>
                  <th className="px-4 py-3 text-right">Цена сейчас</th>
                  <th className="px-4 py-3 text-right">Вклад в корзину</th>
                  <th className="px-6 py-3 text-right">Изменение</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E2DC] dark:divide-[#262C36]">
                {result.items.map((item) => (
                  <tr
                    key={item.id}
                    className={`transition hover:bg-[#FAF9F7] dark:hover:bg-[#1C222D] ${
                      !item.observed ? "opacity-55" : ""
                    }`}
                  >
                    <td className="px-6 py-3.5">
                      <div className="font-medium text-[#111827] dark:text-[#F3F4F6]">
                        {item.name}
                      </div>
                      <div className="text-xs text-[#57534E] dark:text-[#9CA3AF]">
                        {item.observed && item.sourceProductName
                          ? item.sourceProductName
                          : "нет данных в источнике"}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-right tabular-nums text-[#57534E] dark:text-[#9CA3AF]">
                      {item.monthlyNorm} {item.unit}
                    </td>
                    <td className="px-4 py-3.5 text-right tabular-nums text-[#57534E] dark:text-[#9CA3AF]">
                      {item.baseUnitPrice !== null ? `${formatSom(item.baseUnitPrice)} сом` : "—"}
                    </td>
                    <td className="px-4 py-3.5 text-right tabular-nums font-medium text-[#111827] dark:text-[#F3F4F6]">
                      {item.currentUnitPrice !== null
                        ? `${formatSom(item.currentUnitPrice)} сом`
                        : "—"}
                    </td>
                    <td className="px-4 py-3.5 text-right tabular-nums text-[#57534E] dark:text-[#9CA3AF]">
                      {item.currentCost !== null ? `${formatSom(item.currentCost)} сом` : "—"}
                    </td>
                    <td className="px-6 py-3.5 text-right tabular-nums">
                      {item.observed && item.changePercent !== null && item.diffCost !== null ? (
                        <span
                          className={`inline-flex items-center rounded-sm px-2 py-0.5 text-xs font-semibold ${
                            item.changePercent > 0
                              ? "bg-[#C41E22]/10 text-[#C41E22] dark:bg-[#E04347]/15 dark:text-[#E04347]"
                              : item.changePercent < 0
                              ? "bg-[#0F766E]/10 text-[#0F766E] dark:bg-[#2DD4BF]/15 dark:text-[#2DD4BF]"
                              : "bg-[#FAF9F7] text-[#57534E] dark:bg-[#0E1116] dark:text-[#9CA3AF]"
                          }`}
                        >
                          {formatPct(item.changePercent)} ({item.diffCost >= 0 ? "+" : ""}
                          {formatSom(item.diffCost)} сом)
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
      </main>

      {/* Строгий двухколоночный футер */}
      <footer className="border-t border-[#E5E2DC] bg-white py-6 text-xs text-[#57534E] dark:border-[#262C36] dark:bg-[#0E1116] dark:text-[#9CA3AF]">
        <div className="mx-auto grid max-w-7xl grid-cols-1 gap-4 px-4 sm:grid-cols-2 sm:px-6">
          <div className="space-y-1">
            <div className="font-semibold text-[#111827] dark:text-[#F3F4F6]">
              Методология и обновление данных
            </div>
            <p className="tabular-nums">
              Последнее обновление JSON:{" "}
              <span className="font-medium text-[#111827] dark:text-[#E5E7EB]">
                {formatDateRu(latestPrices.updated_at)}
              </span>{" "}
              · Срез Нацстаткома: {latestPrices.latest_date} ({latestPrices.sheet})
            </p>
            <p>
              Расчёт индекса Ласпейреса по нормам Постановления Правительства КР №111.
              Ненаблюдаемые категории не экстраполируются.
            </p>
          </div>

          <div className="flex flex-col justify-between gap-2 sm:items-end sm:text-right">
            <div className="font-semibold text-[#111827] dark:text-[#F3F4F6]">
              Официальный источник цен
            </div>
            <a
              href={activeCountry.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 font-semibold text-[#C41E22] hover:underline dark:text-[#E04347]"
            >
              Национальный статистический комитет КР — stat.gov.kg
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
            <p className="text-[11px] opacity-80">
              Ежедневный мониторинг розничных цен (2016–2026)
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
