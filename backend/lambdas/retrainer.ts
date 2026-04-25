import {
  SageMakerClient,
  StartPipelineExecutionCommand,
} from "@aws-sdk/client-sagemaker";
import { v4 as uuidv4 } from "uuid";

interface StepFunctionsPayload {
  roundId: string;
  strategy: object;
  attempts: number;
  verdict?: string;
  confidence?: number;
  flaggedTransactions?: string[];
  transactionS3Key?: string;
  transactionCount?: number;
}

const sm = new SageMakerClient({ region: process.env.AWS_REGION });

export async function handler(
  event: StepFunctionsPayload
): Promise<StepFunctionsPayload & { pipelineExecutionArn?: string }> {
  const { roundId, transactionS3Key } = event;
  const pipelineName = process.env.SAGEMAKER_PIPELINE_NAME;

  if (!pipelineName) {
    console.warn("SAGEMAKER_PIPELINE_NAME not set — skipping retraining");
    return { ...event, pipelineExecutionArn: undefined };
  }

  if (!transactionS3Key) {
    console.warn(`No transactionS3Key for round ${roundId} — skipping retraining`);
    return { ...event, pipelineExecutionArn: undefined };
  }

  const response = await sm.send(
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
        {
          Name: "AttackResult",
          Value: event.verdict ?? "BYPASSED",
        },
      ],
    })
  );

  return {
    ...event,
    pipelineExecutionArn: response.PipelineExecutionArn,
  };
}
