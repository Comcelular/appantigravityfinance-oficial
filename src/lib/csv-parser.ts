import Papa from "papaparse";

export async function parseBankCSV(file: File) {
  // 1. Ler o ficheiro como ArrayBuffer para detetar o encoding corretamente
  const buffer = await file.arrayBuffer();
  
  let text = "";
  try {
    const sample = new Uint8Array(buffer.slice(0, 100));
    // Detetar se tem carateres nulos alternados (típico de UTF-16LE em exports do BCP)
    const isUtf16 = sample.some((byte, idx) => idx % 2 === 1 && byte === 0);
    
    if (isUtf16) {
      text = new TextDecoder("utf-16le").decode(buffer);
    } else {
      text = new TextDecoder("utf-8").decode(buffer);
    }
  } catch {
    text = new TextDecoder("utf-8").decode(buffer);
  }

  // 2. Limpar carateres nulos residuais e normalizar quebras de linha
  const cleanText = text.replace(/\0/g, "").replace(/\r\n/g, "\n");
  const lines = cleanText.split("\n");

  // 3. Encontrar dinamicamente onde começa a tabela (procurando palavras-chave do BCP)
  const headerIndex = lines.findIndex(line => {
    const l = line.toLowerCase();
    return l.includes("data lançamento") || l.includes("data de lançamento") || l.includes("data valor");
  });

  if (headerIndex === -1) {
    throw new Error("Formato de extrato bancário não reconhecido. Cabeçalho da tabela não encontrado.");
  }

  // 4. Filtrar linhas úteis (desde o cabeçalho até antes do rodapé institucional)
  const validLines = lines.slice(headerIndex).filter(line => {
    const trimmed = line.trim();
    if (!trimmed) return false;
    // Ignorar rodapé institucional do BCP
    if (trimmed.toLowerCase().includes("millenniumbcp.pt é um serviço")) return false;
    return true;
  });

  const csvToParse = validLines.join("\n");

  // 5. Executar o PapaParse com tratamento de cabeçalho limpo
  return new Promise((resolve, reject) => {
    Papa.parse(csvToParse, {
      header: true,
      delimiter: ";",
      skipEmptyLines: true,
      transformHeader: (header) => header.trim(), // Remove espaços invisíveis dos títulos das colunas
      complete: (results) => {
        resolve(results.data);
      },
      error: (error) => {
        reject(error);
      }
    });
  });
}