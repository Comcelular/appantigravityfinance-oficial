export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type UserRole = "ADMIN" | "USER";
export type ThemePreference = "light" | "dark";
export type InvitationStatus = "PENDING" | "ACCEPTED" | "REVOKED";
export type SourceType = "BANK" | "CARD";
export type CategoryType = "EXPENSE" | "INCOME" | "BOTH";
export type TransactionNature =
  | "INCOME"
  | "EXPENSE"
  | "CARD_PAYMENT"
  | "GOAL_DEPOSIT"
  | "GOAL_WITHDRAWAL";
export type ChartType = "LINE" | "BAR" | "PIE" | "AREA" | "KPI";

export type Profile = {
  id: string;
  email: string;
  full_name: string | null;
  role: UserRole;
  theme_preference: ThemePreference;
  created_at: string;
};

export type Invitation = {
  id: string;
  invited_by: string;
  email: string;
  token: string;
  status: InvitationStatus;
  expires_at: string;
  created_at: string;
};

export type ImportBatch = {
  id: string;
  user_id: string;
  file_name: string;
  source_type: SourceType;
  period_start: string | null;
  period_end: string | null;
  total_imported: number;
  total_duplicates_skipped: number;
  created_at: string;
};

export type Category = {
  id: string;
  user_id: string;
  name: string;
  icon: string;
  color: string;
  type: CategoryType;
  monthly_budget_limit: number | null;
  created_at: string;
};

export type Goal = {
  id: string;
  user_id: string;
  name: string;
  target_amount: number;
  current_amount: number;
  deadline: string | null;
  color: string;
  icon: string;
  created_at: string;
};

export type MerchantRule = {
  id: string;
  user_id: string;
  match_pattern: string;
  clean_display_name: string | null;
  target_category_id: string | null;
  target_goal_id: string | null;
  target_nature: TransactionNature | null;
  is_recurring: boolean;
  created_at: string;
};

export type Transaction = {
  id: string;
  user_id: string;
  import_batch_id: string | null;
  category_id: string | null;
  goal_id: string | null;
  source_type: SourceType;
  nature: TransactionNature;
  posting_date: string;
  value_date: string | null;
  raw_description: string;
  clean_merchant: string;
  amount: number;
  notes: string | null;
  is_recurring: boolean;
  unique_hash: string;
  created_at: string;
};

export type DashboardWidget = {
  id: string;
  user_id: string;
  title: string;
  metric_type: string;
  chart_type: ChartType;
  config_json: Json;
  position: number;
  created_at: string;
};

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: Profile;
        Insert: {
          id: string;
          email: string;
          full_name?: string | null;
          role?: UserRole;
          theme_preference?: ThemePreference;
          created_at?: string;
        };
        Update: {
          email?: string;
          full_name?: string | null;
          role?: UserRole;
          theme_preference?: ThemePreference;
        };
        Relationships: [];
      };
      invitations: {
        Row: Invitation;
        Insert: {
          id?: string;
          invited_by: string;
          email: string;
          token: string;
          status?: InvitationStatus;
          expires_at: string;
          created_at?: string;
        };
        Update: {
          email?: string;
          token?: string;
          status?: InvitationStatus;
          expires_at?: string;
        };
        Relationships: [];
      };
      import_batches: {
        Row: ImportBatch;
        Insert: {
          id?: string;
          user_id: string;
          file_name: string;
          source_type: SourceType;
          period_start?: string | null;
          period_end?: string | null;
          total_imported?: number;
          total_duplicates_skipped?: number;
          created_at?: string;
        };
        Update: {
          file_name?: string;
          source_type?: SourceType;
          period_start?: string | null;
          period_end?: string | null;
          total_imported?: number;
          total_duplicates_skipped?: number;
        };
        Relationships: [];
      };
      categories: {
        Row: Category;
        Insert: {
          id?: string;
          user_id: string;
          name: string;
          icon?: string;
          color?: string;
          type?: CategoryType;
          monthly_budget_limit?: number | null;
          created_at?: string;
        };
        Update: {
          name?: string;
          icon?: string;
          color?: string;
          type?: CategoryType;
          monthly_budget_limit?: number | null;
        };
        Relationships: [];
      };
      goals: {
        Row: Goal;
        Insert: {
          id?: string;
          user_id: string;
          name: string;
          target_amount: number;
          current_amount?: number;
          deadline?: string | null;
          color?: string;
          icon?: string;
          created_at?: string;
        };
        Update: {
          name?: string;
          target_amount?: number;
          current_amount?: number;
          deadline?: string | null;
          color?: string;
          icon?: string;
        };
        Relationships: [];
      };
      merchant_rules: {
        Row: MerchantRule;
        Insert: {
          id?: string;
          user_id: string;
          match_pattern: string;
          clean_display_name?: string | null;
          target_category_id?: string | null;
          target_goal_id?: string | null;
          target_nature?: TransactionNature | null;
          is_recurring?: boolean;
          created_at?: string;
        };
        Update: {
          match_pattern?: string;
          clean_display_name?: string | null;
          target_category_id?: string | null;
          target_goal_id?: string | null;
          target_nature?: TransactionNature | null;
          is_recurring?: boolean;
        };
        Relationships: [];
      };
      transactions: {
        Row: Transaction;
        Insert: {
          id?: string;
          user_id: string;
          import_batch_id?: string | null;
          category_id?: string | null;
          goal_id?: string | null;
          source_type: SourceType;
          nature: TransactionNature;
          posting_date: string;
          value_date?: string | null;
          raw_description: string;
          clean_merchant: string;
          amount: number;
          notes?: string | null;
          is_recurring?: boolean;
          unique_hash: string;
          created_at?: string;
        };
        Update: {
          import_batch_id?: string | null;
          category_id?: string | null;
          goal_id?: string | null;
          source_type?: SourceType;
          nature?: TransactionNature;
          posting_date?: string;
          value_date?: string | null;
          raw_description?: string;
          clean_merchant?: string;
          amount?: number;
          notes?: string | null;
          is_recurring?: boolean;
          unique_hash?: string;
        };
        Relationships: [];
      };
      dashboard_widgets: {
        Row: DashboardWidget;
        Insert: {
          id?: string;
          user_id: string;
          title: string;
          metric_type: string;
          chart_type: ChartType;
          config_json?: Json;
          position?: number;
          created_at?: string;
        };
        Update: {
          title?: string;
          metric_type?: string;
          chart_type?: ChartType;
          config_json?: Json;
          position?: number;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      is_admin: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};
