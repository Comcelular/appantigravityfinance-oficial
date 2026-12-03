const handleSelectFile = (file: File) => {
    console.log("1. Ficheiro detetado no frontend:", file.name, file.size);
    const lower = file.name.toLowerCase();
    if (
      !lower.endsWith(".csv") &&
      !lower.endsWith(".xlsx") &&
      !lower.endsWith(".xls")
    ) {
      console.log("Erro: Formato inválido rejeitado");
      setErrorMsg("Formato inválido. Seleciona um ficheiro .csv ou .xlsx.");
      return;
    }

    setSelectedFile(file);
    void runPreview(file, sourceSelection);
  };

  const runPreview = async (file: File, source: SourceSelection) => {
    console.log("2. A iniciar runPreview para o ficheiro:", file.name);
    setIsPreviewing(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    setPreview(null);

    const formData = new FormData();
    formData.append("file", file);
    formData.append("sourceType", source);

    try {
      const res = await previewImportStatement(formData);
      console.log("3. Resposta recebida da Server Action:", res);
      setIsPreviewing(false);

      if (res.success && res.data) {
        setPreview(res.data);
      } else {
        setErrorMsg(res.error || "Não foi possível analisar o ficheiro.");
      }
    } catch (err) {
      console.log("Erro crítico na chamada de preview:", err);
      setIsPreviewing(false);
      setErrorMsg("Erro inesperado ao comunicar com o servidor.");
    }
  };