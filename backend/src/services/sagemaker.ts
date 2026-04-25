import {
  SageMakerRuntimeClient,
  InvokeEndpointCommand,
} from "@aws-sdk/client-sagemaker-runtime";
import {
  SageMakerClient,
  StartPipelineExecutionCommand,
} from "@aws-sdk/client-sagemaker";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { spawn } from "node:child_process";
import { v4 as uuidv4 } from "uuid";

const runtimeClient = new SageMakerRuntimeClient({
  region: process.env.AWS_REGION,
});
const smClient = new SageMakerClient({ region: process.env.AWS_REGION });
const localDefenderScript = resolve(process.cwd(), "local_defender_inference.py");
const localDefenderModel = resolve(process.cwd(), "defender_ml_model.lgb");

export interface DefenderResult {
  verdict: "FLAGGED" | "BYPASSED";
  confidence: number;
  flaggedTransactions: string[];
}

function runLocalDefenderProcess(
  command: string,
  args: string[],
  payload: string
): Promise<string> {
  return new Promise((resolvePromise, rejectPromise) => {
    const child = spawn(command, args, {
      cwd: process.cwd(),
      stdio: ["pipe", "pipe", "pipe"],
      windowsHide: true,
    });

    let stdout = "";
    let stderr = "";

    child.stdout.on("data", (chunk) => {
      stdout += chunk.toString();
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk.toString();
    });
    child.on("error", (error) => {
      rejectPromise(error);
    });
    child.on("close", (code) => {
      if (code === 0) {
        resolvePromise(stdout);
        return;
      }

      rejectPromise(
        new Error(stderr.trim() || `${command} exited with code ${code}`)
      );
    });

    child.stdin.write(payload);
    child.stdin.end();
  });
}

async function evaluateTransactionsLocally(
  transactions: unknown[]
): Promise<DefenderResult> {
  if (!existsSync(localDefenderScript) || !existsSync(localDefenderModel)) {
    throw new Error("Local defender model files are missing");
  }

  const payload = JSON.stringify({ transactions });
  const runners = [
    { command: "python", args: [localDefenderScript] },
    { command: "py", args: ["-3", localDefenderScript] },
  ];

  let lastError: unknown;

  for (const runner of runners) {
    try {
      const stdout = await runLocalDefenderProcess(
        runner.command,
        runner.args,
        payload
      );
      return JSON.parse(stdout) as DefenderResult;
    } catch (error) {
      lastError = error;
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error("Unable to run local defender model");
}

async function tryLocalDefenderFallback(
  transactions: unknown[],
  reason: string
): Promise<DefenderResult> {
  try {
    const result = await evaluateTransactionsLocally(transactions);
    console.warn(
      `[sagemaker] ${reason}. Using local defender model at ${localDefenderModel}.`
    );
    return result;
  } catch (fallbackError) {
    const detail =
      fallbackError instanceof Error ? fallbackError.message : String(fallbackError);
    console.warn(
      `[sagemaker] ${reason}. Local fallback failed: ${detail}. Returning BYPASSED.`
    );
    return { verdict: "BYPASSED", confidence: 0.5, flaggedTransactions: [] };
  }
}

export async function evaluateTransactions(
  transactions: unknown[]
): Promise<DefenderResult> {
  const endpointName = process.env.SAGEMAKER_ENDPOINT_NAME;
  if (!endpointName) {
    return tryLocalDefenderFallback(
      transactions,
      "SAGEMAKER_ENDPOINT_NAME not set"
    );
  }

  try {
    const response = await runtimeClient.send(
      new InvokeEndpointCommand({
        EndpointName: endpointName,
        ContentType: "application/json",
        Accept: "application/json",
        Body: JSON.stringify({ transactions }),
      })
    );

    if (!response.Body) throw new Error("Empty SageMaker response body");
    const result = JSON.parse(
      new TextDecoder().decode(response.Body)
    ) as DefenderResult;
    return result;
  } catch (error: unknown) {
    const err = error as { name?: string; message?: string; $metadata?: object };
    const msg = err.message ?? "";
    const isEndpointUnavailable =
      err.name === "ValidationException" ||
      err.name === "ResourceNotFoundException" ||
      err.name === "EndpointNotFoundException" ||
      err.name === "ModelError" ||
      msg.includes("not found") ||
      msg.includes("not in service") ||
      msg.includes("Creating") ||
      msg.includes("Failed");

    if (isEndpointUnavailable) {
      return tryLocalDefenderFallback(
        transactions,
        `Endpoint unavailable (${err.name}): ${msg}`
      );
    }
    throw error;
  }
}

export async function startPipelineExecution(
  pipelineName: string,
  roundId: string,
  transactionS3Key: string
): Promise<{ pipelineExecutionArn: string }> {
  const response = await smClient.send(
    new StartPipelineExecutionCommand({
      PipelineName: pipelineName,
      ClientRequestToken: uuidv4(),
      PipelineParameters: [
        { Name: "RoundId", Value: roundId },
        { Name: "TransactionS3Key", Value: transactionS3Key },
        {
          Name: "S3BucketName",
          Value: process.env.S3_BUCKET_NAME ?? "",
        },
      ],
    })
  );

  if (!response.PipelineExecutionArn) {
    throw new Error("SageMaker Pipeline did not return an execution ARN");
  }
  return { pipelineExecutionArn: response.PipelineExecutionArn };
}
