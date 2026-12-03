"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { parseBankCSV, type SourceSelection } from "@/lib/bank-parser";
import { normalizeText } from "@/lib/accounting";
import type { TransactionNature, SourceType } from "@/types/database";

export interface ImportPreviewResult {
  success: boolean;
  error?: string;
  data?: {
    fileName: string;
    fileSize: number;
    fileFormat: string;
    encodingUsed: string;
    detectedSourceType: SourceType;
    newCount: number;
    duplicateCount: number;
    summaryByNature: Record<TransactionNature, number>;
    sampleRows: Array<{
      posting_date: string;
      clean_merchant: string;
      raw_description: string;
      nature: TransactionNature;
      amount: number;
      isDuplicate: boolean;
    }>;
    totalParsed: number;
  };
}

// Conversor estrito de montantes do BCP
function parseBCPAmount(raw: any): number {
  if (typeof raw === "number") return isNaN(raw) ? 0 : raw;
  if (!raw) return 0;

  let cleaned = String(raw).trim();
  cleaned = cleaned.replace(/[€\s\u00A0]/g, "");

  if (cleaned.includes(".") && cleaned.includes(",")) {
    cleaned = cleaned.replace(/\./g, "").replace(",", ".");
  } else if (cleaned.includes(",")) {
    cleaned = cleaned.replace(",", ".");
  }

  const val = parseFloat(cleaned);
  return isNaN(val) ? 0 : Math.round(val * 100) / 100;
}

// Conversor universal de datas (suporta DD-MM-YYYY, DD/MM/YYYY, etc.)
function parseBCPDate(rawDate: string): string {
  if (!rawDate) return new Date().toISOString().split("T")[0];
  const cleaned = rawDate.trim();

  // Se contiver hífens ou barras
  const separator = cleaned.includes("/") ? "/" : cleaned.includes("-") ? "-" : null;
  if (separator) {
    const parts = cleaned.split(separator);
    if (parts.length === 3) {
      // Assume formato DD/MM/YYYY ou DD-MM-YYYY
      const day = parts[0].padStart(2, "0");
      const month = parts[1].padStart(2, "0");
      const year = parts[2];
      return `${year}-${month}-${day}`;
    }
  }

  return new Date().toISOString().split("T")[0];
}

export async function previewImportStatement(formData: FormData): Promise<ImportPreviewResult> {
  try {
    const file = formData.get("file") as File;
    const sourceType = (formData.get("sourceType") as SourceSelection) || "AUTO";

    if (!file) {
      return { success: false, error: "Nenhum ficheiro fornecido." };
    }

    const rawData = (await parseBankCSV(file)) as any[];

    if (!rawData || !Array.isArray(rawData) || rawData.length === 0) {
      return { success: false, error: "O ficheiro CSV está vazio ou não pôde ser lido." };
    }

    const summaryByNature: Record<TransactionNature, number> = {
      INCOME: 0,
      EXPENSE: 0,
      CARD_PAYMENT: 0,
      GOAL_DEPOSIT: 0,
      GOAL_WITHDRAWAL: 0,
    };

    const sampleRows = rawData.map((row) => {
      const rawDesc = String(row["Descrição"] || row["Descricao"] || "Movimento Bancário");
      const amount = parseBCPAmount(row["Montante"]);

      let nature: TransactionNature = "EXPENSE";
      const upperDesc = rawDesc.toUpperCase();

      if (upperDesc.includes("PAGAMENTO CARTAO CREDITO") || upperDesc.includes("PAG. CARTAO")) {
        nature = "CARD_PAYMENT";
      } else if (amount > 0) {
        nature = "INCOME";
      } else {
        nature = "EXPENSE";
      }

      summaryByNature[nature]++;

      const rawDateStr = String(row["Data lançamento"] || row["Data de lançamento"] || row["Data valor"] || "");
      const isoDate = parseBCPDate(rawDateStr);

      return {
        posting_date: `${isoDate}T00:00:00.000Z`,
        clean_merchant: normalizeText(rawDesc),
        raw_description: rawDesc,
        nature,
        amount: Math.abs(amount),
        isDuplicate: false,
      };
    });

    return {
      success: true,
      data: {
        fileName: file.name,
        fileSize: file.size,
        fileFormat: file.name.endsWith(".csv") ? "CSV" : "XLSX",
        encodingUsed: "UTF-16LE / UTF-8",
        detectedSourceType: sourceType === "CARD" ? "CARD" : "BANK",
        newCount: rawData.length,
        duplicateCount: 0,
        summaryByNature,
        sampleRows: sampleRows.slice(0, 10),
        totalParsed: rawData.length,
      },
    };
  } catch (err: any) {
    console.error("Erro interno no previewImportStatement:", err);
    return { success: false, error: err.message || "Erro ao processar o ficheiro no servidor." };
  }
}

