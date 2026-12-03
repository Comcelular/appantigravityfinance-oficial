import { createHash } from "crypto";
import Papa from "papaparse";
import * as XLSX from "xlsx";
import { classifyTransaction, normalizeText } from "@/lib/accounting";
import type {
  MerchantRule,
  SourceType,
  TransactionNature,
} from "@/types/database";

export type SourceSelection = SourceType | "AUTO";

export interface NormalizedImportTransaction {
  source_type: SourceType;
  nature: TransactionNature;
  posting_date: string;
  value_date: string | null;
  raw_description: string;
  clean_merchant: string;
  amount: number;
  category_id: string | null;
  goal_id: string | null;
  is_recurring: boolean;
  unique_hash: string;
  network?: string | null;
}

export interface BankParseResult {
  success: boolean;
  detectedSourceType: SourceType;
  encodingUsed: string;
  fileFormat: "CSV" | "XLSX";
  headerRowIndex: number;
  transactions: NormalizedImportTransaction[];
  periodStart: string | null;
  periodEnd: string | null;
  totalRowsScanned: number;
  skippedFooterOrEmptyRows: number;
  errors: string[];
}

interface ColumnMapping {
  postingDateIdx: number;
  valueDateIdx: number;
  descriptionIdx: number;
  amountIdx: number;
  typeIdx: number;
  debitIdx: number;
  creditIdx: number;
  balanceIdx: number;
  networkIdx: number;
}

const FOOTER_PATTERNS = [
  "millenniumbcp.pt",
  "banco comercial portugues",
  "o millenniumbcp.pt e um servico",
  "este documento nao dispensa a consulta",
];

/**
 * Descodifica bytes de ficheiros CSV detetando automaticamente UTF-16LE, UTF-16BE,
 * UTF-8 (com ou sem BOM) e fallback Windows-1252 / ISO-8859-1.
 */
export function decodeCSVBuffer(buffer: Buffer): {
  text: string;
  encoding: string;
} {
  if (buffer.length >= 2 && buffer[0] === 0xff && buffer[1] === 0xfe) {
    const decoder = new TextDecoder("utf-16le");
    return {
      text: decoder.decode(buffer.subarray(2)).replace(/^\uFEFF/, ""),
      encoding: "UTF-16LE (BOM)",
    };
  }

  if (buffer.length >= 2 && buffer[0] === 0xfe && buffer[1] === 0xff) {
    // Converte UTF-16BE para UTF-16LE trocando pares de bytes
    const swapped = Buffer.allocUnsafe(buffer.length - 2);
    for (let i = 2; i + 1 < buffer.length; i += 2) {
      swapped[i - 2] = buffer[i + 1];
      swapped[i - 1] = buffer[i];
    }
    const decoder = new TextDecoder("utf-16le");
    return {
      text: decoder.decode(swapped).replace(/^\uFEFF/, ""),
      encoding: "UTF-16BE (BOM)",
    };
  }

  if (
    buffer.length >= 3 &&
    buffer[0] === 0xef &&
    buffer[1] === 0xbb &&
    buffer[2] === 0xbf
  ) {
    return {
      text: buffer.subarray(3).toString("utf-8").replace(/^\uFEFF/, ""),
      encoding: "UTF-8 (BOM)",
    };
  }

  // Heurística para UTF-16LE sem BOM (comum em alguns exports): muitos bytes 0x00 em índices ímpares
  const sampleLength = Math.min(buffer.length, 400);
  let oddNulls = 0;
  let evenNulls = 0;
  for (let i = 0; i < sampleLength; i++) {
    if (buffer[i] === 0x00) {
      if (i % 2 === 1) oddNulls++;
      else evenNulls++;
    }
  }
  if (sampleLength >= 16 && oddNulls > sampleLength * 0.25 && evenNulls < oddNulls * 0.2) {
    const decoder = new TextDecoder("utf-16le");
    return {
      text: decoder.decode(buffer).replace(/^\uFEFF/, ""),
      encoding: "UTF-16LE (Auto)",
    };
  }

  // Tenta UTF-8 estrito primeiro
  try {
    const utf8Decoder = new TextDecoder("utf-8", { fatal: true });
    return {
      text: utf8Decoder.decode(buffer).replace(/^\uFEFF/, ""),
      encoding: "UTF-8",
    };
  } catch {
    // Fallback para Windows-1252 (comum em CSVs bancários portugueses)
    const win1252Decoder = new TextDecoder("windows-1252");
    return {
      text: win1252Decoder.decode(buffer).replace(/^\uFEFF/, ""),
      encoding: "Windows-1252",
    };
  }
}

