import Papa from "papaparse";

/**
 * ==============================================================================
 * Módulo Modular de Leitura e Processamento de Ficheiros CSV (csv-parser.ts)
 * ==============================================================================
 * 
 * NOTA PARA A PRÓXIMA ETAPA:
 * As funções e os mapeamentos abaixo foram concebidos para serem facilmente editados
 * quando os layouts exatos dos seus ficheiros (extratos bancários, cartões, etc.)
 * forem definidos.
 * 
 * Pode customizar:
 * 1. COLUMN_SYNONYMS: Nomes possíveis para cada coluna no seu CSV.
 * 2. parseAmount: Formato decimal (vírgula vs ponto, sinais de débito/crédito).
 * 3. parseDate: Formatos de data (ex: DD/MM/AAAA, AAAA-MM-DD).
 * 4. categorizeTransaction: Lógica para inferir categorias a partir do texto.
 * ==============================================================================
 */

export interface ParsedTransactionRecord {
  transaction_date: string; // Formato YYYY-MM-DD
  description: string;
  amount_cents: number; // Montante em cêntimos (ex: 1250 = 12.50 €, -3500 = -35.00 €)
  category: string;
  raw_data: Record<string, any>;
}

export interface CSVParseResult {
  success: boolean;
  transactions: ParsedTransactionRecord[];
  totalRows: number;
  validRows: number;
  errors: string[];
}

/**
 * Sinónimos comuns para deteção automática de colunas nos cabeçalhos
 */
const COLUMN_SYNONYMS = {
  date: [
    "data",
    "date",
    "data valor",
    "data lancamento",
    "data movimento",
    "booking date",
    "transaction date",
    "dt_movimento",
  ],
  description: [
    "descricao",
    "descrição",
    "description",
    "movimento",
    "detalhe",
    "historico",
    "narrativa",
    "beneficiario",
    "payee",
    "merchant",
    "title",
  ],
  amount: [
    "montante",
    "valor",
    "amount",
    "quantia",
    "saldo",
    "debito",
    "credito",
    "value",
  ],
  category: [
    "categoria",
    "category",
    "rubrica",
    "classificacao",
    "classificação",
    "tipo",
    "tag",
  ],
};

/**
 * Remove acentos, pontuação e espaços extras para normalizar chaves
 */
