import type { CountryConfig } from "./types";

/**
 * Реестр стран — масштабируемая архитектура.
 * Сейчас активен Кыргызстан с реальными данными Нацстаткома КР.
 * Для подключения новой страны достаточно добавить её data/*.json файлы
 * и включить active: true.
 */
export const COUNTRIES: CountryConfig[] = [
  {
    code: "KG",
    name: "Кыргызстан",
    currency: "KGS",
    currencySymbol: "сом",
    flag: "KG",
    active: true,
    sourceName: "Нацстатком КР",
    sourceUrl: "https://stat.gov.kg/ru/daily-prices/",
    defaultRegion: "Кыргызская Республика",
    productMappings: [
      {
        basketItemId: "bread_products",
        historyProductName: "Хлеб из пшеничной муки 1 сорта",
        displayName: "Хлеб из пшеничной муки 1 сорта",
        priceDivisor: 1,
        sourcePriceUnit: "кг",
      },
      {
        basketItemId: "potatoes",
        historyProductName: "Картофель",
        displayName: "Картофель",
        priceDivisor: 1,
        sourcePriceUnit: "кг",
      },
      {
        basketItemId: "sugar",
        historyProductName: "Сахар-песок",
        displayName: "Сахар-песок",
        priceDivisor: 1,
        sourcePriceUnit: "кг",
      },
      {
        basketItemId: "vegetable_oil",
        historyProductName: "Подсолнечное масло, 1 кг",
        displayName: "Подсолнечное масло",
        priceDivisor: 1,
        sourcePriceUnit: "кг (≈л)",
      },
      {
        basketItemId: "meat",
        historyProductName: "Говядина",
        displayName: "Говядина",
        priceDivisor: 1,
        sourcePriceUnit: "кг",
      },
      {
        basketItemId: "milk",
        historyProductName: "Молоко цельное разливное непастеризованное",
        displayName: "Молоко цельное разливное",
        priceDivisor: 1,
        sourcePriceUnit: "л",
      },
      {
        basketItemId: "eggs",
        historyProductName: "Яйца куриные",
        displayName: "Яйца куриные",
        // В официальном файле Нацстаткома цена указана за 10 штук
        priceDivisor: 10,
        sourcePriceUnit: "10 шт",
      },
    ],
  },
  {
    code: "KZ",
    name: "Казахстан",
    currency: "KZT",
    currencySymbol: "₸",
    flag: "KZ",
    active: false,
    sourceName: "БНС АСПиР РК",
    sourceUrl: "https://stat.gov.kz/",
    defaultRegion: "Республика Казахстан",
    productMappings: [],
  },
  {
    code: "UZ",
    name: "Узбекистан",
    currency: "UZS",
    currencySymbol: "сўм",
    flag: "UZ",
    active: false,
    sourceName: "Агентство статистики РУз",
    sourceUrl: "https://stat.uz/",
    defaultRegion: "Республика Узбекистан",
    productMappings: [],
  },
  {
    code: "TJ",
    name: "Таджикистан",
    currency: "TJS",
    currencySymbol: "сом.",
    flag: "TJ",
    active: false,
    sourceName: "Агентство по статистике РТ",
    sourceUrl: "https://www.stat.tj/",
    defaultRegion: "Республика Таджикистан",
    productMappings: [],
  },
];

export function getActiveCountry(): CountryConfig {
  return COUNTRIES[0];
}
