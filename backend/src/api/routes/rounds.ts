import { Router } from "express";
import { listObjects, getObject } from "../../services/s3.js";
import type { RoundState, Transaction } from "../../types.js";
import { toApiError } from "../../utils/api-error.js";

const router = Router();

// GET /api/rounds
router.get("/", async (_req, res) => {
  try {
    const keys = await listObjects("strategies/");
    const jsonKeys = keys.filter((k) => k.endsWith(".json"));

    const rounds = (
      await Promise.all(
        jsonKeys.map(async (key) => {
          try {
            const state = await getObject<RoundState>(key);
            return {
              roundId: state.roundId,
              createdAt: state.createdAt,
              status: state.status,
              verdict: state.verdict ?? null,
              confidence: state.confidence ?? null,
              strategy: state.strategy ?? null,
              attempts: state.attempts,
            };
          } catch {
            return null;
          }
        })
      )
    )
      .filter(Boolean)
      .sort((a, b) =>
        a && b ? new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime() : 0
      );

    return res.json({ rounds });
  } catch (error: unknown) {
    const apiError = toApiError(error);
    return res.status(apiError.status).json(apiError.body);
  }
});

// GET /api/rounds/:roundId/logs
router.get("/:roundId/logs", async (req, res) => {
  try {
    const { roundId } = req.params;

    const keys = await listObjects(`transactions/${roundId}/`);
    const jsonKeys = keys.filter((k) => k.endsWith(".json"));

    if (jsonKeys.length === 0) {
      return res.status(404).json({
        error: "No transaction logs found for this round",
        code: "NO_LOGS",
      });
    }

    const allTransactions: Transaction[] = [];
    for (const key of jsonKeys) {
      try {
        const data = await getObject<{ transactions: Transaction[] }>(key);
        allTransactions.push(...(data.transactions ?? []));
      } catch {
        // skip corrupted files
      }
    }

    return res.json({ roundId, transactions: allTransactions });
  } catch (error: unknown) {
    const apiError = toApiError(error);
    return res.status(apiError.status).json(apiError.body);
  }
});

export default router;