/**
 * Converte strings ou datas Excel em formato ISO YYYY-MM-DD, ou null se inválido.
 */
export function parseStrictDateToISO(value: unknown): string | null {
  if (value === null || value === undefined) return null;

  if (value instanceof Date && !isNaN(value.getTime())) {
    const year = value.getFullYear();
    const month = String(value.getMonth() + 1).padStart(2, "0");
    const day = String(value.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }

  if (typeof value === "number" && Number.isFinite(value) && value > 20000 && value < 90000) {
    // Número serial de data Excel
    const parsed = XLSX.SSF.parse_date_code(value);
    if (parsed && parsed.y && parsed.m && parsed.d) {
      return `${String(parsed.y).padStart(4, "0")}-${String(parsed.m).padStart(2, "0")}-${String(parsed.d).padStart(2, "0")}`;
    }
  }

  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;

  // DD-MM-YYYY, DD/MM/YYYY ou DD.MM.YYYY (padrão Millennium BCP e bancos PT)
  const ptMatch = trimmed.match(/^(\d{1,2})[\/\.-](\d{1,2})[\/\.-](\d{4})$/);
  if (ptMatch) {
    const day = Number(ptMatch[1]);
    const month = Number(ptMatch[2]);
    const year = Number(ptMatch[3]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31 && year >= 1990 && year <= 2100) {
      return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    }
    return null;
  }

  // YYYY-MM-DD ou YYYY/MM/DD
  const isoMatch = trimmed.match(/^(\d{4})[\/\.-](\d{1,2})[\/\.-](\d{1,2})/);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31 && year >= 1990 && year <= 2100) {
      return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    }
    return null;
  }

  return null;
}

/**
 * Converte valor monetário (europeu ou internacional) em número com sinal preservado.
 */
export function parseSignedAmount(value: unknown): number | null {
  if (typeof value === "number") {
    return Number.isFinite(value) ? Math.round(value * 100) / 100 : null;
  }

  if (typeof value !== "string") return null;
  let cleaned = value.trim();
  if (!cleaned) return null;

  let isNegative = false;
  if (cleaned.startsWith("(") && cleaned.endsWith(")")) {
    isNegative = true;
    cleaned = cleaned.slice(1, -1).trim();
  }
  if (cleaned.startsWith("-") || cleaned.endsWith("-")) {
    isNegative = true;
    cleaned = cleaned.replace(/-/g, "").trim();
  } else if (cleaned.includes("-")) {
    isNegative = true;
    cleaned = cleaned.replace(/-/g, "").trim();
  }

  // Remove moeda, espaços, NBSP
  cleaned = cleaned.replace(/[^0-9.,]/g, "");
  if (!cleaned) return null;

  if (cleaned.includes(",") && cleaned.includes(".")) {
    const lastComma = cleaned.lastIndexOf(",");
    const lastDot = cleaned.lastIndexOf(".");
    if (lastComma > lastDot) {
      // Formato europeu: 1.234,56 -> 1234.56
      cleaned = cleaned.replace(/\./g, "").replace(",", ".");
    } else {
      // Formato US: 1,234.56 -> 1234.56
      cleaned = cleaned.replace(/,/g, "");
    }
  } else if (cleaned.includes(",")) {
    cleaned = cleaned.replace(",", ".");
  }

  const parsed = parseFloat(cleaned);
  if (isNaN(parsed) || !Number.isFinite(parsed)) return null;

  const rounded = Math.round(parsed * 100) / 100;
  return isNegative ? -Math.abs(rounded) : rounded;
}

/**
 * Deteta delimitador predominante numa amostra de texto CSV (dando preferência a ';' para BCP).
 */
function detectCSVDelimiter(csvText: string): string {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 30);

  let semiScore = 0;
  let commaScore = 0;
  let tabScore = 0;

  for (const line of lines) {
    const semiCount = (line.match(/;/g) || []).length;
    const commaCount = (line.match(/,/g) || []).length;
    const tabCount = (line.match(/\t/g) || []).length;

    if (semiCount >= 3) semiScore += semiCount;
    if (commaCount >= 3) commaScore += commaCount;
    if (tabCount >= 3) tabScore += tabCount;
  }

  if (semiScore >= commaScore && semiScore >= tabScore && semiScore > 0) return ";";
  if (tabScore > semiScore && tabScore >= commaScore && tabScore > 0) return "\t";
  if (commaScore > 0) return ",";
  return ";";
}

function findColumnIndex(headers: string[], candidates: string[]): number {
  const normalizedHeaders = headers.map((h) => normalizeText(h));
  for (const candidate of candidates) {
    const idx = normalizedHeaders.findIndex((h) => h === normalizeText(candidate));
    if (idx !== -1) return idx;
  }
  return -1;
}

