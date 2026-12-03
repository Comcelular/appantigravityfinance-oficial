-- ==============================================================================
-- FASE 1: Migração Completa - Aplicação de Finanças Pessoais (Supabase / PostgreSQL)
-- ==============================================================================
-- Inclui:
-- 1. profiles (com trigger automático em auth.users + backfill para contas existentes)
-- 2. invitations
-- 3. import_batches
-- 4. categories
-- 5. goals
-- 6. merchant_rules
-- 7. transactions (com ON DELETE CASCADE em import_batch_id e unique_hash por user_id)
-- 8. dashboard_widgets
-- 9. Políticas RLS em todas as tabelas e Storage bucket 'csv-imports'
-- ==============================================================================

-- Extensão necessária para gen_random_uuid() caso não esteja ativa
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Remover tabelas legadas do esboço inicial (caso existam)
DROP TABLE IF EXISTS public.transactions CASCADE;
DROP TABLE IF EXISTS public.imported_files CASCADE;

-- ==============================================================================
-- 1. Tabela: profiles
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    email TEXT NOT NULL,
    full_name TEXT,
    role TEXT NOT NULL DEFAULT 'USER' CHECK (role IN ('ADMIN', 'USER')),
    theme_preference TEXT NOT NULL DEFAULT 'light' CHECK (theme_preference IN ('light', 'dark')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

COMMENT ON TABLE public.profiles IS 'Perfis de utilizadores vinculados ao auth.users';

-- Função auxiliar segura para verificar se o utilizador autenticado é ADMIN (evita recursão RLS)
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.profiles
        WHERE id = auth.uid()
          AND role = 'ADMIN'
    );
$$;

-- Trigger para criar perfil automaticamente quando um utilizador é criado em auth.users
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    INSERT INTO public.profiles (id, email, full_name, role, theme_preference)
    VALUES (
        NEW.id,
        COALESCE(NEW.email, ''),
        COALESCE(NEW.raw_user_meta_data ->> 'full_name', NEW.raw_user_meta_data ->> 'name'),
        'USER',
        'light'
    )
    ON CONFLICT (id) DO NOTHING;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW
    EXECUTE FUNCTION public.handle_new_user();

-- Backfill seguro para utilizadores já existentes em auth.users antes desta migração
INSERT INTO public.profiles (id, email, full_name, role, theme_preference)
SELECT
    u.id,
    COALESCE(u.email, ''),
    COALESCE(u.raw_user_meta_data ->> 'full_name', u.raw_user_meta_data ->> 'name'),
    'USER',
    'light'
FROM auth.users u
ON CONFLICT (id) DO NOTHING;

-- ==============================================================================
-- 2. Tabela: invitations
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.invitations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    invited_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    email TEXT NOT NULL,
    token TEXT NOT NULL UNIQUE,
    status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'ACCEPTED', 'REVOKED')),
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

COMMENT ON TABLE public.invitations IS 'Convites emitidos para novos utilizadores da aplicação';

