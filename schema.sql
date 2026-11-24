-- ==============================================================================
-- Schema SQL para Aplicação de Finanças Pessoais (Supabase)
-- ==============================================================================
-- Este script configura:
-- 1. Tabela imported_files
-- 2. Tabela transactions
-- 3. Índices de performance
-- 4. Row Level Security (RLS) para isolamento por utilizador
-- 5. Bucket 'csv-imports' no Supabase Storage e as suas respetivas políticas de RLS
-- ==============================================================================

-- 1. Criação da Tabela: imported_files
CREATE TABLE IF NOT EXISTS public.imported_files (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    file_name TEXT NOT NULL,
    storage_path TEXT NOT NULL,
    file_size BIGINT NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'completed' CHECK (status IN ('pending', 'processing', 'completed', 'error')),
    rows_imported INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- Comentários na tabela imported_files
COMMENT ON TABLE public.imported_files IS 'Registo de ficheiros CSV importados pelos utilizadores';
COMMENT ON COLUMN public.imported_files.storage_path IS 'Caminho do ficheiro no bucket csv-imports do Supabase Storage';
COMMENT ON COLUMN public.imported_files.file_size IS 'Tamanho do ficheiro em bytes';

-- 2. Criação da Tabela: transactions
CREATE TABLE IF NOT EXISTS public.transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    file_id UUID REFERENCES public.imported_files(id) ON DELETE CASCADE,
    raw_data JSONB DEFAULT '{}'::jsonb,
    transaction_date DATE NOT NULL DEFAULT CURRENT_DATE,
    description TEXT NOT NULL DEFAULT '',
    amount_cents BIGINT NOT NULL DEFAULT 0,
    category TEXT DEFAULT 'Sem Categoria',
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- Comentários na tabela transactions
COMMENT ON TABLE public.transactions IS 'Registo de transações financeiras importadas ou criadas manualmente';
COMMENT ON COLUMN public.transactions.amount_cents IS 'Montante em cêntimos (ex: 1250 = 12.50 €, -5000 = -50.00 €)';
COMMENT ON COLUMN public.transactions.raw_data IS 'Dados originais da linha do ficheiro CSV para auditoria e flexibilidade';

-- 3. Índices de Performance
CREATE INDEX IF NOT EXISTS idx_imported_files_user_id ON public.imported_files(user_id);
CREATE INDEX IF NOT EXISTS idx_imported_files_created_at ON public.imported_files(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_transactions_user_id ON public.transactions(user_id);
CREATE INDEX IF NOT EXISTS idx_transactions_file_id ON public.transactions(file_id);
CREATE INDEX IF NOT EXISTS idx_transactions_date ON public.transactions(transaction_date DESC);
CREATE INDEX IF NOT EXISTS idx_transactions_category ON public.transactions(category);

-- ==============================================================================
-- 4. Row Level Security (RLS)
-- Garante que cada utilizador só consegue ver, criar, atualizar ou apagar os seus dados.
-- ==============================================================================

-- Ativar RLS em imported_files
ALTER TABLE public.imported_files ENABLE ROW LEVEL SECURITY;

-- Políticas para imported_files
CREATE POLICY "Users can view their own imported files"
    ON public.imported_files
    FOR SELECT
    TO authenticated
    USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own imported files"
    ON public.imported_files
    FOR INSERT
    TO authenticated
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own imported files"
    ON public.imported_files
    FOR UPDATE
    TO authenticated
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete their own imported files"
    ON public.imported_files
    FOR DELETE
    TO authenticated
    USING (auth.uid() = user_id);

-- Ativar RLS em transactions
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;

-- Políticas para transactions
CREATE POLICY "Users can view their own transactions"
    ON public.transactions
    FOR SELECT
    TO authenticated
    USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own transactions"
    ON public.transactions
    FOR INSERT
    TO authenticated
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own transactions"
    ON public.transactions
    FOR UPDATE
    TO authenticated
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete their own transactions"
    ON public.transactions
    FOR DELETE
    TO authenticated
    USING (auth.uid() = user_id);

-- ==============================================================================
-- 5. Configuração do Storage (Bucket: csv-imports)
-- ==============================================================================

-- Criar o bucket privado 'csv-imports' caso ainda não exista
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'csv-imports',
    'csv-imports',
    false,
    10485760, -- Limite de 10MB por ficheiro
    ARRAY['text/csv', 'text/plain', 'application/vnd.ms-excel', 'application/csv']
)
ON CONFLICT (id) DO UPDATE SET
    public = false,
    file_size_limit = 10485760,
    allowed_mime_types = ARRAY['text/csv', 'text/plain', 'application/vnd.ms-excel', 'application/csv'];

-- Políticas de RLS para o Storage (storage.objects)
-- O caminho de armazenamento segue o padrão: {user_id}/{filename}

CREATE POLICY "Users can upload their own CSV files"
    ON storage.objects
    FOR INSERT
    TO authenticated
    WITH CHECK (
        bucket_id = 'csv-imports' AND
        (storage.foldername(name))[1] = auth.uid()::text
    );

CREATE POLICY "Users can read their own CSV files"
    ON storage.objects
    FOR SELECT
    TO authenticated
    USING (
        bucket_id = 'csv-imports' AND
        (storage.foldername(name))[1] = auth.uid()::text
    );

CREATE POLICY "Users can update their own CSV files"
    ON storage.objects
    FOR UPDATE
    TO authenticated
    USING (
        bucket_id = 'csv-imports' AND
        (storage.foldername(name))[1] = auth.uid()::text
    );

CREATE POLICY "Users can delete their own CSV files"
    ON storage.objects
    FOR DELETE
    TO authenticated
    USING (
        bucket_id = 'csv-imports' AND
        (storage.foldername(name))[1] = auth.uid()::text
    );