function normalizeString(str: string): string {
  return str
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

/**
 * Procura numa linha de objeto o valor correspondente a uma lista de sinónimos
 */
function findFieldValue(row: Record<string, any>, synonyms: string[]): any {
  const keys = Object.keys(row);
  for (const synonym of synonyms) {
    const matchedKey = keys.find(
      (k) => normalizeString(k) === normalizeString(synonym)
    );
    if (matchedKey && row[matchedKey] !== undefined && row[matchedKey] !== null) {
      return row[matchedKey];
    }
  }
  return undefined;
}

/**
 * Converte strings monetárias em cêntimos (número inteiro).
 * Suporta formatos europeus (1.234,56 €) e internacionais (1,234.56).
 */
export function parseAmountToCents(value: any): number {
  if (typeof value === "number") {
    return Math.round(value * 100);
  }

  if (!value || typeof value !== "string") {
    return 0;
  }

  let cleaned = value.trim();

  // Verifica se é um número entre parêntesis, ex: (50.00) -> negativo
  let isNegative = false;
  if (cleaned.startsWith("(") && cleaned.endsWith(")")) {
    isNegative = true;
    cleaned = cleaned.slice(1, -1).trim();
  } else if (cleaned.includes("-")) {
    isNegative = true;
    cleaned = cleaned.replace("-", "").trim();
  }

  // Remove caracteres que não são números, pontos ou vírgulas
  cleaned = cleaned.replace(/[^0-9.,]/g, "");

  if (!cleaned) return 0;

  // Se contiver vírgula e ponto (ex: 1.234,56 ou 1,234.56)
  if (cleaned.includes(",") && cleaned.includes(".")) {
    const lastComma = cleaned.lastIndexOf(",");
    const lastDot = cleaned.lastIndexOf(".");
    if (lastComma > lastDot) {
      // Formato europeu: 1.234,56 -> 1234.56
      cleaned = cleaned.replace(/\./g, "").replace(",", ".");
    } else {
      // Formato americano: 1,234.56 -> 1234.56
      cleaned = cleaned.replace(/,/g, "");
    }
  } else if (cleaned.includes(",")) {
    // Formato europeu simples com vírgula decimal: 1234,56 -> 1234.56
    cleaned = cleaned.replace(",", ".");
  }

  const floatVal = parseFloat(cleaned);
  if (isNaN(floatVal)) return 0;

  const cents = Math.round(floatVal * 100);
  return isNegative ? -cents : cents;
}

/**
 * Converte formatos variados de data para o padrão ISO YYYY-MM-DD
 */
export function parseDateToISO(value: any): string {
  const today = new Date().toISOString().split("T")[0];
  if (!value || typeof value !== "string") return today;

  const trimmed = value.trim();

  // Caso: DD/MM/YYYY ou DD-MM-YYYY
  const ptDateMatch = trimmed.match(/^(\d{1,2})[\/\.-](\d{1,2})[\/\.-](\d{4})$/);
  if (ptDateMatch) {
    const day = ptDateMatch[1].padStart(2, "0");
    const month = ptDateMatch[2].padStart(2, "0");
    const year = ptDateMatch[3];
    return `${year}-${month}-${day}`;
  }

  // Caso: YYYY-MM-DD ou YYYY/MM/DD
  const isoMatch = trimmed.match(/^(\d{4})[\/\.-](\d{1,2})[\/\.-](\d{1,2})$/);
  if (isoMatch) {
    const year = isoMatch[1];
    const month = isoMatch[2].padStart(2, "0");
    const day = isoMatch[3].padStart(2, "0");
    return `${year}-${month}-${day}`;
  }

  // Tentativa com Date nativo
  const parsed = new Date(trimmed);
  if (!isNaN(parsed.getTime())) {
    return parsed.toISOString().split("T")[0];
  }

  return today;
}

/**
 * Função de categorização prévia (pode ser expandida na próxima fase)
 */
export function categorizeTransaction(description: string, rawRow: Record<string, any>): string {
  // Procura primeiro se já existe coluna de categoria no CSV
  const explicitCategory = findFieldValue(rawRow, COLUMN_SYNONYMS.category);
  if (explicitCategory && typeof explicitCategory === "string" && explicitCategory.trim()) {
    return explicitCategory.trim();
  }

  const desc = normalizeString(description || "");

  if (desc.includes("continente") || desc.includes("pingo doce") || desc.includes("auchan") || desc.includes("mercadona") || desc.includes("lidl")) {
    return "Supermercado";
  }
  if (desc.includes("uber") || desc.includes("bolt") || desc.includes("combustivel") || desc.includes("galp") || desc.includes("repsol") || desc.includes("cp ") || desc.includes("metro")) {
    return "Transportes";
  }
  if (desc.includes("restaurante") || desc.includes("cafe") || desc.includes("mcdonald") || desc.includes("burger")) {
    return "Restauração";
  }
  if (desc.includes("vencimento") || desc.includes("salario") || desc.includes("ordenado")) {
    return "Salário";
  }
  if (desc.includes("farmacia") || desc.includes("saude") || desc.includes("hospital") || desc.includes("clinica")) {
    return "Saúde";
  }

  return "Sem Categoria";
}

/**
 * Transforma uma linha crua do CSV numa transação normalizada
 */
export function transformRow(row: Record<string, any>, rowIndex: number): ParsedTransactionRecord | null {
  // Ignora linhas totalmente vazias
  const values = Object.values(row).filter((v) => v !== null && v !== undefined && String(v).trim() !== "");
  if (values.length === 0) {
    return null;
  }

  // 1. Extração da data
  const rawDate = findFieldValue(row, COLUMN_SYNONYMS.date);
  const transaction_date = parseDateToISO(rawDate);

  // 2. Extração da descrição
  let description = findFieldValue(row, COLUMN_SYNONYMS.description);
  if (!description) {
    // Se não encontrou coluna de descrição específica, usa o primeiro campo de texto disponível
    const firstTextField = Object.values(row).find(
      (v) => typeof v === "string" && isNaN(Number(v)) && v.trim().length > 1
    );
    description = firstTextField || `Transação #${rowIndex + 1}`;
  }
  description = String(description).trim();

  // 3. Extração do montante
  const rawAmount = findFieldValue(row, COLUMN_SYNONYMS.amount);
  let amount_cents = 0;
  if (rawAmount !== undefined) {
    amount_cents = parseAmountToCents(rawAmount);
  } else {
    // Se não houver campo direto de montante, procura debito/credito separados
    const debito = findFieldValue(row, ["debito", "saida", "debit"]);
    const credito = findFieldValue(row, ["credito", "entrada", "credit"]);
    if (debito) {
      amount_cents = -Math.abs(parseAmountToCents(debito));
    } else if (credito) {
      amount_cents = Math.abs(parseAmountToCents(credito));
    }
  }

  // 4. Inferência da categoria
  const category = categorizeTransaction(description, row);

  return {
    transaction_date,
    description,
    amount_cents,
    category,
    raw_data: row,
  };
}

/**
 * Ponto de entrada principal: processa o conteúdo de texto de um CSV.
 */
export async function parseCSVContent(csvText: string): Promise<CSVParseResult> {
  return new Promise((resolve) => {
    const errors: string[] = [];
    const transactions: ParsedTransactionRecord[] = [];

    Papa.parse<Record<string, any>>(csvText, {
      header: true,
      skipEmptyLines: "greedy",
      dynamicTyping: false,
      transformHeader: (header) => header.trim(),
      complete: (results) => {
        if (results.errors && results.errors.length > 0) {
          results.errors.forEach((err) => {
            // Regista erros não-bloqueantes ou de formatação
            errors.push(`Linha ${err.row ?? "?"}: ${err.message}`);
          });
        }

        results.data.forEach((row, index) => {
          try {
            const transformed = transformRow(row, index);
            if (transformed) {
              transactions.push(transformed);
            }
          } catch (err: any) {
            errors.push(`Erro ao processar linha ${index + 1}: ${err?.message || "Desconhecido"}`);
          }
        });

        resolve({
          success: transactions.length > 0,
          transactions,
          totalRows: results.data.length,
          validRows: transactions.length,
          errors,
        });
      },
      error: (error: Error) => {
        resolve({
          success: false,
          transactions: [],
          totalRows: 0,
          validRows: 0,
          errors: [error.message],
        });
      },
    });
  });
}
