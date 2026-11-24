# Aplicação de Finanças Pessoais

Aplicação web moderna para gestão e importação de extratos e finanças pessoais construída com **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, preparada para deploy gratuito na **Vercel** e integrada com a base de dados, autenticação e armazenamento de ficheiros do **Supabase**.

---

## 🚀 Tecnologias Utilizadas

- **Framework:** Next.js 16 (App Router)
- **Linguagem:** TypeScript
- **Estilização:** Tailwind CSS v4
- **Autenticação & Base de Dados:** Supabase Auth & PostgreSQL
- **Armazenamento de Ficheiros:** Supabase Storage (Bucket privado `csv-imports`)
- **Processamento de Ficheiros:** PapaParse (com módulo desacoplado e extensível)
- **Ícones:** Lucide React

---

## 📁 Estrutura do Projeto

```text
├── schema.sql                      # Script SQL completo (tabelas, RLS, índices e bucket de Storage)
├── .env.example                    # Exemplo das variáveis de ambiente necessárias
├── .env.local                      # Ficheiro de variáveis locais (substituir pelas tuas chaves)
├── src/
│   ├── app/
│   │   ├── actions/
│   │   │   └── finance.ts          # Server Actions para upload, edição e remoção de dados
│   │   ├── auth/
│   │   │   ├── actions.ts          # Server Actions de Login e Logout
│   │   │   └── callback/route.ts   # Handler para troca de código de sessão (Supabase Auth)
│   │   ├── login/
│   │   │   └── page.tsx            # Página de Login dedicada (sem registo público)
│   │   ├── globals.css             # Estilos globais e Tailwind CSS
│   │   ├── layout.tsx              # Layout raiz
│   │   └── page.tsx                # Dashboard principal protegido (área de upload, histórico e tabela)
│   ├── components/
│   │   ├── Navbar.tsx              # Barra de navegação com dados do utilizador e botão de Logout
│   │   ├── SummaryCards.tsx        # Métricas agregadas (saldo, receitas, despesas, volume)
│   │   ├── UploadArea.tsx          # Componente de drag & drop e envio de ficheiros CSV
│   │   ├── FileHistory.tsx         # Tabela de ficheiros enviados com histórico e opção de apagar
│   │   └── TransactionsTable.tsx   # Tabela de transações com pesquisa, filtros, edição, remoção e modal JSON
│   ├── lib/
│   │   ├── csv-parser.ts           # Módulo modular de parsing de CSV (preparado para layouts customizados)
│   │   ├── utils.ts                # Utilitários de formatação de moeda (€), datas e bytes
│   │   └── supabase/
│   │       ├── client.ts           # Cliente Supabase para Client Components (chaves públicas)
│   │       ├── server.ts           # Cliente Supabase para Server Components / Server Actions (cookies)
│   │       ├── admin.ts            # Cliente administrativo seguro com SUPABASE_SERVICE_ROLE_KEY
│   │       └── middleware.ts       # Validação e atualização de sessão
│   ├── middleware.ts               # Proteção de rotas privadas e redirecionamentos (/login)
│   └── types/
│       └── database.types.ts       # Tipagens TypeScript estritas da base de dados Supabase
```

---

## ⚙️ Configuração Inicial

### 1. Configurar o Supabase

1. Acede ao painel do [Supabase](https://supabase.com) e cria um novo projeto (ou seleciona um existente).
2. No menu lateral, acede ao **SQL Editor**.
3. Abre o ficheiro `schema.sql` deste projeto, copia todo o seu conteúdo, cola-o no SQL Editor do Supabase e clica em **Run**.
   - Isto criará a tabela `imported_files`.
   - Criará a tabela `transactions`.
   - Ativará **Row Level Security (RLS)** em ambas as tabelas (garantindo que cada utilizador só acede aos seus próprios dados).
   - Criará o bucket privado `csv-imports` no Supabase Storage e configurará as políticas de segurança de ficheiros.
4. No menu **Authentication > Users**, cria o teu primeiro utilizador com e-mail e palavra-passe (uma vez que o registo público está desativado por requisito de segurança).

### 2. Configurar as Variáveis de Ambiente

Copia o ficheiro `.env.example` para `.env.local` e preenche com os valores do teu projeto Supabase (**Project Settings > API**):

```bash
cp .env.example .env.local
```

Conteúdo do ficheiro `.env.local`:
```env
NEXT_PUBLIC_SUPABASE_URL=https://teu-projeto.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=tua-chave-anonima-publica
SUPABASE_SERVICE_ROLE_KEY=tua-chave-service-role-secreta
```

> **Atenção:** A variável `SUPABASE_SERVICE_ROLE_KEY` é apenas acessível no servidor (Node.js/Server Actions) e nunca é enviada ao navegador do cliente.

---

## 💻 Execução Local

```bash
# 1. Instalar dependências (já instaladas)
npm install

# 2. Executar o servidor de desenvolvimento
npm run dev

# 3. Compilar para produção
npm run build
```

Acede a `http://localhost:3000`. Se não estiveres autenticado, serás automaticamente redirecionado para a página `/login`.

---

## ☁️ Deploy Gratuito na Vercel

1. Envia o código para um repositório no **GitHub** ou **GitLab**.
2. Acede à [Vercel](https://vercel.com) e clica em **Add New... > Project**.
3. Importa o repositório da aplicação.
4. Na secção **Environment Variables**, adiciona as 3 variáveis:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
5. Clica em **Deploy**. O Next.js com App Router será detetado automaticamente.

---

## 🛠️ Personalização do CSV Parser (Próxima Etapa)

O ficheiro `src/lib/csv-parser.ts` está isolado e estruturado para permitir que definas facilmente o formato dos teus extratos bancários:

- **Sinónimos de Colunas (`COLUMN_SYNONYMS`):** Adiciona facilmente os cabeçalhos específicos do teu banco (ex.: `"Data Movimento"`, `"Descritivo"`, `"Valor Lançamento"`).
- **Formatação de Montantes (`parseAmountToCents`):** Suporta vírgulas, pontos, valores negativos entre parêntesis ou campos de débito/crédito separados.
- **Formatação de Datas (`parseDateToISO`):** Converte automaticamente formatos europeus `DD/MM/AAAA` ou internacionais para `AAAA-MM-DD`.
- **Regras de Categorização (`categorizeTransaction`):** Permite adicionar regras condicionais para categorizar automaticamente lojas, serviços ou despesas correntes.
- **Auditoria de Dados (`raw_data`):** Cada linha preserva o objeto original no campo `raw_data`, permitindo inspecionar todos os campos adicionais que o banco forneça.
