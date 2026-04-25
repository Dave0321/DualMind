import { S3Client, GetObjectCommand } from "@aws-sdk/client-s3";
import { evaluateTransactions } from "../src/services/sagemaker.js";

interface StepFunctionsPayload {
  roundId: string;
  strategy: object;
  attempts: number;
  transactionS3Key?: string;
  transactionCount?: number;
}

interface DefenderResult {
  verdict: "FLAGGED" | "BYPASSED";
  confidence: number;
  flaggedTransactions: string[];
}

const s3 = new S3Client({ region: process.env.AWS_REGION });

export async function handler(
  event: StepFunctionsPayload
): Promise<StepFunctionsPayload & DefenderResult> {
  const { roundId, transactionS3Key } = event;
  const bucket = process.env.S3_BUCKET_NAME;
  if (!bucket) throw new Error("S3_BUCKET_NAME not set");

  if (!transactionS3Key) {
    throw new Error(`No transactionS3Key in payload for round ${roundId}`);
  }

  // Load transactions from S3
  const s3Response = await s3.send(
    new GetObjectCommand({ Bucket: bucket, Key: transactionS3Key })
  );
  if (!s3Response.Body) throw new Error("Empty S3 response body");
  const raw = await s3Response.Body.transformToString("utf-8");
  const txData = JSON.parse(raw) as { transactions: unknown[] };

  // Reuse the shared defender service so Lambda and REST flows both fall back
  // to the local model when SageMaker is unavailable.
  const result: DefenderResult = await evaluateTransactions(txData.transactions);

  return { ...event, ...result };
}
