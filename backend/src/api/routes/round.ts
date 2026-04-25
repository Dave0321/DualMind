import { Router } from "express";
import { v4 as uuidv4 } from "uuid";
import { invokeModel } from "../../services/bedrock.js";
import { putObject, getObject, listObjects } from "../../services/s3.js";
import { startExecution, getExecutionStatus, isLocalExecution } from "../../services/stepfunctions.js";
import { evaluateTransactions, startPipelineExecution } from "../../services/sagemaker.js";
import { invokeLambda } from "../../services/lambda.js";
import { handler as localTxGenerator } from "../../../lambdas/transactionGenerator.js";
import {
  attackerSystemPrompt,
  buildAttackerUserMessage,
} from "../../prompts/attacker.js";
import {
  validatorSystemPrompt,
  buildValidatorUserMessage,
} from "../../prompts/validator.js";
import {
  adjusterSystemPrompt,
  buildAdjusterUserMessage,
} from "../../prompts/adjuster.js";
import {
  regeneratorSystemPrompt,
  buildRegeneratorUserMessage,
} from "../../prompts/regenerator.js";
import type { RoundState, Strategy, ValidationResult, Transaction } from "../../types.js";
import { toApiError } from "../../utils/api-error.js";

const router = Router();

function extractJSON(text: string): string {
  const codeBlock = text.match(/```(?:json)?\s*\n?([\s\S]*?)\n?\s*```/);
  if (codeBlock?.[1]) return codeBlock[1].trim();
  const jsonMatch = text.match(/\{[\s\S]*\}/);
  if (jsonMatch) return jsonMatch[0].trim();
  throw new Error(`No JSON found in LLM response. First 300 chars: ${text.substring(0, 300)}`);
}

// POST /api/round/start
router.post("/start", async (_req, res) => {
  try {
    const roundId = uuidv4();

    // Load last 5 strategies for context
    let existingStrategies: Strategy[] = [];
    try {
      const keys = await listObjects("strategies/");
      const recentKeys = keys.filter((k) => k.endsWith(".json")).slice(-5);
      const states = await Promise.all(
        recentKeys.map((k) => getObject<RoundState>(k).catch(() => null))
      );
      existingStrategies = states
        .filter((s): s is RoundState => s !== null)
        .map((s) => s.strategy);
    } catch {
      // no prior strategies — first run
    }

    // Generate strategy with attacker LLM
    const rawStrategy = await invokeModel(
      process.env.BEDROCK_ATTACKER_MODEL ?? "anthropic.claude-3-sonnet-20240229-v1:0",
      attackerSystemPrompt,
      buildAttackerUserMessage(existingStrategies)
    );
    const strategy = JSON.parse(extractJSON(rawStrategy)) as Strategy;

    // Validate strategy with validator LLM
    const rawValidation = await invokeModel(
      process.env.BEDROCK_VALIDATOR_MODEL ?? "anthropic.claude-3-sonnet-20240229-v1:0",
      validatorSystemPrompt,
      buildValidatorUserMessage(strategy)
    );
    const validation = JSON.parse(extractJSON(rawValidation)) as ValidationResult;

    if (validation.score < 0.6) {
      return res.status(422).json({
        error: `Validation score ${validation.score} is below the minimum threshold of 0.6`,
        code: "VALIDATION_SCORE_TOO_LOW",
        validation,
      });
    }

    // Start Step Functions execution
    const { executionArn } = await startExecution({ roundId, strategy, attempts: 0 });

    // Persist round state
    const roundState: RoundState = {
      roundId,
      strategy,
      validationScore: validation.score,
      executionArn,
      attempts: 0,
      status: "RUNNING",
      createdAt: new Date().toISOString(),
    };
    await putObject(`strategies/${roundId}.json`, roundState);

    return res.status(201).json({
      roundId,
      strategy,
      validationScore: validation.score,
      executionArn,
    });
  } catch (error: unknown) {
    const apiError = toApiError(error);
    return res.status(apiError.status).json(apiError.body);
  }
});

// GET /api/round/:roundId/status
router.get("/:roundId/status", async (req, res) => {
  try {
    const { roundId } = req.params;
    let roundState: RoundState;
    try {
      roundState = await getObject<RoundState>(`strategies/${roundId}.json`);
    } catch {
      return res.status(404).json({ error: "Round not found", code: "ROUND_NOT_FOUND" });
    }

    let status: "RUNNING" | "SUCCEEDED" | "FAILED";

    if (isLocalExecution(roundState.executionArn)) {
      // Local mode — status is managed directly in S3 state
      status = roundState.status;
    } else {
      const execution = await getExecutionStatus(roundState.executionArn);
      if (execution.status === "RUNNING" || execution.status === "PENDING") {
        status = "RUNNING";
      } else if (execution.status === "SUCCEEDED") {
        status = "SUCCEEDED";
      } else {
        status = "FAILED";
      }
      if (roundState.status !== status) {
        roundState.status = status;
        await putObject(`strategies/${roundId}.json`, roundState).catch(() => {});
      }
    }

    return res.json({
      roundId,
      status,
      currentAttempt: roundState.attempts,
      lastAttackResult: roundState.lastAttackResult ?? null,
    });
  } catch (error: unknown) {
    const apiError = toApiError(error);
    return res.status(apiError.status).json(apiError.body);
  }
});

