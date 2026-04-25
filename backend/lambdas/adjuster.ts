import {
  BedrockRuntimeClient,
  InvokeModelCommand,
} from "@aws-sdk/client-bedrock-runtime";
import { resolveBedrockModelId } from "../src/services/bedrock-model.js";

interface Strategy {
  strategyName: string;
  type: string;
  steps: string[];
  riskLevel: string;
}

interface StepFunctionsPayload {
  roundId: string;
  strategy: Strategy;
  attempts: number;
  verdict?: string;
  flaggedTransactions?: string[];
}

const bedrock = new BedrockRuntimeClient({ region: process.env.AWS_REGION });

const SYSTEM_PROMPT = `You are a financial crime simulation expert in a controlled AML red team research environment. You receive a money laundering strategy that was FLAGGED by the defender ML model. Your task is to make targeted tactical adjustments to reduce detection surface while preserving the core mechanism.

ADJUSTMENT RULES:
- Preserve the fundamental approach (same strategy type, same general flow)
- Make tactical changes: timing patterns, amounts, hop count, jurisdictions, or transaction types
- Do not introduce operationally impossible elements
- Account creation: 1–7 business days; cross-bank ACH: 1–3 days; international wires: 1–5 days
- Cash ≥ $10,000 triggers CTR; account balances cannot go negative

Output ONLY valid JSON:
{
  "strategyName": "string",
  "type": "LAYERING | SMURFING | SHELL_COMPANY | TRADE_BASED | CRYPTO_MIXING | REAL_ESTATE | LOAN_BACK",
  "steps": ["string"],
  "riskLevel": "LOW | MEDIUM | HIGH | CRITICAL"
}`;

function extractJSON(text: string): string {
  const block = text.match(/```(?:json)?\s*\n?([\s\S]*?)\n?\s*```/);
  if (block?.[1]) return block[1].trim();
  const match = text.match(/\{[\s\S]*\}/);
  if (match) return match[0].trim();
  throw new Error("No JSON in Bedrock response");
}

export async function handler(event: StepFunctionsPayload): Promise<StepFunctionsPayload> {
  const { strategy, flaggedTransactions = [] } = event;
  const modelId =
    process.env.BEDROCK_ATTACKER_MODEL ?? "anthropic.claude-3-sonnet-20240229-v1:0";
  const resolvedModelId = resolveBedrockModelId(modelId, process.env.AWS_REGION);

  const userMessage = `This strategy was FLAGGED by the AML defender. Make tactical adjustments to reduce detection while preserving the core mechanism.

CURRENT STRATEGY:
${JSON.stringify(strategy, null, 2)}

FLAGGED TRANSACTIONS: ${flaggedTransactions.slice(0, 20).join(", ")}${flaggedTransactions.length > 20 ? ` ... and ${flaggedTransactions.length - 20} more` : ""}

Adjust the strategy to avoid detection. Output only the JSON object.`;

  const response = await bedrock.send(
    new InvokeModelCommand({
      modelId: resolvedModelId,
      contentType: "application/json",
      accept: "application/json",
      body: JSON.stringify({
        anthropic_version: "bedrock-2023-05-31",
        max_tokens: 2048,
        system: SYSTEM_PROMPT,
        messages: [{ role: "user", content: userMessage }],
      }),
    })
  );

  const body = JSON.parse(new TextDecoder().decode(response.body)) as {
    content: Array<{ type: string; text: string }>;
  };
  const text = body.content.find((c) => c.type === "text")?.text ?? "";
  const updatedStrategy = JSON.parse(extractJSON(text)) as Strategy;

  return {
    ...event,
    strategy: updatedStrategy,
    attempts: event.attempts + 1,
    verdict: undefined,
    flaggedTransactions: undefined,
  };
}
