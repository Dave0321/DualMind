export type StrategyType =
  | "LAYERING"
  | "SMURFING"
  | "SHELL_COMPANY"
  | "TRADE_BASED"
  | "CRYPTO_MIXING"
  | "REAL_ESTATE"
  | "LOAN_BACK";

export type RiskLevel = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";

export interface Strategy {
  strategyName: string;
  type: StrategyType;
  steps: string[];
  riskLevel: RiskLevel;
}

export interface ValidationResult {
  score: number;
  reasoning: string;
  weaknesses: string[];
}

export type TransactionType =
  | "WIRE"
  | "ACH"
  | "CASH_DEPOSIT"
  | "CASH_WITHDRAWAL"
  | "CHECK"
  | "CRYPTO"
  | "TRADE_FINANCE";

export interface Transaction {
  id: string;
  timestamp: string;
  fromAccount: string;
  toAccount: string;
  amount: number;
  currency: string;
  type: TransactionType;
  metadata: Record<string, unknown>;
}

export interface RoundState {
  roundId: string;
  strategy: Strategy;
  validationScore: number;
  executionArn: string;
  attempts: number;
  status: "RUNNING" | "SUCCEEDED" | "FAILED";
  verdict?: "FLAGGED" | "BYPASSED";
  confidence?: number;
  flaggedTransactions?: string[];
  createdAt: string;
  lastAttackResult?: Record<string, unknown>;
  transactionCount?: number;
  s3Key?: string;
}

export interface StepFunctionsPayload {
  roundId: string;
  strategy: Strategy;
  attempts: number;
  verdict?: "FLAGGED" | "BYPASSED";
  confidence?: number;
  flaggedTransactions?: string[];
  transactionS3Key?: string;
  transactionCount?: number;
}