/**
 * Localiza dinamicamente a linha de cabeçalho da tabela, saltando metadados iniciais
 * (ex: 11 linhas de cabeçalho descritivo do Millennium BCP).
 */
function detectHeaderAndColumns(rows: string[][]): {
  headerRowIndex: number;
  mapping: ColumnMapping;
  inferredSourceType: SourceType | null;
} | null {
  const scanLimit = Math.min(rows.length, 40);

  for (let i = 0; i < scanLimit; i++) {
    const row = rows[i];
    if (!row || row.length < 3) continue;

    const postingDateIdx = findColumnIndex(row, [
      "data lancamento",
      "data de lancamento",
      "data movimento",
      "data",
      "date",
      "posting date",
      "transaction date",
      "dt_movimento",
    ]);

    const valueDateIdx = findColumnIndex(row, [
      "data valor",
      "data de valor",
      "value date",
    ]);

    const descriptionIdx = findColumnIndex(row, [
      "descricao",
      "descrição",
      "description",
      "descritivo",
      "movimento",
      "detalhe",
      "historico",
      "narrativa",
    ]);

    const amountIdx = findColumnIndex(row, [
      "montante",
      "valor",
      "amount",
      "quantia",
      "importancia",
      "value",
    ]);

    const typeIdx = findColumnIndex(row, ["tipo", "natureza", "type", "d/c"]);
    const debitIdx = findColumnIndex(row, ["debito", "saida", "debit"]);
    const creditIdx = findColumnIndex(row, ["credito", "entrada", "credit"]);
    const balanceIdx = findColumnIndex(row, ["saldo", "balance"]);
    const networkIdx = findColumnIndex(row, ["rede", "network", "marca"]);

    const hasDate = postingDateIdx !== -1;
    const hasDesc = descriptionIdx !== -1;
    const hasAmount = amountIdx !== -1 || debitIdx !== -1 || creditIdx !== -1;

    if (hasDate && hasDesc && hasAmount) {
      let inferredSourceType: SourceType | null = null;
      if (networkIdx !== -1) {
        inferredSourceType = "CARD";
      } else if (typeIdx !== -1 && balanceIdx !== -1) {
        inferredSourceType = "BANK";
      } else if (findColumnIndex(row, ["data de lancamento"]) !== -1) {
        inferredSourceType = "CARD";
      } else if (findColumnIndex(row, ["data lancamento"]) !== -1 && balanceIdx !== -1) {
        inferredSourceType = "BANK";
      }

      return {
        headerRowIndex: i,
        mapping: {
          postingDateIdx,
          valueDateIdx,
          descriptionIdx,
          amountIdx,
          typeIdx,
          debitIdx,
          creditIdx,
          balanceIdx,
          networkIdx,
        },
        inferredSourceType,
      };
    }
  }

  return null;
}

function inferSourceFromMetadata(rows: string[][], headerRowIndex: number): SourceType | null {
  const metadataText = rows
    .slice(0, headerRowIndex)
    .flat()
    .map((cell) => normalizeText(String(cell ?? "")))
    .join(" ");

  if (metadataText.includes("cartao") || metadataText.includes("conta cartao")) {
    return "CARD";
  }
  if (metadataText.includes("conta a ordem") || metadataText.includes("ordem")) {
    return "BANK";
  }
  return null;
}

function isInstitutionalFooterRow(row: string[]): boolean {
  const joined = normalizeText(row.join(" "));
  if (!joined) return true;
  return FOOTER_PATTERNS.some((pattern) => joined.includes(pattern));
}

/**
 * Gera hash SHA-256 determinístico combinando:
 * userId + sourceType + postingDate + amount + normalizedDescription + dailyOccurrenceIndex.
 */
export function buildTransactionUniqueHash(params: {
  userId: string;
  sourceType: SourceType;
  postingDate: string;
  amount: number;
  rawDescription: string;
  dailyOccurrenceIndex: number;
}): string {
  const normalizedDescription = normalizeText(params.rawDescription);
  const amountFixed = params.amount.toFixed(2);
  const payload = [
    params.userId,
    params.sourceType,
    params.postingDate,
    amountFixed,
    normalizedDescription,
    String(params.dailyOccurrenceIndex),
  ].join("|");

  return createHash("sha256").update(payload, "utf-8").digest("hex");
}

/**
 * Extrai matriz de strings a partir de um Buffer CSV ou XLSX.
 */
