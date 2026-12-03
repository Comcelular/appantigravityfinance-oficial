"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import {
  parseStatementBuffer,
  type NormalizedImportTransaction,
  type SourceSelection,
} from "@/lib/bank-parser";
import type {
  ImportBatch,
  MerchantRule,
  SourceType,
  TransactionNature,
} from "@/types/database";

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

export interface NatureCounts {
  INCOME: number;
  EXPENSE: number;
  CARD_PAYMENT: number;
  GOAL_DEPOSIT: number;
  GOAL_WITHDRAWAL: number;
}

export interface PreviewTransactionRow {
  posting_date: string;
  value_date: string | null;
  raw_description: string;
  clean_merchant: string;
  amount: number;
  nature: TransactionNature;
  source_type: SourceType;
  isDuplicate: boolean;
}

export interface ImportPreviewResult {
  success: boolean;
  error?: string;
  data?: {
    fileName: string;
    fileSize: number;
    detectedSourceType: SourceType;
    encodingUsed: string;
    fileFormat: "CSV" | "XLSX";
    periodStart: string | null;
    periodEnd: string | null;
    totalParsed: number;
    newCount: number;
    duplicateCount: number;
    summaryByNature: NatureCounts;
    sampleRows: PreviewTransactionRow[];
    warnings: string[];
  };
}

export interface ImportCommitResult {
  success: boolean;
  error?: string;
  data?: {
    batch: ImportBatch;
    totalImported: number;
    totalDuplicatesSkipped: number;
    summaryByNature: NatureCounts;
    message: string;
  };
}

export interface ActionSimpleResult {
  success: boolean;
  error?: string;
}

function isSupportedFileName(fileName: string): boolean {
  const lower = fileName.toLowerCase();
  return (
    lower.endsWith(".csv") ||
    lower.endsWith(".xlsx") ||
    lower.endsWith(".xls")
  );
}

function parseSourceSelection(raw: FormDataEntryValue | null): SourceSelection {
  if (raw === "BANK" || raw === "CARD") return raw;
  return "AUTO";
}

function countByNature(
  transactions: Array<Pick<NormalizedImportTransaction, "nature">>
): NatureCounts {
  const counts: NatureCounts = {
    INCOME: 0,
    EXPENSE: 0,
    CARD_PAYMENT: 0,
    GOAL_DEPOSIT: 0,
    GOAL_WITHDRAWAL: 0,
  };
  for (const tx of transactions) {
    counts[tx.nature]++;
  }
  return counts;
}

async function fetchExistingHashes(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
  hashes: string[]
): Promise<Set<string>> {
  const existing = new Set<string>();
  const CHUNK_SIZE = 200;

  for (let i = 0; i < hashes.length; i += CHUNK_SIZE) {
    const slice = hashes.slice(i, i + CHUNK_SIZE);
    const { data, error } = await supabase
      .from("transactions")
      .select("unique_hash")
      .eq("user_id", userId)
      .in("unique_hash", slice);

    if (error) {
      throw new Error(`Erro ao verificar duplicados: ${error.message}`);
    }

    for (const row of data || []) {
      existing.add(row.unique_hash);
    }
  }

  return existing;
}

async function applyGoalDeltas(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
  items: Array<{ goal_id: string | null; nature: TransactionNature; amount: number }>,
  direction: 1 | -1
) {
  const deltas = new Map<string, number>();

  for (const item of items) {
    if (!item.goal_id) continue;
    if (item.nature === "GOAL_DEPOSIT") {
      deltas.set(
        item.goal_id,
        (deltas.get(item.goal_id) ?? 0) + item.amount * direction
      );
    } else if (item.nature === "GOAL_WITHDRAWAL") {
      deltas.set(
        item.goal_id,
        (deltas.get(item.goal_id) ?? 0) - item.amount * direction
      );
    }
  }

  for (const [goalId, delta] of deltas.entries()) {
    if (delta === 0) continue;
    const { data: goal } = await supabase
      .from("goals")
      .select("current_amount")
      .eq("id", goalId)
      .eq("user_id", userId)
      .maybeSingle();

    if (!goal) continue;
    const nextAmount = Math.max(
      0,
      Math.round((Number(goal.current_amount) + delta) * 100) / 100
    );

    await supabase
      .from("goals")
      .update({ current_amount: nextAmount })
      .eq("id", goalId)
      .eq("user_id", userId);
  }
}

/**
 * Pré-visualiza o ficheiro CSV/XLSX sem gravar na base de dados,
 * mostrando a deteção de encoding, origem, regras contábeis e duplicados previstos.
 */
