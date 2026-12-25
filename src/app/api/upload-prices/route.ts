import { NextRequest, NextResponse } from "next/server";
import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

const ALLOWED_EXTENSIONS = new Set([".xls", ".xlsx", ".csv"]);
const MAX_SIZE_BYTES = 40 * 1024 * 1024; // 40 MB (реальный food_prices.xls ~ 19.6 MB)

function findPythonExecutable(): string {
  const candidates = [
    "C:\\Users\\user\\AppData\\Local\\Programs\\Python\\Python312\\python.exe",
    "C:\\Users\\user\\AppData\\Local\\Programs\\Python\\Python311\\python.exe",
    "python3",
    "python",
  ];
  for (const bin of candidates) {
    if (bin.includes("\\")) {
      if (fs.existsSync(bin)) return bin;
    } else {
      return bin;
    }
  }
  return "python";
}

export async function POST(req: NextRequest) {
  if (process.env.NODE_ENV === "production") {
    return NextResponse.json(
      { error: "Загрузка файлов отключена в production-окружении." },
      { status: 403 }
    );
  }

  try {
    const formData = await req.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "Файл не передан. Выберите официальный .xls, .xlsx или .csv файл Нацстаткома." },
        { status: 400 }
      );
    }

    if (file.size === 0) {
      return NextResponse.json({ error: "Переданный файл пуст." }, { status: 400 });
    }

    if (file.size > MAX_SIZE_BYTES) {
      return NextResponse.json(
        { error: "Файл слишком большой (максимум 40 МБ)." },
        { status: 400 }
      );
    }

    const originalName = path.basename(file.name);
    const ext = path.extname(originalName).toLowerCase();

    if (!ALLOWED_EXTENSIONS.has(ext)) {
      return NextResponse.json(
        {
          error: `Неподдерживаемый формат "${ext}". Загрузите .xls, .xlsx или .csv файл Нацстаткома КР.`,
        },
        { status: 400 }
      );
    }

    const projectRoot = process.cwd();
    const rawDir = path.join(projectRoot, "data", "raw");
    fs.mkdirSync(rawDir, { recursive: true });

    const safeFilename =
      ext === ".xls" && originalName.toLowerCase().includes("food")
        ? "food_prices.xls"
        : `uploaded_prices_${Date.now()}${ext}`;
    const targetPath = path.join(rawDir, safeFilename);

    const arrayBuffer = await file.arrayBuffer();
    fs.writeFileSync(targetPath, Buffer.from(arrayBuffer));

    const pythonBin = findPythonExecutable();
    const fetchScript = path.join(projectRoot, "scripts", "fetch_prices.py");
    const env = { ...process.env, PYTHONIOENCODING: "utf-8" };

    // 1. Обновляем data/kg_prices.json через существующий парсер
    const { stdout: fetchOut } = await execFileAsync(
      pythonBin,
      [fetchScript, "--local", targetPath],
      { cwd: projectRoot, env, timeout: 60_000 }
    );

    // 2. Если загружен многомесячный food_prices.xls, также обновляем историю data/kg_price_history.json
    let historyUpdated = false;
    if (ext === ".xls" && safeFilename === "food_prices.xls") {
      const historyScript = path.join(projectRoot, "scripts", "export_history.py");
      if (fs.existsSync(historyScript)) {
        await execFileAsync(pythonBin, [historyScript], {
          cwd: projectRoot,
          env,
          timeout: 120_000,
        });
        historyUpdated = true;
      }
    }

    const pricesPath = path.join(projectRoot, "data", "kg_prices.json");
    const updatedData = JSON.parse(fs.readFileSync(pricesPath, "utf-8"));

    return NextResponse.json({
      ok: true,
      filename: originalName,
      savedAs: safeFilename,
      historyUpdated,
      updatedAt: updatedData.updated_at,
      totalRecords: updatedData.total_records,
      latestDate: updatedData.latest_date ?? null,
      sheet: updatedData.sheet ?? null,
      log: fetchOut.split("\n").slice(0, 6).join("\n"),
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Неизвестная ошибка при обработке файла.";
    return NextResponse.json(
      { error: `Не удалось обработать файл: ${message}` },
      { status: 500 }
    );
  }
}