export async function importStatementFile(formData: FormData) {
  try {
    const file = formData.get("file") as File;
    const sourceTypeInput = (formData.get("sourceType") as SourceSelection) || "BANK";
    const resolvedSourceType: SourceType = sourceTypeInput === "CARD" ? "CARD" : "BANK";

    if (!file) {
      return { success: false, error: "Nenhum ficheiro fornecido para importação." };
    }

    const rawData = (await parseBankCSV(file)) as any[];
    if (!rawData || rawData.length === 0) {
      return { success: false, error: "Ficheiro vazio." };
    }

    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return { success: false, error: "Utilizador não autenticado." };
    }

    // 1. Criar o lote de importação (import_batches)
    const { data: batchData, error: batchError } = await supabase
      .from("import_batches")
      .insert({
        user_id: user.id,
        file_name: file.name,
        source_type: resolvedSourceType,
        total_imported: rawData.length,
        total_duplicates_skipped: 0,
      })
      .select()
      .single();

    if (batchError || !batchData) {
      return { success: false, error: batchError?.message || "Erro ao criar lote de importação." };
    }

    // 2. Mapear transações com datas e montantes rigorosamente corrigidos
    const transactionsToInsert = rawData.map((row, index) => {
      const rawDesc = String(row["Descrição"] || row["Descricao"] || "Movimento Bancário");
      const amount = parseBCPAmount(row["Montante"]);

      let nature: TransactionNature = "EXPENSE";
      const upperDesc = rawDesc.toUpperCase();

      if (upperDesc.includes("PAGAMENTO CARTAO CREDITO") || upperDesc.includes("PAG. CARTAO")) {
        nature = "CARD_PAYMENT";
      } else if (amount > 0) {
        nature = "INCOME";
      } else {
        nature = "EXPENSE";
      }

      const rawDateStr = String(row["Data lançamento"] || row["Data de lançamento"] || row["Data valor"] || "");
      const postingDate = parseBCPDate(rawDateStr);

      const uniqueHash = `${postingDate}-${amount}-${rawDesc.trim().substring(0, 30)}-${index}`;

      return {
        user_id: user.id,
        import_batch_id: batchData.id,
        posting_date: postingDate,
        value_date: postingDate,
        raw_description: rawDesc,
        clean_merchant: normalizeText(rawDesc),
        amount: Math.abs(amount),
        nature,
        source_type: resolvedSourceType,
        unique_hash: uniqueHash,
      };
    });

    // 3. Inserir na tabela transactions
    const { error: txError } = await supabase
      .from("transactions")
      .insert(transactionsToInsert);

    if (txError) {
      await supabase.from("import_batches").delete().eq("id", batchData.id);
      return { success: false, error: `Erro ao gravar transações: ${txError.message}` };
    }

    revalidatePath("/importacao");
    revalidatePath("/dashboard");
    revalidatePath("/transacoes");

    return {
      success: true,
      data: {
        batch: batchData,
        message: `${rawData.length} movimentos importados e gravados com sucesso!`,
      },
    };
  } catch (err: any) {
    return { success: false, error: err.message || "Erro ao gravar transações." };
  }
}

export async function deleteImportBatch(batchId: string) {
  const supabase = await createClient();
  const { error } = await supabase.from("import_batches").delete().eq("id", batchId);
  if (error) return { success: false, error: error.message };
  revalidatePath("/importacao");
  revalidatePath("/dashboard");
  revalidatePath("/transacoes");
  return { success: true };
}