export async function previewImportStatement(
  formData: FormData
): Promise<ImportPreviewResult> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return { success: false, error: "Sessão expirada. Inicia sessão novamente." };
    }

    const file = formData.get("file") as File | null;
    if (!file) {
      return { success: false, error: "Seleciona um ficheiro .csv ou .xlsx." };
    }
    if (!isSupportedFileName(file.name)) {
      return {
        success: false,
        error: "Formato não suportado. Envia um ficheiro .csv ou .xlsx.",
      };
    }
    if (file.size > MAX_FILE_SIZE_BYTES) {
      return {
        success: false,
        error: "O ficheiro excede o limite máximo de 10 MB.",
      };
    }

    const sourceSelection = parseSourceSelection(formData.get("sourceType"));
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const { data: rulesData } = await supabase
      .from("merchant_rules")
      .select("*")
      .eq("user_id", user.id);

    const rules: MerchantRule[] = rulesData || [];

    const parseResult = parseStatementBuffer({
      buffer,
      fileName: file.name,
      userId: user.id,
      sourceSelection,
      merchantRules: rules,
    });

    if (!parseResult.success || parseResult.transactions.length === 0) {
      return {
        success: false,
        error:
          parseResult.errors[0] ||
          "Não foi possível extrair transações válidas deste ficheiro.",
      };
    }

    const hashes = parseResult.transactions.map((t) => t.unique_hash);
    const existingHashes = await fetchExistingHashes(supabase, user.id, hashes);

    const sampleRows: PreviewTransactionRow[] = parseResult.transactions
      .slice(0, 40)
      .map((tx) => ({
        posting_date: tx.posting_date,
        value_date: tx.value_date,
        raw_description: tx.raw_description,
        clean_merchant: tx.clean_merchant,
        amount: tx.amount,
        nature: tx.nature,
        source_type: tx.source_type,
        isDuplicate: existingHashes.has(tx.unique_hash),
      }));

    const duplicateCount = parseResult.transactions.filter((tx) =>
      existingHashes.has(tx.unique_hash)
    ).length;
    const newCount = parseResult.transactions.length - duplicateCount;

    return {
      success: true,
      data: {
        fileName: file.name,
        fileSize: file.size,
        detectedSourceType: parseResult.detectedSourceType,
        encodingUsed: parseResult.encodingUsed,
        fileFormat: parseResult.fileFormat,
        periodStart: parseResult.periodStart,
        periodEnd: parseResult.periodEnd,
        totalParsed: parseResult.transactions.length,
        newCount,
        duplicateCount,
        summaryByNature: countByNature(parseResult.transactions),
        sampleRows,
        warnings: parseResult.errors,
      },
    };
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Erro inesperado ao analisar ficheiro.";
    return { success: false, error: message };
  }
}

/**
 * Executa a importação definitiva:
 * 1. Faz parse UTF-16LE/UTF-8/XLSX e aplica Regras de Ouro + merchant_rules
 * 2. Deduplica por unique_hash (userId + sourceType + postingDate + amount + desc + dailyOccurrenceIndex)
 * 3. Grava ficheiro no Storage, cria lote em import_batches e insere transações em lotes
 */