// POST /api/round/:roundId/transactions
router.post("/:roundId/transactions", async (req, res) => {
  try {
    const { roundId } = req.params;
    let roundState: RoundState;
    try {
      roundState = await getObject<RoundState>(`strategies/${roundId}.json`);
    } catch {
      return res.status(404).json({ error: "Round not found", code: "ROUND_NOT_FOUND" });
    }

    const lambdaName = process.env.TRANSACTION_LAMBDA_NAME;
    let result: { transactionCount: number; s3Key: string };

    if (lambdaName) {
      result = (await invokeLambda(lambdaName, {
        roundId,
        strategy: roundState.strategy,
      })) as { transactionCount: number; s3Key: string };
    } else {
      // Local dev — run generator in-process
      result = await localTxGenerator({ roundId, strategy: roundState.strategy });
    }

    roundState.transactionCount = result.transactionCount;
    roundState.s3Key = result.s3Key;
    await putObject(`strategies/${roundId}.json`, roundState);

    return res.json({
      roundId,
      transactionCount: result.transactionCount,
      s3Key: result.s3Key,
    });
  } catch (error: unknown) {
    const apiError = toApiError(error);
    return res.status(apiError.status).json(apiError.body);
  }
});

// POST /api/round/:roundId/evaluate
router.post("/:roundId/evaluate", async (req, res) => {
  try {
    const { roundId } = req.params;
    let roundState: RoundState;
    try {
      roundState = await getObject<RoundState>(`strategies/${roundId}.json`);
    } catch {
      return res.status(404).json({ error: "Round not found", code: "ROUND_NOT_FOUND" });
    }

    if (!roundState.s3Key) {
      return res.status(400).json({
        error: "No transactions generated for this round yet. Call POST /transactions first.",
        code: "NO_TRANSACTIONS",
      });
    }

    const txData = await getObject<{ transactions: Transaction[] }>(roundState.s3Key);
    const result = await evaluateTransactions(txData.transactions);

    roundState.verdict = result.verdict;
    roundState.confidence = result.confidence;
    roundState.flaggedTransactions = result.flaggedTransactions;
    roundState.lastAttackResult = {
      verdict: result.verdict,
      confidence: result.confidence,
      flaggedCount: result.flaggedTransactions.length,
    };
    await putObject(`strategies/${roundId}.json`, roundState);

    return res.json({
      roundId,
      verdict: result.verdict,
      confidence: result.confidence,
      flaggedTransactions: result.flaggedTransactions,
    });
  } catch (error: unknown) {
    const apiError = toApiError(error);
    return res.status(apiError.status).json(apiError.body);
  }
});

// POST /api/round/:roundId/adapt
router.post("/:roundId/adapt", async (req, res) => {
  try {
    const { roundId } = req.params;
    let roundState: RoundState;
    try {
      roundState = await getObject<RoundState>(`strategies/${roundId}.json`);
    } catch {
      return res.status(404).json({ error: "Round not found", code: "ROUND_NOT_FOUND" });
    }

    if (!roundState.verdict) {
      return res.status(400).json({
        error: "Round has not been evaluated. Call POST /evaluate first.",
        code: "NOT_EVALUATED",
      });
    }

    let action: "RETRAINED" | "MINOR_ADJUST" | "BIG_SHIFT";
    let nextStrategy: Strategy | undefined;

    if (roundState.verdict === "BYPASSED") {
      const pipelineName = process.env.SAGEMAKER_PIPELINE_NAME;
      if (pipelineName && roundState.s3Key) {
        await startPipelineExecution(pipelineName, roundId, roundState.s3Key);
      }
      roundState.status = "SUCCEEDED";
      action = "RETRAINED";
    } else if (roundState.attempts < 3) {
      // Minor tactical adjustment — preserve core mechanism
      const rawAdjusted = await invokeModel(
        process.env.BEDROCK_ATTACKER_MODEL ?? "anthropic.claude-3-sonnet-20240229-v1:0",
        adjusterSystemPrompt,
        buildAdjusterUserMessage(
          roundState.strategy,
          roundState.flaggedTransactions ?? []
        )
      );
      nextStrategy = JSON.parse(extractJSON(rawAdjusted)) as Strategy;
      roundState.strategy = nextStrategy;
      roundState.attempts += 1;
      roundState.verdict = undefined;
      roundState.confidence = undefined;
      roundState.flaggedTransactions = undefined;
      roundState.s3Key = undefined;
      roundState.transactionCount = undefined;
      action = "MINOR_ADJUST";
    } else {
      // Full regeneration after 3 failed attempts
      const rawRegenerated = await invokeModel(
        process.env.BEDROCK_ATTACKER_MODEL ?? "anthropic.claude-3-sonnet-20240229-v1:0",
        regeneratorSystemPrompt,
        buildRegeneratorUserMessage(roundState.strategy)
      );
      nextStrategy = JSON.parse(extractJSON(rawRegenerated)) as Strategy;
      roundState.strategy = nextStrategy;
      roundState.attempts = 0;
      roundState.verdict = undefined;
      roundState.confidence = undefined;
      roundState.flaggedTransactions = undefined;
      roundState.s3Key = undefined;
      roundState.transactionCount = undefined;
      action = "BIG_SHIFT";
    }

    await putObject(`strategies/${roundId}.json`, roundState);

    return res.json({
      roundId,
      action,
      ...(nextStrategy ? { nextStrategy } : {}),
    });
  } catch (error: unknown) {
    const apiError = toApiError(error);
    return res.status(apiError.status).json(apiError.body);
  }
});

export default router;