function extractRowsFromBuffer(
  buffer: Buffer,
  fileName: string
): {
  rows: string[][];
  encodingUsed: string;
  fileFormat: "CSV" | "XLSX";
  parseErrors: string[];
} {
  const lowerName = fileName.toLowerCase();

  if (lowerName.endsWith(".xlsx") || lowerName.endsWith(".xls")) {
    const workbook = XLSX.read(buffer, {
      type: "buffer",
      cellDates: true,
      raw: false,
    });
    const firstSheetName = workbook.SheetNames[0];
    if (!firstSheetName) {
      return {
        rows: [],
        encodingUsed: "XLSX Binary",
        fileFormat: "XLSX",
        parseErrors: ["O ficheiro Excel não contém nenhuma folha de cálculo."],
      };
    }

    const sheet = workbook.Sheets[firstSheetName];
    const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
      header: 1,
      defval: "",
      raw: false,
    });

    const rows = matrix.map((row) =>
      Array.isArray(row) ? row.map((cell) => String(cell ?? "").trim()) : []
    );

    return {
      rows,
      encodingUsed: "XLSX",
      fileFormat: "XLSX",
      parseErrors: [],
    };
  }

  const { text, encoding } = decodeCSVBuffer(buffer);
  const delimiter = detectCSVDelimiter(text);
  const parsed = Papa.parse<string[]>(text, {
    header: false,
    delimiter,
    skipEmptyLines: false,
  });

  const rows = (parsed.data || []).map((row) =>
    Array.isArray(row) ? row.map((cell) => String(cell ?? "").trim()) : []
  );

  const parseErrors = (parsed.errors || [])
    .filter((e) => e.code !== "TooFewFields" && e.code !== "TooManyFields")
    .map((e) => `Linha ${e.row ?? "?"}: ${e.message}`);

  return {
    rows,
    encodingUsed: encoding,
    fileFormat: "CSV",
    parseErrors,
  };
}

/**
 * Motor principal da Fase 2: processa extratos CSV/XLSX (Millennium BCP e genéricos),
 * aplica regras de sinal, Regras de Ouro contábeis e gera unique_hash com dailyOccurrenceIndex.
 */
