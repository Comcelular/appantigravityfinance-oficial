import type {
  MerchantRule,
  SourceType,
  Transaction,
  TransactionNature,
} from "@/types/database";

/**
 * Normaliza texto para comparação insensível a acentos, maiúsculas e espaços extras.
 */
export function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Limpa descrições bancárias ruidosas (ex.: Millennium BCP) para gerar um nome legível do estabelecimento.
 */
export function cleanMerchantName(rawDescription: string): string {
  let cleaned = rawDescription.replace(/\s+/g, " ").trim();

  // Remove prefixos comuns em extratos portugueses
  const prefixes = [
    /^COMPRA\s+(?:CARTAO\s+DEB(?:ITO)?\s+)?(?:\d+\s+)?/i,
    /^PAGAMENTO\s+DE\s+SERVICOS\s+/i,
    /^PAGAMENTO\s+COMPRAS\s+/i,
    /^TRF\s+MB\s*WAY\s+(?:P\/\s*|PARA\s+)?/i,
    /^TRF\.?\s+(?:SEPA\s+)?(?:INTRABANCARIA\s+)?(?:P\/\s*|PARA\s+)?/i,
    /^LEV(?:ANTAMENTO)?\.?\s+ATM\s+/i,
    /^DEBITO\s+DIRETO\s+/i,
  ];

  for (const prefix of prefixes) {
    cleaned = cleaned.replace(prefix, "").trim();
  }

  // Remove códigos de terminal / datas finais soltas (ex: "123456 2026-03-10")
  cleaned = cleaned
    .replace(/\s+\d{2}[\/-]\d{2}(?:[\/-]\d{2,4})?$/, "")
    .replace(/\s{2,}/g, " ")
    .trim();

  if (!cleaned) {
    cleaned = rawDescription.trim() || "Movimento";
  }

  // Converte para Title Case mantendo siglas curtas legíveis
  return cleaned
    .split(" ")
    .map((word) => {
      if (word.length <= 2 && /^[A-Z0-9]+$/i.test(word)) {
        return word.toUpperCase();
      }
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(" ");
}

const CARD_PAYMENT_PATTERNS = [
  "pagamento cartao credito",
  "pagamento cartao de credito",
  "pag. cartao credito",
  "pag cartao credito",
  "liquidacao cartao credito",
];

const GOAL_DEPOSIT_PATTERNS = [
  "trf p/ poupanca",
  "trf para poupanca",
  "transferencia poupanca",
  "reforco poupanca",
  "deposito poupanca",
  "poupanca programada",
  "trf p/ caixa",
  "trf para caixa",
  "reforco caixa",
  "deposito caixa",
];

const GOAL_WITHDRAWAL_PATTERNS = [
  "resgate poupanca",
  "mobilizacao poupanca",
  "levantamento poupanca",
  "resgate caixa",
  "mobilizacao caixa",
  "trf de poupanca",
  "trf da caixa",
];

function matchesAnyPattern(normalizedDesc: string, patterns: string[]): boolean {
  return patterns.some((pattern) => normalizedDesc.includes(pattern));
}

function hasStandaloneCaixaKeyword(normalizedDesc: string): boolean {
  // Evita falsos positivos com bancos ("caixa geral de depositos", "credito agricola", "caixa economica")
  const sanitized = normalizedDesc
    .replace(/caixa geral de depositos/g, "")
    .replace(/caixa economica/g, "")
    .replace(/caixa agricola/g, "");
  return /\bcaixa\b/.test(sanitized);
}

export interface ClassificationResult {
  nature: TransactionNature;
  cleanMerchant: string;
  categoryId: string | null;
  goalId: string | null;
  isRecurring: boolean;
}

/**
 * Aplica as regras personalizadas do utilizador (merchant_rules) e as
 * Regras de Ouro Contábeis (CARD_PAYMENT, GOAL_DEPOSIT, GOAL_WITHDRAWAL).
 */
export function classifyTransaction(params: {
  rawDescription: string;
  baseNature: "INCOME" | "EXPENSE";
  rules?: MerchantRule[];
}): ClassificationResult {
  const { rawDescription, baseNature, rules = [] } = params;
  const normalizedDesc = normalizeText(rawDescription);

  let nature: TransactionNature = baseNature;
  let cleanMerchant = cleanMerchantName(rawDescription);
  let categoryId: string | null = null;
  let goalId: string | null = null;
  let isRecurring = false;

  // 1. Verificar primeiro as regras definidas pelo utilizador (merchant_rules)
  // Ordena padrões mais específicos (maiores) primeiro
  const sortedRules = [...rules].sort(
    (a, b) => b.match_pattern.length - a.match_pattern.length
  );

  for (const rule of sortedRules) {
    const pattern = normalizeText(rule.match_pattern);
    if (!pattern) continue;
    if (normalizedDesc.includes(pattern)) {
      if (rule.clean_display_name && rule.clean_display_name.trim()) {
        cleanMerchant = rule.clean_display_name.trim();
      }
      if (rule.target_category_id) {
        categoryId = rule.target_category_id;
      }
      if (rule.target_goal_id) {
        goalId = rule.target_goal_id;
      }
      if (rule.target_nature) {
        nature = rule.target_nature;
      }
      isRecurring = rule.is_recurring;
      break;
    }
  }

  // 2. Regras de Ouro Contábeis (precedência para pagamentos de cartão e caixas internas)
  if (matchesAnyPattern(normalizedDesc, CARD_PAYMENT_PATTERNS)) {
    nature = "CARD_PAYMENT";
    if (!rules.some((r) => normalizedDesc.includes(normalizeText(r.match_pattern)) && r.clean_display_name)) {
      cleanMerchant = "Pagamento Cartão de Crédito";
    }
    return {
      nature,
      cleanMerchant,
      categoryId,
      goalId,
      isRecurring,
    };
  }

  // Se uma regra já associou goal_id mas não definiu target_nature explícita
  if (goalId && (nature === "EXPENSE" || nature === "INCOME")) {
    nature = baseNature === "INCOME" ? "GOAL_WITHDRAWAL" : "GOAL_DEPOSIT";
  }

  // Regras automáticas de poupança / caixas internas caso não tenham sido sobrepostas explicitamente
  if (nature === "EXPENSE" || nature === "INCOME") {
    if (matchesAnyPattern(normalizedDesc, GOAL_WITHDRAWAL_PATTERNS)) {
      nature = "GOAL_WITHDRAWAL";
    } else if (
      matchesAnyPattern(normalizedDesc, GOAL_DEPOSIT_PATTERNS) ||
      hasStandaloneCaixaKeyword(normalizedDesc)
    ) {
      nature = baseNature === "INCOME" ? "GOAL_WITHDRAWAL" : "GOAL_DEPOSIT";
    }
  }

  return {
    nature,
    cleanMerchant,
    categoryId,
    goalId,
    isRecurring,
  };
}

/**
 * Regra de Visão "Tudo" vs Visão Individual ("BANK" / "CARD"):
 * Na visão unificada ("ALL"), transações CARD_PAYMENT são ocultadas para não duplicar despesas.
 */
export function isVisibleInView(
  tx: Pick<Transaction, "nature" | "source_type">,
  sourceFilter: "ALL" | SourceType
): boolean {
  if (sourceFilter === "ALL") {
    return tx.nature !== "CARD_PAYMENT";
  }
  return tx.source_type === sourceFilter;
}

export interface FinancialTotals {
  income: number;
  expenses: number;
  netBalance: number;
  goalDeposits: number;
  goalWithdrawals: number;
  cardPaymentsExcluded: number;
}

/**
 * Calcula totais contábeis aplicando as Regras de Ouro:
 * - Na visão "ALL": exclui CARD_PAYMENT das Entradas e Saídas.
 * - GOAL_DEPOSIT e GOAL_WITHDRAWAL não contam como despesa/receita comum do Dashboard.
 */
export function computeFinancialTotals(
  transactions: Array<Pick<Transaction, "amount" | "nature" | "source_type">>,
  sourceFilter: "ALL" | SourceType = "ALL"
): FinancialTotals {
  let income = 0;
  let expenses = 0;
  let goalDeposits = 0;
  let goalWithdrawals = 0;
  let cardPaymentsExcluded = 0;

  for (const tx of transactions) {
    if (sourceFilter !== "ALL" && tx.source_type !== sourceFilter) {
      continue;
    }

    const value = Math.abs(Number(tx.amount) || 0);

    if (tx.nature === "CARD_PAYMENT") {
      cardPaymentsExcluded += value;
      continue;
    }

    if (tx.nature === "GOAL_DEPOSIT") {
      goalDeposits += value;
      continue;
    }

    if (tx.nature === "GOAL_WITHDRAWAL") {
      goalWithdrawals += value;
      continue;
    }

    if (tx.nature === "INCOME") {
      income += value;
    } else if (tx.nature === "EXPENSE") {
      expenses += value;
    }
  }

  return {
    income: Math.round(income * 100) / 100,
    expenses: Math.round(expenses * 100) / 100,
    netBalance: Math.round((income - expenses) * 100) / 100,
    goalDeposits: Math.round(goalDeposits * 100) / 100,
    goalWithdrawals: Math.round(goalWithdrawals * 100) / 100,
    cardPaymentsExcluded: Math.round(cardPaymentsExcluded * 100) / 100,
  };
}
