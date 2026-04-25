import {
  SFNClient,
  StartExecutionCommand,
  DescribeExecutionCommand,
} from "@aws-sdk/client-sfn";
import { v4 as uuidv4 } from "uuid";

const client = new SFNClient({ region: process.env.AWS_REGION });

const LOCAL_ARN_PREFIX = "arn:aws:states:local:000000000000:execution:local-mock:";

export function isLocalExecution(executionArn: string): boolean {
  return executionArn.startsWith(LOCAL_ARN_PREFIX);
}

export async function startExecution(
  input: object
): Promise<{ executionArn: string }> {
  const sfnArn = process.env.STEP_FUNCTIONS_ARN;
  if (!sfnArn) {
    // Local dev — return a mock ARN, no Step Functions call
    return { executionArn: `${LOCAL_ARN_PREFIX}${uuidv4()}` };
  }

  const response = await client.send(
    new StartExecutionCommand({
      stateMachineArn: sfnArn,
      name: `round-${uuidv4()}`,
      input: JSON.stringify(input),
    })
  );

  if (!response.executionArn) {
    throw new Error("Step Functions did not return an executionArn");
  }
  return { executionArn: response.executionArn };
}

export async function getExecutionStatus(executionArn: string): Promise<{
  status: string;
  input: object | null;
  output: object | null;
  startDate?: Date;
  stopDate?: Date;
}> {
  if (isLocalExecution(executionArn)) {
    return { status: "RUNNING", input: null, output: null };
  }

  const response = await client.send(
    new DescribeExecutionCommand({ executionArn })
  );

  return {
    status: response.status ?? "UNKNOWN",
    input: response.input ? (JSON.parse(response.input) as object) : null,
    output: response.output ? (JSON.parse(response.output) as object) : null,
    startDate: response.startDate,
    stopDate: response.stopDate,
  };
}
