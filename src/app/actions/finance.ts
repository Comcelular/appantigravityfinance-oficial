"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { parseCSVContent } from "@/lib/csv-parser";

export interface ActionResult<T = any> {
  success: boolean;
  data?: T;
  error?: string;
}

/**
 * Ação de upload e processamento de ficheiros CSV.
 * 1. Faz upload do ficheiro original para o bucket privado 'csv-imports' no Supabase Storage.
 * 2. Regista o ficheiro na tabela 'imported_files'.
 * 3. Analisa as linhas do CSV através do módulo modular csv-parser.
 * 4. Insere as transações na tabela 'transactions' associadas ao ficheiro e ao utilizador.
 */
export async function uploadCSVFile(formData: FormData): Promise<ActionResult<{ fileId: string; rowsImported: number }>> {
  try {
    const supabase = await createClient();

    // 1. Validar utilizador autenticado
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      return { success: false, error: "Sessão expirada. Por favor, inicia sessão novamente." };
    }

    const file = formData.get("file") as File | null;
    if (!file) {
      return { success: false, error: "Nenhum ficheiro fornecido." };
    }

    if (!file.name.toLowerCase().endsWith(".csv")) {
      return { success: false, error: "Por favor seleciona um ficheiro com extensão .csv." };
    }

    // 2. Preparar e enviar ficheiro para o Supabase Storage (Bucket 'csv-imports')
    const fileBytes = await file.arrayBuffer();
    const fileBuffer = Buffer.from(fileBytes);
    const sanitizedFileName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const storagePath = `${user.id}/${Date.now()}_${sanitizedFileName}`;

    const { error: storageError } = await supabase.storage
      .from("csv-imports")
      .upload(storagePath, fileBuffer, {
        contentType: file.type || "text/csv",
        upsert: false,
      });

    if (storageError) {
      return {
        success: false,
        error: `Erro ao guardar no Supabase Storage: ${storageError.message}. Verifica se o bucket 'csv-imports' foi criado conforme o schema.sql.`,
      };
    }

    // 3. Registar o ficheiro na tabela 'imported_files'
    const { data: fileRecord, error: fileInsertError } = await (supabase
      .from("imported_files") as any)
      .insert({
        user_id: user.id,
        file_name: file.name,
        storage_path: storagePath,
        file_size: file.size,
        status: "processing",
        rows_imported: 0,
      })
      .select()
      .single();

    if (fileInsertError || !fileRecord) {
      return {
        success: false,
        error: `Erro ao registar ficheiro na base de dados: ${fileInsertError?.message}`,
      };
    }

    // 4. Ler o conteúdo do CSV e processar com o csv-parser
    const csvText = Buffer.from(fileBytes).toString("utf-8");
    const parseResult = await parseCSVContent(csvText);

    if (parseResult.transactions.length === 0) {
      await (supabase.from("imported_files") as any)
        .update({ status: "error", rows_imported: 0 })
        .eq("id", fileRecord.id);

      return {
        success: false,
        error:
          parseResult.errors.length > 0
            ? `Não foram encontradas linhas válidas. Detalhes: ${parseResult.errors.slice(0, 3).join("; ")}`
            : "O ficheiro CSV não continha nenhuma linha válida de transação.",
      };
    }

    // 5. Inserir as transações associadas ao utilizador e ao ficheiro
    const transactionRows = parseResult.transactions.map((tx) => ({
      user_id: user.id,
      file_id: fileRecord.id,
      transaction_date: tx.transaction_date,
      description: tx.description,
      amount_cents: tx.amount_cents,
      category: tx.category,
      raw_data: tx.raw_data,
    }));

    // Inserção em lotes de 200 para segurança e eficiência
    const BATCH_SIZE = 200;
    for (let i = 0; i < transactionRows.length; i += BATCH_SIZE) {
      const batch = transactionRows.slice(i, i + BATCH_SIZE);
      const { error: txInsertError } = await (supabase
        .from("transactions") as any)
        .insert(batch);

      if (txInsertError) {
        await (supabase.from("imported_files") as any)
          .update({ status: "error" })
          .eq("id", fileRecord.id);

        return {
          success: false,
          error: `Erro ao guardar transações: ${txInsertError.message}`,
        };
      }
    }

    // 6. Atualizar estado do ficheiro para 'completed'
    await (supabase.from("imported_files") as any)
      .update({
        status: "completed",
        rows_imported: parseResult.validRows,
      })
      .eq("id", fileRecord.id);

    revalidatePath("/");

    return {
      success: true,
      data: {
        fileId: fileRecord.id,
        rowsImported: parseResult.validRows,
      },
    };
  } catch (err: any) {
    return {
      success: false,
      error: `Erro inesperado durante a importação: ${err?.message || "Erro desconhecido"}`,
    };
  }
}

/**
 * Apaga um ficheiro importado e elimina o ficheiro original do Storage.
 * As transações associadas são apagadas automaticamente pelo CASCADE da chave estrangeira.
 */
export async function deleteImportedFile(fileId: string): Promise<ActionResult> {
  try {
    const supabase = await createClient();

    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      return { success: false, error: "Não autenticado." };
    }

    // 1. Procurar o ficheiro para obter o storage_path
    const { data: fileRecord, error: fetchError } = await (supabase
      .from("imported_files") as any)
      .select("storage_path")
      .eq("id", fileId)
      .eq("user_id", user.id)
      .single();

    if (fetchError || !fileRecord) {
      return { success: false, error: "Ficheiro não encontrado." };
    }

    // 2. Apagar o objeto do Supabase Storage
    if (fileRecord.storage_path) {
      await supabase.storage.from("csv-imports").remove([fileRecord.storage_path]);
    }

    // 3. Apagar o registo da base de dados
    const { error: deleteError } = await (supabase
      .from("imported_files") as any)
      .delete()
      .eq("id", fileId)
      .eq("user_id", user.id);

    if (deleteError) {
      return { success: false, error: deleteError.message };
    }

    revalidatePath("/");
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || "Erro ao apagar ficheiro." };
  }
}

/**
 * Atualiza campos de uma transação (data, descrição, montante, categoria).
 */
export async function updateTransaction(
  id: string,
  payload: {
    transaction_date: string;
    description: string;
    amount_cents: number;
    category: string;
  }
): Promise<ActionResult> {
  try {
    const supabase = await createClient();

    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      return { success: false, error: "Não autenticado." };
    }

    const { error } = await (supabase.from("transactions") as any)
      .update({
        transaction_date: payload.transaction_date,
        description: payload.description,
        amount_cents: payload.amount_cents,
        category: payload.category,
      })
      .eq("id", id)
      .eq("user_id", user.id);

    if (error) {
      return { success: false, error: error.message };
    }

    revalidatePath("/");
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || "Erro ao atualizar transação." };
  }
}

/**
 * Apaga uma transação específica.
 */
export async function deleteTransaction(id: string): Promise<ActionResult> {
  try {
    const supabase = await createClient();

    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      return { success: false, error: "Não autenticado." };
    }

    const { error } = await (supabase.from("transactions") as any)
      .delete()
      .eq("id", id)
      .eq("user_id", user.id);

    if (error) {
      return { success: false, error: error.message };
    }

    revalidatePath("/");
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || "Erro ao apagar transação." };
  }
}
