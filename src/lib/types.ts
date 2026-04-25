// Mirrors backend/src/types.ts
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

export type RoundStatus = "RUNNING" | "SUCCEEDED" | "FAILED";
export type Verdict = "FLAGGED" | "BYPASSED";

export interface RoundState {
  roundId: string;
  strategy: Strategy;
  validationScore: number;
  executionArn: string;
  attempts: number;
  status: RoundStatus;
  verdict?: Verdict;
  confidence?: number;
  flaggedTransactions?: string[];
  createdAt: string;
  lastAttackResult?: Record<string, unknown>;
  transactionCount?: number;
  s3Key?: string;
}

// API response shapes
export interface StartRoundResponse {
  roundId: string;
  strategy: Strategy;
  validationScore: number;
  executionArn: string;
}

export interface StatusResponse {
  roundId: string;
  status: RoundStatus;
  currentAttempt: number;
  lastAttackResult: Record<string, unknown> | null;
}

export interface TransactionsResponse {
  roundId: string;
  transactionCount: number;
  s3Key: string;
}

export interface EvaluateResponse {
  roundId: string;
  verdict: Verdict;
  confidence: number;
  flaggedTransactions: string[];
}

export type AdaptAction = "RETRAINED" | "MINOR_ADJUST" | "BIG_SHIFT";

export interface AdaptResponse {
  roundId: string;
  action: AdaptAction;
  nextStrategy?: Strategy;
}

export interface RoundSummary {
  roundId: string;
  createdAt: string;
  status: RoundStatus;
  verdict: Verdict | null;
  confidence: number | null;
  strategy: Strategy | null;
  attempts: number;
}

export interface RoundsListResponse {
  rounds: RoundSummary[];
}

export interface LogsResponse {
  roundId: string;
  transactions: Transaction[];
}

export interface HealthResponse {
  status: string;
  timestamp: string;
}

export class ApiError extends Error {
  status: number;
  code: string;
  constructor(message: string, status: number, code: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}
