import fs from "node:fs";
import path from "node:path";
import InflationDashboard from "@/components/InflationDashboard";
import type { BasketWeightsData, DailyPricesData, PriceHistoryData } from "@/lib/types";

function readJsonFile<T>(filename: string): T {
  const filePath = path.join(process.cwd(), "data", filename);
  const raw = fs.readFileSync(filePath, "utf-8");
  return JSON.parse(raw) as T;
}

export default function HomePage() {
  const weights = readJsonFile<BasketWeightsData>("kg_basket_weights.json");
  const latestPrices = readJsonFile<DailyPricesData>("kg_prices.json");
  const history = readJsonFile<PriceHistoryData>("kg_price_history.json");

  return (
    <InflationDashboard
      weights={weights}
      latestPrices={latestPrices}
      history={history}
    />
  );
}
