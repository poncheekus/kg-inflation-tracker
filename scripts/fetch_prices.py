#!/usr/bin/env python3
"""
Сбор реальных ежедневных цен на продовольственные товары с портала Нацстаткома КР
(https://stat.gov.kg/ru/daily-prices/) с резервным парсингом локальных CSV/Excel файлов
из директории data/raw/.

Важно:
На странице https://stat.gov.kg/ru/daily-prices/ цены не встроены в HTML-таблицу напрямую,
а публикуются в виде ссылок на официальные Excel-файлы (.xls):
  - «Продовольственные товары» -> /media/files/*.xls
  - «ГСМ» -> /media/files/*.xls

Зависимости (для парсинга Excel):
  pip install xlrd openpyxl
(для работы с CSV достаточно стандартной библиотеки Python).
"""

from __future__ import annotations

import argparse
import csv
import html
import json
import re
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from urllib.error import HTTPError, URLError
from urllib.parse import urljoin, urlparse
from urllib.request import Request, urlopen

BASE_URL = "https://stat.gov.kg/ru/daily-prices/"
ALLOWED_DOMAIN = "stat.gov.kg"
USER_AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"

PROJECT_ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = PROJECT_ROOT / "data"
RAW_DIR = DATA_DIR / "raw"
OUTPUT_FILE = DATA_DIR / "kg_prices.json"


def ensure_dirs() -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    RAW_DIR.mkdir(parents=True, exist_ok=True)


def is_official_url(url: str) -> bool:
    parsed = urlparse(url)
    host = (parsed.hostname or "").lower()
    return parsed.scheme == "https" and (host == ALLOWED_DOMAIN or host.endswith(f".{ALLOWED_DOMAIN}"))


def http_get(url: str, timeout: int = 25) -> tuple[bytes, dict[str, str]]:
    if not is_official_url(url):
        raise ValueError(f"Отклонён неофициальный URL (разрешён только {ALLOWED_DOMAIN}): {url}")
    req = Request(url, headers={"User-Agent": USER_AGENT})
    with urlopen(req, timeout=timeout) as resp:
        headers = {k.lower(): v for k, v in resp.headers.items()}
        return resp.read(), headers


def find_food_xls_url(page_html: str, base_url: str = BASE_URL) -> str | None:
    """
    Ищет на странице https://stat.gov.kg/ru/daily-prices/ ссылку на файл
    «Продовольственные товары» (.xls/.xlsx).
    """
    anchor_pattern = re.compile(
        r'<a[^>]+href=["\']([^"\']+\.(?:xls|xlsx|csv))["\'][^>]*>(.*?)</a>',
        re.IGNORECASE | re.DOTALL,
    )
    fallback_url: str | None = None
    for match in anchor_pattern.finditer(page_html):
        href = html.unescape(match.group(1)).strip()
        raw_text = re.sub(r"<[^>]+>", "", match.group(2))
        text = html.unescape(raw_text).strip().lower()
        full_url = urljoin(base_url, href)
        if not is_official_url(full_url):
            continue
        if "продовольств" in text or "food" in text:
            return full_url
        if fallback_url is None and "гсм" not in text and "fuel" not in text:
            fallback_url = full_url
    return fallback_url


def parse_number(value: Any) -> float | None:
    if value is None:
        return None
    if isinstance(value, (int, float)):
        return float(value)
    s = str(value).strip().replace("\xa0", "").replace(" ", "").replace(",", ".")
    if not s or s in {"-", "—", "…", "..."}:
        return None
    try:
        return float(s)
    except ValueError:
        return None


def clean_text(value: Any) -> str:
    if value is None:
        return ""
    return re.sub(r"\s+", " ", str(value).replace("\xa0", " ")).strip()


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


def infer_unit(product_name: str, default_unit: str = "сом / кг, л, 10 шт") -> str:
    low = product_name.lower()
    if "100 гр" in low or "100 г" in low:
        return "100 г"
    if "яйц" in low:
        return "10 шт"
    if "молок" in low or "бензин" in low or "дизель" in low or "соляр" in low:
        return "л"
    if "1 кг" in low or any(
        k in low
        for k in (
            "пшениц",
            "рис",
            "мука",
            "хлеб",
            "лепеш",
            "говяд",
            "баран",
            "конин",
            "мяс",
            "масло",
            "картоф",
            "сахар",
        )
    ):
        return "кг"
    return default_unit


