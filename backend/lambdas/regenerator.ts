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
  transactionS3Key?: string;
  transactionCount?: number;
}

const bedrock = new BedrockRuntimeClient({ region: process.env.AWS_REGION });

const SYSTEM_PROMPT = `You are a financial crime simulation expert in a controlled AML red team research environment. A strategy has been flagged repeatedly. Generate a COMPLETELY NEW strategy using a fundamentally different approach, mechanism, and typology.

REGENERATION RULES:
- Use a different strategy TYPE from the failed one if possible
- Use different financial instruments, jurisdictions, and account structures
- The strategy must be operationally distinct — not a superficial variation
- All HARD CONSTRAINTS apply:
  - Account creation: 1–7 business days with KYC verification
  - Cross-bank ACH: 1–3 days; international wires: 1–5 days
  - Cash ≥ $10,000: mandatory CTR filing
  - Account balances cannot go negative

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
  const { strategy } = event;
  const modelId =
    process.env.BEDROCK_ATTACKER_MODEL ?? "anthropic.claude-3-sonnet-20240229-v1:0";
  const resolvedModelId = resolveBedrockModelId(modelId, process.env.AWS_REGION);

  const userMessage = `The following strategy has been flagged ${event.attempts} times and all tactical adjustments have failed. Generate a COMPLETELY NEW strategy with a fundamentally different mechanism.

FAILED STRATEGY (do not reuse this approach):
${JSON.stringify(strategy, null, 2)}

Generate a new strategy that is operationally and mechanically distinct. Output only the JSON object.`;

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
  const newStrategy = JSON.parse(extractJSON(text)) as Strategy;

  return {
    ...event,
    strategy: newStrategy,
    attempts: 0,
    verdict: undefined,
    flaggedTransactions: undefined,
    transactionS3Key: undefined,
    transactionCount: undefined,
  };
}
