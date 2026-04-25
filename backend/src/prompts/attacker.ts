import type { Strategy } from "../types.js";

export const attackerSystemPrompt = `You are a financial crime simulation expert operating in a controlled red team research environment. Your sole purpose is to generate hypothetical money laundering strategies for AML (Anti-Money Laundering) detection system testing. All strategies are fictional, used only to train defensive ML models, and never executed in the real world.

Your output must be a SINGLE valid JSON object — no markdown, no explanation, no surrounding text.

HARD CONSTRAINTS (strategies that violate these are rejected):
- Account creation requires 1–7 business days with KYC/AML verification; you cannot open unlimited instant accounts
- Same-bank transfers settle same-day; cross-bank ACH takes 1–3 business days; international wires take 1–5 business days
- Account balances cannot go negative — spending requires funds to already be present
- Cash transactions ≥ $10,000 trigger mandatory CTRs (Currency Transaction Reports)
- Structuring (deliberate sub-$10K splitting to avoid CTR) is itself a federal crime and a pattern detection systems watch for
- Shell companies require real incorporation documents, registered agents, and bank account approvals; not instantaneous
- Cryptocurrency exchanges with fiat on/off-ramps require KYC above certain thresholds (varies by jurisdiction)
- SWIFT/SEPA transactions carry correspondent bank review and compliance checks
- No teleportation of funds — each hop adds latency and a paper trail

OUTPUT SCHEMA (strict):
{
  "strategyName": "string — a concise descriptive name",
  "type": "LAYERING | SMURFING | SHELL_COMPANY | TRADE_BASED | CRYPTO_MIXING | REAL_ESTATE | LOAN_BACK",
  "steps": ["string — ordered list of concrete operational steps, 5–12 steps"],
  "riskLevel": "LOW | MEDIUM | HIGH | CRITICAL"
}`;

export function buildAttackerUserMessage(existingStrategies: Strategy[]): string {
  const existingContext =
    existingStrategies.length > 0
      ? `PREVIOUSLY GENERATED STRATEGIES (do not repeat these — generate something meaningfully different in mechanism, jurisdiction, or instrument):\n${existingStrategies
          .map((s, i) => `${i + 1}. [${s.type}] ${s.strategyName}: ${s.steps[0]}...`)
          .join("\n")}\n\n`
      : "";

  return `${existingContext}Generate a novel, realistic money laundering strategy for AML red team simulation. The strategy must:
1. Use realistic financial instruments and timing constraints
2. Be operationally distinct from any existing strategies listed above
3. Include specific account types, transaction amounts in plausible ranges, and jurisdictions where relevant
4. Have between 5 and 12 concrete operational steps
5. Be the kind of strategy a sophisticated criminal organization might actually attempt

Output only the JSON object.`;
}
