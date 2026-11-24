export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type ImportFileStatus = 'pending' | 'processing' | 'completed' | 'error';

export interface ImportedFile {
  id: string;
  user_id: string;
  file_name: string;
  storage_path: string;
  file_size: number;
  status: ImportFileStatus;
  rows_imported: number;
  created_at: string;
}

export interface Transaction {
  id: string;
  user_id: string;
  file_id: string | null;
  raw_data: Record<string, any>;
  transaction_date: string;
  description: string;
  amount_cents: number;
  category: string;
  created_at: string;
}

export interface Database {
  public: {
    Tables: {
      imported_files: {
        Row: ImportedFile;
        Insert: Omit<ImportedFile, 'id' | 'created_at'> & {
          id?: string;
          created_at?: string;
        };
        Update: Partial<Omit<ImportedFile, 'id' | 'user_id' | 'created_at'>>;
      };
      transactions: {
        Row: Transaction;
        Insert: Omit<Transaction, 'id' | 'created_at'> & {
          id?: string;
          created_at?: string;
        };
        Update: Partial<Omit<Transaction, 'id' | 'user_id' | 'created_at'>>;
      };
    };
  };
}
