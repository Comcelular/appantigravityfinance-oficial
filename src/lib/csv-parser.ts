import {
  parseStatementBuffer,
  type BankParseResult,
  type NormalizedImportTransaction,
  type SourceSelection,
} from "@/lib/bank-parser";
import type { MerchantRule } from "@/types/database";

export type { BankParseResult, NormalizedImportTransaction, SourceSelection };

/**
 * Wrapper compatível para processar texto CSV UTF-8 usando o motor completo da Fase 2.
 */
export async function parseCSVContent(params: {
  csvText: string;
  fileName?: string;
  userId: string;
  sourceSelection?: SourceSelection;
  merchantRules?: MerchantRule[];
}): Promise<BankParseResult> {
  const buffer = Buffer.from(params.csvText, "utf-8");
  return parseStatementBuffer({
    buffer,
    fileName: params.fileName ?? "extrato.csv",
    userId: params.userId,
    sourceSelection: params.sourceSelection ?? "AUTO",
    merchantRules: params.merchantRules ?? [],
  });
}
