import Papa from "papaparse";

export type SourceSelection = "AUTO" | "BANK" | "CARD";

export async function parseBankCSV(file: File) {
  const buffer = await file.arrayBuffer();
  
  let text = "";
  try {
    const sample = new Uint8Array(buffer.slice(0, 100));
    const isUtf16 = sample.some((byte: number, idx: number) => idx % 2 === 1 && byte === 0);
    
    if (isUtf16) {
      text = new TextDecoder("utf-16le").decode(buffer);
    } else {
      text = new TextDecoder("utf-8").decode(buffer);
    }
  } catch {
    text = new TextDecoder("utf-8").decode(buffer);
  }

  const cleanText = text.replace(/\0/g, "").replace(/\r\n/g, "\n");
  const lines = cleanText.split("\n");

  const headerIndex = lines.findIndex((line: string) => {
    const l = line.toLowerCase();
    return l.includes("data lançamento") || l.includes("data de lançamento") || l.includes("data valor");
  });

  if (headerIndex === -1) {
    throw new Error("Formato de extrato bancário não reconhecido. Cabeçalho da tabela não encontrado.");
  }

  const validLines = lines.slice(headerIndex).filter((line: string) => {
    const trimmed = line.trim();
    if (!trimmed) return false;
    if (trimmed.toLowerCase().includes("millenniumbcp.pt é um serviço")) return false;
    return true;
  });

  const csvToParse = validLines.join("\n");

  return new Promise((resolve, reject) => {
    Papa.parse(csvToParse, {
      header: true,
      delimiter: ";",
      skipEmptyLines: true,
      transformHeader: (header: string) => header.trim(),
      complete: (results: { data: unknown }) => {
        resolve(results.data);
      },
      error: (error: Error) => {
        reject(error);
      }
    });
  });
}