-- ==============================================================================
-- 3. Tabela: import_batches
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.import_batches (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    file_name TEXT NOT NULL,
    source_type TEXT NOT NULL CHECK (source_type IN ('BANK', 'CARD')),
    period_start DATE,
    period_end DATE,
    total_imported INTEGER NOT NULL DEFAULT 0 CHECK (total_imported >= 0),
    total_duplicates_skipped INTEGER NOT NULL DEFAULT 0 CHECK (total_duplicates_skipped >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

COMMENT ON TABLE public.import_batches IS 'Histórico de lotes de ficheiros CSV/XLSX importados';

-- ==============================================================================
-- 4. Tabela: categories
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    icon TEXT NOT NULL DEFAULT 'tag',
    color TEXT NOT NULL DEFAULT '#10B981',
    type TEXT NOT NULL DEFAULT 'EXPENSE' CHECK (type IN ('EXPENSE', 'INCOME', 'BOTH')),
    monthly_budget_limit NUMERIC(12, 2) CHECK (monthly_budget_limit IS NULL OR monthly_budget_limit >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

COMMENT ON TABLE public.categories IS 'Categorias financeiras personalizadas por utilizador com teto orçamental mensal';

-- ==============================================================================
-- 5. Tabela: goals
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.goals (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    target_amount NUMERIC(12, 2) NOT NULL CHECK (target_amount > 0),
    current_amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (current_amount >= 0),
    deadline DATE,
    color TEXT NOT NULL DEFAULT '#10B981',
    icon TEXT NOT NULL DEFAULT 'piggy-bank',
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

COMMENT ON TABLE public.goals IS 'Metas financeiras e caixas de poupança do utilizador';

-- ==============================================================================
-- 6. Tabela: merchant_rules
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.merchant_rules (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    match_pattern TEXT NOT NULL,
    clean_display_name TEXT,
    target_category_id UUID REFERENCES public.categories(id) ON DELETE SET NULL,
    target_goal_id UUID REFERENCES public.goals(id) ON DELETE SET NULL,
    target_nature TEXT CHECK (
        target_nature IS NULL
        OR target_nature IN ('INCOME', 'EXPENSE', 'CARD_PAYMENT', 'GOAL_DEPOSIT', 'GOAL_WITHDRAWAL')
    ),
    is_recurring BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

COMMENT ON TABLE public.merchant_rules IS 'Motor de reconhecimento de padrões para limpar nomes, categorizar e associar metas';

-- ==============================================================================
-- 7. Tabela: transactions
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    import_batch_id UUID REFERENCES public.import_batches(id) ON DELETE CASCADE,
    category_id UUID REFERENCES public.categories(id) ON DELETE SET NULL,
    goal_id UUID REFERENCES public.goals(id) ON DELETE SET NULL,
    source_type TEXT NOT NULL CHECK (source_type IN ('BANK', 'CARD')),
    nature TEXT NOT NULL CHECK (nature IN ('INCOME', 'EXPENSE', 'CARD_PAYMENT', 'GOAL_DEPOSIT', 'GOAL_WITHDRAWAL')),
    posting_date DATE NOT NULL,
    value_date DATE,
    raw_description TEXT NOT NULL,
    clean_merchant TEXT NOT NULL,
    amount NUMERIC(12, 2) NOT NULL CHECK (amount >= 0),
    notes TEXT,
    is_recurring BOOLEAN NOT NULL DEFAULT false,
    unique_hash TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT uq_transactions_user_unique_hash UNIQUE (user_id, unique_hash)
);

COMMENT ON TABLE public.transactions IS 'Movimentos financeiros normalizados com valor absoluto positivo e sentido em nature';
COMMENT ON COLUMN public.transactions.import_batch_id IS 'Referência ao lote importado com ON DELETE CASCADE obrigatório';
COMMENT ON COLUMN public.transactions.amount IS 'Valor absoluto positivo; o sentido financeiro é definido por nature';

-- ==============================================================================
-- 8. Tabela: dashboard_widgets
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.dashboard_widgets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    metric_type TEXT NOT NULL,
    chart_type TEXT NOT NULL CHECK (chart_type IN ('LINE', 'BAR', 'PIE', 'AREA', 'KPI')),
    config_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    position INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

COMMENT ON TABLE public.dashboard_widgets IS 'Configuração de cards e gráficos customizáveis do dashboard';

-- ==============================================================================
-- 9. Índices de Performance
-- ==============================================================================
CREATE INDEX IF NOT EXISTS idx_invitations_invited_by ON public.invitations(invited_by);
CREATE INDEX IF NOT EXISTS idx_invitations_email ON public.invitations(email);

CREATE INDEX IF NOT EXISTS idx_import_batches_user_id ON public.import_batches(user_id);
CREATE INDEX IF NOT EXISTS idx_import_batches_created_at ON public.import_batches(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_categories_user_id ON public.categories(user_id);

CREATE INDEX IF NOT EXISTS idx_goals_user_id ON public.goals(user_id);

CREATE INDEX IF NOT EXISTS idx_merchant_rules_user_id ON public.merchant_rules(user_id);

CREATE INDEX IF NOT EXISTS idx_transactions_user_id ON public.transactions(user_id);
CREATE INDEX IF NOT EXISTS idx_transactions_batch_id ON public.transactions(import_batch_id);
CREATE INDEX IF NOT EXISTS idx_transactions_category_id ON public.transactions(category_id);
CREATE INDEX IF NOT EXISTS idx_transactions_goal_id ON public.transactions(goal_id);
CREATE INDEX IF NOT EXISTS idx_transactions_posting_date ON public.transactions(user_id, posting_date DESC);
CREATE INDEX IF NOT EXISTS idx_transactions_source_nature ON public.transactions(user_id, source_type, nature);

CREATE INDEX IF NOT EXISTS idx_dashboard_widgets_user_pos ON public.dashboard_widgets(user_id, position);

-- ==============================================================================
-- 10. Row Level Security (RLS)
-- ==============================================================================

-- profiles
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own profile or admin all" ON public.profiles;
CREATE POLICY "Users can view own profile or admin all"
    ON public.profiles FOR SELECT
    TO authenticated
    USING (auth.uid() = id OR public.is_admin());

DROP POLICY IF EXISTS "Users can insert own profile" ON public.profiles;
CREATE POLICY "Users can insert own profile"
    ON public.profiles FOR INSERT
    TO authenticated
    WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
CREATE POLICY "Users can update own profile"
    ON public.profiles FOR UPDATE
    TO authenticated
    USING (auth.uid() = id)
    WITH CHECK (
        auth.uid() = id
        AND (
            public.is_admin()
            OR role = (SELECT p.role FROM public.profiles p WHERE p.id = auth.uid())
        )
    );

-- invitations
ALTER TABLE public.invitations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own invitations or admin all" ON public.invitations;
CREATE POLICY "Users can view own invitations or admin all"
    ON public.invitations FOR SELECT
    TO authenticated
    USING (invited_by = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "Users can create invitations" ON public.invitations;
CREATE POLICY "Users can create invitations"
    ON public.invitations FOR INSERT
    TO authenticated
    WITH CHECK (invited_by = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "Users can update own invitations or admin all" ON public.invitations;
CREATE POLICY "Users can update own invitations or admin all"
    ON public.invitations FOR UPDATE
    TO authenticated
    USING (invited_by = auth.uid() OR public.is_admin())
    WITH CHECK (invited_by = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "Users can delete own invitations or admin all" ON public.invitations;
CREATE POLICY "Users can delete own invitations or admin all"
    ON public.invitations FOR DELETE
    TO authenticated
    USING (invited_by = auth.uid() OR public.is_admin());

-- import_batches
ALTER TABLE public.import_batches ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage own import_batches" ON public.import_batches;
CREATE POLICY "Users manage own import_batches"
    ON public.import_batches FOR ALL
    TO authenticated
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

-- categories
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage own categories" ON public.categories;
CREATE POLICY "Users manage own categories"
    ON public.categories FOR ALL
    TO authenticated
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

-- goals
ALTER TABLE public.goals ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage own goals" ON public.goals;
CREATE POLICY "Users manage own goals"
    ON public.goals FOR ALL
    TO authenticated
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

-- merchant_rules
ALTER TABLE public.merchant_rules ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage own merchant_rules" ON public.merchant_rules;
CREATE POLICY "Users manage own merchant_rules"
    ON public.merchant_rules FOR ALL
    TO authenticated
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

-- transactions
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage own transactions" ON public.transactions;
CREATE POLICY "Users manage own transactions"
    ON public.transactions FOR ALL
    TO authenticated
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

-- dashboard_widgets
ALTER TABLE public.dashboard_widgets ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage own dashboard_widgets" ON public.dashboard_widgets;
CREATE POLICY "Users manage own dashboard_widgets"
    ON public.dashboard_widgets FOR ALL
    TO authenticated
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

-- ==============================================================================
-- 11. Storage (Bucket privado: csv-imports)
-- ==============================================================================
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'csv-imports',
    'csv-imports',
    false,
    10485760, -- 10 MB
    ARRAY[
        'text/csv',
        'text/plain',
        'application/vnd.ms-excel',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'application/csv'
    ]
)
ON CONFLICT (id) DO UPDATE SET
    public = false,
    file_size_limit = 10485760,
    allowed_mime_types = ARRAY[
        'text/csv',
        'text/plain',
        'application/vnd.ms-excel',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'application/csv'
    ];

DROP POLICY IF EXISTS "Users can upload their own CSV files" ON storage.objects;
CREATE POLICY "Users can upload their own CSV files"
    ON storage.objects FOR INSERT
    TO authenticated
    WITH CHECK (
        bucket_id = 'csv-imports'
        AND (storage.foldername(name))[1] = auth.uid()::text
    );

DROP POLICY IF EXISTS "Users can read their own CSV files" ON storage.objects;
CREATE POLICY "Users can read their own CSV files"
    ON storage.objects FOR SELECT
    TO authenticated
    USING (
        bucket_id = 'csv-imports'
        AND (storage.foldername(name))[1] = auth.uid()::text
    );

DROP POLICY IF EXISTS "Users can update their own CSV files" ON storage.objects;
CREATE POLICY "Users can update their own CSV files"
    ON storage.objects FOR UPDATE
    TO authenticated
    USING (
        bucket_id = 'csv-imports'
        AND (storage.foldername(name))[1] = auth.uid()::text
    );

DROP POLICY IF EXISTS "Users can delete their own CSV files" ON storage.objects;
CREATE POLICY "Users can delete their own CSV files"
    ON storage.objects FOR DELETE
    TO authenticated
    USING (
        bucket_id = 'csv-imports'
        AND (storage.foldername(name))[1] = auth.uid()::text
    );
