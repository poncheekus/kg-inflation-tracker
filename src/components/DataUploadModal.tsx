"use client";

import React, { useCallback, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, CheckCircle2, FileSpreadsheet, Loader2, Upload, X } from "lucide-react";

interface UploadResult {
  ok: boolean;
  filename: string;
  historyUpdated: boolean;
  updatedAt: string;
  totalRecords: number;
  latestDate: string | null;
  sheet: string | null;
}

export default function DataUploadModal() {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<UploadResult | null>(null);

  if (process.env.NODE_ENV === "production") {
    return null;
  }

  const uploadFile = useCallback(
    async (file: File) => {
      setError(null);
      setResult(null);
      setIsUploading(true);
      try {
        const formData = new FormData();
        formData.append("file", file);
        const res = await fetch("/api/upload-prices", {
          method: "POST",
          body: formData,
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Ошибка загрузки файла");
        }
        setResult(data as UploadResult);
        router.refresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Не удалось загрузить файл");
      } finally {
        setIsUploading(false);
      }
    },
    [router]
  );

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void uploadFile(file);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void uploadFile(file);
    }
    e.target.value = "";
  };

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setError(null);
          setResult(null);
          setOpen(true);
        }}
        className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#C41E22]/30 bg-white px-3.5 text-xs font-semibold text-[#C41E22] transition hover:bg-[#C41E22] hover:text-white dark:border-[#E04347]/40 dark:bg-[#151A22] dark:text-[#E04347] dark:hover:bg-[#E04347] dark:hover:text-white"
      >
        <Upload className="h-3.5 w-3.5" />
        <span className="hidden sm:inline">Обновить данные</span>
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0E1116]/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg border border-[#E5E2DC] border-t-2 border-t-[#C41E22] bg-white p-6 shadow-[0_20px_50px_-12px_rgba(17,24,39,0.25)] dark:border-[#262C36] dark:border-t-[#E04347] dark:bg-[#151A22]">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <FileSpreadsheet className="h-5 w-5 text-[#1E3A5F] dark:text-[#60A5FA]" />
                <div>
                  <h3 className="font-serif text-lg font-semibold text-[#111827] dark:text-[#F9FAFB]">
                    Обновление данных Нацстаткома
                  </h3>
                  <p className="text-xs text-[#57534E] dark:text-[#9CA3AF]">
                    Официальные файлы .xls, .xlsx и .csv
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Закрыть"
                className="flex h-8 w-8 items-center justify-center rounded-full text-[#57534E] transition hover:bg-[#FAF9F7] hover:text-[#111827] dark:text-[#9CA3AF] dark:hover:bg-[#0E1116] dark:hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              onClick={() => !isUploading && inputRef.current?.click()}
              className={`flex cursor-pointer flex-col items-center justify-center border border-dashed px-6 py-10 text-center transition ${
                isDragging
                  ? "border-[#C41E22] bg-[#C41E22]/5 dark:border-[#E04347] dark:bg-[#E04347]/10"
                  : "border-[#D6D3CD] bg-[#FAF9F7] hover:border-[#1E3A5F] dark:border-[#334155] dark:bg-[#0E1116] dark:hover:border-[#60A5FA]"
              }`}
            >
              <input
                ref={inputRef}
                type="file"
                accept=".xls,.xlsx,.csv"
                onChange={handleFileChange}
                className="hidden"
              />
              {isUploading ? (
                <>
                  <Loader2 className="mb-3 h-7 w-7 animate-spin text-[#C41E22] dark:text-[#E04347]" />
                  <p className="text-sm font-medium text-[#111827] dark:text-[#F3F4F6]">
                    Парсинг файла и обновление JSON…
                  </p>
                </>
              ) : (
                <>
                  <Upload className="mb-3 h-7 w-7 text-[#1E3A5F] dark:text-[#60A5FA]" />
                  <p className="text-sm font-semibold text-[#111827] dark:text-[#F3F4F6]">
                    Перетащите файл сюда или нажмите для выбора
                  </p>
                  <p className="mt-1 text-xs text-[#57534E] dark:text-[#9CA3AF]">
                    Официальный файл «Продовольственные товары» с stat.gov.kg (до 40 МБ)
                  </p>
                </>
              )}
            </div>

            <p className="mt-3 text-xs text-[#57534E] dark:text-[#9CA3AF]">
              Категории, отсутствующие в файле (овощи, фрукты, рыба), не заполняются
              выдуманными значениями и помечаются как «нет данных в источнике».
            </p>

            {error && (
              <div className="mt-4 flex items-start gap-2 border-l-2 border-l-[#C41E22] bg-[#C41E22]/5 px-3.5 py-2.5 text-xs text-[#C41E22] dark:border-l-[#E04347] dark:bg-[#E04347]/10 dark:text-[#FCA5A5]">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {result && (
              <div className="mt-4 flex items-start gap-2 border-l-2 border-l-[#0F766E] bg-[#0F766E]/5 px-3.5 py-2.5 text-xs text-[#0F766E] dark:border-l-[#2DD4BF] dark:bg-[#2DD4BF]/10 dark:text-[#5EEAD4]">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                <div className="tabular-nums">
                  <div className="font-semibold">
                    Данные обновлены: {result.totalRecords} товаров
                  </div>
                  <div>
                    Файл: {result.filename}
                    {result.latestDate ? ` · срез: ${result.latestDate}` : ""}
                    {result.historyUpdated ? " · история 2016–2026 пересчитана" : ""}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