def clean_header_label(label: str) -> str:
    # Убираем надстрочный индекс сноски "1" в конце заголовка типа "Средняя цена за декабрь 20261"
    s = clean_text(label)
    s = re.sub(r"(20\d{2})1$", r"\1", s)
    return s


def is_statgov_matrix_sheet(rows: list[list[Any]]) -> bool:
    """
    Определяет фирменный формат Нацстаткома КР (.xls):
      - в первых 5 строках есть «Средние потребительские цены» / «Средняя цена за»
      - 3 колонки локализации (KG / EN / RU), далее колонки дат.
    """
    preview = " ".join(
        clean_text(cell).lower()
        for row in rows[:6]
        for cell in row[:6]
    )
    return "средние потребительские цены" in preview or "средняя цена за" in preview


def parse_statgov_matrix(
    rows: list[list[Any]],
    sheet_name: str,
    source_name: str,
    source_url: str | None = None,
) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    """
    Парсит официальный лист Нацстаткома КР (например, «декабрь_2026»):
    строки товаров -> строки регионов/городов -> колонки дат.
    """
    header_row_idx = 4
    for i in range(min(8, len(rows))):
        joined = " ".join(clean_text(c).lower() for c in rows[i][3:8])
        if "средняя цена" in joined or "декабр" in joined or "ноябр" in joined or "январ" in joined:
            header_row_idx = i
            # Предпочитаем русскую строку заголовка (последняя из тройки KG/EN/RU)
            if "средняя цена" in joined:
                break

    raw_headers = rows[header_row_idx]
    date_cols: list[tuple[int, str]] = []
    avg_cols: dict[str, int] = {}
    for c in range(3, len(raw_headers)):
        h = clean_header_label(raw_headers[c])
        if not h:
            continue
        low = h.lower()
        if low.startswith("средняя цена"):
            avg_cols[h] = c
        else:
            date_cols.append((c, h))

    # Берём последнюю доступную дневную дату (или последнюю колонку)
    latest_date_col, latest_date_label = date_cols[-1] if date_cols else (len(raw_headers) - 1, sheet_name)
    prev_avg_col = next((idx for lbl, idx in avg_cols.items() if idx < latest_date_col), None)
    curr_avg_col = next((idx for lbl, idx in avg_cols.items() if idx > latest_date_col), None)

    records: list[dict[str, Any]] = []
    regions_seen: set[str] = set()
    current_product: dict[str, Any] | None = None

    def flush_product() -> None:
        if current_product and current_product["prices_by_region"]:
            records.append(current_product)

    for r in range(header_row_idx + 1, len(rows)):
        row = rows[r]
        if len(row) < 3:
            continue
        name_kg = clean_text(row[0])
        name_en = clean_text(row[1])
        name_ru = clean_text(row[2])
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
            region_name = re.sub(r"^с\.([А-ЯЁа-яё])", r"с. \1", name_ru)
            regions_seen.add(region_name)

            # Берём цену на последнюю дату; если ячейка пустая/прочерк, пробуем текущую среднюю
            price_val = parse_number(row[latest_date_col]) if latest_date_col < len(row) else None
            if price_val is None and curr_avg_col is not None and curr_avg_col < len(row):
                price_val = parse_number(row[curr_avg_col])
            if price_val is None:
                continue

            rounded = round(price_val, 2)
            current_product["prices_by_region"][region_name] = rounded
            if region_name == "Кыргызская Республика":
                current_product["price_kgs"] = rounded
                if prev_avg_col is not None and prev_avg_col < len(row):
                    prev_val = parse_number(row[prev_avg_col])
                    if prev_val is not None:
                        current_product["prev_month_avg_kgs"] = round(prev_val, 2)
                if curr_avg_col is not None and curr_avg_col < len(row):
                    curr_val = parse_number(row[curr_avg_col])
                    if curr_val is not None:
                        current_product["current_month_avg_kgs"] = round(curr_val, 2)
        else:
            # Новый товар
            flush_product()
            current_product = {
                "product": name_ru,
                "product_kg": name_kg or None,
                "product_en": name_en or None,
                "unit": infer_unit(name_ru),
                "date": f"{latest_date_label} ({sheet_name})",
                "price_kgs": None,
                "prev_month_avg_kgs": None,
                "current_month_avg_kgs": None,
                "prices_by_region": {},
                "source_file": source_name,
                "source_url": source_url,
            }

    flush_product()

    # Если нет строки «Кыргызская Республика», считаем простое среднее по регионам
    for rec in records:
        if rec["price_kgs"] is None and rec["prices_by_region"]:
            vals = list(rec["prices_by_region"].values())
            rec["price_kgs"] = round(sum(vals) / len(vals), 2)

    meta = {
        "sheet": sheet_name,
        "latest_date": latest_date_label,
        "dates": [lbl for _, lbl in date_cols],
        "average_columns": list(avg_cols.keys()),
        "regions": sorted(regions_seen),
    }
    return records, meta


