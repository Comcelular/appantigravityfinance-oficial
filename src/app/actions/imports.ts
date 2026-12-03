export async function previewImportStatement(formData: FormData) {
  try {
    const file = formData.get("file") as File;
    const sourceType = formData.get("sourceType") as SourceSelection;

    if (!file) {
      return { success: false, error: "Nenhum ficheiro fornecido." };
    }

    // Chamar o parser que criámos para ler o CSV do BCP corretamente
    const rawData = (await parseBankCSV(file)) as any[];

    if (!rawData || rawData.length === 0) {
      return { success: false, error: "O ficheiro CSV está vazio ou não pôde ser lido." };
    }

    // ... lógica de mapeamento e resumo contábil ...

    return {
      success: true,
      data: {
        fileName: file.name,
        fileSize: file.size,
        fileFormat: "CSV",
        encodingUsed: "UTF-16LE / UTF-8",
        detectedSourceType: sourceType === "AUTO" ? "BANK" : sourceType,
        newCount: rawData.length,
        duplicateCount: 0,
        summaryByNature: {
          INCOME: 0,
          EXPENSE: rawData.length,
          CARD_PAYMENT: 0,
          GOAL_DEPOSIT: 0,
          GOAL_WITHDRAWAL: 0,
        },
        sampleRows: rawData.slice(0, 5).map(row => ({
          posting_date: row["Data lançamento"] || row["Data valor"] || new Date().toISOString(),
          clean_merchant: row["Descrição"] || "Movimento Bancário",
          raw_description: row["Descrição"] || "",
          nature: "EXPENSE",
          amount: parseFloat((row["Montante"] || "0").replace(",", ".")) || 0,
          isDuplicate: false,
        })),
        totalParsed: rawData.length,
      }
    };
  } catch (err: any) {
    return { success: false, error: err.message || "Erro ao processar o ficheiro." };
  }
}