export function parseStatementBuffer(params: {
  buffer: Buffer;
  fileName: string;
  userId: string;
  sourceSelection?: SourceSelection;
  merchantRules?: MerchantRule[];
}): BankParseResult {
  const {
    buffer,
    fileName,
    userId,
    sourceSelection = "AUTO",
    merchantRules = [],
  } = params;

  const { rows, encodingUsed, fileFormat, parseErrors } = extractRowsFromBuffer(
    buffer,
    fileName
  );
  const errors = [...parseErrors];

  if (rows.length === 0) {
    return {
      success: false,
      detectedSourceType: sourceSelection === "CARD" ? "CARD" : "BANK",
      encodingUsed,
      fileFormat,
      headerRowIndex: -1,
      transactions: [],
      periodStart: null,
      periodEnd: null,
      totalRowsScanned: 0,
      skippedFooterOrEmptyRows: 0,
      errors: errors.length > 0 ? errors : ["O ficheiro está vazio."],
    };
  }

  const headerInfo = detectHeaderAndColumns(rows);
  if (!headerInfo) {
    return {
      success: false,
      detectedSourceType: sourceSelection === "CARD" ? "CARD" : "BANK",
      encodingUsed,
      fileFormat,
      headerRowIndex: -1,
      transactions: [],
      periodStart: null,
      periodEnd: null,
      totalRowsScanned: rows.length,
      skippedFooterOrEmptyRows: 0,
      errors: [
        ...errors,
        "Não foi possível identificar o cabeçalho da tabela (ex.: Data lançamento, Descrição, Montante).",
      ],
    };
  }

  const { headerRowIndex, mapping, inferredSourceType } = headerInfo;
  const metadataSource = inferSourceFromMetadata(rows, headerRowIndex);

  const detectedSourceType: SourceType =
    sourceSelection !== "AUTO"
      ? sourceSelection
      : inferredSourceType ?? metadataSource ?? "BANK";

  const transactions: NormalizedImportTransaction[] = [];
  const dailyOccurrenceCounter = new Map<string, number>();

  let skippedFooterOrEmptyRows = 0;
  let periodStart: string | null = null;
  let periodEnd: string | null = null;

  // Lê apenas após o cabeçalho detetado (saltando p. ex. as 11 linhas iniciais do BCP)
  for (let i = headerRowIndex + 1; i < rows.length; i++) {
    const row = rows[i];
    if (!row || row.every((cell) => cell.trim() === "")) {
      skippedFooterOrEmptyRows++;
      continue;
    }

    if (isInstitutionalFooterRow(row)) {
      skippedFooterOrEmptyRows++;
      continue;
    }

    const rawPostingDate = row[mapping.postingDateIdx];
    const postingDate = parseStrictDateToISO(rawPostingDate);
    if (!postingDate) {
      skippedFooterOrEmptyRows++;
      continue;
    }

    const valueDate =
      mapping.valueDateIdx !== -1
        ? parseStrictDateToISO(row[mapping.valueDateIdx])
        : null;

    const rawDescription = String(row[mapping.descriptionIdx] ?? "").trim();
    if (!rawDescription) {
      skippedFooterOrEmptyRows++;
      continue;
    }

    // Extração do montante e sentido base (INCOME vs EXPENSE)
    let signedAmount: number | null = null;
    let baseNature: "INCOME" | "EXPENSE" = "EXPENSE";

    if (mapping.amountIdx !== -1) {
      signedAmount = parseSignedAmount(row[mapping.amountIdx]);
    } else {
      const debitVal =
        mapping.debitIdx !== -1 ? parseSignedAmount(row[mapping.debitIdx]) : null;
      const creditVal =
        mapping.creditIdx !== -1 ? parseSignedAmount(row[mapping.creditIdx]) : null;
      if (debitVal !== null && debitVal !== 0) {
        signedAmount = -Math.abs(debitVal);
      } else if (creditVal !== null && creditVal !== 0) {
        signedAmount = Math.abs(creditVal);
      }
    }

    if (signedAmount === null || signedAmount === 0) {
      skippedFooterOrEmptyRows++;
      continue;
    }

    if (detectedSourceType === "BANK") {
      const rawType =
        mapping.typeIdx !== -1
          ? normalizeText(String(row[mapping.typeIdx] ?? ""))
          : "";

      if (rawType.includes("debit") || rawType.includes("debito") || rawType === "d") {
        baseNature = "EXPENSE";
      } else if (
        rawType.includes("credit") ||
        rawType.includes("credito") ||
        rawType === "c"
      ) {
        baseNature = "INCOME";
      } else {
        baseNature = signedAmount < 0 ? "EXPENSE" : "INCOME";
      }
    } else {
      // Extrato Cartão (CARD): compras vêm com Montante > 0 => EXPENSE
      // Caso venha um valor negativo no cartão (crédito/estorno), trata como INCOME
      baseNature = signedAmount < 0 ? "INCOME" : "EXPENSE";
    }

    const amount = Math.round(Math.abs(signedAmount) * 100) / 100;

    // Aplica merchant_rules + Regras de Ouro Contábeis
    const classified = classifyTransaction({
      rawDescription,
      baseNature,
      rules: merchantRules,
    });

    // Deduplicação por ocorrência diária dentro do ficheiro
    const occurrenceBaseKey = [
      userId,
      detectedSourceType,
      postingDate,
      amount.toFixed(2),
      normalizeText(rawDescription),
    ].join("|");

    const nextOccurrence = (dailyOccurrenceCounter.get(occurrenceBaseKey) ?? 0) + 1;
    dailyOccurrenceCounter.set(occurrenceBaseKey, nextOccurrence);

    const uniqueHash = buildTransactionUniqueHash({
      userId,
      sourceType: detectedSourceType,
      postingDate,
      amount,
      rawDescription,
      dailyOccurrenceIndex: nextOccurrence,
    });

    if (!periodStart || postingDate < periodStart) periodStart = postingDate;
    if (!periodEnd || postingDate > periodEnd) periodEnd = postingDate;

    const network =
      mapping.networkIdx !== -1
        ? String(row[mapping.networkIdx] ?? "").trim() || null
        : null;

    transactions.push({
      source_type: detectedSourceType,
      nature: classified.nature,
      posting_date: postingDate,
      value_date: valueDate,
      raw_description: rawDescription,
      clean_merchant: classified.cleanMerchant,
      amount,
      category_id: classified.categoryId,
      goal_id: classified.goalId,
      is_recurring: classified.isRecurring,
      unique_hash: uniqueHash,
      network,
    });
  }

  return {
    success: transactions.length > 0,
    detectedSourceType,
    encodingUsed,
    fileFormat,
    headerRowIndex,
    transactions,
    periodStart,
    periodEnd,
    totalRowsScanned: Math.max(0, rows.length - (headerRowIndex + 1)),
    skippedFooterOrEmptyRows,
    errors:
      transactions.length === 0 && errors.length === 0
        ? ["Nenhuma transação válida encontrada após o cabeçalho."]
        : errors,
  };
}