export async function importStatementFile(
  formData: FormData
): Promise<ImportCommitResult> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return { success: false, error: "Sessão expirada. Inicia sessão novamente." };
    }

    const file = formData.get("file") as File | null;
    if (!file) {
      return { success: false, error: "Nenhum ficheiro selecionado." };
    }
    if (!isSupportedFileName(file.name)) {
      return {
        success: false,
        error: "Formato inválido. Apenas ficheiros .csv ou .xlsx são aceites.",
      };
    }
    if (file.size > MAX_FILE_SIZE_BYTES) {
      return {
        success: false,
        error: "O ficheiro excede o tamanho máximo permitido de 10 MB.",
      };
    }

    // Garante que existe perfil associado ao utilizador autenticado antes de inserir lotes
    await supabase.from("profiles").upsert(
      {
        id: user.id,
        email: user.email ?? "",
      },
      { onConflict: "id", ignoreDuplicates: true }
    );

    const sourceSelection = parseSourceSelection(formData.get("sourceType"));
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const { data: rulesData } = await supabase
      .from("merchant_rules")
      .select("*")
      .eq("user_id", user.id);

    const rules: MerchantRule[] = rulesData || [];

    const parseResult = parseStatementBuffer({
      buffer,
      fileName: file.name,
      userId: user.id,
      sourceSelection,
      merchantRules: rules,
    });

    if (!parseResult.success || parseResult.transactions.length === 0) {
      return {
        success: false,
        error:
          parseResult.errors[0] ||
          "Nenhuma transação válida encontrada no ficheiro.",
      };
    }

    const allHashes = parseResult.transactions.map((t) => t.unique_hash);
    const existingHashes = await fetchExistingHashes(supabase, user.id, allHashes);

    const newTransactions = parseResult.transactions.filter(
      (tx) => !existingHashes.has(tx.unique_hash)
    );
    const totalDuplicatesSkipped =
      parseResult.transactions.length - newTransactions.length;
    const totalImported = newTransactions.length;

    // 1. Cria o lote em import_batches
    const { data: batch, error: batchError } = await supabase
      .from("import_batches")
      .insert({
        user_id: user.id,
        file_name: file.name,
        source_type: parseResult.detectedSourceType,
        period_start: parseResult.periodStart,
        period_end: parseResult.periodEnd,
        total_imported: totalImported,
        total_duplicates_skipped: totalDuplicatesSkipped,
      })
      .select("*")
      .single();

    if (batchError || !batch) {
      return {
        success: false,
        error: `Erro ao criar lote de importação: ${batchError?.message ?? "Desconhecido"}`,
      };
    }

    // 2. Guarda cópia original no Storage (melhor esforço sem bloquear caso bucket falte)
    const sanitizedName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const storagePath = `${user.id}/${batch.id}_${sanitizedName}`;
    const contentType = file.name.toLowerCase().endsWith(".csv")
      ? "text/csv"
      : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

    await supabase.storage
      .from("csv-imports")
      .upload(storagePath, buffer, { contentType, upsert: false });

    // 3. Insere as novas transações em lotes de 200
    if (newTransactions.length > 0) {
      const rowsToInsert = newTransactions.map((tx) => ({
        user_id: user.id,
        import_batch_id: batch.id,
        category_id: tx.category_id,
        goal_id: tx.goal_id,
        source_type: tx.source_type,
        nature: tx.nature,
        posting_date: tx.posting_date,
        value_date: tx.value_date,
        raw_description: tx.raw_description,
        clean_merchant: tx.clean_merchant,
        amount: tx.amount,
        notes: null,
        is_recurring: tx.is_recurring,
        unique_hash: tx.unique_hash,
      }));

      const BATCH_SIZE = 200;
      for (let i = 0; i < rowsToInsert.length; i += BATCH_SIZE) {
        const chunk = rowsToInsert.slice(i, i + BATCH_SIZE);
        const { error: txError } = await supabase
          .from("transactions")
          .insert(chunk);

        if (txError) {
          // Rollback limpo: apagar o lote criado apaga em cascata quaisquer chunks anteriores
          await supabase
            .from("import_batches")
            .delete()
            .eq("id", batch.id)
            .eq("user_id", user.id);

          return {
            success: false,
            error: `Erro ao gravar transações: ${txError.message}`,
          };
        }
      }

      // Atualiza saldo das Metas associadas a GOAL_DEPOSIT / GOAL_WITHDRAWAL
      await applyGoalDeltas(supabase, user.id, newTransactions, 1);
    }

    revalidatePath("/importacao");
    revalidatePath("/dashboard");
    revalidatePath("/transacoes");
    revalidatePath("/metas");
    revalidatePath("/categorias");

    const message = `${totalImported} ${
      totalImported === 1 ? "nova transação importada" : "novas transações importadas"
    }, ${totalDuplicatesSkipped} ${
      totalDuplicatesSkipped === 1 ? "duplicado ignorado" : "duplicados ignorados"
    }`;

    return {
      success: true,
      data: {
        batch,
        totalImported,
        totalDuplicatesSkipped,
        summaryByNature: countByNature(newTransactions),
        message,
      },
    };
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Erro inesperado durante a importação.";
    return { success: false, error: message };
  }
}

/**
 * Exclui um lote de importação e remove em cascata (ON DELETE CASCADE)
 * todas as transações associadas a esse import_batch_id.
 */
export async function deleteImportBatch(
  batchId: string
): Promise<ActionSimpleResult> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return { success: false, error: "Não autenticado." };
    }

    const { data: batch, error: fetchError } = await supabase
      .from("import_batches")
      .select("id, file_name")
      .eq("id", batchId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (fetchError || !batch) {
      return { success: false, error: "Lote de importação não encontrado." };
    }

    // Reverte impacto em metas antes de remover em cascata
    const { data: goalTransactions } = await supabase
      .from("transactions")
      .select("goal_id, nature, amount")
      .eq("import_batch_id", batchId)
      .eq("user_id", user.id)
      .not("goal_id", "is", null);

    if (goalTransactions && goalTransactions.length > 0) {
      await applyGoalDeltas(supabase, user.id, goalTransactions, -1);
    }

    // Remove ficheiro associado no Storage caso exista
    const sanitizedName = batch.file_name.replace(/[^a-zA-Z0-9._-]/g, "_");
    await supabase.storage
      .from("csv-imports")
      .remove([`${user.id}/${batch.id}_${sanitizedName}`]);

    // Exclui o lote (ON DELETE CASCADE apaga todas as transações vinculadas)
    const { error: deleteError } = await supabase
      .from("import_batches")
      .delete()
      .eq("id", batchId)
      .eq("user_id", user.id);

    if (deleteError) {
      return { success: false, error: deleteError.message };
    }

    revalidatePath("/importacao");
    revalidatePath("/dashboard");
    revalidatePath("/transacoes");
    revalidatePath("/metas");
    revalidatePath("/categorias");

    return { success: true };
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Erro ao excluir lote de importação.";
    return { success: false, error: message };
  }
}
