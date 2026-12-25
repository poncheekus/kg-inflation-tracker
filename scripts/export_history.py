#!/usr/bin/env python3
"""
Экспортирует реальную помесячную историю цен (2016–2026) из
data/raw/food_prices.xls в data/kg_price_history.json для расчёта
индекса Ласпейреса за любой период сравнения и построения графиков.
"""

from __future__ import annotations

import json
import re
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import xlrd  # type: ignore

PROJECT_ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = PROJECT_ROOT / "data"
RAW_XLS = DATA_DIR / "raw" / "food_prices.xls"
OUT_JSON = DATA_DIR / "kg_price_history.json"

MONTH_MAP = {
    "январь": 1,
    "январ": 1,
    "февраль": 2,
    "феврал": 2,
    "март": 3,
    "апрель": 4,
    "апрел": 4,
    "май": 5,
    "июнь": 6,
    "июн": 6,
    "июль": 7,
    "июл": 7,
    "август": 8,
    "сентябрь": 9,
    "сентябр": 9,
    "октябрь": 10,
    "октябр": 10,
    "ноябрь": 11,
    "ноябр": 11,
    "декабрь": 12,
    "декабр": 12,
}


def clean_text(val: Any) -> str:
    if val is None:
        return ""
    return re.sub(r"\s+", " ", str(val).replace("\xa0", " ")).strip()


def parse_number(val: Any) -> float | None:
    if val is None:
        return None
    if isinstance(val, (int, float)):
        return float(val)
    s = str(val).strip().replace("\xa0", "").replace(" ", "").replace(",", ".")
    if not s or s in {"-", "—", "…", "..."}:
        return None
    try:
        return float(s)
    except ValueError:
        return None


def parse_sheet_period(sheet_name: str) -> str | None:
    s = clean_text(sheet_name).lower()
    m_year = re.search(r"(20\d{2})", s)
    if not m_year:
        return None
    year = int(m_year.group(1))
    month = None
    for prefix, num in MONTH_MAP.items():
        if prefix in s:
            month = num
            break
    if month is None:
        return None
    return f"{year:04d}-{month:02d}"


def is_region_label(label: str) -> bool:
    low = label.lower()
    return (
        low == "кыргызская республика"
        or low.startswith("г.")
        or low.startswith("г ")
        or low.startswith("с.")
        or low.startswith("с ")
        or low.startswith("пгт")
    )


def normalize_region(label: str) -> str:
    s = re.sub(r"^с\.([А-ЯЁа-яё])", r"с. \1", clean_text(label))
    return s


def normalize_product(label: str) -> str:
    s = clean_text(label)
    # Унифицируем мелкие расхождения в написании за разные годы
    s = s.replace("ё", "е").replace("Ё", "Е")
    return s


def main() -> int:
    if not RAW_XLS.exists():
        print(f"[ERROR] Не найден {RAW_XLS}", file=sys.stderr)
        return 1

    book = xlrd.open_workbook(str(RAW_XLS))
    print(f"[INFO] Открыто листов: {book.nsheets}")

    # history[period][product][region] = price
    periods_data: dict[str, dict[str, dict[str, float]]] = {}
    all_regions: set[str] = set()
    all_products: set[str] = set()
    latest_regions: set[str] = set()

    for idx in range(book.nsheets):
        sh = book.sheet_by_index(idx)
        period = parse_sheet_period(sh.name)
        if not period:
            continue

        # Ищем строку заголовка с датами (обычно row 4)
        header_row_idx = 4
        for i in range(min(8, sh.nrows)):
            joined = " ".join(clean_text(sh.cell_value(i, c)).lower() for c in range(3, min(sh.ncols, 10)))
            if "средняя цена" in joined:
                header_row_idx = i
                break

        # Определяем колонку среднемесячной цены текущего месяца (последняя "средняя цена") или последнюю дату
        avg_col: int | None = None
        last_data_col: int | None = None
        for c in range(3, sh.ncols):
            h = clean_text(sh.cell_value(header_row_idx, c)).lower()
            if not h:
                continue
            if "средняя цена" in h and c > 4:
                avg_col = c
            elif "средняя цена" not in h:
                last_data_col = c

        target_col = avg_col if avg_col is not None else last_data_col
        if target_col is None:
            continue

        current_product: str | None = None
        sheet_map: dict[str, dict[str, float]] = {}

        for r in range(header_row_idx + 1, sh.nrows):
            if sh.ncols < 3:
                continue
            name_ru = clean_text(sh.cell_value(r, 2))
            if not name_ru:
                continue
            low_ru = name_ru.lower()
            if (
                low_ru.startswith("- -")
                or low_ru.startswith("отдел ")
                or low_ru.startswith("примечан")
                or low_ru.startswith("1 ")
                or "среднемесячная цена по городу" in low_ru
            ):
                break

            if is_region_label(name_ru):
                if current_product is None:
                    continue
                region = normalize_region(name_ru)
                val = parse_number(sh.cell_value(r, target_col)) if target_col < sh.ncols else None
                if val is None and last_data_col is not None and last_data_col < sh.ncols:
                    val = parse_number(sh.cell_value(r, last_data_col))
                if val is None or val <= 0:
                    continue
                sheet_map.setdefault(current_product, {})[region] = round(val, 2)
                all_regions.add(region)
                if idx == 0:
                    latest_regions.add(region)
            else:
                prod = normalize_product(name_ru)
                current_product = prod
                all_products.add(prod)

        if sheet_map:
            periods_data[period] = sheet_map

    sorted_periods = sorted(periods_data.keys())
    print(f"[INFO] Извлечено месяцев: {len(sorted_periods)} ({sorted_periods[0]} .. {sorted_periods[-1]})")
    print(f"[INFO] Уникальных товаров: {len(all_products)}, регионов: {len(all_regions)}")

    # Компактный формат для быстрой загрузки в Next.js
    payload = {
        "updated_at": datetime.now(timezone.utc).astimezone().isoformat(timespec="seconds"),
        "source": "https://stat.gov.kg/ru/daily-prices/",
        "source_file": RAW_XLS.name,
        "period_count": len(sorted_periods),
        "periods": sorted_periods,
        "latest_period": sorted_periods[-1] if sorted_periods else None,
        "regions": sorted(latest_regions) if latest_regions else sorted(all_regions),
        "products": sorted(all_products),
        "data": {p: periods_data[p] for p in sorted_periods},
    }
    OUT_JSON.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    size_kb = OUT_JSON.stat().st_size / 1024
    print(f"[OK] Сохранено {OUT_JSON} ({size_kb:.1f} КБ)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