def parse_price_rows(rows: list[list[Any]], source_name: str, source_url: str | None = None) -> list[dict[str, Any]]:
    """
    Универсально извлекает записи о ценах из табличных строк (.xls/.xlsx/.csv).
    Поддерживает как простой формат (Товар | Ед. изм. | Цена | Регион | Дата),
    так и сводную таблицу Нацстаткома (Товары по строкам, города/населённые пункты по столбцам).
    """
    cleaned_rows: list[list[str]] = []
    for row in rows:
        str_row = [str(cell).strip() if cell is not None else "" for cell in row]
        if any(str_row):
            cleaned_rows.append(str_row)

    if not cleaned_rows:
        return []

    # Ищем строку заголовков
    header_idx = -1
    for i, row in enumerate(cleaned_rows[:25]):
        joined = " ".join(row).lower()
        if any(k in joined for k in ("наименован", "товар", "продукт", "product", "item")):
            header_idx = i
            break

    if header_idx == -1:
        header_idx = 0

    headers = [h if h else f"col_{idx}" for idx, h in enumerate(cleaned_rows[header_idx])]
    lower_headers = [h.lower() for h in headers]

    # Простой табличный формат с явной колонкой «цена» / «price»
    price_col = next(
        (i for i, h in enumerate(lower_headers) if any(k in h for k in ("цена", "price", "стоимость", "средн"))),
        None,
    )
    name_col = next(
        (i for i, h in enumerate(lower_headers) if any(k in h for k in ("наименован", "товар", "продукт", "product", "item"))),
        0,
    )
    unit_col = next(
        (i for i, h in enumerate(lower_headers) if any(k in h for k in ("ед.", "единиц", "unit"))),
        None,
    )
    region_col = next(
        (i for i, h in enumerate(lower_headers) if any(k in h for k in ("регион", "город", "област", "населен", "region", "city"))),
        None,
    )
    date_col = next(
        (i for i, h in enumerate(lower_headers) if any(k in h for k in ("дата", "date", "период"))),
        None,
    )

    records: list[dict[str, Any]] = []

    if price_col is not None and price_col != name_col:
        for row in cleaned_rows[header_idx + 1 :]:
            if name_col >= len(row) or not row[name_col]:
                continue
            price = parse_number(row[price_col]) if price_col < len(row) else None
            if price is None:
                continue
            records.append(
                {
                    "product": row[name_col],
                    "unit": row[unit_col] if unit_col is not None and unit_col < len(row) else None,
                    "price_kgs": round(price, 2),
                    "region": row[region_col] if region_col is not None and region_col < len(row) else "Кыргызская Республика",
                    "date": row[date_col] if date_col is not None and date_col < len(row) else None,
                    "source_file": source_name,
                    "source_url": source_url,
                }
            )
        return records

    # Широкий формат (сводка Нацстаткома: строки = товары, колонки = города/регионы/республика)
    region_cols: list[tuple[int, str]] = []
    for idx, h in enumerate(headers):
        if idx in (name_col, unit_col):
            continue
        if h and not h.startswith("col_"):
            region_cols.append((idx, h))

    for row in cleaned_rows[header_idx + 1 :]:
        if name_col >= len(row):
            continue
        product = row[name_col].strip()
        if not product or product.lower() in {"всего", "итого", "примечание"}:
            continue
        unit = row[unit_col].strip() if unit_col is not None and unit_col < len(row) else None

        # Собираем цены по регионам/городам
        regional_prices: dict[str, float] = {}
        first_numeric: float | None = None
        for col_idx, region_name in region_cols:
            if col_idx < len(row):
                val = parse_number(row[col_idx])
                if val is not None:
                    regional_prices[region_name] = round(val, 2)
                    if first_numeric is None:
                        first_numeric = round(val, 2)

        if not regional_prices:
            # Резервный поиск числовых ячеек в строке
            for col_idx, cell in enumerate(row):
                if col_idx == name_col:
                    continue
                val = parse_number(cell)
                if val is not None:
                    regional_prices[headers[col_idx] if col_idx < len(headers) else f"col_{col_idx}"] = round(val, 2)
                    if first_numeric is None:
                        first_numeric = round(val, 2)

        if not regional_prices:
            continue

        avg_price = (
            regional_prices.get("Кыргызская Республика")
            or regional_prices.get("По республике")
            or first_numeric
        )
        records.append(
            {
                "product": product,
                "unit": unit or None,
                "price_kgs": avg_price,
                "prices_by_region": regional_prices,
                "source_file": source_name,
                "source_url": source_url,
            }
        )

    return records


def read_csv_file(path: Path) -> list[list[str]]:
    raw = path.read_bytes()
    text: str | None = None
    for enc in ("utf-8-sig", "utf-8", "cp1251", "latin-1"):
        try:
            text = raw.decode(enc)
            break
        except UnicodeDecodeError:
            continue
    if text is None:
        raise ValueError(f"Не удалось определить кодировку CSV-файла: {path}")

    sample = text[:4096]
    delimiter = ";" if sample.count(";") >= sample.count(",") else ","
    reader = csv.reader(text.splitlines(), delimiter=delimiter)
    return list(reader)


def read_xlsx_file(path: Path) -> tuple[list[list[Any]], str]:
    try:
        import openpyxl  # type: ignore
    except ImportError as exc:
        raise RuntimeError(
            "Для чтения .xlsx файлов установите пакет openpyxl: pip install openpyxl"
        ) from exc

    wb = openpyxl.load_workbook(path, data_only=True, read_only=True)
    try:
        ws = wb.active
        return [list(row) for row in ws.iter_rows(values_only=True)], ws.title
    finally:
        wb.close()


def read_xls_file(path: Path) -> tuple[list[list[Any]], str]:
    try:
        import xlrd  # type: ignore
    except ImportError as exc:
        raise RuntimeError(
            "Для чтения .xls файлов установите пакет xlrd: pip install xlrd\n"
            "Альтернатива: откройте файл в Excel/LibreOffice и сохраните как .csv или .xlsx в data/raw/"
        ) from exc

    book = xlrd.open_workbook(str(path))
    sheet = book.sheet_by_index(0)
    return [sheet.row_values(r) for r in range(sheet.nrows)], sheet.name


def parse_local_file(path: Path, source_url: str | None = None) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    suffix = path.suffix.lower()
    sheet_name = path.stem
    if suffix == ".csv":
        rows = read_csv_file(path)
    elif suffix == ".xlsx":
        rows, sheet_name = read_xlsx_file(path)
    elif suffix == ".xls":
        rows, sheet_name = read_xls_file(path)
    else:
        raise ValueError(f"Неподдерживаемый формат файла: {path.suffix}. Используйте .csv, .xls или .xlsx.")

    if is_statgov_matrix_sheet(rows):
        return parse_statgov_matrix(rows, sheet_name=sheet_name, source_name=path.name, source_url=source_url)
    return parse_price_rows(rows, source_name=path.name, source_url=source_url), {"sheet": sheet_name}


def find_latest_raw_file() -> Path | None:
    if not RAW_DIR.exists():
        return None
    preferred = RAW_DIR / "food_prices.xls"
    if preferred.exists():
        return preferred
    candidates = [
        p for p in RAW_DIR.iterdir()
        if p.is_file() and p.suffix.lower() in {".csv", ".xlsx", ".xls"}
    ]
    if not candidates:
        return None
    return max(candidates, key=lambda p: p.stat().st_mtime)


def fetch_from_portal() -> tuple[Path, str, str | None]:
    """
    Скачивает актуальный .xls/.xlsx файл с продовольственными ценами
    с официального сайта stat.gov.kg в data/raw/.
    """
    print(f"[INFO] Запрос страницы: {BASE_URL}")
    page_bytes, _ = http_get(BASE_URL)
    page_html = page_bytes.decode("utf-8", errors="replace")

    file_url = find_food_xls_url(page_html, BASE_URL)
    if not file_url:
        raise RuntimeError(
            "На странице не найдена ссылка на Excel/CSV-файл с продовольственными ценами."
        )

    print(f"[INFO] Найдена ссылка на официальный файл: {file_url}")
    file_bytes, headers = http_get(file_url, timeout=45)
    suffix = Path(urlparse(file_url).path).suffix.lower() or ".xls"
    target_path = RAW_DIR / f"food_prices{suffix}"
    target_path.write_bytes(file_bytes)
    last_modified = headers.get("last-modified")
    print(f"[INFO] Файл сохранён: {target_path} ({len(file_bytes)} байт)")
    return target_path, file_url, last_modified


def save_output(
    records: list[dict[str, Any]],
    source_url: str,
    source_file: str,
    last_modified: str | None,
    meta: dict[str, Any],
) -> None:
    payload: dict[str, Any] = {
        "updated_at": datetime.now(timezone.utc).astimezone().isoformat(timespec="seconds"),
        "source_last_modified": last_modified,
        "source": source_url,
        "source_file": source_file,
        **meta,
        "total_records": len(records),
        "prices": records,
    }
    OUTPUT_FILE.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"[OK] Сохранено записей: {len(records)} -> {OUTPUT_FILE}")


def print_first_five(records: list[dict[str, Any]]) -> None:
    print("\n=== Первые 5 записей из data/kg_prices.json ===")
    for i, item in enumerate(records[:5], start=1):
        print(f"{i}. {json.dumps(item, ensure_ascii=False)}")


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Сбор реальных цен Нацстаткома КР (https://stat.gov.kg/ru/daily-prices/) в data/kg_prices.json"
    )
    parser.add_argument(
        "--local",
        type=Path,
        default=None,
        help="Путь к локальному файлу (.csv, .xls, .xlsx) вместо скачивания с сайта",
    )
    parser.add_argument(
        "--offline",
        action="store_true",
        help="Не обращаться к сайту, а сразу распарсить самый свежий файл из data/raw/",
    )
    args = parser.parse_args()

    ensure_dirs()

    local_path: Path | None = None
    source_url: str = BASE_URL
    last_modified: str | None = None

    if args.local is not None:
        local_path = args.local
        if not local_path.exists():
            print(f"[ERROR] Файл не найден: {local_path}", file=sys.stderr)
            return 1
        source_url = f"local://{local_path.name}"
    elif args.offline:
        local_path = find_latest_raw_file()
        if not local_path:
            print(f"[ERROR] В папке {RAW_DIR} нет файлов .csv/.xls/.xlsx.", file=sys.stderr)
            return 1
        source_url = f"local://{local_path.name}"
    else:
        try:
            local_path, source_url, last_modified = fetch_from_portal()
        except (HTTPError, URLError, TimeoutError, ValueError, RuntimeError) as exc:
            print(f"[WARN] Не удалось загрузить данные с {BASE_URL}: {exc}", file=sys.stderr)
            local_path = find_latest_raw_file()
            if local_path is None:
                print(
                    f"[ERROR] В {RAW_DIR} нет локального CSV/Excel файла для резервного парсинга.\n"
                    "Скачайте вручную файл «Продовольственные товары» с https://stat.gov.kg/ru/daily-prices/ "
                    "и положите его в папку data/raw/, затем перезапустите скрипт.",
                    file=sys.stderr,
                )
                return 1
            print(f"[INFO] Используется локальный файл из data/raw/: {local_path.name}")
            source_url = f"local://{local_path.name}"

    try:
        records, meta = parse_local_file(local_path, source_url=source_url)
    except Exception as exc:
        print(f"[ERROR] Ошибка парсинга {local_path}: {exc}", file=sys.stderr)
        return 1

    if not records:
        print(
            f"[ERROR] Из файла {local_path} не удалось извлечь ни одной ценовой записи. "
            "Проверьте структуру столбцов файла.",
            file=sys.stderr,
        )
        return 1

    save_output(records, source_url=source_url, source_file=local_path.name, last_modified=last_modified, meta=meta)
    if meta.get("dates"):
        print(f"[INFO] Лист: {meta.get('sheet')} | Последняя дата: {meta.get('latest_date')}")
        print(f"[INFO] Даты ({len(meta['dates'])}): {', '.join(meta['dates'])}")
    if meta.get("regions"):
        print(f"[INFO] Города/регионы ({len(meta['regions'])}): {', '.join(meta['regions'])}")
    print_first_five(records)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
